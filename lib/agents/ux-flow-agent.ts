/**
 * DesignForge UX Flow Agent
 *
 * Phase 3.3 of the analysis pipeline.
 * Analyzes individual page screenshots to extract user journey information,
 * conversion paths, CTA effectiveness, and navigation flow analysis.
 *
 * This agent focuses on:
 * - User journey mapping
 * - Conversion path analysis
 * - CTA effectiveness evaluation
 * - Navigation structure assessment
 * - Friction point identification
 * - Task completion flow analysis
 *
 * @module designforge/lib/agents/ux-flow-agent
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
 * CTA (Call-to-Action) analysis.
 */
export const CTAAnalysisSchema = z.object({
  /** CTA text/label */
  text: z.string(),
  /** CTA type */
  type: z.enum(['primary', 'secondary', 'tertiary', 'link', 'icon']),
  /** Visual prominence score (0-10) */
  prominence: z.number().min(0).max(10),
  /** Clarity of action (what happens when clicked) */
  actionClarity: z.enum(['clear', 'somewhat-clear', 'unclear']),
  /** Position on page */
  position: z.enum(['above-fold', 'below-fold', 'floating', 'header', 'footer', 'inline']),
  /** Estimated click likelihood based on design */
  clickLikelihood: z.enum(['high', 'medium', 'low']),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Improvement suggestions */
  suggestions: z.array(z.string()),
});
export type CTAAnalysis = z.infer<typeof CTAAnalysisSchema>;

/**
 * User task identified on the page.
 */
export const UserTaskSchema = z.object({
  /** Task name/description */
  name: z.string(),
  /** Task category */
  category: z.enum([
    'information-seeking',
    'transaction',
    'account-management',
    'exploration',
    'comparison',
    'support',
    'engagement',
    'other',
  ]),
  /** How easy is the task to complete */
  difficulty: z.enum(['easy', 'moderate', 'difficult', 'very-difficult']),
  /** Estimated steps to complete */
  estimatedSteps: z.number().int().positive(),
  /** Whether task can be completed on this page */
  completableOnPage: z.boolean(),
  /** Required navigation to complete (if not completable) */
  requiredNavigation: z.array(z.string()).optional(),
  /** Friction points in completing this task */
  frictionPoints: z.array(z.string()),
});
export type UserTask = z.infer<typeof UserTaskSchema>;

/**
 * Conversion path analysis.
 */
export const ConversionPathSchema = z.object({
  /** Path name/goal */
  name: z.string(),
  /** Conversion type */
  type: z.enum([
    'purchase',
    'signup',
    'lead-capture',
    'download',
    'contact',
    'subscription',
    'trial',
    'demo-request',
    'other',
  ]),
  /** Path visibility/discoverability */
  visibility: z.enum(['prominent', 'visible', 'subtle', 'hidden']),
  /** Estimated steps in the conversion funnel from this page */
  stepsToConversion: z.number().int().nonnegative(),
  /** Barriers to conversion identified */
  barriers: z.array(z.string()),
  /** Trust signals present for this conversion */
  trustSignals: z.array(z.string()),
  /** Urgency/scarcity elements */
  urgencyElements: z.array(z.string()),
  /** Conversion path score (0-10) */
  score: z.number().min(0).max(10),
  /** Improvement recommendations */
  recommendations: z.array(z.string()),
});
export type ConversionPath = z.infer<typeof ConversionPathSchema>;

/**
 * Navigation analysis for UX flow.
 */
export const NavigationFlowSchema = z.object({
  /** Navigation type */
  type: z.enum(['header', 'sidebar', 'footer', 'breadcrumb', 'contextual', 'floating']),
  /** Clarity of navigation structure */
  clarity: z.enum(['excellent', 'good', 'acceptable', 'poor']),
  /** Information scent (how well do labels predict content) */
  informationScent: z.enum(['strong', 'moderate', 'weak']),
  /** Depth of navigation (levels) */
  depth: z.number().int().nonnegative(),
  /** Key navigation items */
  keyItems: z.array(z.object({
    label: z.string(),
    purpose: z.string(),
    prominence: z.enum(['high', 'medium', 'low']),
  })),
  /** Navigation issues */
  issues: z.array(z.string()),
});
export type NavigationFlow = z.infer<typeof NavigationFlowSchema>;

/**
 * Friction point identified in the UX.
 */
export const FrictionPointSchema = z.object({
  /** Friction point description */
  description: z.string(),
  /** Friction type */
  type: z.enum([
    'cognitive-load',
    'unclear-action',
    'too-many-choices',
    'missing-information',
    'poor-affordance',
    'unexpected-behavior',
    'trust-barrier',
    'technical-barrier',
    'accessibility-barrier',
    'other',
  ]),
  /** Severity of the friction */
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  /** Impact on user journey */
  impact: z.string(),
  /** Location on page (general area description) */
  location: z.string(),
  /** Recommended fix */
  recommendation: z.string(),
});
export type FrictionPoint = z.infer<typeof FrictionPointSchema>;

/**
 * User flow segment on this page.
 */
export const FlowSegmentSchema = z.object({
  /** Segment name */
  name: z.string(),
  /** Entry point (how users arrive at this segment) */
  entryPoint: z.string(),
  /** Exit points (where users go next) */
  exitPoints: z.array(z.object({
    destination: z.string(),
    likelihood: z.enum(['high', 'medium', 'low']),
    isDesired: z.boolean(),
  })),
  /** Average expected time on this segment */
  expectedTimeSeconds: z.number().positive().optional(),
  /** Key interactions in this segment */
  keyInteractions: z.array(z.string()),
});
export type FlowSegment = z.infer<typeof FlowSegmentSchema>;

/**
 * Complete UX Flow analysis output.
 */
export const UXFlowAnalysisOutputSchema = z.object({
  /** Unique page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint analyzed */
  breakpoint: z.enum(['mobile', 'tablet', 'desktop']),
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),

  /** Page purpose in user journey */
  pagePurpose: z.object({
    /** Primary purpose */
    primary: z.string(),
    /** Secondary purposes */
    secondary: z.array(z.string()),
    /** Target user intent */
    targetIntent: z.array(z.string()),
    /** Page role in funnel */
    funnelRole: z.enum(['awareness', 'consideration', 'decision', 'retention', 'advocacy', 'utility']),
  }),

  /** CTA analysis */
  ctas: z.array(CTAAnalysisSchema),

  /** Primary CTA assessment */
  primaryCTA: z.object({
    /** Is there a clear primary CTA */
    exists: z.boolean(),
    /** The primary CTA if identified */
    cta: CTAAnalysisSchema.optional(),
    /** Issues with primary CTA hierarchy */
    hierarchyIssues: z.array(z.string()),
  }),

  /** User tasks analysis */
  userTasks: z.array(UserTaskSchema),

  /** Conversion paths analysis */
  conversionPaths: z.array(ConversionPathSchema),

  /** Navigation flow analysis */
  navigationFlow: z.array(NavigationFlowSchema),

  /** Flow segments on this page */
  flowSegments: z.array(FlowSegmentSchema),

  /** Friction points identified */
  frictionPoints: z.array(FrictionPointSchema),

  /** Cognitive load assessment */
  cognitiveLoad: z.object({
    /** Overall cognitive load level */
    level: z.enum(['low', 'moderate', 'high', 'overwhelming']),
    /** Factors contributing to cognitive load */
    factors: z.array(z.string()),
    /** Recommendations to reduce load */
    recommendations: z.array(z.string()),
  }),

  /** Information architecture observations */
  informationArchitecture: z.object({
    /** Content organization quality */
    organizationQuality: z.enum(['excellent', 'good', 'acceptable', 'poor']),
    /** Hierarchy clarity */
    hierarchyClarity: z.enum(['clear', 'somewhat-clear', 'unclear']),
    /** Scanability of content */
    scanability: z.enum(['easy', 'moderate', 'difficult']),
    /** Observations */
    observations: z.array(z.string()),
  }),

  /** Overall UX flow score (0-100) */
  overallScore: z.number().min(0).max(100),

  /** Summary assessment */
  summary: z.string(),

  /** Top priorities for improvement */
  topPriorities: z.array(z.object({
    priority: z.number().int().positive(),
    title: z.string(),
    description: z.string(),
    impact: z.enum(['high', 'medium', 'low']),
    effort: z.enum(['quick-win', 'moderate', 'significant']),
  })),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type UXFlowAnalysisOutput = z.infer<typeof UXFlowAnalysisOutputSchema>;

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the UX flow agent.
 */
export interface UXFlowInput {
  /** URL of the page */
  url: string;
  /** Breakpoint being analyzed */
  breakpoint: Breakpoint;
  /** Path to the screenshot file */
  screenshotPath: string;
  /** Page type classification */
  pageType?: string;
  /** Unique page identifier */
  pageId?: string;
  /** Target audience description */
  targetAudience?: string;
  /** Business goals */
  businessGoals?: string[];
  /** Known conversion goals */
  conversionGoals?: string[];
  /** Site context from Phase 2 (if available) */
  siteContext?: {
    navigation?: unknown;
    userJourneys?: unknown;
  };
}

/**
 * Options for UX flow agent execution.
 */
export interface UXFlowAgentOptions {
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
 * Result of UX flow agent execution.
 */
export interface UXFlowAgentResult {
  /** Whether the analysis was successful */
  success: boolean;
  /** The analysis output (if successful) */
  output?: UXFlowAnalysisOutput;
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
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'ux-flow.md');

// =============================================================================
// UX Flow Agent Class
// =============================================================================

/**
 * Agent for analyzing UX flow and user journey on page screenshots.
 */
export class UXFlowAgent {
  private options: Required<UXFlowAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: UXFlowAgentOptions = {}) {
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
      const prefix = `[UXFlowAgent] [${level.toUpperCase()}]`;
      console.log(`${prefix} ${message}`);
    }
  }

  /**
   * Build the analysis prompt.
   */
  private async buildPrompt(input: UXFlowInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    const variables: Record<string, string> = {
      '{{URL}}': input.url,
      '{{BREAKPOINT}}': input.breakpoint,
      '{{PAGE_TYPE}}': input.pageType || 'unknown',
      '{{ANALYSIS_DEPTH}}': this.options.analysisDepth,
      '{{TARGET_AUDIENCE}}': input.targetAudience || 'general website visitors',
      '{{BUSINESS_GOALS}}': input.businessGoals?.join(', ') || 'not specified',
      '{{CONVERSION_GOALS}}': input.conversionGoals?.join(', ') || 'not specified',
      '{{SITE_CONTEXT}}': input.siteContext ? JSON.stringify(input.siteContext, null, 2) : 'not available',
    };

    let prompt = template;
    for (const [key, value] of Object.entries(variables)) {
      prompt = prompt.replace(new RegExp(key, 'g'), value);
    }

    return prompt;
  }

  /**
   * Analyze UX flow on a page screenshot.
   */
  async analyze(input: UXFlowInput): Promise<UXFlowAgentResult> {
    const startTime = Date.now();
    const pageId = input.pageId || this.generatePageId(input.url, input.breakpoint);

    this.log('info', `Starting UX flow analysis for ${input.url} (${input.breakpoint})`);

    try {
      const prompt = await this.buildPrompt(input);

      const result = await this.runner.runWithVision({
        prompt,
        imagePaths: [input.screenshotPath],
        outputSchema: UXFlowAnalysisOutputSchema,
        schemaName: 'UXFlowAnalysisOutput',
      });

      if (!result.success || !result.output) {
        throw new Error(result.error || 'UX flow analysis failed with no output');
      }

      // Add metadata to output
      const output: UXFlowAnalysisOutput = {
        ...result.output,
        pageId,
        url: input.url,
        breakpoint: input.breakpoint,
        timestamp: new Date().toISOString(),
        rawResponse: result.rawResponse,
      };

      const durationMs = Date.now() - startTime;
      this.log('info', `UX flow analysis completed in ${durationMs}ms`);

      return {
        success: true,
        output,
        durationMs,
        rawResponse: result.rawResponse,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `UX flow analysis failed: ${errorMessage}`);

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
    return `# UX Flow Analysis

You are an expert UX analyst specializing in user journey mapping, conversion optimization, and interaction design.

Analyze the provided screenshot of a web page and provide a comprehensive UX flow analysis.

## Page Information
- URL: {{URL}}
- Breakpoint: {{BREAKPOINT}}
- Page Type: {{PAGE_TYPE}}
- Analysis Depth: {{ANALYSIS_DEPTH}}
- Target Audience: {{TARGET_AUDIENCE}}
- Business Goals: {{BUSINESS_GOALS}}
- Conversion Goals: {{CONVERSION_GOALS}}

## Site Context (if available)
{{SITE_CONTEXT}}

## Analysis Instructions

1. **Page Purpose**: Identify the primary and secondary purposes of this page in the user journey.

2. **CTAs**: Analyze all call-to-action elements for visibility, clarity, and effectiveness.

3. **User Tasks**: Identify what tasks users can or want to accomplish on this page.

4. **Conversion Paths**: Analyze pathways to conversion (purchase, signup, contact, etc.).

5. **Navigation Flow**: Assess how users navigate within and from this page.

6. **Friction Points**: Identify any barriers to task completion or conversion.

7. **Cognitive Load**: Assess the mental effort required to use this page.

8. **Information Architecture**: Evaluate content organization and hierarchy.

## Output Requirements

Provide your analysis in the specified JSON schema format. Be thorough and specific in your observations.
Focus on actionable insights that would improve the user experience and conversion rates.

Remember to:
- Score the overall UX flow (0-100)
- Prioritize improvements by impact and effort
- Provide specific, actionable recommendations`;
  }
}
