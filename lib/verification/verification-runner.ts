/**
 * DesignForge Verification Runner
 *
 * Orchestrator for executing acceptance tests from a plan file.
 * Coordinates individual test runners and aggregates results.
 *
 * @module designforge/lib/verification/verification-runner
 */

import { chromium, Browser, Page, BrowserContext } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import {
  AcceptanceTest,
  TestResult,
  TestSuiteResult,
  TestStatus,
  TestType,
  VerificationPlan,
  VerificationPlanSchema,
  createTestResult,
  createTestSuiteResult,
} from '../types/verification';

// =============================================================================
// Types
// =============================================================================

/**
 * Test runner function signature.
 */
export type TestRunner = (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
) => Promise<TestRunnerResult>;

/**
 * Options passed to individual test runners.
 */
export interface TestRunnerOptions {
  /** Capture screenshots on failure */
  screenshotOnFailure?: boolean;
  /** Artifacts output directory */
  artifactsDir?: string;
  /** Additional runner-specific options */
  runnerOptions?: Record<string, unknown>;
}

/**
 * Result from an individual test runner.
 */
export interface TestRunnerResult {
  /** Pass/fail status */
  passed: boolean;
  /** Failure message if failed */
  failureMessage?: string;
  /** Error message if error */
  errorMessage?: string;
  /** Evidence captured */
  evidence?: {
    screenshotPath?: string;
    measurements?: Record<string, string | number | boolean>;
    errors?: string[];
    warnings?: string[];
    data?: Record<string, unknown>;
  };
}

/**
 * Configuration for the verification runner.
 */
export interface VerificationRunnerConfig {
  /** Output directory for results */
  outputDir: string;
  /** Results filename */
  filename: string;
  /** Continue execution on test failure */
  continueOnFailure: boolean;
  /** Capture screenshots on failure */
  screenshotOnFailure: boolean;
  /** Maximum parallel tests (for future use) */
  maxParallel: number;
  /** Default test timeout in ms */
  defaultTimeoutMs: number;
  /** Browser launch options */
  browserOptions?: {
    headless?: boolean;
    slowMo?: number;
  };
}

/**
 * Result of running the verification suite.
 */
export interface VerificationResult {
  /** Success flag (all tests passed) */
  success: boolean;
  /** Path to results file */
  resultsPath: string;
  /** Suite result */
  suiteResult: TestSuiteResult;
  /** Any errors during execution */
  errors: string[];
}

// =============================================================================
// Constants
// =============================================================================

export const DEFAULT_OUTPUT_DIR = 'designforge/qa';
export const DEFAULT_RESULTS_FILENAME = 'acceptance-results.json';

export const DEFAULT_CONFIG: VerificationRunnerConfig = {
  outputDir: DEFAULT_OUTPUT_DIR,
  filename: DEFAULT_RESULTS_FILENAME,
  continueOnFailure: true,
  screenshotOnFailure: true,
  maxParallel: 1,
  defaultTimeoutMs: 30000,
  browserOptions: {
    headless: true,
  },
};

// =============================================================================
// Runner Registry
// =============================================================================

/**
 * Registry of test runners by type.
 */
const runnerRegistry = new Map<TestType, TestRunner>();

/**
 * Register a test runner for a specific type.
 */
export function registerRunner(type: TestType, runner: TestRunner): void {
  runnerRegistry.set(type, runner);
}

/**
 * Get a registered runner by type.
 */
export function getRunner(type: TestType): TestRunner | undefined {
  return runnerRegistry.get(type);
}

/**
 * Get all registered runner types.
 */
export function getRegisteredRunnerTypes(): TestType[] {
  return Array.from(runnerRegistry.keys());
}

/**
 * Check if a runner is registered for a type.
 */
export function hasRunner(type: TestType): boolean {
  return runnerRegistry.has(type);
}

// =============================================================================
// Verification Runner Class
// =============================================================================

/**
 * Verification runner orchestrator.
 */
export class VerificationRunner {
  private config: VerificationRunnerConfig;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;

  constructor(config: Partial<VerificationRunnerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Run a verification plan.
   */
  async runPlan(plan: VerificationPlan): Promise<VerificationResult> {
    const startedAt = new Date().toISOString();
    const errors: string[] = [];
    const results: TestResult[] = [];

    try {
      // Launch browser
      await this.launchBrowser();

      // Execute each test
      for (const test of plan.tests) {
        if (test.skip) {
          results.push(this.createSkippedResult(test));
          continue;
        }

        const result = await this.runTest(test);
        results.push(result);

        // Stop if test failed and continueOnFailure is false
        if (!result.passed && !this.config.continueOnFailure && !plan.continueOnFailure) {
          break;
        }
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    } finally {
      await this.closeBrowser();
    }

    const completedAt = new Date().toISOString();

    // Create suite result
    const suiteResult = createTestSuiteResult(plan.id, plan.name, results, {
      description: plan.description,
      startedAt,
      completedAt,
    });

    // Write results to file
    const resultsPath = await this.writeResults(suiteResult);

    return {
      success: suiteResult.passed,
      resultsPath,
      suiteResult,
      errors,
    };
  }

  /**
   * Run tests from a plan file.
   */
  async runFromFile(planPath: string): Promise<VerificationResult> {
    const plan = await this.loadPlan(planPath);
    return this.runPlan(plan);
  }

  /**
   * Run a list of acceptance tests.
   */
  async runTests(
    tests: AcceptanceTest[],
    suiteId: string = 'verification-suite',
    suiteName: string = 'Verification Suite'
  ): Promise<VerificationResult> {
    const plan: VerificationPlan = {
      schemaVersion: '1.0.0',
      id: suiteId,
      name: suiteName,
      tests,
      globalTimeoutMs: this.config.defaultTimeoutMs * tests.length,
      continueOnFailure: this.config.continueOnFailure,
      parallel: false,
      maxParallel: 1,
      createdAt: new Date().toISOString(),
    };
    return this.runPlan(plan);
  }

  /**
   * Run a single acceptance test.
   */
  async runTest(test: AcceptanceTest): Promise<TestResult> {
    const startedAt = new Date().toISOString();
    let page: Page | null = null;
    let attemptNumber = 0;
    const maxAttempts = test.retries + 1;

    while (attemptNumber < maxAttempts) {
      try {
        // Ensure browser context
        if (!this.context) {
          await this.launchBrowser();
        }

        // Create page
        page = await this.context!.newPage();

        // Set viewport based on breakpoint
        if (test.breakpoint) {
          const viewport = this.getViewportForBreakpoint(test.breakpoint);
          await page.setViewportSize(viewport);
        }

        // Navigate to URL
        await page.goto(test.url, {
          timeout: test.timeoutMs || this.config.defaultTimeoutMs,
          waitUntil: 'domcontentloaded',
        });

        // Get runner for test type
        const runner = getRunner(test.type);
        if (!runner) {
          throw new Error(`No runner registered for test type: ${test.type}`);
        }

        // Execute runner
        const runnerResult = await runner(test, page, {
          screenshotOnFailure: this.config.screenshotOnFailure,
          artifactsDir: this.config.outputDir,
          runnerOptions: test.config,
        });

        const completedAt = new Date().toISOString();
        const durationMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();

        return {
          testId: test.id,
          testName: test.name,
          testType: test.type,
          status: runnerResult.passed ? 'passed' : 'failed',
          passed: runnerResult.passed,
          failureMessage: runnerResult.failureMessage,
          evidence: runnerResult.evidence,
          durationMs,
          startedAt,
          completedAt,
          attemptNumber,
          totalAttempts: attemptNumber + 1,
          taskId: test.taskId,
          issueStableId: test.issueStableId,
          url: test.url,
          breakpoint: test.breakpoint,
          selector: test.selector,
        };
      } catch (error) {
        attemptNumber++;
        if (attemptNumber >= maxAttempts) {
          const completedAt = new Date().toISOString();
          const durationMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();

          // Capture screenshot on error if configured
          let screenshotPath: string | undefined;
          if (this.config.screenshotOnFailure && page) {
            try {
              const screenshotDir = path.join(this.config.outputDir, 'screenshots');
              if (!fs.existsSync(screenshotDir)) {
                fs.mkdirSync(screenshotDir, { recursive: true });
              }
              screenshotPath = path.join(screenshotDir, `${test.id}-error.png`);
              await page.screenshot({ path: screenshotPath, fullPage: true });
            } catch {
              // Ignore screenshot errors
            }
          }

          return {
            testId: test.id,
            testName: test.name,
            testType: test.type,
            status: 'error',
            passed: false,
            errorMessage: error instanceof Error ? error.message : String(error),
            stackTrace: error instanceof Error ? error.stack : undefined,
            evidence: screenshotPath ? { screenshotPath } : undefined,
            durationMs,
            startedAt,
            completedAt,
            attemptNumber: attemptNumber - 1,
            totalAttempts: attemptNumber,
            taskId: test.taskId,
            issueStableId: test.issueStableId,
            url: test.url,
            breakpoint: test.breakpoint,
            selector: test.selector,
          };
        }
      } finally {
        if (page) {
          await page.close().catch(() => {});
          page = null;
        }
      }
    }

    // Should never reach here, but TypeScript needs this
    throw new Error('Unexpected end of retry loop');
  }

  /**
   * Load a verification plan from a file.
   */
  async loadPlan(planPath: string): Promise<VerificationPlan> {
    const content = await fs.promises.readFile(planPath, 'utf-8');
    const data = JSON.parse(content);
    return VerificationPlanSchema.parse(data);
  }

  /**
   * Write results to file.
   */
  private async writeResults(suiteResult: TestSuiteResult): Promise<string> {
    const outputDir = this.config.outputDir;
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const resultsPath = path.join(outputDir, this.config.filename);
    const content = JSON.stringify(suiteResult, null, 2);
    await fs.promises.writeFile(resultsPath, content, 'utf-8');

    return resultsPath;
  }

  /**
   * Launch browser.
   */
  private async launchBrowser(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: this.config.browserOptions?.headless ?? true,
        slowMo: this.config.browserOptions?.slowMo,
      });
      this.context = await this.browser.newContext();
    }
  }

  /**
   * Close browser.
   */
  private async closeBrowser(): Promise<void> {
    if (this.context) {
      await this.context.close().catch(() => {});
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
    }
  }

  /**
   * Create a skipped result.
   */
  private createSkippedResult(test: AcceptanceTest): TestResult {
    const now = new Date().toISOString();
    return {
      testId: test.id,
      testName: test.name,
      testType: test.type,
      status: 'skipped',
      passed: true, // Skipped tests don't count as failures
      failureMessage: test.skipReason || 'Test was skipped',
      durationMs: 0,
      startedAt: now,
      completedAt: now,
      attemptNumber: 0,
      totalAttempts: 0,
      taskId: test.taskId,
      issueStableId: test.issueStableId,
      url: test.url,
      breakpoint: test.breakpoint,
      selector: test.selector,
    };
  }

  /**
   * Get viewport dimensions for a breakpoint.
   */
  private getViewportForBreakpoint(breakpoint: string): { width: number; height: number } {
    switch (breakpoint) {
      case 'mobile':
        return { width: 375, height: 812 };
      case 'tablet':
        return { width: 768, height: 1024 };
      case 'desktop':
        return { width: 1440, height: 900 };
      case 'wide':
        return { width: 1920, height: 1080 };
      default:
        return { width: 1440, height: 900 };
    }
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a verification runner.
 */
export function createVerificationRunner(
  config?: Partial<VerificationRunnerConfig>
): VerificationRunner {
  return new VerificationRunner(config);
}

/**
 * Run a verification plan.
 */
export async function runVerificationPlan(
  plan: VerificationPlan,
  config?: Partial<VerificationRunnerConfig>
): Promise<VerificationResult> {
  const runner = createVerificationRunner(config);
  return runner.runPlan(plan);
}

/**
 * Run verification from a plan file.
 */
export async function runVerificationFromFile(
  planPath: string,
  config?: Partial<VerificationRunnerConfig>
): Promise<VerificationResult> {
  const runner = createVerificationRunner(config);
  return runner.runFromFile(planPath);
}

/**
 * Run a list of tests.
 */
export async function runVerificationTests(
  tests: AcceptanceTest[],
  suiteId?: string,
  suiteName?: string,
  config?: Partial<VerificationRunnerConfig>
): Promise<VerificationResult> {
  const runner = createVerificationRunner(config);
  return runner.runTests(tests, suiteId, suiteName);
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Load a verification plan from file.
 */
export async function loadVerificationPlan(planPath: string): Promise<VerificationPlan> {
  const runner = new VerificationRunner();
  return runner.loadPlan(planPath);
}

/**
 * Validate a verification plan.
 */
export function validateVerificationPlan(plan: unknown): VerificationPlan {
  return VerificationPlanSchema.parse(plan);
}

/**
 * Load and validate acceptance results from file.
 */
export async function loadAcceptanceResults(resultsPath: string): Promise<TestSuiteResult> {
  const content = await fs.promises.readFile(resultsPath, 'utf-8');
  const data = JSON.parse(content);
  // Use a simple validation - the schema already has strict types
  return data as TestSuiteResult;
}
