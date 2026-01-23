/**
 * DesignForge Asset Downloader
 *
 * Downloads assets with retry logic, rate limiting, and error handling.
 *
 * @module designforge/lib/clone/assets/asset-downloader
 */

import { join, extname, basename } from 'path';
import { mkdir, writeFile } from 'fs/promises';
import { createHash } from 'crypto';
import type { DownloadedAsset } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface DownloadOptions {
  /** Maximum file size in bytes */
  maxSize?: number;
  /** Request timeout in ms */
  timeout?: number;
  /** Number of retries */
  retries?: number;
  /** Delay between retries in ms */
  retryDelay?: number;
  /** Custom headers */
  headers?: Record<string, string>;
  /** Rate limit (requests per second) */
  rateLimit?: number;
}

export interface DownloadResult {
  /** Whether download succeeded */
  success: boolean;
  /** Downloaded asset data */
  asset?: DownloadedAsset;
  /** Error message if failed */
  error?: string;
  /** HTTP status code */
  statusCode?: number;
  /** Whether skipped (e.g., too large) */
  skipped?: boolean;
  /** Skip reason */
  skipReason?: string;
}

export interface AssetDownloaderConfig {
  /** Output directory for assets */
  outputDir: string;
  /** Default download options */
  defaultOptions?: DownloadOptions;
}

// =============================================================================
// Defaults
// =============================================================================

const DEFAULT_OPTIONS: Required<DownloadOptions> = {
  maxSize: 10 * 1024 * 1024, // 10MB
  timeout: 30000, // 30 seconds
  retries: 3,
  retryDelay: 1000,
  headers: {
    'User-Agent': 'DesignForge/1.0 (Website Cloning Tool)',
    'Accept': '*/*',
  },
  rateLimit: 5, // 5 requests per second
};

// =============================================================================
// Asset Type Detection
// =============================================================================

const MIME_TO_TYPE: Record<string, DownloadedAsset['type']> = {
  'image/jpeg': 'image',
  'image/jpg': 'image',
  'image/png': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
  'image/svg+xml': 'image',
  'image/avif': 'image',
  'image/heic': 'image',
  'image/heif': 'image',
  'font/woff': 'font',
  'font/woff2': 'font',
  'font/ttf': 'font',
  'font/otf': 'font',
  'application/font-woff': 'font',
  'application/font-woff2': 'font',
  'application/x-font-ttf': 'font',
  'application/x-font-opentype': 'font',
  'application/pdf': 'document',
  'application/msword': 'document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'document',
  'application/vnd.ms-excel': 'document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'document',
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/ogg': 'video',
  'audio/mpeg': 'audio',
  'audio/mp3': 'audio',
  'audio/ogg': 'audio',
  'audio/wav': 'audio',
};

const EXT_TO_TYPE: Record<string, DownloadedAsset['type']> = {
  '.jpg': 'image',
  '.jpeg': 'image',
  '.png': 'image',
  '.gif': 'image',
  '.webp': 'image',
  '.svg': 'image',
  '.avif': 'image',
  '.heic': 'image',
  '.ico': 'image',
  '.woff': 'font',
  '.woff2': 'font',
  '.ttf': 'font',
  '.otf': 'font',
  '.eot': 'font',
  '.pdf': 'document',
  '.doc': 'document',
  '.docx': 'document',
  '.xls': 'document',
  '.xlsx': 'document',
  '.mp4': 'video',
  '.webm': 'video',
  '.ogg': 'video',
  '.mp3': 'audio',
  '.wav': 'audio',
  '.flac': 'audio',
};

/**
 * Detect asset type from MIME type and URL.
 */
function detectAssetType(mimeType?: string, url?: string): DownloadedAsset['type'] {
  // Try MIME type first
  if (mimeType) {
    const type = MIME_TO_TYPE[mimeType.toLowerCase().split(';')[0]];
    if (type) return type;
  }

  // Try extension
  if (url) {
    const ext = extname(new URL(url).pathname).toLowerCase();
    const type = EXT_TO_TYPE[ext];
    if (type) return type;
  }

  return 'other';
}

/**
 * Generate a safe filename from a URL.
 */
function generateFilename(url: string, contentHash: string, mimeType?: string): string {
  try {
    const urlObj = new URL(url);
    let ext = extname(urlObj.pathname).toLowerCase();

    // If no extension, try to determine from MIME type
    if (!ext && mimeType) {
      const mimeExt = mimeType.split('/')[1]?.split(';')[0];
      if (mimeExt) {
        ext = '.' + mimeExt.replace('+xml', '');
      }
    }

    // Use content hash for unique filename
    const baseName = basename(urlObj.pathname, ext) || 'asset';
    const safeName = baseName.replace(/[^a-zA-Z0-9-_]/g, '_').slice(0, 50);

    return `${safeName}-${contentHash.slice(0, 8)}${ext}`;
  } catch {
    return `asset-${contentHash.slice(0, 8)}`;
  }
}

// =============================================================================
// Rate Limiter
// =============================================================================

class RateLimiter {
  private lastRequest: number = 0;
  private minInterval: number;

  constructor(requestsPerSecond: number) {
    this.minInterval = 1000 / requestsPerSecond;
  }

  async wait(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequest;

    if (elapsed < this.minInterval) {
      await new Promise(resolve => setTimeout(resolve, this.minInterval - elapsed));
    }

    this.lastRequest = Date.now();
  }
}

// =============================================================================
// Asset Downloader
// =============================================================================

export class AssetDownloader {
  private outputDir: string;
  private defaultOptions: Required<DownloadOptions>;
  private rateLimiter: RateLimiter;
  private downloadedHashes: Set<string> = new Set();

  constructor(config: AssetDownloaderConfig) {
    this.outputDir = config.outputDir;
    this.defaultOptions = {
      ...DEFAULT_OPTIONS,
      ...config.defaultOptions,
    };
    this.rateLimiter = new RateLimiter(this.defaultOptions.rateLimit);
  }

  /**
   * Initialize the downloader.
   */
  async initialize(): Promise<void> {
    await mkdir(this.outputDir, { recursive: true });
    await mkdir(join(this.outputDir, 'images'), { recursive: true });
    await mkdir(join(this.outputDir, 'fonts'), { recursive: true });
    await mkdir(join(this.outputDir, 'documents'), { recursive: true });
    await mkdir(join(this.outputDir, 'other'), { recursive: true });
  }

  /**
   * Download a single asset.
   */
  async download(
    url: string,
    referencedBy: string[],
    options?: Partial<DownloadOptions>
  ): Promise<DownloadResult> {
    const opts = { ...this.defaultOptions, ...options };

    // Wait for rate limiter
    await this.rateLimiter.wait();

    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= opts.retries; attempt++) {
      try {
        // Add delay between retries
        if (attempt > 0) {
          await new Promise(resolve => setTimeout(resolve, opts.retryDelay * attempt));
        }

        const result = await this.downloadOnce(url, referencedBy, opts);
        return result;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        console.warn(`[AssetDownloader] Attempt ${attempt + 1} failed for ${url}:`, lastError.message);
      }
    }

    return {
      success: false,
      error: lastError?.message || 'Download failed after retries',
    };
  }

  /**
   * Download an asset once (without retries).
   */
  private async downloadOnce(
    url: string,
    referencedBy: string[],
    opts: Required<DownloadOptions>
  ): Promise<DownloadResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), opts.timeout);

    try {
      const response = await fetch(url, {
        headers: opts.headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        return {
          success: false,
          error: `HTTP ${response.status}: ${response.statusText}`,
          statusCode: response.status,
        };
      }

      // Check content length
      const contentLength = response.headers.get('content-length');
      if (contentLength && parseInt(contentLength, 10) > opts.maxSize) {
        return {
          success: false,
          skipped: true,
          skipReason: `File too large: ${contentLength} bytes (max: ${opts.maxSize})`,
        };
      }

      // Read response body
      const buffer = await response.arrayBuffer();
      const data = Buffer.from(buffer);

      // Check actual size
      if (data.length > opts.maxSize) {
        return {
          success: false,
          skipped: true,
          skipReason: `File too large: ${data.length} bytes (max: ${opts.maxSize})`,
        };
      }

      // Calculate content hash
      const contentHash = createHash('sha256').update(data).digest('hex');

      // Check for duplicate
      if (this.downloadedHashes.has(contentHash)) {
        return {
          success: false,
          skipped: true,
          skipReason: 'Duplicate content (already downloaded)',
        };
      }

      // Detect type and generate filename
      const mimeType = response.headers.get('content-type') || undefined;
      const assetType = detectAssetType(mimeType, url);
      const filename = generateFilename(url, contentHash, mimeType);

      // Determine output directory by type
      const typeDir = assetType === 'video' || assetType === 'audio' ? 'other' : `${assetType}s`;
      const localPath = join(this.outputDir, typeDir, filename);

      // Write file
      await writeFile(localPath, data);

      // Track downloaded hash
      this.downloadedHashes.add(contentHash);

      const asset: DownloadedAsset = {
        id: contentHash,
        originalUrl: url,
        type: assetType,
        localPath,
        sizeBytes: data.length,
        mimeType,
        contentHash,
        referencedBy,
        downloadedAt: new Date().toISOString(),
        optimized: false,
      };

      return {
        success: true,
        asset,
        statusCode: response.status,
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Download multiple assets.
   */
  async downloadMany(
    assets: Array<{ url: string; referencedBy: string[] }>,
    options?: Partial<DownloadOptions>,
    onProgress?: (completed: number, total: number, result: DownloadResult) => void
  ): Promise<DownloadResult[]> {
    const results: DownloadResult[] = [];

    for (let i = 0; i < assets.length; i++) {
      const { url, referencedBy } = assets[i];
      const result = await this.download(url, referencedBy, options);
      results.push(result);

      if (onProgress) {
        onProgress(i + 1, assets.length, result);
      }
    }

    return results;
  }

  /**
   * Check if a hash has already been downloaded.
   */
  hasHash(hash: string): boolean {
    return this.downloadedHashes.has(hash);
  }

  /**
   * Add a hash to the downloaded set (for deduplication).
   */
  addHash(hash: string): void {
    this.downloadedHashes.add(hash);
  }

  /**
   * Get count of downloaded assets.
   */
  getDownloadedCount(): number {
    return this.downloadedHashes.size;
  }
}

/**
 * Create an asset downloader.
 */
export function createAssetDownloader(
  outputDir: string,
  options?: DownloadOptions
): AssetDownloader {
  return new AssetDownloader({
    outputDir,
    defaultOptions: options,
  });
}
