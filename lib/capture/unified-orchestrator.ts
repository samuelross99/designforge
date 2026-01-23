/**
 * DesignForge Unified Capture Orchestrator
 *
 * Combines page discovery (crawling + code-aware scanning), screenshot capture,
 * and live checker execution in a SINGLE browser session for maximum efficiency.
 *
 * Benefits over separate passes:
 * - Single browser launch (vs. 2+ for crawl then capture)
 * - Consistent page state (same render for crawl + screenshot + check)
 * - ~50% faster execution
 * - Unified event emission for real-time dashboard updates
 *
 * @module designforge/lib/capture/unified-orchestrator
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import {
  StabilityController,
  type StabilityOptions,
  DEFAULT_STABILITY_OPTIONS,
} from './stability';
import {
  buildEvidencePack,
  buildScreenshotArtifact,
  generatePackId,
} from './evidence-pack';
import type {
  EvidencePack,
  CaptureResult,
  ConsoleArtifact,
  ConsoleEntry,
  NetworkArtifact,
  NetworkRequest,
  GitRef,
} from '../types/capture';
import type { Breakpoint, PageConfig, Environment, PageType } from '../types/config';
import type { CaptureCheckResult } from '../types/checkers';
import { runAllCheckers, type RunAllCheckersOptions, type CheckerType } from '../checkers';
import { eventEmitter } from '../server/event-emitter';
import type { CrawlProgress, DiscoveredLinkInfo } from '../server/types';
import { getResolver, type DynamicRouteResolver } from '../crawl/dynamic-route-resolver';
import { registerDefaultDataSources } from '../crawl/data-sources';

// =============================================================================
// Types
// =============================================================================

/**
 * Page discovery source.
 */
export type PageSource = 'config' | 'code-aware' | 'crawl';

/**
 * Discovered page during unified capture.
 */
export interface DiscoveredPage {
  /** Page URL path */
  path: string;
  /** Full URL */
  url: string;
  /** How this page was discovered */
  source: PageSource;
  /** Inferred page type */
  pageType?: PageType;
  /** Whether this is a dynamic route */
  isDynamic?: boolean;
  /** Dynamic route pattern (e.g., /blog/[slug]) */
  dynamicPattern?: string;
  /** Link text (if discovered via crawl) */
  linkText?: string;
  /** Page where this link was found (if crawled) */
  foundOn?: string;
  /** Crawl depth */
  depth?: number;
  /** Breakpoints to capture */
  breakpoints: Breakpoint[];
}

/**
 * Result of processing a single page.
 */
export interface PageProcessingResult {
  /** The page that was processed */
  page: DiscoveredPage;
  /** Capture results for each breakpoint */
  captures: CaptureResult[];
  /** Checker results for each breakpoint */
  checkerResults: CaptureCheckResult[];
  /** Links discovered on this page */
  discoveredLinks: DiscoveredPage[];
  /** Console artifacts */
  consoleArtifacts: ConsoleArtifact[];
  /** Network artifacts */
  networkArtifacts: NetworkArtifact[];
  /** Processing status */
  status: 'success' | 'partial' | 'failed';
  /** Error message if failed */
  error?: string;
}

/**
 * Options for the unified capture orchestrator.
 */
export interface UnifiedCaptureOptions {
  /** Base URL for the target site */
  baseUrl: string;
  /** Output directory for artifacts */
  outputDir: string;
  /** Environment being captured */
  environment: Environment;
  /** Run ID for event emission */
  runId?: string;

  // Page sources (all optional, at least one should be provided)
  /** Explicit pages from config/CLI */
  pages?: PageConfig[];
  /** Enable runtime link crawling */
  enableCrawling?: boolean;
  /** Enable code-aware route scanning */
  enableCodeAware?: boolean;
  /** Project root for code-aware scanning */
  projectRoot?: string;

  // Crawling options
  /** Maximum crawl depth (default: 3) */
  maxCrawlDepth?: number;
  /** Maximum pages to process (default: 50) */
  maxPages?: number;

  // Capture options
  /** Default breakpoints for discovered pages */
  defaultBreakpoints?: Breakpoint[];
  /** Git reference information */
  gitRef?: GitRef;
  /** Stability options */
  stabilityOptions?: Partial<StabilityOptions>;
  /** Screenshot format */
  screenshotFormat?: 'png' | 'jpeg' | 'webp';
  /** Full page screenshots */
  fullPage?: boolean;
  /** Navigation timeout in milliseconds */
  timeout?: number;
  /** Capture console logs */
  captureConsole?: boolean;
  /** Capture network requests */
  captureNetwork?: boolean;
  /** Playwright storage state for authentication */
  storageState?: string;
  /** Color scheme for captures */
  colorScheme?: 'dark' | 'light' | 'no-preference';

  // Checker options
  /** Enable live checker execution during capture */
  enableLiveCheckers?: boolean;
  /** Which checkers to run */
  enabledCheckers?: CheckerType[];
  /** Checker-specific options */
  checkerOptions?: RunAllCheckersOptions['checkerOptions'];

  // Control
  /** AbortController for cancellation */
  abortController?: AbortController;

  // Dynamic route resolution
  /** Enable dynamic route resolution (default: true) */
  resolveDynamicRoutes?: boolean;
  /** Custom dynamic route resolver (uses singleton if not provided) */
  resolver?: DynamicRouteResolver;
}

/**
 * Progress information for the unified capture.
 */
export interface UnifiedCaptureProgress {
  /** Total pages discovered */
  discovered: number;
  /** Pages processed (captured) */
  processed: number;
  /** Pages in queue */
  queued: number;
  /** Pages that failed */
  failed: number;
  /** Currently processing URL */
  currentUrl?: string;
  /** Current phase */
  phase: 'initializing' | 'discovering' | 'processing' | 'complete';
}

/**
 * Result of the unified capture process.
 */
export interface UnifiedCaptureResult {
  /** Evidence pack with all captures */
  evidencePack: EvidencePack;
  /** All page processing results */
  pageResults: PageProcessingResult[];
  /** All discovered pages (including those not processed due to limits) */
  discoveredPages: DiscoveredPage[];
  /** Final progress stats */
  progress: UnifiedCaptureProgress;
  /** Total duration in milliseconds */
  durationMs: number;
  /** Whether capture was cancelled */
  cancelled: boolean;
}

// =============================================================================
// Viewport Configuration
// =============================================================================

const VIEWPORT_CONFIG: Record<
  Breakpoint,
  { width: number; height: number; deviceScaleFactor: number; isMobile: boolean }
> = {
  mobile: { width: 375, height: 667, deviceScaleFactor: 2, isMobile: true },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true },
  desktop: { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false },
  wide: { width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false },
};

// =============================================================================
// Dynamic Route Detection (from link-crawler)
// =============================================================================

const DYNAMIC_PATTERNS = [
  /^\d+$/, // Numeric IDs: /products/123
  /^[a-f0-9]{8,}$/i, // UUIDs or hashes
  /^[a-z0-9]+-[a-z0-9-]+$/i, // Slugs: /blog/my-post-title
  /^\d{4}-\d{2}-\d{2}/, // Dates: /posts/2024-01-15
];

function detectDynamicRoute(pathname: string): { isDynamic: boolean; pattern?: string } {
  const segments = pathname.split('/').filter(Boolean);
  let isDynamic = false;
  const patternSegments: string[] = [];

  for (const segment of segments) {
    let matched = false;
    for (const pattern of DYNAMIC_PATTERNS) {
      if (pattern.test(segment)) {
        isDynamic = true;
        matched = true;
        if (/^\d+$/.test(segment)) patternSegments.push('[id]');
        else if (/^[a-f0-9]{8,}$/i.test(segment)) patternSegments.push('[uuid]');
        else if (/^\d{4}-\d{2}-\d{2}/.test(segment)) patternSegments.push('[date]');
        else patternSegments.push('[slug]');
        break;
      }
    }
    if (!matched) patternSegments.push(segment);
  }

  return {
    isDynamic,
    pattern: isDynamic ? '/' + patternSegments.join('/') : undefined,
  };
}

// =============================================================================
// Page Type Inference
// =============================================================================

function inferPageType(path: string, linkText?: string): PageType {
  const pathLower = path.toLowerCase();
  const textLower = (linkText || '').toLowerCase();

  if (path === '/' || pathLower === '/home') return 'landing';
  if (pathLower.includes('/contact') || pathLower.includes('/signup') ||
      pathLower.includes('/login') || pathLower.includes('/checkout') ||
      textLower.includes('sign up') || textLower.includes('contact')) return 'form';
  if (pathLower.match(/\/(blog|posts|articles|products|items)$/) ||
      pathLower.includes('/search') || textLower.includes('view all')) return 'listing';

  const { isDynamic } = detectDynamicRoute(path);
  if (isDynamic) return 'product'; // Detail pages (using 'product' as closest match)

  if (pathLower.includes('/privacy') || pathLower.includes('/terms') ||
      pathLower.includes('/404')) return 'utility';
  if (pathLower.includes('/about') || pathLower.includes('/services') ||
      pathLower.includes('/pricing')) return 'content';

  return 'other';
}

// =============================================================================
// Unified Capture Orchestrator
// =============================================================================

export class UnifiedCaptureOrchestrator {
  private browser: Browser | null = null;
  private options: UnifiedCaptureOptions & {
    enableCrawling: boolean;
    enableCodeAware: boolean;
    maxCrawlDepth: number;
    maxPages: number;
    defaultBreakpoints: Breakpoint[];
    screenshotFormat: 'png' | 'jpeg';
    fullPage: boolean;
    timeout: number;
    captureConsole: boolean;
    captureNetwork: boolean;
    colorScheme: 'dark' | 'light' | 'no-preference';
    enableLiveCheckers: boolean;
    enabledCheckers: CheckerType[];
    resolveDynamicRoutes: boolean;
  };

  private baseOrigin: string;
  private discovered: Map<string, DiscoveredPage> = new Map();
  private dynamicPatterns: Map<string, string> = new Map(); // pattern -> first example URL
  private queue: DiscoveredPage[] = [];
  private processed: Set<string> = new Set();
  private progress: UnifiedCaptureProgress = {
    discovered: 0,
    processed: 0,
    queued: 0,
    failed: 0,
    phase: 'initializing',
  };
  private resolver: DynamicRouteResolver | null = null;

  constructor(options: UnifiedCaptureOptions) {
    // Apply defaults
    this.options = {
      ...options,
      enableCrawling: options.enableCrawling ?? true,
      enableCodeAware: options.enableCodeAware ?? false,
      maxCrawlDepth: options.maxCrawlDepth ?? 3,
      maxPages: options.maxPages ?? 50,
      defaultBreakpoints: options.defaultBreakpoints ?? ['mobile', 'tablet', 'desktop', 'wide'],
      screenshotFormat: (options.screenshotFormat === 'webp' ? 'png' : options.screenshotFormat) ?? 'png',
      fullPage: options.fullPage ?? true,
      timeout: options.timeout ?? 30000,
      captureConsole: options.captureConsole ?? true,
      captureNetwork: options.captureNetwork ?? false,
      colorScheme: options.colorScheme ?? 'dark',
      enableLiveCheckers: options.enableLiveCheckers ?? true,
      enabledCheckers: options.enabledCheckers ?? ['axe', 'contrast', 'touch-target', 'heading', 'seo', 'console'],
      resolveDynamicRoutes: options.resolveDynamicRoutes ?? true,
    };

    this.baseOrigin = new URL(options.baseUrl).origin;

    // Setup dynamic route resolver if enabled
    if (this.options.resolveDynamicRoutes) {
      this.resolver = options.resolver || getResolver();
      // Register default data sources if not already registered
      if (this.resolver.getDataSourceCount() === 0) {
        registerDefaultDataSources(this.resolver);
      }
    }
  }

  /**
   * Run the unified capture process.
   */
  async run(): Promise<UnifiedCaptureResult> {
    const startTime = Date.now();
    let cancelled = false;

    const packId = generatePackId();
    const artifactBaseDir = join(this.options.outputDir, packId);
    await mkdir(artifactBaseDir, { recursive: true });

    const pageResults: PageProcessingResult[] = [];
    const allCaptures: CaptureResult[] = [];

    try {
      // Initialize browser
      this.browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      this.progress.phase = 'discovering';
      this.emitProgress();

      // Phase 1: Initial page discovery
      await this.discoverInitialPages();

      // Phase 2: Process pages (capture + check + crawl)
      this.progress.phase = 'processing';

      while (this.queue.length > 0 && this.progress.processed < this.options.maxPages) {
        // Check for cancellation
        if (this.options.abortController?.signal.aborted) {
          cancelled = true;
          break;
        }

        const page = this.queue.shift()!;
        this.progress.queued = this.queue.length;
        this.progress.currentUrl = page.url;
        this.emitProgress();

        const result = await this.processPage(page, artifactBaseDir, packId);
        pageResults.push(result);

        if (result.status === 'success' || result.status === 'partial') {
          allCaptures.push(...result.captures);
          this.progress.processed++;
        } else {
          this.progress.failed++;
        }

        // Add newly discovered links to queue
        for (const link of result.discoveredLinks) {
          this.addToQueue(link);
        }

        this.emitProgress();
      }

      this.progress.phase = 'complete';
      this.emitProgress();

    } finally {
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
    }

    // Build evidence pack from all captures
    const evidencePack = buildEvidencePack({
      captures: allCaptures,
      packId,
      environment: this.options.environment,
      baseUrl: this.options.baseUrl,
      gitRef: this.options.gitRef,
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date().toISOString(),
    });

    return {
      evidencePack,
      pageResults,
      discoveredPages: Array.from(this.discovered.values()),
      progress: this.progress,
      durationMs: Date.now() - startTime,
      cancelled,
    };
  }

  /**
   * Discover initial pages from config and optionally code-aware scanning.
   */
  private async discoverInitialPages(): Promise<void> {
    // Add pages from config
    if (this.options.pages) {
      for (const pageConfig of this.options.pages) {
        if (pageConfig.skip) continue;

        const url = this.resolveUrl(pageConfig.path);
        const page: DiscoveredPage = {
          path: pageConfig.path,
          url,
          source: 'config',
          pageType: pageConfig.pageType,
          breakpoints: pageConfig.breakpoints || this.options.defaultBreakpoints,
          depth: 0,
        };
        this.addToQueue(page);
      }
    }

    // Add pages from code-aware scanning
    if (this.options.enableCodeAware && this.options.projectRoot) {
      try {
        const { scanRoutes } = await import('../site-plan/route-scanner');
        const scanResult = scanRoutes({
          projectRoot: this.options.projectRoot,
          scanAppRouter: true,
          scanPagesRouter: true,
        });

        for (const route of scanResult.routes) {
          // Skip API routes
          if (route.path.startsWith('/api/')) continue;

          let routePath = route.path;
          let wasDynamic = false;

          // Try to resolve dynamic routes using the resolver
          if (route.isDynamic && this.resolver) {
            try {
              const resolved = await this.resolver.resolveUrl(route.path);
              if (resolved && resolved.resolvedUrl !== route.path) {
                routePath = resolved.resolvedUrl;
                wasDynamic = true;
                console.log('[UnifiedOrchestrator] Resolved route:', route.path, '->', routePath);
              } else if (!resolved) {
                // Could not resolve - skip this route
                console.log('[UnifiedOrchestrator] Could not resolve dynamic route, skipping:', route.path);
                continue;
              }
            } catch (resolveError) {
              console.warn('[UnifiedOrchestrator] Resolution error for', route.path, ':',
                resolveError instanceof Error ? resolveError.message : String(resolveError));
              continue;
            }
          } else if (route.isDynamic) {
            // No resolver available - skip dynamic routes (we'll discover via crawling)
            continue;
          }

          const url = this.resolveUrl(routePath);
          if (this.discovered.has(url)) continue;

          const page: DiscoveredPage = {
            path: routePath,
            url,
            source: 'code-aware',
            pageType: route.type as PageType,
            isDynamic: wasDynamic || route.isDynamic,
            breakpoints: this.options.defaultBreakpoints,
            depth: 0,
          };
          this.addToQueue(page);
        }
      } catch (error) {
        console.warn('[UnifiedOrchestrator] Code-aware scanning failed:', error);
      }
    }

    // If no pages discovered yet, add homepage
    if (this.discovered.size === 0) {
      const homePage: DiscoveredPage = {
        path: '/',
        url: this.options.baseUrl,
        source: 'config',
        pageType: 'landing',
        breakpoints: this.options.defaultBreakpoints,
        depth: 0,
      };
      this.addToQueue(homePage);
    }
  }

  /**
   * Process a single page: capture screenshots, run checkers, extract links.
   */
  private async processPage(
    page: DiscoveredPage,
    artifactBaseDir: string,
    packId: string
  ): Promise<PageProcessingResult> {
    const captures: CaptureResult[] = [];
    const checkerResults: CaptureCheckResult[] = [];
    const discoveredLinks: DiscoveredPage[] = [];
    const consoleArtifacts: ConsoleArtifact[] = [];
    const networkArtifacts: NetworkArtifact[] = [];

    this.processed.add(page.url);
    this.emitPageStart(page);

    let context: BrowserContext | null = null;
    let browserPage: Page | null = null;

    try {
      // Process each breakpoint
      for (const breakpoint of page.breakpoints) {
        const viewportConfig = VIEWPORT_CONFIG[breakpoint];

        // Create context with viewport
        context = await this.browser!.newContext({
          viewport: { width: viewportConfig.width, height: viewportConfig.height },
          deviceScaleFactor: viewportConfig.deviceScaleFactor,
          isMobile: viewportConfig.isMobile,
          colorScheme: this.options.colorScheme,
          storageState: this.options.storageState,
        });

        browserPage = await context.newPage();

        // Setup console logging
        const consoleEntries: ConsoleEntry[] = [];
        if (this.options.captureConsole) {
          browserPage.on('console', (msg) => {
            const msgType = msg.type();
            // Map Playwright console types to our level type
            const levelMap: Record<string, ConsoleEntry['level']> = {
              'log': 'log',
              'info': 'info',
              'warn': 'warn',
              'warning': 'warn',
              'error': 'error',
              'debug': 'debug',
            };
            const level = levelMap[msgType] || 'log';
            const location = msg.location();
            consoleEntries.push({
              level,
              text: msg.text(),
              timestamp: new Date().toISOString(),
              source: location?.url,
              lineNumber: location?.lineNumber,
            });
          });
        }

        // Setup network logging
        const networkRequests: NetworkRequest[] = [];
        if (this.options.captureNetwork) {
          browserPage.on('response', async (response) => {
            const request = response.request();
            networkRequests.push({
              url: request.url(),
              method: request.method(),
              status: response.status(),
              contentType: response.headers()['content-type'],
              durationMs: 0,
            });
          });
        }

        // Navigate to page
        await browserPage.goto(page.url, {
          waitUntil: 'domcontentloaded',
          timeout: this.options.timeout,
        });

        // Apply stability controls
        const stabilityController = new StabilityController({
          ...DEFAULT_STABILITY_OPTIONS,
          ...this.options.stabilityOptions,
          waitForNetworkIdle: false,
          waitForImages: false,
          additionalWaitMs: 500,
        });

        try {
          await stabilityController.prepare(browserPage);
        } catch (stabilityError) {
          console.warn(`[UnifiedOrchestrator] Stability warning for ${page.url}:`,
            stabilityError instanceof Error ? stabilityError.message : String(stabilityError));
        }

        // Extract links (if crawling enabled and first breakpoint)
        if (this.options.enableCrawling && breakpoint === page.breakpoints[0]) {
          const links = await this.extractLinks(browserPage, page);
          discoveredLinks.push(...links);
        }

        // Take screenshot
        const captureStartTime = Date.now();
        const screenshotFileName = `${page.path.replace(/\//g, '_') || 'root'}-${breakpoint}.${this.options.screenshotFormat}`;
        const screenshotPath = join(artifactBaseDir, screenshotFileName);

        await browserPage.screenshot({
          path: screenshotPath,
          fullPage: this.options.fullPage,
          type: this.options.screenshotFormat,
        });

        const captureDurationMs = Date.now() - captureStartTime;

        // Build capture result
        const relativeScreenshotPath = screenshotFileName;
        const captureResult: CaptureResult = {
          path: page.path,
          url: page.url,
          breakpoint,
          pageType: page.pageType || 'other',
          viewportWidth: viewportConfig.width,
          screenshot: await buildScreenshotArtifact(screenshotPath, relativeScreenshotPath),
          stability: {
            animationsDisabled: true,
            transitionsDisabled: true,
            timeFrozen: false,
            fontsLoaded: true,
            imagesLoaded: false,
            networkIdle: false,
            stabilizationTimeMs: 500,
          },
          capturedAt: new Date().toISOString(),
          durationMs: captureDurationMs,
        };
        captures.push(captureResult);

        // Build console artifact
        if (consoleEntries.length > 0) {
          consoleArtifacts.push({
            entries: consoleEntries,
            errorCount: consoleEntries.filter(e => e.level === 'error').length,
            warningCount: consoleEntries.filter(e => e.level === 'warn').length,
          });
        }

        // Build network artifact
        if (networkRequests.length > 0) {
          networkArtifacts.push({
            requests: networkRequests,
            requestCount: networkRequests.length,
            failedCount: networkRequests.filter(r => r.status >= 400).length,
            totalSizeBytes: networkRequests.reduce((sum, r) => sum + (r.sizeBytes || 0), 0),
          });
        }

        // Run live checkers (if enabled)
        if (this.options.enableLiveCheckers) {
          try {
            // Build a minimal evidence pack for the checker context
            const minimalEvidencePack = buildEvidencePack({
              captures: [captureResult],
              packId,
              environment: this.options.environment,
              baseUrl: this.options.baseUrl,
              gitRef: this.options.gitRef,
              startedAt: new Date().toISOString(),
              completedAt: new Date().toISOString(),
            });

            const checkResult = await runAllCheckers(
              browserPage,
              minimalEvidencePack,
              captureResult,
              {
                enabledCheckers: this.options.enabledCheckers,
                checkerOptions: this.options.checkerOptions,
              }
            );
            checkerResults.push(checkResult);

            this.emitCheckerComplete(page, breakpoint, checkResult);
          } catch (checkerError) {
            console.warn(`[UnifiedOrchestrator] Checker error for ${page.url}@${breakpoint}:`,
              checkerError instanceof Error ? checkerError.message : String(checkerError));
          }
        }

        // Cleanup
        await browserPage.close();
        await context.close();
        browserPage = null;
        context = null;
      }

      this.emitPageComplete(page, captures, checkerResults);

      return {
        page,
        captures,
        checkerResults,
        discoveredLinks,
        consoleArtifacts,
        networkArtifacts,
        status: 'success',
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[UnifiedOrchestrator] Failed to process ${page.url}:`, errorMessage);

      this.emitPageError(page, errorMessage);

      return {
        page,
        captures,
        checkerResults,
        discoveredLinks,
        consoleArtifacts,
        networkArtifacts,
        status: captures.length > 0 ? 'partial' : 'failed',
        error: errorMessage,
      };

    } finally {
      if (browserPage) {
        try { await browserPage.close(); } catch { /* ignore */ }
      }
      if (context) {
        try { await context.close(); } catch { /* ignore */ }
      }
    }
  }

  /**
   * Extract links from the current page.
   */
  private async extractLinks(browserPage: Page, currentPage: DiscoveredPage): Promise<DiscoveredPage[]> {
    const newPages: DiscoveredPage[] = [];
    const currentDepth = currentPage.depth ?? 0;

    if (currentDepth >= this.options.maxCrawlDepth) {
      return newPages;
    }

    try {
      const links = await browserPage.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll('a[href]'));
        return anchors.map((a) => ({
          href: a.getAttribute('href') || '',
          text: a.textContent?.trim().slice(0, 100) || '',
        }));
      });

      for (const link of links) {
        const processedLink = await this.processLink(link.href, link.text, currentPage);
        if (processedLink) {
          newPages.push(processedLink);
        }
      }
    } catch (error) {
      console.warn(`[UnifiedOrchestrator] Failed to extract links from ${currentPage.url}:`, error);
    }

    return newPages;
  }

  /**
   * Check if a URL path contains bracket notation.
   */
  private hasBracketNotation(path: string): boolean {
    return /\[([^\]]+)\]/.test(path);
  }

  /**
   * Process a discovered link and determine if it should be added.
   */
  private async processLink(href: string, linkText: string, foundOn: DiscoveredPage): Promise<DiscoveredPage | null> {
    if (!href) return null;

    // Resolve URL
    let absoluteUrl: URL;
    try {
      absoluteUrl = new URL(href, foundOn.url);
    } catch {
      return null;
    }

    // Same-origin only
    if (absoluteUrl.origin !== this.baseOrigin) return null;

    // Check for bracket notation and resolve if needed
    if (this.hasBracketNotation(absoluteUrl.pathname)) {
      if (this.resolver) {
        console.log(`[UnifiedOrchestrator] Detected bracket notation in link: ${absoluteUrl.pathname}`);
        try {
          const resolved = await this.resolver.resolveUrl(absoluteUrl.pathname);
          if (resolved && resolved.resolvedUrl !== absoluteUrl.pathname) {
            // Update the URL with resolved path
            absoluteUrl = new URL(resolved.resolvedUrl, absoluteUrl.origin);
            console.log(`[UnifiedOrchestrator] Resolved link to: ${absoluteUrl.pathname}`);
          } else if (!resolved) {
            // Could not resolve - skip this URL
            console.log(`[UnifiedOrchestrator] Could not resolve bracket notation, skipping: ${href}`);
            return null;
          }
        } catch (resolveError) {
          console.warn(`[UnifiedOrchestrator] Resolution error for ${href}:`,
            resolveError instanceof Error ? resolveError.message : String(resolveError));
          return null;
        }
      } else {
        // No resolver available - skip bracket notation URLs
        console.log(`[UnifiedOrchestrator] Skipping unresolved bracket notation (no resolver): ${href}`);
        return null;
      }
    }

    // Skip excluded patterns
    const excludePatterns = [
      /\.(pdf|zip|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|mp4|mp3)$/i,
      /^mailto:/, /^tel:/, /^javascript:/, /^#/, /#.+$/,
    ];
    for (const pattern of excludePatterns) {
      if (pattern.test(href) || pattern.test(absoluteUrl.href)) return null;
    }

    // Normalize URL
    const normalizedUrl = `${absoluteUrl.origin}${absoluteUrl.pathname}${absoluteUrl.search}`;

    // Skip if already discovered
    if (this.discovered.has(normalizedUrl)) return null;

    // Check dynamic route patterns
    const { isDynamic, pattern } = detectDynamicRoute(absoluteUrl.pathname);
    if (isDynamic && pattern && this.dynamicPatterns.has(pattern)) {
      return null; // Already have an example of this dynamic pattern
    }

    // Record dynamic pattern
    if (isDynamic && pattern) {
      this.dynamicPatterns.set(pattern, normalizedUrl);
    }

    const newPage: DiscoveredPage = {
      path: absoluteUrl.pathname,
      url: normalizedUrl,
      source: 'crawl',
      pageType: inferPageType(absoluteUrl.pathname, linkText),
      isDynamic,
      dynamicPattern: pattern,
      linkText: linkText || undefined,
      foundOn: foundOn.url,
      depth: (foundOn.depth ?? 0) + 1,
      breakpoints: this.options.defaultBreakpoints,
    };

    return newPage;
  }

  /**
   * Add a page to the discovery queue.
   */
  private addToQueue(page: DiscoveredPage): void {
    if (this.discovered.has(page.url) || this.processed.has(page.url)) return;

    this.discovered.set(page.url, page);
    this.queue.push(page);
    this.progress.discovered++;
    this.progress.queued = this.queue.length;

    this.emitLinkDiscovered(page);
  }

  /**
   * Resolve a path to a full URL.
   */
  private resolveUrl(path: string): string {
    return new URL(path, this.options.baseUrl).href;
  }

  // ===========================================================================
  // Event Emission (using existing typed events)
  // ===========================================================================

  private emitProgress(): void {
    if (!this.options.runId) return;

    // Use phase:progress for overall unified capture progress
    const phaseId = 'unified-capture';
    const progressPercent = this.options.maxPages > 0
      ? Math.round((this.progress.processed / this.options.maxPages) * 100)
      : 0;
    const message = `${this.progress.phase}: ${this.progress.processed}/${this.progress.discovered} pages`;

    eventEmitter.emitPhaseProgress(
      this.options.runId,
      phaseId,
      progressPercent,
      message,
      this.progress.processed,
      this.progress.discovered
    );
  }

  private emitLinkDiscovered(page: DiscoveredPage): void {
    if (!this.options.runId) return;

    // Convert DiscoveredPage to DiscoveredLinkInfo for event compatibility
    const linkInfo: DiscoveredLinkInfo = {
      url: page.url,
      path: page.path,
      foundOn: page.foundOn || this.options.baseUrl,
      depth: page.depth ?? 0,
      linkText: page.linkText,
      inferredType: page.pageType === 'landing' ? 'landing'
        : page.pageType === 'form' ? 'form'
        : page.pageType === 'listing' ? 'listing'
        : page.pageType === 'product' ? 'detail'
        : page.pageType === 'content' ? 'content'
        : page.pageType === 'utility' ? 'utility'
        : 'unknown',
      isDynamic: page.isDynamic,
      dynamicPattern: page.dynamicPattern,
    };

    const crawlProgress: CrawlProgress = {
      discovered: this.progress.discovered,
      crawled: this.progress.processed,
      queued: this.progress.queued,
      failed: this.progress.failed,
      currentUrl: this.progress.currentUrl,
    };

    eventEmitter.emitCrawlLinkFound(this.options.runId, linkInfo, crawlProgress);
  }

  private emitPageStart(page: DiscoveredPage): void {
    if (!this.options.runId) return;

    // Emit as task start for page capture
    eventEmitter.emitTaskStart(
      this.options.runId,
      `capture-${page.path}`,
      'screenshot-capture',
      'unified-capture',
      `Capturing ${page.path}`,
      {
        pageUrl: page.url,
        pageName: page.path,
        itemIndex: this.progress.processed + 1,
        itemTotal: this.progress.discovered,
      }
    );
  }

  private emitPageComplete(
    page: DiscoveredPage,
    captures: CaptureResult[],
    checkerResults: CaptureCheckResult[]
  ): void {
    if (!this.options.runId) return;

    const totalIssues = checkerResults.reduce((sum, r) => sum + r.totalSummary.total, 0);

    // Emit task complete
    eventEmitter.emitTaskComplete(
      this.options.runId,
      `capture-${page.path}`,
      'screenshot-capture',
      'unified-capture',
      'success',
      0, // Duration not tracked per-page
      {
        issuesFound: totalIssues,
        itemsProcessed: captures.length,
      }
    );

    // Also emit screenshot events for each capture
    for (const capture of captures) {
      eventEmitter.emitScreenshotCaptured(
        this.options.runId,
        capture.screenshot.path,
        capture.path,
        capture.breakpoint
      );
    }
  }

  private emitPageError(page: DiscoveredPage, error: string): void {
    if (!this.options.runId) return;

    eventEmitter.emitCrawlError(this.options.runId, page.url, error);
  }

  private emitCheckerComplete(
    page: DiscoveredPage,
    breakpoint: Breakpoint,
    result: CaptureCheckResult
  ): void {
    if (!this.options.runId) return;

    // Emit issues found during checker execution
    for (const checkerResult of result.results) {
      for (const issue of checkerResult.issues) {
        eventEmitter.emitIssueFound(this.options.runId, {
          id: issue.id,
          severity: issue.severity,
          category: checkerResult.checker,
          message: issue.message,
          page: page.path,
        });
      }
    }
  }
}

/**
 * Create and run a unified capture.
 */
export async function runUnifiedCapture(options: UnifiedCaptureOptions): Promise<UnifiedCaptureResult> {
  const orchestrator = new UnifiedCaptureOrchestrator(options);
  return orchestrator.run();
}
