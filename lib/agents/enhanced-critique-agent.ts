/**
 * DesignForge Enhanced Critique Agent
 *
 * Phase 4 of the multi-phase review pipeline.
 * Performs comprehensive design review using detailed prompts covering
 * sections A through Q: from page summary to accessibility.
 *
 * @module designforge/lib/agents/enhanced-critique-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  EnhancedDesignCritiqueOutputSchema,
  type EnhancedDesignCritiqueOutput,
  type PageReviewOutput,
  type SiteContextOutput,
  type PageOptimizationOutput,
} from '../types/multi-phase-review';
import type { Breakpoint } from '../types/config';

// =============================================================================
// Types
// =============================================================================

/**
 * Knowledge Base context for brand guidelines and inspirations.
 */
export interface KnowledgeBaseContextInput {
  enabled: boolean;
  brand?: {
    name: string;
    colors: { name: string; hex: string; usage: string }[];
    typography: { role: string; fontFamily: string; weight: string; size: string }[];
    tone: string[];
    constraints: string[];
    preferences: string[];
    hasLogo: boolean;
    hasAssets: boolean;
  };
  inspirations: {
    name: string;
    sourceUrl?: string;
    notes: string;
    enabledAspects: {
      aspect: string;
      priority: 'high' | 'medium' | 'low';
      notes?: string;
    }[];
  }[];
}

/**
 * Input for the enhanced critique agent.
 */
export interface EnhancedCritiqueInput {
  /** Path to the screenshot file */
  screenshotPath: string;
  /** Page review from Phase 1 */
  pageReview: PageReviewOutput;
  /** Site context from Phase 2 */
  siteContext: SiteContextOutput;
  /** Page optimization from Phase 3 */
  pageOptimization: PageOptimizationOutput;
  /** Optional Knowledge Base context for brand guidelines and inspirations */
  knowledgeBaseContext?: KnowledgeBaseContextInput;
}

/**
 * Options for enhanced critique agent execution.
 */
export interface EnhancedCritiqueAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for critique in milliseconds (default: 180000 = 3 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Critique depth: quick (faster, less detailed), standard, comprehensive (slower, more detailed) */
  critiqueDepth?: 'quick' | 'standard' | 'comprehensive';
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of enhanced critique agent execution.
 */
export interface EnhancedCritiqueAgentResult {
  /** Whether the critique was successful */
  success: boolean;
  /** The critique output (if successful) */
  output?: EnhancedDesignCritiqueOutput;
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

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes base (comprehensive analysis)
const DEFAULT_MAX_RETRIES = 2;

// Timeout adjustments based on critique depth
const DEPTH_TIMEOUT_MULTIPLIERS = {
  quick: 0.6,
  standard: 1.0,
  comprehensive: 1.5,
};

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'enhanced-critique.md');

// =============================================================================
// Enhanced Critique Agent Class
// =============================================================================

/**
 * Agent for performing comprehensive design critique with sections A-Q.
 */
export class EnhancedCritiqueAgent {
  private options: Required<EnhancedCritiqueAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: EnhancedCritiqueAgentOptions = {}) {
    const depth = options.critiqueDepth ?? 'standard';
    const baseTimeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const adjustedTimeout = Math.round(baseTimeout * DEPTH_TIMEOUT_MULTIPLIERS[depth]);

    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: adjustedTimeout,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      critiqueDepth: depth,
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
        imageCount: pageReview.content.images.length,
        linkCount: pageReview.content.links.length,
        formCount: pageReview.content.forms.length,
      },
      ui: {
        layoutType: pageReview.ui.layoutType,
        colorUsage: pageReview.ui.colorUsage,
        typography: pageReview.ui.typography,
      },
      quality: pageReview.quality,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create a condensed summary of the site context.
   */
  private summarizeSiteContext(siteContext: SiteContextOutput): string {
    const summary = {
      pagesAnalyzed: siteContext.pagesAnalyzed,
      brandConsistency: siteContext.brandConsistency,
      crossPageIssuesCount: siteContext.crossPageIssues.length,
      crossPageIssues: siteContext.crossPageIssues.slice(0, 5), // Top 5 issues
      overallAssessment: siteContext.overallAssessment,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create a condensed summary of the page optimization.
   */
  private summarizeOptimization(optimization: PageOptimizationOutput): string {
    const summary = {
      purpose: optimization.purpose,
      targetAudience: optimization.targetAudience,
      conversionGoals: optimization.conversionGoals,
      strengthsCount: optimization.strengths.length,
      weaknessesCount: optimization.weaknesses.length,
      opportunitiesCount: optimization.optimizationOpportunities.length,
      priorityScore: optimization.priorityScore,
      quickWins: optimization.quickWins,
    };

    return JSON.stringify(summary, null, 2);
  }

  /**
   * Create a condensed summary of the Knowledge Base context.
   */
  private summarizeKnowledgeBase(kb: KnowledgeBaseContextInput | undefined): string {
    if (!kb || !kb.enabled) {
      return 'No knowledge base context provided.';
    }

    const sections: string[] = [];

    // Brand section
    if (kb.brand) {
      sections.push(`## Brand Guidelines: ${kb.brand.name}`);

      if (kb.brand.colors.length > 0) {
        sections.push('\n### Brand Colors (MUST use these):');
        for (const color of kb.brand.colors) {
          sections.push(`- **${color.name}**: ${color.hex} - ${color.usage}`);
        }
      }

      if (kb.brand.typography.length > 0) {
        sections.push('\n### Typography Scale:');
        for (const type of kb.brand.typography) {
          sections.push(`- **${type.role}**: ${type.fontFamily}, ${type.weight}, ${type.size}`);
        }
      }

      if (kb.brand.tone.length > 0) {
        sections.push(`\n### Brand Tone: ${kb.brand.tone.join(', ')}`);
      }

      if (kb.brand.constraints.length > 0) {
        sections.push('\n### HARD CONSTRAINTS (must follow):');
        for (const constraint of kb.brand.constraints) {
          sections.push(`- ${constraint}`);
        }
      }

      if (kb.brand.preferences.length > 0) {
        sections.push('\n### Preferences (soft guidelines):');
        for (const pref of kb.brand.preferences) {
          sections.push(`- ${pref}`);
        }
      }
    }

    // Inspiration section
    if (kb.inspirations.length > 0) {
      sections.push('\n## Design Inspirations');
      sections.push('(Selectively borrow these aspects - they do NOT override brand constraints)');

      for (const insp of kb.inspirations) {
        sections.push(`\n### ${insp.name}${insp.sourceUrl ? ` (${insp.sourceUrl})` : ''}`);
        if (insp.notes) {
          sections.push(`Notes: ${insp.notes}`);
        }
        sections.push('Borrowable aspects:');
        for (const aspect of insp.enabledAspects) {
          const priorityLabel = aspect.priority === 'high' ? '[HIGH]' : aspect.priority === 'medium' ? '[MED]' : '[LOW]';
          sections.push(`- ${priorityLabel} ${aspect.aspect}${aspect.notes ? `: ${aspect.notes}` : ''}`);
        }
      }
    }

    return sections.length > 0 ? sections.join('\n') : 'No knowledge base content.';
  }

  /**
   * Add depth-specific instructions to the prompt.
   */
  private addDepthInstructions(prompt: string): string {
    const depthInstructions = {
      quick: `

### Critique Depth: QUICK
Focus on the most critical sections only:
- Section A (Page Summary)
- Section B (Visual Hierarchy)
- Section F (Navigation + CTA)
- Section P (Responsive)
- Section Q (Accessibility)

For other sections, provide brief assessments. Prioritize speed over exhaustive detail.`,
      standard: `

### Critique Depth: STANDARD
Cover all sections with balanced detail. Provide 2-3 suggestions per section where applicable.`,
      comprehensive: `

### Critique Depth: COMPREHENSIVE
Provide exhaustive analysis for all sections. Include:
- Detailed assessments with multiple examples
- 3-5 suggestions per section
- Cross-references to site context
- Specific measurements and values where observable
- Implementation guidance for each recommendation`,
    };

    return prompt + depthInstructions[this.options.critiqueDepth];
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: EnhancedCritiqueInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const pageReviewSummary = this.summarizePageReview(input.pageReview);
    const siteContextSummary = this.summarizeSiteContext(input.siteContext);
    const optimizationSummary = this.summarizeOptimization(input.pageOptimization);
    const knowledgeBaseSummary = this.summarizeKnowledgeBase(input.knowledgeBaseContext);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{url\}\}/g, input.pageReview.url)
      .replace(/\{\{breakpoint\}\}/g, input.pageReview.breakpoint)
      .replace(/\{\{pageId\}\}/g, input.pageReview.pageId)
      .replace(/\{\{screenshotPath\}\}/g, input.screenshotPath)
      .replace(/\{\{pageReviewSummary\}\}/g, pageReviewSummary)
      .replace(/\{\{siteContextSummary\}\}/g, siteContextSummary)
      .replace(/\{\{optimizationSummary\}\}/g, optimizationSummary)
      .replace(/\{\{knowledgeBaseContext\}\}/g, knowledgeBaseSummary);

    // Add depth-specific instructions
    prompt = this.addDepthInstructions(prompt);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the EnhancedDesignCritiqueOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: EnhancedCritiqueInput): EnhancedDesignCritiqueOutput {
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
    const validated = EnhancedDesignCritiqueOutputSchema.parse({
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
   * Run the enhanced critique agent on a single input.
   */
  async run(input: EnhancedCritiqueInput): Promise<EnhancedCritiqueAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Enhanced critique: ${input.pageReview.url} at ${input.pageReview.breakpoint} (${this.options.critiqueDepth})`);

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

        this.log('info', `Successfully completed enhanced critique: ${input.pageReview.url}`);
        this.log('info', `  - Overall Score: ${output.overallScore}`);
        this.log('info', `  - Top Priorities: ${output.topPriorities.length}`);
        this.log('info', `  - Quick Wins: ${output.quickWins.length}`);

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
   * Run the enhanced critique agent on multiple pages in parallel.
   */
  async runBatch(
    inputs: EnhancedCritiqueInput[],
    options: { concurrency?: number } = {}
  ): Promise<EnhancedCritiqueAgentResult[]> {
    const concurrency = options.concurrency ?? 2; // Lower concurrency due to complexity
    const results: EnhancedCritiqueAgentResult[] = [];
    const queue = [...inputs];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, concurrency);
      const batchPromises = batch.map((input) => this.run(input));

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
      const prefix = `[EnhancedCritiqueAgent]`;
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
    return `You are an Enhanced Design Critique agent for DesignForge. Perform comprehensive design review.

URL: {{url}}
Breakpoint: {{breakpoint}}
Page ID: {{pageId}}
Screenshot: {{screenshotPath}}

Page Review: {{pageReviewSummary}}
Site Context: {{siteContextSummary}}
Optimization: {{optimizationSummary}}

Analyze the screenshot and provide critique covering all sections A-Q:

A. Page Summary: Purpose clarity, primary action, target audience
B. Visual Hierarchy: Eye-flow, anchor points, cognitive load
C. Card Density: Card count, density verdict
D. Whitespace: Spacing system, breathing room
E. Typography: Font hierarchy, readability
F. Navigation: CTA hierarchy, findability
G. Credibility: Trust signals, proof placement
H. Images: Quality, relevance, accessibility
I. Charts (if any): Type, labels, accessibility
J. Tables (if any): Columns, responsiveness, accessibility
K-O. Dashboard (if any): KPIs, filters, actions
P. Responsive: Breakpoint fit, touch targets
Q. Accessibility: Contrast, focus, screen reader

Output JSON with:
- sections: A_pageSummary through Q_accessibility
- overallScore: 0-100
- topPriorities: ranked list
- quickWins: array of strings`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new enhanced critique agent instance.
 */
export function createEnhancedCritiqueAgent(
  options?: EnhancedCritiqueAgentOptions
): EnhancedCritiqueAgent {
  return new EnhancedCritiqueAgent(options);
}

/**
 * Run enhanced critique on a single page.
 */
export async function runEnhancedCritique(
  input: EnhancedCritiqueInput,
  options?: EnhancedCritiqueAgentOptions
): Promise<EnhancedCritiqueAgentResult> {
  const agent = createEnhancedCritiqueAgent(options);
  return agent.run(input);
}

/**
 * Run enhanced critique on multiple pages.
 */
export async function runEnhancedCritiques(
  inputs: EnhancedCritiqueInput[],
  options?: EnhancedCritiqueAgentOptions & { concurrency?: number }
): Promise<EnhancedCritiqueAgentResult[]> {
  const agent = createEnhancedCritiqueAgent(options);
  return agent.runBatch(inputs, { concurrency: options?.concurrency });
}

/**
 * Prepare enhanced critique inputs from prior phase outputs.
 */
export function prepareEnhancedCritiqueInputs(
  pageReviews: PageReviewOutput[],
  siteContext: SiteContextOutput,
  pageOptimizations: PageOptimizationOutput[]
): EnhancedCritiqueInput[] {
  const optimizationMap = new Map<string, PageOptimizationOutput>();
  for (const opt of pageOptimizations) {
    optimizationMap.set(opt.pageId, opt);
  }

  return pageReviews.map((review) => {
    const optimization = optimizationMap.get(review.pageId);
    if (!optimization) {
      throw new Error(`No optimization found for page: ${review.pageId}`);
    }

    return {
      screenshotPath: review.screenshotPath,
      pageReview: review,
      siteContext,
      pageOptimization: optimization,
    };
  });
}

/**
 * Get aggregate scores from multiple critique results.
 */
export function getAggregateScores(
  results: EnhancedCritiqueAgentResult[]
): { average: number; min: number; max: number; count: number } {
  const scores = results
    .filter((r) => r.success && r.output)
    .map((r) => r.output!.overallScore);

  if (scores.length === 0) {
    return { average: 0, min: 0, max: 0, count: 0 };
  }

  return {
    average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
    min: Math.min(...scores),
    max: Math.max(...scores),
    count: scores.length,
  };
}

/**
 * Get all top priorities across multiple critique results.
 */
export function getAllTopPriorities(
  results: EnhancedCritiqueAgentResult[]
): Array<{
  pageId: string;
  url: string;
  priority: EnhancedDesignCritiqueOutput['topPriorities'][0];
}> {
  const priorities: Array<{
    pageId: string;
    url: string;
    priority: EnhancedDesignCritiqueOutput['topPriorities'][0];
  }> = [];

  for (const result of results) {
    if (result.success && result.output) {
      for (const priority of result.output.topPriorities) {
        priorities.push({
          pageId: result.output.pageId,
          url: result.output.url,
          priority,
        });
      }
    }
  }

  // Sort by rank (lower is higher priority)
  return priorities.sort((a, b) => a.priority.rank - b.priority.rank);
}
