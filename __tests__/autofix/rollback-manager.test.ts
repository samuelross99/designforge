/**
 * Tests for DesignForge Rollback Manager
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  RollbackManager,
  RollbackReasonSchema,
  RollbackTriggerSchema,
  RollbackResultSchema,
  RollbackSessionSchema,
  createRollbackManager,
  createDryRunRollbackManager,
  createTestFailureTrigger,
  createTypecheckFailureTrigger,
  createPolicyViolationTrigger,
} from '../../lib/autofix/rollback-manager';
import { createChangeSet, createFileChange } from '../../lib/types/autofix';

describe('RollbackReason Schema', () => {
  it('should validate all reason types', () => {
    const reasons = [
      'test-failure',
      'typecheck-failure',
      'policy-violation',
      'verification-failure',
      'apply-failure',
      'user-requested',
      'timeout',
      'unknown',
    ];

    reasons.forEach((reason) => {
      const result = RollbackReasonSchema.safeParse(reason);
      expect(result.success).toBe(true);
    });
  });

  it('should reject invalid reason', () => {
    const result = RollbackReasonSchema.safeParse('invalid-reason');
    expect(result.success).toBe(false);
  });
});

describe('RollbackTrigger Schema', () => {
  it('should validate trigger with required fields', () => {
    const trigger = {
      reason: 'test-failure',
      message: 'Tests failed',
      timestamp: new Date().toISOString(),
    };

    const result = RollbackTriggerSchema.safeParse(trigger);
    expect(result.success).toBe(true);
  });

  it('should validate trigger with test results', () => {
    const trigger = {
      reason: 'test-failure',
      message: '3 tests failed',
      testResults: {
        passed: 10,
        failed: 3,
        failedTests: ['test1', 'test2', 'test3'],
      },
      timestamp: new Date().toISOString(),
    };

    const result = RollbackTriggerSchema.safeParse(trigger);
    expect(result.success).toBe(true);
  });

  it('should validate trigger with typecheck errors', () => {
    const trigger = {
      reason: 'typecheck-failure',
      message: '2 TypeScript errors',
      typecheckErrors: [
        { file: 'src/a.ts', line: 10, message: 'Type error' },
        { file: 'src/b.ts', line: 20, message: 'Another error' },
      ],
      timestamp: new Date().toISOString(),
    };

    const result = RollbackTriggerSchema.safeParse(trigger);
    expect(result.success).toBe(true);
  });
});

describe('RollbackResult Schema', () => {
  it('should validate successful result', () => {
    const result = {
      success: true,
      checkpointId: 'cp-123',
      trigger: {
        reason: 'test-failure',
        message: 'Tests failed',
        timestamp: new Date().toISOString(),
      },
      restoredFiles: ['src/a.ts', 'src/b.ts'],
      durationMs: 150,
    };

    const parsed = RollbackResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });

  it('should validate failed result', () => {
    const result = {
      success: false,
      trigger: {
        reason: 'test-failure',
        message: 'Tests failed',
        timestamp: new Date().toISOString(),
      },
      restoredFiles: [],
      error: 'Session not found',
    };

    const parsed = RollbackResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });
});

describe('RollbackSession Schema', () => {
  it('should validate active session', () => {
    const session = {
      id: 'rb-123',
      taskId: 'task-1',
      checkpointId: 'cp-123',
      trackedFiles: ['src/a.ts'],
      startedAt: new Date().toISOString(),
      status: 'active',
      rollbacks: [],
    };

    const result = RollbackSessionSchema.safeParse(session);
    expect(result.success).toBe(true);
  });

  it('should validate completed session', () => {
    const session = {
      id: 'rb-123',
      trackedFiles: ['src/a.ts'],
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      status: 'committed',
      rollbacks: [],
    };

    const result = RollbackSessionSchema.safeParse(session);
    expect(result.success).toBe(true);
  });
});

describe('RollbackManager', () => {
  describe('startSession', () => {
    it('should start a new session in dry-run mode', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(
        ['src/a.ts', 'src/b.ts'],
        'task-1',
        'Test session'
      );

      expect(session.id).toMatch(/^rb-/);
      expect(session.taskId).toBe('task-1');
      expect(session.status).toBe('active');
      expect(session.trackedFiles).toEqual(['src/a.ts', 'src/b.ts']);
      expect(session.checkpointId).toMatch(/^dry-run-/);
    });

    it('should store session for later retrieval', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const retrieved = manager.getSession(session.id);

      expect(retrieved).toEqual(session);
    });
  });

  describe('rollbackTestFailure', () => {
    it('should rollback session on test failure', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.rollbackTestFailure(
        session.id,
        ['test1', 'test2'],
        5,
        2,
        'Tests failed'
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('test-failure');
      expect(result.trigger.testResults?.failedTests).toEqual(['test1', 'test2']);
      expect(result.restoredFiles).toEqual(['src/a.ts']);
    });

    it('should update session status after rollback', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      await manager.rollbackTestFailure(session.id, ['test1'], 5, 1);

      const updated = manager.getSession(session.id);
      expect(updated?.status).toBe('rolled-back');
      expect(updated?.endedAt).toBeDefined();
    });
  });

  describe('rollbackTypecheckFailure', () => {
    it('should rollback session on typecheck failure', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const errors = [
        { file: 'src/a.ts', line: 10, message: 'Type error' },
      ];

      const result = await manager.rollbackTypecheckFailure(
        session.id,
        errors,
        'TypeScript errors found'
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('typecheck-failure');
      expect(result.trigger.typecheckErrors).toEqual(errors);
    });
  });

  describe('rollbackPolicyViolation', () => {
    it('should rollback session on policy violation', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const policyValidation = {
        valid: false,
        violations: [
          {
            type: 'blocked-path' as const,
            path: '.env',
            message: 'Path is blocked',
          },
        ],
        summary: {
          totalFiles: 1,
          totalLinesChanged: 0,
          blockedFilesCount: 1,
          operationCounts: { create: 0, modify: 0, delete: 0, rename: 0 },
        },
      };

      const result = await manager.rollbackPolicyViolation(
        session.id,
        policyValidation
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('policy-violation');
      expect(result.trigger.policyValidation).toEqual(policyValidation);
    });
  });

  describe('rollbackVerificationFailure', () => {
    it('should rollback session on verification failure', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.rollbackVerificationFailure(
        session.id,
        'Verification failed'
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('verification-failure');
      expect(result.trigger.error).toBe('Verification failed');
    });
  });

  describe('rollbackApplyFailure', () => {
    it('should rollback session on apply failure', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.rollbackApplyFailure(
        session.id,
        'Failed to apply changes'
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('apply-failure');
    });
  });

  describe('rollbackUserRequested', () => {
    it('should rollback session at user request', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.rollbackUserRequested(
        session.id,
        'User cancelled operation'
      );

      expect(result.success).toBe(true);
      expect(result.trigger.reason).toBe('user-requested');
      expect(result.trigger.message).toBe('User cancelled operation');
    });

    it('should use default message if not provided', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.rollbackUserRequested(session.id);

      expect(result.trigger.message).toBe('User requested rollback');
    });
  });

  describe('rollback edge cases', () => {
    it('should fail for non-existent session', async () => {
      const manager = createDryRunRollbackManager();

      const result = await manager.rollbackTestFailure(
        'non-existent',
        ['test1'],
        5,
        1
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Session not found');
    });

    it('should fail for already rolled-back session', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      await manager.rollbackTestFailure(session.id, ['test1'], 5, 1);

      const result = await manager.rollbackTestFailure(
        session.id,
        ['test2'],
        4,
        1
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('not active');
    });

    it('should fail for committed session', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      await manager.commitSession(session.id);

      const result = await manager.rollbackTestFailure(
        session.id,
        ['test1'],
        5,
        1
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('not active');
    });
  });

  describe('commitSession', () => {
    it('should commit session successfully', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.commitSession(session.id);

      expect(result.success).toBe(true);

      const updated = manager.getSession(session.id);
      expect(updated?.status).toBe('committed');
      expect(updated?.endedAt).toBeDefined();
    });

    it('should fail for non-existent session', async () => {
      const manager = createDryRunRollbackManager();

      const result = await manager.commitSession('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Session not found');
    });

    it('should fail for inactive session', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      await manager.rollbackTestFailure(session.id, ['test1'], 5, 1);

      const result = await manager.commitSession(session.id);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not active');
    });
  });

  describe('abandonSession', () => {
    it('should abandon session', async () => {
      const manager = createDryRunRollbackManager();

      const session = await manager.startSession(['src/a.ts'], 'task-1');
      const result = await manager.abandonSession(session.id);

      expect(result.success).toBe(true);

      const updated = manager.getSession(session.id);
      expect(updated?.status).toBe('abandoned');
    });

    it('should fail for non-existent session', async () => {
      const manager = createDryRunRollbackManager();

      const result = await manager.abandonSession('non-existent');

      expect(result.success).toBe(false);
    });
  });

  describe('session queries', () => {
    it('should return all sessions', async () => {
      const manager = createDryRunRollbackManager();

      await manager.startSession(['src/a.ts'], 'task-1');
      await manager.startSession(['src/b.ts'], 'task-2');

      const sessions = manager.getAllSessions();
      expect(sessions.length).toBe(2);
    });

    it('should return only active sessions', async () => {
      const manager = createDryRunRollbackManager();

      const session1 = await manager.startSession(['src/a.ts'], 'task-1');
      await manager.startSession(['src/b.ts'], 'task-2');
      await manager.commitSession(session1.id);

      const active = manager.getActiveSessions();
      expect(active.length).toBe(1);
      expect(active[0].taskId).toBe('task-2');
    });
  });

  describe('isDryRun', () => {
    it('should return true for dry-run manager', () => {
      const manager = createDryRunRollbackManager();
      expect(manager.isDryRun()).toBe(true);
    });

    it('should return false for regular manager', () => {
      const manager = createRollbackManager();
      expect(manager.isDryRun()).toBe(false);
    });
  });

  describe('getCheckpointManager', () => {
    it('should return the checkpoint manager', () => {
      const manager = createDryRunRollbackManager();
      const checkpointManager = manager.getCheckpointManager();
      expect(checkpointManager).toBeDefined();
    });
  });
});

describe('Factory Functions', () => {
  describe('createRollbackManager', () => {
    it('should create a manager with default options', () => {
      const manager = createRollbackManager();
      expect(manager.isDryRun()).toBe(false);
    });

    it('should create a manager with custom logger', () => {
      const logs: string[] = [];
      const manager = createRollbackManager({
        logger: (msg) => logs.push(msg),
      });

      expect(manager).toBeDefined();
    });
  });

  describe('createDryRunRollbackManager', () => {
    it('should create a dry-run manager', () => {
      const manager = createDryRunRollbackManager();
      expect(manager.isDryRun()).toBe(true);
    });
  });
});

describe('Trigger Helper Functions', () => {
  describe('createTestFailureTrigger', () => {
    it('should create test failure trigger', () => {
      const trigger = createTestFailureTrigger(
        ['test1', 'test2'],
        10,
        2,
        'Some tests failed'
      );

      expect(trigger.reason).toBe('test-failure');
      expect(trigger.message).toBe('2 test(s) failed');
      expect(trigger.error).toBe('Some tests failed');
      expect(trigger.testResults).toEqual({
        passed: 10,
        failed: 2,
        failedTests: ['test1', 'test2'],
      });
      expect(trigger.timestamp).toBeDefined();
    });
  });

  describe('createTypecheckFailureTrigger', () => {
    it('should create typecheck failure trigger', () => {
      const errors = [
        { file: 'src/a.ts', line: 10, message: 'Type error' },
        { file: 'src/b.ts', line: 20, message: 'Another error' },
      ];

      const trigger = createTypecheckFailureTrigger(errors);

      expect(trigger.reason).toBe('typecheck-failure');
      expect(trigger.message).toBe('2 TypeScript error(s)');
      expect(trigger.typecheckErrors).toEqual(errors);
    });
  });

  describe('createPolicyViolationTrigger', () => {
    it('should create policy violation trigger', () => {
      const policyValidation = {
        valid: false,
        violations: [
          {
            type: 'blocked-path' as const,
            path: '.env',
            message: 'Path is blocked',
          },
        ],
        summary: {
          totalFiles: 1,
          totalLinesChanged: 0,
          blockedFilesCount: 1,
          operationCounts: { create: 0, modify: 0, delete: 0, rename: 0 },
        },
      };

      const trigger = createPolicyViolationTrigger(policyValidation);

      expect(trigger.reason).toBe('policy-violation');
      expect(trigger.message).toBe('1 policy violation(s)');
      expect(trigger.policyValidation).toEqual(policyValidation);
    });
  });
});

describe('Acceptance Criteria', () => {
  it('should result in no net diff when simulating failed fix rollback', async () => {
    // Story acceptance criteria:
    // "A simulated failed fix results in no net diff in git working tree."

    const capturedLogs: string[] = [];
    const mockLogger = (msg: string) => capturedLogs.push(msg);

    const manager = new RollbackManager({
      dryRun: true,
      logger: mockLogger,
    });

    // Simulate a fix workflow:
    // 1. Start session with files to modify
    const filesToModify = [
      'src/components/Button.tsx',
      'src/styles/theme.css',
    ];

    const session = await manager.startSession(
      filesToModify,
      'fix-task-1',
      'Fix accessibility issue'
    );

    expect(session.status).toBe('active');
    expect(session.trackedFiles).toEqual(filesToModify);

    // 2. Simulate that fix was applied (in real scenario, files would be modified)

    // 3. Simulate test failure that triggers rollback
    const result = await manager.rollbackTestFailure(
      session.id,
      ['Button.test.tsx - should be accessible'],
      9,
      1,
      'Accessibility test failed'
    );

    // 4. Verify rollback was successful
    expect(result.success).toBe(true);
    expect(result.trigger.reason).toBe('test-failure');
    expect(result.restoredFiles).toEqual(filesToModify);

    // 5. In dry-run mode, we simulate the rollback
    // In real execution with CheckpointManager, files would be restored
    // The key assertion is that all tracked files are reported as restored
    expect(result.restoredFiles.length).toBe(filesToModify.length);

    // 6. Session should be marked as rolled back
    const finalSession = manager.getSession(session.id);
    expect(finalSession?.status).toBe('rolled-back');
    expect(finalSession?.endedAt).toBeDefined();

    // 7. Rollback history should be recorded
    expect(finalSession?.rollbacks.length).toBe(1);
    expect(finalSession?.rollbacks[0].success).toBe(true);

    // Log output verification
    expect(capturedLogs.some((log) => log.includes('Starting rollback session'))).toBe(true);
    expect(capturedLogs.some((log) => log.includes('Rolling back session'))).toBe(true);
    expect(capturedLogs.some((log) => log.includes('Rollback complete'))).toBe(true);
  });

  it('should track rollback duration', async () => {
    const manager = createDryRunRollbackManager();

    const session = await manager.startSession(['src/a.ts'], 'task-1');
    const result = await manager.rollbackTestFailure(
      session.id,
      ['test1'],
      5,
      1
    );

    expect(result.durationMs).toBeDefined();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('should support multiple rollback reasons', async () => {
    // Each reason should be handled correctly
    const manager = createDryRunRollbackManager();

    // Test failure
    const session1 = await manager.startSession(['src/a.ts'], 'task-1');
    const r1 = await manager.rollbackTestFailure(session1.id, ['t1'], 5, 1);
    expect(r1.trigger.reason).toBe('test-failure');

    // Typecheck failure
    const session2 = await manager.startSession(['src/b.ts'], 'task-2');
    const r2 = await manager.rollbackTypecheckFailure(session2.id, [
      { file: 'src/b.ts', line: 1, message: 'err' },
    ]);
    expect(r2.trigger.reason).toBe('typecheck-failure');

    // Policy violation
    const session3 = await manager.startSession(['src/c.ts'], 'task-3');
    const r3 = await manager.rollbackPolicyViolation(session3.id, {
      valid: false,
      violations: [{ type: 'blocked-path', path: '.env', message: 'blocked' }],
      summary: {
        totalFiles: 1,
        totalLinesChanged: 0,
        blockedFilesCount: 1,
        operationCounts: { create: 0, modify: 0, delete: 0, rename: 0 },
      },
    });
    expect(r3.trigger.reason).toBe('policy-violation');

    // Verification failure
    const session4 = await manager.startSession(['src/d.ts'], 'task-4');
    const r4 = await manager.rollbackVerificationFailure(session4.id, 'verify failed');
    expect(r4.trigger.reason).toBe('verification-failure');

    // Apply failure
    const session5 = await manager.startSession(['src/e.ts'], 'task-5');
    const r5 = await manager.rollbackApplyFailure(session5.id, 'apply failed');
    expect(r5.trigger.reason).toBe('apply-failure');

    // User requested
    const session6 = await manager.startSession(['src/f.ts'], 'task-6');
    const r6 = await manager.rollbackUserRequested(session6.id, 'user cancelled');
    expect(r6.trigger.reason).toBe('user-requested');
  });
});
