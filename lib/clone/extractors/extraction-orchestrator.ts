/**
 * DesignForge Extraction Orchestrator
 *
 * Coordinates all extractors to build a complete extraction result.
 *
 * @module designforge/lib/clone/extractors/extraction-orchestrator
 */

import { join } from 'path';
import { mkdir, writeFile } from 'fs/promises';
import type { AgentBrowserClient } from '../../browser';
import type { ExtractedPage, ExtractedBrand, CloneConfig } from '../../types/clone';
import {
  type ExtractionContext,
  type ExtractionResult,
  generatePageId,
  normalizePath,
} from './base-extractor';
import {
  HTMLContentExtractor,
  type HTMLContentResult,
  type HTMLContentOptions,
} from './html-content-extractor';
import {
  CSSExtractor,
  type CSSExtractionResult,
  type CSSExtractorOptions,
} from './css-extractor';
import {
  BrandExtractor,
  type BrandExtractionResult,
  type BrandExtractorOptions,
} from './brand-extractor';
import {
  MetadataExtractor,
  type MetadataExtractionResult,
  type MetadataExtractorOptions,
  toExtractedPageMetadata,
} from './metadata-extractor';
import {
  NavigationExtractor,
  type NavigationExtractionResult,
  type NavigationExtractorOptions,
} from './navigation-extractor';
import {
  SectionContentExtractor,
  type SectionContentOptions,
  type PageContent,
} from './section-content-extractor';
import type { ExtractedNavigation } from '../../types/clone';
import type { SectionExtractionResult } from '../../types/section-content';

// =============================================================================
// Types
// =============================================================================

export interface PageExtractionResult {
  /** Page ID */
  pageId: string;
  /** Page URL */
  url: string;
  /** Page path */
  path: string;
  /** Whether extraction succeeded */
  success: boolean;
  /** HTML content extraction result */
  htmlContent?: ExtractionResult<HTMLContentResult>;
  /** CSS extraction result */
  css?: ExtractionResult<CSSExtractionResult>;
  /** Metadata extraction result */
  metadata?: ExtractionResult<MetadataExtractionResult>;
  /** Structured section content extraction result */
  sectionContent?: ExtractionResult<PageContent>;
  /** Error if failed */
  error?: string;
  /** Total extraction time in ms */
  durationMs: number;
}

export interface SiteExtractionResult {
  /** Clone ID */
  cloneId: string;
  /** Source URL */
  sourceUrl: string;
  /** Source domain */
  sourceDomain: string;
  /** Site name */
  siteName?: string;
  /** Extracted pages */
  pages: PageExtractionResult[];
  /** Extracted brand */
  brand?: BrandExtractionResult;
  /** Extracted navigation structure */
  navigation?: NavigationExtractionResult;
  /** Combined CSS from all pages */
  combinedCSS?: CSSExtractionResult;
  /** All discovered URLs */
  discoveredUrls: string[];
  /** Extraction statistics */
  stats: {
    totalPages: number;
    successfulPages: number;
    failedPages: number;
    totalDurationMs: number;
  };
}

export interface ExtractionOrchestratorConfig {
  /** Clone ID */
  cloneId: string;
  /** Base URL of site being cloned */
  baseUrl: string;
  /** Output directory */
  outputDir: string;
  /** Clone configuration */
  cloneConfig: CloneConfig;
  /** Browser client */
  client?: AgentBrowserClient;
  /** HTML content extractor options */
  htmlOptions?: HTMLContentOptions;
  /** CSS extractor options */
  cssOptions?: CSSExtractorOptions;
  /** Brand extractor options */
  brandOptions?: BrandExtractorOptions;
  /** Metadata extractor options */
  metadataOptions?: MetadataExtractorOptions;
  /** Navigation extractor options */
  navigationOptions?: NavigationExtractorOptions;
  /** Section content extractor options */
  sectionContentOptions?: SectionContentOptions;
  /** Max retry attempts for failed pages (default: 3) */
  maxRetries?: number;
  /** Initial retry delay in ms (default: 1000) */
  retryDelayMs?: number;
  /** Backoff multiplier (default: 2) */
  backoffMultiplier?: number;
}

export type ExtractionEventType =
  | 'extraction:started'
  | 'extraction:page-started'
  | 'extraction:page-completed'
  | 'extraction:page-failed'
  | 'extraction:brand-extracted'
  | 'extraction:completed'
  | 'extraction:error';

export interface ExtractionEvent {
  type: ExtractionEventType;
  cloneId: string;
  timestamp: string;
  data?: {
    pageId?: string;
    url?: string;
    progress?: number;
    error?: string;
  };
}

export type ExtractionEventHandler = (event: ExtractionEvent) => void;

// =============================================================================
// Extraction Orchestrator
// =============================================================================

export class ExtractionOrchestrator {
  private cloneId: string;
  private baseUrl: string;
  private outputDir: string;
  private cloneConfig: CloneConfig;
  private config: ExtractionOrchestratorConfig;
  private client: AgentBrowserClient | null = null;
  private ownsBrowser: boolean = false;

  private htmlExtractor: HTMLContentExtractor;
  private cssExtractor: CSSExtractor;
  private brandExtractor: BrandExtractor;
  private metadataExtractor: MetadataExtractor;
  private navigationExtractor: NavigationExtractor;
  private sectionContentExtractor: SectionContentExtractor;

  private eventHandlers: ExtractionEventHandler[] = [];
  private discoveredUrls: Set<string> = new Set();

  constructor(config: ExtractionOrchestratorConfig) {
    this.cloneId = config.cloneId;
    this.baseUrl = config.baseUrl;
    this.outputDir = config.outputDir;
    this.cloneConfig = config.cloneConfig;
    this.config = config;
    this.client = config.client || null;
    this.ownsBrowser = !config.client;

    // Initialize extractors
    this.htmlExtractor = new HTMLContentExtractor({
      extractOptions: config.htmlOptions,
    });
    this.cssExtractor = new CSSExtractor({
      extractOptions: config.cssOptions,
    });
    this.brandExtractor = new BrandExtractor({
      extractOptions: config.brandOptions,
    });
    this.metadataExtractor = new MetadataExtractor({
      extractOptions: config.metadataOptions,
    });
    this.navigationExtractor = new NavigationExtractor({
      extractOptions: config.navigationOptions,
    });
    this.sectionContentExtractor = new SectionContentExtractor({
      extractOptions: config.sectionContentOptions,
    });
  }

  /**
   * Add an event handler.
   */
  on(handler: ExtractionEventHandler): () => void {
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
  private emit(type: ExtractionEventType, data?: ExtractionEvent['data']): void {
    const event: ExtractionEvent = {
      type,
      cloneId: this.cloneId,
      timestamp: new Date().toISOString(),
      data,
    };

    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[ExtractionOrchestrator] Event handler error:', error);
      }
    }
  }

  /**
   * Initialize the orchestrator.
   */
  async initialize(): Promise<void> {
    // Create output directory
    await mkdir(this.outputDir, { recursive: true });
    await mkdir(join(this.outputDir, 'pages'), { recursive: true });

    // Create browser if needed
    if (!this.client) {
      const { AgentBrowserClient } = await import('../../browser');
      this.client = new AgentBrowserClient({ headless: true });
      await this.client.launch();
      this.ownsBrowser = true;
    }
  }

  /**
   * Close the orchestrator.
   */
  async close(): Promise<void> {
    if (this.ownsBrowser && this.client) {
      await this.client.close();
    }
  }

  /**
   * Extract a single page.
   */
  async extractPage(url: string): Promise<PageExtractionResult> {
    const startTime = Date.now();
    const path = normalizePath(new URL(url).pathname);
    const pageId = generatePageId(path);

    this.emit('extraction:page-started', { pageId, url });

    try {
      // Navigate to page
      await this.client!.navigate(url, { waitUntil: 'networkidle' });

      // Create extraction context
      const context: ExtractionContext = {
        client: this.client!,
        url,
        path,
        pageId,
        cloneId: this.cloneId,
        baseUrl: this.baseUrl,
        outputDir: this.outputDir,
      };

      // Run extractors
      // Extract section content separately to ensure it's not lost in Promise.all
      const sectionContent = await this.sectionContentExtractor.extract(context);

      // Run other extractors in parallel
      const [htmlContent, css, metadata] = await Promise.all([
        this.cloneConfig.extractCopy
          ? this.htmlExtractor.extract(context)
          : Promise.resolve(undefined),
        this.cloneConfig.extractStyles
          ? this.cssExtractor.extract(context)
          : Promise.resolve(undefined),
        this.cloneConfig.extractMetadata
          ? this.metadataExtractor.extract(context)
          : Promise.resolve(undefined),
      ]);

      // Collect discovered URLs from page
      if (htmlContent?.success && htmlContent.data) {
        const extracted = await this.client!.extract();
        for (const link of extracted.links) {
          if (link.internal) {
            this.discoveredUrls.add(link.href);
          }
        }
      }

      const result: PageExtractionResult = {
        pageId,
        url,
        path,
        success: true,
        htmlContent,
        css,
        metadata,
        sectionContent,
        durationMs: Date.now() - startTime,
      };

      // Save page extraction result
      await this.savePageExtraction(result);

      this.emit('extraction:page-completed', {
        pageId,
        url,
        progress: 100,
      });

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.emit('extraction:page-failed', {
        pageId,
        url,
        error: errorMessage,
      });

      return {
        pageId,
        url,
        path,
        success: false,
        error: errorMessage,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Extract a page with retry logic.
   * Uses exponential backoff for transient errors.
   */
  private async extractPageWithRetry(url: string): Promise<PageExtractionResult> {
    const maxRetries = this.config.maxRetries ?? 3;
    const baseDelay = this.config.retryDelayMs ?? 1000;
    const backoff = this.config.backoffMultiplier ?? 2;

    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await this.extractPage(url);

        // If successful or non-retryable error, return
        if (result.success || !this.isRetryableError(result.error)) {
          return result;
        }

        lastError = new Error(result.error);
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
      }

      // Don't delay after last attempt
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(backoff, attempt);
        console.log(
          `[ExtractionOrchestrator] Retrying ${url} in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`
        );
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    // All retries exhausted
    const path = normalizePath(new URL(url).pathname);
    const pageId = generatePageId(path);

    return {
      pageId,
      url,
      path,
      success: false,
      error: `Failed after ${maxRetries + 1} attempts: ${lastError?.message}`,
      durationMs: 0,
    };
  }

  /**
   * Check if an error is retryable (transient network/browser issue).
   */
  private isRetryableError(error?: string): boolean {
    if (!error) return false;
    const retryablePatterns = [
      'timeout',
      'ETIMEDOUT',
      'ECONNRESET',
      'ECONNREFUSED',
      'net::ERR_',
      'Navigation timeout',
      'Target closed',
      'Protocol error',
      'Session closed',
    ];
    const lowerError = error.toLowerCase();
    return retryablePatterns.some(pattern =>
      lowerError.includes(pattern.toLowerCase())
    );
  }

  /**
   * Extract brand from the homepage.
   */
  async extractBrand(): Promise<BrandExtractionResult | undefined> {
    try {
      // Navigate to homepage
      await this.client!.navigate(this.baseUrl, { waitUntil: 'networkidle' });

      const context: ExtractionContext = {
        client: this.client!,
        url: this.baseUrl,
        path: '/',
        pageId: 'root',
        cloneId: this.cloneId,
        baseUrl: this.baseUrl,
        outputDir: this.outputDir,
      };

      const result = await this.brandExtractor.extract(context);

      if (result.success && result.data) {
        // Save brand extraction
        const brandPath = join(this.outputDir, 'brand.json');
        await writeFile(brandPath, JSON.stringify(result.data, null, 2));

        this.emit('extraction:brand-extracted', {});

        return result.data;
      }

      return undefined;
    } catch (error) {
      console.error('[ExtractionOrchestrator] Brand extraction failed:', error);
      return undefined;
    }
  }

  /**
   * Extract navigation from the homepage.
   */
  async extractNavigation(): Promise<NavigationExtractionResult | undefined> {
    try {
      // Navigate to homepage (may already be there from brand extraction)
      await this.client!.navigate(this.baseUrl, { waitUntil: 'networkidle' });

      const context: ExtractionContext = {
        client: this.client!,
        url: this.baseUrl,
        path: '/',
        pageId: 'root',
        cloneId: this.cloneId,
        baseUrl: this.baseUrl,
        outputDir: this.outputDir,
      };

      const result = await this.navigationExtractor.extract(context);

      console.log('[ExtractionOrchestrator] Navigation extraction result:', {
        success: result.success,
        hasData: !!result.data,
        error: result.error,
        warnings: result.warnings,
        mainNavCount: result.data?.mainNav?.length,
      });

      if (result.success && result.data) {
        // Save navigation extraction
        const navPath = join(this.outputDir, 'navigation.json');
        await writeFile(navPath, JSON.stringify(result.data, null, 2));

        return result.data;
      }

      console.log('[ExtractionOrchestrator] Navigation extraction failed or empty');
      return undefined;
    } catch (error) {
      console.error('[ExtractionOrchestrator] Navigation extraction failed:', error);
      return undefined;
    }
  }

  /**
   * Extract multiple pages.
   */
  async extractPages(urls: string[]): Promise<SiteExtractionResult> {
    const startTime = Date.now();

    this.emit('extraction:started', {});

    const pages: PageExtractionResult[] = [];
    let combinedCSS: CSSExtractionResult | undefined;

    // Extract brand and navigation first (from homepage)
    const brand = await this.extractBrand();
    const navigation = await this.extractNavigation();

    // Extract each page
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];

      this.emit('extraction:page-started', {
        url,
        progress: Math.round((i / urls.length) * 100),
      });

      const result = await this.extractPageWithRetry(url);
      pages.push(result);

      // Merge CSS results
      if (result.css?.success && result.css.data) {
        if (!combinedCSS) {
          combinedCSS = result.css.data;
        } else {
          // Merge color palettes
          for (const key of Object.keys(combinedCSS.colors) as Array<keyof typeof combinedCSS.colors>) {
            const existing = new Set(combinedCSS.colors[key]);
            for (const color of result.css.data.colors[key]) {
              if (!existing.has(color)) {
                combinedCSS.colors[key].push(color);
              }
            }
          }

          // Merge fonts
          const existingFonts = new Set(combinedCSS.typography.fonts.map(f => f.family));
          for (const font of result.css.data.typography.fonts) {
            if (!existingFonts.has(font.family)) {
              combinedCSS.typography.fonts.push(font);
            }
          }

          // Merge CSS variables
          for (const v of result.css.data.cssVariables) {
            if (!combinedCSS.cssVariables.find(cv => cv.name === v.name)) {
              combinedCSS.cssVariables.push(v);
            }
          }
        }
      }
    }

    // Calculate statistics
    const stats = {
      totalPages: pages.length,
      successfulPages: pages.filter(p => p.success).length,
      failedPages: pages.filter(p => !p.success).length,
      totalDurationMs: Date.now() - startTime,
    };

    // Build site extraction result
    const domain = new URL(this.baseUrl).hostname;
    const result: SiteExtractionResult = {
      cloneId: this.cloneId,
      sourceUrl: this.baseUrl,
      sourceDomain: domain,
      siteName: brand?.siteName,
      pages,
      brand,
      navigation,
      combinedCSS,
      discoveredUrls: Array.from(this.discoveredUrls),
      stats,
    };

    // Save site extraction result
    await this.saveSiteExtraction(result);

    this.emit('extraction:completed', {
      progress: 100,
    });

    return result;
  }

  /**
   * Save page extraction result.
   */
  private async savePageExtraction(result: PageExtractionResult): Promise<void> {
    const pageDir = join(this.outputDir, 'pages', result.pageId);
    await mkdir(pageDir, { recursive: true });

    // Save full extraction result
    await writeFile(
      join(pageDir, 'extraction.json'),
      JSON.stringify(result, null, 2)
    );

    // Save individual components for easier access
    if (result.htmlContent?.data) {
      await writeFile(
        join(pageDir, 'content.json'),
        JSON.stringify(result.htmlContent.data, null, 2)
      );
    }

    if (result.css?.data) {
      await writeFile(
        join(pageDir, 'styles.json'),
        JSON.stringify(result.css.data, null, 2)
      );
    }

    if (result.metadata?.data) {
      await writeFile(
        join(pageDir, 'metadata.json'),
        JSON.stringify(result.metadata.data, null, 2)
      );
    }

    if (result.sectionContent?.data) {
      await writeFile(
        join(pageDir, 'section-content.json'),
        JSON.stringify(result.sectionContent.data, null, 2)
      );
    }
  }

  /**
   * Save site extraction result.
   */
  private async saveSiteExtraction(result: SiteExtractionResult): Promise<void> {
    // Save summary
    await writeFile(
      join(this.outputDir, 'extraction-summary.json'),
      JSON.stringify({
        cloneId: result.cloneId,
        sourceUrl: result.sourceUrl,
        sourceDomain: result.sourceDomain,
        siteName: result.siteName,
        stats: result.stats,
        pageIds: result.pages.map(p => p.pageId),
        discoveredUrls: result.discoveredUrls,
      }, null, 2)
    );

    // Save combined CSS
    if (result.combinedCSS) {
      await writeFile(
        join(this.outputDir, 'combined-styles.json'),
        JSON.stringify(result.combinedCSS, null, 2)
      );
    }
  }

  /**
   * Get discovered URLs.
   */
  getDiscoveredUrls(): string[] {
    return Array.from(this.discoveredUrls);
  }
}

/**
 * Convert extraction result to ExtractedPage format.
 */
export function toExtractedPage(
  result: PageExtractionResult,
  depth: number
): ExtractedPage {
  const html = result.htmlContent?.data;
  const metadata = result.metadata?.data;

  return {
    id: result.pageId,
    url: result.url,
    path: result.path,
    title: html?.title || 'Untitled',
    type: html?.type || 'unknown',
    depth,
    html: html?.html,
    text: html?.text,
    copyBlocks: html?.copyBlocks?.map(block => ({
      id: block.id,
      type: block.type,
      content: block.content,
      element: block.element,
      selector: block.selector,
    })),
    sections: html?.sections?.map(section => ({
      id: section.id,
      type: section.type,
      selector: section.selector,
      content: section.content,
    })),
    forms: html?.forms,
    images: html?.images,
    metadata: metadata ? toExtractedPageMetadata(metadata) : undefined,
    extractedAt: new Date().toISOString(),
  };
}

/**
 * Convert brand extraction result to ExtractedBrand format.
 */
export function toExtractedBrand(
  result: BrandExtractionResult,
  cssResult?: CSSExtractionResult
): ExtractedBrand {
  return {
    colors: result.colors,
    typography: result.typography,
    logo: result.logo,
    favicon: result.favicon,
    cssVariables: result.cssVariables,
    spacing: cssResult?.spacing,
    borderRadius: cssResult?.borderRadius,
    shadows: cssResult?.shadows,
  };
}

/**
 * Create an extraction orchestrator.
 */
export function createExtractionOrchestrator(
  config: ExtractionOrchestratorConfig
): ExtractionOrchestrator {
  return new ExtractionOrchestrator(config);
}
