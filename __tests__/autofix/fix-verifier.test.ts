/**
 * Tests for DesignForge Fix Verifier
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  FixVerifier,
  TaskCategorySchema,
  VerificationCheckTypeSchema,
  FixVerificationResultSchema,
  CategoryRequirementsSchema,
  DEFAULT_CATEGORY_REQUIREMENTS,
  createFixVerifier,
  createDryRunFixVerifier,
  createVerifierFunction,
  getTaskCategories,
  getVerificationCheckTypes,
  createCategoryRequirements,
  mergeRequirements,
  TaskCategory,
  VerificationCheckType,
} from '../../lib/autofix/fix-verifier';
import { createAutoFixTask, createChangeSet, createFileChange } from '../../lib/types/autofix';

describe('FixVerifier Schemas', () => {
  describe('TaskCategorySchema', () => {
    it('should accept valid task categories', () => {
      const validCategories = [
        'accessibility',
        'contrast',
        'touch-target',
        'heading-hierarchy',
        'seo',
        'console-error',
        'visual',
        'layout',
        'performance',
        'code-quality',
        'general',
      ];

      for (const category of validCategories) {
        expect(() => TaskCategorySchema.parse(category)).not.toThrow();
      }
    });

    it('should reject invalid task categories', () => {
      expect(() => TaskCategorySchema.parse('invalid')).toThrow();
      expect(() => TaskCategorySchema.parse('')).toThrow();
      expect(() => TaskCategorySchema.parse(123)).toThrow();
    });
  });

  describe('VerificationCheckTypeSchema', () => {
    it('should accept valid check types', () => {
      const validTypes = [
        'typecheck',
        'unit-test',
        'lint',
        'axe',
        'contrast',
        'touch-target',
        'visual-diff',
        'console-clean',
        'lighthouse',
        'custom',
      ];

      for (const type of validTypes) {
        expect(() => VerificationCheckTypeSchema.parse(type)).not.toThrow();
      }
    });

    it('should reject invalid check types', () => {
      expect(() => VerificationCheckTypeSchema.parse('invalid')).toThrow();
    });
  });

  describe('CategoryRequirementsSchema', () => {
    it('should validate category requirements', () => {
      const requirements = {
        category: 'accessibility',
        requiredChecks: ['typecheck', 'unit-test', 'axe'],
        recommendedChecks: ['lint'],
      };

      const parsed = CategoryRequirementsSchema.parse(requirements);
      expect(parsed.category).toBe('accessibility');
      expect(parsed.requiredChecks).toHaveLength(3);
      expect(parsed.recommendedChecks).toHaveLength(1);
    });

    it('should default recommendedChecks to undefined if not provided', () => {
      const requirements = {
        category: 'general',
        requiredChecks: ['typecheck'],
      };

      const parsed = CategoryRequirementsSchema.parse(requirements);
      expect(parsed.recommendedChecks).toBeUndefined();
    });
  });

  describe('FixVerificationResultSchema', () => {
    it('should validate verification results', () => {
      const result = {
        passed: true,
        message: 'All checks passed',
        failedTests: [],
        durationMs: 1000,
        checkResults: [
          {
            type: 'typecheck',
            passed: true,
            message: 'TypeScript compilation passed',
            durationMs: 500,
          },
        ],
        category: 'general',
      };

      const parsed = FixVerificationResultSchema.parse(result);
      expect(parsed.passed).toBe(true);
      expect(parsed.checkResults).toHaveLength(1);
    });

    it('should validate failed verification results', () => {
      const result = {
        passed: false,
        message: '1/2 checks passed, 1 failed',
        failedTests: ['typecheck: TypeScript compilation failed'],
        checkResults: [
          {
            type: 'typecheck',
            passed: false,
            message: 'TypeScript compilation failed with code 1',
            output: 'error TS2345...',
          },
          {
            type: 'unit-test',
            passed: true,
            message: 'Unit tests passed',
          },
        ],
      };

      const parsed = FixVerificationResultSchema.parse(result);
      expect(parsed.passed).toBe(false);
      expect(parsed.failedTests).toHaveLength(1);
    });
  });
});

describe('DEFAULT_CATEGORY_REQUIREMENTS', () => {
  it('should have requirements for all categories', () => {
    const categories = TaskCategorySchema.options;
    for (const category of categories) {
      expect(DEFAULT_CATEGORY_REQUIREMENTS.has(category)).toBe(true);
    }
  });

  it('should require typecheck and unit-test for all categories', () => {
    for (const [, requirements] of DEFAULT_CATEGORY_REQUIREMENTS) {
      expect(requirements.requiredChecks).toContain('typecheck');
      expect(requirements.requiredChecks).toContain('unit-test');
    }
  });

  it('should require axe for accessibility category', () => {
    const requirements = DEFAULT_CATEGORY_REQUIREMENTS.get('accessibility');
    expect(requirements?.requiredChecks).toContain('axe');
  });

  it('should require contrast check for contrast category', () => {
    const requirements = DEFAULT_CATEGORY_REQUIREMENTS.get('contrast');
    expect(requirements?.requiredChecks).toContain('contrast');
  });

  it('should require visual-diff for visual category', () => {
    const requirements = DEFAULT_CATEGORY_REQUIREMENTS.get('visual');
    expect(requirements?.requiredChecks).toContain('visual-diff');
  });
});

describe('FixVerifier', () => {
  let logs: string[];
  let mockLogger: (message: string) => void;

  beforeEach(() => {
    logs = [];
    mockLogger = (message: string) => {
      logs.push(message);
    };
  });

  describe('constructor', () => {
    it('should create verifier with default options', () => {
      const verifier = new FixVerifier();
      expect(verifier.isDryRun()).toBe(false);
    });

    it('should create verifier with custom options', () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
        skipTypecheck: true,
        skipUnitTests: true,
      });

      expect(verifier.isDryRun()).toBe(true);
    });
  });

  describe('getRequirements', () => {
    it('should return requirements for valid category', () => {
      const verifier = new FixVerifier();
      const requirements = verifier.getRequirements('accessibility');

      expect(requirements.category).toBe('accessibility');
      expect(requirements.requiredChecks).toContain('axe');
    });

    it('should return general requirements for unknown category as fallback', () => {
      const verifier = new FixVerifier();
      // This shouldn't happen with strict typing, but test the fallback
      const requirements = verifier.getRequirements('general');

      expect(requirements.category).toBe('general');
      expect(requirements.requiredChecks).toContain('typecheck');
    });
  });

  describe('verify (dry-run)', () => {
    it('should simulate verification in dry-run mode', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'a11y-issue-1');
      const changeSet = createChangeSet('changeset-1', {
        changes: [createFileChange('src/component.tsx', 'modify')],
      });

      const result = await verifier.verify(task, changeSet, 'general');

      expect(result.passed).toBe(true);
      expect(result.checkResults.every((r) => r.passed)).toBe(true);
      expect(result.checkResults[0].message).toContain('DRY RUN');
    });

    it('should log verification steps', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'a11y-issue-1');
      const changeSet = createChangeSet('changeset-1');

      await verifier.verify(task, changeSet, 'accessibility');

      expect(logs.some((l) => l.includes('Verifying task'))).toBe(true);
      expect(logs.some((l) => l.includes('Required checks'))).toBe(true);
    });
  });

  describe('category inference', () => {
    it('should infer accessibility category from stable ID', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'a11y-color-contrast-issue');
      const changeSet = createChangeSet('changeset-1');

      const result = await verifier.verify(task, changeSet);

      // Should infer 'accessibility' from 'a11y' in stable ID
      expect(result.category).toBe('accessibility');
    });

    it('should infer contrast category from stable ID', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'low-contrast-text-issue');
      const changeSet = createChangeSet('changeset-1');

      const result = await verifier.verify(task, changeSet);

      expect(result.category).toBe('contrast');
    });

    it('should infer visual category from file paths', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'generic-fix-123', {
        changeSet: createChangeSet('changeset-1', {
          changes: [createFileChange('src/styles/button.css', 'modify')],
        }),
      });

      const result = await verifier.verify(task, task.changeSet!);

      expect(result.category).toBe('visual');
    });

    it('should default to general category when no patterns match', async () => {
      const verifier = new FixVerifier({
        dryRun: true,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'random-fix-xyz');
      const changeSet = createChangeSet('changeset-1');

      const result = await verifier.verify(task, changeSet);

      expect(result.category).toBe('general');
    });
  });

  describe('generateAcceptanceTests', () => {
    it('should generate acceptance tests for task', () => {
      const verifier = new FixVerifier();
      const task = createAutoFixTask('task-1', 'a11y-issue');

      const tests = verifier.generateAcceptanceTests(
        task,
        'accessibility',
        'http://localhost:3000'
      );

      // Should have tests for axe (not typecheck/unit-test which are CLI-based)
      const axeTest = tests.find((t) => t.type === 'axe');
      expect(axeTest).toBeDefined();
      expect(axeTest?.taskId).toBe('task-1');
      expect(axeTest?.url).toBe('http://localhost:3000');
    });

    it('should generate visual-diff test for visual category', () => {
      const verifier = new FixVerifier();
      const task = createAutoFixTask('task-1', 'visual-issue');

      const tests = verifier.generateAcceptanceTests(
        task,
        'visual',
        'http://localhost:3000'
      );

      const visualTest = tests.find((t) => t.type === 'visual-diff');
      expect(visualTest).toBeDefined();
    });
  });
});

describe('Factory Functions', () => {
  describe('createFixVerifier', () => {
    it('should create verifier with options', () => {
      const verifier = createFixVerifier({ dryRun: true });
      expect(verifier.isDryRun()).toBe(true);
    });
  });

  describe('createDryRunFixVerifier', () => {
    it('should create dry-run verifier', () => {
      const verifier = createDryRunFixVerifier();
      expect(verifier.isDryRun()).toBe(true);
    });
  });

  describe('createVerifierFunction', () => {
    it('should create verifier function for FixExecutor', async () => {
      const verifyFn = createVerifierFunction({ dryRun: true });

      const task = createAutoFixTask('task-1', 'issue-1');
      const changeSet = createChangeSet('changeset-1');

      const result = await verifyFn(task, changeSet);

      expect(result).toHaveProperty('passed');
      expect(result).toHaveProperty('message');
      expect(result).toHaveProperty('failedTests');
    });
  });
});

describe('Helper Functions', () => {
  describe('getTaskCategories', () => {
    it('should return all task categories', () => {
      const categories = getTaskCategories();
      expect(categories).toContain('accessibility');
      expect(categories).toContain('general');
      expect(categories.length).toBeGreaterThan(5);
    });
  });

  describe('getVerificationCheckTypes', () => {
    it('should return all check types', () => {
      const types = getVerificationCheckTypes();
      expect(types).toContain('typecheck');
      expect(types).toContain('unit-test');
      expect(types).toContain('axe');
    });
  });

  describe('createCategoryRequirements', () => {
    it('should create custom requirements', () => {
      const requirements = createCategoryRequirements(
        'accessibility',
        ['typecheck', 'axe'],
        ['lint']
      );

      expect(requirements.category).toBe('accessibility');
      expect(requirements.requiredChecks).toEqual(['typecheck', 'axe']);
      expect(requirements.recommendedChecks).toEqual(['lint']);
    });
  });

  describe('mergeRequirements', () => {
    it('should merge custom requirements with defaults', () => {
      const custom = new Map<TaskCategory, ReturnType<typeof createCategoryRequirements>>();
      custom.set('accessibility', createCategoryRequirements(
        'accessibility',
        ['typecheck'], // Override with fewer requirements
        []
      ));

      const merged = mergeRequirements(custom);

      // Custom should override default
      expect(merged.get('accessibility')?.requiredChecks).toEqual(['typecheck']);

      // Others should remain from defaults
      expect(merged.get('contrast')?.requiredChecks).toContain('contrast');
    });
  });
});

describe('Acceptance Criteria', () => {
  it('should define minimum checks per task category', () => {
    // All categories should have at least typecheck and unit-test
    for (const [, requirements] of DEFAULT_CATEGORY_REQUIREMENTS) {
      expect(requirements.requiredChecks).toContain('typecheck');
      expect(requirements.requiredChecks).toContain('unit-test');
    }

    // Specific categories should have additional checks
    expect(DEFAULT_CATEGORY_REQUIREMENTS.get('accessibility')?.requiredChecks).toContain('axe');
    expect(DEFAULT_CATEGORY_REQUIREMENTS.get('visual')?.requiredChecks).toContain('visual-diff');
    expect(DEFAULT_CATEGORY_REQUIREMENTS.get('contrast')?.requiredChecks).toContain('contrast');
  });

  it('should return structured result for fix-executor', async () => {
    const verifier = createDryRunFixVerifier();
    const task = createAutoFixTask('task-1', 'issue-1');
    const changeSet = createChangeSet('changeset-1');

    const result = await verifier.verify(task, changeSet);

    // Result should have all required fields for fix-executor
    expect(result).toHaveProperty('passed');
    expect(typeof result.passed).toBe('boolean');
    expect(result).toHaveProperty('message');
    expect(typeof result.message).toBe('string');
    expect(result).toHaveProperty('failedTests');
    expect(Array.isArray(result.failedTests)).toBe(true);
    expect(result).toHaveProperty('checkResults');
    expect(Array.isArray(result.checkResults)).toBe(true);
  });

  it('should allow creating verifier function compatible with FixExecutor', async () => {
    const verifyFn = createVerifierFunction({ dryRun: true });
    const task = createAutoFixTask('task-1', 'issue-1');
    const changeSet = createChangeSet('changeset-1');

    const result = await verifyFn(task, changeSet);

    // Should have VerificationResult structure expected by FixExecutor
    expect(result).toMatchObject({
      passed: expect.any(Boolean),
      message: expect.any(String),
      failedTests: expect.any(Array),
    });
  });
});
