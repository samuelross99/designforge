/**
 * DesignForge Fix Executor
 *
 * Safely applies a single fix task with verification gates before committing.
 * Flow: validate against safety policy → checkpoint → apply edits → run verification → commit if pass → rollback if fail
 *
 * @module designforge/lib/autofix/fix-executor
 */

import { z } from 'zod';
import {
  AutoFixTask,
  AutoFixTaskSchema,
  AutoFixStatus,
  ChangeSet,
  SafetyPolicy,
  PolicyValidationResult,
  createAutoFixTask,
} from '../types/autofix';
import { TestSuiteResult } from '../types/verification';
import { SafetyPolicyValidator, DEFAULT_SAFETY_POLICY } from './safety-policy';
import { RollbackManager, RollbackResult, RollbackSession } from './rollback-manager';
import { AtomicCommitter, IssueCategory, CommitResult } from './atomic-committer';

// ============================================================================
// Types and Schemas
// ============================================================================

/**
 * Execution phase for tracking progress
 */
export const ExecutionPhaseSchema = z.enum([
  'init',
  'validating',
  'checkpoint',
  'applying',
  'verifying',
  'committing',
  'rolling-back',
  'completed',
  'failed',
]);
export type ExecutionPhase = z.infer<typeof ExecutionPhaseSchema>;

/**
 * Verification result from fix verifier
 */
export const VerificationResultSchema = z.object({
  /** Whether verification passed */
  passed: z.boolean(),
  /** Detailed test suite result if available */
  suiteResult: z.custom<TestSuiteResult>().optional(),
  /** Summary message */
  message: z.string(),
  /** Tests that failed */
  failedTests: z.array(z.string()),
  /** Duration of verification in ms */
  durationMs: z.number().int().min(0).optional(),
});
export type VerificationResult = z.infer<typeof VerificationResultSchema>;

/**
 * Verifier function type
 */
export type VerifierFunction = (
  task: AutoFixTask,
  changeSet: ChangeSet
) => Promise<VerificationResult>;

/**
 * Applier function type - applies the change set to files
 */
export type ApplierFunction = (changeSet: ChangeSet) => Promise<{
  success: boolean;
  error?: string;
  appliedFiles: string[];
}>;

/**
 * Fix execution result
 */
export const FixExecutionResultSchema = z.object({
  /** Whether the fix was successfully applied and committed */
  success: z.boolean(),
  /** Final task state */
  task: AutoFixTaskSchema,
  /** Current/final execution phase */
  phase: ExecutionPhaseSchema,
  /** Policy validation result */
  policyValidation: z.custom<PolicyValidationResult>().optional(),
  /** Verification result */
  verification: VerificationResultSchema.optional(),
  /** Commit result if committed */
  commitResult: z.custom<CommitResult>().optional(),
  /** Rollback result if rolled back */
  rollbackResult: z.custom<RollbackResult>().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Whether this was a dry run */
  dryRun: z.boolean(),
  /** Total execution duration in ms */
  durationMs: z.number().int().min(0),
  /** Timestamp when execution started */
  startedAt: z.string().datetime(),
  /** Timestamp when execution completed */
  completedAt: z.string().datetime(),
});
export type FixExecutionResult = z.infer<typeof FixExecutionResultSchema>;

/**
 * Options for FixExecutor
 */
export interface FixExecutorOptions {
  /** Safety policy to use */
  policy?: SafetyPolicy;
  /** Logger function */
  logger?: (message: string) => void;
  /** Dry-run mode - simulate without actual file changes or commits */
  dryRun?: boolean;
  /** Skip verification step (dangerous, use with caution) */
  skipVerification?: boolean;
  /** Custom verifier function */
  verifier?: VerifierFunction;
  /** Custom applier function */
  applier?: ApplierFunction;
  /** Checkpoint configuration */
  checkpointConfig?: {
    baseDir?: string;
    strategy?: 'file' | 'git';
  };
}

// ============================================================================
// FixExecutor Class
// ============================================================================

/**
 * Default logger
 */
const defaultLogger = (message: string): void => {
  console.log(`[FixExecutor] ${message}`);
};

/**
 * Default verifier that always passes (for dry-run/testing).
 *
 * WARNING: This mock verifier provides NO actual verification.
 * It is intended ONLY for dry-run mode and testing scenarios.
 * In production, always provide a real verifier function via options.verifier.
 *
 * @see FixExecutorOptions.verifier for providing a real verification function
 */
const defaultVerifier: VerifierFunction = async () => {
  console.warn(
    '[FixExecutor] WARNING: Using default mock verifier that always passes. ' +
      'This should only be used in dry-run mode or testing. ' +
      'Provide a real verifier via options.verifier for production use.'
  );
  return {
    passed: true,
    message: 'Default verifier - always passes (mock/testing only)',
    failedTests: [],
  };
};

/**
 * Default applier that simulates applying changes
 */
const defaultApplier: ApplierFunction = async (changeSet: ChangeSet) => ({
  success: true,
  appliedFiles: changeSet.changes.map((c) => c.path),
});

/**
 * FixExecutor - safely applies auto-fix tasks with verification gates
 */
export class FixExecutor {
  private readonly policyValidator: SafetyPolicyValidator;
  private readonly rollbackManager: RollbackManager;
  private readonly committer: AtomicCommitter;
  private readonly logger: (message: string) => void;
  private readonly dryRun: boolean;
  private readonly skipVerification: boolean;
  private readonly verifier: VerifierFunction;
  private readonly applier: ApplierFunction;

  constructor(options: FixExecutorOptions = {}) {
    this.policyValidator = new SafetyPolicyValidator({
      policy: options.policy || DEFAULT_SAFETY_POLICY,
    });
    this.rollbackManager = new RollbackManager({
      checkpointConfig: options.checkpointConfig,
      logger: options.logger,
      dryRun: options.dryRun,
    });
    this.committer = new AtomicCommitter({
      dryRun: options.dryRun,
      logger: options.logger,
    });
    this.logger = options.logger ?? defaultLogger;
    this.dryRun = options.dryRun ?? true; // Default to dry-run for safety
    this.skipVerification = options.skipVerification ?? false;
    this.verifier = options.verifier ?? defaultVerifier;
    this.applier = options.applier ?? defaultApplier;
  }

  /**
   * Execute a fix task safely
   */
  async execute(
    task: AutoFixTask,
    category: IssueCategory,
    title: string
  ): Promise<FixExecutionResult> {
    const startTime = Date.now();
    const startedAt = new Date().toISOString();
    let phase: ExecutionPhase = 'init';
    let session: RollbackSession | undefined;

    // Clone task to track state
    const workingTask: AutoFixTask = { ...task, status: 'analyzing' };

    try {
      // =========================================================================
      // Phase 1: Validate against safety policy
      // =========================================================================
      phase = 'validating';
      this.logger(`Phase: Validating task ${task.id} against safety policy`);

      if (!task.changeSet) {
        throw new Error('Task has no change set to apply');
      }

      const policyValidation = this.policyValidator.validate(task.changeSet);
      workingTask.policyValidation = policyValidation;

      if (!policyValidation.valid) {
        const violationSummary = policyValidation.violations
          .map((v) => v.message)
          .join('; ');
        this.logger(`Policy validation failed: ${violationSummary}`);

        workingTask.status = 'failed';
        workingTask.errorMessage = `Policy validation failed: ${violationSummary}`;

        return this.createResult({
          success: false,
          task: workingTask,
          phase: 'failed',
          policyValidation,
          error: workingTask.errorMessage,
          dryRun: this.dryRun,
          startedAt,
          startTime,
        });
      }

      this.logger('Policy validation passed');

      // =========================================================================
      // Phase 2: Create checkpoint for rollback
      // =========================================================================
      phase = 'checkpoint';
      this.logger('Phase: Creating checkpoint for rollback capability');
      workingTask.status = 'planning';

      const filesToCheckpoint = task.changeSet.changes.map((c) => c.path);
      session = await this.rollbackManager.startSession(
        filesToCheckpoint,
        task.id,
        `Fix task ${task.id} - ${title}`
      );

      this.logger(`Checkpoint created: ${session.checkpointId}`);

      // =========================================================================
      // Phase 3: Apply changes
      // =========================================================================
      phase = 'applying';
      this.logger('Phase: Applying changes');
      workingTask.status = 'applying';

      const applyResult = await this.applier(task.changeSet);

      if (!applyResult.success) {
        this.logger(`Apply failed: ${applyResult.error}`);

        // Rollback
        const rollbackResult = await this.rollbackManager.rollbackApplyFailure(
          session.id,
          applyResult.error || 'Unknown apply error'
        );

        workingTask.status = 'rolled-back';
        workingTask.errorMessage = applyResult.error;

        return this.createResult({
          success: false,
          task: workingTask,
          phase: 'failed',
          policyValidation,
          rollbackResult,
          error: applyResult.error,
          dryRun: this.dryRun,
          startedAt,
          startTime,
        });
      }

      this.logger(`Applied ${applyResult.appliedFiles.length} files`);

      // =========================================================================
      // Phase 4: Run verification
      // =========================================================================
      phase = 'verifying';
      workingTask.status = 'verifying';

      let verification: VerificationResult;

      if (this.skipVerification) {
        this.logger('Phase: Skipping verification (skipVerification=true)');
        verification = {
          passed: true,
          message: 'Verification skipped',
          failedTests: [],
        };
      } else {
        this.logger('Phase: Running verification');
        verification = await this.verifier(workingTask, task.changeSet);
      }

      workingTask.verificationPassed = verification.passed;

      if (!verification.passed) {
        this.logger(`Verification failed: ${verification.message}`);
        this.logger(`Failed tests: ${verification.failedTests.join(', ')}`);

        // Rollback
        const rollbackResult = await this.rollbackManager.rollbackVerificationFailure(
          session.id,
          verification.message
        );

        workingTask.status = 'rolled-back';
        workingTask.errorMessage = `Verification failed: ${verification.message}`;

        return this.createResult({
          success: false,
          task: workingTask,
          phase: 'failed',
          policyValidation,
          verification,
          rollbackResult,
          error: workingTask.errorMessage,
          dryRun: this.dryRun,
          startedAt,
          startTime,
        });
      }

      this.logger('Verification passed');

      // =========================================================================
      // Phase 5: Commit changes
      // =========================================================================
      phase = 'committing';
      this.logger('Phase: Committing changes');
      workingTask.status = 'committing';

      const commitResult = await this.committer.commitTask(
        workingTask,
        category,
        title
      );

      if (!commitResult.success) {
        this.logger(`Commit failed: ${commitResult.error}`);

        // Rollback
        const rollbackResult = await this.rollbackManager.rollbackApplyFailure(
          session.id,
          commitResult.error || 'Commit failed'
        );

        workingTask.status = 'rolled-back';
        workingTask.errorMessage = commitResult.error;

        return this.createResult({
          success: false,
          task: workingTask,
          phase: 'failed',
          policyValidation,
          verification,
          commitResult,
          rollbackResult,
          error: commitResult.error,
          dryRun: this.dryRun,
          startedAt,
          startTime,
        });
      }

      workingTask.commitHash = commitResult.commitHash;
      this.logger(`Commit successful: ${commitResult.commitHash || '(dry-run)'}`);

      // =========================================================================
      // Phase 6: Finalize
      // =========================================================================
      phase = 'completed';
      workingTask.status = 'completed';

      // Commit the rollback session (cleanup checkpoint)
      await this.rollbackManager.commitSession(session.id);

      this.logger(`Fix task ${task.id} completed successfully`);

      return this.createResult({
        success: true,
        task: workingTask,
        phase: 'completed',
        policyValidation,
        verification,
        commitResult,
        dryRun: this.dryRun,
        startedAt,
        startTime,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger(`Unexpected error in phase ${phase}: ${errorMessage}`);

      // Attempt rollback if we have a session
      let rollbackResult: RollbackResult | undefined;
      if (session) {
        try {
          rollbackResult = await this.rollbackManager.rollback(session.id, {
            reason: 'unknown',
            message: `Unexpected error: ${errorMessage}`,
            error: errorMessage,
            timestamp: new Date().toISOString(),
          });
        } catch (rollbackError) {
          this.logger(
            `Rollback also failed: ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`
          );
        }
      }

      workingTask.status = 'failed';
      workingTask.errorMessage = errorMessage;

      return this.createResult({
        success: false,
        task: workingTask,
        phase: 'failed',
        rollbackResult,
        error: errorMessage,
        dryRun: this.dryRun,
        startedAt,
        startTime,
      });
    }
  }

  /**
   * Execute multiple tasks sequentially
   */
  async executeAll(
    tasks: AutoFixTask[],
    category: IssueCategory,
    titleGenerator: (task: AutoFixTask) => string
  ): Promise<FixExecutionResult[]> {
    const results: FixExecutionResult[] = [];

    for (const task of tasks) {
      const title = titleGenerator(task);
      this.logger(`\n${'='.repeat(60)}`);
      this.logger(`Executing task ${task.id}: ${title}`);
      this.logger(`${'='.repeat(60)}`);

      const result = await this.execute(task, category, title);
      results.push(result);

      if (!result.success) {
        this.logger(`Task ${task.id} failed, stopping execution`);
        break;
      }
    }

    return results;
  }

  /**
   * Check if executor is in dry-run mode
   */
  isDryRun(): boolean {
    return this.dryRun;
  }

  /**
   * Get the safety policy being used
   */
  getPolicy(): SafetyPolicy {
    return this.policyValidator.getPolicy();
  }

  /**
   * Create execution result helper
   */
  private createResult(options: {
    success: boolean;
    task: AutoFixTask;
    phase: ExecutionPhase;
    policyValidation?: PolicyValidationResult;
    verification?: VerificationResult;
    commitResult?: CommitResult;
    rollbackResult?: RollbackResult;
    error?: string;
    dryRun: boolean;
    startedAt: string;
    startTime: number;
  }): FixExecutionResult {
    const completedAt = new Date().toISOString();
    const durationMs = Date.now() - options.startTime;

    // Update task timing
    options.task.timing = {
      startedAt: options.startedAt,
      completedAt,
      durationMs,
    };

    return FixExecutionResultSchema.parse({
      success: options.success,
      task: options.task,
      phase: options.phase,
      policyValidation: options.policyValidation,
      verification: options.verification,
      commitResult: options.commitResult,
      rollbackResult: options.rollbackResult,
      error: options.error,
      dryRun: options.dryRun,
      durationMs,
      startedAt: options.startedAt,
      completedAt,
    });
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a FixExecutor with default settings (dry-run mode)
 */
export function createFixExecutor(options?: FixExecutorOptions): FixExecutor {
  return new FixExecutor(options);
}

/**
 * Create a FixExecutor in dry-run mode
 */
export function createDryRunFixExecutor(
  options?: Omit<FixExecutorOptions, 'dryRun'>
): FixExecutor {
  return new FixExecutor({ ...options, dryRun: true });
}

/**
 * Create a FixExecutor in live mode (use with caution!)
 */
export function createLiveFixExecutor(
  options?: Omit<FixExecutorOptions, 'dryRun'>
): FixExecutor {
  return new FixExecutor({ ...options, dryRun: false });
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create a simple verification result
 */
export function createVerificationResult(
  passed: boolean,
  message: string,
  failedTests: string[] = []
): VerificationResult {
  return VerificationResultSchema.parse({
    passed,
    message,
    failedTests,
  });
}

/**
 * Create a passing verification result
 */
export function createPassingVerification(message?: string): VerificationResult {
  return createVerificationResult(true, message || 'All tests passed', []);
}

/**
 * Create a failing verification result
 */
export function createFailingVerification(
  message: string,
  failedTests: string[]
): VerificationResult {
  return createVerificationResult(false, message, failedTests);
}
