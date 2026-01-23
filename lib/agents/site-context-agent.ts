/**
 * DesignForge Site Context Synthesis Agent
 *
 * Phase 2 of the multi-phase review pipeline.
 * Aggregates individual page reviews into a holistic site-wide understanding,
 * identifying patterns, inconsistencies, and cross-page opportunities.
 *
 * @module designforge/lib/agents/site-context-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import {
  SiteContextOutputSchema,
  type SiteContextOutput,
  type PageReviewOutput,
} from '../types/multi-phase-review';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the site context synthesis agent.
 */
export interface SiteContextInput {
  /** Base URL of the site */
  baseUrl: string;
  /** All page reviews to synthesize */
  pageReviews: PageReviewOutput[];
}

/**
 * Options for site context agent execution.
 */
export interface SiteContextAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for synthesis in milliseconds (default: 180000 = 3 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of site context agent execution.
 */
export interface SiteContextAgentResult {
  /** Whether the synthesis was successful */
  success: boolean;
  /** The synthesis output (if successful) */
  output?: SiteContextOutput;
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

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes - synthesis needs time for CLI
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'site-context.md');

// =============================================================================
// Site Context Synthesis Agent Class
// =============================================================================

/**
 * Agent for synthesizing individual page reviews into site-wide context.
 */
export class SiteContextAgent {
  private options: Required<SiteContextAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: SiteContextAgentOptions = {}) {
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
   * Create summarized page review data for the prompt.
   * We include a condensed version to fit within context limits.
   */
  private summarizePageReviews(pageReviews: PageReviewOutput[]): string {
    const summaries = pageReviews.map((review) => ({
      pageId: review.pageId,
      url: review.url,
      breakpoint: review.breakpoint,
      // Content summary
      content: {
        headings: review.content.headings.map((h) => `H${h.level}: ${h.text}`),
        paragraphCount: review.content.paragraphCount,
        imageCount: review.content.images.length,
        linkCount: review.content.links.length,
        formCount: review.content.forms.length,
        mediaCount: review.content.media.length,
      },
      // UI summary
      ui: {
        layoutType: review.ui.layoutType,
        colorUsage: review.ui.colorUsage,
        typography: review.ui.typography,
        navigationType: review.ui.navigationType,
        footerType: review.ui.footerType,
      },
      // Quality summary
      quality: review.quality,
    }));

    return JSON.stringify(summaries, null, 2);
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: SiteContextInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageReviewSummaries = this.summarizePageReviews(input.pageReviews);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{baseUrl\}\}/g, input.baseUrl)
      .replace(/\{\{pageCount\}\}/g, String(input.pageReviews.length))
      .replace(/\{\{pageReviewSummaries\}\}/g, pageReviewSummaries);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the SiteContextOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: SiteContextInput): SiteContextOutput {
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
    const validated = SiteContextOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      timestamp: parsed.timestamp ?? new Date().toISOString(),
      pagesAnalyzed: parsed.pagesAnalyzed ?? input.pageReviews.length,
      baseUrl: parsed.baseUrl ?? input.baseUrl,
    });

    return validated;
  }

  /**
   * Run the site context synthesis agent.
   */
  async run(input: SiteContextInput): Promise<SiteContextAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Synthesizing site context for ${input.baseUrl} (${input.pageReviews.length} pages)`);

      // Validate we have page reviews to synthesize
      if (input.pageReviews.length === 0) {
        return {
          success: false,
          error: 'No page reviews provided for synthesis',
          durationMs: Date.now() - startTime,
        };
      }

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Run Claude (no files needed - synthesis is text-based)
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

        this.log('info', `Successfully synthesized site context: ${input.baseUrl}`);
        this.log('info', `  - Navigation items: ${output.siteStructure.navigation.primaryNav.length}`);
        this.log('info', `  - User journeys: ${output.siteStructure.userJourneys.length}`);
        this.log('info', `  - Cross-page issues: ${output.crossPageIssues.length}`);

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
   * Log a message if verbose mode is enabled.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[SiteContextAgent]`;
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
    return `You are a Site Context Synthesis agent for DesignForge. Synthesize individual page reviews into a holistic site-wide understanding.

Site URL: {{baseUrl}}
Pages Analyzed: {{pageCount}}

Page Reviews:
{{pageReviewSummaries}}

Analyze all page reviews and synthesize:

1. **Site Structure**: Navigation hierarchy, information architecture, user journeys
2. **Brand Consistency**: Color palette, typography system, visual language, tone
3. **Content Strategy**: Messaging themes, CTA patterns, proof points
4. **Cross-Page Issues**: Inconsistencies, navigation problems, broken elements
5. **Overall Assessment**: Site strengths and weaknesses

Output a JSON object matching the SiteContextOutput schema with these fields:
- timestamp, pagesAnalyzed, baseUrl
- siteStructure: { navigation, informationArchitecture, userJourneys }
- brandConsistency: { colorPalette, typographySystem, visualLanguage, tone, consistencyScore }
- contentStrategy: { messagingThemes, ctaPatterns, proofPoints }
- crossPageIssues: array of { type, description, affectedPages, severity, suggestedFix }
- overallAssessment: executive summary string`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new site context synthesis agent instance.
 */
export function createSiteContextAgent(
  options?: SiteContextAgentOptions
): SiteContextAgent {
  return new SiteContextAgent(options);
}

/**
 * Run site context synthesis on page reviews.
 */
export async function runSiteContextSynthesis(
  input: SiteContextInput,
  options?: SiteContextAgentOptions
): Promise<SiteContextAgentResult> {
  const agent = createSiteContextAgent(options);
  return agent.run(input);
}

/**
 * Extract base URL from a collection of page reviews.
 */
export function extractBaseUrl(pageReviews: PageReviewOutput[]): string {
  if (pageReviews.length === 0) {
    throw new Error('Cannot extract base URL from empty page reviews');
  }

  try {
    const firstUrl = new URL(pageReviews[0].url);
    return `${firstUrl.protocol}//${firstUrl.host}`;
  } catch {
    // If URL parsing fails, return the first page URL as-is
    return pageReviews[0].url;
  }
}

/**
 * Run site context synthesis with automatic base URL extraction.
 */
export async function runSiteContextSynthesisFromReviews(
  pageReviews: PageReviewOutput[],
  options?: SiteContextAgentOptions
): Promise<SiteContextAgentResult> {
  const baseUrl = extractBaseUrl(pageReviews);
  return runSiteContextSynthesis({ baseUrl, pageReviews }, options);
}
