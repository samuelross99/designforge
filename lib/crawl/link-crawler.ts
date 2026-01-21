/**
 * DesignForge Link Crawler
 *
 * Playwright-based crawler that discovers pages by crawling a running website.
 * Emits real-time events as links are discovered for live UI updates.
 *
 * @module designforge/lib/crawl/link-crawler
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright';
import { StabilityController, DEFAULT_STABILITY_OPTIONS } from '../capture/stability';
import { eventEmitter } from '../server/event-emitter';

// =============================================================================
// Types
// =============================================================================

export type RouteType = 'landing' | 'content' | 'listing' | 'detail' | 'form' | 'utility' | 'unknown';

export interface LinkCrawlerConfig {
  /** Base URL to start crawling from */
  baseUrl: string;
  /** Maximum depth to crawl (default: 3) */
  maxDepth?: number;
  /** Maximum pages to crawl (default: 50) */
  maxPages?: number;
  /** Number of concurrent pages (default: 3) */
  concurrency?: number;
  /** URL patterns to exclude */
  excludePatterns?: RegExp[];
  /** URL patterns to include (whitelist) */
  includePatterns?: RegExp[];
  /** Per-page timeout in milliseconds (default: 30000) */
  timeout?: number;
  /** Run ID for event emission */
  runId?: string;
  /** AbortController for cancellation */
  abortController?: AbortController;
}

export interface DiscoveredLink {
  /** Full URL */
  url: string;
  /** URL path (without base) */
  path: string;
  /** URL where this link was found */
  foundOn: string;
  /** Depth from start page */
  depth: number;
  /** Link text if available */
  linkText?: string;
  /** Inferred page type */
  inferredType?: RouteType;
  /** Whether this is a dynamic route pattern */
  isDynamic?: boolean;
  /** The pattern for dynamic routes (e.g., /blog/[slug]) */
  dynamicPattern?: string;
  /** Status of the link */
  status: 'discovered' | 'crawling' | 'crawled' | 'queued' | 'failed';
  /** Number of links found on this page (after crawling) */
  linksFoundCount?: number;
  /** Error message if failed */
  error?: string;
}

export interface CrawlProgress {
  /** Number of unique URLs discovered */
  discovered: number;
  /** Number of pages successfully crawled */
  crawled: number;
  /** Number of pages in queue */
  queued: number;
  /** Number of failed pages */
  failed: number;
  /** Currently crawling URL */
  currentUrl?: string;
}

export interface CrawlResult {
  /** All discovered links */
  links: DiscoveredLink[];
  /** Final progress stats */
  progress: CrawlProgress;
  /** Total duration in milliseconds */
  durationMs: number;
  /** Whether crawl was cancelled */
  cancelled: boolean;
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: Required<Omit<LinkCrawlerConfig, 'baseUrl' | 'runId' | 'abortController'>> = {
  maxDepth: 3,
  maxPages: 50,
  concurrency: 3,
  excludePatterns: [
    /\.(pdf|zip|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|mp4|mp3|wav|avi)$/i,
    /^mailto:/,
    /^tel:/,
    /^javascript:/,
    /^#/,
    /#.+$/,  // Ignore hash fragments
  ],
  includePatterns: [],
  timeout: 30000,
};

// =============================================================================
// Link Crawler Class
// =============================================================================

export class LinkCrawler {
  private config: Required<Omit<LinkCrawlerConfig, 'runId' | 'abortController'>> & { runId?: string; abortController?: AbortController };
  private browser: Browser | null = null;
  private baseOrigin: string;
  private visited: Set<string> = new Set();
  private discovered: Map<string, DiscoveredLink> = new Map();
  private queue: Array<{ url: string; depth: number; foundOn: string }> = [];
  private dynamicPatterns: Map<string, string> = new Map(); // pattern -> first example URL
  private progress: CrawlProgress = {
    discovered: 0,
    crawled: 0,
    queued: 0,
    failed: 0,
  };

  constructor(config: LinkCrawlerConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.baseOrigin = new URL(config.baseUrl).origin;
  }

  /**
   * Start crawling from the base URL.
   */
  async crawl(): Promise<CrawlResult> {
    const startTime = Date.now();
    let cancelled = false;

    try {
      // Launch browser
      this.browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      // Emit crawl start event
      if (this.config.runId) {
        eventEmitter.emitCrawlStart(this.config.runId, this.config.baseUrl);
      }

      // Add start URL to queue
      this.addToQueue(this.config.baseUrl, 0, 'start');

      // Process queue with concurrency control
      while (this.queue.length > 0 && this.progress.crawled < this.config.maxPages) {
        // Check for cancellation
        if (this.config.abortController?.signal.aborted) {
          cancelled = true;
          break;
        }

        // Take up to 'concurrency' items from queue
        const batch = this.queue.splice(0, this.config.concurrency);

        // Update queue count
        this.progress.queued = this.queue.length;

        // Crawl batch in parallel
        await Promise.all(
          batch.map(async (item) => {
            if (this.progress.crawled >= this.config.maxPages) return;
            if (this.config.abortController?.signal.aborted) return;

            await this.crawlPage(item.url, item.depth, item.foundOn);
          })
        );
      }

      // Emit crawl complete event
      if (this.config.runId) {
        eventEmitter.emitCrawlComplete(this.config.runId, this.progress, cancelled);
      }

    } finally {
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }
    }

    return {
      links: Array.from(this.discovered.values()),
      progress: this.progress,
      durationMs: Date.now() - startTime,
      cancelled,
    };
  }

  /**
   * Get current progress.
   */
  getProgress(): CrawlProgress {
    return { ...this.progress };
  }

  /**
   * Get discovered links.
   */
  getDiscoveredLinks(): DiscoveredLink[] {
    return Array.from(this.discovered.values());
  }

  /**
   * Crawl a single page and extract links.
   */
  private async crawlPage(url: string, depth: number, foundOn: string): Promise<void> {
    // Mark as visited
    this.visited.add(url);

    // Update link status to crawling
    const existingLink = this.discovered.get(url);
    if (existingLink) {
      existingLink.status = 'crawling';
    }

    // Update progress
    this.progress.currentUrl = url;

    let context: BrowserContext | null = null;
    let page: Page | null = null;

    try {
      // Create browser context and page
      context = await this.browser!.newContext({
        viewport: { width: 1280, height: 720 },
      });

      page = await context.newPage();

      // Navigate to page
      await page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: this.config.timeout,
      });

      // Apply stability controls (minimal - just wait for basic load)
      const stabilityController = new StabilityController({
        ...DEFAULT_STABILITY_OPTIONS,
        waitForNetworkIdle: false,
        waitForImages: false,
        additionalWaitMs: 500, // Brief wait for SPAs
      });

      try {
        await stabilityController.prepare(page);
      } catch (stabilityError) {
        // Log stability errors but continue - don't let them block crawling
        console.warn(`[LinkCrawler] Stability warning for ${url}:`, stabilityError instanceof Error ? stabilityError.message : String(stabilityError));
      }

      // Extract all links from the page
      const links = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll('a[href]'));
        return anchors.map((a) => ({
          href: a.getAttribute('href') || '',
          text: a.textContent?.trim().slice(0, 100) || '',
        }));
      });

      // Process extracted links
      let linksFoundCount = 0;
      for (const link of links) {
        if (this.processLink(link.href, link.text, url, depth + 1)) {
          linksFoundCount++;
        }
      }

      // Update discovered link status
      if (existingLink) {
        existingLink.status = 'crawled';
        existingLink.linksFoundCount = linksFoundCount;
      }

      this.progress.crawled++;

      // Emit page complete event
      if (this.config.runId) {
        eventEmitter.emitCrawlPageComplete(this.config.runId, url, linksFoundCount, this.progress);
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[LinkCrawler] Failed to crawl ${url}:`, errorMessage);

      // Update link status to failed
      if (existingLink) {
        existingLink.status = 'failed';
        existingLink.error = errorMessage;
      }

      this.progress.failed++;

      // Emit error event
      if (this.config.runId) {
        eventEmitter.emitCrawlError(
          this.config.runId,
          url,
          errorMessage
        );
      }
    } finally {
      // Cleanup
      if (page) {
        try { await page.close(); } catch { /* ignore */ }
      }
      if (context) {
        try { await context.close(); } catch { /* ignore */ }
      }
    }
  }

  /**
   * Process a discovered link.
   * Returns true if this is a new link that was added.
   */
  private processLink(href: string, linkText: string, foundOn: string, depth: number): boolean {
    // Skip empty hrefs
    if (!href) return false;

    // Resolve relative URLs
    let absoluteUrl: URL;
    try {
      absoluteUrl = new URL(href, foundOn);
    } catch {
      return false; // Invalid URL
    }

    // Only crawl same-origin links
    if (absoluteUrl.origin !== this.baseOrigin) {
      return false;
    }

    // Get normalized URL (without hash)
    const normalizedUrl = `${absoluteUrl.origin}${absoluteUrl.pathname}${absoluteUrl.search}`;

    // Check exclude patterns
    for (const pattern of this.config.excludePatterns) {
      if (pattern.test(normalizedUrl) || pattern.test(href)) {
        return false;
      }
    }

    // Check include patterns (if any are specified, URL must match at least one)
    if (this.config.includePatterns.length > 0) {
      const matchesInclude = this.config.includePatterns.some(
        (pattern) => pattern.test(normalizedUrl) || pattern.test(href)
      );
      if (!matchesInclude) {
        return false;
      }
    }

    // Check if already discovered
    if (this.discovered.has(normalizedUrl)) {
      return false;
    }

    // Detect dynamic route patterns
    const { isDynamic, pattern } = this.detectDynamicRoute(absoluteUrl.pathname);

    // If this is a dynamic route and we already have an example, skip
    // BUT: Always allow parent static routes (e.g., /runs even if /runs/[id] was seen)
    if (isDynamic && pattern && this.dynamicPatterns.has(pattern)) {
      // Check if this might be a static parent route of a dynamic pattern
      // e.g., /settings should not be blocked by /settings/[id]
      const isStaticParentOfDynamic = !isDynamic && Array.from(this.dynamicPatterns.keys()).some(
        existingPattern => existingPattern.startsWith(absoluteUrl.pathname + '/')
      );

      if (!isStaticParentOfDynamic) {
        return false;
      }
    }

    // Also allow static routes that could be parent listing pages of dynamic routes
    // e.g., /runs is a listing page, /runs/[id] is a detail page - both should be crawled
    const isStaticListingCandidate = !isDynamic && Array.from(this.dynamicPatterns.keys()).some(
      existingPattern => existingPattern.startsWith(absoluteUrl.pathname + '/')
    );
    if (isStaticListingCandidate) {
      console.log(`[LinkCrawler] Allowing static listing page: ${absoluteUrl.pathname} (has dynamic children)`);
    }

    // Record dynamic pattern
    if (isDynamic && pattern) {
      this.dynamicPatterns.set(pattern, normalizedUrl);
    }

    // Infer route type
    const inferredType = this.inferRouteType(absoluteUrl.pathname, linkText);

    // Create discovered link
    const discoveredLink: DiscoveredLink = {
      url: normalizedUrl,
      path: absoluteUrl.pathname,
      foundOn,
      depth,
      linkText: linkText || undefined,
      inferredType,
      isDynamic,
      dynamicPattern: pattern,
      status: depth <= this.config.maxDepth ? 'queued' : 'discovered',
    };

    // Add to discovered map
    this.discovered.set(normalizedUrl, discoveredLink);
    this.progress.discovered++;

    // Emit link found event
    if (this.config.runId) {
      eventEmitter.emitCrawlLinkFound(this.config.runId, discoveredLink, this.progress);
    }

    // Add to queue if within depth limit and not visited
    if (depth <= this.config.maxDepth && !this.visited.has(normalizedUrl)) {
      this.addToQueue(normalizedUrl, depth, foundOn);
    }

    return true;
  }

  /**
   * Add URL to crawl queue.
   */
  private addToQueue(url: string, depth: number, foundOn: string): void {
    if (!this.visited.has(url) && !this.queue.some((q) => q.url === url)) {
      this.queue.push({ url, depth, foundOn });
      this.progress.queued = this.queue.length;
    }
  }

  /**
   * Detect if a path is a dynamic route and extract its pattern.
   *
   * Examples:
   * - /blog/my-post-title -> { isDynamic: true, pattern: '/blog/[slug]' }
   * - /products/123 -> { isDynamic: true, pattern: '/products/[id]' }
   * - /about -> { isDynamic: false, pattern: undefined }
   */
  private detectDynamicRoute(path: string): { isDynamic: boolean; pattern?: string } {
    const segments = path.split('/').filter(Boolean);

    // Patterns that indicate dynamic segments
    const dynamicPatterns = [
      /^\d+$/, // Numeric IDs: /products/123
      /^[a-f0-9]{8,}$/i, // UUIDs or hashes: /items/a1b2c3d4e5
      /^[a-z0-9]+-[a-z0-9-]+$/i, // Slugs: /blog/my-post-title
      /^\d{4}-\d{2}-\d{2}/, // Dates: /posts/2024-01-15
    ];

    let isDynamic = false;
    const patternSegments: string[] = [];

    for (const segment of segments) {
      let matched = false;

      for (const pattern of dynamicPatterns) {
        if (pattern.test(segment)) {
          isDynamic = true;
          matched = true;

          // Determine placeholder name based on pattern
          if (/^\d+$/.test(segment)) {
            patternSegments.push('[id]');
          } else if (/^[a-f0-9]{8,}$/i.test(segment)) {
            patternSegments.push('[uuid]');
          } else if (/^\d{4}-\d{2}-\d{2}/.test(segment)) {
            patternSegments.push('[date]');
          } else {
            patternSegments.push('[slug]');
          }
          break;
        }
      }

      if (!matched) {
        patternSegments.push(segment);
      }
    }

    return {
      isDynamic,
      pattern: isDynamic ? '/' + patternSegments.join('/') : undefined,
    };
  }

  /**
   * Infer the type of a route based on its path and link text.
   */
  private inferRouteType(path: string, linkText: string): RouteType {
    const pathLower = path.toLowerCase();
    const textLower = linkText.toLowerCase();

    // Landing pages
    if (path === '/' || pathLower === '/home') {
      return 'landing';
    }

    // Form pages
    if (
      pathLower.includes('/contact') ||
      pathLower.includes('/signup') ||
      pathLower.includes('/signin') ||
      pathLower.includes('/login') ||
      pathLower.includes('/register') ||
      pathLower.includes('/checkout') ||
      pathLower.includes('/subscribe') ||
      textLower.includes('sign up') ||
      textLower.includes('contact')
    ) {
      return 'form';
    }

    // Listing pages
    if (
      pathLower.match(/\/(blog|posts|articles|products|items|categories|tags)$/) ||
      pathLower.includes('/search') ||
      pathLower.includes('/browse') ||
      textLower.includes('all ') ||
      textLower.includes('view all')
    ) {
      return 'listing';
    }

    // Detail pages (dynamic routes are usually detail pages)
    const { isDynamic } = this.detectDynamicRoute(path);
    if (isDynamic) {
      return 'detail';
    }

    // Utility pages
    if (
      pathLower.includes('/privacy') ||
      pathLower.includes('/terms') ||
      pathLower.includes('/legal') ||
      pathLower.includes('/cookies') ||
      pathLower.includes('/sitemap') ||
      pathLower.includes('/404') ||
      pathLower.includes('/500')
    ) {
      return 'utility';
    }

    // Content pages (static informational)
    if (
      pathLower.includes('/about') ||
      pathLower.includes('/services') ||
      pathLower.includes('/features') ||
      pathLower.includes('/pricing') ||
      pathLower.includes('/team') ||
      pathLower.includes('/faq') ||
      pathLower.includes('/help')
    ) {
      return 'content';
    }

    return 'unknown';
  }
}

/**
 * Create and start a link crawler.
 */
export async function crawlLinks(config: LinkCrawlerConfig): Promise<CrawlResult> {
  const crawler = new LinkCrawler(config);
  return crawler.crawl();
}
