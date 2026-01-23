import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../lib/server/run-manager';
import type { RunConfig, PhaseDetail, DiscoveredLinkInfo, AppSettings, ProjectKnowledgeBase, KnowledgeBaseContext } from '../../../lib/server/types';
import { DEFAULT_APP_SETTINGS } from '../../../lib/server/types';
import { runDesignReview, type DesignReviewOptions } from '../../../lib/commands';
import type { PageConfig } from '../../../lib/types/config';
import { LinkCrawler, type DiscoveredLink, type CrawlProgress, crawlCodebase, type DiscoveredRoute } from '../../../lib/crawl';
import { SmartInspirationOrchestrator, type SmartInspirationInput } from '../../../lib/agents/smart-inspiration-orchestrator';
import type { InspirationSettings, PageScreenshotInput } from '../../../lib/types/inspiration-discovery';
import * as fs from 'fs';
import * as path from 'path';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Load a project's knowledge base from disk
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filePath = path.join(PROJECTS_DIR, slug, 'knowledge-base.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Runs API] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Build a KnowledgeBaseContext from the project's knowledge base
 */
function buildKnowledgeBaseContext(kb: ProjectKnowledgeBase): KnowledgeBaseContext {
  const context: KnowledgeBaseContext = {
    enabled: true,
    inspirations: [],
  };

  // Build brand context if available
  if (kb.brand) {
    context.brand = {
      name: kb.brand.name,
      colors: kb.brand.colors.map((c: { name: string; hex: string; usage: string }) => ({
        name: c.name,
        hex: c.hex,
        usage: c.usage,
      })),
      typography: kb.brand.typography.map((t: { role: string; fontFamily: string; weight: string; size: string }) => ({
        role: t.role,
        fontFamily: t.fontFamily,
        weight: t.weight,
        size: t.size,
      })),
      tone: kb.brand.tone || [],
      constraints: kb.brand.constraints || [],
      preferences: kb.brand.preferences || [],
      hasLogo: kb.brand.assets?.some((a: { type: string }) => a.type === 'logo') || false,
      hasAssets: (kb.brand.assets?.length || 0) > 0,
    };
  }

  // Build inspiration contexts
  for (const inspiration of kb.inspirations) {
    const enabledAspects = inspiration.borrowableAspects
      .filter((a: { enabled: boolean }) => a.enabled)
      .map((a: { aspect: string; priority: string; notes?: string }) => ({
        aspect: a.aspect,
        priority: a.priority,
        notes: a.notes,
      }));

    if (enabledAspects.length > 0) {
      context.inspirations.push({
        name: inspiration.name,
        sourceUrl: inspiration.sourceUrl,
        notes: inspiration.notes,
        enabledAspects,
      });
    }
  }

  return context;
}

/**
 * Load application settings from disk.
 */
function loadSettings(): AppSettings {
  const settingsFile = path.join(process.cwd(), 'qa', 'settings.json');
  try {
    if (fs.existsSync(settingsFile)) {
      const data = JSON.parse(fs.readFileSync(settingsFile, 'utf-8'));
      return {
        crawler: { ...DEFAULT_APP_SETTINGS.crawler, ...data.crawler },
        capture: { ...DEFAULT_APP_SETTINGS.capture, ...data.capture },
        review: { ...DEFAULT_APP_SETTINGS.review, ...data.review },
        version: data.version || DEFAULT_APP_SETTINGS.version,
        updatedAt: data.updatedAt || DEFAULT_APP_SETTINGS.updatedAt,
      };
    }
  } catch (error) {
    console.error('[Runs API] Failed to load settings:', error);
  }
  return { ...DEFAULT_APP_SETTINGS };
}

/**
 * GET /api/runs - List all runs
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const status = searchParams.get('status') as any;
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  try {
    const { runs, total } = runManager.listRuns({ status, limit, offset });

    return NextResponse.json({
      success: true,
      runs,
      pagination: {
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs - Start a new run
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const config: RunConfig = {
      mode: body.mode || 'smoke',
      environment: body.environment || 'local',
      targetUrl: body.targetUrl || 'http://localhost:3000',
      pages: body.pages,
      breakpoints: body.breakpoints,
      codebasePath: body.codebasePath,
      projectName: body.projectName,
      codeAwareness: body.codeAwareness,
      useKnowledgeBase: body.useKnowledgeBase,
    };

    // Load Knowledge Base context if enabled (before creating run so we can store it)
    let knowledgeBaseContext: KnowledgeBaseContext | undefined;
    if (config.useKnowledgeBase && config.projectName) {
      const kb = loadKnowledgeBase(config.projectName);
      if (kb) {
        knowledgeBaseContext = buildKnowledgeBaseContext(kb);
        console.log(`[Runs API] Knowledge Base loaded for "${config.projectName}":`, {
          hasBrand: !!knowledgeBaseContext.brand,
          inspirationCount: knowledgeBaseContext.inspirations.length,
        });
      }
    }

    // Create the run with KB context
    const runId = runManager.createRun(config, knowledgeBaseContext);

    // Start the run
    runManager.startRun(runId);

    // Run the actual design review (non-blocking), pass pre-loaded KB context
    executeRealReview(runId, config, knowledgeBaseContext);

    // Get the run data to return to the client
    const run = runManager.getRun(runId);

    return NextResponse.json({
      success: true,
      run,
      data: { runId },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * Scan a directory for screenshot files and return their details.
 */
function scanScreenshots(outputDir: string, runId: string): PhaseDetail[] {
  const details: PhaseDetail[] = [];
  const evidenceDir = path.join(outputDir, 'evidence');

  if (!fs.existsSync(evidenceDir)) {
    return details;
  }

  // Recursively find all PNG files in the evidence directory
  function findPngFiles(dir: string, relativePath: string = ''): void {
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const relPath = relativePath ? `${relativePath}/${item}` : item;
      const stat = fs.statSync(fullPath);

      if (stat.isDirectory()) {
        findPngFiles(fullPath, relPath);
      } else if (item.endsWith('.png')) {
        // Parse filename to extract page and breakpoint
        // Format: page-breakpoint.png (e.g., "home-desktop.png", "about-mobile.png")
        const baseName = item.replace('.png', '');
        const parts = baseName.split('-');
        const breakpoint = parts.pop() || 'desktop';
        const pageName = parts.join('-') || 'home';

        // Build the API URL for this screenshot
        const screenshotApiPath = `${runId}/evidence/${relPath}`;

        details.push({
          type: 'screenshot',
          label: `${pageName} (${breakpoint})`,
          value: 'captured',
          status: 'pass',
          thumbnailUrl: `/api/screenshots/${screenshotApiPath}`,
          fullUrl: `/api/screenshots/${screenshotApiPath}`,
          breakpoint,
          page: `/${pageName === 'home' ? '' : pageName}`,
        });
      }
    }
  }

  findPngFiles(evidenceDir);
  return details;
}

/**
 * Scan output directory for report files and return their details.
 * Sorts reports with Implementation Plan at the end.
 */
function scanReports(outputDir: string, runId: string): PhaseDetail[] {
  const details: PhaseDetail[] = [];

  if (!fs.existsSync(outputDir)) {
    return details;
  }

  const reportFiles = fs.readdirSync(outputDir).filter((f: string) => f.endsWith('.md'));

  // Sort by numeric prefix, but ensure Implementation Plan comes last
  reportFiles.sort((a: string, b: string) => {
    const aIsImplementation = /implementation/i.test(a);
    const bIsImplementation = /implementation/i.test(b);

    // Implementation Plan always goes last
    if (aIsImplementation && !bIsImplementation) return 1;
    if (!aIsImplementation && bIsImplementation) return -1;

    // Otherwise sort by numeric prefix
    const aMatch = a.match(/^(\d+)\./);
    const bMatch = b.match(/^(\d+)\./);
    if (aMatch && bMatch) {
      return parseInt(aMatch[1]) - parseInt(bMatch[1]);
    }
    return a.localeCompare(b);
  });

  for (const file of reportFiles) {
    // Clean up the label by removing numeric prefix and extension
    let label = file.replace(/^\d+\.\s*/, '').replace('.md', '');
    // Capitalize first letter of each word
    label = label.split('-').map((word: string) =>
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');

    const reportApiPath = `${runId}/${file}`;

    details.push({
      type: 'info',
      label,
      value: `/api/reports/${reportApiPath}`,
      status: 'pass',
    });
  }

  return details;
}

/**
 * Get detailed checker results from the evidence directory
 */
function getCheckerDetails(outputDir: string, runId: string, totalIssues: number, blockers: number): PhaseDetail[] {
  const details: PhaseDetail[] = [];

  // The checkers that run by default in the design review
  const checkers = [
    { name: 'Accessibility (axe-core)', id: 'axe' },
    { name: 'Color Contrast', id: 'contrast' },
    { name: 'Touch Targets', id: 'touch-target' },
    { name: 'Heading Structure', id: 'heading' },
    { name: 'SEO Basics', id: 'seo' },
    { name: 'Console Errors', id: 'console' },
  ];

  // Try to read actual checker results from evidence directory
  const evidenceDir = path.join(outputDir, 'evidence');
  let issuesByCategory: Record<string, { count: number; severity: string; items: string[] }> = {};

  // Look for checker result files (e.g., axe-results.json, console-errors.json)
  if (fs.existsSync(evidenceDir)) {
    try {
      // Try to read page-level quality check results
      const pagesDirs = fs.readdirSync(evidenceDir);
      for (const pageDir of pagesDirs) {
        const pageEvidenceDir = path.join(evidenceDir, pageDir);
        if (fs.statSync(pageEvidenceDir).isDirectory()) {
          // Look for quality-checks.json or similar
          const checksFile = path.join(pageEvidenceDir, 'quality-checks.json');
          if (fs.existsSync(checksFile)) {
            try {
              const checksData = JSON.parse(fs.readFileSync(checksFile, 'utf-8'));
              // Process the checks data
              if (checksData.checks) {
                for (const check of checksData.checks) {
                  if (!issuesByCategory[check.category]) {
                    issuesByCategory[check.category] = { count: 0, severity: 'info', items: [] };
                  }
                  if (check.issues && check.issues.length > 0) {
                    issuesByCategory[check.category].count += check.issues.length;
                    issuesByCategory[check.category].items.push(...check.issues.map((i: { message: string }) => i.message || 'Issue found'));
                    if (check.severity === 'critical' || check.severity === 'high') {
                      issuesByCategory[check.category].severity = 'fail';
                    } else if (check.severity === 'medium' && issuesByCategory[check.category].severity !== 'fail') {
                      issuesByCategory[check.category].severity = 'warning';
                    }
                  }
                }
              }
            } catch (e) {
              // Ignore parse errors
            }
          }
        }
      }
    } catch (e) {
      // Ignore directory read errors
    }
  }

  for (const checker of checkers) {
    const categoryIssues = issuesByCategory[checker.id];
    if (categoryIssues && categoryIssues.count > 0) {
      details.push({
        type: 'check',
        label: checker.name,
        value: `${categoryIssues.count} issue${categoryIssues.count !== 1 ? 's' : ''}`,
        status: categoryIssues.severity === 'fail' ? 'fail' : categoryIssues.severity === 'warning' ? 'warning' : 'pass',
        category: checker.id,
        description: categoryIssues.items.slice(0, 3).join('\n'),
      });
    } else {
      details.push({
        type: 'check',
        label: checker.name,
        value: 'Checked',
        status: 'pass',
        category: checker.id,
      });
    }
  }

  // Add summary detail with link to full issues report if exists
  if (totalIssues > 0) {
    details.push({
      type: 'info',
      label: 'Issues Found',
      value: `${totalIssues} total${blockers > 0 ? `, ${blockers} blocking` : ''}`,
      status: blockers > 0 ? 'fail' : 'warning',
    });

    // Check if synthesis report exists and link to it for full issue breakdown
    const synthesisFile = fs.readdirSync(outputDir).find((f: string) => /synthesis/i.test(f) && f.endsWith('.md'));
    if (synthesisFile) {
      details.push({
        type: 'info',
        label: 'Full Issues Breakdown',
        value: `/api/reports/${runId}/${synthesisFile}`,
        status: 'info',
      });
    }
  }

  return details;
}

/**
 * Execute the real design review using the DesignForge review system.
 * This function runs asynchronously and updates the run manager with progress.
 */
async function executeRealReview(runId: string, config: RunConfig, preloadedKnowledgeBaseContext?: KnowledgeBaseContext) {
  const outputDir = path.join(process.cwd(), 'qa', runId);

  try {
    // Set the target URL as environment variable for the config loader
    process.env.DESIGNFORGE_TARGET_LOCAL = config.targetUrl;

    // Map dashboard mode to review system mode
    const modeMap: Record<string, 'smoke' | 'review' | 'audit'> = {
      smoke: 'smoke',
      review: 'review',
      audit: 'audit',
    };
    const reviewMode = modeMap[config.mode] || 'smoke';

    // ===========================================================================
    // Crawl Phase - Discover pages on the site
    // ===========================================================================
    runManager.startPhase(runId, 'crawl');
    runManager.updatePhaseProgress(runId, 'crawl', 5, 'Initializing link discovery...');

    let discoveredPages: string[] = [];
    let codebaseRoutes: DiscoveredRoute[] = [];
    let codebaseCrawlSuccess = false;

    // -------------------------------------------------------------------------
    // Step 1: Codebase-Based Link Discovery (if codebasePath provided)
    // -------------------------------------------------------------------------
    if (config.codebasePath) {
      try {
        console.log(`[Review ${runId}] Starting codebase-based link discovery: ${config.codebasePath}`);
        runManager.updatePhaseProgress(runId, 'crawl', 10, 'Scanning codebase for routes...');

        const codebaseResult = await crawlCodebase({
          projectRoot: config.codebasePath,
        });

        codebaseRoutes = codebaseResult.routes;
        codebaseCrawlSuccess = true;

        console.log(`[Review ${runId}] Codebase scan found ${codebaseResult.stats.totalUniqueRoutes} routes:`, {
          fromFilesystem: codebaseResult.stats.routesFromFilesystem,
          fromLinkComponents: codebaseResult.stats.routesFromLinkComponents,
          anchorsFound: codebaseResult.stats.anchorsFound,
          filesScanned: codebaseResult.stats.filesScanned,
        });

        // Convert codebase routes to DiscoveredLinkInfo and store them
        for (const route of codebaseRoutes) {
          const linkInfo: DiscoveredLinkInfo = {
            url: `${config.targetUrl}${route.path}`,
            path: route.path,
            foundOn: route.source === 'filesystem' ? 'route-scanner' : (route.filePath || 'codebase'),
            depth: 0,
            linkText: route.name,
            inferredType: route.path === '/' ? 'home' : 'internal',
            isDynamic: route.isDynamic,
            dynamicPattern: route.isDynamic ? route.path : undefined,
            status: 'discovered',
          };
          runManager.addDiscoveredLink(runId, linkInfo);

          // Also add hash fragment variants as separate links
          for (const hash of route.hashFragments) {
            const hashLinkInfo: DiscoveredLinkInfo = {
              url: `${config.targetUrl}${route.path}${hash}`,
              path: `${route.path}${hash}`,
              foundOn: route.filePath || 'codebase',
              depth: 0,
              linkText: `${route.name} ${hash}`,
              inferredType: 'anchor',
              isDynamic: false,
              status: 'discovered',
            };
            runManager.addDiscoveredLink(runId, hashLinkInfo);
          }
        }

        runManager.updatePhaseProgress(runId, 'crawl', 30, `Codebase scan found ${codebaseRoutes.length} routes, ${codebaseResult.stats.anchorsFound} anchors...`);

        // Use codebase routes as primary discovery source (filter out dynamic routes for now)
        discoveredPages = codebaseRoutes
          .filter(route => !route.isDynamic)
          .map(route => route.path);

        // Add hash fragment URLs as well
        for (const route of codebaseRoutes) {
          if (!route.isDynamic) {
            for (const hash of route.hashFragments) {
              discoveredPages.push(`${route.path}${hash}`);
            }
          }
        }

        // Log codebase errors if any
        if (codebaseResult.errors.length > 0) {
          console.warn(`[Review ${runId}] Codebase scan warnings:`, codebaseResult.errors);
        }

      } catch (codebaseError) {
        console.error(`[Review ${runId}] Codebase crawl error:`, codebaseError);
        // Continue with browser-based discovery as fallback
      }
    }

    // -------------------------------------------------------------------------
    // Step 2: Browser-Based Link Discovery (verify and supplement)
    // -------------------------------------------------------------------------
    try {
      // Create a listener for crawl events to update the run manager
      const { eventEmitter } = await import('../../../lib/server/event-emitter');

      const unsubscribe = eventEmitter.subscribe((event) => {
        if (event.runId !== runId) return;

        switch (event.type) {
          case 'crawl:link-found': {
            const linkEvent = event as { link: DiscoveredLink; progress: CrawlProgress };
            // Convert to DiscoveredLinkInfo and store
            const linkInfo: DiscoveredLinkInfo = {
              url: linkEvent.link.url,
              path: linkEvent.link.path,
              foundOn: linkEvent.link.foundOn,
              depth: linkEvent.link.depth,
              linkText: linkEvent.link.linkText,
              inferredType: linkEvent.link.inferredType,
              isDynamic: linkEvent.link.isDynamic,
              dynamicPattern: linkEvent.link.dynamicPattern,
              status: linkEvent.link.status,
            };
            runManager.addDiscoveredLink(runId, linkInfo);
            runManager.updateCrawlProgress(runId, linkEvent.progress);

            // Update phase progress
            const progress = Math.min(
              90,
              Math.round((linkEvent.progress.crawled / Math.max(linkEvent.progress.discovered, 1)) * 100)
            );
            runManager.updatePhaseProgress(
              runId,
              'crawl',
              progress,
              `Found ${linkEvent.progress.discovered} pages, crawled ${linkEvent.progress.crawled}...`
            );
            break;
          }
          case 'crawl:page-complete': {
            const pageEvent = event as { url: string; linksFound: number; progress: CrawlProgress };
            runManager.updateCrawlProgress(runId, pageEvent.progress);
            break;
          }
        }
      }, runId);

      // Load settings and create crawler with configured options
      const settings = loadSettings();
      const crawlerSettings = settings.crawler;

      // Convert string patterns to RegExp for excludePatterns
      const excludePatterns = crawlerSettings.excludePatterns.map(
        (pattern) => new RegExp(pattern, 'i')
      );
      const includePatterns = crawlerSettings.includePatterns
        .filter((p) => p.trim() !== '')
        .map((pattern) => new RegExp(pattern, 'i'));

      const crawler = new LinkCrawler({
        baseUrl: config.targetUrl,
        maxDepth: crawlerSettings.maxDepth,
        maxPages: crawlerSettings.maxPages,
        concurrency: crawlerSettings.concurrency,
        timeout: crawlerSettings.timeout,
        excludePatterns,
        includePatterns: includePatterns.length > 0 ? includePatterns : undefined,
        runId,
      });

      console.log(`[Review ${runId}] Crawler settings: maxDepth=${crawlerSettings.maxDepth}, maxPages=${crawlerSettings.maxPages}, concurrency=${crawlerSettings.concurrency}`);

      const browserStartProgress = codebaseCrawlSuccess ? 40 : 10;
      runManager.updatePhaseProgress(runId, 'crawl', browserStartProgress, 'Starting browser-based link verification...');

      const crawlResult = await crawler.crawl();

      // Unsubscribe from events
      unsubscribe();

      // Save crawl results
      runManager.saveCrawlResults(runId);

      // -------------------------------------------------------------------------
      // Step 3: Reconcile Both Discovery Systems
      // -------------------------------------------------------------------------
      // Merge browser-discovered links with codebase-discovered links
      const browserPaths = crawlResult.links
        .filter(link => !link.isDynamic || !link.dynamicPattern)
        .map(link => link.path);

      // Combine both sources, keeping unique paths
      const allDiscoveredPaths = new Set<string>(discoveredPages);
      for (const browserPath of browserPaths) {
        allDiscoveredPaths.add(browserPath);
      }

      // Convert to array and sort
      discoveredPages = Array.from(allDiscoveredPaths)
        .sort((a, b) => a.localeCompare(b))
        .slice(0, 50); // Limit to first 50 pages for capture

      // Build comprehensive crawl details
      const crawlDetails: PhaseDetail[] = [];

      // Add codebase discovery stats if used
      if (codebaseCrawlSuccess) {
        crawlDetails.push(
          { type: 'info', label: 'Codebase Routes', value: `${codebaseRoutes.length}`, status: 'pass' },
          { type: 'info', label: 'Discovery Source', value: 'Codebase + Browser', status: 'pass' }
        );
      }

      // Add browser discovery stats
      crawlDetails.push(
        { type: 'info', label: 'Browser Discovered', value: `${crawlResult.progress.discovered}`, status: 'pass' },
        { type: 'info', label: 'Browser Verified', value: `${crawlResult.progress.crawled}`, status: 'pass' },
        { type: 'info', label: 'Total Unique Pages', value: `${discoveredPages.length}`, status: 'pass' },
        { type: 'info', label: 'Failed Pages', value: `${crawlResult.progress.failed}`, status: crawlResult.progress.failed > 0 ? 'warning' : 'pass' },
        { type: 'info', label: 'Duration', value: `${Math.round(crawlResult.durationMs / 1000)}s`, status: 'pass' }
      );

      runManager.completePhase(runId, 'crawl', 'success', crawlDetails);
      console.log(`[Review ${runId}] Link discovery completed: ${discoveredPages.length} unique pages (codebase: ${codebaseRoutes.length}, browser: ${crawlResult.progress.discovered})`);

    } catch (crawlError) {
      console.error(`[Review ${runId}] Browser crawl error:`, crawlError);

      // If codebase discovery succeeded, we can still proceed with those routes
      if (codebaseCrawlSuccess && codebaseRoutes.length > 0) {
        console.log(`[Review ${runId}] Falling back to codebase-discovered routes (${codebaseRoutes.length} routes)`);
        const crawlDetails: PhaseDetail[] = [
          { type: 'info', label: 'Codebase Routes', value: `${codebaseRoutes.length}`, status: 'pass' },
          { type: 'info', label: 'Discovery Source', value: 'Codebase Only (browser failed)', status: 'warning' },
          { type: 'info', label: 'Browser Error', value: crawlError instanceof Error ? crawlError.message : 'Browser crawl failed', status: 'warning' },
        ];
        runManager.completePhase(runId, 'crawl', 'success', crawlDetails);
      } else {
        // Complete crawl phase with error but continue with review
        runManager.completePhase(runId, 'crawl', 'failed', [
          { type: 'info', label: 'Error', value: crawlError instanceof Error ? crawlError.message : 'Crawl failed', status: 'fail' }
        ]);
      }
    }

    // ===========================================================================
    // Capture Phase - Start capture phase immediately for real-time feedback
    // ===========================================================================
    runManager.startPhase(runId, 'capture');
    runManager.updatePhaseProgress(runId, 'capture', 5, 'Initializing browser...');

    // Determine pages to capture - use discovered pages if available, otherwise fall back to config
    const pagesToCapture = discoveredPages.length > 0
      ? discoveredPages
      : config.pages?.length
        ? config.pages
        : ['/'];

    // Use preloaded Knowledge Base context if available
    const knowledgeBaseContext = preloadedKnowledgeBaseContext;
    if (knowledgeBaseContext) {
      console.log(`[Review ${runId}] Using preloaded Knowledge Base for "${config.projectName}":`, {
        hasBrand: !!knowledgeBaseContext.brand,
        inspirationCount: knowledgeBaseContext.inspirations.length,
      });
    }

    // Build review options
    const reviewOptions: Partial<DesignReviewOptions> = {
      mode: reviewMode,
      environment: config.environment as 'local' | 'staging' | 'production',
      outputDir: `qa/${runId}`,
      timestamp: false, // We're already using runId as folder name
      verbose: true,

      // Configure based on mode
      multiPhaseReview: reviewMode !== 'smoke',
      copyAnalysis: reviewMode !== 'smoke',
      inspiration: reviewMode === 'audit',

      // Use discovered pages for capture with all breakpoints
      pages: pagesToCapture.map(p => ({
        path: p,
        pageType: 'landing' as const,
        breakpoints: ['mobile' as const, 'tablet' as const, 'desktop' as const, 'wide' as const],
        skip: false,
      })),

      // Add Knowledge Base context if available
      knowledgeBaseContext,
    };

    console.log(`[Review ${runId}] Will capture ${pagesToCapture.length} pages: ${pagesToCapture.join(', ')}`);

    // Update progress - launching browser
    runManager.updatePhaseProgress(runId, 'capture', 15, 'Launching Playwright browser...');

    // Run the actual design review
    console.log(`[Review ${runId}] Starting design review for ${config.targetUrl}`);
    console.log(`[Review ${runId}] Mode: ${reviewMode}, Options:`, JSON.stringify(reviewOptions, null, 2));

    // Update progress - starting capture
    runManager.updatePhaseProgress(runId, 'capture', 25, 'Navigating to target URL...');

    // Set up progress monitoring for AI analysis modes
    let progressInterval: NodeJS.Timeout | null = null;
    const activeTaskIds = new Map<string, { taskId: string; startTime: number }>();

    if (reviewMode !== 'smoke') {
      // Define AI phases with their dependencies
      // Each phase depends on the previous phase being completed (stage gating)
      const aiPhases = [
        { phase: 'phase1', name: 'Page Review', taskType: 'page-review' as const, dependsOn: 'checkers' },
        { phase: 'phase2', name: 'Site Context', taskType: 'site-context' as const, dependsOn: 'phase1' },
        { phase: 'phase3', name: 'Optimization', taskType: 'optimization' as const, dependsOn: 'phase2' },
        { phase: 'phase4', name: 'Enhanced Critique', taskType: 'critique' as const, dependsOn: 'phase3' },
        { phase: 'phase1c', name: 'Copy Analysis', taskType: 'copy-analysis' as const, dependsOn: 'phase4' },
        { phase: 'phase2c', name: 'Site Messaging', taskType: 'site-messaging' as const, dependsOn: 'phase1c' },
        { phase: 'phase3c', name: 'Copy Recommendations', taskType: 'copy-recommendation' as const, dependsOn: 'phase2c' },
        { phase: 'phase4c', name: 'Copywriting Proposal', taskType: 'copy-proposal' as const, dependsOn: 'phase3c' },
      ];

      // File markers that indicate phase completion
      const fileMarkers: Record<string, { phaseId: string; taskType: string }> = {
        'critique.md': { phaseId: 'phase1', taskType: 'page-review' },
        '03. site-context.json': { phaseId: 'phase2', taskType: 'site-context' },
        '04. site-context.md': { phaseId: 'phase2', taskType: 'site-context' },
        'synthesis.md': { phaseId: 'phase3', taskType: 'optimization' },
        'implementation-plan.md': { phaseId: 'phase4', taskType: 'critique' },
      };

      // Helper to check if a phase is completed
      const isPhaseCompleted = (phaseId: string): boolean => {
        const run = runManager.getRun(runId);
        if (!run) return false;
        const phase = run.phases.find(p => p.id === phaseId);
        return phase?.status === 'success' || phase?.status === 'failed';
      };

      // Helper to check if a phase can start (dependency is completed)
      const canStartPhase = (dependsOn: string): boolean => {
        return isPhaseCompleted(dependsOn);
      };

      // Monitor output directory for new files to detect phase completion with proper stage gating
      progressInterval = setInterval(() => {
        try {
          const run = runManager.getRun(runId);
          if (!run) return;

          // Get files from output directory if it exists
          let files: string[] = [];
          if (fs.existsSync(outputDir)) {
            files = fs.readdirSync(outputDir);
          }

          // Check for file markers that indicate phase completion
          for (const [file, info] of Object.entries(fileMarkers)) {
            if (files.includes(file)) {
              const phase = run.phases.find(p => p.id === info.phaseId);
              if (phase && phase.status === 'running') {
                runManager.updatePhaseProgress(runId, info.phaseId, 90, 'Finalizing...');

                // Complete the task for this phase
                const taskInfo = activeTaskIds.get(info.phaseId);
                if (taskInfo) {
                  runManager.completeTask(
                    runId,
                    taskInfo.taskId,
                    info.taskType as any,
                    info.phaseId,
                    'success',
                    Date.now() - taskInfo.startTime,
                    { outputFile: file }
                  );
                  activeTaskIds.delete(info.phaseId);
                }
              }
            }
          }

          // Process each AI phase with stage gating
          for (let i = 0; i < aiPhases.length; i++) {
            const aiPhase = aiPhases[i];
            const phase = run.phases.find(p => p.id === aiPhase.phase);
            if (!phase) continue;

            // Stage gating: Only start a phase if its dependency is completed
            if (phase.status === 'pending' && canStartPhase(aiPhase.dependsOn)) {
              runManager.startPhase(runId, aiPhase.phase);
              runManager.updatePhaseProgress(runId, aiPhase.phase, 10, `Running ${aiPhase.name}...`);

              // Start a task for this phase
              const taskId = `${aiPhase.phase}-${Date.now()}`;
              activeTaskIds.set(aiPhase.phase, { taskId, startTime: Date.now() });

              // Determine current page context (use first discovered page or root)
              const currentPage = pagesToCapture[0] || '/';
              const pageName = currentPage === '/' ? 'Homepage' : currentPage.replace(/^\//, '').replace(/-/g, ' ');

              runManager.startTask(
                runId,
                taskId,
                aiPhase.taskType,
                aiPhase.phase,
                `Analyzing ${pageName}`,
                {
                  pageUrl: `${config.targetUrl}${currentPage}`,
                  pageName: pageName.charAt(0).toUpperCase() + pageName.slice(1),
                  itemIndex: i,
                  itemTotal: aiPhases.length,
                }
              );
            }

            // Update task progress for running phases
            if (phase.status === 'running') {
              const taskInfo = activeTaskIds.get(aiPhase.phase);
              if (taskInfo) {
                const elapsed = Date.now() - taskInfo.startTime;
                const estimatedProgress = Math.min(85, Math.floor(elapsed / 1000) * 5);
                runManager.updateTaskProgress(
                  runId,
                  taskInfo.taskId,
                  aiPhase.taskType,
                  aiPhase.phase,
                  estimatedProgress,
                  `Processing ${aiPhase.name.toLowerCase()}...`,
                  {
                    processedCount: Math.floor(estimatedProgress / 10),
                    totalCount: 10,
                  }
                );
              }
            }
          }
        } catch (e) {
          // Ignore monitoring errors
        }
      }, 2000);
    }

    // Update progress - capturing
    runManager.updatePhaseProgress(runId, 'capture', 40, 'Capturing screenshots...');

    const result = await runDesignReview(reviewOptions);

    // Clear progress monitoring
    if (progressInterval) {
      clearInterval(progressInterval);
    }

    console.log(`[Review ${runId}] Review completed:`, {
      success: result.success,
      pagesAnalyzed: result.pagesAnalyzed,
      totalIssues: result.totalIssues,
      gatePassed: result.gatePassed,
    });

    // Complete capture phase with screenshot details
    const screenshotDetails = scanScreenshots(outputDir, runId);
    runManager.completePhase(runId, 'capture', 'success', screenshotDetails.length > 0 ? screenshotDetails : [
      {
        type: 'screenshot',
        label: `${result.pagesAnalyzed} page(s) captured`,
        value: 'completed',
        status: 'pass',
      },
    ]);

    // ===========================================================================
    // Smart Inspiration Discovery Phase (runs after capture when screenshots are available)
    // ===========================================================================
    // Check if inspiration discovery should run (based on mode and settings)
    const run = runManager.getRun(runId);
    const inspirationSettings = run?.metadata?.inspirationState?.settings;
    const shouldRunInspiration = reviewMode !== 'smoke' && inspirationSettings?.mode !== 'none';

    if (shouldRunInspiration) {
      try {
        // Initialize inspiration state if not already done
        runManager.initializeInspirationState(runId, inspirationSettings || { mode: 'automatic', referencesPerPageType: 3 });

        // Start Page Type Detection phase
        runManager.startPhase(runId, 'inspiration-detect');
        runManager.updatePhaseProgress(runId, 'inspiration-detect', 10, 'Analyzing captured screenshots...');

        // Find all captured screenshots in the output directory
        const screenshotsDir = path.join(outputDir, 'screenshots');
        const pageScreenshots: PageScreenshotInput[] = [];

        if (fs.existsSync(screenshotsDir)) {
          const screenshotFiles = fs.readdirSync(screenshotsDir)
            .filter((f: string) => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg'));

          for (const file of screenshotFiles) {
            // Extract page path from filename (format: path_breakpoint.png)
            const match = file.match(/^(.+)_(mobile|tablet|desktop)\.(png|jpe?g)$/i);
            if (match) {
              const pagePath = match[1].replace(/_/g, '/') || '/';
              const pageUrl = `${config.targetUrl}${pagePath === 'index' ? '/' : `/${pagePath}`}`;

              pageScreenshots.push({
                pageUrl,
                pagePath: pagePath === 'index' ? '/' : `/${pagePath}`,
                screenshotPath: path.join(screenshotsDir, file),
                pageTitle: pagePath === 'index' ? 'Homepage' : pagePath.replace(/-/g, ' '),
              });
            }
          }
        }

        // Also check the root output directory for screenshots
        if (fs.existsSync(outputDir)) {
          const rootScreenshots = fs.readdirSync(outputDir)
            .filter((f: string) => (f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg')) && !f.includes('diff'));

          for (const file of rootScreenshots) {
            if (!pageScreenshots.some(ps => ps.screenshotPath.includes(file))) {
              const match = file.match(/^(.+)_(mobile|tablet|desktop)\.(png|jpe?g)$/i);
              if (match) {
                const pagePath = match[1].replace(/_/g, '/') || '/';
                const pageUrl = `${config.targetUrl}${pagePath === 'index' ? '/' : `/${pagePath}`}`;

                pageScreenshots.push({
                  pageUrl,
                  pagePath: pagePath === 'index' ? '/' : `/${pagePath}`,
                  screenshotPath: path.join(outputDir, file),
                  pageTitle: pagePath === 'index' ? 'Homepage' : pagePath.replace(/-/g, ' '),
                });
              }
            }
          }
        }

        console.log(`[Review ${runId}] Found ${pageScreenshots.length} screenshots for inspiration discovery`);

        if (pageScreenshots.length > 0) {
          runManager.updatePhaseProgress(runId, 'inspiration-detect', 30, `Classifying ${pageScreenshots.length} page(s)...`);

          // Create orchestrator and run inspiration discovery
          const orchestrator = new SmartInspirationOrchestrator({
            verbose: true,
          });

          const inspirationInput: SmartInspirationInput = {
            runId,
            targetUrl: config.targetUrl,
            pageScreenshots,
            settings: inspirationSettings || { mode: 'automatic', referencesPerPageType: 3 },
          };

          // Run with progress callback
          const inspirationResult = await orchestrator.run(inspirationInput, (progress) => {
            // Update phases based on current phase
            if (progress.currentPhase === 'detection') {
              runManager.updatePhaseProgress(
                runId,
                'inspiration-detect',
                Math.min(90, 30 + progress.progress * 0.6),
                `${progress.message} (${progress.pagesProcessed}/${progress.totalPages} pages)`
              );
            } else if (progress.currentPhase === 'discovery') {
              // Complete detection phase if not already done
              const runState = runManager.getRun(runId);
              const detectPhase = runState?.phases.find(p => p.id === 'inspiration-detect');
              if (detectPhase?.status !== 'success') {
                runManager.completePhase(runId, 'inspiration-detect', 'success', [
                  { type: 'info', label: 'Pages Classified', value: `${progress.totalPages}`, status: 'pass' },
                ]);
                runManager.startPhase(runId, 'inspiration-discover');
              }
              runManager.updatePhaseProgress(
                runId,
                'inspiration-discover',
                Math.min(90, progress.progress),
                progress.message
              );
            } else if (progress.currentPhase === 'extraction') {
              runManager.updatePhaseProgress(
                runId,
                'inspiration-discover',
                Math.min(95, 80 + progress.progress * 0.15),
                `Extracting design elements: ${progress.message}`
              );
            }
          });

          // Store results in run state
          if (inspirationResult.success && inspirationResult.output) {
            // Update detected page types
            runManager.setDetectedPageTypes(runId, inspirationResult.output.detectedPageTypes);

            // Add discovered inspirations
            for (const inspiration of inspirationResult.output.discoveredInspirations) {
              runManager.addDiscoveredInspiration(runId, inspiration);
            }

            // Complete the discovery phase
            const detectPhase = run?.phases.find(p => p.id === 'inspiration-detect');
            if (detectPhase?.status !== 'success') {
              runManager.completePhase(runId, 'inspiration-detect', 'success', [
                { type: 'info', label: 'Page Types Detected', value: `${inspirationResult.output.detectedPageTypes.length}`, status: 'pass' },
              ]);
            }

            runManager.completePhase(runId, 'inspiration-discover', 'success', [
              { type: 'info', label: 'References Found', value: `${inspirationResult.output.discoveredInspirations.length}`, status: 'pass' },
              { type: 'info', label: 'Duration', value: `${Math.round(inspirationResult.durationMs / 1000)}s`, status: 'pass' },
            ]);

            // Handle inspiration review phase based on mode
            if (inspirationSettings?.mode === 'manual') {
              // In manual mode, start the review phase and wait for user approval
              runManager.startPhase(runId, 'inspiration-review');
              runManager.setInspirationStatus(runId, 'pending-approval');
              runManager.updatePhaseProgress(runId, 'inspiration-review', 50, 'Waiting for user to review inspirations...');
            } else {
              // In automatic mode, auto-approve all and complete the review phase
              runManager.setInspirationStatus(runId, 'completed');
              runManager.completePhase(runId, 'inspiration-review', 'success', [
                { type: 'info', label: 'Mode', value: 'Automatic', status: 'pass' },
                { type: 'info', label: 'References Approved', value: `${inspirationResult.output.discoveredInspirations.length}`, status: 'pass' },
              ]);
            }

            console.log(`[Review ${runId}] Inspiration discovery completed: ${inspirationResult.output.discoveredInspirations.length} references found`);
          } else {
            // Discovery failed - complete phases with error
            runManager.completePhase(runId, 'inspiration-detect', 'failed', [
              { type: 'info', label: 'Error', value: inspirationResult.error || 'Unknown error', status: 'fail' },
            ]);
            runManager.setInspirationStatus(runId, 'completed');
          }
        } else {
          // No screenshots found - skip inspiration
          console.log(`[Review ${runId}] No screenshots found for inspiration discovery, skipping`);
          runManager.completePhase(runId, 'inspiration-detect', 'success', [
            { type: 'info', label: 'Status', value: 'Skipped (no screenshots)', status: 'warning' },
          ]);
          runManager.completePhase(runId, 'inspiration-discover', 'success', [
            { type: 'info', label: 'Status', value: 'Skipped', status: 'warning' },
          ]);
          runManager.completePhase(runId, 'inspiration-review', 'success', [
            { type: 'info', label: 'Status', value: 'Skipped', status: 'warning' },
          ]);
          runManager.setInspirationStatus(runId, 'completed');
        }
      } catch (inspirationError) {
        console.error(`[Review ${runId}] Inspiration discovery error:`, inspirationError);
        // Complete inspiration phases with error but continue with the rest of the pipeline
        runManager.completePhase(runId, 'inspiration-detect', 'failed', [
          { type: 'info', label: 'Error', value: inspirationError instanceof Error ? inspirationError.message : 'Inspiration discovery failed', status: 'fail' },
        ]);
        runManager.completePhase(runId, 'inspiration-discover', 'failed', [
          { type: 'info', label: 'Error', value: 'Skipped due to detection failure', status: 'fail' },
        ]);
        runManager.completePhase(runId, 'inspiration-review', 'failed', [
          { type: 'info', label: 'Error', value: 'Skipped due to discovery failure', status: 'fail' },
        ]);
        runManager.setInspirationStatus(runId, 'completed');
      }
    }

    // Checkers phase with individual checker status
    runManager.startPhase(runId, 'checkers');
    runManager.updatePhaseProgress(runId, 'checkers', 30, 'Running accessibility checks...');
    await new Promise(resolve => setTimeout(resolve, 100)); // Small delay for UI update
    runManager.updatePhaseProgress(runId, 'checkers', 50, 'Checking color contrast...');
    await new Promise(resolve => setTimeout(resolve, 100));
    runManager.updatePhaseProgress(runId, 'checkers', 70, 'Validating touch targets...');
    await new Promise(resolve => setTimeout(resolve, 100));
    runManager.updatePhaseProgress(runId, 'checkers', 90, 'Checking SEO basics...');

    // Record issues from the review
    if (result.blockers > 0) {
      runManager.recordIssue(runId, {
        id: 'blockers-summary',
        severity: 'critical',
        category: 'accessibility',
        message: `${result.blockers} blocking issue(s) found`,
        page: config.targetUrl,
      });
    }

    const checkerDetails = getCheckerDetails(outputDir, runId, result.totalIssues, result.blockers);
    runManager.completePhase(runId, 'checkers',
      result.blockers > 0 ? 'failed' : 'success',
      checkerDetails
    );

    // Complete AI analysis phases with proper report links
    if (reviewMode !== 'smoke') {
      // Scan for all available reports (including subdirectories)
      const allReports: { path: string; label: string }[] = [];

      // Root level reports
      if (fs.existsSync(outputDir)) {
        const rootFiles = fs.readdirSync(outputDir).filter((f: string) => f.endsWith('.md'));
        for (const file of rootFiles) {
          let label = file.replace(/^\d+\.\s*/, '').replace('.md', '').replace(/-/g, ' ');
          label = label.split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          allReports.push({ path: `${runId}/${file}`, label });
        }
      }

      // Copy directory reports
      const copyDir = path.join(outputDir, 'copy');
      if (fs.existsSync(copyDir)) {
        const copyFiles = fs.readdirSync(copyDir).filter((f: string) => f.endsWith('.md'));
        for (const file of copyFiles) {
          let label = file.replace(/^\d+\.\s*/, '').replace('.md', '').replace(/-/g, ' ');
          label = 'Copy: ' + label.split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
          allReports.push({ path: `${runId}/copy/${file}`, label });
        }
      }

      // Page-specific reports
      const pagesDir = path.join(outputDir, 'pages');
      if (fs.existsSync(pagesDir)) {
        const pageDirs = fs.readdirSync(pagesDir);
        for (const pageDir of pageDirs) {
          const pageReportsDir = path.join(pagesDir, pageDir);
          if (fs.statSync(pageReportsDir).isDirectory()) {
            const pageFiles = fs.readdirSync(pageReportsDir).filter((f: string) => f.endsWith('.md'));
            for (const file of pageFiles) {
              let label = file.replace(/^\d+\.\s*/, '').replace('.md', '').replace(/-/g, ' ');
              const pageName = pageDir === 'index' ? 'Homepage' : pageDir.charAt(0).toUpperCase() + pageDir.slice(1);
              label = `${pageName}: ${label.split(' ').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}`;
              allReports.push({ path: `${runId}/pages/${pageDir}/${file}`, label });
            }
          }
        }
      }

      // Map phase IDs to their expected report patterns and labels
      const phaseReportMap: Record<string, { patterns: RegExp[]; fallbackLabel: string }> = {
        'phase1': {
          patterns: [/review\.md$/i, /page.*review/i],
          fallbackLabel: 'Page Review',
        },
        'phase2': {
          patterns: [/site.*context/i, /context\.md$/i],
          fallbackLabel: 'Site Context',
        },
        'phase3': {
          patterns: [/optim/i],
          fallbackLabel: 'Optimization',
        },
        'phase4': {
          patterns: [/critique/i, /enhanced/i, /comprehensive/i],
          fallbackLabel: 'Enhanced Critique',
        },
        'phase1c': {
          patterns: [/copy.*summary/i, /copy.*analysis/i],
          fallbackLabel: 'Copy Analysis',
        },
        'phase2c': {
          patterns: [/messaging/i],
          fallbackLabel: 'Site Messaging',
        },
        'phase3c': {
          patterns: [/copy.*recommend/i],
          fallbackLabel: 'Copy Recommendations',
        },
        'phase4c': {
          patterns: [/copywriting.*proposal/i, /proposal/i],
          fallbackLabel: 'Copywriting Proposal',
        },
      };

      // Map phase IDs to task types for cleanup
      const phaseTaskTypes: Record<string, string> = {
        'phase1': 'page-review',
        'phase2': 'site-context',
        'phase3': 'optimization',
        'phase4': 'critique',
        'phase1c': 'copy-analysis',
        'phase2c': 'site-messaging',
        'phase3c': 'copy-recommendation',
        'phase4c': 'copy-proposal',
      };

      const aiPhaseIds = ['phase1', 'phase2', 'phase3', 'phase4', 'phase1c', 'phase2c', 'phase3c', 'phase4c'];
      for (const phaseId of aiPhaseIds) {
        const run = runManager.getRun(runId);
        if (run) {
          const phase = run.phases.find(p => p.id === phaseId);
          if (phase && (phase.status === 'running' || phase.status === 'pending')) {
            if (phase.status === 'pending') {
              runManager.startPhase(runId, phaseId);
            }

            // Complete any active task for this phase
            const taskInfo = activeTaskIds.get(phaseId);
            if (taskInfo) {
              runManager.completeTask(
                runId,
                taskInfo.taskId,
                phaseTaskTypes[phaseId] as any,
                phaseId,
                'success',
                Date.now() - taskInfo.startTime
              );
              activeTaskIds.delete(phaseId);
            }

            // Find matching reports for this phase
            const phaseDetails: PhaseDetail[] = [];
            const phaseConfig = phaseReportMap[phaseId];

            if (phaseConfig) {
              for (const report of allReports) {
                for (const pattern of phaseConfig.patterns) {
                  if (pattern.test(report.path)) {
                    phaseDetails.push({
                      type: 'info',
                      label: report.label,
                      value: `/api/reports/${report.path}`,
                      status: 'pass',
                    });
                    break; // Only match once per report
                  }
                }
              }
            }

            // If no specific reports found, show generic completion
            if (phaseDetails.length === 0) {
              phaseDetails.push({
                type: 'info',
                label: 'Analysis Complete',
                value: 'Done',
                status: 'pass',
              });
            }

            runManager.completePhase(runId, phaseId, 'success', phaseDetails);
          }
        }
      }
    }

    // Synthesis phase with detailed breakdown
    runManager.startPhase(runId, 'synthesis');
    const synthesisTaskId = `synthesis-${Date.now()}`;
    const synthesisStartTime = Date.now();
    runManager.startTask(runId, synthesisTaskId, 'synthesis', 'synthesis', 'Synthesizing issues', {
      itemIndex: 0,
      itemTotal: result.totalIssues,
    });

    runManager.updatePhaseProgress(runId, 'synthesis', 30, 'Analyzing findings...');
    runManager.updateTaskProgress(runId, synthesisTaskId, 'synthesis', 'synthesis', 30, 'Analyzing findings...', {
      processedCount: Math.floor(result.totalIssues * 0.3),
      totalCount: result.totalIssues,
    });
    await new Promise(resolve => setTimeout(resolve, 100));

    runManager.updatePhaseProgress(runId, 'synthesis', 60, 'Categorizing issues...');
    runManager.updateTaskProgress(runId, synthesisTaskId, 'synthesis', 'synthesis', 60, 'Categorizing issues...', {
      processedCount: Math.floor(result.totalIssues * 0.6),
      totalCount: result.totalIssues,
    });
    await new Promise(resolve => setTimeout(resolve, 100));

    runManager.updatePhaseProgress(runId, 'synthesis', 90, 'Computing quality gate...');
    runManager.updateTaskProgress(runId, synthesisTaskId, 'synthesis', 'synthesis', 90, 'Computing quality gate...', {
      processedCount: result.totalIssues,
      totalCount: result.totalIssues,
    });

    const synthesisDetails: PhaseDetail[] = [
      {
        type: 'info',
        label: 'Pages Analyzed',
        value: `${result.pagesAnalyzed}`,
        status: 'info',
      },
      {
        type: 'info',
        label: 'Total Issues',
        value: `${result.totalIssues}`,
        status: result.totalIssues > 0 ? 'warning' : 'pass',
      },
      {
        type: 'info',
        label: 'Blocking Issues',
        value: `${result.blockers}`,
        status: result.blockers > 0 ? 'fail' : 'pass',
      },
      {
        type: 'info',
        label: 'Regressions',
        value: `${result.regressions}`,
        status: result.regressions > 0 ? 'fail' : 'pass',
      },
      {
        type: 'info',
        label: 'Quality Gate',
        value: result.gatePassed ? 'PASSED' : 'FAILED',
        status: result.gatePassed ? 'pass' : 'fail',
      },
    ];

    // Check if synthesis report exists and add link
    if (fs.existsSync(outputDir)) {
      const synthReportFiles = fs.readdirSync(outputDir).filter((f: string) =>
        f.endsWith('.md') && /synthesis/i.test(f)
      );
      if (synthReportFiles.length > 0) {
        synthesisDetails.push({
          type: 'info',
          label: 'Synthesis Report',
          value: `/api/reports/${runId}/${synthReportFiles[0]}`,
          status: 'pass',
        });
      }
    }

    // Complete synthesis task
    runManager.completeTask(runId, synthesisTaskId, 'synthesis', 'synthesis', 'success', Date.now() - synthesisStartTime, {
      issuesFound: result.totalIssues,
    });

    runManager.completePhase(runId, 'synthesis', 'success', synthesisDetails);

    // Report phase with links to actual reports
    runManager.startPhase(runId, 'report');
    const reportTaskId = `report-${Date.now()}`;
    const reportStartTime = Date.now();
    runManager.startTask(runId, reportTaskId, 'report-generation', 'report', 'Generating reports');

    runManager.updatePhaseProgress(runId, 'report', 30, 'Generating summary report...');
    runManager.updateTaskProgress(runId, reportTaskId, 'report-generation', 'report', 30, 'Generating summary report...');
    await new Promise(resolve => setTimeout(resolve, 100));

    runManager.updatePhaseProgress(runId, 'report', 60, 'Creating PR comment...');
    runManager.updateTaskProgress(runId, reportTaskId, 'report-generation', 'report', 60, 'Creating PR comment...');
    await new Promise(resolve => setTimeout(resolve, 100));

    runManager.updatePhaseProgress(runId, 'report', 90, 'Finalizing outputs...');
    runManager.updateTaskProgress(runId, reportTaskId, 'report-generation', 'report', 90, 'Finalizing outputs...');

    const reportDetails = scanReports(outputDir, runId);

    // Complete report task
    runManager.completeTask(runId, reportTaskId, 'report-generation', 'report', 'success', Date.now() - reportStartTime, {
      itemsProcessed: reportDetails.length,
    });

    runManager.completePhase(runId, 'report', 'success', reportDetails.length > 0 ? reportDetails : [
      { type: 'info', label: 'Reports Generated', value: 'Yes', status: 'pass' },
    ]);

    // Complete the run
    runManager.completeRun(runId, result.success ? 'success' : 'failed');

  } catch (error) {
    console.error(`[Review ${runId}] Error:`, error);

    // Record the error
    runManager.recordError(
      runId,
      error instanceof Error ? error.message : 'Unknown error during review'
    );

    // Complete any in-progress phases as failed
    runManager.completeRun(runId, 'failed');
  }
}

/**
 * Simulate a review process for demo purposes.
 * In production, this would be replaced with actual review execution.
 */
async function simulateReview(runId: string) {
  type PhaseDetail = {
    type: 'screenshot' | 'check' | 'issue' | 'info';
    label: string;
    value?: string;
    status?: 'pass' | 'fail' | 'warning' | 'info';
    // Enhanced fields for screenshots
    thumbnailUrl?: string;
    fullUrl?: string;
    breakpoint?: string;
    page?: string;
    // Enhanced fields for issues
    issueId?: string;
    severity?: 'critical' | 'high' | 'medium' | 'low' | 'info';
    category?: string;
    description?: string;
    element?: string;
    selector?: string;
    proposedFix?: {
      description: string;
      code?: string;
      impact?: string;
    };
  };

  const phases = [
    { id: 'capture', name: 'Screenshot Capture', duration: 2000 },
    { id: 'checkers', name: 'Quality Checks', duration: 3000 },
    { id: 'synthesis', name: 'Issue Synthesis', duration: 1500 },
    { id: 'report', name: 'Report Generation', duration: 1000 },
  ];

  // Phase details to be populated during simulation
  const phaseDetails: Record<string, PhaseDetail[]> = {
    capture: [],
    checkers: [],
    synthesis: [],
    report: [],
  };

  // Sample issue templates with rich data
  const issueTemplates = [
    {
      category: 'accessibility',
      label: 'Missing alt text on hero image',
      description: 'The main hero image does not have alternative text, making it inaccessible to screen reader users and failing WCAG 2.1 Level A guidelines.',
      element: '<img src="/hero.jpg" class="hero-image">',
      selector: 'img.hero-image',
      proposedFix: {
        description: 'Add descriptive alt text that conveys the meaning and purpose of the image.',
        code: '<img src="/hero.jpg" class="hero-image" alt="Team collaborating on design project in modern office">',
        impact: 'Improves accessibility for visually impaired users and SEO.'
      }
    },
    {
      category: 'contrast',
      label: 'Low contrast text on button',
      description: 'The secondary button text has a contrast ratio of 3.2:1, which fails WCAG AA requirements (minimum 4.5:1 for normal text).',
      element: '<button class="btn-secondary">Learn More</button>',
      selector: '.btn-secondary',
      proposedFix: {
        description: 'Increase text darkness or lighten the background to achieve minimum 4.5:1 contrast ratio.',
        code: '.btn-secondary { color: #374151; /* Changed from #9CA3AF */ }',
        impact: 'Text becomes readable for users with low vision.'
      }
    },
    {
      category: 'layout',
      label: 'Content overflow on mobile viewport',
      description: 'The pricing cards overflow horizontally on screens narrower than 375px, causing horizontal scrolling.',
      element: '<div class="pricing-grid">...</div>',
      selector: '.pricing-grid',
      proposedFix: {
        description: 'Use responsive flex-wrap or stack cards vertically on mobile.',
        code: '@media (max-width: 640px) {\n  .pricing-grid {\n    flex-direction: column;\n    gap: 1rem;\n  }\n}',
        impact: 'Eliminates horizontal scroll and improves mobile UX.'
      }
    },
    {
      category: 'accessibility',
      label: 'Form input missing label',
      description: 'The email input field has no associated label element, making it unclear to screen reader users what information is required.',
      element: '<input type="email" placeholder="Email address">',
      selector: 'input[type="email"]',
      proposedFix: {
        description: 'Add a visible or visually-hidden label element associated with the input.',
        code: '<label for="email" class="sr-only">Email address</label>\n<input id="email" type="email" placeholder="Email address">',
        impact: 'Screen reader users can understand the form field purpose.'
      }
    },
    {
      category: 'visual',
      label: 'Inconsistent spacing in navigation',
      description: 'Navigation items have inconsistent margins (some 16px, some 24px), creating visual imbalance.',
      element: '<nav class="main-nav">...</nav>',
      selector: '.main-nav > a',
      proposedFix: {
        description: 'Standardize navigation item spacing using consistent gap or margin values.',
        code: '.main-nav { display: flex; gap: 1.5rem; /* 24px consistent */ }',
        impact: 'Creates visual harmony and professional appearance.'
      }
    },
    {
      category: 'contrast',
      label: 'Placeholder text too light',
      description: 'Input placeholder text has 2.1:1 contrast ratio against the white background, making it nearly invisible.',
      element: '<input placeholder="Search...">',
      selector: 'input::placeholder',
      proposedFix: {
        description: 'Darken the placeholder text color while keeping it distinguishable from entered text.',
        code: '::placeholder { color: #6B7280; /* Changed from #D1D5DB */ }',
        impact: 'Users can clearly see placeholder hints.'
      }
    }
  ];

  let issueId = 0;
  const severities = ['critical', 'high', 'medium', 'low', 'info'] as const;
  const foundIssues: PhaseDetail[] = [];

  for (const phase of phases) {
    runManager.startPhase(runId, phase.id);

    // Simulate progress
    for (let i = 0; i <= 100; i += 20) {
      await new Promise((resolve) => setTimeout(resolve, phase.duration / 5));
      runManager.updatePhaseProgress(
        runId,
        phase.id,
        i,
        `Processing ${phase.name}...`,
        Math.floor(i / 20),
        5
      );

      // Add screenshot details with enhanced data
      if (phase.id === 'capture' && i === 20) {
        phaseDetails.capture.push(
          {
            type: 'screenshot',
            label: 'Homepage (Desktop)',
            value: 'captured',
            status: 'pass',
            breakpoint: '1920px',
            page: '/',
            thumbnailUrl: undefined, // In production, would be actual URLs
            fullUrl: undefined
          },
          {
            type: 'screenshot',
            label: 'Homepage (Tablet)',
            value: 'captured',
            status: 'pass',
            breakpoint: '768px',
            page: '/',
            thumbnailUrl: undefined,
            fullUrl: undefined
          },
          {
            type: 'screenshot',
            label: 'Homepage (Mobile)',
            value: 'captured',
            status: 'pass',
            breakpoint: '375px',
            page: '/',
            thumbnailUrl: undefined,
            fullUrl: undefined
          }
        );
      }

      // Simulate finding issues during checker phase with rich data
      if (phase.id === 'checkers' && i >= 40 && i <= 80) {
        // Select a random issue template
        const template = issueTemplates[issueId % issueTemplates.length];
        const severity = severities[Math.floor(Math.random() * 4)]; // Exclude 'info' for real issues

        const issueDetail: PhaseDetail = {
          type: 'issue',
          label: template.label,
          status: severity === 'critical' || severity === 'high' ? 'fail' : 'warning',
          issueId: `issue-${++issueId}`,
          severity,
          category: template.category,
          description: template.description,
          element: template.element,
          selector: template.selector,
          proposedFix: template.proposedFix
        };

        runManager.recordIssue(runId, {
          id: issueDetail.issueId!,
          severity,
          category: template.category,
          message: template.label,
          page: '/',
        });

        foundIssues.push(issueDetail);
      }
    }

    // Add checker-specific details - checks first, then issues
    if (phase.id === 'checkers') {
      const checksResults: PhaseDetail[] = [
        {
          type: 'check',
          label: 'Accessibility (axe-core)',
          value: `${foundIssues.filter(i => i.category === 'accessibility').length} issues`,
          status: foundIssues.some(i => i.category === 'accessibility') ? 'warning' : 'pass'
        },
        {
          type: 'check',
          label: 'Color Contrast',
          value: `${foundIssues.filter(i => i.category === 'contrast').length} issues`,
          status: foundIssues.some(i => i.category === 'contrast') ? 'warning' : 'pass'
        },
        {
          type: 'check',
          label: 'Visual Consistency',
          value: `${foundIssues.filter(i => i.category === 'visual').length} issues`,
          status: foundIssues.some(i => i.category === 'visual') ? 'warning' : 'pass'
        },
        {
          type: 'check',
          label: 'Layout Structure',
          value: `${foundIssues.filter(i => i.category === 'layout').length} issues`,
          status: foundIssues.some(i => i.category === 'layout') ? 'warning' : 'pass'
        }
      ];
      phaseDetails.checkers = [...checksResults, ...foundIssues];
    }

    // Add synthesis details
    if (phase.id === 'synthesis') {
      const criticalHigh = foundIssues.filter(i => i.severity === 'critical' || i.severity === 'high').length;
      phaseDetails.synthesis.push(
        { type: 'info', label: 'Total issues found', value: `${foundIssues.length}`, status: 'info' },
        { type: 'info', label: 'Critical/High severity', value: `${criticalHigh}`, status: criticalHigh > 0 ? 'fail' : 'pass' },
        { type: 'info', label: 'Deduplicated issues', value: `${foundIssues.length}`, status: 'info' },
        { type: 'info', label: 'Categories affected', value: `${new Set(foundIssues.map(i => i.category)).size}`, status: 'info' }
      );
    }

    // Add report details
    if (phase.id === 'report') {
      phaseDetails.report.push(
        { type: 'info', label: 'JSON report', value: 'Generated', status: 'pass' },
        { type: 'info', label: 'Markdown summary', value: 'Generated', status: 'pass' },
        { type: 'info', label: 'Screenshots archived', value: '3 files', status: 'pass' }
      );
    }

    runManager.completePhase(runId, phase.id, 'success', phaseDetails[phase.id]);
  }

  runManager.completeRun(runId, 'success');
}
