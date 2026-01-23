/**
 * Tests for DesignForge Verification Types
 */

import { describe, it, expect } from 'vitest';
import {
  TestTypeSchema,
  TestStatusSchema,
  AxeTestConfigSchema,
  ContrastTestConfigSchema,
  TouchTargetTestConfigSchema,
  VisualDiffTestConfigSchema,
  ConsoleCleanTestConfigSchema,
  LighthouseTestConfigSchema,
  SeoTestConfigSchema,
  HeadingTestConfigSchema,
  CustomTestConfigSchema,
  AcceptanceTestSchema,
  TestEvidenceSchema,
  TestResultSchema,
  TestSuiteSummarySchema,
  TestTypeCountsSchema,
  TestSuiteResultSchema,
  VerificationPlanSchema,
  createEmptyTestSuiteSummary,
  createEmptyTestTypeCounts,
  createTestResult,
  createTestSuiteResult,
  createAcceptanceTest,
  createVerificationPlan,
  type AcceptanceTest,
  type TestResult,
  type TestSuiteResult,
  type VerificationPlan,
  type TestType,
  type TestStatus,
} from '../../lib/types/verification';

// =============================================================================
// Test Type Schema Tests
// =============================================================================

describe('TestTypeSchema', () => {
  it('should accept valid test types', () => {
    const validTypes: TestType[] = [
      'axe',
      'contrast',
      'touch-target',
      'visual-diff',
      'console-clean',
      'lighthouse-score',
      'heading-hierarchy',
      'seo',
      'custom',
    ];

    for (const type of validTypes) {
      expect(TestTypeSchema.parse(type)).toBe(type);
    }
  });

  it('should reject invalid test types', () => {
    expect(() => TestTypeSchema.parse('invalid')).toThrow();
    expect(() => TestTypeSchema.parse('')).toThrow();
  });
});

describe('TestStatusSchema', () => {
  it('should accept valid statuses', () => {
    const validStatuses: TestStatus[] = ['passed', 'failed', 'skipped', 'error'];

    for (const status of validStatuses) {
      expect(TestStatusSchema.parse(status)).toBe(status);
    }
  });

  it('should reject invalid statuses', () => {
    expect(() => TestStatusSchema.parse('pending')).toThrow();
  });
});

// =============================================================================
// Test Config Schema Tests
// =============================================================================

describe('AxeTestConfigSchema', () => {
  it('should parse valid config', () => {
    const config = {
      include: ['.main-content'],
      exclude: ['.skip-a11y'],
      rules: ['color-contrast'],
      disabledRules: ['region'],
      standard: 'wcag2aa',
      expectedViolations: 0,
    };

    const result = AxeTestConfigSchema.parse(config);
    expect(result.include).toEqual(['.main-content']);
    expect(result.expectedViolations).toBe(0);
  });

  it('should accept empty config', () => {
    expect(() => AxeTestConfigSchema.parse({})).not.toThrow();
  });
});

describe('ContrastTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = ContrastTestConfigSchema.parse({});
    expect(result.minRatioNormal).toBe(4.5);
    expect(result.minRatioLarge).toBe(3);
    expect(result.largeTextThreshold).toBe(18);
  });

  it('should accept custom values', () => {
    const result = ContrastTestConfigSchema.parse({
      minRatioNormal: 7,
      selectors: ['.text-content'],
    });
    expect(result.minRatioNormal).toBe(7);
    expect(result.selectors).toEqual(['.text-content']);
  });
});

describe('TouchTargetTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = TouchTargetTestConfigSchema.parse({});
    expect(result.minWidth).toBe(44);
    expect(result.minHeight).toBe(44);
    expect(result.checkOverlap).toBe(true);
  });
});

describe('VisualDiffTestConfigSchema', () => {
  it('should require baselinePath', () => {
    expect(() => VisualDiffTestConfigSchema.parse({})).toThrow();
  });

  it('should parse valid config', () => {
    const result = VisualDiffTestConfigSchema.parse({
      baselinePath: 'baseline/home.png',
      maxDiffScore: 0.01,
    });
    expect(result.baselinePath).toBe('baseline/home.png');
    expect(result.maxDiffScore).toBe(0.01);
  });

  it('should apply defaults', () => {
    const result = VisualDiffTestConfigSchema.parse({
      baselinePath: 'baseline/home.png',
    });
    expect(result.maxDiffScore).toBe(0);
    expect(result.pixelThreshold).toBe(0.1);
    expect(result.ignoreAntialiasing).toBe(true);
  });
});

describe('ConsoleCleanTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = ConsoleCleanTestConfigSchema.parse({});
    expect(result.allowWarnings).toBe(false);
    expect(result.maxWarnings).toBe(0);
    expect(result.allowInfo).toBe(true);
  });
});

describe('LighthouseTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = LighthouseTestConfigSchema.parse({});
    expect(result.device).toBe('mobile');
    expect(result.throttling).toBe('simulated');
  });

  it('should accept score thresholds', () => {
    const result = LighthouseTestConfigSchema.parse({
      minPerformance: 90,
      minAccessibility: 100,
    });
    expect(result.minPerformance).toBe(90);
    expect(result.minAccessibility).toBe(100);
  });
});

describe('SeoTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = SeoTestConfigSchema.parse({});
    expect(result.checkTitle).toBe(true);
    expect(result.checkDescription).toBe(true);
    expect(result.minTitleLength).toBe(10);
    expect(result.maxTitleLength).toBe(60);
  });
});

describe('HeadingTestConfigSchema', () => {
  it('should apply defaults', () => {
    const result = HeadingTestConfigSchema.parse({});
    expect(result.requireSingleH1).toBe(true);
    expect(result.checkSkippedLevels).toBe(true);
    expect(result.checkEmptyHeadings).toBe(true);
  });
});

describe('CustomTestConfigSchema', () => {
  it('should require assertionName', () => {
    expect(() => CustomTestConfigSchema.parse({})).toThrow();
  });

  it('should parse valid config', () => {
    const result = CustomTestConfigSchema.parse({
      selector: '.hero',
      expectedCount: 1,
      assertionName: 'hero-exists',
      params: { visible: true },
    });
    expect(result.assertionName).toBe('hero-exists');
    expect(result.expectedCount).toBe(1);
  });
});

// =============================================================================
// Acceptance Test Schema Tests
// =============================================================================

describe('AcceptanceTestSchema', () => {
  it('should parse minimal valid test', () => {
    const test = {
      id: 'test-1',
      name: 'Home page accessibility',
      type: 'axe',
      url: 'http://localhost:3000/',
    };

    const result = AcceptanceTestSchema.parse(test);
    expect(result.id).toBe('test-1');
    expect(result.type).toBe('axe');
    expect(result.failSeverity).toBe('high');
    expect(result.timeoutMs).toBe(30000);
    expect(result.retries).toBe(0);
    expect(result.skip).toBe(false);
  });

  it('should support task/issue association', () => {
    const test = {
      id: 'test-1',
      name: 'Fix contrast issue',
      type: 'contrast',
      url: 'http://localhost:3000/',
      taskId: 'task-123',
      issueStableId: 'issue-abc',
    };

    const result = AcceptanceTestSchema.parse(test);
    expect(result.taskId).toBe('task-123');
    expect(result.issueStableId).toBe('issue-abc');
  });

  it('should support all test configuration options', () => {
    const test = {
      id: 'test-full',
      name: 'Full test',
      description: 'A comprehensive test',
      type: 'visual-diff',
      url: 'http://localhost:3000/page',
      breakpoint: 'desktop',
      selector: '.main',
      config: { baselinePath: 'baseline.png' },
      taskId: 'task-1',
      issueStableId: 'issue-1',
      failSeverity: 'critical',
      timeoutMs: 60000,
      retries: 2,
      skip: false,
      tags: ['smoke', 'visual'],
      metadata: { priority: 1 },
    };

    const result = AcceptanceTestSchema.parse(test);
    expect(result.breakpoint).toBe('desktop');
    expect(result.failSeverity).toBe('critical');
    expect(result.retries).toBe(2);
    expect(result.tags).toEqual(['smoke', 'visual']);
  });

  it('should support skip reason', () => {
    const test = {
      id: 'test-skip',
      name: 'Skipped test',
      type: 'axe',
      url: 'http://localhost:3000/',
      skip: true,
      skipReason: 'Feature not yet implemented',
    };

    const result = AcceptanceTestSchema.parse(test);
    expect(result.skip).toBe(true);
    expect(result.skipReason).toBe('Feature not yet implemented');
  });

  it('should reject missing required fields', () => {
    expect(() => AcceptanceTestSchema.parse({})).toThrow();
    expect(() => AcceptanceTestSchema.parse({ id: 'test' })).toThrow();
    expect(() => AcceptanceTestSchema.parse({ id: 'test', name: 'Test' })).toThrow();
  });
});

// =============================================================================
// Test Evidence Schema Tests
// =============================================================================

describe('TestEvidenceSchema', () => {
  it('should parse empty evidence', () => {
    expect(() => TestEvidenceSchema.parse({})).not.toThrow();
  });

  it('should parse full evidence', () => {
    const evidence = {
      screenshotPath: 'screenshots/test.png',
      consoleLogPath: 'logs/console.log',
      networkLogPath: 'logs/network.har',
      diffImagePath: 'diff/test-diff.png',
      htmlReportPath: 'reports/test.html',
      jsonReportPath: 'reports/test.json',
      measurements: {
        contrastRatio: 4.5,
        width: 48,
        height: 48,
      },
      elements: ['.btn-primary', '.link'],
      errors: ['Error 1'],
      warnings: ['Warning 1'],
      data: { custom: 'value' },
    };

    const result = TestEvidenceSchema.parse(evidence);
    expect(result.measurements?.contrastRatio).toBe(4.5);
    expect(result.elements).toHaveLength(2);
  });
});

// =============================================================================
// Test Result Schema Tests
// =============================================================================

describe('TestResultSchema', () => {
  it('should parse passed result', () => {
    const result = TestResultSchema.parse({
      testId: 'test-1',
      testName: 'Test 1',
      testType: 'axe',
      status: 'passed',
      passed: true,
      durationMs: 1500,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:01.5Z',
    });

    expect(result.passed).toBe(true);
    expect(result.status).toBe('passed');
  });

  it('should parse failed result with message', () => {
    const result = TestResultSchema.parse({
      testId: 'test-1',
      testName: 'Test 1',
      testType: 'contrast',
      status: 'failed',
      passed: false,
      failureMessage: 'Contrast ratio 3.5 below threshold 4.5',
      durationMs: 500,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:00.5Z',
    });

    expect(result.passed).toBe(false);
    expect(result.failureMessage).toContain('3.5');
  });

  it('should parse error result with stack trace', () => {
    const result = TestResultSchema.parse({
      testId: 'test-1',
      testName: 'Test 1',
      testType: 'custom',
      status: 'error',
      passed: false,
      errorMessage: 'Page not found',
      stackTrace: 'Error: Page not found\n    at...',
      durationMs: 100,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:00.1Z',
    });

    expect(result.status).toBe('error');
    expect(result.errorMessage).toBe('Page not found');
    expect(result.stackTrace).toContain('Error:');
  });

  it('should track retry attempts', () => {
    const result = TestResultSchema.parse({
      testId: 'test-1',
      testName: 'Test 1',
      testType: 'axe',
      status: 'passed',
      passed: true,
      durationMs: 1500,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:01.5Z',
      attemptNumber: 2,
      totalAttempts: 3,
    });

    expect(result.attemptNumber).toBe(2);
    expect(result.totalAttempts).toBe(3);
  });

  it('should include task/issue associations', () => {
    const result = TestResultSchema.parse({
      testId: 'test-1',
      testName: 'Test 1',
      testType: 'axe',
      status: 'passed',
      passed: true,
      durationMs: 1000,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:01Z',
      taskId: 'task-123',
      issueStableId: 'issue-abc',
    });

    expect(result.taskId).toBe('task-123');
    expect(result.issueStableId).toBe('issue-abc');
  });
});

// =============================================================================
// Test Suite Result Schema Tests
// =============================================================================

describe('TestSuiteSummarySchema', () => {
  it('should parse valid summary', () => {
    const summary = {
      total: 10,
      passed: 8,
      failed: 1,
      skipped: 1,
      errored: 0,
      passRate: 0.8,
    };

    const result = TestSuiteSummarySchema.parse(summary);
    expect(result.passRate).toBe(0.8);
  });
});

describe('TestTypeCountsSchema', () => {
  it('should apply defaults', () => {
    const result = TestTypeCountsSchema.parse({});
    expect(result.axe).toBe(0);
    expect(result.contrast).toBe(0);
    expect(result['visual-diff']).toBe(0);
  });
});

describe('TestSuiteResultSchema', () => {
  it('should parse complete suite result', () => {
    const suite = {
      suiteId: 'suite-1',
      suiteName: 'Smoke Tests',
      status: 'passed',
      passed: true,
      results: [],
      summary: {
        total: 5,
        passed: 5,
        failed: 0,
        skipped: 0,
        errored: 0,
        passRate: 1,
      },
      byType: {
        axe: 2,
        contrast: 2,
        'touch-target': 1,
        'visual-diff': 0,
        'console-clean': 0,
        'lighthouse-score': 0,
        'heading-hierarchy': 0,
        seo: 0,
        custom: 0,
      },
      failedTests: [],
      erroredTests: [],
      skippedTests: [],
      durationMs: 5000,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:05Z',
    };

    const result = TestSuiteResultSchema.parse(suite);
    expect(result.passed).toBe(true);
    expect(result.summary.passRate).toBe(1);
  });

  it('should include environment and git info', () => {
    const suite = {
      suiteId: 'suite-1',
      suiteName: 'CI Tests',
      status: 'passed',
      passed: true,
      results: [],
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        errored: 0,
        passRate: 0,
      },
      byType: {
        axe: 0,
        contrast: 0,
        'touch-target': 0,
        'visual-diff': 0,
        'console-clean': 0,
        'lighthouse-score': 0,
        'heading-hierarchy': 0,
        seo: 0,
        custom: 0,
      },
      failedTests: [],
      erroredTests: [],
      skippedTests: [],
      durationMs: 0,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:00Z',
      environment: {
        node: 'v20.0.0',
        platform: 'linux',
        browser: 'chromium',
        ci: true,
      },
      git: {
        branch: 'main',
        commit: 'abc123',
      },
    };

    const result = TestSuiteResultSchema.parse(suite);
    expect(result.environment?.ci).toBe(true);
    expect(result.git?.branch).toBe('main');
  });

  it('should aggregate task and issue IDs', () => {
    const suite = {
      suiteId: 'suite-1',
      suiteName: 'Verification Tests',
      status: 'passed',
      passed: true,
      results: [],
      summary: {
        total: 0,
        passed: 0,
        failed: 0,
        skipped: 0,
        errored: 0,
        passRate: 0,
      },
      byType: {
        axe: 0,
        contrast: 0,
        'touch-target': 0,
        'visual-diff': 0,
        'console-clean': 0,
        'lighthouse-score': 0,
        'heading-hierarchy': 0,
        seo: 0,
        custom: 0,
      },
      failedTests: [],
      erroredTests: [],
      skippedTests: [],
      durationMs: 0,
      startedAt: '2024-01-15T10:00:00Z',
      completedAt: '2024-01-15T10:00:00Z',
      taskIds: ['task-1', 'task-2'],
      issueStableIds: ['issue-a', 'issue-b'],
    };

    const result = TestSuiteResultSchema.parse(suite);
    expect(result.taskIds).toEqual(['task-1', 'task-2']);
    expect(result.issueStableIds).toEqual(['issue-a', 'issue-b']);
  });
});

// =============================================================================
// Verification Plan Schema Tests
// =============================================================================

describe('VerificationPlanSchema', () => {
  it('should parse minimal plan', () => {
    const plan = {
      id: 'plan-1',
      name: 'Smoke Test Plan',
      tests: [],
      createdAt: '2024-01-15T10:00:00Z',
    };

    const result = VerificationPlanSchema.parse(plan);
    expect(result.globalTimeoutMs).toBe(300000);
    expect(result.continueOnFailure).toBe(true);
    expect(result.parallel).toBe(false);
    expect(result.maxParallel).toBe(4);
  });

  it('should parse full plan with tests', () => {
    const plan = {
      id: 'plan-full',
      name: 'Full Test Plan',
      description: 'Comprehensive verification',
      tests: [
        {
          id: 'test-1',
          name: 'Axe test',
          type: 'axe',
          url: 'http://localhost:3000/',
        },
        {
          id: 'test-2',
          name: 'Contrast test',
          type: 'contrast',
          url: 'http://localhost:3000/',
        },
      ],
      globalTimeoutMs: 600000,
      continueOnFailure: false,
      parallel: true,
      maxParallel: 8,
      createdAt: '2024-01-15T10:00:00Z',
      updatedAt: '2024-01-15T11:00:00Z',
      metadata: { version: 2 },
    };

    const result = VerificationPlanSchema.parse(plan);
    expect(result.tests).toHaveLength(2);
    expect(result.parallel).toBe(true);
    expect(result.maxParallel).toBe(8);
  });
});

// =============================================================================
// Factory Function Tests
// =============================================================================

describe('Factory Functions', () => {
  describe('createEmptyTestSuiteSummary', () => {
    it('should create empty summary', () => {
      const summary = createEmptyTestSuiteSummary();
      expect(summary.total).toBe(0);
      expect(summary.passed).toBe(0);
      expect(summary.failed).toBe(0);
      expect(summary.skipped).toBe(0);
      expect(summary.errored).toBe(0);
      expect(summary.passRate).toBe(0);
    });
  });

  describe('createEmptyTestTypeCounts', () => {
    it('should create empty counts', () => {
      const counts = createEmptyTestTypeCounts();
      expect(counts.axe).toBe(0);
      expect(counts.contrast).toBe(0);
      expect(counts['visual-diff']).toBe(0);
      expect(counts.custom).toBe(0);
    });
  });

  describe('createTestResult', () => {
    const mockTest: AcceptanceTest = {
      id: 'test-1',
      name: 'Test 1',
      type: 'axe',
      url: 'http://localhost:3000/',
      failSeverity: 'high',
      timeoutMs: 30000,
      retries: 0,
      skip: false,
      taskId: 'task-123',
      issueStableId: 'issue-abc',
    };

    it('should create passed result', () => {
      const result = createTestResult(mockTest, 'passed');
      expect(result.testId).toBe('test-1');
      expect(result.status).toBe('passed');
      expect(result.passed).toBe(true);
      expect(result.taskId).toBe('task-123');
      expect(result.issueStableId).toBe('issue-abc');
    });

    it('should create failed result with message', () => {
      const result = createTestResult(mockTest, 'failed', {
        failureMessage: 'Assertion failed',
        durationMs: 500,
      });
      expect(result.status).toBe('failed');
      expect(result.passed).toBe(false);
      expect(result.failureMessage).toBe('Assertion failed');
      expect(result.durationMs).toBe(500);
    });

    it('should include evidence', () => {
      const result = createTestResult(mockTest, 'passed', {
        evidence: {
          screenshotPath: 'test.png',
          measurements: { score: 95 },
        },
      });
      expect(result.evidence?.screenshotPath).toBe('test.png');
    });
  });

  describe('createTestSuiteResult', () => {
    it('should create suite result from results', () => {
      const results: TestResult[] = [
        {
          testId: 'test-1',
          testName: 'Test 1',
          testType: 'axe',
          status: 'passed',
          passed: true,
          durationMs: 1000,
          startedAt: '2024-01-15T10:00:00Z',
          completedAt: '2024-01-15T10:00:01Z',
          attemptNumber: 0,
          totalAttempts: 1,
          taskId: 'task-1',
        },
        {
          testId: 'test-2',
          testName: 'Test 2',
          testType: 'contrast',
          status: 'failed',
          passed: false,
          failureMessage: 'Low contrast',
          durationMs: 500,
          startedAt: '2024-01-15T10:00:01Z',
          completedAt: '2024-01-15T10:00:01.5Z',
          attemptNumber: 0,
          totalAttempts: 1,
          issueStableId: 'issue-1',
        },
      ];

      const suite = createTestSuiteResult('suite-1', 'Test Suite', results);

      expect(suite.summary.total).toBe(2);
      expect(suite.summary.passed).toBe(1);
      expect(suite.summary.failed).toBe(1);
      expect(suite.summary.passRate).toBe(0.5);
      expect(suite.byType.axe).toBe(1);
      expect(suite.byType.contrast).toBe(1);
      expect(suite.failedTests).toContain('test-2');
      expect(suite.taskIds).toContain('task-1');
      expect(suite.issueStableIds).toContain('issue-1');
      expect(suite.status).toBe('failed');
      expect(suite.passed).toBe(false);
    });

    it('should handle all passed tests', () => {
      const results: TestResult[] = [
        {
          testId: 'test-1',
          testName: 'Test 1',
          testType: 'axe',
          status: 'passed',
          passed: true,
          durationMs: 1000,
          startedAt: '2024-01-15T10:00:00Z',
          completedAt: '2024-01-15T10:00:01Z',
          attemptNumber: 0,
          totalAttempts: 1,
        },
      ];

      const suite = createTestSuiteResult('suite-1', 'Test Suite', results);

      expect(suite.status).toBe('passed');
      expect(suite.passed).toBe(true);
      expect(suite.summary.passRate).toBe(1);
    });

    it('should handle empty results', () => {
      const suite = createTestSuiteResult('suite-1', 'Empty Suite', []);

      expect(suite.summary.total).toBe(0);
      expect(suite.summary.passRate).toBe(0);
      expect(suite.status).toBe('passed');
    });

    it('should handle error status', () => {
      const results: TestResult[] = [
        {
          testId: 'test-1',
          testName: 'Test 1',
          testType: 'axe',
          status: 'error',
          passed: false,
          errorMessage: 'Page timeout',
          durationMs: 30000,
          startedAt: '2024-01-15T10:00:00Z',
          completedAt: '2024-01-15T10:00:30Z',
          attemptNumber: 0,
          totalAttempts: 1,
        },
      ];

      const suite = createTestSuiteResult('suite-1', 'Test Suite', results);

      expect(suite.status).toBe('error');
      expect(suite.passed).toBe(false);
      expect(suite.erroredTests).toContain('test-1');
    });
  });

  describe('createAcceptanceTest', () => {
    it('should create test with defaults', () => {
      const test = createAcceptanceTest('test-1', 'Test 1', 'axe', 'http://localhost:3000/');

      expect(test.id).toBe('test-1');
      expect(test.name).toBe('Test 1');
      expect(test.type).toBe('axe');
      expect(test.url).toBe('http://localhost:3000/');
      expect(test.failSeverity).toBe('high');
      expect(test.timeoutMs).toBe(30000);
      expect(test.retries).toBe(0);
      expect(test.skip).toBe(false);
    });

    it('should allow custom options', () => {
      const test = createAcceptanceTest('test-1', 'Test 1', 'contrast', 'http://localhost:3000/', {
        taskId: 'task-123',
        issueStableId: 'issue-abc',
        failSeverity: 'critical',
        retries: 2,
        tags: ['smoke'],
      });

      expect(test.taskId).toBe('task-123');
      expect(test.issueStableId).toBe('issue-abc');
      expect(test.failSeverity).toBe('critical');
      expect(test.retries).toBe(2);
      expect(test.tags).toEqual(['smoke']);
    });
  });

  describe('createVerificationPlan', () => {
    it('should create plan with defaults', () => {
      const tests: AcceptanceTest[] = [
        createAcceptanceTest('test-1', 'Test 1', 'axe', 'http://localhost:3000/'),
      ];

      const plan = createVerificationPlan('plan-1', 'Test Plan', tests);

      expect(plan.id).toBe('plan-1');
      expect(plan.name).toBe('Test Plan');
      expect(plan.tests).toHaveLength(1);
      expect(plan.globalTimeoutMs).toBe(300000);
      expect(plan.continueOnFailure).toBe(true);
      expect(plan.parallel).toBe(false);
      expect(plan.createdAt).toBeDefined();
    });

    it('should allow custom options', () => {
      const plan = createVerificationPlan('plan-1', 'Parallel Plan', [], {
        parallel: true,
        maxParallel: 8,
        globalTimeoutMs: 600000,
        description: 'Runs tests in parallel',
      });

      expect(plan.parallel).toBe(true);
      expect(plan.maxParallel).toBe(8);
      expect(plan.globalTimeoutMs).toBe(600000);
      expect(plan.description).toBe('Runs tests in parallel');
    });
  });
});

// =============================================================================
// Acceptance Criteria Tests
// =============================================================================

describe('Acceptance Criteria', () => {
  it('should support associating tests with plan task/issue stableId', () => {
    const test = AcceptanceTestSchema.parse({
      id: 'test-verify-fix',
      name: 'Verify contrast fix',
      type: 'contrast',
      url: 'http://localhost:3000/',
      taskId: 'plan-task-456',
      issueStableId: 'contrast-issue-123',
    });

    expect(test.taskId).toBe('plan-task-456');
    expect(test.issueStableId).toBe('contrast-issue-123');

    // Result should carry forward associations
    const result = createTestResult(test, 'passed', { durationMs: 1000 });
    expect(result.taskId).toBe('plan-task-456');
    expect(result.issueStableId).toBe('contrast-issue-123');

    // Suite should aggregate associations
    const suite = createTestSuiteResult('suite-1', 'Verification', [result]);
    expect(suite.taskIds).toContain('plan-task-456');
    expect(suite.issueStableIds).toContain('contrast-issue-123');
  });

  it('should support all required test types', () => {
    const testTypes: TestType[] = [
      'axe',
      'contrast',
      'touch-target',
      'visual-diff',
      'console-clean',
      'lighthouse-score',
      'custom',
    ];

    for (const type of testTypes) {
      const test = AcceptanceTestSchema.parse({
        id: `test-${type}`,
        name: `${type} test`,
        type,
        url: 'http://localhost:3000/',
      });
      expect(test.type).toBe(type);
    }
  });
});
