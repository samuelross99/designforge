/**
 * DesignForge Asset Deduplicator
 *
 * Deduplicates assets based on content hash to avoid downloading duplicates.
 *
 * @module designforge/lib/clone/assets/asset-deduplicator
 */

import { join } from 'path';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { createHash } from 'crypto';
import type { DownloadedAsset } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface DeduplicationEntry {
  /** Content hash (SHA-256) */
  hash: string;
  /** Original URL */
  originalUrl: string;
  /** All URLs that resolve to this asset */
  allUrls: string[];
  /** Local file path */
  localPath: string;
  /** Asset type */
  type: DownloadedAsset['type'];
  /** File size in bytes */
  sizeBytes: number;
  /** MIME type */
  mimeType?: string;
  /** First seen timestamp */
  firstSeen: string;
  /** Pages referencing this asset */
  referencedBy: string[];
}

export interface DeduplicationManifest {
  /** Clone ID */
  cloneId: string;
  /** Total unique assets */
  totalUnique: number;
  /** Total duplicate URLs */
  totalDuplicates: number;
  /** Bytes saved by deduplication */
  bytesSaved: number;
  /** Entries by hash */
  entries: Record<string, DeduplicationEntry>;
  /** URL to hash mapping */
  urlToHash: Record<string, string>;
  /** Generated timestamp */
  generatedAt: string;
}

export interface DeduplicatorConfig {
  /** Clone ID */
  cloneId: string;
  /** Output directory */
  outputDir: string;
}

// =============================================================================
// Asset Deduplicator
// =============================================================================

export class AssetDeduplicator {
  private cloneId: string;
  private outputDir: string;
  private manifestPath: string;
  private manifest: DeduplicationManifest;

  constructor(config: DeduplicatorConfig) {
    this.cloneId = config.cloneId;
    this.outputDir = config.outputDir;
    this.manifestPath = join(config.outputDir, 'deduplication-manifest.json');
    this.manifest = {
      cloneId: config.cloneId,
      totalUnique: 0,
      totalDuplicates: 0,
      bytesSaved: 0,
      entries: {},
      urlToHash: {},
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Initialize the deduplicator.
   */
  async initialize(): Promise<void> {
    await mkdir(this.outputDir, { recursive: true });

    // Load existing manifest if present
    if (existsSync(this.manifestPath)) {
      try {
        const data = await readFile(this.manifestPath, 'utf-8');
        this.manifest = JSON.parse(data);
      } catch (error) {
        console.warn('[AssetDeduplicator] Failed to load existing manifest:', error);
      }
    }
  }

  /**
   * Check if a URL has already been processed.
   */
  hasUrl(url: string): boolean {
    return url in this.manifest.urlToHash;
  }

  /**
   * Check if a hash exists.
   */
  hasHash(hash: string): boolean {
    return hash in this.manifest.entries;
  }

  /**
   * Get entry by URL.
   */
  getByUrl(url: string): DeduplicationEntry | undefined {
    const hash = this.manifest.urlToHash[url];
    if (hash) {
      return this.manifest.entries[hash];
    }
    return undefined;
  }

  /**
   * Get entry by hash.
   */
  getByHash(hash: string): DeduplicationEntry | undefined {
    return this.manifest.entries[hash];
  }

  /**
   * Calculate hash from buffer.
   */
  calculateHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Calculate hash from file.
   */
  async calculateFileHash(filePath: string): Promise<string> {
    const buffer = await readFile(filePath);
    return this.calculateHash(buffer);
  }

  /**
   * Register a new asset.
   */
  register(asset: DownloadedAsset, additionalUrls?: string[]): DeduplicationEntry {
    const hash = asset.contentHash;
    const url = asset.originalUrl;

    // Check if hash already exists
    if (this.hasHash(hash)) {
      const entry = this.manifest.entries[hash];

      // Add URL as alias
      if (!entry.allUrls.includes(url)) {
        entry.allUrls.push(url);
        this.manifest.urlToHash[url] = hash;
        this.manifest.totalDuplicates++;
        this.manifest.bytesSaved += asset.sizeBytes;
      }

      // Add additional URLs
      if (additionalUrls) {
        for (const additionalUrl of additionalUrls) {
          if (!entry.allUrls.includes(additionalUrl)) {
            entry.allUrls.push(additionalUrl);
            this.manifest.urlToHash[additionalUrl] = hash;
          }
        }
      }

      // Merge references
      for (const ref of asset.referencedBy) {
        if (!entry.referencedBy.includes(ref)) {
          entry.referencedBy.push(ref);
        }
      }

      return entry;
    }

    // Create new entry
    const entry: DeduplicationEntry = {
      hash,
      originalUrl: url,
      allUrls: [url, ...(additionalUrls || [])],
      localPath: asset.localPath,
      type: asset.type,
      sizeBytes: asset.sizeBytes,
      mimeType: asset.mimeType,
      firstSeen: new Date().toISOString(),
      referencedBy: [...asset.referencedBy],
    };

    this.manifest.entries[hash] = entry;
    this.manifest.urlToHash[url] = hash;
    this.manifest.totalUnique++;

    // Register additional URLs
    if (additionalUrls) {
      for (const additionalUrl of additionalUrls) {
        this.manifest.urlToHash[additionalUrl] = hash;
      }
    }

    return entry;
  }

  /**
   * Check if a URL is a duplicate and return the existing entry.
   */
  checkDuplicate(url: string): { isDuplicate: boolean; entry?: DeduplicationEntry } {
    if (this.hasUrl(url)) {
      return {
        isDuplicate: true,
        entry: this.getByUrl(url),
      };
    }
    return { isDuplicate: false };
  }

  /**
   * Add a reference to an existing entry.
   */
  addReference(urlOrHash: string, pageId: string): void {
    let entry: DeduplicationEntry | undefined;

    if (urlOrHash.length === 64 && /^[a-f0-9]+$/i.test(urlOrHash)) {
      // Looks like a hash
      entry = this.getByHash(urlOrHash);
    } else {
      entry = this.getByUrl(urlOrHash);
    }

    if (entry && !entry.referencedBy.includes(pageId)) {
      entry.referencedBy.push(pageId);
    }
  }

  /**
   * Get all unique assets.
   */
  getUniqueAssets(): DeduplicationEntry[] {
    return Object.values(this.manifest.entries);
  }

  /**
   * Get statistics.
   */
  getStats(): {
    totalUnique: number;
    totalDuplicates: number;
    bytesSaved: number;
    totalUrls: number;
  } {
    return {
      totalUnique: this.manifest.totalUnique,
      totalDuplicates: this.manifest.totalDuplicates,
      bytesSaved: this.manifest.bytesSaved,
      totalUrls: Object.keys(this.manifest.urlToHash).length,
    };
  }

  /**
   * Get URL to local path mapping.
   */
  getUrlMapping(): Record<string, string> {
    const mapping: Record<string, string> = {};

    for (const [url, hash] of Object.entries(this.manifest.urlToHash)) {
      const entry = this.manifest.entries[hash];
      if (entry) {
        mapping[url] = entry.localPath;
      }
    }

    return mapping;
  }

  /**
   * Save manifest to disk.
   */
  async save(): Promise<void> {
    this.manifest.generatedAt = new Date().toISOString();
    await writeFile(this.manifestPath, JSON.stringify(this.manifest, null, 2));
  }

  /**
   * Get the manifest.
   */
  getManifest(): DeduplicationManifest {
    return this.manifest;
  }
}

/**
 * Create an asset deduplicator.
 */
export function createAssetDeduplicator(
  cloneId: string,
  outputDir: string
): AssetDeduplicator {
  return new AssetDeduplicator({ cloneId, outputDir });
}
