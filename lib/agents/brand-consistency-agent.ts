/**
 * DesignForge Brand Consistency Agent
 *
 * Analyzes cross-page brand adherence by comparing multiple page screenshots
 * against brand guidelines and checking for visual consistency.
 *
 * This agent focuses on:
 * - Color palette consistency across pages
 * - Typography consistency (fonts, sizes, hierarchy)
 * - Logo usage and placement
 * - Visual style consistency (imagery, icons, patterns)
 * - Tone and voice consistency
 * - Component style consistency
 * - Spacing and layout rhythm
 *
 * @module designforge/lib/agents/brand-consistency-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';

// =============================================================================
// Output Schema
// =============================================================================

/**
 * Color usage observation.
 */
export const ColorUsageSchema = z.object({
  /** Color hex value */
  hex: z.string(),
  /** Color name (if identifiable) */
  name: z.string().optional(),
  /** Usage context */
  usage: z.array(z.enum([
    'primary-brand',
    'secondary-brand',
    'accent',
    'background',
    'text',
    'link',
    'button',
    'border',
    'error',
    'success',
    'warning',
    'info',
    'other',
  ])),
  /** Frequency across pages */
  frequency: z.enum(['always', 'often', 'sometimes', 'rarely']),
  /** Pages where this color appears */
  appearsOn: z.array(z.string()),
});
export type ColorUsage = z.infer<typeof ColorUsageSchema>;

/**
 * Typography observation.
 */
export const TypographyUsageSchema = z.object({
  /** Font family */
  fontFamily: z.string(),
  /** Font weight (if identifiable) */
  fontWeight: z.string().optional(),
  /** Usage context */
  usage: z.array(z.enum([
    'heading-1',
    'heading-2',
    'heading-3',
    'heading-4',
    'body',
    'caption',
    'button',
    'navigation',
    'footer',
    'label',
    'other',
  ])),
  /** Consistency across pages */
  consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Pages where this font appears */
  appearsOn: z.array(z.string()),
  /** Issues identified */
  issues: z.array(z.string()),
});
export type TypographyUsage = z.infer<typeof TypographyUsageSchema>;

/**
 * Logo usage analysis.
 */
export const LogoUsageSchema = z.object({
  /** Logo type observed */
  type: z.enum(['full', 'icon-only', 'wordmark', 'combination', 'none']),
  /** Placement location */
  placement: z.enum(['header-left', 'header-center', 'header-right', 'footer', 'other']),
  /** Size consistency */
  sizeConsistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Clear space adherence */
  clearSpaceAdherence: z.enum(['good', 'acceptable', 'poor', 'unknown']),
  /** Color version */
  colorVersion: z.enum(['full-color', 'monochrome', 'reversed', 'mixed']),
  /** Pages analyzed */
  pagesAnalyzed: z.array(z.string()),
  /** Issues identified */
  issues: z.array(z.string()),
});
export type LogoUsage = z.infer<typeof LogoUsageSchema>;

/**
 * Component style consistency.
 */
export const ComponentConsistencySchema = z.object({
  /** Component type */
  componentType: z.enum([
    'button',
    'card',
    'form-input',
    'navigation',
    'footer',
    'header',
    'modal',
    'dropdown',
    'table',
    'list',
    'badge',
    'alert',
    'icon',
    'other',
  ]),
  /** Consistency level */
  consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent', 'not-applicable']),
  /** Variations observed */
  variationsObserved: z.number().int().nonnegative(),
  /** Are variations intentional (different states, etc.) */
  variationsIntentional: z.boolean(),
  /** Style observations */
  observations: z.array(z.string()),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Pages where inconsistencies appear */
  inconsistentPages: z.array(z.string()),
});
export type ComponentConsistency = z.infer<typeof ComponentConsistencySchema>;

/**
 * Visual style element consistency.
 */
export const VisualStyleConsistencySchema = z.object({
  /** Style element */
  element: z.enum([
    'imagery-style',
    'icon-style',
    'illustration-style',
    'shadow-usage',
    'border-radius',
    'gradient-usage',
    'animation-style',
    'spacing-rhythm',
    'grid-alignment',
    'other',
  ]),
  /** Consistency level */
  consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent', 'not-applicable']),
  /** Description of the style */
  description: z.string(),
  /** Pages analyzed */
  pagesAnalyzed: z.array(z.string()),
  /** Deviations observed */
  deviations: z.array(z.object({
    page: z.string(),
    description: z.string(),
    severity: z.enum(['minor', 'moderate', 'significant']),
  })),
});
export type VisualStyleConsistency = z.infer<typeof VisualStyleConsistencySchema>;

/**
 * Brand guideline violation.
 */
export const BrandViolationSchema = z.object({
  /** Violation ID */
  id: z.string(),
  /** Violation type */
  type: z.enum([
    'color-off-brand',
    'typography-mismatch',
    'logo-misuse',
    'spacing-inconsistent',
    'component-style-mismatch',
    'tone-inconsistent',
    'imagery-off-brand',
    'layout-deviation',
    'other',
  ]),
  /** Severity */
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  /** Description */
  description: z.string(),
  /** Affected pages */
  affectedPages: z.array(z.string()),
  /** Expected (per brand guidelines) */
  expected: z.string().optional(),
  /** Observed */
  observed: z.string(),
  /** Recommendation */
  recommendation: z.string(),
});
export type BrandViolation = z.infer<typeof BrandViolationSchema>;

/**
 * Brand consistency score breakdown.
 */
export const BrandScoreBreakdownSchema = z.object({
  /** Color consistency score (0-100) */
  colorConsistency: z.number().min(0).max(100),
  /** Typography consistency score (0-100) */
  typographyConsistency: z.number().min(0).max(100),
  /** Logo usage score (0-100) */
  logoUsage: z.number().min(0).max(100),
  /** Component consistency score (0-100) */
  componentConsistency: z.number().min(0).max(100),
  /** Visual style consistency score (0-100) */
  visualStyleConsistency: z.number().min(0).max(100),
  /** Spacing and layout score (0-100) */
  spacingLayoutConsistency: z.number().min(0).max(100),
});
export type BrandScoreBreakdown = z.infer<typeof BrandScoreBreakdownSchema>;

/**
 * Complete brand consistency analysis output.
 */
export const BrandConsistencyOutputSchema = z.object({
  /** Analysis ID */
  analysisId: z.string(),
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),
  /** Number of pages analyzed */
  pagesAnalyzed: z.number().int().positive(),
  /** Page URLs included in analysis */
  pageUrls: z.array(z.string()),

  /** Overall brand consistency score (0-100) */
  overallScore: z.number().min(0).max(100),

  /** Score breakdown by category */
  scoreBreakdown: BrandScoreBreakdownSchema,

  /** Color palette analysis */
  colorPalette: z.object({
    /** Colors identified across all pages */
    colorsIdentified: z.array(ColorUsageSchema),
    /** Primary brand colors found */
    primaryColors: z.array(z.string()),
    /** Consistency assessment */
    consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
    /** Off-brand colors found */
    offBrandColors: z.array(z.object({
      hex: z.string(),
      page: z.string(),
      context: z.string(),
    })),
    /** Observations */
    observations: z.array(z.string()),
  }),

  /** Typography analysis */
  typography: z.object({
    /** Fonts identified */
    fontsIdentified: z.array(TypographyUsageSchema),
    /** Primary heading font */
    headingFont: z.string().optional(),
    /** Primary body font */
    bodyFont: z.string().optional(),
    /** Consistency assessment */
    consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
    /** Type scale consistency */
    typeScaleConsistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
    /** Observations */
    observations: z.array(z.string()),
  }),

  /** Logo usage analysis */
  logoUsage: LogoUsageSchema,

  /** Component consistency analysis */
  componentConsistency: z.array(ComponentConsistencySchema),

  /** Visual style consistency analysis */
  visualStyleConsistency: z.array(VisualStyleConsistencySchema),

  /** Brand violations found */
  violations: z.array(BrandViolationSchema),

  /** Summary by page */
  pageBreakdown: z.array(z.object({
    url: z.string(),
    score: z.number().min(0).max(100),
    violationCount: z.number().int().nonnegative(),
    keyIssues: z.array(z.string()),
  })),

  /** Brand strength summary */
  brandStrength: z.object({
    /** Strongest brand elements */
    strengths: z.array(z.string()),
    /** Weakest brand elements */
    weaknesses: z.array(z.string()),
    /** Key recommendations */
    recommendations: z.array(z.string()),
  }),

  /** Executive summary */
  executiveSummary: z.string(),

  /** Top priorities for improvement */
  topPriorities: z.array(z.object({
    priority: z.number().int().positive(),
    title: z.string(),
    description: z.string(),
    impact: z.enum(['high', 'medium', 'low']),
    effort: z.enum(['quick-win', 'moderate', 'significant']),
    affectedPages: z.array(z.string()),
  })),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type BrandConsistencyOutput = z.infer<typeof BrandConsistencyOutputSchema>;

// =============================================================================
// Types
// =============================================================================

/**
 * Page screenshot for analysis.
 */
export interface PageScreenshot {
  /** Page URL */
  url: string;
  /** Path to screenshot file */
  screenshotPath: string;
  /** Page type */
  pageType?: string;
  /** Breakpoint */
  breakpoint?: string;
}

/**
 * Brand guidelines input (if available).
 */
export interface BrandGuidelines {
  /** Brand name */
  name?: string;
  /** Primary colors (hex) */
  primaryColors?: string[];
  /** Secondary colors (hex) */
  secondaryColors?: string[];
  /** Heading font family */
  headingFont?: string;
  /** Body font family */
  bodyFont?: string;
  /** Tone keywords */
  tone?: string[];
  /** Hard constraints (must not do) */
  constraints?: string[];
  /** Soft preferences (should do) */
  preferences?: string[];
}

/**
 * Input for the brand consistency agent.
 */
export interface BrandConsistencyInput {
  /** Page screenshots to analyze */
  pages: PageScreenshot[];
  /** Brand guidelines (optional but recommended) */
  brandGuidelines?: BrandGuidelines;
  /** Focus areas for analysis */
  focusAreas?: ('colors' | 'typography' | 'logo' | 'components' | 'visual-style' | 'spacing')[];
}

/**
 * Options for brand consistency agent execution.
 */
export interface BrandConsistencyAgentOptions {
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
  /** Maximum pages to include in single analysis (for vision token limits) */
  maxPagesPerAnalysis?: number;
}

/**
 * Result of brand consistency agent execution.
 */
export interface BrandConsistencyAgentResult {
  /** Whether the analysis was successful */
  success: boolean;
  /** The analysis output (if successful) */
  output?: BrandConsistencyOutput;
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

const DEFAULT_TIMEOUT_MS = 600000; // 10 minutes (multi-page analysis)
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_MAX_PAGES = 10; // Limit for vision token constraints

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'brand-consistency.md');

// =============================================================================
// Brand Consistency Agent Class
// =============================================================================

/**
 * Agent for analyzing brand consistency across multiple pages.
 */
export class BrandConsistencyAgent {
  private options: Required<BrandConsistencyAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: BrandConsistencyAgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
      analysisDepth: options.analysisDepth ?? 'standard',
      maxPagesPerAnalysis: options.maxPagesPerAnalysis ?? DEFAULT_MAX_PAGES,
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
   * Log a message with level.
   */
  private log(level: 'info' | 'warn' | 'error' | 'debug', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[BrandConsistencyAgent] [${level.toUpperCase()}]`;
      console.log(`${prefix} ${message}`);
    }
  }

  /**
   * Build the analysis prompt.
   */
  private async buildPrompt(input: BrandConsistencyInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    const pageList = input.pages
      .map((p, i) => `${i + 1}. ${p.url} (${p.pageType || 'unknown type'})`)
      .join('\n');

    const brandInfo = input.brandGuidelines
      ? `
Brand Name: ${input.brandGuidelines.name || 'Not specified'}
Primary Colors: ${input.brandGuidelines.primaryColors?.join(', ') || 'Not specified'}
Secondary Colors: ${input.brandGuidelines.secondaryColors?.join(', ') || 'Not specified'}
Heading Font: ${input.brandGuidelines.headingFont || 'Not specified'}
Body Font: ${input.brandGuidelines.bodyFont || 'Not specified'}
Tone: ${input.brandGuidelines.tone?.join(', ') || 'Not specified'}
Constraints: ${input.brandGuidelines.constraints?.join('; ') || 'None specified'}
Preferences: ${input.brandGuidelines.preferences?.join('; ') || 'None specified'}
`
      : 'No brand guidelines provided. Analyze for internal consistency.';

    const focusAreas = input.focusAreas?.join(', ') || 'all areas';

    const variables: Record<string, string> = {
      '{{PAGE_COUNT}}': String(input.pages.length),
      '{{PAGE_LIST}}': pageList,
      '{{BRAND_GUIDELINES}}': brandInfo,
      '{{FOCUS_AREAS}}': focusAreas,
      '{{ANALYSIS_DEPTH}}': this.options.analysisDepth,
    };

    let prompt = template;
    for (const [key, value] of Object.entries(variables)) {
      prompt = prompt.replace(new RegExp(key, 'g'), value);
    }

    return prompt;
  }

  /**
   * Analyze brand consistency across multiple pages.
   */
  async analyze(input: BrandConsistencyInput): Promise<BrandConsistencyAgentResult> {
    const startTime = Date.now();

    // Limit pages if necessary
    const pagesToAnalyze = input.pages.slice(0, this.options.maxPagesPerAnalysis);
    if (input.pages.length > this.options.maxPagesPerAnalysis) {
      this.log(
        'warn',
        `Limiting analysis to ${this.options.maxPagesPerAnalysis} pages (${input.pages.length} provided)`
      );
    }

    this.log('info', `Starting brand consistency analysis for ${pagesToAnalyze.length} pages`);

    try {
      const prompt = await this.buildPrompt({ ...input, pages: pagesToAnalyze });
      const imagePaths = pagesToAnalyze.map((p) => p.screenshotPath);

      const result = await this.runner.runWithVision({
        prompt,
        imagePaths,
        outputSchema: BrandConsistencyOutputSchema,
        schemaName: 'BrandConsistencyOutput',
      });

      if (!result.success || !result.output) {
        throw new Error(result.error || 'Brand consistency analysis failed with no output');
      }

      // Add metadata to output
      const output: BrandConsistencyOutput = {
        ...result.output,
        analysisId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        pagesAnalyzed: pagesToAnalyze.length,
        pageUrls: pagesToAnalyze.map((p) => p.url),
        rawResponse: result.rawResponse,
      };

      const durationMs = Date.now() - startTime;
      this.log('info', `Brand consistency analysis completed in ${durationMs}ms`);

      return {
        success: true,
        output,
        durationMs,
        rawResponse: result.rawResponse,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `Brand consistency analysis failed: ${errorMessage}`);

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
    return `# Brand Consistency Analysis

You are an expert brand strategist and design system specialist analyzing multiple web pages for brand consistency.

## Analysis Scope
- Number of pages: {{PAGE_COUNT}}
- Focus areas: {{FOCUS_AREAS}}
- Analysis depth: {{ANALYSIS_DEPTH}}

## Pages to Analyze
{{PAGE_LIST}}

## Brand Guidelines
{{BRAND_GUIDELINES}}

## Analysis Instructions

Analyze all provided screenshots together to assess brand consistency across the website.

### 1. Color Palette Consistency
- Identify all colors used across pages
- Check if colors match brand guidelines (if provided)
- Identify off-brand colors
- Assess consistency of color usage patterns

### 2. Typography Consistency
- Identify all fonts used
- Check heading/body font consistency
- Assess type scale consistency
- Identify typography deviations

### 3. Logo Usage
- Assess logo placement consistency
- Check clear space adherence
- Verify color version consistency

### 4. Component Consistency
- Analyze buttons, cards, forms, navigation
- Identify style variations
- Determine if variations are intentional

### 5. Visual Style Consistency
- Imagery style (photos, illustrations, icons)
- Shadow and border radius usage
- Spacing and layout rhythm
- Grid alignment

### 6. Overall Assessment
- Calculate overall brand consistency score
- Identify violations
- Prioritize improvements

## Output Requirements

Provide your analysis in the specified JSON schema format.
Score each category 0-100 where:
- 90-100: Excellent consistency
- 70-89: Good consistency with minor issues
- 50-69: Moderate consistency with noticeable issues
- Below 50: Poor consistency requiring significant work

Be specific about which pages have issues and provide actionable recommendations.`;
  }
}
