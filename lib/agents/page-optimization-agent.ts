/**
 * DesignForge Page Optimization Agent
 *
 * Phase 3 of the multi-phase review pipeline.
 * Generates actionable optimization recommendations for individual pages
 * using both page review data and site-wide context.
 *
 * @module designforge/lib/agents/page-optimization-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  PageOptimizationOutputSchema,
  type PageOptimizationOutput,
  type PageReviewOutput,
  type SiteContextOutput,
} from '../types/multi-phase-review';
import type { Breakpoint } from '../types/config';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the page optimization agent.
 */
export interface PageOptimizationInput {
  /** Page review from Phase 1 */
  pageReview: PageReviewOutput;
  /** Site context from Phase 2 */
  siteContext: SiteContextOutput;
}

/**
 * Options for page optimization agent execution.
 */
export interface PageOptimizationAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds (default: 120000 = 2 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of page optimization agent execution.
 */
export interface PageOptimizationAgentResult {
  /** Whether the optimization was successful */
  success: boolean;
  /** The optimization output (if successful) */
  output?: PageOptimizationOutput;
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

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes - optimization with site context
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'page-optimization.md');

// =============================================================================
// Page Optimization Agent Class
// =============================================================================

/**
 * Agent for generating optimization recommendations for individual pages.
 */
export class PageOptimizationAgent {
  private options: Required<PageOptimizationAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: PageOptimizationAgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
      defaultTimeoutMs: this.options.timeoutMs,
      maxRetries: this.options.maxRetries,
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
    } catch (error) {
      // Fall back to inline template if file not found
      this.log('warn', 'Could not load prompt template from file, using inline template');
      return this.getInlinePromptTemplate();
    }
  }

  /**
   * Create a condensed summary of the page review.
   */
  private summarizePageReview(pageReview: PageReviewOutput): string {
    const summary = {
      pageId: pageReview.pageId,
      url: pageReview.url,
      breakpoint: pageReview.breakpoint,
      content: {
        headings: pageReview.content.headings,
        paragraphCount: pageReview.content.paragraphCount,
        estimatedWordCount: pageReview.content.estimatedWordCount,
        imageCount: pageReview.content.images.length,
        images: pageReview.content.images.map((img) => ({
          purpose: img.purpose,
          quality: img.quality,
        })),
        linkCount: pageReview.content.links.length,
        linkPurposes: [...new Set(pageReview.content.links.map((l) => l.purpose))],
        formCount: pageReview.content.forms.length,
        forms: pageReview.content.forms.map((f) => ({
          purpose: f.purpose,
          fieldCount: f.fieldCount,
        })),
      },
      ui: pageReview.ui,
      quality: pageReview.quality,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create a condensed summary of the site context.
   */
  private summarizeSiteContext(siteContext: SiteContextOutput): string {
    const summary = {
      baseUrl: siteContext.baseUrl,
      pagesAnalyzed: siteContext.pagesAnalyzed,
      navigation: {
        primaryNavCount: siteContext.siteStructure.navigation.primaryNav.length,
        hasFooterNav: !!siteContext.siteStructure.navigation.footerNav?.length,
        hasUtilityNav: !!siteContext.siteStructure.navigation.utilityNav?.length,
      },
      informationArchitecture: siteContext.siteStructure.informationArchitecture,
      userJourneys: siteContext.siteStructure.userJourneys.map((j) => ({
        name: j.name,
        stepsCount: j.steps.length,
        frictionPoints: j.frictionPoints,
      })),
      brandConsistency: siteContext.brandConsistency,
      contentStrategy: siteContext.contentStrategy,
      crossPageIssues: siteContext.crossPageIssues,
      overallAssessment: siteContext.overallAssessment,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: PageOptimizationInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageReviewSummary = this.summarizePageReview(input.pageReview);
    const siteContextSummary = this.summarizeSiteContext(input.siteContext);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{url\}\}/g, input.pageReview.url)
      .replace(/\{\{breakpoint\}\}/g, input.pageReview.breakpoint)
      .replace(/\{\{pageId\}\}/g, input.pageReview.pageId)
      .replace(/\{\{pageReviewSummary\}\}/g, pageReviewSummary)
      .replace(/\{\{siteContextSummary\}\}/g, siteContextSummary);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageOptimizationOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: PageOptimizationInput): PageOptimizationOutput {
    // rawOutput is the full Claude CLI JSON result
    // We need to extract the "result" field first, then parse that
    let resultContent = rawOutput.trim();

    // First, try to parse as Claude CLI JSON output
    try {
      const cliOutput = JSON.parse(resultContent);
      if (cliOutput.type === 'result' && cliOutput.result) {
        // Extract the inner result content
        resultContent = cliOutput.result;
      }
    } catch {
      // Not a Claude CLI JSON output, treat as raw content
    }

    // Now handle markdown code blocks in the result content
    const jsonMatch = resultContent.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      resultContent = jsonMatch[1].trim();
    }

    // Parse the inner JSON
    const parsed = JSON.parse(resultContent);

    // Validate against schema
    const validated = PageOptimizationOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      pageId: parsed.pageId ?? input.pageReview.pageId,
      url: parsed.url ?? input.pageReview.url,
      breakpoint: parsed.breakpoint ?? input.pageReview.breakpoint,
      timestamp: parsed.timestamp ?? new Date().toISOString(),
    });

    return validated;
  }

  /**
   * Run the page optimization agent on a single input.
   */
  async run(input: PageOptimizationInput): Promise<PageOptimizationAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Generating optimizations: ${input.pageReview.url} at ${input.pageReview.breakpoint}`);

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Run Claude (no files needed - optimization is text-based)
      const result = await this.runner.run({
        prompt,
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries,
      });

      if (!result.success) {
        return {
          success: false,
          error: result.error ?? 'Claude execution failed',
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }

      // Parse the output
      try {
        const output = this.parseOutput(result.stdout, input);
        output.rawResponse = result.stdout;

        this.log('info', `Successfully generated optimizations: ${input.pageReview.url}`);
        this.log('info', `  - Strengths: ${output.strengths.length}`);
        this.log('info', `  - Weaknesses: ${output.weaknesses.length}`);
        this.log('info', `  - Opportunities: ${output.optimizationOpportunities.length}`);
        this.log('info', `  - Priority Score: ${output.priorityScore}`);

        return {
          success: true,
          output,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      } catch (parseError) {
        return {
          success: false,
          error: `Failed to parse agent output: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Agent execution error: ${error instanceof Error ? error.message : String(error)}`,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Run the page optimization agent on multiple page reviews in parallel.
   */
  async runBatch(
    pageReviews: PageReviewOutput[],
    siteContext: SiteContextOutput,
    options: { concurrency?: number } = {}
  ): Promise<PageOptimizationAgentResult[]> {
    const concurrency = options.concurrency ?? 3;
    const results: PageOptimizationAgentResult[] = [];
    const queue = [...pageReviews];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, concurrency);
      const batchPromises = batch.map((pageReview) =>
        this.run({ pageReview, siteContext })
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[PageOptimizationAgent]`;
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
   * Inline prompt template as fallback.
   */
  private getInlinePromptTemplate(): string {
    return `You are a Page Optimization agent for DesignForge. Generate actionable optimization recommendations using page review and site context.

URL: {{url}}
Breakpoint: {{breakpoint}}
Page ID: {{pageId}}

Page Review:
{{pageReviewSummary}}

Site Context:
{{siteContextSummary}}

Analyze and provide:

1. **Page Purpose & Goals**: Purpose statement, target audience, conversion goals
2. **Detailed Strengths**: Title, description, evidence, business impact
3. **Detailed Weaknesses**: Title, description, evidence, business impact, site context relevance
4. **Optimization Opportunities**: Title, description, expectedImpact, effort, recommendations, relatedElements
5. **Priority Score**: 0-100 based on severity and impact
6. **Quick Wins**: 3-5 items implementable in under 1 hour

Output a JSON object matching the PageOptimizationOutput schema with these fields:
- pageId, url, breakpoint, timestamp
- purpose, targetAudience, conversionGoals
- strengths: array of { title, description, evidence, businessImpact }
- weaknesses: array of { title, description, evidence, businessImpact, siteContextRelevance }
- optimizationOpportunities: array of { title, description, expectedImpact, effort, recommendations, relatedElements }
- priorityScore: number 0-100
- quickWins: array of strings`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new page optimization agent instance.
 */
export function createPageOptimizationAgent(
  options?: PageOptimizationAgentOptions
): PageOptimizationAgent {
  return new PageOptimizationAgent(options);
}

/**
 * Run page optimization on a single page.
 */
export async function runPageOptimization(
  input: PageOptimizationInput,
  options?: PageOptimizationAgentOptions
): Promise<PageOptimizationAgentResult> {
  const agent = createPageOptimizationAgent(options);
  return agent.run(input);
}

/**
 * Run page optimization on multiple pages.
 */
export async function runPageOptimizations(
  pageReviews: PageReviewOutput[],
  siteContext: SiteContextOutput,
  options?: PageOptimizationAgentOptions & { concurrency?: number }
): Promise<PageOptimizationAgentResult[]> {
  const agent = createPageOptimizationAgent(options);
  return agent.runBatch(pageReviews, siteContext, { concurrency: options?.concurrency });
}

/**
 * Sort optimization results by priority score (highest first).
 */
export function sortByPriority(
  results: PageOptimizationAgentResult[]
): PageOptimizationAgentResult[] {
  return [...results].sort((a, b) => {
    const scoreA = a.output?.priorityScore ?? 0;
    const scoreB = b.output?.priorityScore ?? 0;
    return scoreB - scoreA;
  });
}

/**
 * Get all quick wins across multiple optimization results.
 */
export function aggregateQuickWins(
  results: PageOptimizationAgentResult[]
): Array<{ pageId: string; url: string; quickWin: string }> {
  const quickWins: Array<{ pageId: string; url: string; quickWin: string }> = [];

  for (const result of results) {
    if (result.success && result.output) {
      for (const quickWin of result.output.quickWins) {
        quickWins.push({
          pageId: result.output.pageId,
          url: result.output.url,
          quickWin,
        });
      }
    }
  }

  return quickWins;
}
