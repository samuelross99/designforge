/**
 * DesignForge Workflow Orchestrator
 *
 * Orchestrates the 9-phase workflow architecture with:
 * - Sequential phase execution with proper dependencies
 * - Parallel execution where phases can run concurrently
 * - Approval gates between major phases
 * - Research input handling (manual/automatic/hybrid modes)
 * - Designer iteration management
 * - Event emission for real-time UI updates
 *
 * Phase Execution Order:
 * 0. Setup (sequential)
 * 1. Discovery (sequential)
 * 2-3-5. Quality + Analysis + Research (parallel after Discovery)
 * 4. Preliminary Recommendations (after Quality + Analysis)
 * 6. Enhanced Recommendations (after Preliminary + Research) [APPROVAL GATE]
 * 7. Designer (iterative) [APPROVAL GATE after Sitemap]
 * 8. Wrap-up [APPROVAL GATE after Designer]
 *
 * @module designforge/lib/orchestration/workflow-orchestrator
 */

import { EventEmitter } from 'events';
import {
  ParallelOrchestrator,
  createTask,
  type ParallelTask,
  type ParallelOrchestratorConfig,
} from './parallel-orchestrator.js';
import {
  DesignerOrchestrator,
  type DesignerOrchestratorInput,
  type DesignFeedback,
} from './designer-orchestrator.js';
import type {
  WorkflowPhaseId,
  PhaseProgressTracking,
  ApprovalGateStatus,
  WorkflowState,
  ResearchConfig,
  DesignerLearningContext,
} from '../types/orchestration.js';
import type {
  WorkflowSettings,
  ResearchInputMode,
} from '../server/types.js';
import type { Sitemap } from '../types/site-plan.js';

// =============================================================================
// Types
// =============================================================================

/**
 * Phase execution function type.
 */
export type PhaseExecutor<T = unknown> = (context: PhaseExecutionContext) => Promise<T>;

/**
 * Context passed to phase executors.
 */
export interface PhaseExecutionContext {
  /** Run ID */
  runId: string;
  /** Current workflow state */
  workflowState: WorkflowState;
  /** Results from previous phases */
  previousResults: Map<WorkflowPhaseId, unknown>;
  /** Workflow settings */
  settings: WorkflowSettings;
  /** Emit progress event */
  emitProgress: (progress: number, message: string) => void;
  /** Emit sub-phase start */
  emitSubPhaseStart: (subPhaseId: string, name: string) => void;
  /** Emit sub-phase complete */
  emitSubPhaseComplete: (subPhaseId: string, success: boolean) => void;
}

/**
 * Input for the workflow orchestrator.
 */
export interface WorkflowOrchestratorInput {
  /** Run ID */
  runId: string;
  /** Target URL */
  targetUrl: string;
  /** Sitemap (discovered in Phase 1 or provided) */
  sitemap?: Sitemap;
  /** Workflow settings */
  settings: WorkflowSettings;
  /** Phase executors */
  executors: Partial<Record<WorkflowPhaseId, PhaseExecutor>>;
  /** Research configuration */
  researchConfig?: ResearchConfig;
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
  /** Screenshots by page path */
  screenshotsByPage?: Record<string, {
    desktop?: string;
    tablet?: string;
    mobile?: string;
  }>;
}

/**
 * Options for the workflow orchestrator.
 */
export interface WorkflowOrchestratorOptions {
  /** Parallel orchestrator config */
  parallelConfig?: Partial<ParallelOrchestratorConfig>;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Output directory */
  outputDir?: string;
  /** Auto-approve gates (for testing) */
  autoApproveGates?: boolean;
}

/**
 * Result of the workflow orchestration.
 */
export interface WorkflowOrchestratorResult {
  /** Whether the workflow succeeded */
  success: boolean;
  /** Final workflow state */
  workflowState: WorkflowState;
  /** Phase results */
  phaseResults: Map<WorkflowPhaseId, unknown>;
  /** Total duration in milliseconds */
  totalDurationMs: number;
  /** Error message (if failed) */
  error?: string;
}

/**
 * Events emitted by the workflow orchestrator.
 */
export interface WorkflowOrchestratorEvents {
  'workflow:start': () => void;
  'workflow:complete': (result: WorkflowOrchestratorResult) => void;
  'workflow:error': (error: string) => void;
  'phase:start': (phaseId: WorkflowPhaseId, phaseName: string, phaseNumber: number) => void;
  'phase:progress': (phaseId: WorkflowPhaseId, progress: number, message: string) => void;
  'phase:complete': (phaseId: WorkflowPhaseId, success: boolean, durationMs: number) => void;
  'phase:error': (phaseId: WorkflowPhaseId, error: string) => void;
  'parallel:start': (phases: WorkflowPhaseId[]) => void;
  'parallel:complete': (phases: WorkflowPhaseId[], results: Map<WorkflowPhaseId, boolean>) => void;
  'approval:required': (gateId: string, summary: string) => void;
  'approval:resolved': (gateId: string, approved: boolean) => void;
  'research:awaiting-input': (inputType: 'inspiration' | 'competitor' | 'both') => void;
  'research:input-received': (inputType: 'inspiration' | 'competitor', itemCount: number) => void;
}

// =============================================================================
// Phase Configuration
// =============================================================================

/**
 * Phase metadata and dependencies.
 */
interface PhaseConfig {
  id: WorkflowPhaseId;
  number: number;
  name: string;
  dependsOn: WorkflowPhaseId[];
  canRunParallel: boolean;
  parallelWith: WorkflowPhaseId[];
  hasApprovalGate: boolean;
  approvalGateId?: string;
}

const PHASE_CONFIGS: PhaseConfig[] = [
  {
    id: 'setup',
    number: 0,
    name: 'Setup',
    dependsOn: [],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: false,
  },
  {
    id: 'discovery',
    number: 1,
    name: 'Discovery',
    dependsOn: ['setup'],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: false,
  },
  {
    id: 'quality',
    number: 2,
    name: 'Quality',
    dependsOn: ['discovery'],
    canRunParallel: true,
    parallelWith: ['analysis', 'research'],
    hasApprovalGate: false,
  },
  {
    id: 'analysis',
    number: 3,
    name: 'Analysis',
    dependsOn: ['discovery'],
    canRunParallel: true,
    parallelWith: ['quality', 'research'],
    hasApprovalGate: false,
  },
  {
    id: 'preliminary-recommendations',
    number: 4,
    name: 'Preliminary Recommendations',
    dependsOn: ['quality', 'analysis'],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: false,
  },
  {
    id: 'research',
    number: 5,
    name: 'Research',
    dependsOn: ['discovery'],
    canRunParallel: true,
    parallelWith: ['quality', 'analysis'],
    hasApprovalGate: false,
  },
  {
    id: 'enhanced-recommendations',
    number: 6,
    name: 'Enhanced Recommendations',
    dependsOn: ['preliminary-recommendations', 'research'],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: true,
    approvalGateId: 'after-enhanced-recommendations',
  },
  {
    id: 'designer',
    number: 7,
    name: 'Designer',
    dependsOn: ['enhanced-recommendations'],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: true,
    approvalGateId: 'after-designer',
  },
  {
    id: 'wrap-up',
    number: 8,
    name: 'Wrap-up',
    dependsOn: ['designer'],
    canRunParallel: false,
    parallelWith: [],
    hasApprovalGate: false,
  },
];

// =============================================================================
// Workflow Orchestrator Class
// =============================================================================

/**
 * Orchestrates the 9-phase workflow.
 */
export class WorkflowOrchestrator extends EventEmitter {
  private options: Required<WorkflowOrchestratorOptions>;
  private parallelOrchestrator: ParallelOrchestrator;
  private workflowState: WorkflowState;
  private phaseResults: Map<WorkflowPhaseId, unknown> = new Map();
  private pendingApproval?: {
    gateId: string;
    resolve: (approved: boolean, feedback?: string) => void;
  };
  private pendingResearchInput?: {
    inputType: 'inspiration' | 'competitor' | 'both';
    resolve: (urls: string[]) => void;
  };
  private designerOrchestrator?: DesignerOrchestrator;

  constructor(options: WorkflowOrchestratorOptions = {}) {
    super();

    this.options = {
      parallelConfig: options.parallelConfig ?? {},
      verbose: options.verbose ?? false,
      outputDir: options.outputDir ?? '',
      autoApproveGates: options.autoApproveGates ?? false,
    };

    this.parallelOrchestrator = new ParallelOrchestrator(this.options.parallelConfig);
    this.workflowState = this.createInitialWorkflowState();
  }

  /**
   * Create initial workflow state.
   */
  private createInitialWorkflowState(): WorkflowState {
    const phases: PhaseProgressTracking[] = PHASE_CONFIGS.map((config) => ({
      phaseId: config.id,
      phaseNumber: config.number,
      name: config.name,
      status: 'not-started',
      progress: 0,
      subPhases: [],
      canRunParallel: config.canRunParallel,
      dependsOn: config.dependsOn,
    }));

    return {
      currentPhase: 'setup',
      phases,
      approvalGates: [
        { gateId: 'after-enhanced-recommendations', required: true, status: 'pending' },
        { gateId: 'after-sitemap', required: true, status: 'pending' },
        { gateId: 'after-designer', required: true, status: 'pending' },
      ],
      overallStatus: 'pending',
      overallProgress: 0,
      parallelExecutionEnabled: true,
      parallelPhases: [],
      startedAt: new Date().toISOString(),
    };
  }

  /**
   * Log a message.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      console.log(`[WorkflowOrchestrator] [${level.toUpperCase()}] ${message}`);
    }
  }

  /**
   * Update phase status.
   */
  private updatePhaseStatus(
    phaseId: WorkflowPhaseId,
    status: PhaseProgressTracking['status'],
    progress?: number,
    message?: string
  ): void {
    const phase = this.workflowState.phases.find((p: PhaseProgressTracking) => p.phaseId === phaseId);
    if (phase) {
      phase.status = status;
      if (progress !== undefined) phase.progress = progress;
      if (message !== undefined) phase.message = message;

      if (status === 'in-progress' && !phase.startedAt) {
        phase.startedAt = new Date().toISOString();
      }
      if (status === 'completed' || status === 'failed') {
        phase.endedAt = new Date().toISOString();
        if (phase.startedAt) {
          phase.durationMs = new Date(phase.endedAt).getTime() - new Date(phase.startedAt).getTime();
        }
      }
    }

    // Update overall progress
    const completedPhases = this.workflowState.phases.filter(
      (p: PhaseProgressTracking) => p.status === 'completed'
    ).length;
    this.workflowState.overallProgress = Math.round(
      (completedPhases / this.workflowState.phases.length) * 100
    );
  }

  /**
   * Execute a single phase.
   */
  private async executePhase(
    phaseId: WorkflowPhaseId,
    input: WorkflowOrchestratorInput
  ): Promise<{ success: boolean; result?: unknown; error?: string }> {
    const config = PHASE_CONFIGS.find((c) => c.id === phaseId);
    if (!config) {
      return { success: false, error: `Unknown phase: ${phaseId}` };
    }

    // Update state
    this.workflowState.currentPhase = phaseId;
    this.updatePhaseStatus(phaseId, 'in-progress', 0);

    this.emit('phase:start', phaseId, config.name, config.number);
    this.log('info', `Starting phase ${config.number}: ${config.name}`);

    const startTime = Date.now();

    try {
      // Create execution context
      const context: PhaseExecutionContext = {
        runId: input.runId,
        workflowState: this.workflowState,
        previousResults: this.phaseResults,
        settings: input.settings,
        emitProgress: (progress, message) => {
          this.updatePhaseStatus(phaseId, 'in-progress', progress, message);
          this.emit('phase:progress', phaseId, progress, message);
        },
        emitSubPhaseStart: (subPhaseId, name) => {
          const phase = this.workflowState.phases.find((p: PhaseProgressTracking) => p.phaseId === phaseId);
          if (phase) {
            phase.subPhases.push({
              id: subPhaseId,
              name,
              status: 'in-progress',
              progress: 0,
              startedAt: new Date().toISOString(),
            });
          }
        },
        emitSubPhaseComplete: (subPhaseId, success) => {
          const phase = this.workflowState.phases.find((p: PhaseProgressTracking) => p.phaseId === phaseId);
          if (phase) {
            const subPhase = phase.subPhases.find((s: { id: string }) => s.id === subPhaseId);
            if (subPhase) {
              subPhase.status = success ? 'completed' : 'failed';
              subPhase.progress = 100;
              subPhase.endedAt = new Date().toISOString();
            }
          }
        },
      };

      // Get executor for this phase
      const executor = input.executors[phaseId];
      let result: unknown;

      if (executor) {
        result = await executor(context);
      } else {
        // Default no-op executor
        this.log('warn', `No executor for phase ${phaseId}, skipping`);
        result = null;
      }

      // Store result
      this.phaseResults.set(phaseId, result);

      const durationMs = Date.now() - startTime;
      this.updatePhaseStatus(phaseId, 'completed', 100);
      this.emit('phase:complete', phaseId, true, durationMs);
      this.log('info', `Completed phase ${config.number}: ${config.name} in ${durationMs}ms`);

      return { success: true, result };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const durationMs = Date.now() - startTime;

      this.updatePhaseStatus(phaseId, 'failed', undefined, errorMessage);
      this.emit('phase:error', phaseId, errorMessage);
      this.emit('phase:complete', phaseId, false, durationMs);
      this.log('error', `Phase ${config.number} failed: ${errorMessage}`);

      return { success: false, error: errorMessage };
    }
  }

  /**
   * Execute phases in parallel.
   */
  private async executeParallelPhases(
    phaseIds: WorkflowPhaseId[],
    input: WorkflowOrchestratorInput
  ): Promise<Map<WorkflowPhaseId, { success: boolean; error?: string }>> {
    this.emit('parallel:start', phaseIds);
    this.workflowState.parallelPhases = phaseIds;
    this.log('info', `Starting parallel execution: ${phaseIds.join(', ')}`);

    // Create parallel tasks
    const tasks: ParallelTask<{ phaseId: WorkflowPhaseId; success: boolean; error?: string }>[] =
      phaseIds.map((phaseId) => {
        const config = PHASE_CONFIGS.find((c) => c.id === phaseId)!;
        return createTask(
          phaseId,
          config.name,
          { route: String(config.number), breakpoint: 'phase' },
          async () => {
            const result = await this.executePhase(phaseId, input);
            return { phaseId, success: result.success, error: result.error };
          }
        );
      });

    // Run in parallel
    const orchestratorResult = await this.parallelOrchestrator.run(tasks);

    // Collect results
    const results = new Map<WorkflowPhaseId, { success: boolean; error?: string }>();
    for (const taskResult of orchestratorResult.results) {
      if (taskResult.result) {
        results.set(taskResult.result.phaseId, {
          success: taskResult.result.success,
          error: taskResult.result.error,
        });
      }
    }

    this.workflowState.parallelPhases = [];
    const successMap = new Map(
      Array.from(results.entries()).map(([k, v]) => [k, v.success])
    );
    this.emit('parallel:complete', phaseIds, successMap);

    return results;
  }

  /**
   * Wait for approval at a gate.
   */
  async waitForApproval(gateId: string, summary: string): Promise<boolean> {
    if (this.options.autoApproveGates) {
      this.log('info', `Auto-approving gate: ${gateId}`);
      return true;
    }

    this.emit('approval:required', gateId, summary);
    this.log('info', `Waiting for approval at gate: ${gateId}`);

    return new Promise((resolve) => {
      this.pendingApproval = {
        gateId,
        resolve: (approved, feedback) => {
          // Update gate status
          const gate = this.workflowState.approvalGates.find((g: ApprovalGateStatus) => g.gateId === gateId);
          if (gate) {
            gate.status = approved ? 'approved' : 'rejected';
            gate.approvedAt = new Date().toISOString();
            gate.feedback = feedback;
          }

          this.emit('approval:resolved', gateId, approved);
          resolve(approved);
        },
      };
    });
  }

  /**
   * Provide approval for a pending gate.
   */
  provideApproval(approved: boolean, feedback?: string): void {
    if (this.pendingApproval) {
      this.pendingApproval.resolve(approved, feedback);
      this.pendingApproval = undefined;
    }
  }

  /**
   * Wait for research input.
   */
  async waitForResearchInput(
    inputType: 'inspiration' | 'competitor' | 'both',
    mode: ResearchInputMode
  ): Promise<string[]> {
    if (mode === 'automatic') {
      // Automatic mode - return empty to trigger auto-discovery
      return [];
    }

    this.emit('research:awaiting-input', inputType);
    this.log('info', `Waiting for ${inputType} research input`);

    return new Promise((resolve) => {
      this.pendingResearchInput = {
        inputType,
        resolve: (urls) => {
          this.emit('research:input-received', inputType, urls.length);
          resolve(urls);
        },
      };
    });
  }

  /**
   * Provide research input.
   */
  provideResearchInput(urls: string[]): void {
    if (this.pendingResearchInput) {
      this.pendingResearchInput.resolve(urls);
      this.pendingResearchInput = undefined;
    }
  }

  /**
   * Check if all dependencies for a phase are complete.
   */
  private areDependenciesComplete(phaseId: WorkflowPhaseId): boolean {
    const config = PHASE_CONFIGS.find((c) => c.id === phaseId);
    if (!config) return false;

    for (const depId of config.dependsOn) {
      const depPhase = this.workflowState.phases.find((p: PhaseProgressTracking) => p.phaseId === depId);
      if (!depPhase || depPhase.status !== 'completed') {
        return false;
      }
    }

    return true;
  }

  /**
   * Run the complete workflow.
   */
  async run(input: WorkflowOrchestratorInput): Promise<WorkflowOrchestratorResult> {
    const startTime = Date.now();
    this.workflowState.overallStatus = 'running';

    this.emit('workflow:start');
    this.log('info', `Starting workflow for run: ${input.runId}`);

    try {
      // Phase 0: Setup
      const setupResult = await this.executePhase('setup', input);
      if (!setupResult.success) {
        throw new Error(`Setup failed: ${setupResult.error}`);
      }

      // Phase 1: Discovery
      const discoveryResult = await this.executePhase('discovery', input);
      if (!discoveryResult.success) {
        throw new Error(`Discovery failed: ${discoveryResult.error}`);
      }

      // Phases 2, 3, 5: Quality + Analysis + Research (parallel)
      if (input.settings.parallelExecution) {
        const parallelPhases: WorkflowPhaseId[] = ['quality', 'analysis', 'research'];
        const parallelResults = await this.executeParallelPhases(parallelPhases, input);

        // Check for failures
        for (const [phaseId, result] of parallelResults) {
          if (!result.success) {
            this.log('error', `Parallel phase ${phaseId} failed: ${result.error}`);
            // Continue with other phases even if some fail
          }
        }
      } else {
        // Sequential execution
        await this.executePhase('quality', input);
        await this.executePhase('analysis', input);
        await this.executePhase('research', input);
      }

      // Phase 4: Preliminary Recommendations
      const prelimResult = await this.executePhase('preliminary-recommendations', input);
      if (!prelimResult.success) {
        this.log('warn', `Preliminary recommendations failed: ${prelimResult.error}`);
      }

      // Phase 6: Enhanced Recommendations
      const enhancedResult = await this.executePhase('enhanced-recommendations', input);
      if (!enhancedResult.success) {
        this.log('warn', `Enhanced recommendations failed: ${enhancedResult.error}`);
      }

      // Approval Gate: After Enhanced Recommendations
      const gate1Config = input.settings.approvalGates.find(
        (g: { gateId: string; enabled: boolean }) => g.gateId === 'after-enhanced-recommendations'
      );
      if (gate1Config?.enabled) {
        const approved = await this.waitForApproval(
          'after-enhanced-recommendations',
          'Review enhanced recommendations before proceeding to Designer phase'
        );
        if (!approved) {
          throw new Error('Workflow cancelled at enhanced recommendations approval gate');
        }
      }

      // Phase 7: Designer (uses DesignerOrchestrator)
      const sitemap = input.sitemap || (this.phaseResults.get('discovery') as Sitemap);
      if (sitemap) {
        this.designerOrchestrator = new DesignerOrchestrator({
          settings: input.settings.designer,
          verbose: this.options.verbose,
          outputDir: this.options.outputDir,
        });

        // Forward designer events
        this.designerOrchestrator.on('iteration:start', (data: { subPhase: string; iterationNumber: number }) => {
          this.emit('phase:progress', 'designer', 0, `Starting ${data.subPhase} iteration ${data.iterationNumber}`);
        });
        this.designerOrchestrator.on('iteration:complete', (data: { subPhase: string; iterationNumber: number }) => {
          this.emit('phase:progress', 'designer', 50, `Completed ${data.subPhase} iteration ${data.iterationNumber}`);
        });

        const designerInput: DesignerOrchestratorInput = {
          runId: input.runId,
          sitemap,
          brandGuidelines: input.brandGuidelines,
          targetAudience: input.targetAudience,
          industry: input.industry,
          screenshotsByPage: input.screenshotsByPage,
        };

        this.updatePhaseStatus('designer', 'in-progress', 0);
        this.emit('phase:start', 'designer', 'Designer', 7);

        const designerResult = await this.designerOrchestrator.run(designerInput);
        this.phaseResults.set('designer', designerResult);

        if (designerResult.success) {
          this.updatePhaseStatus('designer', 'completed', 100);
          this.emit('phase:complete', 'designer', true, designerResult.totalDurationMs);
        } else {
          this.updatePhaseStatus('designer', 'failed', undefined, designerResult.error);
          this.emit('phase:error', 'designer', designerResult.error || 'Designer failed');
        }
      }

      // Approval Gate: After Designer
      const gate3Config = input.settings.approvalGates.find(
        (g: { gateId: string; enabled: boolean }) => g.gateId === 'after-designer'
      );
      if (gate3Config?.enabled) {
        const approved = await this.waitForApproval(
          'after-designer',
          'Review final designs before proceeding to Wrap-up phase'
        );
        if (!approved) {
          throw new Error('Workflow cancelled at designer approval gate');
        }
      }

      // Phase 8: Wrap-up
      const wrapupResult = await this.executePhase('wrap-up', input);
      if (!wrapupResult.success) {
        this.log('warn', `Wrap-up failed: ${wrapupResult.error}`);
      }

      // Complete workflow
      this.workflowState.overallStatus = 'success';
      this.workflowState.endedAt = new Date().toISOString();
      this.workflowState.totalDurationMs = Date.now() - startTime;

      const result: WorkflowOrchestratorResult = {
        success: true,
        workflowState: this.workflowState,
        phaseResults: this.phaseResults,
        totalDurationMs: Date.now() - startTime,
      };

      this.emit('workflow:complete', result);
      this.log('info', `Workflow completed in ${result.totalDurationMs}ms`);

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.workflowState.overallStatus = 'failed';
      this.workflowState.endedAt = new Date().toISOString();
      this.workflowState.totalDurationMs = Date.now() - startTime;

      this.emit('workflow:error', errorMessage);

      return {
        success: false,
        workflowState: this.workflowState,
        phaseResults: this.phaseResults,
        totalDurationMs: Date.now() - startTime,
        error: errorMessage,
      };
    }
  }

  /**
   * Get current workflow state.
   */
  getWorkflowState(): WorkflowState {
    return this.workflowState;
  }

  /**
   * Get phase results.
   */
  getPhaseResults(): Map<WorkflowPhaseId, unknown> {
    return this.phaseResults;
  }

  /**
   * Check if approval is pending.
   */
  hasPendingApproval(): boolean {
    return this.pendingApproval !== undefined;
  }

  /**
   * Check if research input is pending.
   */
  hasPendingResearchInput(): boolean {
    return this.pendingResearchInput !== undefined;
  }

  /**
   * Get designer orchestrator (for providing feedback during Designer phase).
   */
  getDesignerOrchestrator(): DesignerOrchestrator | undefined {
    return this.designerOrchestrator;
  }

  /**
   * Provide designer feedback.
   */
  provideDesignerFeedback(feedback: DesignFeedback): void {
    if (this.designerOrchestrator) {
      this.designerOrchestrator.provideFeedback(feedback);
    }
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new workflow orchestrator.
 */
export function createWorkflowOrchestrator(
  options?: WorkflowOrchestratorOptions
): WorkflowOrchestrator {
  return new WorkflowOrchestrator(options);
}

/**
 * Run the complete workflow.
 */
export async function runWorkflow(
  input: WorkflowOrchestratorInput,
  options?: WorkflowOrchestratorOptions
): Promise<WorkflowOrchestratorResult> {
  const orchestrator = createWorkflowOrchestrator(options);
  return orchestrator.run(input);
}
