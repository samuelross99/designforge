/**
 * DesignForge Rollback Manager
 *
 * Provides rollback capability for failed auto-fix operations.
 * Integrates with checkpoint-manager for file-based rollback (preferred)
 * and git-based rollback (fallback).
 *
 * @module designforge/lib/autofix/rollback-manager
 */

import { z } from 'zod';
import {
  CheckpointManager,
  CheckpointConfig,
  CheckpointResult,
  CheckpointMetadata,
} from '../orchestration/checkpoint-manager';
import {
  ChangeSet,
  FileChange,
  PolicyValidationResult,
} from '../types/autofix';

// ============================================================================
// Types and Schemas
// ============================================================================

/**
 * Reason for rollback
 */
export const RollbackReasonSchema = z.enum([
  'test-failure',
  'typecheck-failure',
  'policy-violation',
  'verification-failure',
  'apply-failure',
  'user-requested',
  'timeout',
  'unknown',
]);
export type RollbackReason = z.infer<typeof RollbackReasonSchema>;

/**
 * Rollback trigger types
 */
export const RollbackTriggerSchema = z.object({
  /** Reason for the rollback */
  reason: RollbackReasonSchema,
  /** Human-readable message */
  message: z.string(),
  /** Error details if applicable */
  error: z.string().optional(),
  /** Test results if test-failure */
  testResults: z.object({
    passed: z.number().int().min(0),
    failed: z.number().int().min(0),
    failedTests: z.array(z.string()),
  }).optional(),
  /** TypeScript errors if typecheck-failure */
  typecheckErrors: z.array(z.object({
    file: z.string(),
    line: z.number().int().min(0),
    message: z.string(),
  })).optional(),
  /** Policy validation result if policy-violation */
  policyValidation: z.custom<PolicyValidationResult>().optional(),
  /** Timestamp of trigger */
  timestamp: z.string().datetime(),
});
export type RollbackTrigger = z.infer<typeof RollbackTriggerSchema>;

/**
 * Rollback result
 */
export const RollbackResultSchema = z.object({
  /** Whether rollback was successful */
  success: z.boolean(),
  /** Checkpoint ID that was restored */
  checkpointId: z.string().optional(),
  /** Trigger that caused the rollback */
  trigger: RollbackTriggerSchema,
  /** Files that were restored */
  restoredFiles: z.array(z.string()),
  /** Error message if failed */
  error: z.string().optional(),
  /** Duration of rollback operation */
  durationMs: z.number().int().min(0).optional(),
  /** Whether checkpoint was cleaned up */
  cleanedUp: z.boolean().default(false),
});
export type RollbackResult = z.infer<typeof RollbackResultSchema>;

/**
 * Rollback session tracking changes across multiple operations
 */
export const RollbackSessionSchema = z.object({
  /** Session ID */
  id: z.string().min(1),
  /** Task or change set being worked on */
  taskId: z.string().optional(),
  /** Checkpoint ID for this session */
  checkpointId: z.string().optional(),
  /** Files being tracked */
  trackedFiles: z.array(z.string()),
  /** Session start time */
  startedAt: z.string().datetime(),
  /** Session end time */
  endedAt: z.string().datetime().optional(),
  /** Current status */
  status: z.enum(['active', 'committed', 'rolled-back', 'abandoned']),
  /** Rollback history */
  rollbacks: z.array(RollbackResultSchema),
});
export type RollbackSession = z.infer<typeof RollbackSessionSchema>;

/**
 * Options for RollbackManager
 */
export interface RollbackManagerOptions {
  /** Checkpoint configuration */
  checkpointConfig?: CheckpointConfig;
  /** Logger function */
  logger?: (message: string) => void;
  /** Auto-cleanup checkpoints after successful commit */
  autoCleanup?: boolean;
  /** Dry-run mode - simulate rollback without actual file changes */
  dryRun?: boolean;
}

// ============================================================================
// RollbackManager Class
// ============================================================================

/**
 * Default logger
 */
const defaultLogger = (message: string): void => {
  console.log(`[RollbackManager] ${message}`);
};

/**
 * Generate a session ID
 */
function generateSessionId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `rb-${timestamp}-${random}`;
}

/**
 * RollbackManager for handling failed fix operations
 */
export class RollbackManager {
  private readonly checkpointManager: CheckpointManager;
  private readonly logger: (message: string) => void;
  private readonly autoCleanup: boolean;
  private readonly dryRun: boolean;
  private readonly sessions: Map<string, RollbackSession> = new Map();

  constructor(options: RollbackManagerOptions = {}) {
    this.checkpointManager = new CheckpointManager(options.checkpointConfig);
    this.logger = options.logger ?? defaultLogger;
    this.autoCleanup = options.autoCleanup ?? true;
    this.dryRun = options.dryRun ?? false;
  }

  /**
   * Start a new rollback session with a checkpoint
   */
  async startSession(
    files: string[],
    taskId?: string,
    description?: string
  ): Promise<RollbackSession> {
    const sessionId = generateSessionId();
    this.logger(`Starting rollback session ${sessionId} with ${files.length} files`);

    // Create checkpoint
    const checkpointResult = this.dryRun
      ? { success: true, checkpointId: `dry-run-${sessionId}` }
      : await this.checkpointManager.createCheckpoint(
          files,
          description ?? `Session ${sessionId} checkpoint`
        );

    if (!checkpointResult.success) {
      throw new Error(`Failed to create checkpoint: ${checkpointResult.error}`);
    }

    const session: RollbackSession = RollbackSessionSchema.parse({
      id: sessionId,
      taskId,
      checkpointId: checkpointResult.checkpointId,
      trackedFiles: files,
      startedAt: new Date().toISOString(),
      status: 'active',
      rollbacks: [],
    });

    this.sessions.set(sessionId, session);
    this.logger(`Session ${sessionId} started with checkpoint ${checkpointResult.checkpointId}`);

    return session;
  }

  /**
   * Rollback a session due to test failure
   */
  async rollbackTestFailure(
    sessionId: string,
    failedTests: string[],
    passedCount: number,
    failedCount: number,
    errorMessage?: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'test-failure',
      message: `${failedCount} test(s) failed`,
      error: errorMessage,
      testResults: {
        passed: passedCount,
        failed: failedCount,
        failedTests,
      },
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Rollback a session due to TypeScript check failure
   */
  async rollbackTypecheckFailure(
    sessionId: string,
    errors: Array<{ file: string; line: number; message: string }>,
    errorMessage?: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'typecheck-failure',
      message: `${errors.length} TypeScript error(s) found`,
      error: errorMessage,
      typecheckErrors: errors,
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Rollback a session due to policy violation
   */
  async rollbackPolicyViolation(
    sessionId: string,
    policyValidation: PolicyValidationResult,
    errorMessage?: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'policy-violation',
      message: `${policyValidation.violations.length} policy violation(s)`,
      error: errorMessage,
      policyValidation,
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Rollback a session due to verification failure
   */
  async rollbackVerificationFailure(
    sessionId: string,
    errorMessage: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'verification-failure',
      message: 'Verification failed after applying fix',
      error: errorMessage,
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Rollback a session due to apply failure
   */
  async rollbackApplyFailure(
    sessionId: string,
    errorMessage: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'apply-failure',
      message: 'Failed to apply fix changes',
      error: errorMessage,
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Rollback a session at user request
   */
  async rollbackUserRequested(
    sessionId: string,
    message?: string
  ): Promise<RollbackResult> {
    const trigger: RollbackTrigger = RollbackTriggerSchema.parse({
      reason: 'user-requested',
      message: message ?? 'User requested rollback',
      timestamp: new Date().toISOString(),
    });

    return this.rollback(sessionId, trigger);
  }

  /**
   * Generic rollback with custom trigger
   */
  async rollback(
    sessionId: string,
    trigger: RollbackTrigger
  ): Promise<RollbackResult> {
    const startTime = Date.now();
    const session = this.sessions.get(sessionId);

    if (!session) {
      return RollbackResultSchema.parse({
        success: false,
        trigger,
        restoredFiles: [],
        error: `Session not found: ${sessionId}`,
        durationMs: Date.now() - startTime,
      });
    }

    if (session.status !== 'active') {
      return RollbackResultSchema.parse({
        success: false,
        checkpointId: session.checkpointId,
        trigger,
        restoredFiles: [],
        error: `Session is not active: ${session.status}`,
        durationMs: Date.now() - startTime,
      });
    }

    this.logger(
      `Rolling back session ${sessionId} due to ${trigger.reason}: ${trigger.message}`
    );

    // Perform rollback
    let restoreResult: CheckpointResult;

    if (this.dryRun) {
      this.logger(`[DRY RUN] Would restore checkpoint ${session.checkpointId}`);
      this.logger(`[DRY RUN] Would restore ${session.trackedFiles.length} files:`);
      session.trackedFiles.forEach((file) => {
        this.logger(`[DRY RUN]   - ${file}`);
      });
      restoreResult = {
        success: true,
        checkpointId: session.checkpointId,
      };
    } else {
      restoreResult = await this.checkpointManager.restoreCheckpoint(
        session.checkpointId!
      );
    }

    if (!restoreResult.success) {
      const result = RollbackResultSchema.parse({
        success: false,
        checkpointId: session.checkpointId,
        trigger,
        restoredFiles: [],
        error: `Failed to restore checkpoint: ${restoreResult.error}`,
        durationMs: Date.now() - startTime,
      });

      session.rollbacks.push(result);
      return result;
    }

    // Update session status
    session.status = 'rolled-back';
    session.endedAt = new Date().toISOString();

    const result = RollbackResultSchema.parse({
      success: true,
      checkpointId: session.checkpointId,
      trigger,
      restoredFiles: session.trackedFiles,
      durationMs: Date.now() - startTime,
    });

    session.rollbacks.push(result);

    this.logger(
      `Rollback complete: restored ${session.trackedFiles.length} files in ${result.durationMs}ms`
    );

    return result;
  }

  /**
   * Commit a session (cleanup checkpoint after successful fix)
   */
  async commitSession(sessionId: string): Promise<{ success: boolean; error?: string }> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return { success: false, error: `Session not found: ${sessionId}` };
    }

    if (session.status !== 'active') {
      return { success: false, error: `Session is not active: ${session.status}` };
    }

    session.status = 'committed';
    session.endedAt = new Date().toISOString();

    // Cleanup checkpoint if auto-cleanup is enabled
    if (this.autoCleanup && session.checkpointId && !this.dryRun) {
      await this.checkpointManager.cleanup(session.checkpointId);
      this.logger(`Cleaned up checkpoint ${session.checkpointId}`);
    }

    this.logger(`Session ${sessionId} committed successfully`);

    return { success: true };
  }

  /**
   * Abandon a session without commit or rollback
   */
  async abandonSession(sessionId: string): Promise<{ success: boolean; error?: string }> {
    const session = this.sessions.get(sessionId);

    if (!session) {
      return { success: false, error: `Session not found: ${sessionId}` };
    }

    session.status = 'abandoned';
    session.endedAt = new Date().toISOString();

    // Don't cleanup checkpoint on abandon - might need it later

    this.logger(`Session ${sessionId} abandoned`);

    return { success: true };
  }

  /**
   * Get a session by ID
   */
  getSession(sessionId: string): RollbackSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Get all sessions
   */
  getAllSessions(): RollbackSession[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Get active sessions
   */
  getActiveSessions(): RollbackSession[] {
    return Array.from(this.sessions.values()).filter((s) => s.status === 'active');
  }

  /**
   * Check if manager is in dry-run mode
   */
  isDryRun(): boolean {
    return this.dryRun;
  }

  /**
   * Get underlying checkpoint manager
   */
  getCheckpointManager(): CheckpointManager {
    return this.checkpointManager;
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a RollbackManager with default settings
 */
export function createRollbackManager(
  options?: RollbackManagerOptions
): RollbackManager {
  return new RollbackManager(options);
}

/**
 * Create a RollbackManager in dry-run mode
 */
export function createDryRunRollbackManager(
  options?: Omit<RollbackManagerOptions, 'dryRun'>
): RollbackManager {
  return new RollbackManager({ ...options, dryRun: true });
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create a test failure trigger
 */
export function createTestFailureTrigger(
  failedTests: string[],
  passedCount: number,
  failedCount: number,
  error?: string
): RollbackTrigger {
  return RollbackTriggerSchema.parse({
    reason: 'test-failure',
    message: `${failedCount} test(s) failed`,
    error,
    testResults: {
      passed: passedCount,
      failed: failedCount,
      failedTests,
    },
    timestamp: new Date().toISOString(),
  });
}

/**
 * Create a typecheck failure trigger
 */
export function createTypecheckFailureTrigger(
  errors: Array<{ file: string; line: number; message: string }>,
  error?: string
): RollbackTrigger {
  return RollbackTriggerSchema.parse({
    reason: 'typecheck-failure',
    message: `${errors.length} TypeScript error(s)`,
    error,
    typecheckErrors: errors,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Create a policy violation trigger
 */
export function createPolicyViolationTrigger(
  policyValidation: PolicyValidationResult,
  error?: string
): RollbackTrigger {
  return RollbackTriggerSchema.parse({
    reason: 'policy-violation',
    message: `${policyValidation.violations.length} policy violation(s)`,
    error,
    policyValidation,
    timestamp: new Date().toISOString(),
  });
}
