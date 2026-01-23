/**
 * DesignForge Base Extractor
 *
 * Abstract base class for all content extractors.
 * Provides common functionality and defines the extraction interface.
 *
 * @module designforge/lib/clone/extractors/base-extractor
 */

import type { AgentBrowserClient } from '../../browser';
import type { ExtractedPage } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface ExtractionContext {
  /** Browser client for page interaction */
  client: AgentBrowserClient;
  /** Current page URL */
  url: string;
  /** Page path */
  path: string;
  /** Page ID */
  pageId: string;
  /** Clone ID */
  cloneId: string;
  /** Base URL of the site being cloned */
  baseUrl: string;
  /** Output directory for extracted data */
  outputDir: string;
}

export interface ExtractionResult<T> {
  /** Whether extraction succeeded */
  success: boolean;
  /** Extracted data */
  data?: T;
  /** Error message if failed */
  error?: string;
  /** Extraction duration in ms */
  durationMs: number;
  /** Warnings encountered */
  warnings: string[];
}

export interface ExtractorConfig {
  /** Extractor name */
  name: string;
  /** Whether extractor is enabled */
  enabled: boolean;
  /** Custom options */
  options?: Record<string, unknown>;
}

// =============================================================================
// Base Extractor
// =============================================================================

export abstract class BaseExtractor<T = unknown> {
  protected name: string;
  protected enabled: boolean;
  protected options: Record<string, unknown>;

  constructor(config: ExtractorConfig) {
    this.name = config.name;
    this.enabled = config.enabled;
    this.options = config.options || {};
  }

  /**
   * Extract data from the current page.
   */
  async extract(context: ExtractionContext): Promise<ExtractionResult<T>> {
    if (!this.enabled) {
      return {
        success: true,
        durationMs: 0,
        warnings: [`${this.name} extractor is disabled`],
      };
    }

    const startTime = Date.now();
    const warnings: string[] = [];

    try {
      const data = await this.doExtract(context, warnings);
      return {
        success: true,
        data,
        durationMs: Date.now() - startTime,
        warnings,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startTime,
        warnings,
      };
    }
  }

  /**
   * Implement this method to perform the actual extraction.
   */
  protected abstract doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<T>;

  /**
   * Get extractor name.
   */
  getName(): string {
    return this.name;
  }

  /**
   * Check if extractor is enabled.
   */
  isEnabled(): boolean {
    return this.enabled;
  }

  /**
   * Set enabled state.
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Normalize a URL path for consistent comparison.
 */
export function normalizePath(path: string): string {
  // Remove trailing slash except for root
  if (path !== '/' && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  // Ensure leading slash
  if (!path.startsWith('/')) {
    path = '/' + path;
  }
  return path;
}

/**
 * Generate a page ID from a URL path.
 */
export function generatePageId(path: string): string {
  const normalized = normalizePath(path);
  if (normalized === '/') return 'root';
  return normalized
    .replace(/^\//, '')
    .replace(/\//g, '-')
    .replace(/[^a-zA-Z0-9-]/g, '_');
}

/**
 * Check if a URL is internal to the base URL.
 */
export function isInternalUrl(url: string, baseUrl: string): boolean {
  try {
    const urlObj = new URL(url);
    const baseObj = new URL(baseUrl);
    return urlObj.hostname === baseObj.hostname;
  } catch {
    return false;
  }
}

/**
 * Resolve a relative URL against a base URL.
 */
export function resolveUrl(url: string, baseUrl: string): string {
  try {
    return new URL(url, baseUrl).href;
  } catch {
    return url;
  }
}

/**
 * Clean and normalize text content.
 */
export function cleanText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract domain from URL.
 */
export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
