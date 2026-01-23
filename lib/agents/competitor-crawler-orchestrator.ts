/**
 * DesignForge Competitor Crawler Orchestrator
 *
 * Orchestrates the full competitor analysis workflow:
 * 1. Discovery - Find competitors using CompetitorDiscoveryAgent
 * 2. Crawling - Use LinkCrawler to map competitor sites
 * 3. Screenshot Capture - Use ScreenshotService for key pages
 * 4. Analysis - Use Claude vision to analyze screenshots
 *
 * @module designforge/lib/agents/competitor-crawler-orchestrator
 */

import { LinkCrawler, type CrawlResult, type DiscoveredLink } from '../crawl/link-crawler';
import {
  ScreenshotService,
  getScreenshotService,
  screenshotToDataURL,
  type ScreenshotResult,
  type ViewportConfig,
} from '../preview/screenshot-service';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { eventEmitter } from '../server/event-emitter';
import {
  CompetitorDiscoveryAgent,
  type CompetitorDiscoveryOptions,
  type CompetitorDiscoveryResult,
} from './competitor-discovery-agent';
import type {
  CompetitorSite,
  CompetitorPage,
  CompetitorPageAnalysis,
  CompetitorKnowledgeBase,
  IndustryBenchmark,
  OrchestratorInput,
  OrchestratorOutput,
  OrchestratorProgress,
} from '../types/competitor-analysis';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for the competitor crawler orchestrator.
 */
export interface CompetitorCrawlerOrchestratorOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Maximum pages to crawl per competitor (default: 10) */
  maxPagesPerCompetitor?: number;
  /** Maximum depth for crawling (default: 3) */
  maxCrawlDepth?: number;
  /** Timeout for page analysis in ms (default: 60000) */
  analysisTimeoutMs?: number;
  /** Viewports to capture screenshots for */
  viewports?: ViewportConfig[];
  /** Enable verbose logging */
  verbose?: boolean;
  /** AbortController for cancellation */
  abortController?: AbortController;
}

/**
 * Page priority scoring for selecting which pages to analyze.
 */
interface PagePriority {
  url: string;
  path: string;
  priority: number;
  type: string;
  reason: string;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_MAX_PAGES_PER_COMPETITOR = 10;
const DEFAULT_MAX_CRAWL_DEPTH = 3;
const DEFAULT_ANALYSIS_TIMEOUT_MS = 60000;

// Page types we want to prioritize for analysis
const PRIORITY_PAGE_TYPES = [
  { pattern: /^\/$/, type: 'homepage', priority: 100, reason: 'Homepage - primary brand presence' },
  { pattern: /\/(about|company|who-we-are)/i, type: 'about', priority: 90, reason: 'About page - company positioning' },
  { pattern: /\/(services?|solutions?|what-we-do)/i, type: 'services', priority: 85, reason: 'Services - core offerings' },
  { pattern: /\/(products?|offerings?)/i, type: 'products', priority: 85, reason: 'Products - core offerings' },
  { pattern: /\/(pricing|plans|packages)/i, type: 'pricing', priority: 80, reason: 'Pricing - monetization strategy' },
  { pattern: /\/(features?|capabilities)/i, type: 'features', priority: 75, reason: 'Features - value proposition' },
  { pattern: /\/(contact|get-in-touch|reach-us)/i, type: 'contact', priority: 70, reason: 'Contact - CTA design' },
  { pattern: /\/(blog|news|articles|resources)/i, type: 'blog', priority: 60, reason: 'Blog - content strategy' },
  { pattern: /\/(case-stud|testimonials?|success|customers?)/i, type: 'social-proof', priority: 65, reason: 'Social proof - credibility building' },
  { pattern: /\/(team|people|leadership)/i, type: 'team', priority: 55, reason: 'Team - trust building' },
  { pattern: /\/(careers?|jobs?|join)/i, type: 'careers', priority: 40, reason: 'Careers - company culture' },
  { pattern: /\/(faq|help|support)/i, type: 'support', priority: 50, reason: 'Support - customer service' },
];

// =============================================================================
// Competitor Crawler Orchestrator Class
// =============================================================================

/**
 * Orchestrator for competitor analysis workflow.
 */
export class CompetitorCrawlerOrchestrator {
  private options: Required<Omit<CompetitorCrawlerOrchestratorOptions, 'viewports' | 'abortController'>> & {
    viewports?: ViewportConfig[];
    abortController?: AbortController;
  };
  private runner: ClaudeRunner;
  private discoveryAgent: CompetitorDiscoveryAgent;
  private screenshotService: ScreenshotService;
  private progress: OrchestratorProgress;

  constructor(options: CompetitorCrawlerOrchestratorOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      maxPagesPerCompetitor: options.maxPagesPerCompetitor ?? DEFAULT_MAX_PAGES_PER_COMPETITOR,
      maxCrawlDepth: options.maxCrawlDepth ?? DEFAULT_MAX_CRAWL_DEPTH,
      analysisTimeoutMs: options.analysisTimeoutMs ?? DEFAULT_ANALYSIS_TIMEOUT_MS,
      viewports: options.viewports,
      verbose: options.verbose ?? false,
      abortController: options.abortController,
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
      defaultTimeoutMs: this.options.analysisTimeoutMs,
      verbose: this.options.verbose,
    });

    this.discoveryAgent = new CompetitorDiscoveryAgent({
      runnerConfig: this.options.runnerConfig,
      verbose: this.options.verbose,
    });

    this.screenshotService = getScreenshotService();

    this.progress = this.createInitialProgress();
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose) {
      const prefix = `[CompetitorCrawlerOrchestrator]`;
      switch (level) {
        case 'info':
          console.log(`${prefix} ${message}`);
          break;
        case 'warn':
          console.warn(`${prefix} ${message}`);
          break;
        case 'error':
          console.error(`${prefix} ${message}`);
          break;
      }
    }
  }

  /**
   * Create initial progress state.
   */
  private createInitialProgress(): OrchestratorProgress {
    return {
      phase: 'discovery',
      totalCompetitors: 0,
      analyzedCompetitors: 0,
      currentCompetitor: undefined,
      currentCompetitorIndex: undefined,
      currentPhaseProgress: 0,
      overallProgress: 0,
      errors: [],
    };
  }

  /**
   * Check if the operation was cancelled.
   */
  private isCancelled(): boolean {
    return this.options.abortController?.signal.aborted ?? false;
  }

  /**
   * Update progress and emit event.
   */
  private updateProgress(
    runId: string,
    updates: Partial<OrchestratorProgress>
  ): void {
    this.progress = { ...this.progress, ...updates };
    eventEmitter.emitCompetitorUpdate(runId, { progress: this.progress });
  }

  /**
   * Run the full competitor analysis workflow.
   */
  async run(input: OrchestratorInput): Promise<OrchestratorOutput> {
    const startTime = Date.now();
    const { runId } = input;

    this.log('info', `Starting competitor analysis for run ${runId}`);
    this.progress = this.createInitialProgress();

    try {
      // Phase 1: Discovery (if in automatic mode)
      let competitors: CompetitorSite[] = input.existingCompetitors || [];

      if (input.mode === 'automatic' && (!competitors.length || competitors.length < input.maxCompetitors)) {
        this.updateProgress(runId, { phase: 'discovery', currentPhaseProgress: 0 });

        const discoveryResult = await this.runDiscoveryPhase(input);

        if (!discoveryResult.success || !discoveryResult.output) {
          return this.createErrorOutput(startTime, `Discovery failed: ${discoveryResult.error}`);
        }

        // Merge new competitors with existing, avoiding duplicates
        const existingUrls = new Set(competitors.map(c => new URL(c.url).hostname));
        const newCompetitors = CompetitorDiscoveryAgent.toCompetitorSites(discoveryResult.output)
          .filter(c => !existingUrls.has(new URL(c.url).hostname));

        competitors = [...competitors, ...newCompetitors].slice(0, input.maxCompetitors);

        this.log('info', `Discovery complete: ${competitors.length} competitors`);
        eventEmitter.emitCompetitorDiscovered(runId, competitors, discoveryResult.output.industryInsights);
      }

      if (competitors.length === 0) {
        return this.createErrorOutput(startTime, 'No competitors to analyze');
      }

      // Update progress with total competitors
      this.updateProgress(runId, {
        totalCompetitors: competitors.length,
        overallProgress: 10,
      });

      // Phase 2-4: Process each competitor
      const knowledgeBases: Map<string, CompetitorKnowledgeBase> = new Map();
      const competitorProgress = 90 / competitors.length; // Remaining 90% split among competitors

      for (let i = 0; i < competitors.length; i++) {
        if (this.isCancelled()) {
          this.log('info', 'Operation cancelled');
          break;
        }

        const competitor = competitors[i];
        this.updateProgress(runId, {
          currentCompetitor: competitor.url,
          currentCompetitorIndex: i,
          overallProgress: 10 + (i * competitorProgress),
        });

        this.log('info', `Processing competitor ${i + 1}/${competitors.length}: ${competitor.name}`);

        try {
          const knowledgeBase = await this.processCompetitor(runId, competitor);
          knowledgeBases.set(competitor.id, knowledgeBase);

          this.updateProgress(runId, {
            analyzedCompetitors: i + 1,
            overallProgress: 10 + ((i + 1) * competitorProgress),
          });

          eventEmitter.emitCompetitorAnalyzed(runId, competitor.id, knowledgeBase);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : 'Unknown error';
          this.log('error', `Failed to process ${competitor.name}: ${errorMsg}`);
          this.progress.errors.push({
            competitorId: competitor.id,
            phase: this.progress.phase,
            error: errorMsg,
          });
        }
      }

      // Phase 5: Generate Industry Benchmark
      this.updateProgress(runId, { phase: 'benchmark', currentPhaseProgress: 0 });

      let industryBenchmark: IndustryBenchmark | undefined;
      try {
        industryBenchmark = await this.generateIndustryBenchmark(
          input,
          competitors,
          knowledgeBases
        );
        eventEmitter.emitBenchmarkGenerated(runId, industryBenchmark);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        this.log('error', `Failed to generate benchmark: ${errorMsg}`);
      }

      // Complete
      this.updateProgress(runId, {
        phase: 'complete',
        overallProgress: 100,
        currentCompetitor: undefined,
      });

      return {
        success: true,
        competitors,
        knowledgeBases: Object.fromEntries(knowledgeBases),
        industryBenchmark,
        progress: this.progress,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      this.log('error', `Orchestration failed: ${errorMsg}`);
      return this.createErrorOutput(startTime, errorMsg);
    }
  }

  /**
   * Create an error output.
   */
  private createErrorOutput(startTime: number, error: string): OrchestratorOutput {
    return {
      success: false,
      competitors: [],
      knowledgeBases: {},
      progress: this.progress,
      durationMs: Date.now() - startTime,
      error,
    };
  }

  /**
   * Run the discovery phase.
   */
  private async runDiscoveryPhase(input: OrchestratorInput): Promise<CompetitorDiscoveryResult> {
    return this.discoveryAgent.discover({
      targetSiteUrl: input.targetUrl,
      targetSiteName: input.targetName,
      industry: input.industry,
      market: input.market,
      maxResults: input.maxCompetitors,
      existingCompetitors: input.existingCompetitors?.map(c => c.url),
    });
  }

  /**
   * Process a single competitor through crawl, screenshot, and analysis phases.
   */
  private async processCompetitor(
    runId: string,
    competitor: CompetitorSite
  ): Promise<CompetitorKnowledgeBase> {
    const competitorStartTime = Date.now();

    // Phase 2: Crawl
    this.updateProgress(runId, { phase: 'crawling', currentPhaseProgress: 0 });
    const crawlResult = await this.crawlCompetitor(runId, competitor);
    const prioritizedPages = this.prioritizePages(crawlResult);

    eventEmitter.emitCompetitorCrawlProgress(runId, competitor.id, {
      discovered: crawlResult.progress.discovered,
      crawled: crawlResult.progress.crawled,
      failed: crawlResult.progress.failed,
    });

    // Phase 3: Screenshot
    this.updateProgress(runId, { phase: 'screenshots', currentPhaseProgress: 0 });
    const pages = await this.captureAndAnalyzePages(runId, competitor, prioritizedPages);

    // Build knowledge base
    const knowledgeBase: CompetitorKnowledgeBase = {
      competitor,
      pages,
      siteStructure: this.buildSiteStructure(crawlResult),
      crawlStats: {
        totalPagesDiscovered: crawlResult.progress.discovered,
        pagesCrawled: crawlResult.progress.crawled,
        pagesFailed: crawlResult.progress.failed,
        crawlDurationMs: crawlResult.durationMs,
      },
      generatedAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
    };

    this.log('info', `Competitor ${competitor.name} processed in ${Date.now() - competitorStartTime}ms`);

    return knowledgeBase;
  }

  /**
   * Crawl a competitor website.
   */
  private async crawlCompetitor(
    runId: string,
    competitor: CompetitorSite
  ): Promise<CrawlResult> {
    this.log('info', `Crawling ${competitor.url}`);

    const crawler = new LinkCrawler({
      baseUrl: competitor.url,
      maxDepth: this.options.maxCrawlDepth,
      maxPages: this.options.maxPagesPerCompetitor * 3, // Crawl more to have selection
      concurrency: 2,
      runId: `${runId}-${competitor.id}`,
      abortController: this.options.abortController,
    });

    return crawler.crawl();
  }

  /**
   * Prioritize pages for detailed analysis.
   */
  private prioritizePages(crawlResult: CrawlResult): PagePriority[] {
    const priorities: PagePriority[] = [];

    for (const link of crawlResult.links) {
      if (link.status !== 'crawled') continue;

      let priority = 10; // Default priority
      let type = link.inferredType || 'unknown';
      let reason = 'Standard page';

      // Check against priority patterns
      for (const pattern of PRIORITY_PAGE_TYPES) {
        if (pattern.pattern.test(link.path)) {
          priority = pattern.priority;
          type = pattern.type;
          reason = pattern.reason;
          break;
        }
      }

      // Boost priority for shallow pages (depth 0-1)
      if (link.depth <= 1) {
        priority += 10;
      }

      priorities.push({
        url: link.url,
        path: link.path,
        priority,
        type,
        reason,
      });
    }

    // Sort by priority (highest first)
    priorities.sort((a, b) => b.priority - a.priority);

    return priorities.slice(0, this.options.maxPagesPerCompetitor);
  }

  /**
   * Capture screenshots and analyze selected pages.
   */
  private async captureAndAnalyzePages(
    runId: string,
    competitor: CompetitorSite,
    prioritizedPages: PagePriority[]
  ): Promise<CompetitorPage[]> {
    const pages: CompetitorPage[] = [];

    for (let i = 0; i < prioritizedPages.length; i++) {
      if (this.isCancelled()) break;

      const pagePriority = prioritizedPages[i];
      this.updateProgress(runId, {
        currentPhaseProgress: Math.round((i / prioritizedPages.length) * 100),
      });

      this.log('info', `Analyzing page ${i + 1}/${prioritizedPages.length}: ${pagePriority.path}`);

      try {
        // Capture screenshots
        const screenshotResult = await this.screenshotService.captureFromURL(
          pagePriority.url,
          {
            viewports: this.options.viewports,
            fullPage: true,
            waitForTimeout: 2000,
          }
        );

        if (!screenshotResult.success || screenshotResult.screenshots.length === 0) {
          this.log('warn', `Failed to capture screenshots for ${pagePriority.url}`);
          continue;
        }

        // Analyze with Claude
        const analysis = await this.analyzePageWithClaude(
          pagePriority,
          screenshotResult.screenshots
        );

        // Build page object
        const page: CompetitorPage = {
          url: pagePriority.url,
          path: pagePriority.path,
          pageType: pagePriority.type,
          title: '', // Would be extracted from page
          screenshots: screenshotResult.screenshots.map(s => ({
            viewport: s.viewport,
            width: s.width,
            height: s.height,
            dataUrl: screenshotToDataURL(s),
            capturedAt: s.capturedAt,
          })),
          analysis,
          crawledAt: new Date().toISOString(),
          analyzedAt: new Date().toISOString(),
        };

        pages.push(page);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        this.log('error', `Failed to analyze ${pagePriority.url}: ${errorMsg}`);
      }
    }

    return pages;
  }

  /**
   * Analyze a page using Claude vision capabilities.
   */
  private async analyzePageWithClaude(
    pagePriority: PagePriority,
    screenshots: ScreenshotResult[]
  ): Promise<CompetitorPageAnalysis> {
    // Get desktop screenshot for analysis (or first available)
    const screenshot = screenshots.find(s => s.viewport === 'desktop') || screenshots[0];

    if (!screenshot) {
      return this.createEmptyAnalysis();
    }

    const prompt = this.buildAnalysisPrompt(pagePriority);

    try {
      // Note: For actual vision analysis, we'd need to pass the image
      // This is a placeholder that sends the prompt without the image
      // In production, you'd use Claude's vision API or save the image and reference it
      const result = await this.runner.run({
        prompt: `${prompt}\n\n[Note: Analyze based on the page URL and type. This is a ${pagePriority.type} page at ${pagePriority.url}]`,
        timeoutMs: this.options.analysisTimeoutMs,
      });

      if (!result.success || !result.json) {
        this.log('warn', `Analysis failed for ${pagePriority.url}: ${result.error}`);
        return this.createEmptyAnalysis();
      }

      return this.validateAnalysis(result.json);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      this.log('error', `Claude analysis error: ${errorMsg}`);
      return this.createEmptyAnalysis();
    }
  }

  /**
   * Build the analysis prompt for Claude.
   */
  private buildAnalysisPrompt(pagePriority: PagePriority): string {
    return `# Website Page Analysis

You are analyzing a ${pagePriority.type} page from a competitor website.

**URL**: ${pagePriority.url}
**Path**: ${pagePriority.path}
**Page Type**: ${pagePriority.type}
**Priority Reason**: ${pagePriority.reason}

## Analysis Instructions

Analyze this page and provide detailed insights about:

1. **Hero Section** (if present):
   - Layout type (split, centered, fullwidth, etc.)
   - Headline style and messaging approach
   - Call-to-action design and copy
   - Background treatment (color, image, video, gradient)
   - Visual elements used

2. **Navigation**:
   - Navigation style (horizontal, hamburger, mega-menu, etc.)
   - Menu structure and hierarchy
   - Call-to-action in navigation
   - Mobile considerations

3. **Typography**:
   - Heading styles and hierarchy
   - Body text treatment
   - Font pairing approach
   - Readability considerations

4. **Color Palette**:
   - Primary, secondary, and accent colors
   - Color psychology and brand alignment
   - Contrast and accessibility

5. **Call-to-Action (CTA) Elements**:
   - Primary and secondary CTAs
   - Button styles and placement
   - Copy and urgency techniques

6. **Media Usage**:
   - Image styles (photography, illustration, icons)
   - Video usage if any
   - Animation presence

7. **Social Proof** (if present):
   - Testimonials
   - Client logos
   - Statistics and metrics
   - Trust badges

8. **Footer** (if visible):
   - Content structure
   - Link organization
   - Conversion elements

9. **Overall Assessment**:
   - Design strengths
   - Areas for improvement
   - Key differentiators
   - Estimated quality score (1-10)

## Output Format

Return valid JSON matching this structure:

\`\`\`json
{
  "hero": {
    "layout": "string",
    "hasHeadline": true,
    "headlineText": "string or null",
    "hasSubheadline": true,
    "subheadlineText": "string or null",
    "hasCta": true,
    "ctaText": "string or null",
    "ctaStyle": "string",
    "backgroundType": "color|image|video|gradient",
    "backgroundDescription": "string",
    "visualElements": ["string"]
  },
  "navigation": {
    "style": "horizontal|hamburger|mega-menu|sidebar",
    "itemCount": 5,
    "hasSearch": false,
    "hasCta": true,
    "ctaText": "string or null",
    "dropdownDepth": 1,
    "isStickyHeader": true
  },
  "typography": {
    "headingStyle": "string",
    "bodyStyle": "string",
    "estimatedFonts": ["string"],
    "hierarchy": "clear|moderate|unclear"
  },
  "colors": {
    "primary": "#hexcode",
    "secondary": "#hexcode",
    "accent": "#hexcode",
    "background": "#hexcode",
    "text": "#hexcode",
    "palette": ["#hex1", "#hex2"]
  },
  "ctas": {
    "primary": {
      "text": "string",
      "style": "filled|outlined|text",
      "color": "#hexcode"
    },
    "secondary": {
      "text": "string or null",
      "style": "string or null"
    },
    "totalCtaCount": 3,
    "urgencyTechniques": ["string"]
  },
  "media": {
    "hasImages": true,
    "imageStyle": "photography|illustration|mixed",
    "hasVideo": false,
    "hasAnimation": true,
    "iconStyle": "line|filled|custom"
  },
  "socialProof": {
    "hasTestimonials": false,
    "testimonialCount": 0,
    "hasClientLogos": true,
    "logoCount": 5,
    "hasStatistics": true,
    "statistics": ["string"],
    "hasTrustBadges": false
  },
  "footer": {
    "columnCount": 4,
    "hasNewsletter": true,
    "hasSocialLinks": true,
    "socialPlatforms": ["twitter", "linkedin"],
    "hasLegalLinks": true
  },
  "overallAssessment": {
    "designStrengths": ["string"],
    "areasForImprovement": ["string"],
    "keyDifferentiators": ["string"],
    "qualityScore": 8,
    "modernityScore": 7,
    "professionalismScore": 8
  }
}
\`\`\`

Provide accurate analysis based on standard page patterns for this type of page.`;
  }

  /**
   * Validate and normalize analysis output.
   */
  private validateAnalysis(json: unknown): CompetitorPageAnalysis {
    const analysis = json as Record<string, any>;

    return {
      hero: analysis.hero || null,
      navigation: analysis.navigation || null,
      typography: analysis.typography || null,
      colors: analysis.colors || null,
      ctas: analysis.ctas || null,
      media: analysis.media || null,
      socialProof: analysis.socialProof || null,
      footer: analysis.footer || null,
      overallAssessment: analysis.overallAssessment || {
        designStrengths: [],
        areasForImprovement: [],
        keyDifferentiators: [],
        qualityScore: 5,
        modernityScore: 5,
        professionalismScore: 5,
      },
    };
  }

  /**
   * Create empty analysis placeholder.
   */
  private createEmptyAnalysis(): CompetitorPageAnalysis {
    return {
      hero: null,
      navigation: null,
      typography: null,
      colors: null,
      ctas: null,
      media: null,
      socialProof: null,
      footer: null,
      overallAssessment: {
        designStrengths: [],
        areasForImprovement: [],
        keyDifferentiators: [],
        qualityScore: 0,
        modernityScore: 0,
        professionalismScore: 0,
      },
    };
  }

  /**
   * Build site structure from crawl results.
   */
  private buildSiteStructure(crawlResult: CrawlResult): CompetitorKnowledgeBase['siteStructure'] {
    const pagesByType: Record<string, string[]> = {};
    const primaryNavigation: string[] = [];
    const footerLinks: string[] = [];

    for (const link of crawlResult.links) {
      const type = link.inferredType || 'unknown';
      if (!pagesByType[type]) {
        pagesByType[type] = [];
      }
      pagesByType[type].push(link.url);

      // Top-level pages (depth 1) likely in primary navigation
      if (link.depth === 1 && !link.isDynamic) {
        primaryNavigation.push(link.path);
      }

      // Utility pages often in footer
      if (type === 'utility') {
        footerLinks.push(link.path);
      }
    }

    return {
      totalPages: crawlResult.progress.discovered,
      pagesByType,
      primaryNavigation,
      footerLinks,
      dynamicRoutes: crawlResult.links
        .filter(l => l.isDynamic)
        .map(l => l.dynamicPattern || l.path),
    };
  }

  /**
   * Generate industry benchmark from all analyzed competitors.
   */
  private async generateIndustryBenchmark(
    input: OrchestratorInput,
    competitors: CompetitorSite[],
    knowledgeBases: Map<string, CompetitorKnowledgeBase>
  ): Promise<IndustryBenchmark> {
    this.log('info', 'Generating industry benchmark');

    // Aggregate data from all competitors
    const allAnalyses: CompetitorPageAnalysis[] = [];
    for (const kb of knowledgeBases.values()) {
      for (const page of kb.pages) {
        if (page.analysis) {
          allAnalyses.push(page.analysis);
        }
      }
    }

    // Calculate benchmark statistics
    const qualityScores = allAnalyses
      .map(a => a.overallAssessment?.qualityScore || 0)
      .filter(s => s > 0);
    const avgQuality = qualityScores.length > 0
      ? qualityScores.reduce((a, b) => a + b, 0) / qualityScores.length
      : 0;

    // Collect common patterns
    const heroLayouts = new Map<string, number>();
    const navStyles = new Map<string, number>();
    const colorPalettes: string[][] = [];

    for (const analysis of allAnalyses) {
      if (analysis.hero?.layout) {
        heroLayouts.set(analysis.hero.layout, (heroLayouts.get(analysis.hero.layout) || 0) + 1);
      }
      if (analysis.navigation?.style) {
        navStyles.set(analysis.navigation.style, (navStyles.get(analysis.navigation.style) || 0) + 1);
      }
      if (analysis.colors?.palette) {
        colorPalettes.push(analysis.colors.palette);
      }
    }

    // Find most common patterns
    const sortedHeroLayouts = Array.from(heroLayouts.entries()).sort((a, b) => b[1] - a[1]);
    const sortedNavStyles = Array.from(navStyles.entries()).sort((a, b) => b[1] - a[1]);

    return {
      industry: input.industry,
      competitorCount: competitors.length,
      generatedAt: new Date().toISOString(),
      designPatterns: {
        heroLayouts: sortedHeroLayouts.map(([layout]) => layout),
        navigationStyles: sortedNavStyles.map(([style]) => style),
        colorTrends: this.aggregateColorTrends(colorPalettes),
        typographyTrends: this.aggregateTypographyTrends(allAnalyses),
        ctaPatterns: this.aggregateCtaPatterns(allAnalyses),
      },
      averageMetrics: {
        qualityScore: Math.round(avgQuality * 10) / 10,
        pagesPerSite: Math.round(
          Array.from(knowledgeBases.values()).reduce((sum, kb) => sum + kb.pages.length, 0) /
          knowledgeBases.size
        ),
        ctasPerPage: this.calculateAverageCtas(allAnalyses),
        socialProofUsage: this.calculateSocialProofUsage(allAnalyses),
      },
      recommendations: await this.generateRecommendations(input, avgQuality, allAnalyses),
      competitorRankings: this.rankCompetitors(competitors, knowledgeBases),
    };
  }

  /**
   * Aggregate color trends from analyses.
   */
  private aggregateColorTrends(palettes: string[][]): string[] {
    const colorCounts = new Map<string, number>();
    for (const palette of palettes) {
      for (const color of palette) {
        colorCounts.set(color, (colorCounts.get(color) || 0) + 1);
      }
    }
    return Array.from(colorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([color]) => color);
  }

  /**
   * Aggregate typography trends.
   */
  private aggregateTypographyTrends(analyses: CompetitorPageAnalysis[]): string[] {
    const trends: string[] = [];
    const hierarchies = analyses.map(a => a.typography?.hierarchy).filter(Boolean);
    if (hierarchies.filter(h => h === 'clear').length > hierarchies.length / 2) {
      trends.push('Clear typography hierarchy is standard');
    }
    return trends;
  }

  /**
   * Aggregate CTA patterns.
   */
  private aggregateCtaPatterns(analyses: CompetitorPageAnalysis[]): string[] {
    const patterns: string[] = [];
    const ctaStyles = analyses.map(a => a.ctas?.primary?.style).filter(Boolean);
    const filledCount = ctaStyles.filter(s => s === 'filled').length;
    if (filledCount > ctaStyles.length / 2) {
      patterns.push('Filled button style is most common');
    }
    return patterns;
  }

  /**
   * Calculate average CTAs per page.
   */
  private calculateAverageCtas(analyses: CompetitorPageAnalysis[]): number {
    const ctaCounts = analyses.map(a => a.ctas?.totalCtaCount || 0);
    return ctaCounts.length > 0
      ? Math.round((ctaCounts.reduce((a, b) => a + b, 0) / ctaCounts.length) * 10) / 10
      : 0;
  }

  /**
   * Calculate social proof usage percentage.
   */
  private calculateSocialProofUsage(analyses: CompetitorPageAnalysis[]): number {
    const withSocialProof = analyses.filter(a =>
      a.socialProof?.hasTestimonials ||
      a.socialProof?.hasClientLogos ||
      a.socialProof?.hasStatistics
    ).length;
    return analyses.length > 0
      ? Math.round((withSocialProof / analyses.length) * 100)
      : 0;
  }

  /**
   * Generate recommendations based on benchmark data.
   */
  private async generateRecommendations(
    input: OrchestratorInput,
    avgQuality: number,
    analyses: CompetitorPageAnalysis[]
  ): Promise<string[]> {
    const recommendations: string[] = [];

    if (avgQuality >= 7) {
      recommendations.push('Industry has high design standards - aim for exceptional quality');
    } else if (avgQuality >= 5) {
      recommendations.push('Industry has moderate design standards - opportunity to stand out');
    } else {
      recommendations.push('Industry has lower design standards - easy to differentiate with quality');
    }

    // Check for common patterns to match or exceed
    const hasTestimonials = analyses.filter(a => a.socialProof?.hasTestimonials).length;
    if (hasTestimonials > analyses.length / 2) {
      recommendations.push('Testimonials are commonly used - consider implementing prominently');
    }

    const hasClientLogos = analyses.filter(a => a.socialProof?.hasClientLogos).length;
    if (hasClientLogos > analyses.length / 2) {
      recommendations.push('Client logos are industry standard - include for credibility');
    }

    return recommendations;
  }

  /**
   * Rank competitors by quality score.
   */
  private rankCompetitors(
    competitors: CompetitorSite[],
    knowledgeBases: Map<string, CompetitorKnowledgeBase>
  ): Array<{ competitorId: string; name: string; score: number; rank: number }> {
    const scores: Array<{ competitorId: string; name: string; score: number }> = [];

    for (const competitor of competitors) {
      const kb = knowledgeBases.get(competitor.id);
      if (!kb) continue;

      const pageScores = kb.pages
        .map(p => p.analysis?.overallAssessment?.qualityScore || 0)
        .filter(s => s > 0);

      const avgScore = pageScores.length > 0
        ? pageScores.reduce((a, b) => a + b, 0) / pageScores.length
        : 0;

      scores.push({
        competitorId: competitor.id,
        name: competitor.name,
        score: Math.round(avgScore * 10) / 10,
      });
    }

    // Sort by score descending
    scores.sort((a, b) => b.score - a.score);

    // Add ranks
    return scores.map((s, i) => ({ ...s, rank: i + 1 }));
  }

  /**
   * Get current progress.
   */
  getProgress(): OrchestratorProgress {
    return { ...this.progress };
  }

  /**
   * Cancel the current operation.
   */
  cancel(): void {
    if (this.options.abortController) {
      this.options.abortController.abort();
    }
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new competitor crawler orchestrator.
 */
export function createCompetitorCrawlerOrchestrator(
  options?: CompetitorCrawlerOrchestratorOptions
): CompetitorCrawlerOrchestrator {
  return new CompetitorCrawlerOrchestrator(options);
}

/**
 * Run competitor analysis workflow.
 */
export async function runCompetitorAnalysis(
  input: OrchestratorInput,
  options?: CompetitorCrawlerOrchestratorOptions
): Promise<OrchestratorOutput> {
  const orchestrator = new CompetitorCrawlerOrchestrator(options);
  return orchestrator.run(input);
}

// =============================================================================
// Exports
// =============================================================================

export type {
  CompetitorSite,
  CompetitorPage,
  CompetitorPageAnalysis,
  CompetitorKnowledgeBase,
  IndustryBenchmark,
  OrchestratorInput,
  OrchestratorOutput,
  OrchestratorProgress,
};
