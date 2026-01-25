/**
 * DesignForge Clone Capture Orchestrator
 *
 * Combines URL discovery (LinkCrawler), page capture with stability controls,
 * and content extraction into a single browser session. This replaces the
 * separate crawl + ExtractionOrchestrator approach for more robust cloning.
 *
 * Key features:
 * - Single browser session for efficiency
 * - Proper crawling with dynamic route resolution
 * - Stability controls (disable animations, wait for fonts/images)
 * - Lazy-loading handling via scroll-to-reveal
 * - Screenshots at configurable breakpoints
 * - Extractors run DURING capture with live DOM access
 *
 * @module designforge/lib/clone/clone-capture-orchestrator
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { join } from 'path';
import { mkdir, writeFile } from 'fs/promises';
import { LinkCrawler, type CrawlResult, type DiscoveredLink } from '../crawl/link-crawler';
import { StabilityController, type StabilityOptions, DEFAULT_STABILITY_OPTIONS } from '../capture/stability';
import { PlaywrightClientWrapper } from './playwright-client-wrapper';
import {
  HTMLContentExtractor,
  type HTMLContentResult,
} from './extractors/html-content-extractor';
import {
  CSSExtractor,
  type CSSExtractionResult,
} from './extractors/css-extractor';
import {
  BrandExtractor,
  type BrandExtractionResult,
} from './extractors/brand-extractor';
import {
  MetadataExtractor,
  type MetadataExtractionResult,
} from './extractors/metadata-extractor';
import {
  NavigationExtractor,
  type NavigationExtractionResult,
} from './extractors/navigation-extractor';
import {
  SectionContentExtractor,
  type PageContent,
} from './extractors/section-content-extractor';
import {
  type ExtractionContext,
  type ExtractionResult,
  generatePageId,
  normalizePath,
} from './extractors/base-extractor';
import type {
  CloneConfig,
  CaptureExtractionStats,
  CloneCaptureEvent,
  CloneCaptureEventType,
  CloneCaptureEventHandler,
} from '../types/clone';
import type { SiteExtractionResult, PageExtractionResult } from './extractors/extraction-orchestrator';
import type { EvidencePack } from '../types/capture';
import type { Breakpoint } from '../browser/types';

// =============================================================================
// Types
// =============================================================================

/**
 * Configuration for CloneCaptureOrchestrator.
 */
export interface CloneCaptureConfig {
  /** Clone ID */
  cloneId: string;
  /** Base URL to clone */
  baseUrl: string;
  /** Output directory for artifacts */
  outputDir: string;
  /** Clone configuration */
  cloneConfig: CloneConfig;

  // Capture options
  /** Breakpoints for screenshots */
  breakpoints?: Breakpoint[];
  /** Stability options for page capture */
  stabilityOptions?: Partial<StabilityOptions>;
  /** Screenshot format */
  screenshotFormat?: 'png' | 'jpeg' | 'webp';
  /** Full page screenshots */
  fullPage?: boolean;

  // Crawl options
  /** Maximum pages to crawl (overrides cloneConfig if specified) */
  maxPages?: number;
  /** Maximum crawl depth (overrides cloneConfig if specified) */
  maxDepth?: number;
  /** Enable dynamic route resolution */
  resolveDynamicRoutes?: boolean;
  /** URL patterns to exclude from crawling */
  excludePatterns?: RegExp[];
  /** Run ID for event emission */
  runId?: string;
  /** AbortController for cancellation */
  abortController?: AbortController;
}

/**
 * Result from CloneCaptureOrchestrator.execute().
 */
export interface CloneCaptureResult {
  /** Site extraction result for NextJSGenerator */
  extraction: SiteExtractionResult;
  /** Evidence pack with screenshots (optional) */
  evidencePack?: EvidencePack;
  /** Capture statistics */
  stats: CaptureExtractionStats;
  /** Whether the capture was cancelled */
  cancelled: boolean;
}

/**
 * Stability settings optimized for cloning.
 */
const CLONE_STABILITY_OPTIONS: StabilityOptions = {
  disableAnimations: true,
  disableTransitions: true,
  waitForFonts: true,
  waitForImages: true,
  waitForNetworkIdle: false, // Skip - causes timeouts on real sites
  scrollToTop: true,
  additionalWaitMs: 500,
};

// =============================================================================
// Clone Capture Orchestrator
// =============================================================================

export class CloneCaptureOrchestrator {
  private config: CloneCaptureConfig;
  private browser: Browser | null = null;
  private eventHandlers: CloneCaptureEventHandler[] = [];

  // Extractors
  private htmlExtractor: HTMLContentExtractor;
  private cssExtractor: CSSExtractor;
  private brandExtractor: BrandExtractor;
  private metadataExtractor: MetadataExtractor;
  private navigationExtractor: NavigationExtractor;
  private sectionContentExtractor: SectionContentExtractor;

  // State
  private discoveredUrls: string[] = [];
  private pages: PageExtractionResult[] = [];
  private brand: BrandExtractionResult | undefined;
  private navigation: NavigationExtractionResult | undefined;
  private combinedCSS: CSSExtractionResult | undefined;
  private stats: CaptureExtractionStats = {
    pagesDiscovered: 0,
    pagesExtracted: 0,
    pagesFailed: 0,
    screenshotsCaptured: 0,
    totalDurationMs: 0,
  };

  constructor(config: CloneCaptureConfig) {
    this.config = {
      breakpoints: ['desktop'],
      screenshotFormat: 'png',
      fullPage: true,
      resolveDynamicRoutes: true,
      ...config,
    };

    // Initialize extractors
    this.htmlExtractor = new HTMLContentExtractor();
    this.cssExtractor = new CSSExtractor();
    this.brandExtractor = new BrandExtractor();
    this.metadataExtractor = new MetadataExtractor();
    this.navigationExtractor = new NavigationExtractor();
    this.sectionContentExtractor = new SectionContentExtractor();
  }

  /**
   * Subscribe to capture events.
   */
  on(handler: CloneCaptureEventHandler): () => void {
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
  private emit(type: CloneCaptureEventType, data?: CloneCaptureEvent['data']): void {
    const event: CloneCaptureEvent = {
      type,
      cloneId: this.config.cloneId,
      timestamp: new Date().toISOString(),
      data,
    };

    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[CloneCaptureOrchestrator] Event handler error:', error);
      }
    }
  }

  /**
   * Execute the capture orchestration.
   *
   * Workflow:
   * 1. Initialize browser
   * 2. Discover URLs using LinkCrawler
   * 3. Extract brand from homepage
   * 4. Process each page (navigate, stabilize, extract, screenshot)
   * 5. Build SiteExtractionResult
   */
  async execute(): Promise<CloneCaptureResult> {
    const startTime = Date.now();
    let cancelled = false;

    try {
      // Create output directories
      await mkdir(this.config.outputDir, { recursive: true });
      await mkdir(join(this.config.outputDir, 'pages'), { recursive: true });
      await mkdir(join(this.config.outputDir, 'screenshots'), { recursive: true });

      this.emit('capture:started');

      // Phase 1: Discover URLs
      await this.discoverUrls();
      if (this.config.abortController?.signal.aborted) {
        cancelled = true;
        return this.buildResult(cancelled);
      }

      // Phase 2: Extract brand from homepage
      await this.extractBrand();

      // Phase 3: Process each page
      for (let i = 0; i < this.discoveredUrls.length; i++) {
        if (this.config.abortController?.signal.aborted) {
          cancelled = true;
          break;
        }

        const url = this.discoveredUrls[i];
        await this.processPage(url, i);
      }

      this.stats.totalDurationMs = Date.now() - startTime;

      this.emit('capture:completed', {
        pagesDiscovered: this.stats.pagesDiscovered,
        pagesProcessed: this.stats.pagesExtracted,
      });

      return this.buildResult(cancelled);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.emit('capture:error', { error: errorMessage });
      throw error;
    } finally {
      await this.cleanup();
    }
  }

  /**
   * Phase 1: Discover URLs using LinkCrawler.
   */
  private async discoverUrls(): Promise<void> {
    this.emit('capture:discovery-started');

    const crawler = new LinkCrawler({
      baseUrl: this.config.baseUrl,
      maxDepth: this.config.maxDepth ?? this.config.cloneConfig.maxDepth,
      maxPages: this.config.maxPages ?? this.config.cloneConfig.maxPages,
      resolveDynamicRoutes: this.config.resolveDynamicRoutes,
      excludePatterns: this.config.excludePatterns,
      runId: this.config.runId,
      abortController: this.config.abortController,
    });

    const crawlResult = await crawler.crawl();

    // Collect discovered URLs (always include base URL)
    this.discoveredUrls = [this.config.baseUrl];
    for (const link of crawlResult.links) {
      if (link.status === 'crawled' && !this.discoveredUrls.includes(link.url)) {
        this.discoveredUrls.push(link.url);
      }
    }

    this.stats.pagesDiscovered = this.discoveredUrls.length;

    this.emit('capture:discovery-completed', {
      pagesDiscovered: this.stats.pagesDiscovered,
    });

    console.log(`[CloneCaptureOrchestrator] Discovered ${this.stats.pagesDiscovered} pages`);
  }

  /**
   * Phase 2: Extract brand from homepage.
   */
  private async extractBrand(): Promise<void> {
    let context: BrowserContext | null = null;
    let page: Page | null = null;

    try {
      // Launch browser if needed
      await this.ensureBrowser();

      context = await this.browser!.newContext({
        viewport: { width: 1280, height: 720 },
      });
      page = await context.newPage();

      // Inject __name polyfill to avoid esbuild serialization issues
      await page.addInitScript(`
        if (typeof globalThis.__name === 'undefined') {
          globalThis.__name = function(fn) { return fn; };
        }
      `);

      // Navigate to homepage
      await page.goto(this.config.baseUrl, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      // Apply stability controls
      const stabilityController = new StabilityController({
        ...CLONE_STABILITY_OPTIONS,
        ...this.config.stabilityOptions,
      });
      await stabilityController.prepare(page);

      // Create wrapper and extraction context
      const wrapper = new PlaywrightClientWrapper(page, context);
      const extractionContext: ExtractionContext = {
        client: wrapper as any,
        url: this.config.baseUrl,
        path: '/',
        pageId: 'root',
        cloneId: this.config.cloneId,
        baseUrl: this.config.baseUrl,
        outputDir: this.config.outputDir,
      };

      // Extract brand
      const brandResult = await this.brandExtractor.extract(extractionContext);
      if (brandResult.success && brandResult.data) {
        this.brand = brandResult.data;

        // Save brand extraction
        const brandPath = join(this.config.outputDir, 'brand.json');
        await writeFile(brandPath, JSON.stringify(this.brand, null, 2));

        this.emit('capture:brand-extracted');
        console.log('[CloneCaptureOrchestrator] Brand extracted from homepage');
      }

      // Extract navigation
      const navResult = await this.navigationExtractor.extract(extractionContext);
      if (navResult.success && navResult.data) {
        this.navigation = navResult.data;

        // Save navigation extraction
        const navPath = join(this.config.outputDir, 'navigation.json');
        await writeFile(navPath, JSON.stringify(this.navigation, null, 2));

        console.log('[CloneCaptureOrchestrator] Navigation extracted:', {
          mainNavCount: this.navigation.mainNav?.length || 0,
          hasCTA: !!this.navigation.ctaButtons?.length,
          isSticky: this.navigation.isSticky,
        });
      } else {
        console.log('[CloneCaptureOrchestrator] Navigation extraction failed or empty:', {
          success: navResult.success,
          error: navResult.error,
          warnings: navResult.warnings,
        });
      }
    } catch (error) {
      console.error('[CloneCaptureOrchestrator] Brand/Navigation extraction failed:', error);
      // Don't throw - extraction failure shouldn't stop the process
    } finally {
      if (page) {
        try { await page.close(); } catch { /* ignore */ }
      }
      if (context) {
        try { await context.close(); } catch { /* ignore */ }
      }
    }
  }

  /**
   * Phase 3: Process a single page.
   *
   * Steps:
   * 1. Navigate to page
   * 2. Apply stability controls
   * 3. Trigger lazy loading (scroll-to-reveal)
   * 4. Run extractors in parallel
   * 5. Take screenshots
   */
  private async processPage(url: string, index: number): Promise<void> {
    const startTime = Date.now();
    const path = normalizePath(new URL(url).pathname);
    const pageId = generatePageId(path);

    this.emit('capture:page-started', {
      url,
      pageId,
      progress: Math.round((index / this.discoveredUrls.length) * 100),
    });

    let context: BrowserContext | null = null;
    let page: Page | null = null;

    try {
      // Launch browser if needed
      await this.ensureBrowser();

      context = await this.browser!.newContext({
        viewport: { width: 1280, height: 720 },
      });
      page = await context.newPage();

      // Inject __name polyfill to avoid esbuild serialization issues
      await page.addInitScript(`
        if (typeof globalThis.__name === 'undefined') {
          globalThis.__name = function(fn) { return fn; };
        }
      `);

      // Navigate with retry
      let navigationSuccess = false;
      let lastError: Error | undefined;

      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await page.goto(url, {
            waitUntil: 'domcontentloaded',
            timeout: 30000,
          });
          navigationSuccess = true;
          break;
        } catch (navError) {
          lastError = navError instanceof Error ? navError : new Error(String(navError));
          console.warn(`[CloneCaptureOrchestrator] Navigation attempt ${attempt}/3 failed: ${lastError.message}`);
          if (attempt < 3) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        }
      }

      if (!navigationSuccess) {
        throw lastError || new Error(`Failed to navigate to ${url}`);
      }

      // Apply stability controls
      const stabilityController = new StabilityController({
        ...CLONE_STABILITY_OPTIONS,
        ...this.config.stabilityOptions,
      });

      try {
        await stabilityController.prepare(page);
      } catch (stabilityError) {
        console.warn(`[CloneCaptureOrchestrator] Stability controls failed for ${url}:`, stabilityError);
      }

      // Trigger lazy loading
      await this.triggerLazyLoading(page);

      // Create wrapper and extraction context
      const wrapper = new PlaywrightClientWrapper(page, context);
      const extractionContext: ExtractionContext = {
        client: wrapper as any,
        url,
        path,
        pageId,
        cloneId: this.config.cloneId,
        baseUrl: this.config.baseUrl,
        outputDir: this.config.outputDir,
      };

      // Run extractors in parallel
      const [htmlResult, cssResult, metadataResult, sectionContentResult] = await Promise.all([
        this.config.cloneConfig.extractCopy
          ? this.htmlExtractor.extract(extractionContext)
          : Promise.resolve(undefined),
        this.config.cloneConfig.extractStyles
          ? this.cssExtractor.extract(extractionContext)
          : Promise.resolve(undefined),
        this.config.cloneConfig.extractMetadata
          ? this.metadataExtractor.extract(extractionContext)
          : Promise.resolve(undefined),
        // Always extract section content for page generation
        this.sectionContentExtractor.extract(extractionContext),
      ]);

      // Take screenshots at configured breakpoints
      const screenshotPaths: string[] = [];
      for (const breakpoint of this.config.breakpoints || ['desktop']) {
        try {
          const screenshotPath = await this.takeScreenshot(page, pageId, breakpoint);
          screenshotPaths.push(screenshotPath);
          this.stats.screenshotsCaptured++;
        } catch (screenshotError) {
          console.warn(`[CloneCaptureOrchestrator] Screenshot failed for ${pageId}@${breakpoint}:`, screenshotError);
        }
      }

      // Build page extraction result
      const pageResult: PageExtractionResult = {
        pageId,
        url,
        path,
        success: true,
        htmlContent: htmlResult,
        css: cssResult,
        metadata: metadataResult,
        sectionContent: sectionContentResult,
        durationMs: Date.now() - startTime,
      };

      this.pages.push(pageResult);
      this.stats.pagesExtracted++;

      // Merge CSS results
      if (cssResult?.success && cssResult.data) {
        this.mergeCSSResult(cssResult.data);
      }

      // Save page extraction
      await this.savePageExtraction(pageResult);

      this.emit('capture:page-completed', {
        url,
        pageId,
        progress: Math.round(((index + 1) / this.discoveredUrls.length) * 100),
        pagesProcessed: this.stats.pagesExtracted,
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[CloneCaptureOrchestrator] Page processing failed for ${url}:`, errorMessage);

      const pageResult: PageExtractionResult = {
        pageId,
        url,
        path,
        success: false,
        error: errorMessage,
        durationMs: Date.now() - startTime,
      };

      this.pages.push(pageResult);
      this.stats.pagesFailed++;

      this.emit('capture:page-failed', {
        url,
        pageId,
        error: errorMessage,
      });
    } finally {
      if (page) {
        try { await page.close(); } catch { /* ignore */ }
      }
      if (context) {
        try { await context.close(); } catch { /* ignore */ }
      }
    }
  }

  /**
   * Trigger lazy loading by scrolling through the page.
   * This reveals lazy-loaded images and content before extraction.
   */
  private async triggerLazyLoading(page: Page): Promise<void> {
    try {
      // Scroll through page in increments to trigger lazy loading
      await page.evaluate(async () => {
        const scrollHeight = document.documentElement.scrollHeight;
        const viewportHeight = window.innerHeight;

        for (let y = 0; y < scrollHeight; y += viewportHeight * 0.8) {
          window.scrollTo(0, y);
          await new Promise(r => setTimeout(r, 100));
        }

        // Scroll back to top
        window.scrollTo(0, 0);
      });

      // Wait for images that started loading
      await page.evaluate(() => {
        const images = Array.from(document.images);
        return Promise.all(
          images
            .filter(img => !img.complete)
            .map(img =>
              new Promise(resolve => {
                img.onload = resolve;
                img.onerror = resolve;
                // Timeout after 5s per image
                setTimeout(resolve, 5000);
              })
            )
        );
      });

      // Additional wait for any remaining async operations
      await new Promise(resolve => setTimeout(resolve, 300));
    } catch (error) {
      console.warn('[CloneCaptureOrchestrator] Lazy loading trigger failed:', error);
      // Don't throw - this is a best-effort optimization
    }
  }

  /**
   * Take a screenshot at a specific breakpoint.
   */
  private async takeScreenshot(page: Page, pageId: string, breakpoint: Breakpoint): Promise<string> {
    const { BREAKPOINT_CONFIGS } = await import('../browser/types');
    const config = BREAKPOINT_CONFIGS[breakpoint];

    // Set viewport for breakpoint
    await page.setViewportSize({
      width: config.width,
      height: config.height,
    });

    // Wait for layout to settle
    await new Promise(resolve => setTimeout(resolve, 200));

    // Generate screenshot path
    const sanitizedPageId = pageId.replace(/[^a-zA-Z0-9-_]/g, '-');
    const screenshotPath = join(
      this.config.outputDir,
      'screenshots',
      `${sanitizedPageId}-${breakpoint}.${this.config.screenshotFormat || 'png'}`
    );

    await page.screenshot({
      path: screenshotPath,
      fullPage: this.config.fullPage ?? true,
      type: this.config.screenshotFormat === 'webp' ? 'png' : (this.config.screenshotFormat as 'png' | 'jpeg' | undefined),
    });

    return screenshotPath;
  }

  /**
   * Merge CSS extraction result into combined CSS.
   */
  private mergeCSSResult(cssResult: CSSExtractionResult): void {
    if (!this.combinedCSS) {
      this.combinedCSS = cssResult;
      return;
    }

    // Merge color palettes
    for (const key of Object.keys(this.combinedCSS.colors) as Array<keyof typeof this.combinedCSS.colors>) {
      const existing = new Set(this.combinedCSS.colors[key]);
      for (const color of cssResult.colors[key]) {
        if (!existing.has(color)) {
          this.combinedCSS.colors[key].push(color);
        }
      }
    }

    // Merge fonts
    const existingFonts = new Set(this.combinedCSS.typography.fonts.map(f => f.family));
    for (const font of cssResult.typography.fonts) {
      if (!existingFonts.has(font.family)) {
        this.combinedCSS.typography.fonts.push(font);
      }
    }

    // Merge CSS variables
    for (const v of cssResult.cssVariables) {
      if (!this.combinedCSS.cssVariables.find(cv => cv.name === v.name)) {
        this.combinedCSS.cssVariables.push(v);
      }
    }
  }

  /**
   * Save page extraction result to disk.
   */
  private async savePageExtraction(result: PageExtractionResult): Promise<void> {
    const pageDir = join(this.config.outputDir, 'pages', result.pageId);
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
  }

  /**
   * Build the final SiteExtractionResult.
   */
  private buildResult(cancelled: boolean): CloneCaptureResult {
    const domain = new URL(this.config.baseUrl).hostname;

    const extraction: SiteExtractionResult = {
      cloneId: this.config.cloneId,
      sourceUrl: this.config.baseUrl,
      sourceDomain: domain,
      siteName: this.brand?.siteName,
      pages: this.pages,
      brand: this.brand,
      navigation: this.navigation,
      combinedCSS: this.combinedCSS,
      discoveredUrls: this.discoveredUrls,
      stats: {
        totalPages: this.pages.length,
        successfulPages: this.stats.pagesExtracted,
        failedPages: this.stats.pagesFailed,
        totalDurationMs: this.stats.totalDurationMs,
      },
    };

    // Save extraction summary
    this.saveExtractionSummary(extraction).catch(err => {
      console.error('[CloneCaptureOrchestrator] Failed to save extraction summary:', err);
    });

    return {
      extraction,
      stats: this.stats,
      cancelled,
    };
  }

  /**
   * Save site extraction summary to disk.
   */
  private async saveExtractionSummary(extraction: SiteExtractionResult): Promise<void> {
    // Save full extraction
    await writeFile(
      join(this.config.outputDir, 'extraction.json'),
      JSON.stringify(extraction, null, 2)
    );

    // Save summary
    await writeFile(
      join(this.config.outputDir, 'extraction-summary.json'),
      JSON.stringify({
        cloneId: extraction.cloneId,
        sourceUrl: extraction.sourceUrl,
        sourceDomain: extraction.sourceDomain,
        siteName: extraction.siteName,
        stats: extraction.stats,
        pageIds: extraction.pages.map(p => p.pageId),
        discoveredUrls: extraction.discoveredUrls,
      }, null, 2)
    );

    // Save combined CSS
    if (extraction.combinedCSS) {
      await writeFile(
        join(this.config.outputDir, 'combined-styles.json'),
        JSON.stringify(extraction.combinedCSS, null, 2)
      );
    }
  }

  /**
   * Ensure browser is launched.
   */
  private async ensureBrowser(): Promise<void> {
    if (!this.browser) {
      const { chromium } = await import('playwright');
      this.browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
    }
  }

  /**
   * Cleanup resources.
   */
  private async cleanup(): Promise<void> {
    if (this.browser) {
      try {
        await this.browser.close();
      } catch (error) {
        console.error('[CloneCaptureOrchestrator] Browser cleanup error:', error);
      }
      this.browser = null;
    }
  }
}

/**
 * Create a CloneCaptureOrchestrator instance.
 */
export function createCloneCaptureOrchestrator(config: CloneCaptureConfig): CloneCaptureOrchestrator {
  return new CloneCaptureOrchestrator(config);
}
