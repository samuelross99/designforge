/**
 * DesignForge Asset Path Resolver
 *
 * Maps original asset URLs to local downloaded paths for use in generated code.
 *
 * @module designforge/lib/clone/generators/asset-path-resolver
 */

import type { AssetManifest, DownloadedAsset } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface AssetPathResolverOptions {
  /** Base path for assets in generated project (default: '/assets') */
  basePath?: string;
  /** Image subdirectory (default: 'images') */
  imagesDir?: string;
  /** Font subdirectory (default: 'fonts') */
  fontsDir?: string;
  /** Fallback to original URL if not found locally */
  fallbackToOriginal?: boolean;
}

export interface ResolvedAsset {
  /** Local path in generated project */
  localPath: string;
  /** Original URL */
  originalUrl: string;
  /** Asset type */
  type: DownloadedAsset['type'];
  /** Whether found in manifest */
  found: boolean;
}

// =============================================================================
// Asset Path Resolver
// =============================================================================

export class AssetPathResolver {
  private urlToLocalMap: Map<string, ResolvedAsset>;
  private options: Required<AssetPathResolverOptions>;

  constructor(
    assetManifest?: AssetManifest,
    downloadedAssets?: Array<{ originalUrl: string; localPath: string; type?: string }>,
    options?: AssetPathResolverOptions
  ) {
    this.options = {
      basePath: '/assets',
      imagesDir: 'images',
      fontsDir: 'fonts',
      fallbackToOriginal: true,
      ...options,
    };

    this.urlToLocalMap = new Map();

    // Build map from asset manifest
    if (assetManifest?.assets) {
      for (const asset of assetManifest.assets) {
        this.addAsset(asset.originalUrl, asset.localPath, asset.type);
      }
    }

    // Also accept array of downloaded assets
    if (downloadedAssets) {
      for (const asset of downloadedAssets) {
        this.addAsset(
          asset.originalUrl,
          asset.localPath,
          (asset.type || 'image') as DownloadedAsset['type']
        );
      }
    }
  }

  /**
   * Add an asset to the resolver.
   */
  addAsset(
    originalUrl: string,
    localPath: string,
    type: DownloadedAsset['type'] = 'image'
  ): void {
    // Normalize URL for matching
    const normalizedUrl = this.normalizeUrl(originalUrl);

    // Extract filename from local path
    const filename = this.extractFilename(localPath);

    // Build web path based on type
    const typeDir = type === 'font' ? this.options.fontsDir : this.options.imagesDir;
    const webPath = `${this.options.basePath}/${typeDir}/${filename}`;

    this.urlToLocalMap.set(normalizedUrl, {
      localPath: webPath,
      originalUrl,
      type,
      found: true,
    });

    // Also map the original URL without normalization
    if (normalizedUrl !== originalUrl) {
      this.urlToLocalMap.set(originalUrl, {
        localPath: webPath,
        originalUrl,
        type,
        found: true,
      });
    }
  }

  /**
   * Resolve an original URL to a local path.
   * Returns the local path if found, otherwise returns the original URL.
   */
  resolve(originalUrl: string): string {
    if (!originalUrl) return originalUrl;

    // Try exact match first
    let resolved = this.urlToLocalMap.get(originalUrl);

    // Try normalized URL
    if (!resolved) {
      const normalizedUrl = this.normalizeUrl(originalUrl);
      resolved = this.urlToLocalMap.get(normalizedUrl);
    }

    // Try matching by filename
    if (!resolved) {
      const filename = this.extractFilename(originalUrl);
      const entries = Array.from(this.urlToLocalMap.entries());
      for (const [url, asset] of entries) {
        if (this.extractFilename(url) === filename) {
          resolved = asset;
          break;
        }
      }
    }

    if (resolved?.found) {
      return resolved.localPath;
    }

    // Fallback to original URL
    return this.options.fallbackToOriginal ? originalUrl : '';
  }

  /**
   * Get full resolution info for a URL.
   */
  getAssetInfo(originalUrl: string): ResolvedAsset | null {
    const resolved = this.urlToLocalMap.get(originalUrl);
    if (resolved) return resolved;

    const normalizedUrl = this.normalizeUrl(originalUrl);
    return this.urlToLocalMap.get(normalizedUrl) || null;
  }

  /**
   * Check if an asset URL is resolved.
   */
  isResolved(originalUrl: string): boolean {
    const info = this.getAssetInfo(originalUrl);
    return info?.found ?? false;
  }

  /**
   * Get all resolved assets.
   */
  getAllResolved(): ResolvedAsset[] {
    return Array.from(this.urlToLocalMap.values());
  }

  /**
   * Get count of resolved assets.
   */
  getResolvedCount(): number {
    return this.urlToLocalMap.size;
  }

  /**
   * Normalize a URL for consistent matching.
   */
  private normalizeUrl(url: string): string {
    try {
      // Parse URL
      const parsed = new URL(url, 'https://example.com');

      // Remove query string and fragment
      parsed.search = '';
      parsed.hash = '';

      // Return normalized URL
      return parsed.href;
    } catch {
      // If URL parsing fails, return as-is
      return url;
    }
  }

  /**
   * Extract filename from a path or URL.
   */
  private extractFilename(pathOrUrl: string): string {
    // Remove query string and fragment
    let path = pathOrUrl.split('?')[0].split('#')[0];

    // Handle both forward and back slashes
    const parts = path.split(/[/\\]/);
    return parts[parts.length - 1] || '';
  }
}

/**
 * Create an asset path resolver from an asset manifest.
 */
export function createAssetPathResolver(
  assetManifest?: AssetManifest,
  options?: AssetPathResolverOptions
): AssetPathResolver {
  return new AssetPathResolver(assetManifest, undefined, options);
}

/**
 * Create an asset path resolver from downloaded assets array.
 */
export function createAssetPathResolverFromAssets(
  downloadedAssets: Array<{ originalUrl: string; localPath: string; type?: string }>,
  options?: AssetPathResolverOptions
): AssetPathResolver {
  return new AssetPathResolver(undefined, downloadedAssets, options);
}
