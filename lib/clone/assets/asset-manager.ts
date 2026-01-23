/**
 * DesignForge Asset Manager
 *
 * Orchestrates asset downloading, deduplication, and reference rewriting.
 *
 * @module designforge/lib/clone/assets/asset-manager
 */

import { join } from 'path';
import { writeFile } from 'fs/promises';
import type { DownloadedAsset, AssetManifest, CloneConfig } from '../../types/clone';
import type { PageExtractionResult } from '../extractors';
import {
  AssetDownloader,
  type DownloadOptions,
  type DownloadResult,
} from './asset-downloader';
import {
  AssetDeduplicator,
  type DeduplicationEntry,
} from './asset-deduplicator';
import {
  AssetReferenceRewriter,
  type RewriteOptions,
} from './asset-reference-rewriter';

// =============================================================================
// Types
// =============================================================================

export interface AssetManagerConfig {
  /** Clone ID */
  cloneId: string;
  /** Base URL of site being cloned */
  baseUrl: string;
  /** Output directory for assets */
  outputDir: string;
  /** Clone configuration */
  cloneConfig: CloneConfig;
  /** Download options */
  downloadOptions?: DownloadOptions;
  /** Rewrite options */
  rewriteOptions?: RewriteOptions;
}

export interface AssetCollectionResult {
  /** All discovered asset URLs */
  urls: string[];
  /** URLs by type */
  byType: {
    image: string[];
    font: string[];
    document: string[];
    video: string[];
    audio: string[];
    other: string[];
  };
  /** URL to page mapping */
  urlToPages: Record<string, string[]>;
}

export interface AssetDownloadProgress {
  /** Total assets to download */
  total: number;
  /** Completed downloads */
  completed: number;
  /** Successful downloads */
  successful: number;
  /** Failed downloads */
  failed: number;
  /** Skipped (duplicates or too large) */
  skipped: number;
  /** Current URL being downloaded */
  currentUrl?: string;
}

export type AssetEventType =
  | 'assets:collection-started'
  | 'assets:collection-completed'
  | 'assets:download-started'
  | 'assets:download-progress'
  | 'assets:download-completed'
  | 'assets:download-failed'
  | 'assets:manifest-generated';

export interface AssetEvent {
  type: AssetEventType;
  cloneId: string;
  timestamp: string;
  data?: {
    url?: string;
    progress?: AssetDownloadProgress;
    error?: string;
  };
}

export type AssetEventHandler = (event: AssetEvent) => void;

// =============================================================================
// Asset Manager
// =============================================================================

export class AssetManager {
  private cloneId: string;
  private baseUrl: string;
  private outputDir: string;
  private cloneConfig: CloneConfig;

  private downloader: AssetDownloader;
  private deduplicator: AssetDeduplicator;
  private rewriter: AssetReferenceRewriter | null = null;

  private eventHandlers: AssetEventHandler[] = [];
  private downloadedAssets: DownloadedAsset[] = [];
  private collectedUrls: AssetCollectionResult | null = null;

  constructor(config: AssetManagerConfig) {
    this.cloneId = config.cloneId;
    this.baseUrl = config.baseUrl;
    this.outputDir = config.outputDir;
    this.cloneConfig = config.cloneConfig;

    this.downloader = new AssetDownloader({
      outputDir: join(config.outputDir, 'assets'),
      defaultOptions: {
        maxSize: config.cloneConfig.maxAssetSize,
        ...config.downloadOptions,
      },
    });

    this.deduplicator = new AssetDeduplicator({
      cloneId: config.cloneId,
      outputDir: join(config.outputDir, 'assets'),
    });
  }

  /**
   * Add an event handler.
   */
  on(handler: AssetEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      const index = this.eventHandlers.indexOf(handler);
      if (index !== -1) {
        this.eventHandlers.splice(index, 1);
      }
    };
  }

  /**
   * Emit an event.
   */
  private emit(type: AssetEventType, data?: AssetEvent['data']): void {
    const event: AssetEvent = {
      type,
      cloneId: this.cloneId,
      timestamp: new Date().toISOString(),
      data,
    };

    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[AssetManager] Event handler error:', error);
      }
    }
  }

  /**
   * Initialize the asset manager.
   */
  async initialize(): Promise<void> {
    await this.downloader.initialize();
    await this.deduplicator.initialize();
  }

  /**
   * Collect asset URLs from extracted pages.
   */
  collectAssets(pages: PageExtractionResult[]): AssetCollectionResult {
    this.emit('assets:collection-started');

    const result: AssetCollectionResult = {
      urls: [],
      byType: {
        image: [],
        font: [],
        document: [],
        video: [],
        audio: [],
        other: [],
      },
      urlToPages: {},
    };

    const seenUrls = new Set<string>();
    const allowedTypes = new Set(this.cloneConfig.assetTypes);

    for (const page of pages) {
      if (!page.success || !page.htmlContent?.data) continue;

      // Collect images
      if (allowedTypes.has('image') && page.htmlContent.data.images) {
        for (const img of page.htmlContent.data.images) {
          if (!img.src || seenUrls.has(img.src)) continue;

          seenUrls.add(img.src);
          result.urls.push(img.src);
          result.byType.image.push(img.src);
          result.urlToPages[img.src] = result.urlToPages[img.src] || [];
          result.urlToPages[img.src].push(page.pageId);
        }
      }
    }

    // Also collect fonts from CSS
    for (const page of pages) {
      if (!page.css?.data) continue;

      if (allowedTypes.has('font') && page.css.data.typography.fonts) {
        for (const font of page.css.data.typography.fonts) {
          if (font.url && !seenUrls.has(font.url)) {
            seenUrls.add(font.url);
            result.urls.push(font.url);
            result.byType.font.push(font.url);
            result.urlToPages[font.url] = result.urlToPages[font.url] || [];
            result.urlToPages[font.url].push(page.pageId);
          }
        }
      }
    }

    this.collectedUrls = result;
    this.emit('assets:collection-completed', {});

    return result;
  }

  /**
   * Download all collected assets.
   */
  async downloadAssets(
    collection?: AssetCollectionResult
  ): Promise<DownloadedAsset[]> {
    const assets = collection || this.collectedUrls;
    if (!assets) {
      throw new Error('No assets collected. Call collectAssets first.');
    }

    this.emit('assets:download-started', {
      progress: {
        total: assets.urls.length,
        completed: 0,
        successful: 0,
        failed: 0,
        skipped: 0,
      },
    });

    const progress: AssetDownloadProgress = {
      total: assets.urls.length,
      completed: 0,
      successful: 0,
      failed: 0,
      skipped: 0,
    };

    for (const url of assets.urls) {
      progress.currentUrl = url;

      // Check for duplicate first
      const existing = this.deduplicator.getByUrl(url);
      if (existing) {
        progress.skipped++;
        progress.completed++;
        this.emit('assets:download-progress', { progress, url });
        continue;
      }

      // Download
      const result = await this.downloader.download(url, assets.urlToPages[url] || []);
      progress.completed++;

      if (result.success && result.asset) {
        // Register with deduplicator
        this.deduplicator.register(result.asset);
        this.downloadedAssets.push(result.asset);
        progress.successful++;

        this.emit('assets:download-completed', { url });
      } else if (result.skipped) {
        progress.skipped++;
        this.emit('assets:download-progress', { progress, url });
      } else {
        progress.failed++;
        this.emit('assets:download-failed', { url, error: result.error });
      }

      this.emit('assets:download-progress', { progress });
    }

    return this.downloadedAssets;
  }

  /**
   * Get the URL to local path mapping.
   */
  getUrlMapping(): Record<string, string> {
    return this.deduplicator.getUrlMapping();
  }

  /**
   * Create a reference rewriter with the current mapping.
   */
  createRewriter(options?: RewriteOptions): AssetReferenceRewriter {
    const mapping = this.getUrlMapping();
    this.rewriter = new AssetReferenceRewriter(mapping, options);
    return this.rewriter;
  }

  /**
   * Generate the asset manifest.
   */
  async generateManifest(): Promise<AssetManifest> {
    const stats = this.deduplicator.getStats();
    const urlMapping = this.getUrlMapping();

    // Calculate totals
    let totalSizeBytes = 0;
    const byType: Record<string, number> = {};

    for (const asset of this.downloadedAssets) {
      totalSizeBytes += asset.sizeBytes;
      byType[asset.type] = (byType[asset.type] || 0) + 1;
    }

    const manifest: AssetManifest = {
      cloneId: this.cloneId,
      totalAssets: stats.totalUnique,
      totalSizeBytes,
      byType,
      assets: this.downloadedAssets,
      urlMapping,
      generatedAt: new Date().toISOString(),
    };

    // Save manifest
    const manifestPath = join(this.outputDir, 'assets', 'manifest.json');
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));

    // Save deduplication manifest
    await this.deduplicator.save();

    this.emit('assets:manifest-generated');

    return manifest;
  }

  /**
   * Get downloaded assets.
   */
  getDownloadedAssets(): DownloadedAsset[] {
    return this.downloadedAssets;
  }

  /**
   * Get download statistics.
   */
  getStats(): {
    totalDownloaded: number;
    totalUnique: number;
    totalDuplicates: number;
    bytesSaved: number;
    totalSizeBytes: number;
  } {
    const dedupStats = this.deduplicator.getStats();
    const totalSizeBytes = this.downloadedAssets.reduce(
      (sum, a) => sum + a.sizeBytes,
      0
    );

    return {
      totalDownloaded: this.downloadedAssets.length,
      totalUnique: dedupStats.totalUnique,
      totalDuplicates: dedupStats.totalDuplicates,
      bytesSaved: dedupStats.bytesSaved,
      totalSizeBytes,
    };
  }
}

/**
 * Create an asset manager.
 */
export function createAssetManager(
  config: AssetManagerConfig
): AssetManager {
  return new AssetManager(config);
}
