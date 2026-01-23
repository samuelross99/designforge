/**
 * Tests for DesignForge Fix Executor
 */

import { describe, it, expect, vi } from 'vitest';
import {
  FixExecutor,
  createFixExecutor,
  createDryRunFixExecutor,
  createLiveFixExecutor,
  createVerificationResult,
  createPassingVerification,
  createFailingVerification,
  ExecutionPhaseSchema,
  VerificationResultSchema,
  FixExecutionResultSchema,
  VerifierFunction,
  ApplierFunction,
} from '../../lib/autofix/fix-executor';
import {
  createAutoFixTask,
  createChangeSet,
  createFileChange,
  SafetyPolicy,
} from '../../lib/types/autofix';
import { DEFAULT_SAFETY_POLICY } from '../../lib/autofix/safety-policy';

describe('ExecutionPhaseSchema', () => {
  it('should validate all execution phases', () => {
    const phases = [
      'init',
      'validating',
      'checkpoint',
      'applying',
      'verifying',
      'committing',
      'rolling-back',
      'completed',
      'failed',
    ];

    phases.forEach((phase) => {
      expect(ExecutionPhaseSchema.safeParse(phase).success).toBe(true);
    });
  });

  it('should reject invalid phases', () => {
    expect(ExecutionPhaseSchema.safeParse('unknown').success).toBe(false);
  });
});

describe('VerificationResultSchema', () => {
  it('should validate passing verification result', () => {
    const result = {
      passed: true,
      message: 'All tests passed',
      failedTests: [],
    };

    const parsed = VerificationResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });

  it('should validate failing verification result', () => {
    const result = {
      passed: false,
      message: '2 tests failed',
      failedTests: ['test1', 'test2'],
      durationMs: 1500,
    };

    const parsed = VerificationResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });
});

describe('FixExecutionResultSchema', () => {
  it('should validate successful execution result', () => {
    const task = createAutoFixTask('task-1', 'issue-001');
    task.changeSet = createChangeSet('cs-1', {
      changes: [createFileChange('src/Button.tsx', 'modify')],
    });
    task.status = 'completed';

    const result = {
      success: true,
      task,
      phase: 'completed',
      dryRun: true,
      durationMs: 500,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    const parsed = FixExecutionResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });

  it('should validate failed execution result', () => {
    const task = createAutoFixTask('task-1', 'issue-001');
    task.status = 'failed';
    task.errorMessage = 'Policy validation failed';

    const result = {
      success: false,
      task,
      phase: 'failed',
      error: 'Policy validation failed',
      dryRun: true,
      durationMs: 100,
      startedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };

    const parsed = FixExecutionResultSchema.safeParse(result);
    expect(parsed.success).toBe(true);
  });
});

describe('FixExecutor', () => {
  describe('constructor', () => {
    it('should create executor with default options', () => {
      const executor = new FixExecutor();
      expect(executor.isDryRun()).toBe(true);
    });

    it('should create executor with custom policy', () => {
      const customPolicy: SafetyPolicy = {
        ...DEFAULT_SAFETY_POLICY,
        maxFilesPerTask: 5,
      };

      const executor = new FixExecutor({ policy: customPolicy });
      expect(executor.getPolicy().maxFilesPerTask).toBe(5);
    });

    it('should create executor with dry-run disabled', () => {
      const executor = new FixExecutor({ dryRun: false });
      expect(executor.isDryRun()).toBe(false);
    });
  });

  describe('execute - policy validation', () => {
    it('should reject task with no change set', async () => {
      const executor = createDryRunFixExecutor();
      const task = createAutoFixTask('task-1', 'issue-001');
      // No changeSet

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.success).toBe(false);
      expect(result.error).toContain('no change set');
      expect(result.task.status).toBe('failed');
    });

    it('should reject task that violates policy (blocked path)', async () => {
      const executor = createDryRunFixExecutor();
      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('node_modules/something.js', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.success).toBe(false);
      expect(result.phase).toBe('failed');
      expect(result.policyValidation?.valid).toBe(false);
      expect(result.policyValidation?.violations.length).toBeGreaterThan(0);
      expect(result.task.status).toBe('failed');
    });

    it('should reject task that exceeds max files', async () => {
      const executor = createDryRunFixExecutor({
        policy: { ...DEFAULT_SAFETY_POLICY, maxFilesPerTask: 2 },
      });

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [
          createFileChange('src/a.tsx', 'modify'),
          createFileChange('src/b.tsx', 'modify'),
          createFileChange('src/c.tsx', 'modify'),
        ],
      });

      const result = await executor.execute(task, 'style', 'Fix spacing');

      expect(result.success).toBe(false);
      expect(result.policyValidation?.valid).toBe(false);
      expect(
        result.policyValidation?.violations.some((v) =>
          v.type === 'max-files-exceeded'
        )
      ).toBe(true);
    });

    it('should accept task that passes policy', async () => {
      const executor = createDryRunFixExecutor();
      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify', { linesAdded: 5 })],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.policyValidation?.valid).toBe(true);
      // In dry-run mode, the rest should succeed with defaults
      expect(result.success).toBe(true);
    });
  });

  describe('execute - verification', () => {
    it('should rollback when verification fails', async () => {
      const mockVerifier: VerifierFunction = async () => ({
        passed: false,
        message: 'TypeScript compilation failed',
        failedTests: ['tsc-check'],
        durationMs: 200,
      });

      const executor = createDryRunFixExecutor({
        verifier: mockVerifier,
      });

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.success).toBe(false);
      expect(result.verification?.passed).toBe(false);
      expect(result.verification?.failedTests).toContain('tsc-check');
      expect(result.task.status).toBe('rolled-back');
      expect(result.rollbackResult).toBeDefined();
    });

    it('should proceed when verification passes', async () => {
      const mockVerifier: VerifierFunction = async () => ({
        passed: true,
        message: 'All checks passed',
        failedTests: [],
        durationMs: 150,
      });

      const executor = createDryRunFixExecutor({
        verifier: mockVerifier,
      });

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.success).toBe(true);
      expect(result.verification?.passed).toBe(true);
      expect(result.task.status).toBe('completed');
    });

    it('should skip verification when skipVerification is true', async () => {
      const mockVerifier = vi.fn();

      const executor = createDryRunFixExecutor({
        verifier: mockVerifier,
        skipVerification: true,
      });

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(mockVerifier).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.verification?.message).toBe('Verification skipped');
    });
  });

  describe('execute - apply phase', () => {
    it('should rollback when apply fails', async () => {
      const mockApplier: ApplierFunction = async () => ({
        success: false,
        error: 'Permission denied writing file',
        appliedFiles: [],
      });

      const executor = createDryRunFixExecutor({
        applier: mockApplier,
      });

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Permission denied');
      expect(result.task.status).toBe('rolled-back');
      expect(result.rollbackResult).toBeDefined();
    });
  });

  describe('execute - full flow', () => {
    it('should complete full successful flow', async () => {
      const mockLogger = vi.fn();

      const executor = new FixExecutor({
        dryRun: true,
        logger: mockLogger,
        verifier: async () => createPassingVerification('All tests passed'),
        applier: async (changeSet) => ({
          success: true,
          appliedFiles: changeSet.changes.map((c) => c.path),
        }),
      });

      const task = createAutoFixTask('task-1', 'a11y-contrast-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [
          createFileChange('src/components/Button.tsx', 'modify', { linesAdded: 10 }),
          createFileChange('src/styles/theme.css', 'modify', { linesAdded: 5 }),
        ],
      });

      const result = await executor.execute(task, 'contrast', 'Fix contrast ratio');

      expect(result.success).toBe(true);
      expect(result.phase).toBe('completed');
      expect(result.task.status).toBe('completed');
      expect(result.policyValidation?.valid).toBe(true);
      expect(result.verification?.passed).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);

      // Logger should have been called for each phase
      expect(mockLogger).toHaveBeenCalled();
    });

    it('should track timing information', async () => {
      const executor = createDryRunFixExecutor();

      const task = createAutoFixTask('task-1', 'issue-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await executor.execute(task, 'accessibility', 'Fix issue');

      expect(result.startedAt).toBeDefined();
      expect(result.completedAt).toBeDefined();
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
      expect(result.task.timing?.startedAt).toBeDefined();
      expect(result.task.timing?.completedAt).toBeDefined();
    });
  });

  describe('executeAll', () => {
    it('should execute multiple tasks', async () => {
      const executor = createDryRunFixExecutor();

      const tasks = [
        createAutoFixTask('task-1', 'issue-001'),
        createAutoFixTask('task-2', 'issue-002'),
      ];

      tasks.forEach((task) => {
        task.changeSet = createChangeSet(`cs-${task.id}`, {
          changes: [createFileChange(`src/${task.id}.tsx`, 'modify')],
        });
      });

      const results = await executor.executeAll(
        tasks,
        'accessibility',
        (task) => `Fix ${task.issueStableId}`
      );

      expect(results).toHaveLength(2);
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(true);
    });

    it('should stop on first failure', async () => {
      const executor = createDryRunFixExecutor({
        verifier: async (task) => {
          if (task.id === 'task-2') {
            return createFailingVerification('Test failed', ['test-1']);
          }
          return createPassingVerification();
        },
      });

      const tasks = [
        createAutoFixTask('task-1', 'issue-001'),
        createAutoFixTask('task-2', 'issue-002'),
        createAutoFixTask('task-3', 'issue-003'),
      ];

      tasks.forEach((task) => {
        task.changeSet = createChangeSet(`cs-${task.id}`, {
          changes: [createFileChange(`src/${task.id}.tsx`, 'modify')],
        });
      });

      const results = await executor.executeAll(
        tasks,
        'accessibility',
        (task) => `Fix ${task.issueStableId}`
      );

      expect(results).toHaveLength(2); // Stopped after task-2 failed
      expect(results[0].success).toBe(true);
      expect(results[1].success).toBe(false);
    });
  });

  describe('isDryRun', () => {
    it('should return true for dry-run executor', () => {
      const executor = createDryRunFixExecutor();
      expect(executor.isDryRun()).toBe(true);
    });

    it('should return false for live executor', () => {
      const executor = createLiveFixExecutor();
      expect(executor.isDryRun()).toBe(false);
    });
  });

  describe('getPolicy', () => {
    it('should return current policy', () => {
      const customPolicy: SafetyPolicy = {
        ...DEFAULT_SAFETY_POLICY,
        maxFilesPerTask: 3,
        maxLinesPerTask: 100,
      };

      const executor = createFixExecutor({ policy: customPolicy });
      const policy = executor.getPolicy();

      expect(policy.maxFilesPerTask).toBe(3);
      expect(policy.maxLinesPerTask).toBe(100);
    });
  });
});

describe('Factory Functions', () => {
  describe('createFixExecutor', () => {
    it('should create executor with default options', () => {
      const executor = createFixExecutor();
      expect(executor.isDryRun()).toBe(true);
    });
  });

  describe('createDryRunFixExecutor', () => {
    it('should create executor in dry-run mode', () => {
      const executor = createDryRunFixExecutor();
      expect(executor.isDryRun()).toBe(true);
    });
  });

  describe('createLiveFixExecutor', () => {
    it('should create executor in live mode', () => {
      const executor = createLiveFixExecutor();
      expect(executor.isDryRun()).toBe(false);
    });
  });
});

describe('Helper Functions', () => {
  describe('createVerificationResult', () => {
    it('should create passing verification result', () => {
      const result = createVerificationResult(true, 'Tests passed', []);
      expect(result.passed).toBe(true);
      expect(result.message).toBe('Tests passed');
      expect(result.failedTests).toEqual([]);
    });

    it('should create failing verification result', () => {
      const result = createVerificationResult(false, 'Tests failed', ['test-1', 'test-2']);
      expect(result.passed).toBe(false);
      expect(result.message).toBe('Tests failed');
      expect(result.failedTests).toEqual(['test-1', 'test-2']);
    });
  });

  describe('createPassingVerification', () => {
    it('should create passing verification with default message', () => {
      const result = createPassingVerification();
      expect(result.passed).toBe(true);
      expect(result.message).toBe('All tests passed');
      expect(result.failedTests).toEqual([]);
    });

    it('should create passing verification with custom message', () => {
      const result = createPassingVerification('Custom success message');
      expect(result.passed).toBe(true);
      expect(result.message).toBe('Custom success message');
    });
  });

  describe('createFailingVerification', () => {
    it('should create failing verification', () => {
      const result = createFailingVerification('TypeScript errors', ['tsc-check']);
      expect(result.passed).toBe(false);
      expect(result.message).toBe('TypeScript errors');
      expect(result.failedTests).toEqual(['tsc-check']);
    });
  });
});

describe('Acceptance Criteria', () => {
  it('should refuse to proceed when tests fail and restore checkpoint', async () => {
    // Story acceptance criteria:
    // "Executor refuses to proceed when tests fail and restores checkpoint."

    const applierCalled = vi.fn();
    const verifierCalled = vi.fn();

    const mockApplier: ApplierFunction = async (changeSet) => {
      applierCalled();
      return {
        success: true,
        appliedFiles: changeSet.changes.map((c) => c.path),
      };
    };

    const mockVerifier: VerifierFunction = async () => {
      verifierCalled();
      return {
        passed: false,
        message: 'TypeScript compilation failed with 3 errors',
        failedTests: ['tsc-check', 'lint-check', 'unit-tests'],
        durationMs: 500,
      };
    };

    const executor = createDryRunFixExecutor({
      applier: mockApplier,
      verifier: mockVerifier,
    });

    const task = createAutoFixTask('fix-task', 'a11y-contrast-001');
    task.changeSet = createChangeSet('change-1', {
      changes: [
        createFileChange('src/components/Card.tsx', 'modify', { linesAdded: 10 }),
        createFileChange('src/styles/theme.css', 'modify', { linesAdded: 5 }),
      ],
    });

    const result = await executor.execute(task, 'contrast', 'Fix contrast ratio');

    // Verify the flow
    expect(applierCalled).toHaveBeenCalled(); // Changes were applied
    expect(verifierCalled).toHaveBeenCalled(); // Verification was run

    // Key acceptance criteria: execution failed
    expect(result.success).toBe(false);

    // Key acceptance criteria: verification shows failure
    expect(result.verification?.passed).toBe(false);
    expect(result.verification?.failedTests).toContain('tsc-check');

    // Key acceptance criteria: rollback was performed
    expect(result.rollbackResult).toBeDefined();
    expect(result.rollbackResult?.success).toBe(true);

    // Task status reflects rolled-back state
    expect(result.task.status).toBe('rolled-back');

    // Error message is informative
    expect(result.error).toContain('Verification failed');
  });

  it('should flow: validate → checkpoint → apply → verify → commit/rollback', async () => {
    // Story acceptance criteria:
    // "Flow: validate against safety policy → checkpoint → apply edits →
    //  run verification tests → commit if pass → rollback if fail."

    const executionOrder: string[] = [];

    const mockApplier: ApplierFunction = async (changeSet) => {
      executionOrder.push('apply');
      return {
        success: true,
        appliedFiles: changeSet.changes.map((c) => c.path),
      };
    };

    const mockVerifier: VerifierFunction = async () => {
      executionOrder.push('verify');
      return createPassingVerification('All tests passed');
    };

    const mockLogger = (message: string) => {
      if (message.includes('Phase: Validating')) executionOrder.push('validate');
      if (message.includes('Phase: Creating checkpoint')) executionOrder.push('checkpoint');
      if (message.includes('Phase: Committing')) executionOrder.push('commit');
    };

    const executor = new FixExecutor({
      dryRun: true,
      logger: mockLogger,
      applier: mockApplier,
      verifier: mockVerifier,
    });

    const task = createAutoFixTask('task-1', 'issue-001');
    task.changeSet = createChangeSet('cs-1', {
      changes: [createFileChange('src/Button.tsx', 'modify')],
    });

    const result = await executor.execute(task, 'accessibility', 'Fix issue');

    // Verify execution order follows the documented flow
    expect(executionOrder).toEqual([
      'validate',
      'checkpoint',
      'apply',
      'verify',
      'commit',
    ]);

    // Successful completion
    expect(result.success).toBe(true);
    expect(result.phase).toBe('completed');
  });
});
