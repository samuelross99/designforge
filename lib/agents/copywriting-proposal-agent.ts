/**
 * DesignForge Copywriting Proposal Agent
 *
 * Phase 4C of the copywriting analysis pipeline.
 * Synthesizes all prior copy analysis phases into a comprehensive
 * copywriting proposal with messaging framework, page summaries,
 * and phased implementation plan.
 *
 * @module designforge/lib/agents/copywriting-proposal-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  CopywritingProposalOutputSchema,
  type CopywritingProposalOutput,
  type PageCopyAnalysisOutput,
  type SiteMessagingSynthesisOutput,
  type PageCopyRecommendationsOutput,
} from '../types/copywriting';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the copywriting proposal agent.
 */
export interface CopywritingProposalInput {
  /** All page copy analyses from Phase 1C */
  pageCopyAnalyses: PageCopyAnalysisOutput[];
  /** Site messaging synthesis from Phase 2C */
  siteMessaging: SiteMessagingSynthesisOutput;
  /** All page copy recommendations from Phase 3C */
  copyRecommendations: PageCopyRecommendationsOutput[];
  /** Target audience description */
  targetAudience?: string;
  /** Industry/vertical */
  industry?: string;
  /** Business type (B2B, B2C, etc.) */
  businessType?: string;
  /** Company/brand name */
  brandName?: string;
}

/**
 * Options for copywriting proposal agent execution.
 */
export interface CopywritingProposalAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for proposal generation in milliseconds (default: 420000 = 7 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Proposal depth: quick, standard, comprehensive */
  proposalDepth?: 'quick' | 'standard' | 'comprehensive';
}

/**
 * Result of copywriting proposal agent execution.
 */
export interface CopywritingProposalAgentResult {
  /** Whether the proposal was generated successfully */
  success: boolean;
  /** The proposal output (if successful) */
  output?: CopywritingProposalOutput;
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

const DEFAULT_TIMEOUT_MS = 420000; // 7 minutes - comprehensive synthesis
const DEFAULT_MAX_RETRIES = 2;

// Timeout adjustments based on proposal depth
const DEPTH_TIMEOUT_MULTIPLIERS = {
  quick: 0.6,
  standard: 1.0,
  comprehensive: 1.5,
};

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'copywriting-proposal.md');

// =============================================================================
// Copywriting Proposal Agent Class
// =============================================================================

/**
 * Agent for generating comprehensive copywriting proposals.
 */
export class CopywritingProposalAgent {
  private options: Required<CopywritingProposalAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: CopywritingProposalAgentOptions = {}) {
    const depth = options.proposalDepth ?? 'standard';
    const baseTimeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const adjustedTimeout = Math.round(baseTimeout * DEPTH_TIMEOUT_MULTIPLIERS[depth]);

    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: adjustedTimeout,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
      proposalDepth: depth,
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
   * Create summary statistics from page analyses.
   */
  private summarizePageAnalyses(analyses: PageCopyAnalysisOutput[]): string {
    const avgScore = analyses.reduce((sum, a) => sum + a.copyScore, 0) / analyses.length;
    const lowestScoring = [...analyses].sort((a, b) => a.copyScore - b.copyScore).slice(0, 3);
    const highestScoring = [...analyses].sort((a, b) => b.copyScore - a.copyScore).slice(0, 3);

    const summary = {
      totalPages: analyses.length,
      averageCopyScore: Math.round(avgScore * 10) / 10,
      scoreRange: {
        min: Math.min(...analyses.map((a) => a.copyScore)),
        max: Math.max(...analyses.map((a) => a.copyScore)),
      },
      lowestScoringPages: lowestScoring.map((a) => ({
        url: a.url,
        score: a.copyScore,
        topIssue: a.topIssues[0]?.title,
      })),
      highestScoringPages: highestScoring.map((a) => ({
        url: a.url,
        score: a.copyScore,
      })),
      commonIssues: this.findCommonIssues(analyses),
      headlines: analyses.map((a) => ({
        page: a.url,
        headline: a.headlineAnalysis.primary?.text,
        effectiveness: a.headlineAnalysis.overallEffectiveness,
      })),
      valuePropositions: analyses
        .filter((a) => a.valueProposition.detected)
        .map((a) => ({
          page: a.url,
          statement: a.valueProposition.statement,
          clarity: a.valueProposition.clarity,
          uniqueness: a.valueProposition.uniqueness,
        })),
      toneAnalysis: {
        primaryTones: [...new Set(analyses.map((a) => a.toneVoice.primaryTone))],
        formalityRange: {
          min: Math.min(...analyses.map((a) => a.toneVoice.formalityLevel)),
          max: Math.max(...analyses.map((a) => a.toneVoice.formalityLevel)),
          avg: Math.round(analyses.reduce((sum, a) => sum + a.toneVoice.formalityLevel, 0) / analyses.length * 10) / 10,
        },
      },
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Find common issues across pages.
   */
  private findCommonIssues(analyses: PageCopyAnalysisOutput[]): string[] {
    const issueCount: Record<string, number> = {};

    for (const analysis of analyses) {
      for (const issue of analysis.topIssues) {
        issueCount[issue.title] = (issueCount[issue.title] || 0) + 1;
      }
    }

    return Object.entries(issueCount)
      .filter(([, count]) => count >= 2)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([issue]) => issue);
  }

  /**
   * Create summary of site messaging synthesis.
   */
  private summarizeSiteMessaging(siteMessaging: SiteMessagingSynthesisOutput): string {
    const summary = {
      baseUrl: siteMessaging.baseUrl,
      messagingScore: siteMessaging.messagingScore,
      coreMessage: siteMessaging.coreMessage,
      storyArc: {
        hasNarrativeFlow: siteMessaging.storyArc.hasNarrativeFlow,
        coherenceScore: siteMessaging.storyArc.coherenceScore,
        weakStages: siteMessaging.storyArc.weakStages,
      },
      consistency: siteMessaging.consistency,
      contentCompleteness: siteMessaging.contentCompleteness,
      topGaps: siteMessaging.topGaps,
      sitemapRecommendations: siteMessaging.sitemapRecommendations,
      strategicRecommendations: siteMessaging.strategicRecommendations,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create summary of all recommendations.
   */
  private summarizeRecommendations(recommendations: PageCopyRecommendationsOutput[]): string {
    const totalHeadlineRewrites = recommendations.reduce((sum, r) => sum + r.headlineRewrites.length, 0);
    const totalCtaRewrites = recommendations.reduce((sum, r) => sum + r.ctaRewrites.length, 0);
    const totalAdditions = recommendations.reduce((sum, r) => sum + r.contentAdditions.length, 0);
    const totalRemovals = recommendations.reduce((sum, r) => sum + r.contentRemovals.length, 0);
    const totalStructural = recommendations.reduce((sum, r) => sum + r.structuralChanges.length, 0);

    const avgImprovement = recommendations.reduce(
      (sum, r) => sum + (r.projectedScore - r.currentScore),
      0
    ) / recommendations.length;

    const summary = {
      totalPages: recommendations.length,
      statistics: {
        totalHeadlineRewrites,
        totalCtaRewrites,
        totalContentAdditions: totalAdditions,
        totalContentRemovals: totalRemovals,
        totalStructuralChanges: totalStructural,
        averageScoreImprovement: Math.round(avgImprovement * 10) / 10,
      },
      byPage: recommendations.map((r) => ({
        url: r.url,
        currentScore: r.currentScore,
        projectedScore: r.projectedScore,
        improvement: r.projectedScore - r.currentScore,
        headlineRewrites: r.headlineRewrites.length,
        ctaRewrites: r.ctaRewrites.length,
        contentAdditions: r.contentAdditions.length,
        priorityTasks: r.prioritizedTasks.slice(0, 3),
        quickWins: r.quickWins,
      })),
      highImpactRewrites: this.extractHighImpactRewrites(recommendations),
      allQuickWins: recommendations.flatMap((r) =>
        r.quickWins.map((qw) => ({ page: r.url, quickWin: qw }))
      ),
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Extract high-impact rewrites across all pages.
   */
  private extractHighImpactRewrites(recommendations: PageCopyRecommendationsOutput[]): Array<{
    page: string;
    type: string;
    current: string;
    proposed: string;
  }> {
    const highImpact: Array<{
      page: string;
      type: string;
      current: string;
      proposed: string;
    }> = [];

    for (const rec of recommendations) {
      for (const headline of rec.headlineRewrites.filter((h) => h.impact === 'high')) {
        highImpact.push({
          page: rec.url,
          type: 'headline',
          current: headline.current,
          proposed: headline.proposed,
        });
      }
      for (const cta of rec.ctaRewrites.filter((c) => c.impact === 'high')) {
        highImpact.push({
          page: rec.url,
          type: 'cta',
          current: cta.current,
          proposed: cta.proposed,
        });
      }
    }

    return highImpact.slice(0, 10);
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: CopywritingProposalInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageAnalysesSummary = this.summarizePageAnalyses(input.pageCopyAnalyses);
    const siteMessagingSummary = this.summarizeSiteMessaging(input.siteMessaging);
    const recommendationsSummary = this.summarizeRecommendations(input.copyRecommendations);

    // Calculate overall metrics
    const currentAvgScore = input.pageCopyAnalyses.reduce((sum, a) => sum + a.copyScore, 0) / input.pageCopyAnalyses.length;
    const projectedAvgScore = input.copyRecommendations.reduce((sum, r) => sum + r.projectedScore, 0) / input.copyRecommendations.length;

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{baseUrl\}\}/g, input.siteMessaging.baseUrl)
      .replace(/\{\{pageCount\}\}/g, String(input.pageCopyAnalyses.length))
      .replace(/\{\{currentAvgScore\}\}/g, String(Math.round(currentAvgScore)))
      .replace(/\{\{projectedAvgScore\}\}/g, String(Math.round(projectedAvgScore)))
      .replace(/\{\{messagingScore\}\}/g, String(input.siteMessaging.messagingScore))
      .replace(/\{\{pageAnalysesSummary\}\}/g, pageAnalysesSummary)
      .replace(/\{\{siteMessagingSummary\}\}/g, siteMessagingSummary)
      .replace(/\{\{recommendationsSummary\}\}/g, recommendationsSummary)
      .replace(/\{\{targetAudience\}\}/g, input.targetAudience ?? 'general website visitors')
      .replace(/\{\{industry\}\}/g, input.industry ?? 'not specified')
      .replace(/\{\{businessType\}\}/g, input.businessType ?? 'not specified')
      .replace(/\{\{brandName\}\}/g, input.brandName ?? 'the brand')
      .replace(/\{\{proposalDepth\}\}/g, this.options.proposalDepth);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the CopywritingProposalOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: CopywritingProposalInput): CopywritingProposalOutput {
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
    const validated = CopywritingProposalOutputSchema.parse({
      ...parsed,
      // Ensure required fields are present
      timestamp: parsed.timestamp ?? new Date().toISOString(),
    });

    return validated;
  }

  /**
   * Run the copywriting proposal agent.
   */
  async run(input: CopywritingProposalInput): Promise<CopywritingProposalAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Generating copywriting proposal for ${input.siteMessaging.baseUrl}`);
      this.log('info', `  - Pages analyzed: ${input.pageCopyAnalyses.length}`);
      this.log('info', `  - Recommendations: ${input.copyRecommendations.length}`);

      // Validate we have all required inputs
      if (input.pageCopyAnalyses.length === 0) {
        return {
          success: false,
          error: 'No page copy analyses provided for proposal',
          durationMs: Date.now() - startTime,
        };
      }

      if (input.copyRecommendations.length === 0) {
        return {
          success: false,
          error: 'No copy recommendations provided for proposal',
          durationMs: Date.now() - startTime,
        };
      }

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Run Claude (no files needed - proposal is text-based)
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

        this.log('info', `Successfully generated copywriting proposal`);
        this.log('info', `  - Current overall score: ${output.currentState.overallMessagingScore}/100`);
        this.log('info', `  - Projected score: ${output.projectedState.overallMessagingScore}/100`);
        this.log('info', `  - Implementation phases: ${output.implementationPhases.length}`);
        this.log('info', `  - New pages proposed: ${output.newPagesProposed.length}`);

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
      const prefix = `[CopywritingProposalAgent]`;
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
    return `You are a Copywriting Proposal agent for DesignForge. Synthesize all copy analysis phases into a comprehensive copywriting proposal.

Site: {{baseUrl}}
Pages: {{pageCount}}
Current Avg Score: {{currentAvgScore}}/100
Target Audience: {{targetAudience}}
Industry: {{industry}}
Brand: {{brandName}}

Page Analyses Summary:
{{pageAnalysesSummary}}

Site Messaging Summary:
{{siteMessagingSummary}}

Recommendations Summary:
{{recommendationsSummary}}

Create a comprehensive copywriting proposal including:

1. **Executive Summary**: Key findings and recommended actions
2. **Current State**: Overall messaging score, page scores, top issues
3. **Projected State**: Scores after implementation, key improvements
4. **Messaging Framework**: Proposed tagline, value proposition, key benefits, brand voice guide
5. **Page Summaries**: Per-page change summaries with before/after scores
6. **New Pages**: Proposals for any new pages needed
7. **Implementation Phases**: Phased rollout plan with tasks, effort, impact
8. **Risk Factors**: Potential risks and mitigations
9. **Success Metrics**: How to measure improvement

Output a JSON object matching the CopywritingProposalOutput schema.`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new copywriting proposal agent instance.
 */
export function createCopywritingProposalAgent(
  options?: CopywritingProposalAgentOptions
): CopywritingProposalAgent {
  return new CopywritingProposalAgent(options);
}

/**
 * Run copywriting proposal generation.
 */
export async function runCopywritingProposal(
  input: CopywritingProposalInput,
  options?: CopywritingProposalAgentOptions
): Promise<CopywritingProposalAgentResult> {
  const agent = createCopywritingProposalAgent(options);
  return agent.run(input);
}

/**
 * Calculate total effort from implementation phases.
 */
export function calculateTotalEffort(output: CopywritingProposalOutput): {
  totalTasks: number;
  quickWinTasks: number;
  moderateTasks: number;
  significantTasks: number;
  estimatedDays: number;
} {
  let quickWinTasks = 0;
  let moderateTasks = 0;
  let significantTasks = 0;

  for (const phase of output.implementationPhases) {
    for (const task of phase.tasks) {
      switch (task.effort) {
        case 'quick-win':
          quickWinTasks++;
          break;
        case 'moderate':
          moderateTasks++;
          break;
        case 'significant':
          significantTasks++;
          break;
      }
    }
  }

  const totalTasks = quickWinTasks + moderateTasks + significantTasks;

  return {
    totalTasks,
    quickWinTasks,
    moderateTasks,
    significantTasks,
    estimatedDays: output.totalEffort.days,
  };
}

/**
 * Extract all quick wins from the proposal.
 */
export function extractAllQuickWins(output: CopywritingProposalOutput): Array<{
  page: string;
  task: string;
  impact: string;
}> {
  const quickWins: Array<{ page: string; task: string; impact: string }> = [];

  for (const phase of output.implementationPhases) {
    for (const task of phase.tasks.filter((t) => t.effort === 'quick-win')) {
      quickWins.push({
        page: task.page,
        task: task.task,
        impact: task.impact,
      });
    }
  }

  return quickWins;
}

/**
 * Get the first phase tasks for immediate implementation.
 */
export function getPhaseOneTasks(output: CopywritingProposalOutput): Array<{
  task: string;
  page: string;
  type: string;
  impact: string;
}> {
  const phaseOne = output.implementationPhases.find((p) => p.phase === 1);
  if (!phaseOne) return [];

  return phaseOne.tasks.map((t) => ({
    task: t.task,
    page: t.page,
    type: t.type,
    impact: t.impact,
  }));
}
