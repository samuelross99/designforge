/**
 * DesignForge Page Copy Agent
 *
 * Phase 1C of the copywriting analysis pipeline.
 * Analyzes individual page screenshots to extract a comprehensive inventory
 * of copy elements, messaging effectiveness, and initial quality assessment.
 *
 * @module designforge/lib/agents/page-copy-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  PageCopyAnalysisOutputSchema,
  type PageCopyAnalysisOutput,
} from '../types/copywriting';
import type { Breakpoint } from '../types/config';
import type { CaptureResult } from '../types/capture';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the page copy agent.
 */
export interface PageCopyInput {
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
  /** Target audience description (optional context) */
  targetAudience?: string;
  /** Industry/vertical (optional context) */
  industry?: string;
}

/**
 * Options for page copy agent execution.
 */
export interface PageCopyAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds (default: 300000 = 5 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Analysis depth */
  analysisDepth?: 'quick' | 'standard' | 'comprehensive';
}

/**
 * Result of page copy agent execution.
 */
export interface PageCopyAgentResult {
  /** Whether the analysis was successful */
  success: boolean;
  /** The analysis output (if successful) */
  output?: PageCopyAnalysisOutput;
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
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'page-copy.md');

// =============================================================================
// Page Copy Agent Class
// =============================================================================

/**
 * Agent for analyzing copy/messaging on individual page screenshots.
 */
export class PageCopyAgent {
  private options: Required<PageCopyAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: PageCopyAgentOptions = {}) {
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
  private async buildPrompt(input: PageCopyInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageId = input.pageId ?? this.generatePageId(input.url, input.breakpoint);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{url\}\}/g, input.url)
      .replace(/\{\{breakpoint\}\}/g, input.breakpoint)
      .replace(/\{\{screenshotPath\}\}/g, input.screenshotPath)
      .replace(/\{\{pageType\}\}/g, input.pageType ?? 'other')
      .replace(/\{\{pageId\}\}/g, pageId)
      .replace(/\{\{targetAudience\}\}/g, input.targetAudience ?? 'general website visitors')
      .replace(/\{\{industry\}\}/g, input.industry ?? 'not specified')
      .replace(/\{\{analysisDepth\}\}/g, this.options.analysisDepth);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageCopyAnalysisOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: PageCopyInput): PageCopyAnalysisOutput {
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
    const validated = PageCopyAnalysisOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      pageId: parsed.pageId ?? this.generatePageId(input.url, input.breakpoint),
      url: parsed.url ?? input.url,
      breakpoint: parsed.breakpoint ?? input.breakpoint,
      timestamp: parsed.timestamp ?? new Date().toISOString(),
    });

    return validated;
  }

  /**
   * Run the page copy agent on a single input.
   */
  async run(input: PageCopyInput): Promise<PageCopyAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Analyzing copy: ${input.url} at ${input.breakpoint}`);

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

        this.log('info', `Successfully analyzed copy: ${input.url} (score: ${output.copyScore})`);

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
   * Run the page copy agent on multiple captures in parallel.
   * @param captures - Array of capture results
   * @param options - Options for batch processing
   * @param options.concurrency - Max concurrent analyses (default: 3)
   * @param options.baseDir - Base directory for resolving relative screenshot paths
   * @param options.targetAudience - Target audience for all pages
   * @param options.industry - Industry context for all pages
   */
  async runBatch(
    captures: CaptureResult[],
    options: {
      concurrency?: number;
      baseDir?: string;
      targetAudience?: string;
      industry?: string;
    } = {}
  ): Promise<PageCopyAgentResult[]> {
    const concurrency = options.concurrency ?? 3;
    const baseDir = options.baseDir ?? '';
    const results: PageCopyAgentResult[] = [];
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
          targetAudience: options.targetAudience,
          industry: options.industry,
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
      const prefix = `[PageCopyAgent]`;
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
    return `You are a Page Copy Analysis agent for DesignForge. Analyze the screenshot and extract a comprehensive inventory of all copywriting elements.

URL: {{url}}
Breakpoint: {{breakpoint}}
Page Type: {{pageType}}
Page ID: {{pageId}}
Target Audience: {{targetAudience}}
Industry: {{industry}}

Analyze the screenshot at {{screenshotPath}} and provide:

1. **Headline Analysis**: Analyze all headings (H1, H2, etc.) for clarity, benefit focus, emotional resonance, urgency, and specificity
2. **Value Proposition**: Identify and assess the value proposition (clarity, uniqueness, placement, pain points, outcomes)
3. **CTA Analysis**: Analyze all calls-to-action (hierarchy, visibility, action verbs, benefits, urgency)
4. **Tone & Voice**: Assess the tone (formal/casual/technical/etc.), consistency, audience match
5. **Persuasion Elements**: Identify social proof, objection handlers, benefits vs features, emotional triggers
6. **Readability**: Assess reading level, sentence length, jargon, scannability
7. **Content Gaps**: Identify missing or weak content elements

Output a JSON object matching the PageCopyAnalysisOutput schema.`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new page copy agent instance.
 */
export function createPageCopyAgent(
  options?: PageCopyAgentOptions
): PageCopyAgent {
  return new PageCopyAgent(options);
}

/**
 * Run page copy analysis on a single capture.
 */
export async function runPageCopyAnalysis(
  input: PageCopyInput,
  options?: PageCopyAgentOptions
): Promise<PageCopyAgentResult> {
  const agent = createPageCopyAgent(options);
  return agent.run(input);
}

/**
 * Run page copy analysis on multiple captures.
 */
export async function runPageCopyAnalyses(
  captures: CaptureResult[],
  options?: PageCopyAgentOptions & {
    concurrency?: number;
    targetAudience?: string;
    industry?: string;
  }
): Promise<PageCopyAgentResult[]> {
  const agent = createPageCopyAgent(options);
  return agent.runBatch(captures, {
    concurrency: options?.concurrency,
    targetAudience: options?.targetAudience,
    industry: options?.industry,
  });
}
