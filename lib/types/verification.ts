/**
 * DesignForge Verification Types
 *
 * Zod schemas and TypeScript types for acceptance tests and verification results.
 * Provides uniform result structure across all test types.
 *
 * @module designforge/lib/types/verification
 */

import { z } from 'zod';
import { SeveritySchema } from './config';

// =============================================================================
// Test Type Definitions
// =============================================================================

/**
 * Supported test types.
 */
export const TestTypeSchema = z.enum([
  'axe',
  'contrast',
  'touch-target',
  'visual-diff',
  'console-clean',
  'lighthouse-score',
  'heading-hierarchy',
  'seo',
  'custom',
]);
export type TestType = z.infer<typeof TestTypeSchema>;

/**
 * Test status.
 */
export const TestStatusSchema = z.enum([
  'passed',
  'failed',
  'skipped',
  'error',
]);
export type TestStatus = z.infer<typeof TestStatusSchema>;

// =============================================================================
// Test Configuration Schemas
// =============================================================================

/**
 * Axe test configuration.
 */
export const AxeTestConfigSchema = z.object({
  /** Selectors to include in analysis */
  include: z.array(z.string()).optional(),
  /** Selectors to exclude from analysis */
  exclude: z.array(z.string()).optional(),
  /** Rule IDs to enable */
  rules: z.array(z.string()).optional(),
  /** Rule IDs to disable */
  disabledRules: z.array(z.string()).optional(),
  /** Standard to test against (wcag2a, wcag2aa, wcag21aa, best-practice) */
  standard: z.string().optional(),
  /** Expected violation count (0 for clean) */
  expectedViolations: z.number().int().nonnegative().optional(),
});
export type AxeTestConfig = z.infer<typeof AxeTestConfigSchema>;

/**
 * Contrast test configuration.
 */
export const ContrastTestConfigSchema = z.object({
  /** Selectors to check contrast for */
  selectors: z.array(z.string()).optional(),
  /** Minimum contrast ratio for normal text */
  minRatioNormal: z.number().positive().default(4.5),
  /** Minimum contrast ratio for large text */
  minRatioLarge: z.number().positive().default(3),
  /** Large text threshold in pixels */
  largeTextThreshold: z.number().positive().default(18),
});
export type ContrastTestConfig = z.infer<typeof ContrastTestConfigSchema>;

/**
 * Touch target test configuration.
 */
export const TouchTargetTestConfigSchema = z.object({
  /** Selectors to check touch targets for */
  selectors: z.array(z.string()).optional(),
  /** Minimum width in pixels */
  minWidth: z.number().positive().default(44),
  /** Minimum height in pixels */
  minHeight: z.number().positive().default(44),
  /** Check for overlapping targets */
  checkOverlap: z.boolean().default(true),
});
export type TouchTargetTestConfig = z.infer<typeof TouchTargetTestConfigSchema>;

/**
 * Visual diff test configuration.
 */
export const VisualDiffTestConfigSchema = z.object({
  /** Path to baseline image */
  baselinePath: z.string(),
  /** Maximum allowed diff score (0-1) */
  maxDiffScore: z.number().min(0).max(1).default(0),
  /** Pixel match threshold */
  pixelThreshold: z.number().min(0).max(1).default(0.1),
  /** Mask IDs to apply */
  maskIds: z.array(z.string()).optional(),
  /** Ignore anti-aliasing */
  ignoreAntialiasing: z.boolean().default(true),
});
export type VisualDiffTestConfig = z.infer<typeof VisualDiffTestConfigSchema>;

/**
 * Console clean test configuration.
 */
export const ConsoleCleanTestConfigSchema = z.object({
  /** Allow console.warn */
  allowWarnings: z.boolean().default(false),
  /** Maximum allowed warnings */
  maxWarnings: z.number().int().nonnegative().default(0),
  /** Allow console.info */
  allowInfo: z.boolean().default(true),
  /** Patterns to ignore */
  ignorePatterns: z.array(z.string()).optional(),
});
export type ConsoleCleanTestConfig = z.infer<typeof ConsoleCleanTestConfigSchema>;

/**
 * Lighthouse score test configuration.
 */
export const LighthouseTestConfigSchema = z.object({
  /** Minimum performance score */
  minPerformance: z.number().min(0).max(100).optional(),
  /** Minimum accessibility score */
  minAccessibility: z.number().min(0).max(100).optional(),
  /** Minimum best practices score */
  minBestPractices: z.number().min(0).max(100).optional(),
  /** Minimum SEO score */
  minSeo: z.number().min(0).max(100).optional(),
  /** Device type */
  device: z.enum(['mobile', 'desktop']).default('mobile'),
  /** Throttling preset */
  throttling: z.enum(['simulated', 'devtools', 'none']).default('simulated'),
});
export type LighthouseTestConfig = z.infer<typeof LighthouseTestConfigSchema>;

/**
 * SEO test configuration.
 */
export const SeoTestConfigSchema = z.object({
  /** Check meta title */
  checkTitle: z.boolean().default(true),
  /** Check meta description */
  checkDescription: z.boolean().default(true),
  /** Check canonical URL */
  checkCanonical: z.boolean().default(true),
  /** Check OpenGraph tags */
  checkOpenGraph: z.boolean().default(false),
  /** Minimum title length */
  minTitleLength: z.number().int().positive().default(10),
  /** Maximum title length */
  maxTitleLength: z.number().int().positive().default(60),
  /** Minimum description length */
  minDescriptionLength: z.number().int().positive().default(50),
  /** Maximum description length */
  maxDescriptionLength: z.number().int().positive().default(160),
});
export type SeoTestConfig = z.infer<typeof SeoTestConfigSchema>;

/**
 * Heading hierarchy test configuration.
 */
export const HeadingTestConfigSchema = z.object({
  /** Require single H1 */
  requireSingleH1: z.boolean().default(true),
  /** Check for skipped levels */
  checkSkippedLevels: z.boolean().default(true),
  /** Check for empty headings */
  checkEmptyHeadings: z.boolean().default(true),
});
export type HeadingTestConfig = z.infer<typeof HeadingTestConfigSchema>;

/**
 * Custom test configuration.
 */
export const CustomTestConfigSchema = z.object({
  /** Selector to check exists */
  selector: z.string().optional(),
  /** Expected element count */
  expectedCount: z.number().int().nonnegative().optional(),
  /** Custom assertion name */
  assertionName: z.string(),
  /** Custom assertion parameters */
  params: z.record(z.string(), z.unknown()).optional(),
});
export type CustomTestConfig = z.infer<typeof CustomTestConfigSchema>;

/**
 * Union of all test configurations.
 */
export const TestConfigSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('axe'), config: AxeTestConfigSchema.optional() }),
  z.object({ type: z.literal('contrast'), config: ContrastTestConfigSchema.optional() }),
  z.object({ type: z.literal('touch-target'), config: TouchTargetTestConfigSchema.optional() }),
  z.object({ type: z.literal('visual-diff'), config: VisualDiffTestConfigSchema }),
  z.object({ type: z.literal('console-clean'), config: ConsoleCleanTestConfigSchema.optional() }),
  z.object({ type: z.literal('lighthouse-score'), config: LighthouseTestConfigSchema.optional() }),
  z.object({ type: z.literal('heading-hierarchy'), config: HeadingTestConfigSchema.optional() }),
  z.object({ type: z.literal('seo'), config: SeoTestConfigSchema.optional() }),
  z.object({ type: z.literal('custom'), config: CustomTestConfigSchema }),
]);
export type TestConfig = z.infer<typeof TestConfigSchema>;

// =============================================================================
// Acceptance Test Schema
// =============================================================================

/**
 * An individual acceptance test definition.
 */
export const AcceptanceTestSchema = z.object({
  /** Unique test ID */
  id: z.string().min(1),
  /** Human-readable test name */
  name: z.string().min(1),
  /** Test description */
  description: z.string().optional(),
  /** Test type */
  type: TestTypeSchema,
  /** Target URL to test */
  url: z.string().url(),
  /** Breakpoint to test at */
  breakpoint: z.enum(['mobile', 'tablet', 'desktop', 'wide']).optional(),
  /** Selector scope (if applicable) */
  selector: z.string().optional(),
  /** Test-specific configuration */
  config: z.record(z.string(), z.unknown()).optional(),
  /** Associated plan task ID */
  taskId: z.string().optional(),
  /** Associated issue stable ID */
  issueStableId: z.string().optional(),
  /** Expected severity if test fails */
  failSeverity: SeveritySchema.default('high'),
  /** Test timeout in milliseconds */
  timeoutMs: z.number().int().positive().default(30000),
  /** Number of retries on failure */
  retries: z.number().int().nonnegative().default(0),
  /** Skip this test */
  skip: z.boolean().default(false),
  /** Skip reason */
  skipReason: z.string().optional(),
  /** Test tags for filtering */
  tags: z.array(z.string()).optional(),
  /** Test metadata */
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type AcceptanceTest = z.infer<typeof AcceptanceTestSchema>;

// =============================================================================
// Test Evidence Schema
// =============================================================================

/**
 * Evidence captured during test execution.
 */
export const TestEvidenceSchema = z.object({
  /** Screenshot path */
  screenshotPath: z.string().optional(),
  /** Console log path */
  consoleLogPath: z.string().optional(),
  /** Network log path */
  networkLogPath: z.string().optional(),
  /** Diff image path */
  diffImagePath: z.string().optional(),
  /** HTML report path */
  htmlReportPath: z.string().optional(),
  /** JSON report path */
  jsonReportPath: z.string().optional(),
  /** Measured values (e.g., contrast ratio, dimensions) */
  measurements: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  /** Captured element selectors */
  elements: z.array(z.string()).optional(),
  /** Captured error messages */
  errors: z.array(z.string()).optional(),
  /** Captured warning messages */
  warnings: z.array(z.string()).optional(),
  /** Additional evidence data */
  data: z.record(z.string(), z.unknown()).optional(),
});
export type TestEvidence = z.infer<typeof TestEvidenceSchema>;

// =============================================================================
// Test Result Schema
// =============================================================================

/**
 * Result of a single test execution.
 */
export const TestResultSchema = z.object({
  /** Test ID (references AcceptanceTest.id) */
  testId: z.string().min(1),
  /** Test name */
  testName: z.string().min(1),
  /** Test type */
  testType: TestTypeSchema,
  /** Test status */
  status: TestStatusSchema,
  /** Pass/fail determination */
  passed: z.boolean(),
  /** Failure message (if failed) */
  failureMessage: z.string().optional(),
  /** Error details (if error) */
  errorMessage: z.string().optional(),
  /** Stack trace (if error) */
  stackTrace: z.string().optional(),
  /** Test evidence */
  evidence: TestEvidenceSchema.optional(),
  /** Test duration in milliseconds */
  durationMs: z.number().nonnegative(),
  /** Start timestamp */
  startedAt: z.string().datetime(),
  /** End timestamp */
  completedAt: z.string().datetime(),
  /** Retry attempt number (0 = first attempt) */
  attemptNumber: z.number().int().nonnegative().default(0),
  /** Total attempts made */
  totalAttempts: z.number().int().positive().default(1),
  /** Associated plan task ID */
  taskId: z.string().optional(),
  /** Associated issue stable ID */
  issueStableId: z.string().optional(),
  /** Test URL */
  url: z.string().optional(),
  /** Test breakpoint */
  breakpoint: z.enum(['mobile', 'tablet', 'desktop', 'wide']).optional(),
  /** Test selector */
  selector: z.string().optional(),
});
export type TestResult = z.infer<typeof TestResultSchema>;

// =============================================================================
// Test Suite Result Schema
// =============================================================================

/**
 * Summary counts for a test suite.
 */
export const TestSuiteSummarySchema = z.object({
  /** Total tests */
  total: z.number().int().nonnegative(),
  /** Passed tests */
  passed: z.number().int().nonnegative(),
  /** Failed tests */
  failed: z.number().int().nonnegative(),
  /** Skipped tests */
  skipped: z.number().int().nonnegative(),
  /** Error tests */
  errored: z.number().int().nonnegative(),
  /** Pass rate (0-1) */
  passRate: z.number().min(0).max(1),
});
export type TestSuiteSummary = z.infer<typeof TestSuiteSummarySchema>;

/**
 * Counts by test type.
 */
export const TestTypeCountsSchema = z.object({
  axe: z.number().int().nonnegative().default(0),
  contrast: z.number().int().nonnegative().default(0),
  'touch-target': z.number().int().nonnegative().default(0),
  'visual-diff': z.number().int().nonnegative().default(0),
  'console-clean': z.number().int().nonnegative().default(0),
  'lighthouse-score': z.number().int().nonnegative().default(0),
  'heading-hierarchy': z.number().int().nonnegative().default(0),
  seo: z.number().int().nonnegative().default(0),
  custom: z.number().int().nonnegative().default(0),
});
export type TestTypeCounts = z.infer<typeof TestTypeCountsSchema>;

/**
 * Result of running a test suite.
 */
export const TestSuiteResultSchema = z.object({
  /** Schema version for compatibility */
  schemaVersion: z.string().default('1.0.0'),
  /** Suite ID */
  suiteId: z.string().min(1),
  /** Suite name */
  suiteName: z.string().min(1),
  /** Suite description */
  description: z.string().optional(),
  /** Overall suite status */
  status: TestStatusSchema,
  /** Overall pass/fail */
  passed: z.boolean(),
  /** Individual test results */
  results: z.array(TestResultSchema),
  /** Summary counts */
  summary: TestSuiteSummarySchema,
  /** Counts by test type */
  byType: TestTypeCountsSchema,
  /** Failed test IDs */
  failedTests: z.array(z.string()),
  /** Error test IDs */
  erroredTests: z.array(z.string()),
  /** Skipped test IDs */
  skippedTests: z.array(z.string()),
  /** Total duration in milliseconds */
  durationMs: z.number().nonnegative(),
  /** Start timestamp */
  startedAt: z.string().datetime(),
  /** End timestamp */
  completedAt: z.string().datetime(),
  /** Environment info */
  environment: z.object({
    node: z.string().optional(),
    platform: z.string().optional(),
    browser: z.string().optional(),
    ci: z.boolean().optional(),
  }).optional(),
  /** Git info */
  git: z.object({
    branch: z.string().optional(),
    commit: z.string().optional(),
  }).optional(),
  /** Plan file path (if tests came from a plan) */
  planPath: z.string().optional(),
  /** Output path for results */
  outputPath: z.string().optional(),
  /** Associated task IDs (aggregated from tests) */
  taskIds: z.array(z.string()).optional(),
  /** Associated issue stable IDs (aggregated from tests) */
  issueStableIds: z.array(z.string()).optional(),
});
export type TestSuiteResult = z.infer<typeof TestSuiteResultSchema>;

// =============================================================================
// Verification Plan Schema
// =============================================================================

/**
 * A verification plan containing multiple acceptance tests.
 */
export const VerificationPlanSchema = z.object({
  /** Schema version */
  schemaVersion: z.string().default('1.0.0'),
  /** Plan ID */
  id: z.string().min(1),
  /** Plan name */
  name: z.string().min(1),
  /** Plan description */
  description: z.string().optional(),
  /** Acceptance tests in this plan */
  tests: z.array(AcceptanceTestSchema),
  /** Global timeout for all tests */
  globalTimeoutMs: z.number().int().positive().default(300000),
  /** Continue on failure */
  continueOnFailure: z.boolean().default(true),
  /** Parallel execution */
  parallel: z.boolean().default(false),
  /** Maximum parallel tests */
  maxParallel: z.number().int().positive().default(4),
  /** Plan created at */
  createdAt: z.string().datetime(),
  /** Plan updated at */
  updatedAt: z.string().datetime().optional(),
  /** Plan metadata */
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type VerificationPlan = z.infer<typeof VerificationPlanSchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create an empty test suite summary.
 */
export function createEmptyTestSuiteSummary(): TestSuiteSummary {
  return {
    total: 0,
    passed: 0,
    failed: 0,
    skipped: 0,
    errored: 0,
    passRate: 0,
  };
}

/**
 * Create empty test type counts.
 */
export function createEmptyTestTypeCounts(): TestTypeCounts {
  return {
    axe: 0,
    contrast: 0,
    'touch-target': 0,
    'visual-diff': 0,
    'console-clean': 0,
    'lighthouse-score': 0,
    'heading-hierarchy': 0,
    seo: 0,
    custom: 0,
  };
}

/**
 * Create a test result.
 */
export function createTestResult(
  test: AcceptanceTest,
  status: TestStatus,
  options: {
    passed?: boolean;
    failureMessage?: string;
    errorMessage?: string;
    evidence?: TestEvidence;
    durationMs?: number;
    startedAt?: string;
    completedAt?: string;
    attemptNumber?: number;
    totalAttempts?: number;
  } = {}
): TestResult {
  const now = new Date().toISOString();
  return {
    testId: test.id,
    testName: test.name,
    testType: test.type,
    status,
    passed: options.passed ?? status === 'passed',
    failureMessage: options.failureMessage,
    errorMessage: options.errorMessage,
    evidence: options.evidence,
    durationMs: options.durationMs ?? 0,
    startedAt: options.startedAt ?? now,
    completedAt: options.completedAt ?? now,
    attemptNumber: options.attemptNumber ?? 0,
    totalAttempts: options.totalAttempts ?? 1,
    taskId: test.taskId,
    issueStableId: test.issueStableId,
    url: test.url,
    breakpoint: test.breakpoint,
    selector: test.selector,
  };
}

/**
 * Create a test suite result from individual results.
 */
export function createTestSuiteResult(
  suiteId: string,
  suiteName: string,
  results: TestResult[],
  options: {
    description?: string;
    startedAt?: string;
    completedAt?: string;
    environment?: TestSuiteResult['environment'];
    git?: TestSuiteResult['git'];
    planPath?: string;
    outputPath?: string;
  } = {}
): TestSuiteResult {
  const now = new Date().toISOString();

  // Calculate summary
  const summary = createEmptyTestSuiteSummary();
  const byType = createEmptyTestTypeCounts();
  const failedTests: string[] = [];
  const erroredTests: string[] = [];
  const skippedTests: string[] = [];
  const taskIds = new Set<string>();
  const issueStableIds = new Set<string>();
  let totalDuration = 0;

  for (const result of results) {
    summary.total++;
    totalDuration += result.durationMs;
    byType[result.testType]++;

    if (result.taskId) taskIds.add(result.taskId);
    if (result.issueStableId) issueStableIds.add(result.issueStableId);

    switch (result.status) {
      case 'passed':
        summary.passed++;
        break;
      case 'failed':
        summary.failed++;
        failedTests.push(result.testId);
        break;
      case 'skipped':
        summary.skipped++;
        skippedTests.push(result.testId);
        break;
      case 'error':
        summary.errored++;
        erroredTests.push(result.testId);
        break;
    }
  }

  summary.passRate = summary.total > 0 ? summary.passed / summary.total : 0;

  // Determine overall status
  let status: TestStatus = 'passed';
  if (summary.errored > 0) status = 'error';
  else if (summary.failed > 0) status = 'failed';
  else if (summary.passed === 0 && summary.skipped > 0) status = 'skipped';

  return {
    schemaVersion: '1.0.0',
    suiteId,
    suiteName,
    description: options.description,
    status,
    passed: status === 'passed' || status === 'skipped',
    results,
    summary,
    byType,
    failedTests,
    erroredTests,
    skippedTests,
    durationMs: totalDuration,
    startedAt: options.startedAt ?? now,
    completedAt: options.completedAt ?? now,
    environment: options.environment,
    git: options.git,
    planPath: options.planPath,
    outputPath: options.outputPath,
    taskIds: taskIds.size > 0 ? Array.from(taskIds) : undefined,
    issueStableIds: issueStableIds.size > 0 ? Array.from(issueStableIds) : undefined,
  };
}

/**
 * Create an acceptance test.
 */
export function createAcceptanceTest(
  id: string,
  name: string,
  type: TestType,
  url: string,
  options: Partial<Omit<AcceptanceTest, 'id' | 'name' | 'type' | 'url'>> = {}
): AcceptanceTest {
  return {
    id,
    name,
    type,
    url,
    failSeverity: options.failSeverity ?? 'high',
    timeoutMs: options.timeoutMs ?? 30000,
    retries: options.retries ?? 0,
    skip: options.skip ?? false,
    ...options,
  };
}

/**
 * Create a verification plan.
 */
export function createVerificationPlan(
  id: string,
  name: string,
  tests: AcceptanceTest[],
  options: Partial<Omit<VerificationPlan, 'id' | 'name' | 'tests' | 'createdAt'>> = {}
): VerificationPlan {
  const now = new Date().toISOString();
  return {
    schemaVersion: '1.0.0',
    id,
    name,
    tests,
    globalTimeoutMs: options.globalTimeoutMs ?? 300000,
    continueOnFailure: options.continueOnFailure ?? true,
    parallel: options.parallel ?? false,
    maxParallel: options.maxParallel ?? 4,
    createdAt: now,
    ...options,
  };
}
