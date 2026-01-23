/**
 * DesignForge SEO Agent
 *
 * Analyzes page screenshots and metadata for search engine optimization
 * opportunities and issues.
 *
 * This agent focuses on:
 * - Meta tag analysis (title, description, OG tags)
 * - Heading structure (H1-H6 hierarchy)
 * - Content organization for search
 * - Keyword optimization assessment
 * - Structured data opportunities
 * - Internal linking assessment
 * - Mobile-friendliness indicators
 * - Core Web Vitals indicators (visual assessment)
 *
 * @module designforge/lib/agents/seo-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import type { Breakpoint } from '../types/config';

// =============================================================================
// Output Schema
// =============================================================================

/**
 * Meta tag analysis.
 */
export const MetaTagAnalysisSchema = z.object({
  /** Title tag assessment */
  title: z.object({
    /** Visible title (from screenshot) */
    visibleTitle: z.string().optional(),
    /** Estimated length */
    estimatedLength: z.enum(['optimal', 'too-short', 'too-long', 'unknown']),
    /** Contains primary keyword */
    containsKeyword: z.enum(['yes', 'likely', 'unlikely', 'unknown']),
    /** Is compelling/clickable */
    isCompelling: z.enum(['yes', 'somewhat', 'no', 'unknown']),
    /** Issues */
    issues: z.array(z.string()),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
  /** Meta description assessment (based on visible content) */
  description: z.object({
    /** Description present indicators */
    likelyPresent: z.boolean(),
    /** Quality assessment */
    qualityEstimate: z.enum(['good', 'acceptable', 'poor', 'unknown']),
    /** Contains call-to-action */
    hasCTA: z.enum(['yes', 'likely', 'unlikely', 'unknown']),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
  /** Open Graph / Social meta assessment */
  socialMeta: z.object({
    /** OG image likely present */
    ogImageLikely: z.boolean(),
    /** Social sharing optimization */
    optimizationLevel: z.enum(['good', 'acceptable', 'poor', 'unknown']),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
});
export type MetaTagAnalysis = z.infer<typeof MetaTagAnalysisSchema>;

/**
 * Heading structure analysis.
 */
export const HeadingStructureSchema = z.object({
  /** H1 analysis */
  h1: z.object({
    /** H1 count visible */
    count: z.number().int().nonnegative(),
    /** H1 text (if visible) */
    text: z.string().optional(),
    /** H1 placement */
    placement: z.enum(['above-fold', 'below-fold', 'not-found']),
    /** Contains primary keyword */
    containsKeyword: z.enum(['yes', 'likely', 'unlikely', 'unknown']),
    /** Issues */
    issues: z.array(z.string()),
  }),
  /** Heading hierarchy */
  hierarchy: z.object({
    /** Is hierarchy logical (H1 > H2 > H3 etc) */
    isLogical: z.enum(['yes', 'mostly', 'no', 'unknown']),
    /** Heading levels observed */
    levelsObserved: z.array(z.number().int().min(1).max(6)),
    /** Skipped levels */
    skippedLevels: z.array(z.number().int().min(1).max(6)),
    /** Issues */
    issues: z.array(z.string()),
  }),
  /** Subheadings (H2-H6) */
  subheadings: z.object({
    /** Total count visible */
    totalCount: z.number().int().nonnegative(),
    /** Are descriptive */
    areDescriptive: z.enum(['yes', 'mostly', 'no', 'unknown']),
    /** Contain keywords */
    containKeywords: z.enum(['yes', 'some', 'few', 'unknown']),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
});
export type HeadingStructure = z.infer<typeof HeadingStructureSchema>;

/**
 * Content SEO analysis.
 */
export const ContentSEOSchema = z.object({
  /** Content length assessment */
  contentLength: z.object({
    /** Estimated word count */
    estimatedWords: z.enum(['thin', 'moderate', 'substantial', 'comprehensive']),
    /** Appropriate for page type */
    appropriateForType: z.boolean(),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
  /** Keyword usage */
  keywordUsage: z.object({
    /** Likely primary topic */
    likelyPrimaryTopic: z.string(),
    /** Keyword density estimate */
    densityEstimate: z.enum(['natural', 'under-optimized', 'over-optimized', 'unknown']),
    /** LSI/related terms present */
    hasRelatedTerms: z.enum(['yes', 'some', 'few', 'unknown']),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
  /** Content freshness indicators */
  freshness: z.object({
    /** Date visible on page */
    dateVisible: z.boolean(),
    /** Content appears current */
    appearsCurrent: z.enum(['yes', 'likely', 'unlikely', 'unknown']),
    /** Suggestions */
    suggestions: z.array(z.string()),
  }),
  /** Content uniqueness indicators */
  uniqueness: z.object({
    /** Content appears original */
    appearsOriginal: z.enum(['yes', 'likely', 'unlikely', 'unknown']),
    /** Has unique value proposition */
    hasUniqueValue: z.boolean(),
  }),
});
export type ContentSEO = z.infer<typeof ContentSEOSchema>;

/**
 * Internal linking analysis.
 */
export const InternalLinkingSchema = z.object({
  /** Visible internal links */
  visibleLinks: z.object({
    /** Approximate count */
    approximateCount: z.number().int().nonnegative(),
    /** Link distribution */
    distribution: z.enum(['well-distributed', 'clustered', 'sparse']),
    /** Anchor text quality */
    anchorTextQuality: z.enum(['descriptive', 'generic', 'mixed', 'unknown']),
  }),
  /** Navigation links */
  navigationLinks: z.object({
    /** Primary nav present */
    primaryNavPresent: z.boolean(),
    /** Breadcrumbs present */
    breadcrumbsPresent: z.boolean(),
    /** Footer links present */
    footerLinksPresent: z.boolean(),
  }),
  /** Contextual links */
  contextualLinks: z.object({
    /** In-content links visible */
    inContentLinks: z.boolean(),
    /** Related content section */
    relatedContentSection: z.boolean(),
  }),
  /** Issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type InternalLinking = z.infer<typeof InternalLinkingSchema>;

/**
 * Structured data opportunities.
 */
export const StructuredDataOpportunitySchema = z.object({
  /** Schema.org type */
  schemaType: z.string(),
  /** Why this schema applies */
  rationale: z.string(),
  /** Implementation priority */
  priority: z.enum(['high', 'medium', 'low']),
  /** Potential rich snippet type */
  richSnippetPotential: z.string().optional(),
});
export type StructuredDataOpportunity = z.infer<typeof StructuredDataOpportunitySchema>;

/**
 * Mobile SEO assessment.
 */
export const MobileSEOSchema = z.object({
  /** Mobile-friendly indicators */
  mobileFriendly: z.object({
    /** Text readable without zoom */
    textReadable: z.enum(['yes', 'mostly', 'no']),
    /** Tap targets appropriately sized */
    tapTargetsSized: z.enum(['yes', 'mostly', 'no', 'unknown']),
    /** Content fits viewport */
    contentFitsViewport: z.enum(['yes', 'mostly', 'no']),
    /** No horizontal scrolling */
    noHorizontalScroll: z.enum(['yes', 'likely', 'unlikely']),
  }),
  /** Mobile usability issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type MobileSEO = z.infer<typeof MobileSEOSchema>;

/**
 * Visual Core Web Vitals indicators.
 */
export const VisualCWVIndicatorsSchema = z.object({
  /** Largest Contentful Paint indicators */
  lcpIndicators: z.object({
    /** Likely LCP element */
    likelyLCPElement: z.string(),
    /** Above fold content assessment */
    aboveFoldContent: z.enum(['optimized', 'acceptable', 'heavy', 'unknown']),
    /** Large images above fold */
    largeImagesAboveFold: z.number().int().nonnegative(),
  }),
  /** Cumulative Layout Shift indicators */
  clsIndicators: z.object({
    /** Layout stability assessment */
    layoutStability: z.enum(['stable', 'likely-stable', 'potentially-unstable', 'unknown']),
    /** Image dimensions specified (inferred) */
    imageDimensionsLikely: z.enum(['yes', 'some', 'unlikely', 'unknown']),
    /** Ad/embed placeholders */
    hasPlaceholders: z.enum(['yes', 'some', 'no', 'unknown']),
  }),
  /** Overall assessment */
  overallAssessment: z.enum(['good', 'needs-improvement', 'poor', 'unknown']),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type VisualCWVIndicators = z.infer<typeof VisualCWVIndicatorsSchema>;

/**
 * SEO issue identified.
 */
export const SEOIssueSchema = z.object({
  /** Issue ID */
  id: z.string(),
  /** Issue category */
  category: z.enum([
    'meta-tags',
    'headings',
    'content',
    'links',
    'mobile',
    'performance',
    'structured-data',
    'user-experience',
    'other',
  ]),
  /** Severity */
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  /** Issue title */
  title: z.string(),
  /** Issue description */
  description: z.string(),
  /** SEO impact explanation */
  seoImpact: z.string(),
  /** Recommendation */
  recommendation: z.string(),
});
export type SEOIssue = z.infer<typeof SEOIssueSchema>;

/**
 * Complete SEO analysis output.
 */
export const SEOAnalysisOutputSchema = z.object({
  /** Unique page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint analyzed */
  breakpoint: z.enum(['mobile', 'tablet', 'desktop']),
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),

  /** Page type classification */
  pageType: z.object({
    type: z.enum([
      'homepage',
      'landing-page',
      'product-page',
      'category-page',
      'blog-post',
      'blog-index',
      'about-page',
      'contact-page',
      'service-page',
      'pricing-page',
      'faq-page',
      'documentation',
      'other',
    ]),
    searchIntent: z.enum(['informational', 'navigational', 'commercial', 'transactional', 'mixed']),
  }),

  /** Meta tag analysis */
  metaTags: MetaTagAnalysisSchema,

  /** Heading structure analysis */
  headingStructure: HeadingStructureSchema,

  /** Content SEO analysis */
  contentSEO: ContentSEOSchema,

  /** Internal linking analysis */
  internalLinking: InternalLinkingSchema,

  /** Structured data opportunities */
  structuredDataOpportunities: z.array(StructuredDataOpportunitySchema),

  /** Mobile SEO assessment */
  mobileSEO: MobileSEOSchema,

  /** Visual Core Web Vitals indicators */
  visualCWVIndicators: VisualCWVIndicatorsSchema,

  /** All SEO issues identified */
  issues: z.array(SEOIssueSchema),

  /** Overall SEO score (0-100) */
  overallScore: z.number().min(0).max(100),

  /** Score breakdown */
  scoreBreakdown: z.object({
    metaTags: z.number().min(0).max(100),
    headings: z.number().min(0).max(100),
    content: z.number().min(0).max(100),
    links: z.number().min(0).max(100),
    mobile: z.number().min(0).max(100),
    performance: z.number().min(0).max(100),
  }),

  /** Executive summary */
  summary: z.string(),

  /** Top priorities for improvement */
  topPriorities: z.array(z.object({
    priority: z.number().int().positive(),
    title: z.string(),
    description: z.string(),
    impact: z.enum(['high', 'medium', 'low']),
    effort: z.enum(['quick-win', 'moderate', 'significant']),
  })),

  /** Quick wins */
  quickWins: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type SEOAnalysisOutput = z.infer<typeof SEOAnalysisOutputSchema>;

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the SEO agent.
 */
export interface SEOInput {
  /** URL of the page */
  url: string;
  /** Breakpoint being analyzed */
  breakpoint: Breakpoint;
  /** Path to the screenshot file */
  screenshotPath: string;
  /** Page type classification (if known) */
  pageType?: string;
  /** Unique page identifier */
  pageId?: string;
  /** Target keywords (if known) */
  targetKeywords?: string[];
  /** Industry vertical */
  industry?: string;
  /** Competitor URLs for context */
  competitors?: string[];
}

/**
 * Options for SEO agent execution.
 */
export interface SEOAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds */
  timeoutMs?: number;
  /** Maximum retries */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Analysis depth */
  analysisDepth?: 'quick' | 'standard' | 'comprehensive';
}

/**
 * Result of SEO agent execution.
 */
export interface SEOAgentResult {
  /** Whether the analysis was successful */
  success: boolean;
  /** The analysis output (if successful) */
  output?: SEOAnalysisOutput;
  /** Error message (if failed) */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Raw LLM response */
  rawResponse?: string;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes
const DEFAULT_MAX_RETRIES = 2;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'seo.md');

// =============================================================================
// SEO Agent Class
// =============================================================================

/**
 * Agent for analyzing SEO aspects of page screenshots.
 */
export class SEOAgent {
  private options: Required<SEOAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: SEOAgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
      analysisDepth: options.analysisDepth ?? 'standard',
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
      defaultTimeoutMs: this.options.timeoutMs,
      maxRetries: this.options.maxRetries,
      verbose: this.options.verbose,
    });
  }

  /**
   * Load the prompt template from disk.
   */
  private async loadPromptTemplate(): Promise<string> {
    if (this.promptTemplate) {
      return this.promptTemplate;
    }

    try {
      this.promptTemplate = await readFile(PROMPT_TEMPLATE_PATH, 'utf-8');
      return this.promptTemplate;
    } catch {
      this.log('warn', 'Could not load prompt template from file, using inline template');
      return this.getInlinePromptTemplate();
    }
  }

  /**
   * Generate page ID from URL and breakpoint.
   */
  private generatePageId(url: string, breakpoint: Breakpoint): string {
    const urlObj = new URL(url);
    const path = urlObj.pathname === '/' ? 'home' : urlObj.pathname.replace(/\//g, '-').slice(1);
    return `${path}-${breakpoint}`;
  }

  /**
   * Log a message with level.
   */
  private log(level: 'info' | 'warn' | 'error' | 'debug', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[SEOAgent] [${level.toUpperCase()}]`;
      console.log(`${prefix} ${message}`);
    }
  }

  /**
   * Build the analysis prompt.
   */
  private async buildPrompt(input: SEOInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    const variables: Record<string, string> = {
      '{{URL}}': input.url,
      '{{BREAKPOINT}}': input.breakpoint,
      '{{PAGE_TYPE}}': input.pageType || 'unknown',
      '{{ANALYSIS_DEPTH}}': this.options.analysisDepth,
      '{{TARGET_KEYWORDS}}': input.targetKeywords?.join(', ') || 'not specified',
      '{{INDUSTRY}}': input.industry || 'not specified',
      '{{COMPETITORS}}': input.competitors?.join(', ') || 'not specified',
    };

    let prompt = template;
    for (const [key, value] of Object.entries(variables)) {
      prompt = prompt.replace(new RegExp(key, 'g'), value);
    }

    return prompt;
  }

  /**
   * Analyze SEO aspects of a page screenshot.
   */
  async analyze(input: SEOInput): Promise<SEOAgentResult> {
    const startTime = Date.now();
    const pageId = input.pageId || this.generatePageId(input.url, input.breakpoint);

    this.log('info', `Starting SEO analysis for ${input.url} (${input.breakpoint})`);

    try {
      const prompt = await this.buildPrompt(input);

      const result = await this.runner.runWithVision({
        prompt,
        imagePaths: [input.screenshotPath],
        outputSchema: SEOAnalysisOutputSchema,
        schemaName: 'SEOAnalysisOutput',
      });

      if (!result.success || !result.output) {
        throw new Error(result.error || 'SEO analysis failed with no output');
      }

      // Add metadata to output
      const output: SEOAnalysisOutput = {
        ...result.output,
        pageId,
        url: input.url,
        breakpoint: input.breakpoint,
        timestamp: new Date().toISOString(),
        rawResponse: result.rawResponse,
      };

      const durationMs = Date.now() - startTime;
      this.log('info', `SEO analysis completed in ${durationMs}ms`);

      return {
        success: true,
        output,
        durationMs,
        rawResponse: result.rawResponse,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `SEO analysis failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        durationMs,
      };
    }
  }

  /**
   * Inline prompt template fallback.
   */
  private getInlinePromptTemplate(): string {
    return `# SEO Analysis

You are an expert SEO specialist analyzing a web page screenshot for search engine optimization opportunities.

## Page Information
- URL: {{URL}}
- Breakpoint: {{BREAKPOINT}}
- Page Type: {{PAGE_TYPE}}
- Analysis Depth: {{ANALYSIS_DEPTH}}
- Target Keywords: {{TARGET_KEYWORDS}}
- Industry: {{INDUSTRY}}
- Competitors: {{COMPETITORS}}

## Analysis Instructions

Analyze the provided screenshot for SEO factors that can be assessed visually.

### 1. Meta Tags Assessment
- Evaluate the likely title tag quality based on visible browser tab/content
- Assess meta description indicators from visible content
- Evaluate social sharing optimization indicators

### 2. Heading Structure
- Identify H1 and verify there's exactly one
- Assess heading hierarchy (H1 > H2 > H3 etc.)
- Check if headings contain relevant keywords

### 3. Content Quality
- Estimate content length/depth
- Assess keyword usage and density
- Evaluate content freshness indicators
- Check for unique value proposition

### 4. Internal Linking
- Count and assess visible internal links
- Evaluate anchor text quality
- Check for breadcrumbs and navigation links

### 5. Structured Data Opportunities
- Identify schema.org types that could apply
- Suggest rich snippet opportunities

### 6. Mobile SEO (if mobile breakpoint)
- Text readability without zoom
- Tap target sizing
- Content fitting viewport

### 7. Core Web Vitals Indicators
- Identify likely LCP element
- Assess layout stability indicators
- Note image optimization opportunities

## Output Requirements

Provide comprehensive SEO analysis in the specified JSON schema format.
Score the page 0-100 overall and provide category breakdowns.
Prioritize actionable recommendations.`;
  }
}
