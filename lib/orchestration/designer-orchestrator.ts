/**
 * DesignForge Designer Orchestrator
 *
 * Phase 7 of the 9-phase workflow architecture.
 * Manages the iterative design loop with learning from user feedback.
 *
 * The Designer phase has 4 sub-phases:
 * - 7.1 Sitemap Design - Overall site structure and navigation
 * - 7.2 Global Design - Site-wide design system and components
 * - 7.3 Page Design - Per-page detailed design specifications
 * - 7.4 Review - Cross-page consistency and final review
 *
 * Each sub-phase is iterative with learning from past iterations.
 *
 * @module designforge/lib/orchestration/designer-orchestrator
 */

import { EventEmitter } from 'events';
import type { SitemapPage, Sitemap } from '../types/site-plan';
import type { PageDesignSpec } from '../types/page-designer';
import {
  PageDesignAgent,
  type PageDesignInput,
  type PageDesignAgentOptions,
  type PageDesignAgentResult,
  type RegenerationInput,
} from '../agents/page-design-agent';
import type {
  DesignerIteration,
  DesignerLearningContext,
  WorkflowState,
} from '../types/orchestration';
import type {
  DesignerSettings,
  WorkflowSettings,
} from '../server/types';

// =============================================================================
// Types
// =============================================================================

/**
 * Designer sub-phase identifiers.
 */
export type DesignerSubPhase = 'sitemap' | 'global' | 'page' | 'review';

/**
 * Status of a designer iteration.
 */
export type IterationStatus =
  | 'pending'
  | 'generating'
  | 'reviewing'
  | 'approved'
  | 'needs-revision'
  | 'failed';

/**
 * User feedback for a design iteration.
 */
export interface DesignFeedback {
  /** Whether the design is approved */
  approved: boolean;
  /** What the user liked (for learning) */
  positives: string[];
  /** What the user didn't like (for learning) */
  negatives: string[];
  /** Specific changes requested */
  requestedChanges: string[];
  /** Free-form feedback text */
  feedbackText?: string;
  /** Elements to preserve in next iteration */
  preserveElements?: string[];
  /** Timestamp */
  timestamp: string;
}

/**
 * Input for the designer orchestrator.
 */
export interface DesignerOrchestratorInput {
  /** Run ID */
  runId: string;
  /** Sitemap to design */
  sitemap: Sitemap;
  /** Previous phase outputs for context */
  phaseOutputs?: {
    analysisResults?: unknown[];
    recommendations?: unknown[];
    inspirations?: unknown[];
    competitors?: unknown[];
  };
  /** Brand guidelines */
  brandGuidelines?: {
    colorPalette?: string[];
    fonts?: string[];
    logoUrl?: string;
    styleGuideUrl?: string;
  };
  /** Target audience */
  targetAudience?: string;
  /** Industry */
  industry?: string;
  /** Design style preference */
  designStyle?: 'modern' | 'classic' | 'minimal' | 'bold' | 'playful' | 'corporate';
  /** Screenshot paths by page path */
  screenshotsByPage?: Record<string, {
    desktop?: string;
    tablet?: string;
    mobile?: string;
  }>;
}

/**
 * Options for the designer orchestrator.
 */
export interface DesignerOrchestratorOptions {
  /** Designer settings from workflow config */
  settings?: DesignerSettings;
  /** Page design agent options */
  agentOptions?: PageDesignAgentOptions;
  /** Initial learning context (for resuming) */
  initialLearningContext?: DesignerLearningContext;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Output directory */
  outputDir?: string;
}

/**
 * Result of a single iteration.
 */
export interface IterationResult {
  /** Sub-phase this iteration is for */
  subPhase: DesignerSubPhase;
  /** Iteration number */
  iterationNumber: number;
  /** Page ID (for page-level iterations) */
  pageId?: string;
  /** Whether generation succeeded */
  success: boolean;
  /** Generated output (if successful) */
  output?: PageDesignSpec | Sitemap;
  /** Error message (if failed) */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Whether feedback is needed */
  awaitingFeedback: boolean;
}

/**
 * Complete result of the designer orchestrator.
 */
export interface DesignerOrchestratorResult {
  /** Whether the entire design process succeeded */
  success: boolean;
  /** Final sitemap design */
  sitemapDesign?: Sitemap;
  /** Global design system */
  globalDesign?: PageDesignSpec;
  /** Per-page designs */
  pageDesigns: Map<string, PageDesignSpec>;
  /** Final review result */
  reviewResult?: {
    passed: boolean;
    issues: string[];
    suggestions: string[];
  };
  /** Total iterations performed */
  totalIterations: number;
  /** Learning context accumulated */
  learningContext: DesignerLearningContext;
  /** Total duration in milliseconds */
  totalDurationMs: number;
  /** Error message (if failed) */
  error?: string;
}

/**
 * Events emitted by the designer orchestrator.
 */
export interface DesignerOrchestratorEvents {
  'iteration:start': (data: {
    subPhase: DesignerSubPhase;
    iterationNumber: number;
    pageId?: string;
  }) => void;
  'iteration:complete': (data: IterationResult) => void;
  'iteration:awaiting-feedback': (data: {
    subPhase: DesignerSubPhase;
    iterationNumber: number;
    pageId?: string;
    output: PageDesignSpec | Sitemap;
  }) => void;
  'feedback:received': (data: {
    subPhase: DesignerSubPhase;
    iterationNumber: number;
    pageId?: string;
    feedback: DesignFeedback;
  }) => void;
  'learning:updated': (data: {
    learnings: DesignerLearningContext;
  }) => void;
  'subphase:start': (data: { subPhase: DesignerSubPhase }) => void;
  'subphase:complete': (data: {
    subPhase: DesignerSubPhase;
    iterationCount: number;
    success: boolean;
  }) => void;
  'complete': (data: DesignerOrchestratorResult) => void;
  'error': (data: { error: string; subPhase?: DesignerSubPhase }) => void;
}

// =============================================================================
// Designer Orchestrator Class
// =============================================================================

/**
 * Orchestrates the iterative design process with learning.
 */
export class DesignerOrchestrator extends EventEmitter {
  private options: Required<DesignerOrchestratorOptions>;
  private agent: PageDesignAgent;
  private learningContext: DesignerLearningContext;
  private currentSubPhase: DesignerSubPhase = 'sitemap';
  private currentIteration: number = 0;
  private pageDesigns: Map<string, PageDesignSpec> = new Map();
  private sitemapDesign?: Sitemap;
  private globalDesign?: PageDesignSpec;
  private pendingFeedback?: {
    subPhase: DesignerSubPhase;
    iterationNumber: number;
    pageId?: string;
    output: PageDesignSpec | Sitemap;
    resolve: (feedback: DesignFeedback) => void;
  };

  constructor(options: DesignerOrchestratorOptions = {}) {
    super();

    const defaultSettings: DesignerSettings = {
      maxIterationsPerSubPhase: 5,
      maxTotalIterations: 20,
      showIntermediateResults: true,
      learningRetentionCount: 10,
    };

    this.options = {
      settings: options.settings ?? defaultSettings,
      agentOptions: options.agentOptions ?? {},
      initialLearningContext: options.initialLearningContext ?? this.createInitialLearningContext(),
      verbose: options.verbose ?? false,
      outputDir: options.outputDir ?? '',
    };

    this.agent = new PageDesignAgent(this.options.agentOptions);
    this.learningContext = this.options.initialLearningContext;
  }

  /**
   * Create initial learning context.
   */
  private createInitialLearningContext(): DesignerLearningContext {
    return {
      iterations: [],
      preferences: {
        styles: [],
        layouts: [],
        colors: [],
        typography: [],
        avoid: [],
        tone: [],
      },
      totalIterations: 0,
      maxIterations: this.options?.settings?.maxTotalIterations ?? 20,
    };
  }

  /**
   * Log a message.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      console.log(`[DesignerOrchestrator] [${level.toUpperCase()}] ${message}`);
    }
  }

  /**
   * Build learning context into a prompt supplement.
   */
  private buildLearningPrompt(): string {
    const { preferences, iterations } = this.learningContext;

    if (iterations.length === 0) {
      return '';
    }

    const sections: string[] = ['# Learning from Previous Iterations\n'];

    // Recent iteration history
    const recentIterations = iterations.slice(-this.options.settings.learningRetentionCount);
    if (recentIterations.length > 0) {
      sections.push('## Recent Feedback History\n');
      for (const iter of recentIterations) {
        if (iter.learnings) {
          sections.push(`### Iteration ${iter.iterationNumber} (${iter.subPhase})`);
          if (iter.learnings.positives.length > 0) {
            sections.push(`Liked: ${iter.learnings.positives.join(', ')}`);
          }
          if (iter.learnings.negatives.length > 0) {
            sections.push(`Disliked: ${iter.learnings.negatives.join(', ')}`);
          }
        }
      }
    }

    // Accumulated preferences
    if (preferences.styles.length > 0) {
      sections.push(`\n## Preferred Styles: ${preferences.styles.join(', ')}`);
    }
    if (preferences.layouts.length > 0) {
      sections.push(`## Preferred Layouts: ${preferences.layouts.join(', ')}`);
    }
    if (preferences.colors.length > 0) {
      sections.push(`## Preferred Colors: ${preferences.colors.join(', ')}`);
    }
    if (preferences.typography.length > 0) {
      sections.push(`## Preferred Typography: ${preferences.typography.join(', ')}`);
    }
    if (preferences.tone.length > 0) {
      sections.push(`## Preferred Tone: ${preferences.tone.join(', ')}`);
    }
    if (preferences.avoid.length > 0) {
      sections.push(`\n## AVOID: ${preferences.avoid.join(', ')}`);
    }

    return sections.join('\n');
  }

  /**
   * Update learning context from feedback.
   */
  private updateLearningContext(
    subPhase: DesignerSubPhase,
    iterationNumber: number,
    pageId: string | undefined,
    feedback: DesignFeedback
  ): void {
    const { preferences } = this.learningContext;

    // Add iteration to history
    const iteration: DesignerIteration = {
      iterationNumber,
      subPhase,
      pageId,
      status: feedback.approved ? 'approved' : 'needs-revision',
      approvedAspects: feedback.positives,
      revisionNeeded: feedback.negatives,
      requestedChanges: feedback.requestedChanges,
      userFeedback: feedback.feedbackText,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      learnings: {
        positives: feedback.positives,
        negatives: feedback.negatives,
        preferences: {},
      },
    };

    this.learningContext.iterations.push(iteration);
    this.learningContext.totalIterations++;
    this.learningContext.lastUpdated = new Date().toISOString();

    // Analyze feedback and update preferences
    for (const positive of feedback.positives) {
      const lowerPositive = positive.toLowerCase();

      // Categorize positives into preference types
      if (lowerPositive.includes('layout') || lowerPositive.includes('grid') || lowerPositive.includes('spacing')) {
        if (!preferences.layouts.includes(positive)) {
          preferences.layouts.push(positive);
        }
      } else if (lowerPositive.includes('color') || lowerPositive.includes('palette')) {
        if (!preferences.colors.includes(positive)) {
          preferences.colors.push(positive);
        }
      } else if (lowerPositive.includes('font') || lowerPositive.includes('type') || lowerPositive.includes('heading')) {
        if (!preferences.typography.includes(positive)) {
          preferences.typography.push(positive);
        }
      } else if (lowerPositive.includes('style') || lowerPositive.includes('design') || lowerPositive.includes('look')) {
        if (!preferences.styles.includes(positive)) {
          preferences.styles.push(positive);
        }
      } else if (lowerPositive.includes('tone') || lowerPositive.includes('mood') || lowerPositive.includes('feel')) {
        if (!preferences.tone.includes(positive)) {
          preferences.tone.push(positive);
        }
      }
    }

    // Add negatives to avoid list
    for (const negative of feedback.negatives) {
      if (!preferences.avoid.includes(negative)) {
        preferences.avoid.push(negative);
      }
    }

    // Emit learning updated event
    this.emit('learning:updated', {
      learnings: this.learningContext,
    });

    this.log('info', `Learning updated: ${feedback.positives.length} positives, ${feedback.negatives.length} negatives`);
  }

  /**
   * Run a single design iteration.
   */
  private async runIteration(
    input: DesignerOrchestratorInput,
    subPhase: DesignerSubPhase,
    iterationNumber: number,
    pageId?: string,
    previousOutput?: PageDesignSpec | Sitemap
  ): Promise<IterationResult> {
    const startTime = Date.now();

    this.emit('iteration:start', {
      subPhase,
      iterationNumber,
      pageId,
    });

    this.log('info', `Starting ${subPhase} iteration ${iterationNumber}${pageId ? ` for page ${pageId}` : ''}`);

    try {
      let output: PageDesignSpec | Sitemap | undefined;
      let agentResult: PageDesignAgentResult;

      // Build learning prompt supplement
      const learningPrompt = this.buildLearningPrompt();

      if (subPhase === 'sitemap') {
        // Sitemap design - use a special prompt
        // For now, return the input sitemap as base (would need a SitemapDesignAgent)
        output = input.sitemap;
        return {
          subPhase,
          iterationNumber,
          success: true,
          output,
          durationMs: Date.now() - startTime,
          awaitingFeedback: true,
        };
      } else if (subPhase === 'global') {
        // Global design - design the root/home page as the global template
        const homePage = input.sitemap.pages.find(p => p.path === '/' || p.path === '/home');
        if (!homePage) {
          return {
            subPhase,
            iterationNumber,
            success: false,
            error: 'No home page found in sitemap',
            durationMs: Date.now() - startTime,
            awaitingFeedback: false,
          };
        }

        const designInput: PageDesignInput = {
          sitemapPage: homePage,
          runId: input.runId,
          screenshotPaths: input.screenshotsByPage?.[homePage.path],
          brandGuidelines: input.brandGuidelines,
          targetAudience: input.targetAudience,
          industry: input.industry,
          designStyle: input.designStyle,
        };

        if (previousOutput && iterationNumber > 1) {
          // Regenerate based on previous iteration
          const regenInput: RegenerationInput = {
            existingDesign: previousOutput as PageDesignSpec,
            scope: 'full',
            instructions: `Apply learning from feedback: ${learningPrompt}`,
            feedbackToAddress: this.learningContext.iterations
              .slice(-1)[0]?.requestedChanges || [],
          };
          agentResult = await this.agent.regenerate(regenInput);
        } else {
          agentResult = await this.agent.run(designInput);
        }

        output = agentResult.output;
      } else if (subPhase === 'page') {
        // Per-page design
        const targetPage = input.sitemap.pages.find(p => p.path === pageId);
        if (!targetPage) {
          return {
            subPhase,
            iterationNumber,
            pageId,
            success: false,
            error: `Page ${pageId} not found in sitemap`,
            durationMs: Date.now() - startTime,
            awaitingFeedback: false,
          };
        }

        const designInput: PageDesignInput = {
          sitemapPage: targetPage,
          runId: input.runId,
          screenshotPaths: input.screenshotsByPage?.[targetPage.path],
          brandGuidelines: input.brandGuidelines,
          targetAudience: input.targetAudience,
          industry: input.industry,
          designStyle: input.designStyle,
        };

        const existingDesign = this.pageDesigns.get(pageId!);
        if (existingDesign && iterationNumber > 1) {
          // Regenerate based on previous iteration
          const regenInput: RegenerationInput = {
            existingDesign,
            scope: 'full',
            instructions: `Apply learning from feedback: ${learningPrompt}`,
            feedbackToAddress: this.learningContext.iterations
              .filter(i => i.pageId === pageId)
              .slice(-1)[0]?.requestedChanges || [],
          };
          agentResult = await this.agent.regenerate(regenInput);
        } else {
          agentResult = await this.agent.run(designInput);
        }

        output = agentResult.output;
      } else {
        // Review phase - cross-page consistency check
        // For now, just return a summary
        return {
          subPhase,
          iterationNumber,
          success: true,
          output: undefined,
          durationMs: Date.now() - startTime,
          awaitingFeedback: true,
        };
      }

      const result: IterationResult = {
        subPhase,
        iterationNumber,
        pageId,
        success: output !== undefined,
        output,
        durationMs: Date.now() - startTime,
        awaitingFeedback: output !== undefined,
      };

      this.emit('iteration:complete', result);

      if (result.awaitingFeedback && output) {
        this.emit('iteration:awaiting-feedback', {
          subPhase,
          iterationNumber,
          pageId,
          output,
        });
      }

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.log('error', `Iteration failed: ${errorMessage}`);

      return {
        subPhase,
        iterationNumber,
        pageId,
        success: false,
        error: errorMessage,
        durationMs: Date.now() - startTime,
        awaitingFeedback: false,
      };
    }
  }

  /**
   * Wait for user feedback on a design.
   * This returns a promise that resolves when feedback is provided.
   */
  async waitForFeedback(
    subPhase: DesignerSubPhase,
    iterationNumber: number,
    output: PageDesignSpec | Sitemap,
    pageId?: string
  ): Promise<DesignFeedback> {
    return new Promise((resolve) => {
      this.pendingFeedback = {
        subPhase,
        iterationNumber,
        pageId,
        output,
        resolve,
      };
    });
  }

  /**
   * Provide feedback for the current pending design.
   * Call this from the UI when the user submits feedback.
   */
  provideFeedback(feedback: DesignFeedback): void {
    if (!this.pendingFeedback) {
      this.log('warn', 'No pending feedback request');
      return;
    }

    const { subPhase, iterationNumber, pageId, resolve } = this.pendingFeedback;

    this.emit('feedback:received', {
      subPhase,
      iterationNumber,
      pageId,
      feedback,
    });

    // Update learning context
    this.updateLearningContext(subPhase, iterationNumber, pageId, feedback);

    // Resolve the promise
    resolve(feedback);
    this.pendingFeedback = undefined;
  }

  /**
   * Auto-approve the current design (for non-interactive mode).
   */
  autoApprove(): void {
    this.provideFeedback({
      approved: true,
      positives: [],
      negatives: [],
      requestedChanges: [],
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Run a complete sub-phase with iterations.
   */
  private async runSubPhase(
    input: DesignerOrchestratorInput,
    subPhase: DesignerSubPhase,
    pageIds?: string[]
  ): Promise<{ success: boolean; iterationCount: number }> {
    this.emit('subphase:start', { subPhase });
    this.log('info', `Starting sub-phase: ${subPhase}`);

    const maxIterations = this.options.settings.maxIterationsPerSubPhase;
    let iterationCount = 0;

    // For page sub-phase, iterate over each page
    const targets = subPhase === 'page' && pageIds
      ? pageIds
      : [undefined]; // Single target for other phases

    for (const pageId of targets) {
      let currentIteration = 1;
      let previousOutput: PageDesignSpec | Sitemap | undefined;
      let approved = false;

      while (currentIteration <= maxIterations && !approved) {
        // Check total iteration limit
        if (this.learningContext.totalIterations >= this.options.settings.maxTotalIterations) {
          this.log('warn', `Maximum total iterations (${this.options.settings.maxTotalIterations}) reached`);
          break;
        }

        // Run iteration
        const result = await this.runIteration(
          input,
          subPhase,
          currentIteration,
          pageId,
          previousOutput
        );

        iterationCount++;

        if (!result.success) {
          this.log('error', `Iteration failed: ${result.error}`);
          // Continue to next iteration/page after failure
          currentIteration++;
          continue;
        }

        // Store output
        if (result.output) {
          if (subPhase === 'sitemap') {
            this.sitemapDesign = result.output as Sitemap;
          } else if (subPhase === 'global') {
            this.globalDesign = result.output as PageDesignSpec;
          } else if (subPhase === 'page' && pageId) {
            this.pageDesigns.set(pageId, result.output as PageDesignSpec);
          }
          previousOutput = result.output;
        }

        // Wait for feedback if needed
        if (result.awaitingFeedback && result.output) {
          const feedback = await this.waitForFeedback(
            subPhase,
            currentIteration,
            result.output,
            pageId
          );

          approved = feedback.approved;

          if (!approved) {
            this.log('info', `Feedback received, needs revision. Requested changes: ${feedback.requestedChanges.join(', ')}`);
          }
        } else {
          // If no feedback needed, auto-approve
          approved = true;
        }

        currentIteration++;
      }
    }

    const success = iterationCount > 0;
    this.emit('subphase:complete', { subPhase, iterationCount, success });
    this.log('info', `Sub-phase ${subPhase} complete. Iterations: ${iterationCount}`);

    return { success, iterationCount };
  }

  /**
   * Run the complete designer orchestration.
   */
  async run(input: DesignerOrchestratorInput): Promise<DesignerOrchestratorResult> {
    const startTime = Date.now();
    let totalIterations = 0;

    this.log('info', `Starting designer orchestration for run: ${input.runId}`);

    try {
      // Phase 7.1: Sitemap Design
      const sitemapResult = await this.runSubPhase(input, 'sitemap');
      totalIterations += sitemapResult.iterationCount;

      // Phase 7.2: Global Design
      const globalResult = await this.runSubPhase(input, 'global');
      totalIterations += globalResult.iterationCount;

      // Phase 7.3: Per-Page Design
      const pageIds = input.sitemap.pages
        .filter(p => p.path !== '/' && p.path !== '/home')
        .map(p => p.path);

      if (pageIds.length > 0) {
        const pageResult = await this.runSubPhase(input, 'page', pageIds);
        totalIterations += pageResult.iterationCount;
      }

      // Phase 7.4: Review
      const reviewResult = await this.runSubPhase(input, 'review');
      totalIterations += reviewResult.iterationCount;

      const result: DesignerOrchestratorResult = {
        success: true,
        sitemapDesign: this.sitemapDesign,
        globalDesign: this.globalDesign,
        pageDesigns: this.pageDesigns,
        reviewResult: {
          passed: true,
          issues: [],
          suggestions: [],
        },
        totalIterations,
        learningContext: this.learningContext,
        totalDurationMs: Date.now() - startTime,
      };

      this.emit('complete', result);
      this.log('info', `Designer orchestration complete. Total iterations: ${totalIterations}`);

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.emit('error', { error: errorMessage });

      return {
        success: false,
        pageDesigns: this.pageDesigns,
        totalIterations,
        learningContext: this.learningContext,
        totalDurationMs: Date.now() - startTime,
        error: errorMessage,
      };
    }
  }

  /**
   * Get the current learning context.
   */
  getLearningContext(): DesignerLearningContext {
    return this.learningContext;
  }

  /**
   * Get all page designs.
   */
  getPageDesigns(): Map<string, PageDesignSpec> {
    return this.pageDesigns;
  }

  /**
   * Check if there is pending feedback.
   */
  hasPendingFeedback(): boolean {
    return this.pendingFeedback !== undefined;
  }

  /**
   * Get the pending feedback request details.
   */
  getPendingFeedbackDetails(): {
    subPhase: DesignerSubPhase;
    iterationNumber: number;
    pageId?: string;
    output: PageDesignSpec | Sitemap;
  } | undefined {
    if (!this.pendingFeedback) return undefined;
    const { resolve, ...details } = this.pendingFeedback;
    return details;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new designer orchestrator.
 */
export function createDesignerOrchestrator(
  options?: DesignerOrchestratorOptions
): DesignerOrchestrator {
  return new DesignerOrchestrator(options);
}

/**
 * Run the complete designer process.
 */
export async function runDesignerProcess(
  input: DesignerOrchestratorInput,
  options?: DesignerOrchestratorOptions
): Promise<DesignerOrchestratorResult> {
  const orchestrator = createDesignerOrchestrator(options);
  return orchestrator.run(input);
}
