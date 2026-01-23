/**
 * DesignForge Design Autofix Command Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Create hoisted mock functions
const mockExecute = vi.hoisted(() => vi.fn());
const mockValidate = vi.hoisted(() => vi.fn());

// Mock modules before imports
vi.mock('../../lib/autofix/fix-executor', () => ({
  createFixExecutor: () => ({
    execute: mockExecute,
    isDryRun: () => false,
  }),
  createDryRunFixExecutor: () => ({
    execute: mockExecute,
    isDryRun: () => true,
  }),
  createLiveFixExecutor: () => ({
    execute: mockExecute,
    isDryRun: () => false,
  }),
  FixExecutor: class MockExecutor {
    execute = mockExecute;
    isDryRun = () => false;
  },
}));

vi.mock('../../lib/autofix/fix-verifier', () => ({
  createFixVerifier: () => ({}),
  createVerifierFunction: () =>
    vi.fn().mockResolvedValue({
      passed: true,
      message: 'Verification passed',
      failedTests: [],
    }),
}));

vi.mock('../../lib/autofix/safety-policy', () => ({
  DEFAULT_SAFETY_POLICY: {
    maxChangesPerFix: 50,
    maxFilesPerFix: 20,
    maxLinesPerFile: 500,
    forbiddenPaths: [],
    requireTestsPassing: true,
    requireTypecheckPassing: true,
  },
  SafetyPolicyValidator: class MockValidator {
    validate = mockValidate;
    constructor() {
      mockValidate.mockReturnValue({ valid: true, violations: [] });
    }
  },
}));

// Import after mocks
import {
  runDesignAutofix,
  DesignAutofixOptionsSchema,
  DesignAutofixResultSchema,
  parseCliArgs,
  showHelp,
  generatePlanSummary,
  inferCategory,
  mapCategoryToIssueCategory,
  LIVE_MODE_WARNING,
  DRY_RUN_NOTICE,
} from '../../lib/commands/design-autofix';
import { createAutoFixTask, createChangeSet, createFileChange } from '../../lib/types/autofix';

describe('Design Autofix Command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('DesignAutofixOptionsSchema', () => {
    it('should parse valid options with defaults', () => {
      const result = DesignAutofixOptionsSchema.parse({});

      expect(result.enable).toBe(false);
      expect(result.maxTasks).toBe(5);
      expect(result.outputDir).toBe('designforge/qa');
      expect(result.skipVerification).toBe(false);
      expect(result.verbose).toBe(false);
      expect(result.help).toBe(false);
    });

    it('should parse options with custom values', () => {
      const result = DesignAutofixOptionsSchema.parse({
        enable: true,
        maxTasks: 10,
        category: 'accessibility',
        outputDir: '/custom/output',
        verbose: true,
      });

      expect(result.enable).toBe(true);
      expect(result.maxTasks).toBe(10);
      expect(result.category).toBe('accessibility');
      expect(result.outputDir).toBe('/custom/output');
      expect(result.verbose).toBe(true);
    });

    it('should reject invalid maxTasks', () => {
      expect(() =>
        DesignAutofixOptionsSchema.parse({ maxTasks: -1 })
      ).toThrow();
      expect(() =>
        DesignAutofixOptionsSchema.parse({ maxTasks: 0 })
      ).toThrow();
    });
  });

  describe('DesignAutofixResultSchema', () => {
    it('should validate successful result', () => {
      const result = DesignAutofixResultSchema.parse({
        success: true,
        dryRun: true,
        tasksProcessed: 3,
        tasksSucceeded: 3,
        tasksFailed: 0,
        tasksSkipped: 0,
        results: [],
        durationMs: 1000,
        errors: [],
      });

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(result.tasksProcessed).toBe(3);
    });

    it('should validate failed result', () => {
      const result = DesignAutofixResultSchema.parse({
        success: false,
        dryRun: false,
        tasksProcessed: 2,
        tasksSucceeded: 1,
        tasksFailed: 1,
        tasksSkipped: 0,
        results: [],
        durationMs: 2000,
        errors: ['Task failed: error message'],
      });

      expect(result.success).toBe(false);
      expect(result.tasksFailed).toBe(1);
      expect(result.errors).toHaveLength(1);
    });
  });

  describe('parseCliArgs', () => {
    it('should parse --enable flag', () => {
      const result = parseCliArgs(['--enable']);
      expect(result.enable).toBe(true);
    });

    it('should parse --max-tasks with value', () => {
      const result = parseCliArgs(['--max-tasks', '10']);
      expect(result.maxTasks).toBe(10);
    });

    it('should parse -m shorthand', () => {
      const result = parseCliArgs(['-m', '15']);
      expect(result.maxTasks).toBe(15);
    });

    it('should parse --category with value', () => {
      const result = parseCliArgs(['--category', 'accessibility']);
      expect(result.category).toBe('accessibility');
    });

    it('should parse -c shorthand', () => {
      const result = parseCliArgs(['-c', 'visual']);
      expect(result.category).toBe('visual');
    });

    it('should parse --input with path', () => {
      const result = parseCliArgs(['--input', '/path/to/tasks.json']);
      expect(result.inputPath).toBe('/path/to/tasks.json');
    });

    it('should parse -i shorthand', () => {
      const result = parseCliArgs(['-i', '/path/to/input.json']);
      expect(result.inputPath).toBe('/path/to/input.json');
    });

    it('should parse --output with path', () => {
      const result = parseCliArgs(['--output', '/path/to/output']);
      expect(result.outputDir).toBe('/path/to/output');
    });

    it('should parse --skip-verification flag', () => {
      const result = parseCliArgs(['--skip-verification']);
      expect(result.skipVerification).toBe(true);
    });

    it('should parse --verbose flag', () => {
      const result = parseCliArgs(['--verbose']);
      expect(result.verbose).toBe(true);
    });

    it('should parse -v shorthand', () => {
      const result = parseCliArgs(['-v']);
      expect(result.verbose).toBe(true);
    });

    it('should parse --help flag', () => {
      const result = parseCliArgs(['--help']);
      expect(result.help).toBe(true);
    });

    it('should parse -h shorthand', () => {
      const result = parseCliArgs(['-h']);
      expect(result.help).toBe(true);
    });

    it('should parse multiple flags', () => {
      const result = parseCliArgs([
        '--enable',
        '--max-tasks',
        '20',
        '--category',
        'seo',
        '--verbose',
      ]);

      expect(result.enable).toBe(true);
      expect(result.maxTasks).toBe(20);
      expect(result.category).toBe('seo');
      expect(result.verbose).toBe(true);
    });
  });

  describe('inferCategory', () => {
    it('should infer accessibility from a11y keyword', () => {
      const task = createAutoFixTask('task-1', 'a11y-missing-alt-text');
      expect(inferCategory(task)).toBe('accessibility');
    });

    it('should infer accessibility from accessibility keyword', () => {
      const task = createAutoFixTask('task-1', 'accessibility-issue-123');
      expect(inferCategory(task)).toBe('accessibility');
    });

    it('should infer contrast from contrast keyword', () => {
      const task = createAutoFixTask('task-1', 'low-contrast-text');
      expect(inferCategory(task)).toBe('contrast');
    });

    it('should infer touch-target from touch keyword', () => {
      const task = createAutoFixTask('task-1', 'touch-target-too-small');
      expect(inferCategory(task)).toBe('touch-target');
    });

    it('should infer heading-hierarchy from heading keyword', () => {
      const task = createAutoFixTask('task-1', 'heading-skip-level');
      expect(inferCategory(task)).toBe('heading-hierarchy');
    });

    it('should infer seo from seo keyword', () => {
      const task = createAutoFixTask('task-1', 'seo-missing-meta');
      expect(inferCategory(task)).toBe('seo');
    });

    it('should infer seo from meta keyword', () => {
      const task = createAutoFixTask('task-1', 'meta-description-missing');
      expect(inferCategory(task)).toBe('seo');
    });

    it('should infer console-error from console keyword', () => {
      const task = createAutoFixTask('task-1', 'console-error-detected');
      expect(inferCategory(task)).toBe('console-error');
    });

    it('should infer visual from visual keyword', () => {
      const task = createAutoFixTask('task-1', 'visual-regression-detected');
      expect(inferCategory(task)).toBe('visual');
    });

    it('should infer visual from style keyword', () => {
      const task = createAutoFixTask('task-1', 'style-inconsistency');
      expect(inferCategory(task)).toBe('visual');
    });

    it('should infer layout from layout keyword', () => {
      const task = createAutoFixTask('task-1', 'layout-shift-detected');
      expect(inferCategory(task)).toBe('layout');
    });

    it('should infer performance from perf keyword', () => {
      const task = createAutoFixTask('task-1', 'perf-slow-load');
      expect(inferCategory(task)).toBe('performance');
    });

    it('should infer performance from lighthouse keyword', () => {
      const task = createAutoFixTask('task-1', 'lighthouse-score-low');
      expect(inferCategory(task)).toBe('performance');
    });

    it('should return general for unknown patterns', () => {
      const task = createAutoFixTask('task-1', 'random-issue-xyz');
      expect(inferCategory(task)).toBe('general');
    });
  });

  describe('mapCategoryToIssueCategory', () => {
    it('should map accessibility categories to accessibility', () => {
      expect(mapCategoryToIssueCategory('accessibility')).toBe('accessibility');
      expect(mapCategoryToIssueCategory('contrast')).toBe('accessibility');
      expect(mapCategoryToIssueCategory('touch-target')).toBe('accessibility');
      expect(mapCategoryToIssueCategory('heading-hierarchy')).toBe('accessibility');
    });

    it('should map seo and visual to style', () => {
      expect(mapCategoryToIssueCategory('seo')).toBe('style');
      expect(mapCategoryToIssueCategory('visual')).toBe('style');
    });

    it('should map layout to layout', () => {
      expect(mapCategoryToIssueCategory('layout')).toBe('layout');
    });

    it('should map performance categories to performance', () => {
      expect(mapCategoryToIssueCategory('performance')).toBe('performance');
      expect(mapCategoryToIssueCategory('code-quality')).toBe('performance');
    });

    it('should map other categories to security fallback', () => {
      expect(mapCategoryToIssueCategory('console-error')).toBe('security');
      expect(mapCategoryToIssueCategory('general')).toBe('security');
    });
  });

  describe('generatePlanSummary', () => {
    it('should generate summary for empty tasks', () => {
      const summary = generatePlanSummary([], true);
      expect(summary).toContain('DRY-RUN');
      expect(summary).toContain('No tasks to process');
    });

    it('should generate summary with task count', () => {
      const tasks = [
        createAutoFixTask('task-1', 'a11y-issue-1'),
        createAutoFixTask('task-2', 'seo-issue-2'),
      ];
      const summary = generatePlanSummary(tasks, true);
      expect(summary).toContain('Tasks to process: 2');
    });

    it('should show live mode indicator', () => {
      const tasks = [createAutoFixTask('task-1', 'issue-1')];
      const summary = generatePlanSummary(tasks, false);
      expect(summary).toContain('LIVE');
    });

    it('should show task details', () => {
      const task = createAutoFixTask('task-1', 'a11y-color-contrast', {
        changeSet: createChangeSet('cs-1', {
          changes: [createFileChange('src/component.tsx', 'modify')],
        }),
      });
      const summary = generatePlanSummary([task], true);
      expect(summary).toContain('ACCESSIBILITY');
      expect(summary).toContain('a11y-color-contrast');
      expect(summary).toContain('Files: 1');
    });

    it('should truncate file list for many files', () => {
      const task = createAutoFixTask('task-1', 'issue-1', {
        changeSet: createChangeSet('cs-1', {
          changes: [
            createFileChange('src/file1.tsx', 'modify'),
            createFileChange('src/file2.tsx', 'modify'),
            createFileChange('src/file3.tsx', 'modify'),
            createFileChange('src/file4.tsx', 'modify'),
            createFileChange('src/file5.tsx', 'modify'),
          ],
        }),
      });
      const summary = generatePlanSummary([task], true);
      expect(summary).toContain('and 2 more');
    });
  });

  describe('runDesignAutofix', () => {
    it('should return success for empty task list', async () => {
      const result = await runDesignAutofix([]);

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(result.tasksProcessed).toBe(0);
      expect(result.tasksSkipped).toBe(0);
    });

    it('should default to dry-run mode', async () => {
      const tasks = [createAutoFixTask('task-1', 'issue-1')];
      const result = await runDesignAutofix(tasks);

      expect(result.dryRun).toBe(true);
    });

    it('should process tasks up to maxTasks limit', async () => {
      const tasks = [
        createAutoFixTask('task-1', 'issue-1'),
        createAutoFixTask('task-2', 'issue-2'),
        createAutoFixTask('task-3', 'issue-3'),
      ];
      const result = await runDesignAutofix(tasks, { maxTasks: 2 });

      expect(result.tasksProcessed).toBe(2);
      expect(result.tasksSkipped).toBe(1);
    });

    it('should filter by category', async () => {
      const tasks = [
        createAutoFixTask('task-1', 'a11y-issue-1'),
        createAutoFixTask('task-2', 'seo-issue-2'),
        createAutoFixTask('task-3', 'a11y-issue-3'),
      ];
      const result = await runDesignAutofix(tasks, { category: 'accessibility' });

      expect(result.tasksProcessed).toBe(2);
      expect(result.tasksSkipped).toBe(1);
    });

    it('should return plan summary in dry-run mode', async () => {
      const tasks = [createAutoFixTask('task-1', 'issue-1')];
      const result = await runDesignAutofix(tasks);

      expect(result.planSummary).toBeDefined();
      expect(result.planSummary).toContain('DRY-RUN');
    });

    it('should include duration in result', async () => {
      const result = await runDesignAutofix([]);

      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('should catch and report errors', async () => {
      // Mock to throw an error
      mockValidate.mockImplementation(() => {
        throw new Error('Validation error');
      });

      const tasks = [
        createAutoFixTask('task-1', 'issue-1', {
          changeSet: createChangeSet('cs-1', {
            changes: [createFileChange('src/test.tsx', 'modify')],
          }),
        }),
      ];

      // This should still return a result (not throw)
      const result = await runDesignAutofix(tasks, { verbose: true });

      // In dry-run mode, validation error is caught and reported
      expect(result.dryRun).toBe(true);
    });
  });

  describe('Constants', () => {
    it('should have live mode warning', () => {
      expect(LIVE_MODE_WARNING).toContain('LIVE MODE ENABLED');
      expect(LIVE_MODE_WARNING).toContain('MODIFY FILES');
      expect(LIVE_MODE_WARNING).toContain('5 seconds');
    });

    it('should have dry run notice', () => {
      expect(DRY_RUN_NOTICE).toContain('DRY-RUN MODE');
      expect(DRY_RUN_NOTICE).toContain('No files will be modified');
      expect(DRY_RUN_NOTICE).toContain('--enable');
    });
  });

  describe('showHelp', () => {
    it('should not throw when called', () => {
      expect(() => showHelp()).not.toThrow();
    });
  });
});

describe('Acceptance Criteria', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should default to dry-run mode (no --enable flag)', async () => {
    const tasks = [createAutoFixTask('task-1', 'issue-1')];
    const result = await runDesignAutofix(tasks);

    expect(result.dryRun).toBe(true);
    expect(result.tasksSucceeded).toBe(0); // In dry-run, no tasks are "succeeded"
  });

  it('should require --enable flag for live mode', () => {
    const argsWithoutEnable = parseCliArgs([]);
    const argsWithEnable = parseCliArgs(['--enable']);

    expect(argsWithoutEnable.enable).toBeUndefined(); // Not set = dry-run
    expect(argsWithEnable.enable).toBe(true);
  });

  it('should print plan only in dry-run mode', async () => {
    const tasks = [
      createAutoFixTask('task-1', 'a11y-issue-1', {
        changeSet: createChangeSet('cs-1', {
          changes: [createFileChange('src/component.tsx', 'modify')],
        }),
      }),
    ];

    const result = await runDesignAutofix(tasks);

    expect(result.dryRun).toBe(true);
    expect(result.planSummary).toBeDefined();
    expect(result.planSummary).toContain('DRY-RUN');
    expect(result.planSummary).toContain('Tasks to process: 1');
  });

  it('should return structured result compatible with fix-executor', async () => {
    const result = await runDesignAutofix([]);

    expect(result).toHaveProperty('success');
    expect(result).toHaveProperty('dryRun');
    expect(result).toHaveProperty('tasksProcessed');
    expect(result).toHaveProperty('tasksSucceeded');
    expect(result).toHaveProperty('tasksFailed');
    expect(result).toHaveProperty('tasksSkipped');
    expect(result).toHaveProperty('results');
    expect(result).toHaveProperty('durationMs');
    expect(result).toHaveProperty('errors');
  });
});
