/**
 * DesignForge Copy Recommendations Agent
 *
 * Phase 3C of the copywriting analysis pipeline.
 * Generates actionable copy recommendations for individual pages
 * using both page copy analysis and site-wide messaging context.
 *
 * @module designforge/lib/agents/copy-recommendations-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  PageCopyRecommendationsOutputSchema,
  type PageCopyRecommendationsOutput,
  type PageCopyAnalysisOutput,
  type SiteMessagingSynthesisOutput,
} from '../types/copywriting';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the copy recommendations agent.
 */
export interface CopyRecommendationsInput {
  /** Page copy analysis from Phase 1C */
  pageCopyAnalysis: PageCopyAnalysisOutput;
  /** Site messaging synthesis from Phase 2C */
  siteMessaging: SiteMessagingSynthesisOutput;
  /** Target audience description */
  targetAudience?: string;
  /** Industry/vertical */
  industry?: string;
}

/**
 * Options for copy recommendations agent execution.
 */
export interface CopyRecommendationsAgentOptions {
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
}

/**
 * Result of copy recommendations agent execution.
 */
export interface CopyRecommendationsAgentResult {
  /** Whether the recommendations were generated successfully */
  success: boolean;
  /** The recommendations output (if successful) */
  output?: PageCopyRecommendationsOutput;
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

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'copy-recommendations.md');

// =============================================================================
// Copy Recommendations Agent Class
// =============================================================================

/**
 * Agent for generating copy recommendations for individual pages.
 */
export class CopyRecommendationsAgent {
  private options: Required<CopyRecommendationsAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: CopyRecommendationsAgentOptions = {}) {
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
   * Create a condensed summary of the page copy analysis.
   */
  private summarizePageCopyAnalysis(analysis: PageCopyAnalysisOutput): string {
    const summary = {
      pageId: analysis.pageId,
      url: analysis.url,
      breakpoint: analysis.breakpoint,
      copyScore: analysis.copyScore,
      headlines: {
        primary: analysis.headlineAnalysis.primary,
        supporting: analysis.headlineAnalysis.supporting.map((h) => ({
          text: h.text,
          level: h.level,
          clarity: h.clarity,
          issues: h.issues,
        })),
        overallEffectiveness: analysis.headlineAnalysis.overallEffectiveness,
      },
      valueProposition: analysis.valueProposition,
      ctas: {
        items: analysis.ctaAnalysis.ctas.map((c) => ({
          text: c.text,
          type: c.type,
          visibility: c.visibility,
          actionVerb: c.actionVerb,
          benefitIncluded: c.benefitIncluded,
          issues: c.issues,
          suggestions: c.suggestions,
        })),
        hasClearPrimary: analysis.ctaAnalysis.hasClearPrimary,
        effectivenessScore: analysis.ctaAnalysis.effectivenessScore,
        issues: analysis.ctaAnalysis.issues,
      },
      tone: analysis.toneVoice,
      persuasion: {
        socialProofSufficiency: analysis.persuasion.socialProof.sufficiency,
        benefitStatements: analysis.persuasion.benefitStatements,
        featureStatements: analysis.persuasion.featureStatements,
        benefitToFeatureRatio: analysis.persuasion.benefitToFeatureRatio,
        persuasionScore: analysis.persuasion.persuasionScore,
        issues: analysis.persuasion.issues,
      },
      readability: analysis.readability,
      contentGaps: analysis.contentGaps,
      topIssues: analysis.topIssues,
      quickWins: analysis.quickWins,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create a condensed summary of the site messaging synthesis.
   */
  private summarizeSiteMessaging(siteMessaging: SiteMessagingSynthesisOutput): string {
    const summary = {
      baseUrl: siteMessaging.baseUrl,
      messagingScore: siteMessaging.messagingScore,
      coreMessage: {
        message: siteMessaging.coreMessage.coreMessage,
        consistency: siteMessaging.coreMessage.consistency,
      },
      storyArc: {
        hasNarrativeFlow: siteMessaging.storyArc.hasNarrativeFlow,
        coherenceScore: siteMessaging.storyArc.coherenceScore,
        weakStages: siteMessaging.storyArc.weakStages,
      },
      consistency: {
        toneConsistency: siteMessaging.consistency.toneConsistency,
        terminologyConsistency: siteMessaging.consistency.terminologyConsistency,
        brandVoiceScore: siteMessaging.consistency.brandVoiceScore,
        issues: siteMessaging.consistency.issues,
      },
      contentCompleteness: {
        criticallyMissing: siteMessaging.contentCompleteness.criticallyMissing,
        completenessScore: siteMessaging.contentCompleteness.completenessScore,
      },
      topGaps: siteMessaging.topGaps,
      strategicRecommendations: siteMessaging.strategicRecommendations,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: CopyRecommendationsInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageCopySummary = this.summarizePageCopyAnalysis(input.pageCopyAnalysis);
    const siteMessagingSummary = this.summarizeSiteMessaging(input.siteMessaging);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{url\}\}/g, input.pageCopyAnalysis.url)
      .replace(/\{\{breakpoint\}\}/g, input.pageCopyAnalysis.breakpoint)
      .replace(/\{\{pageId\}\}/g, input.pageCopyAnalysis.pageId)
      .replace(/\{\{currentScore\}\}/g, String(input.pageCopyAnalysis.copyScore))
      .replace(/\{\{pageCopySummary\}\}/g, pageCopySummary)
      .replace(/\{\{siteMessagingSummary\}\}/g, siteMessagingSummary)
      .replace(/\{\{targetAudience\}\}/g, input.targetAudience ?? 'general website visitors')
      .replace(/\{\{industry\}\}/g, input.industry ?? 'not specified')
      .replace(/\{\{coreMessage\}\}/g, input.siteMessaging.coreMessage.coreMessage ?? 'not defined');

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageCopyRecommendationsOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: CopyRecommendationsInput): PageCopyRecommendationsOutput {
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
    const validated = PageCopyRecommendationsOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      pageId: parsed.pageId ?? input.pageCopyAnalysis.pageId,
      url: parsed.url ?? input.pageCopyAnalysis.url,
      breakpoint: parsed.breakpoint ?? input.pageCopyAnalysis.breakpoint,
      timestamp: parsed.timestamp ?? new Date().toISOString(),
      currentScore: parsed.currentScore ?? input.pageCopyAnalysis.copyScore,
    });

    return validated;
  }

  /**
   * Run the copy recommendations agent on a single input.
   */
  async run(input: CopyRecommendationsInput): Promise<CopyRecommendationsAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Generating copy recommendations: ${input.pageCopyAnalysis.url} at ${input.pageCopyAnalysis.breakpoint}`);

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Run Claude (no files needed - recommendations are text-based)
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

        this.log('info', `Successfully generated copy recommendations: ${input.pageCopyAnalysis.url}`);
        this.log('info', `  - Current score: ${output.currentScore} -> Projected: ${output.projectedScore}`);
        this.log('info', `  - Headline rewrites: ${output.headlineRewrites.length}`);
        this.log('info', `  - CTA rewrites: ${output.ctaRewrites.length}`);
        this.log('info', `  - Content additions: ${output.contentAdditions.length}`);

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
   * Run the copy recommendations agent on multiple page analyses in parallel.
   */
  async runBatch(
    pageCopyAnalyses: PageCopyAnalysisOutput[],
    siteMessaging: SiteMessagingSynthesisOutput,
    options: {
      concurrency?: number;
      targetAudience?: string;
      industry?: string;
    } = {}
  ): Promise<CopyRecommendationsAgentResult[]> {
    const concurrency = options.concurrency ?? 3;
    const results: CopyRecommendationsAgentResult[] = [];
    const queue = [...pageCopyAnalyses];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, concurrency);
      const batchPromises = batch.map((pageCopyAnalysis) =>
        this.run({
          pageCopyAnalysis,
          siteMessaging,
          targetAudience: options.targetAudience,
          industry: options.industry,
        })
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
      const prefix = `[CopyRecommendationsAgent]`;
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
    return `You are a Copy Recommendations agent for DesignForge. Generate actionable copy recommendations using page copy analysis and site messaging context.

URL: {{url}}
Breakpoint: {{breakpoint}}
Page ID: {{pageId}}
Current Copy Score: {{currentScore}}
Target Audience: {{targetAudience}}
Industry: {{industry}}
Core Message: {{coreMessage}}

Page Copy Analysis:
{{pageCopySummary}}

Site Messaging Context:
{{siteMessagingSummary}}

Generate specific recommendations:

1. **Headline Rewrites**: Current text, proposed text, rationale, expected impact
2. **CTA Rewrites**: Current text, proposed text, placement recommendation, rationale
3. **Content Additions**: What to add, where, content type, suggested copy
4. **Content Removals**: What to remove and why
5. **Structural Changes**: How to reorganize content
6. **Prioritized Task List**: Ranked by impact and effort
7. **Quick Wins**: Changes implementable in < 1 hour

Output a JSON object matching the PageCopyRecommendationsOutput schema.`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new copy recommendations agent instance.
 */
export function createCopyRecommendationsAgent(
  options?: CopyRecommendationsAgentOptions
): CopyRecommendationsAgent {
  return new CopyRecommendationsAgent(options);
}

/**
 * Run copy recommendations on a single page.
 */
export async function runCopyRecommendations(
  input: CopyRecommendationsInput,
  options?: CopyRecommendationsAgentOptions
): Promise<CopyRecommendationsAgentResult> {
  const agent = createCopyRecommendationsAgent(options);
  return agent.run(input);
}

/**
 * Run copy recommendations on multiple pages.
 */
export async function runCopyRecommendationsBatch(
  pageCopyAnalyses: PageCopyAnalysisOutput[],
  siteMessaging: SiteMessagingSynthesisOutput,
  options?: CopyRecommendationsAgentOptions & {
    concurrency?: number;
    targetAudience?: string;
    industry?: string;
  }
): Promise<CopyRecommendationsAgentResult[]> {
  const agent = createCopyRecommendationsAgent(options);
  return agent.runBatch(pageCopyAnalyses, siteMessaging, {
    concurrency: options?.concurrency,
    targetAudience: options?.targetAudience,
    industry: options?.industry,
  });
}

/**
 * Sort recommendations by projected score improvement (highest first).
 */
export function sortByImprovement(
  results: CopyRecommendationsAgentResult[]
): CopyRecommendationsAgentResult[] {
  return [...results].sort((a, b) => {
    const improvementA = (a.output?.projectedScore ?? 0) - (a.output?.currentScore ?? 0);
    const improvementB = (b.output?.projectedScore ?? 0) - (b.output?.currentScore ?? 0);
    return improvementB - improvementA;
  });
}

/**
 * Get all headline rewrites across multiple recommendation results.
 */
export function aggregateHeadlineRewrites(
  results: CopyRecommendationsAgentResult[]
): Array<{ pageId: string; url: string; current: string; proposed: string; impact: string }> {
  const rewrites: Array<{ pageId: string; url: string; current: string; proposed: string; impact: string }> = [];

  for (const result of results) {
    if (result.success && result.output) {
      for (const rewrite of result.output.headlineRewrites) {
        rewrites.push({
          pageId: result.output.pageId,
          url: result.output.url,
          current: rewrite.current,
          proposed: rewrite.proposed,
          impact: rewrite.impact,
        });
      }
    }
  }

  return rewrites;
}

/**
 * Get all CTA rewrites across multiple recommendation results.
 */
export function aggregateCTARewrites(
  results: CopyRecommendationsAgentResult[]
): Array<{ pageId: string; url: string; current: string; proposed: string; impact: string }> {
  const rewrites: Array<{ pageId: string; url: string; current: string; proposed: string; impact: string }> = [];

  for (const result of results) {
    if (result.success && result.output) {
      for (const rewrite of result.output.ctaRewrites) {
        rewrites.push({
          pageId: result.output.pageId,
          url: result.output.url,
          current: rewrite.current,
          proposed: rewrite.proposed,
          impact: rewrite.impact,
        });
      }
    }
  }

  return rewrites;
}
