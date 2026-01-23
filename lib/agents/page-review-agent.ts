/**
 * DesignForge Page Review Agent
 *
 * Phase 1 of the multi-phase review pipeline.
 * Analyzes individual page screenshots to extract a comprehensive inventory
 * of content, UI/UX observations, and initial quality assessment.
 *
 * @module designforge/lib/agents/page-review-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  PageReviewOutputSchema,
  type PageReviewOutput,
} from '../types/multi-phase-review';
import type { Breakpoint } from '../types/config';
import type { CaptureResult } from '../types/capture';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the page review agent.
 */
export interface PageReviewInput {
  /** URL of the page */
  url: string;
  /** Breakpoint being analyzed */
  breakpoint: Breakpoint;
  /** Path to the screenshot file */
  screenshotPath: string;
  /** Page type classification */
  pageType?: string;
  /** Unique page identifier (auto-generated if not provided) */
  pageId?: string;
}

/**
 * Options for page review agent execution.
 */
export interface PageReviewAgentOptions {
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
 * Result of page review agent execution.
 */
export interface PageReviewAgentResult {
  /** Whether the review was successful */
  success: boolean;
  /** The review output (if successful) */
  output?: PageReviewOutput;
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

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes - vision tasks need more time
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'page-review.md');

// =============================================================================
// Page Review Agent Class
// =============================================================================

/**
 * Agent for analyzing individual page screenshots.
 */
export class PageReviewAgent {
  private options: Required<PageReviewAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: PageReviewAgentOptions = {}) {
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
    } catch (error) {
      // Fall back to inline template if file not found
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
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: PageReviewInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageId = input.pageId ?? this.generatePageId(input.url, input.breakpoint);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{url\}\}/g, input.url)
      .replace(/\{\{breakpoint\}\}/g, input.breakpoint)
      .replace(/\{\{screenshotPath\}\}/g, input.screenshotPath)
      .replace(/\{\{pageType\}\}/g, input.pageType ?? 'other')
      .replace(/\{\{pageId\}\}/g, pageId);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageReviewOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: PageReviewInput): PageReviewOutput {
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
    const validated = PageReviewOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      pageId: parsed.pageId ?? this.generatePageId(input.url, input.breakpoint),
      url: parsed.url ?? input.url,
      breakpoint: parsed.breakpoint ?? input.breakpoint,
      screenshotPath: parsed.screenshotPath ?? input.screenshotPath,
      timestamp: parsed.timestamp ?? new Date().toISOString(),
    });

    return validated;
  }

  /**
   * Run the page review agent on a single input.
   */
  async run(input: PageReviewInput): Promise<PageReviewAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Reviewing page: ${input.url} at ${input.breakpoint}`);

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Run Claude with the screenshot as a file reference
      const result = await this.runner.run({
        prompt,
        files: [input.screenshotPath],
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries,
      });

      if (!result.success) {
        // Log detailed error info for debugging
        this.log('error', `Claude execution failed: ${result.error}`);
        this.log('error', `Exit code: ${result.exitCode}`);
        if (result.stdout) {
          this.log('error', `stdout (first 500 chars): ${result.stdout.slice(0, 500)}`);
        }
        if (result.stderr) {
          this.log('error', `stderr: ${result.stderr}`);
        }
        if (result.timedOut) {
          this.log('error', `Timed out after ${this.options.timeoutMs}ms`);
        }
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

        this.log('info', `Successfully reviewed: ${input.url}`);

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
   * Run the page review agent on multiple captures in parallel.
   * @param captures - Array of capture results
   * @param options - Options for batch processing
   * @param options.concurrency - Max concurrent reviews (default: 3)
   * @param options.baseDir - Base directory for resolving relative screenshot paths
   */
  async runBatch(
    captures: CaptureResult[],
    options: { concurrency?: number; baseDir?: string } = {}
  ): Promise<PageReviewAgentResult[]> {
    const concurrency = options.concurrency ?? 3;
    const baseDir = options.baseDir ?? '';
    const results: PageReviewAgentResult[] = [];
    const queue = [...captures];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, concurrency);
      const batchPromises = batch.map((capture) => {
        // Resolve the screenshot path - combine baseDir with relative path if provided
        // IMPORTANT: Normalize to forward slashes for cross-platform compatibility
        // Windows path.join() uses backslashes which can cause issues with Claude CLI
        const rawPath = baseDir
          ? join(baseDir, capture.screenshot.path)
          : capture.screenshot.path;
        const screenshotPath = rawPath.replace(/\\/g, '/');

        return this.run({
          url: capture.url,
          breakpoint: capture.breakpoint,
          screenshotPath,
          pageType: capture.pageType,
        });
      });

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
      const prefix = `[PageReviewAgent]`;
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
    return `You are a Page Review agent for DesignForge. Analyze the screenshot and extract a comprehensive inventory.

URL: {{url}}
Breakpoint: {{breakpoint}}
Page Type: {{pageType}}
Page ID: {{pageId}}

Analyze the screenshot at {{screenshotPath}} and provide:

1. **Content Inventory**: All headings, paragraphs, images, links, forms, and media elements
2. **UI/UX Observations**: Layout type, visual hierarchy, color usage, typography, spacing
3. **Quality Assessment**: Strengths, concerns, and opportunities

Output a JSON object matching the PageReviewOutput schema with these fields:
- pageId, url, breakpoint, screenshotPath, timestamp
- content: { headings, paragraphCount, estimatedWordCount, images, links, forms, media }
- ui: { layoutType, visualHierarchy, colorUsage, typography, spacing, navigationType, footerType }
- quality: { strengths, concerns, opportunities }`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new page review agent instance.
 */
export function createPageReviewAgent(
  options?: PageReviewAgentOptions
): PageReviewAgent {
  return new PageReviewAgent(options);
}

/**
 * Run page review on a single capture.
 */
export async function runPageReview(
  input: PageReviewInput,
  options?: PageReviewAgentOptions
): Promise<PageReviewAgentResult> {
  const agent = createPageReviewAgent(options);
  return agent.run(input);
}

/**
 * Run page review on multiple captures.
 */
export async function runPageReviews(
  captures: CaptureResult[],
  options?: PageReviewAgentOptions & { concurrency?: number }
): Promise<PageReviewAgentResult[]> {
  const agent = createPageReviewAgent(options);
  return agent.runBatch(captures, { concurrency: options?.concurrency });
}
