/**
 * DesignForge Asset Reference Rewriter
 *
 * Rewrites asset URLs in HTML/CSS to point to local paths.
 *
 * @module designforge/lib/clone/assets/asset-reference-rewriter
 */

import { relative, dirname, join, posix } from 'path';

// =============================================================================
// Types
// =============================================================================

export interface UrlMapping {
  /** Original URL */
  originalUrl: string;
  /** Local file path */
  localPath: string;
}

export interface RewriteOptions {
  /** Base path for relative URLs (e.g., '/public' or '/assets') */
  basePath?: string;
  /** Whether to use absolute paths */
  useAbsolutePaths?: boolean;
  /** Transform local path before output */
  transformPath?: (localPath: string) => string;
}

export interface RewriteResult {
  /** Rewritten content */
  content: string;
  /** Number of URLs rewritten */
  rewrittenCount: number;
  /** URLs that couldn't be rewritten */
  unrewritten: string[];
}

// =============================================================================
// URL Patterns
// =============================================================================

// HTML attribute patterns
const HTML_URL_PATTERNS = [
  // Images
  { tag: 'img', attr: 'src' },
  { tag: 'img', attr: 'srcset' },
  { tag: 'source', attr: 'src' },
  { tag: 'source', attr: 'srcset' },
  { tag: 'picture', attr: 'src' },
  // Links and scripts
  { tag: 'link', attr: 'href' },
  { tag: 'script', attr: 'src' },
  // Media
  { tag: 'video', attr: 'src' },
  { tag: 'video', attr: 'poster' },
  { tag: 'audio', attr: 'src' },
  // Objects
  { tag: 'object', attr: 'data' },
  { tag: 'embed', attr: 'src' },
  { tag: 'iframe', attr: 'src' },
  // Meta
  { tag: 'meta', attr: 'content' }, // For og:image etc
];

// CSS URL patterns
const CSS_URL_REGEX = /url\s*\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
const CSS_IMPORT_REGEX = /@import\s+(['"])([^'"]+)\1/gi;

// =============================================================================
// Asset Reference Rewriter
// =============================================================================

export class AssetReferenceRewriter {
  private urlMapping: Map<string, string>;
  private options: RewriteOptions;

  constructor(
    mapping: Record<string, string> | UrlMapping[],
    options?: RewriteOptions
  ) {
    this.urlMapping = new Map();
    this.options = {
      basePath: '',
      useAbsolutePaths: true,
      ...options,
    };

    // Build mapping
    if (Array.isArray(mapping)) {
      for (const item of mapping) {
        this.urlMapping.set(item.originalUrl, item.localPath);
      }
    } else {
      for (const [url, path] of Object.entries(mapping)) {
        this.urlMapping.set(url, path);
      }
    }
  }

  /**
   * Add a URL mapping.
   */
  addMapping(originalUrl: string, localPath: string): void {
    this.urlMapping.set(originalUrl, localPath);
  }

  /**
   * Get the local path for a URL.
   */
  getLocalPath(url: string): string | undefined {
    // Try exact match
    if (this.urlMapping.has(url)) {
      return this.urlMapping.get(url);
    }

    // Try normalized URL
    const normalized = this.normalizeUrl(url);
    if (this.urlMapping.has(normalized)) {
      return this.urlMapping.get(normalized);
    }

    // Try without query string
    const withoutQuery = url.split('?')[0];
    if (this.urlMapping.has(withoutQuery)) {
      return this.urlMapping.get(withoutQuery);
    }

    return undefined;
  }

  /**
   * Normalize a URL for comparison.
   */
  private normalizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return urlObj.href;
    } catch {
      return url;
    }
  }

  /**
   * Transform a local path to the output format.
   */
  private transformToOutputPath(
    localPath: string,
    relativeTo?: string
  ): string {
    let outputPath = localPath;

    // Apply custom transform if provided
    if (this.options.transformPath) {
      outputPath = this.options.transformPath(outputPath);
    }

    // Apply base path
    if (this.options.basePath) {
      // Extract filename from local path
      const parts = outputPath.split(/[/\\]/);
      const filename = parts[parts.length - 1];
      const type = parts[parts.length - 2]; // e.g., 'images', 'fonts'

      outputPath = posix.join(this.options.basePath, type, filename);
    }

    // Convert to relative path if needed
    if (!this.options.useAbsolutePaths && relativeTo) {
      const relDir = dirname(relativeTo);
      outputPath = posix.relative(relDir, outputPath);
      if (!outputPath.startsWith('.')) {
        outputPath = './' + outputPath;
      }
    }

    // Ensure forward slashes
    return outputPath.replace(/\\/g, '/');
  }

  /**
   * Rewrite URLs in HTML content.
   */
  rewriteHtml(
    html: string,
    relativeTo?: string
  ): RewriteResult {
    let content = html;
    let rewrittenCount = 0;
    const unrewritten: string[] = [];

    // Rewrite srcset attributes (special handling)
    content = content.replace(
      /srcset\s*=\s*(['"])([^'"]+)\1/gi,
      (match, quote, srcset) => {
        const rewritten = srcset.split(',').map((src: string) => {
          const [url, descriptor] = src.trim().split(/\s+/);
          const localPath = this.getLocalPath(url);

          if (localPath) {
            const outputPath = this.transformToOutputPath(localPath, relativeTo);
            rewrittenCount++;
            return descriptor ? `${outputPath} ${descriptor}` : outputPath;
          }

          if (!unrewritten.includes(url)) {
            unrewritten.push(url);
          }
          return src;
        }).join(', ');

        return `srcset=${quote}${rewritten}${quote}`;
      }
    );

    // Rewrite standard URL attributes
    for (const pattern of HTML_URL_PATTERNS) {
      if (pattern.attr === 'srcset') continue; // Already handled

      const regex = new RegExp(
        `(<${pattern.tag}[^>]*\\s${pattern.attr}\\s*=\\s*)(['"])([^'"]+)\\2`,
        'gi'
      );

      content = content.replace(regex, (match, prefix, quote, url) => {
        // Skip data URLs and anchors
        if (url.startsWith('data:') || url.startsWith('#') || url.startsWith('javascript:')) {
          return match;
        }

        const localPath = this.getLocalPath(url);
        if (localPath) {
          const outputPath = this.transformToOutputPath(localPath, relativeTo);
          rewrittenCount++;
          return `${prefix}${quote}${outputPath}${quote}`;
        }

        if (!unrewritten.includes(url)) {
          unrewritten.push(url);
        }
        return match;
      });
    }

    // Rewrite inline CSS
    content = this.rewriteInlineCss(content, relativeTo, {
      onRewrite: () => rewrittenCount++,
      onUnrewritten: (url) => {
        if (!unrewritten.includes(url)) {
          unrewritten.push(url);
        }
      },
    });

    return { content, rewrittenCount, unrewritten };
  }

  /**
   * Rewrite URLs in CSS content.
   */
  rewriteCss(
    css: string,
    relativeTo?: string
  ): RewriteResult {
    let content = css;
    let rewrittenCount = 0;
    const unrewritten: string[] = [];

    // Rewrite url() references
    content = content.replace(CSS_URL_REGEX, (match, quote, url) => {
      // Skip data URLs
      if (url.startsWith('data:')) {
        return match;
      }

      const localPath = this.getLocalPath(url);
      if (localPath) {
        const outputPath = this.transformToOutputPath(localPath, relativeTo);
        rewrittenCount++;
        return `url(${quote}${outputPath}${quote})`;
      }

      if (!unrewritten.includes(url)) {
        unrewritten.push(url);
      }
      return match;
    });

    // Rewrite @import statements
    content = content.replace(CSS_IMPORT_REGEX, (match, quote, url) => {
      const localPath = this.getLocalPath(url);
      if (localPath) {
        const outputPath = this.transformToOutputPath(localPath, relativeTo);
        rewrittenCount++;
        return `@import ${quote}${outputPath}${quote}`;
      }

      if (!unrewritten.includes(url)) {
        unrewritten.push(url);
      }
      return match;
    });

    return { content, rewrittenCount, unrewritten };
  }

  /**
   * Rewrite inline CSS in style attributes and style tags.
   */
  private rewriteInlineCss(
    html: string,
    relativeTo: string | undefined,
    callbacks: {
      onRewrite: () => void;
      onUnrewritten: (url: string) => void;
    }
  ): string {
    // Rewrite style attributes
    html = html.replace(
      /style\s*=\s*(['"])([^'"]+)\1/gi,
      (match, quote, style) => {
        const rewritten = style.replace(CSS_URL_REGEX, (_: string, q: string, url: string) => {
          if (url.startsWith('data:')) return _;

          const localPath = this.getLocalPath(url);
          if (localPath) {
            const outputPath = this.transformToOutputPath(localPath, relativeTo);
            callbacks.onRewrite();
            return `url(${q}${outputPath}${q})`;
          }

          callbacks.onUnrewritten(url);
          return _;
        });
        return `style=${quote}${rewritten}${quote}`;
      }
    );

    // Rewrite style tags
    html = html.replace(
      /<style[^>]*>([\s\S]*?)<\/style>/gi,
      (match, cssContent) => {
        const rewritten = cssContent.replace(CSS_URL_REGEX, (_: string, q: string, url: string) => {
          if (url.startsWith('data:')) return _;

          const localPath = this.getLocalPath(url);
          if (localPath) {
            const outputPath = this.transformToOutputPath(localPath, relativeTo);
            callbacks.onRewrite();
            return `url(${q}${outputPath}${q})`;
          }

          callbacks.onUnrewritten(url);
          return _;
        });
        return match.replace(cssContent, rewritten);
      }
    );

    return html;
  }

  /**
   * Get mapping statistics.
   */
  getStats(): { totalMappings: number } {
    return {
      totalMappings: this.urlMapping.size,
    };
  }
}

/**
 * Create an asset reference rewriter.
 */
export function createAssetReferenceRewriter(
  mapping: Record<string, string> | UrlMapping[],
  options?: RewriteOptions
): AssetReferenceRewriter {
  return new AssetReferenceRewriter(mapping, options);
}

/**
 * Generate Next.js public path transformer.
 */
export function nextjsPublicTransform(localPath: string): string {
  // Extract type directory and filename
  const parts = localPath.split(/[/\\]/);
  const filename = parts[parts.length - 1];
  const typeDir = parts[parts.length - 2];

  // Map to Next.js public directory structure
  return `/assets/${typeDir}/${filename}`;
}
