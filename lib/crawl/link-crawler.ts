/**
 * DesignForge Link Crawler
 *
 * Browser-based crawler that discovers pages by crawling a running website.
 * Emits real-time events as links are discovered for live UI updates.
 *
 * Uses Playwright for crawling as it requires page.evaluate() for comprehensive
 * link extraction, which agent-browser's CLI doesn't fully support.
 *
 * @module designforge/lib/crawl/link-crawler
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { StabilityController, DEFAULT_STABILITY_OPTIONS } from '../capture/stability';
import { eventEmitter } from '../server/event-emitter';
import { getResolver, type DynamicRouteResolver } from './dynamic-route-resolver';
import { registerDefaultDataSources } from './data-sources';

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
  /** Enable dynamic route resolution (default: true) */
  resolveDynamicRoutes?: boolean;
  /** Custom dynamic route resolver (uses singleton if not provided) */
  resolver?: DynamicRouteResolver;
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
  /** Hash fragments found on this URL (e.g., ['#overview', '#features']) */
  hashFragments?: string[];
  /** Original href including hash if present */
  originalHref?: string;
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

const DEFAULT_CONFIG: Required<Omit<LinkCrawlerConfig, 'baseUrl' | 'runId' | 'abortController' | 'resolver'>> = {
  maxDepth: 3,
  maxPages: 50,
  concurrency: 3,
  excludePatterns: [
    /\.(pdf|zip|png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|eot|mp4|mp3|wav|avi)$/i,
    /^mailto:/,
    /^tel:/,
    /^javascript:/,
    /^#$/,  // Only exclude empty hash links (e.g., href="#")
    // Note: Hash fragments like /settings#knowledge-base are now allowed
    // and will be normalized to their base URL (/settings)
  ],
  includePatterns: [],
  timeout: 30000,
  resolveDynamicRoutes: true,
};

// =============================================================================
// Link Crawler Class
// =============================================================================

export class LinkCrawler {
  private config: Required<Omit<LinkCrawlerConfig, 'runId' | 'abortController' | 'resolver'>> & {
    runId?: string;
    abortController?: AbortController;
    resolveDynamicRoutes: boolean;
  };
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
  private resolver: DynamicRouteResolver | null = null;

  constructor(config: LinkCrawlerConfig) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...config,
      // Ensure excludePatterns is always an array
      excludePatterns: Array.isArray(config.excludePatterns)
        ? config.excludePatterns
        : DEFAULT_CONFIG.excludePatterns,
      // Ensure includePatterns is always an array
      includePatterns: Array.isArray(config.includePatterns)
        ? config.includePatterns
        : DEFAULT_CONFIG.includePatterns,
      resolveDynamicRoutes: config.resolveDynamicRoutes ?? true,
    };
    this.baseOrigin = new URL(config.baseUrl).origin;

    // Setup dynamic route resolver if enabled
    if (this.config.resolveDynamicRoutes) {
      this.resolver = config.resolver || getResolver();
      // Register default data sources if not already registered
      if (this.resolver.getDataSourceCount() === 0) {
        registerDefaultDataSources(this.resolver);
      }
    }
  }

  /**
   * Start crawling from the base URL.
   */
  async crawl(): Promise<CrawlResult> {
    const startTime = Date.now();
    let cancelled = false;

    try {
      // Launch browser (dynamic import to avoid bundling issues)
      const { chromium } = await import('playwright');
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

      // Navigate to page - use networkidle for SPAs to ensure React hydration completes
      await page.goto(url, {
        waitUntil: 'networkidle',
        timeout: this.config.timeout,
      });

      // Apply stability controls - wait longer for SPAs to render all links
      const stabilityController = new StabilityController({
        ...DEFAULT_STABILITY_OPTIONS,
        waitForNetworkIdle: true,
        waitForImages: false,
        additionalWaitMs: 2000, // Wait for React/Next.js hydration and link rendering
      });

      try {
        await stabilityController.prepare(page);
      } catch (stabilityError) {
        // Log stability errors but continue - don't let them block crawling
        console.warn(`[LinkCrawler] Stability warning for ${url}:`, stabilityError instanceof Error ? stabilityError.message : String(stabilityError));
      }

      // Extract all links from the page - comprehensive extraction for SPAs
      const links = await page.evaluate(() => {
        const results: Array<{ href: string; text: string }> = [];
        const seen = new Set<string>();

        // 1. Standard anchor tags with href
        const anchors = Array.from(document.querySelectorAll('a[href]'));
        for (const a of anchors) {
          const href = a.getAttribute('href') || '';
          if (href && !seen.has(href)) {
            seen.add(href);
            results.push({
              href,
              text: a.textContent?.trim().slice(0, 100) || '',
            });
          }
        }

        // 2. Links with data-href attribute (common in SPAs)
        const dataHrefLinks = Array.from(document.querySelectorAll('[data-href]'));
        for (const el of dataHrefLinks) {
          const href = el.getAttribute('data-href') || '';
          if (href && !seen.has(href)) {
            seen.add(href);
            results.push({
              href,
              text: el.textContent?.trim().slice(0, 100) || '',
            });
          }
        }

        // 3. Next.js Link components often have onClick handlers
        // Look for elements with role="link" or typical nav patterns
        const navLinks = Array.from(document.querySelectorAll('nav a, header a, [role="navigation"] a'));
        for (const el of navLinks) {
          const href = el.getAttribute('href') || '';
          if (href && !seen.has(href)) {
            seen.add(href);
            results.push({
              href,
              text: el.textContent?.trim().slice(0, 100) || '',
            });
          }
        }

        // Log found links for debugging
        console.log(`[LinkCrawler] Found ${results.length} unique links on page`);

        return results;
      });

      // Process extracted links
      let linksFoundCount = 0;
      for (const link of links) {
        if (await this.processLink(link.href, link.text, url, depth + 1)) {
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
   * Check if a URL path contains bracket notation.
   */
  private hasBracketNotation(path: string): boolean {
    return /\[([^\]]+)\]/.test(path);
  }

  /**
   * Process a discovered link.
   * Returns true if this is a new link that was added.
   */
  private async processLink(href: string, linkText: string, foundOn: string, depth: number): Promise<boolean> {
    // Skip empty hrefs
    if (!href) return false;

    // Resolve relative URLs
    let absoluteUrl: URL;
    try {
      absoluteUrl = new URL(href, foundOn);
    } catch {
      console.log(`[LinkCrawler] Invalid URL: ${href}`);
      return false; // Invalid URL
    }

    // Only crawl same-origin links
    if (absoluteUrl.origin !== this.baseOrigin) {
      return false;
    }

    // Check for bracket notation and resolve if needed
    if (this.hasBracketNotation(absoluteUrl.pathname)) {
      if (this.resolver) {
        console.log(`[LinkCrawler] Detected bracket notation: ${absoluteUrl.pathname}`);
        try {
          const resolved = await this.resolver.resolveUrl(absoluteUrl.pathname);
          if (resolved && resolved.resolvedUrl !== absoluteUrl.pathname) {
            // Update the URL with resolved path
            absoluteUrl = new URL(resolved.resolvedUrl, absoluteUrl.origin);
            console.log(`[LinkCrawler] Resolved to: ${absoluteUrl.pathname}`);
          } else if (!resolved) {
            // Could not resolve - skip this URL
            console.log(`[LinkCrawler] Could not resolve bracket notation, skipping: ${href}`);
            return false;
          }
        } catch (resolveError) {
          console.warn(`[LinkCrawler] Resolution error for ${href}:`,
            resolveError instanceof Error ? resolveError.message : String(resolveError));
          return false;
        }
      } else {
        // No resolver available - skip bracket notation URLs
        console.log(`[LinkCrawler] Skipping unresolved bracket notation (no resolver): ${href}`);
        return false;
      }
    }

    // Extract hash fragment if present
    const hashFragment = absoluteUrl.hash || undefined;

    // Get normalized URL (without hash)
    const normalizedUrl = `${absoluteUrl.origin}${absoluteUrl.pathname}${absoluteUrl.search}`;

    // Check exclude patterns against normalized URL (not including hash)
    // Defensive check: ensure excludePatterns is an array
    const patterns = this.config.excludePatterns;
    if (Array.isArray(patterns)) {
      for (const pattern of patterns) {
        if (pattern.test(normalizedUrl)) {
          return false;
        }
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

    // Check if this URL was already discovered (to add hash fragments)
    const existingDiscoveredLink = this.discovered.get(normalizedUrl);
    if (existingDiscoveredLink) {
      // URL already discovered - just track the hash fragment if present
      if (hashFragment && hashFragment !== '#') {
        if (!existingDiscoveredLink.hashFragments) {
          existingDiscoveredLink.hashFragments = [];
        }
        if (!existingDiscoveredLink.hashFragments.includes(hashFragment)) {
          existingDiscoveredLink.hashFragments.push(hashFragment);
          console.log(`[LinkCrawler] Added hash fragment ${hashFragment} to ${absoluteUrl.pathname}`);
        }
      }
      return false; // Not a new link
    }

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
      originalHref: href,
      hashFragments: hashFragment && hashFragment !== '#' ? [hashFragment] : undefined,
    };

    // Log new link discovery
    console.log(`[LinkCrawler] Discovered: ${absoluteUrl.pathname} (${inferredType}, depth: ${depth})`);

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
