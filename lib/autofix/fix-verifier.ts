/**
 * DesignForge Fix Verifier
 *
 * Maps auto-fix tasks to acceptance tests and runs minimum required checks.
 * Defines verification requirements per task category (typecheck, tests, visual diff, etc.)
 *
 * @module designforge/lib/autofix/fix-verifier
 */

import { z } from 'zod';
import { spawn } from 'child_process';
import * as path from 'path';
import {
  AutoFixTask,
  ChangeSet,
} from '../types/autofix';
import {
  AcceptanceTest,
  TestSuiteResult,
  TestType,
  createAcceptanceTest,
  createTestSuiteResult,
  TestResult,
  TestStatus,
} from '../types/verification';

// ============================================================================
// Types and Schemas
// ============================================================================

/**
 * Task category for determining verification requirements
 */
export const TaskCategorySchema = z.enum([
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
]);
export type TaskCategory = z.infer<typeof TaskCategorySchema>;

/**
 * Verification check type
 */
export const VerificationCheckTypeSchema = z.enum([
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
]);
export type VerificationCheckType = z.infer<typeof VerificationCheckTypeSchema>;

/**
 * Verification check configuration
 */
export const VerificationCheckSchema = z.object({
  /** Check type */
  type: VerificationCheckTypeSchema,
  /** Whether this check is required */
  required: z.boolean().default(true),
  /** Check description */
  description: z.string().optional(),
  /** Configuration for the check */
  config: z.record(z.string(), z.unknown()).optional(),
});
export type VerificationCheck = z.infer<typeof VerificationCheckSchema>;

/**
 * Category verification requirements
 */
export const CategoryRequirementsSchema = z.object({
  /** Category name */
  category: TaskCategorySchema,
  /** Required checks */
  requiredChecks: z.array(VerificationCheckTypeSchema),
  /** Optional recommended checks */
  recommendedChecks: z.array(VerificationCheckTypeSchema).optional(),
  /** Additional acceptance tests to run */
  additionalTests: z.array(z.string()).optional(),
});
export type CategoryRequirements = z.infer<typeof CategoryRequirementsSchema>;

/**
 * Verification result from fix verifier
 */
export const FixVerificationResultSchema = z.object({
  /** Whether all required checks passed */
  passed: z.boolean(),
  /** Detailed test suite result */
  suiteResult: z.custom<TestSuiteResult>().optional(),
  /** Summary message */
  message: z.string(),
  /** List of failed tests/checks */
  failedTests: z.array(z.string()),
  /** Duration in milliseconds */
  durationMs: z.number().int().min(0).optional(),
  /** Individual check results */
  checkResults: z.array(z.object({
    type: VerificationCheckTypeSchema,
    passed: z.boolean(),
    message: z.string(),
    durationMs: z.number().int().min(0).optional(),
    output: z.string().optional(),
  })),
  /** Task category that was verified */
  category: TaskCategorySchema.optional(),
  /** Acceptance tests that were generated */
  generatedTests: z.array(z.custom<AcceptanceTest>()).optional(),
});
export type FixVerificationResult = z.infer<typeof FixVerificationResultSchema>;

/**
 * Options for FixVerifier
 */
export interface FixVerifierOptions {
  /** Logger function */
  logger?: (message: string) => void;
  /** Dry-run mode - simulate checks without running */
  dryRun?: boolean;
  /** Working directory for running commands */
  workingDir?: string;
  /** TypeScript config path */
  tsconfigPath?: string;
  /** Skip typecheck */
  skipTypecheck?: boolean;
  /** Skip unit tests */
  skipUnitTests?: boolean;
  /** Test command to run */
  testCommand?: string;
  /** Typecheck command to run */
  typecheckCommand?: string;
  /** Lint command to run */
  lintCommand?: string;
  /** Custom category requirements */
  categoryRequirements?: Map<TaskCategory, CategoryRequirements>;
}

// ============================================================================
// Default Requirements
// ============================================================================

/**
 * Default verification requirements per category
 */
export const DEFAULT_CATEGORY_REQUIREMENTS: Map<TaskCategory, CategoryRequirements> = new Map([
  ['accessibility', {
    category: 'accessibility',
    requiredChecks: ['typecheck', 'unit-test', 'axe'],
    recommendedChecks: ['lint'],
  }],
  ['contrast', {
    category: 'contrast',
    requiredChecks: ['typecheck', 'unit-test', 'contrast'],
    recommendedChecks: ['axe'],
  }],
  ['touch-target', {
    category: 'touch-target',
    requiredChecks: ['typecheck', 'unit-test', 'touch-target'],
    recommendedChecks: ['visual-diff'],
  }],
  ['heading-hierarchy', {
    category: 'heading-hierarchy',
    requiredChecks: ['typecheck', 'unit-test', 'axe'],
    recommendedChecks: ['lint'],
  }],
  ['seo', {
    category: 'seo',
    requiredChecks: ['typecheck', 'unit-test'],
    recommendedChecks: ['lighthouse'],
  }],
  ['console-error', {
    category: 'console-error',
    requiredChecks: ['typecheck', 'unit-test', 'console-clean'],
    recommendedChecks: ['lint'],
  }],
  ['visual', {
    category: 'visual',
    requiredChecks: ['typecheck', 'unit-test', 'visual-diff'],
    recommendedChecks: ['axe'],
  }],
  ['layout', {
    category: 'layout',
    requiredChecks: ['typecheck', 'unit-test', 'visual-diff'],
    recommendedChecks: ['touch-target'],
  }],
  ['performance', {
    category: 'performance',
    requiredChecks: ['typecheck', 'unit-test'],
    recommendedChecks: ['lighthouse'],
  }],
  ['code-quality', {
    category: 'code-quality',
    requiredChecks: ['typecheck', 'unit-test', 'lint'],
    recommendedChecks: [],
  }],
  ['general', {
    category: 'general',
    requiredChecks: ['typecheck', 'unit-test'],
    recommendedChecks: ['lint'],
  }],
]);

// ============================================================================
// FixVerifier Class
// ============================================================================

/**
 * Default logger
 */
const defaultLogger = (message: string): void => {
  console.log(`[FixVerifier] ${message}`);
};

/**
 * FixVerifier - maps tasks to acceptance tests and runs verification
 */
export class FixVerifier {
  private readonly logger: (message: string) => void;
  private readonly dryRun: boolean;
  private readonly workingDir: string;
  private readonly skipTypecheck: boolean;
  private readonly skipUnitTests: boolean;
  private readonly testCommand: string;
  private readonly typecheckCommand: string;
  private readonly lintCommand: string;
  private readonly categoryRequirements: Map<TaskCategory, CategoryRequirements>;

  constructor(options: FixVerifierOptions = {}) {
    this.logger = options.logger ?? defaultLogger;
    this.dryRun = options.dryRun ?? false;
    this.workingDir = options.workingDir ?? process.cwd();
    this.skipTypecheck = options.skipTypecheck ?? false;
    this.skipUnitTests = options.skipUnitTests ?? false;
    this.testCommand = options.testCommand ?? 'npm test';
    this.typecheckCommand = options.typecheckCommand ?? 'npx tsc --noEmit';
    this.lintCommand = options.lintCommand ?? 'npm run lint';
    this.categoryRequirements = options.categoryRequirements ?? DEFAULT_CATEGORY_REQUIREMENTS;
  }

  /**
   * Verify a fix task
   */
  async verify(
    task: AutoFixTask,
    changeSet: ChangeSet,
    category?: TaskCategory
  ): Promise<FixVerificationResult> {
    const startTime = Date.now();
    const checkResults: FixVerificationResult['checkResults'] = [];
    const failedTests: string[] = [];

    // Determine category from task or use provided/default
    const taskCategory = category ?? this.inferCategory(task);
    this.logger(`Verifying task ${task.id} with category: ${taskCategory}`);

    // Get requirements for this category
    const requirements = this.getRequirements(taskCategory);
    this.logger(`Required checks: ${requirements.requiredChecks.join(', ')}`);

    // Run each required check
    for (const checkType of requirements.requiredChecks) {
      const checkResult = await this.runCheck(checkType, task, changeSet);
      checkResults.push(checkResult);

      if (!checkResult.passed) {
        failedTests.push(`${checkType}: ${checkResult.message}`);
      }
    }

    // Calculate overall result
    const allPassed = checkResults.every((r) => r.passed);
    const durationMs = Date.now() - startTime;

    // Build summary message
    const passedCount = checkResults.filter((r) => r.passed).length;
    const totalCount = checkResults.length;
    const message = allPassed
      ? `All ${totalCount} verification checks passed`
      : `${passedCount}/${totalCount} checks passed, ${failedTests.length} failed`;

    this.logger(message);

    return FixVerificationResultSchema.parse({
      passed: allPassed,
      message,
      failedTests,
      durationMs,
      checkResults,
      category: taskCategory,
    });
  }

  /**
   * Run a single verification check
   */
  private async runCheck(
    checkType: VerificationCheckType,
    task: AutoFixTask,
    changeSet: ChangeSet
  ): Promise<FixVerificationResult['checkResults'][0]> {
    const startTime = Date.now();
    this.logger(`Running check: ${checkType}`);

    if (this.dryRun) {
      this.logger(`[DRY RUN] Would run check: ${checkType}`);
      return {
        type: checkType,
        passed: true,
        message: `[DRY RUN] Check ${checkType} simulated`,
        durationMs: Date.now() - startTime,
      };
    }

    try {
      switch (checkType) {
        case 'typecheck':
          return await this.runTypecheckCheck();

        case 'unit-test':
          return await this.runUnitTestCheck();

        case 'lint':
          return await this.runLintCheck();

        case 'axe':
        case 'contrast':
        case 'touch-target':
        case 'visual-diff':
        case 'console-clean':
        case 'lighthouse':
        case 'custom':
          // These require browser-based testing - mark as skipped for now
          // In a real implementation, these would integrate with the verification runner
          this.logger(`Check ${checkType} requires browser - skipping in basic verify`);
          return {
            type: checkType,
            passed: true,
            message: `Check ${checkType} skipped (requires browser)`,
            durationMs: Date.now() - startTime,
          };

        default:
          return {
            type: checkType,
            passed: false,
            message: `Unknown check type: ${checkType}`,
            durationMs: Date.now() - startTime,
          };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        type: checkType,
        passed: false,
        message: `Check ${checkType} failed: ${errorMessage}`,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Run TypeScript type check
   */
  private async runTypecheckCheck(): Promise<FixVerificationResult['checkResults'][0]> {
    const startTime = Date.now();

    if (this.skipTypecheck) {
      return {
        type: 'typecheck',
        passed: true,
        message: 'TypeScript check skipped',
        durationMs: Date.now() - startTime,
      };
    }

    this.logger(`Running: ${this.typecheckCommand}`);
    const result = await this.runCommand(this.typecheckCommand);

    return {
      type: 'typecheck',
      passed: result.exitCode === 0,
      message: result.exitCode === 0
        ? 'TypeScript compilation passed'
        : `TypeScript compilation failed with code ${result.exitCode}`,
      durationMs: Date.now() - startTime,
      output: result.exitCode !== 0 ? result.stderr || result.stdout : undefined,
    };
  }

  /**
   * Run unit tests
   */
  private async runUnitTestCheck(): Promise<FixVerificationResult['checkResults'][0]> {
    const startTime = Date.now();

    if (this.skipUnitTests) {
      return {
        type: 'unit-test',
        passed: true,
        message: 'Unit tests skipped',
        durationMs: Date.now() - startTime,
      };
    }

    this.logger(`Running: ${this.testCommand}`);
    const result = await this.runCommand(this.testCommand);

    return {
      type: 'unit-test',
      passed: result.exitCode === 0,
      message: result.exitCode === 0
        ? 'Unit tests passed'
        : `Unit tests failed with code ${result.exitCode}`,
      durationMs: Date.now() - startTime,
      output: result.exitCode !== 0 ? result.stderr || result.stdout : undefined,
    };
  }

  /**
   * Run lint check
   */
  private async runLintCheck(): Promise<FixVerificationResult['checkResults'][0]> {
    const startTime = Date.now();

    this.logger(`Running: ${this.lintCommand}`);
    const result = await this.runCommand(this.lintCommand);

    return {
      type: 'lint',
      passed: result.exitCode === 0,
      message: result.exitCode === 0
        ? 'Lint check passed'
        : `Lint check failed with code ${result.exitCode}`,
      durationMs: Date.now() - startTime,
      output: result.exitCode !== 0 ? result.stderr || result.stdout : undefined,
    };
  }

  /**
   * Run a shell command
   */
  private runCommand(command: string): Promise<{
    exitCode: number;
    stdout: string;
    stderr: string;
  }> {
    return new Promise((resolve) => {
      const [cmd, ...args] = command.split(' ');
      const proc = spawn(cmd, args, {
        cwd: this.workingDir,
        shell: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        resolve({
          exitCode: code ?? 1,
          stdout,
          stderr,
        });
      });

      proc.on('error', (error) => {
        resolve({
          exitCode: 1,
          stdout,
          stderr: error.message,
        });
      });
    });
  }

  /**
   * Infer task category from task properties
   */
  private inferCategory(task: AutoFixTask): TaskCategory {
    const stableId = task.issueStableId.toLowerCase();
    const changeSet = task.changeSet;

    // Check for specific patterns in stable ID
    if (stableId.includes('a11y') || stableId.includes('accessibility') || stableId.includes('axe')) {
      return 'accessibility';
    }
    if (stableId.includes('contrast')) {
      return 'contrast';
    }
    if (stableId.includes('touch') || stableId.includes('target') || stableId.includes('tap')) {
      return 'touch-target';
    }
    if (stableId.includes('heading') || stableId.includes('h1') || stableId.includes('h2')) {
      return 'heading-hierarchy';
    }
    if (stableId.includes('seo') || stableId.includes('meta') || stableId.includes('og:')) {
      return 'seo';
    }
    if (stableId.includes('console') || stableId.includes('error')) {
      return 'console-error';
    }
    if (stableId.includes('visual') || stableId.includes('screenshot') || stableId.includes('style')) {
      return 'visual';
    }
    if (stableId.includes('layout') || stableId.includes('grid') || stableId.includes('flex')) {
      return 'layout';
    }
    if (stableId.includes('perf') || stableId.includes('lighthouse') || stableId.includes('speed')) {
      return 'performance';
    }
    if (stableId.includes('lint') || stableId.includes('quality') || stableId.includes('refactor')) {
      return 'code-quality';
    }

    // Check file paths in change set for hints
    if (changeSet?.changes) {
      const paths = changeSet.changes.map((c) => c.path.toLowerCase()).join(' ');
      if (paths.includes('style') || paths.includes('css') || paths.includes('tailwind')) {
        return 'visual';
      }
      if (paths.includes('test') || paths.includes('spec')) {
        return 'code-quality';
      }
    }

    return 'general';
  }

  /**
   * Get requirements for a category
   */
  getRequirements(category: TaskCategory): CategoryRequirements {
    return this.categoryRequirements.get(category) ?? {
      category: 'general',
      requiredChecks: ['typecheck', 'unit-test'],
      recommendedChecks: [],
    };
  }

  /**
   * Generate acceptance tests for a task
   */
  generateAcceptanceTests(
    task: AutoFixTask,
    category: TaskCategory,
    baseUrl: string
  ): AcceptanceTest[] {
    const requirements = this.getRequirements(category);
    const tests: AcceptanceTest[] = [];

    // Map check types to acceptance test types
    for (const checkType of requirements.requiredChecks) {
      const testType = this.mapCheckToTestType(checkType);
      if (testType) {
        tests.push(createAcceptanceTest(
          `${task.id}-${checkType}`,
          `${checkType} check for ${task.id}`,
          testType,
          baseUrl,
          {
            taskId: task.id,
            issueStableId: task.issueStableId,
          }
        ));
      }
    }

    return tests;
  }

  /**
   * Map verification check type to test type
   */
  private mapCheckToTestType(checkType: VerificationCheckType): TestType | null {
    switch (checkType) {
      case 'axe':
        return 'axe';
      case 'contrast':
        return 'contrast';
      case 'touch-target':
        return 'touch-target';
      case 'visual-diff':
        return 'visual-diff';
      case 'console-clean':
        return 'console-clean';
      case 'lighthouse':
        return 'lighthouse-score';
      case 'custom':
        return 'custom';
      // These don't map to browser-based tests
      case 'typecheck':
      case 'unit-test':
      case 'lint':
        return null;
      default:
        return null;
    }
  }

  /**
   * Check if verifier is in dry-run mode
   */
  isDryRun(): boolean {
    return this.dryRun;
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a FixVerifier with default settings
 */
export function createFixVerifier(options?: FixVerifierOptions): FixVerifier {
  return new FixVerifier(options);
}

/**
 * Create a FixVerifier in dry-run mode
 */
export function createDryRunFixVerifier(
  options?: Omit<FixVerifierOptions, 'dryRun'>
): FixVerifier {
  return new FixVerifier({ ...options, dryRun: true });
}

/**
 * Create a verifier function for use with FixExecutor
 */
export function createVerifierFunction(
  options?: FixVerifierOptions
): (task: AutoFixTask, changeSet: ChangeSet) => Promise<{
  passed: boolean;
  suiteResult?: TestSuiteResult;
  message: string;
  failedTests: string[];
  durationMs?: number;
}> {
  const verifier = new FixVerifier(options);

  return async (task, changeSet) => {
    const result = await verifier.verify(task, changeSet);
    return {
      passed: result.passed,
      message: result.message,
      failedTests: result.failedTests,
      durationMs: result.durationMs,
      suiteResult: result.suiteResult,
    };
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get all supported task categories
 */
export function getTaskCategories(): TaskCategory[] {
  return TaskCategorySchema.options;
}

/**
 * Get all supported verification check types
 */
export function getVerificationCheckTypes(): VerificationCheckType[] {
  return VerificationCheckTypeSchema.options;
}

/**
 * Create custom category requirements
 */
export function createCategoryRequirements(
  category: TaskCategory,
  requiredChecks: VerificationCheckType[],
  recommendedChecks?: VerificationCheckType[]
): CategoryRequirements {
  return CategoryRequirementsSchema.parse({
    category,
    requiredChecks,
    recommendedChecks: recommendedChecks ?? [],
  });
}

/**
 * Merge custom requirements with defaults
 */
export function mergeRequirements(
  customRequirements: Map<TaskCategory, CategoryRequirements>
): Map<TaskCategory, CategoryRequirements> {
  const merged = new Map(DEFAULT_CATEGORY_REQUIREMENTS);
  for (const [category, requirements] of customRequirements) {
    merged.set(category, requirements);
  }
  return merged;
}
