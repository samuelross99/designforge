/**
 * DesignForge Site Messaging Synthesis Agent
 *
 * Phase 2C of the copywriting analysis pipeline.
 * Aggregates individual page copy analyses into a holistic site-wide messaging
 * assessment, identifying narrative flow, consistency, and strategic gaps.
 *
 * @module designforge/lib/agents/site-messaging-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  SiteMessagingSynthesisOutputSchema,
  type SiteMessagingSynthesisOutput,
  type PageCopyAnalysisOutput,
} from '../types/copywriting';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the site messaging synthesis agent.
 */
export interface SiteMessagingInput {
  /** Base URL of the site */
  baseUrl: string;
  /** All page copy analyses to synthesize */
  pageCopyAnalyses: PageCopyAnalysisOutput[];
  /** Target audience description */
  targetAudience?: string;
  /** Industry/vertical */
  industry?: string;
  /** Business type (B2B, B2C, etc.) */
  businessType?: string;
}

/**
 * Options for site messaging agent execution.
 */
export interface SiteMessagingAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for synthesis in milliseconds (default: 300000 = 5 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of site messaging agent execution.
 */
export interface SiteMessagingAgentResult {
  /** Whether the synthesis was successful */
  success: boolean;
  /** The synthesis output (if successful) */
  output?: SiteMessagingSynthesisOutput;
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

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes - synthesis needs time
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'site-messaging.md');

// =============================================================================
// Site Messaging Synthesis Agent Class
// =============================================================================

/**
 * Agent for synthesizing individual page copy analyses into site-wide messaging assessment.
 */
export class SiteMessagingAgent {
  private options: Required<SiteMessagingAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: SiteMessagingAgentOptions = {}) {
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
   * Create summarized page copy analysis data for the prompt.
   * We include a condensed version to fit within context limits.
   */
  private summarizePageCopyAnalyses(analyses: PageCopyAnalysisOutput[]): string {
    const summaries = analyses.map((analysis) => ({
      pageId: analysis.pageId,
      url: analysis.url,
      breakpoint: analysis.breakpoint,
      copyScore: analysis.copyScore,
      // Headline summary
      headlines: {
        primary: analysis.headlineAnalysis.primary?.text,
        primaryClarity: analysis.headlineAnalysis.primary?.clarity,
        overallEffectiveness: analysis.headlineAnalysis.overallEffectiveness,
        supportingCount: analysis.headlineAnalysis.supporting.length,
      },
      // Value proposition summary
      valueProposition: {
        detected: analysis.valueProposition.detected,
        statement: analysis.valueProposition.statement,
        clarity: analysis.valueProposition.clarity,
        uniqueness: analysis.valueProposition.uniqueness,
        placement: analysis.valueProposition.placement,
      },
      // CTA summary
      cta: {
        count: analysis.ctaAnalysis.ctas.length,
        hasClearPrimary: analysis.ctaAnalysis.hasClearPrimary,
        effectivenessScore: analysis.ctaAnalysis.effectivenessScore,
        primaryCta: analysis.ctaAnalysis.ctas[analysis.ctaAnalysis.primaryIndex ?? 0]?.text,
      },
      // Tone summary
      tone: {
        primary: analysis.toneVoice.primaryTone,
        secondary: analysis.toneVoice.secondaryTones,
        consistency: analysis.toneVoice.consistency,
        formalityLevel: analysis.toneVoice.formalityLevel,
      },
      // Persuasion summary
      persuasion: {
        socialProofCount: analysis.persuasion.socialProof.items.length,
        socialProofSufficiency: analysis.persuasion.socialProof.sufficiency,
        benefitCount: analysis.persuasion.benefitStatements.length,
        featureCount: analysis.persuasion.featureStatements.length,
        persuasionScore: analysis.persuasion.persuasionScore,
      },
      // Readability summary
      readability: {
        level: analysis.readability.readingLevel,
        assessment: analysis.readability.readingLevelAssessment,
        scannability: analysis.readability.scannability.score,
        jargonLevel: analysis.readability.jargonLevel,
      },
      // Content gaps summary
      contentGaps: {
        gaps: analysis.contentGaps.gaps.map((g) => g.gap),
        criticalMissing: analysis.contentGaps.criticalMissing,
        completenessScore: analysis.contentGaps.completenessScore,
      },
      // Top issues
      topIssues: analysis.topIssues.slice(0, 3).map((i) => ({
        title: i.title,
        severity: i.severity,
        impact: i.impact,
      })),
      quickWins: analysis.quickWins,
    }));

    return JSON.stringify(summaries, null, 2);
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: SiteMessagingInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageCopySummaries = this.summarizePageCopyAnalyses(input.pageCopyAnalyses);

    // Collect all unique tones and value props
    const allTones = [...new Set(input.pageCopyAnalyses.map((a) => a.toneVoice.primaryTone))];
    const allValueProps = input.pageCopyAnalyses
      .filter((a) => a.valueProposition.detected && a.valueProposition.statement)
      .map((a) => a.valueProposition.statement);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{baseUrl\}\}/g, input.baseUrl)
      .replace(/\{\{pageCount\}\}/g, String(input.pageCopyAnalyses.length))
      .replace(/\{\{pageCopySummaries\}\}/g, pageCopySummaries)
      .replace(/\{\{targetAudience\}\}/g, input.targetAudience ?? 'general website visitors')
      .replace(/\{\{industry\}\}/g, input.industry ?? 'not specified')
      .replace(/\{\{businessType\}\}/g, input.businessType ?? 'not specified')
      .replace(/\{\{detectedTones\}\}/g, allTones.join(', ') || 'none detected')
      .replace(/\{\{valuePropositions\}\}/g, allValueProps.join('\n• ') || 'none detected');

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the SiteMessagingSynthesisOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: SiteMessagingInput): SiteMessagingSynthesisOutput {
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
    const validated = SiteMessagingSynthesisOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      timestamp: parsed.timestamp ?? new Date().toISOString(),
      pagesAnalyzed: parsed.pagesAnalyzed ?? input.pageCopyAnalyses.length,
      baseUrl: parsed.baseUrl ?? input.baseUrl,
    });

    return validated;
  }

  /**
   * Run the site messaging synthesis agent.
   */
  async run(input: SiteMessagingInput): Promise<SiteMessagingAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Synthesizing site messaging for ${input.baseUrl} (${input.pageCopyAnalyses.length} pages)`);

      // Validate we have page analyses to synthesize
      if (input.pageCopyAnalyses.length === 0) {
        return {
          success: false,
          error: 'No page copy analyses provided for synthesis',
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

        this.log('info', `Successfully synthesized site messaging: ${input.baseUrl}`);
        this.log('info', `  - Messaging score: ${output.messagingScore}/100`);
        this.log('info', `  - Audience journeys: ${output.audienceJourneys.length}`);
        this.log('info', `  - Sitemap recommendations: ${output.sitemapRecommendations.length}`);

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
      const prefix = `[SiteMessagingAgent]`;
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
    return `You are a Site Messaging Synthesis agent for DesignForge. Synthesize individual page copy analyses into a holistic site-wide messaging assessment.

Site URL: {{baseUrl}}
Pages Analyzed: {{pageCount}}
Target Audience: {{targetAudience}}
Industry: {{industry}}
Business Type: {{businessType}}

Page Copy Analyses:
{{pageCopySummaries}}

Synthesize all page copy analyses and assess:

1. **Core Message Consistency**: Is the core message/tagline consistent across pages?
2. **Story Arc Analysis**: Does the site tell a coherent story? What journey stages are covered?
3. **Audience Journeys**: Map likely user paths and identify gaps/friction
4. **Cross-Page Consistency**: Tone, terminology, brand voice consistency
5. **Content Completeness**: What essential content is present/missing?
6. **Sitemap Recommendations**: Should pages be added, removed, merged, or restructured?

Output a JSON object matching the SiteMessagingSynthesisOutput schema.`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new site messaging synthesis agent instance.
 */
export function createSiteMessagingAgent(
  options?: SiteMessagingAgentOptions
): SiteMessagingAgent {
  return new SiteMessagingAgent(options);
}

/**
 * Run site messaging synthesis on page copy analyses.
 */
export async function runSiteMessagingSynthesis(
  input: SiteMessagingInput,
  options?: SiteMessagingAgentOptions
): Promise<SiteMessagingAgentResult> {
  const agent = createSiteMessagingAgent(options);
  return agent.run(input);
}

/**
 * Extract base URL from a collection of page copy analyses.
 */
export function extractBaseUrlFromCopyAnalyses(analyses: PageCopyAnalysisOutput[]): string {
  if (analyses.length === 0) {
    throw new Error('Cannot extract base URL from empty page copy analyses');
  }

  try {
    const firstUrl = new URL(analyses[0].url);
    return `${firstUrl.protocol}//${firstUrl.host}`;
  } catch {
    // If URL parsing fails, return the first page URL as-is
    return analyses[0].url;
  }
}

/**
 * Run site messaging synthesis with automatic base URL extraction.
 */
export async function runSiteMessagingSynthesisFromAnalyses(
  pageCopyAnalyses: PageCopyAnalysisOutput[],
  options?: SiteMessagingAgentOptions & {
    targetAudience?: string;
    industry?: string;
    businessType?: string;
  }
): Promise<SiteMessagingAgentResult> {
  const baseUrl = extractBaseUrlFromCopyAnalyses(pageCopyAnalyses);
  return runSiteMessagingSynthesis(
    {
      baseUrl,
      pageCopyAnalyses,
      targetAudience: options?.targetAudience,
      industry: options?.industry,
      businessType: options?.businessType,
    },
    options
  );
}
