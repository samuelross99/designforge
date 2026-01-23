/**
 * DesignForge Assets Module
 *
 * Asset downloading, deduplication, and reference rewriting for website cloning.
 *
 * @module designforge/lib/clone/assets
 */

// =============================================================================
// Asset Downloader
// =============================================================================

export {
  AssetDownloader,
  createAssetDownloader,
} from './asset-downloader';

export type {
  DownloadOptions,
  DownloadResult,
  AssetDownloaderConfig,
} from './asset-downloader';

// =============================================================================
// Asset Deduplicator
// =============================================================================

export {
  AssetDeduplicator,
  createAssetDeduplicator,
} from './asset-deduplicator';

export type {
  DeduplicationEntry,
  DeduplicationManifest,
  DeduplicatorConfig,
} from './asset-deduplicator';

// =============================================================================
// Asset Reference Rewriter
// =============================================================================

export {
  AssetReferenceRewriter,
  createAssetReferenceRewriter,
  nextjsPublicTransform,
} from './asset-reference-rewriter';

export type {
  UrlMapping,
  RewriteOptions,
  RewriteResult,
} from './asset-reference-rewriter';

// =============================================================================
// Asset Manager
// =============================================================================

export {
  AssetManager,
  createAssetManager,
} from './asset-manager';

export type {
  AssetManagerConfig,
  AssetCollectionResult,
  AssetDownloadProgress,
  AssetEventType,
  AssetEvent,
  AssetEventHandler,
} from './asset-manager';
