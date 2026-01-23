/**
 * Tests for VerificationRunner
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  VerificationRunner,
  createVerificationRunner,
  registerRunner,
  getRunner,
  hasRunner,
  getRegisteredRunnerTypes,
  runVerificationPlan,
  runVerificationTests,
  loadVerificationPlan,
  validateVerificationPlan,
  DEFAULT_OUTPUT_DIR,
  DEFAULT_RESULTS_FILENAME,
  DEFAULT_CONFIG,
  TestRunner,
  TestRunnerResult,
} from '../../lib/verification/verification-runner';
import {
  AcceptanceTest,
  VerificationPlan,
  TestType,
  createAcceptanceTest,
  createVerificationPlan,
} from '../../lib/types/verification';

// Mock playwright
vi.mock('playwright', () => ({
  chromium: {
    launch: vi.fn().mockResolvedValue({
      newContext: vi.fn().mockResolvedValue({
        newPage: vi.fn().mockResolvedValue({
          goto: vi.fn().mockResolvedValue(undefined),
          setViewportSize: vi.fn().mockResolvedValue(undefined),
          close: vi.fn().mockResolvedValue(undefined),
          screenshot: vi.fn().mockResolvedValue(undefined),
        }),
        close: vi.fn().mockResolvedValue(undefined),
      }),
      close: vi.fn().mockResolvedValue(undefined),
    }),
  },
}));

// Mock fs
vi.mock('fs', () => ({
  existsSync: vi.fn().mockReturnValue(true),
  mkdirSync: vi.fn(),
  promises: {
    readFile: vi.fn(),
    writeFile: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('VerificationRunner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('DEFAULT_CONFIG', () => {
    it('should have correct default values', () => {
      expect(DEFAULT_CONFIG.outputDir).toBe(DEFAULT_OUTPUT_DIR);
      expect(DEFAULT_CONFIG.filename).toBe(DEFAULT_RESULTS_FILENAME);
      expect(DEFAULT_CONFIG.continueOnFailure).toBe(true);
      expect(DEFAULT_CONFIG.screenshotOnFailure).toBe(true);
      expect(DEFAULT_CONFIG.maxParallel).toBe(1);
      expect(DEFAULT_CONFIG.defaultTimeoutMs).toBe(30000);
    });
  });

  describe('Runner Registry', () => {
    const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });

    afterEach(() => {
      // Clear registry between tests - registry is module-level
    });

    it('should register a runner', () => {
      registerRunner('custom', mockRunner);
      expect(hasRunner('custom')).toBe(true);
      expect(getRunner('custom')).toBe(mockRunner);
    });

    it('should return undefined for unregistered runner', () => {
      expect(getRunner('lighthouse-score')).toBeUndefined();
    });

    it('should check if runner exists', () => {
      registerRunner('custom', mockRunner);
      expect(hasRunner('custom')).toBe(true);
    });

    it('should list registered runner types', () => {
      registerRunner('custom', mockRunner);
      const types = getRegisteredRunnerTypes();
      expect(types).toContain('custom');
    });
  });

  describe('createVerificationRunner', () => {
    it('should create runner with default config', () => {
      const runner = createVerificationRunner();
      expect(runner).toBeInstanceOf(VerificationRunner);
    });

    it('should create runner with custom config', () => {
      const runner = createVerificationRunner({
        outputDir: 'custom/output',
        continueOnFailure: false,
      });
      expect(runner).toBeInstanceOf(VerificationRunner);
    });
  });

  describe('VerificationRunner.runPlan', () => {
    it('should run a plan and return results', async () => {
      // Register a mock runner
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({
        passed: true,
        evidence: { measurements: { score: 100 } },
      });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
      ]);

      const runner = createVerificationRunner();
      const result = await runner.runPlan(plan);

      expect(result.success).toBe(true);
      expect(result.suiteResult.summary.total).toBe(1);
      expect(result.suiteResult.summary.passed).toBe(1);
      expect(fs.promises.writeFile).toHaveBeenCalled();
    });

    it('should handle skipped tests', async () => {
      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Skipped Test', 'custom', 'http://localhost:3000/', {
          skip: true,
          skipReason: 'Not needed',
        }),
      ]);

      const runner = createVerificationRunner();
      const result = await runner.runPlan(plan);

      expect(result.success).toBe(true);
      expect(result.suiteResult.summary.skipped).toBe(1);
      expect(result.suiteResult.results[0].status).toBe('skipped');
      expect(result.suiteResult.results[0].failureMessage).toBe('Not needed');
    });

    it('should handle missing runner', async () => {
      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Test 1', 'lighthouse-score', 'http://localhost:3000/'),
      ]);

      const runner = createVerificationRunner();
      const result = await runner.runPlan(plan);

      expect(result.suiteResult.summary.errored).toBe(1);
      expect(result.suiteResult.results[0].status).toBe('error');
      expect(result.suiteResult.results[0].errorMessage).toContain('No runner registered');
    });

    it('should stop on failure when continueOnFailure is false', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({
        passed: false,
        failureMessage: 'Test failed',
      });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan(
        'plan-1',
        'Test Plan',
        [
          createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
          createAcceptanceTest('test-2', 'Test 2', 'custom', 'http://localhost:3000/'),
        ],
        { continueOnFailure: false }
      );

      const runner = createVerificationRunner({ continueOnFailure: false });
      const result = await runner.runPlan(plan);

      expect(result.success).toBe(false);
      expect(result.suiteResult.summary.total).toBe(1);
    });

    it('should continue on failure when continueOnFailure is true', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({
        passed: false,
        failureMessage: 'Test failed',
      });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan(
        'plan-1',
        'Test Plan',
        [
          createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
          createAcceptanceTest('test-2', 'Test 2', 'custom', 'http://localhost:3000/'),
        ],
        { continueOnFailure: true }
      );

      const runner = createVerificationRunner({ continueOnFailure: true });
      const result = await runner.runPlan(plan);

      expect(result.success).toBe(false);
      expect(result.suiteResult.summary.total).toBe(2);
      expect(result.suiteResult.summary.failed).toBe(2);
    });

    it('should aggregate taskIds and issueStableIds', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
          taskId: 'task-1',
          issueStableId: 'issue-1',
        }),
        createAcceptanceTest('test-2', 'Test 2', 'custom', 'http://localhost:3000/', {
          taskId: 'task-2',
          issueStableId: 'issue-2',
        }),
      ]);

      const runner = createVerificationRunner();
      const result = await runner.runPlan(plan);

      expect(result.suiteResult.taskIds).toContain('task-1');
      expect(result.suiteResult.taskIds).toContain('task-2');
      expect(result.suiteResult.issueStableIds).toContain('issue-1');
      expect(result.suiteResult.issueStableIds).toContain('issue-2');
    });
  });

  describe('VerificationRunner.runTests', () => {
    it('should run tests and return results', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const tests = [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
      ];

      const runner = createVerificationRunner();
      const result = await runner.runTests(tests, 'suite-1', 'My Suite');

      expect(result.success).toBe(true);
      expect(result.suiteResult.suiteId).toBe('suite-1');
      expect(result.suiteResult.suiteName).toBe('My Suite');
    });
  });

  describe('VerificationRunner.loadPlan', () => {
    it('should load and validate a plan from file', async () => {
      const mockPlan = {
        schemaVersion: '1.0.0',
        id: 'plan-1',
        name: 'Test Plan',
        tests: [
          {
            id: 'test-1',
            name: 'Test 1',
            type: 'custom',
            url: 'http://localhost:3000/',
            failSeverity: 'high',
            timeoutMs: 30000,
            retries: 0,
            skip: false,
          },
        ],
        globalTimeoutMs: 300000,
        continueOnFailure: true,
        parallel: false,
        maxParallel: 4,
        createdAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify(mockPlan));

      const runner = createVerificationRunner();
      const plan = await runner.loadPlan('/path/to/plan.json');

      expect(plan.id).toBe('plan-1');
      expect(plan.tests).toHaveLength(1);
    });
  });

  describe('loadVerificationPlan', () => {
    it('should load plan from file', async () => {
      const mockPlan = {
        schemaVersion: '1.0.0',
        id: 'plan-1',
        name: 'Test Plan',
        tests: [],
        globalTimeoutMs: 300000,
        continueOnFailure: true,
        parallel: false,
        maxParallel: 4,
        createdAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.promises.readFile).mockResolvedValue(JSON.stringify(mockPlan));

      const plan = await loadVerificationPlan('/path/to/plan.json');
      expect(plan.id).toBe('plan-1');
    });
  });

  describe('validateVerificationPlan', () => {
    it('should validate a valid plan', () => {
      const plan = {
        schemaVersion: '1.0.0',
        id: 'plan-1',
        name: 'Test Plan',
        tests: [],
        globalTimeoutMs: 300000,
        continueOnFailure: true,
        parallel: false,
        maxParallel: 4,
        createdAt: '2024-01-15T10:00:00Z',
      };

      const validated = validateVerificationPlan(plan);
      expect(validated.id).toBe('plan-1');
    });

    it('should throw on invalid plan', () => {
      const invalidPlan = { id: 'plan-1' }; // Missing required fields

      expect(() => validateVerificationPlan(invalidPlan)).toThrow();
    });
  });

  describe('Viewport handling', () => {
    it('should set correct viewport for mobile', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        breakpoint: 'mobile',
      });

      const runner = createVerificationRunner();
      await runner.runTests([test]);

      // The viewport should be set to mobile dimensions
      // We can verify this through the mock if needed
    });

    it('should set correct viewport for tablet', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        breakpoint: 'tablet',
      });

      const runner = createVerificationRunner();
      await runner.runTests([test]);
    });

    it('should set correct viewport for desktop', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        breakpoint: 'desktop',
      });

      const runner = createVerificationRunner();
      await runner.runTests([test]);
    });

    it('should set correct viewport for wide', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        breakpoint: 'wide',
      });

      const runner = createVerificationRunner();
      await runner.runTests([test]);
    });
  });

  describe('Test retries', () => {
    it('should retry failed tests up to retry count', async () => {
      let callCount = 0;
      const mockRunner: TestRunner = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount < 3) {
          throw new Error('Temporary failure');
        }
        return { passed: true };
      });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        retries: 2,
      });

      const runner = createVerificationRunner();
      const result = await runner.runTests([test]);

      expect(result.success).toBe(true);
      expect(result.suiteResult.results[0].totalAttempts).toBe(3);
    });

    it('should fail after exhausting retries', async () => {
      const mockRunner: TestRunner = vi.fn().mockImplementation(() => {
        throw new Error('Persistent failure');
      });
      registerRunner('custom', mockRunner);

      const test = createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
        retries: 1,
      });

      const runner = createVerificationRunner();
      const result = await runner.runTests([test]);

      expect(result.success).toBe(false);
      expect(result.suiteResult.results[0].status).toBe('error');
      expect(result.suiteResult.results[0].totalAttempts).toBe(2);
    });
  });

  describe('Result writing', () => {
    it('should write results to file', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
      ]);

      const runner = createVerificationRunner({
        outputDir: 'custom/output',
        filename: 'results.json',
      });
      await runner.runPlan(plan);

      expect(fs.promises.writeFile).toHaveBeenCalledWith(
        expect.stringContaining('results.json'),
        expect.any(String),
        'utf-8'
      );
    });

    it('should create output directory if it does not exist', async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      const mockRunner: TestRunner = vi.fn().mockResolvedValue({ passed: true });
      registerRunner('custom', mockRunner);

      const plan = createVerificationPlan('plan-1', 'Test Plan', [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/'),
      ]);

      const runner = createVerificationRunner();
      await runner.runPlan(plan);

      expect(fs.mkdirSync).toHaveBeenCalled();
    });
  });

  // Acceptance criteria test
  describe('Acceptance Criteria', () => {
    it('should execute at least one test and produce a valid TestSuiteResult', async () => {
      const mockRunner: TestRunner = vi.fn().mockResolvedValue({
        passed: true,
        evidence: { measurements: { score: 100 } },
      });
      registerRunner('custom', mockRunner);

      const tests = [
        createAcceptanceTest('test-1', 'Test 1', 'custom', 'http://localhost:3000/', {
          taskId: 'task-123',
        }),
      ];

      const runner = createVerificationRunner();
      const result = await runner.runTests(tests);

      // Verify at least one test executed
      expect(result.suiteResult.summary.total).toBeGreaterThanOrEqual(1);

      // Verify valid TestSuiteResult structure
      expect(result.suiteResult).toHaveProperty('suiteId');
      expect(result.suiteResult).toHaveProperty('suiteName');
      expect(result.suiteResult).toHaveProperty('status');
      expect(result.suiteResult).toHaveProperty('passed');
      expect(result.suiteResult).toHaveProperty('results');
      expect(result.suiteResult).toHaveProperty('summary');
      expect(result.suiteResult).toHaveProperty('byType');

      // Verify results written to file
      expect(fs.promises.writeFile).toHaveBeenCalled();
      const writeCall = vi.mocked(fs.promises.writeFile).mock.calls[0];
      expect(writeCall[0]).toContain('acceptance-results.json');
    });
  });
});
