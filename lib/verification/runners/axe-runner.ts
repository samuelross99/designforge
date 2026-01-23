/**
 * DesignForge Axe Accessibility Verification Runner
 *
 * Runs axe-core accessibility tests on pages or specific selectors.
 * Asserts zero violations (or matches expected set).
 *
 * @module designforge/lib/verification/runners/axe-runner
 */

import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';
import AxeBuilder from '@axe-core/playwright';

// =============================================================================
// Types
// =============================================================================

/**
 * Axe runner configuration options.
 */
export interface AxeRunnerConfig {
  /** Include only specific rules (by ID) */
  rules?: string[];
  /** Exclude specific rules (by ID) */
  disableRules?: string[];
  /** Run only rules with specific tags */
  tags?: string[];
  /** Expected violation IDs that are allowed */
  expectedViolations?: string[];
  /** Target selector (if not using test.selector) */
  selector?: string;
  /** Include specific elements only */
  include?: string[];
  /** Exclude specific elements */
  exclude?: string[];
}

/**
 * Single axe violation.
 */
export interface AxeViolation {
  id: string;
  impact: 'minor' | 'moderate' | 'serious' | 'critical' | null;
  description: string;
  help: string;
  helpUrl: string;
  nodes: number;
}

// =============================================================================
// Axe Runner Implementation
// =============================================================================

/**
 * Run axe accessibility test on a page or selector.
 */
export const axeRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as AxeRunnerConfig;
    const selector = config.selector || test.selector;
    const expectedViolations = config.expectedViolations || [];

    // Build axe instance
    let axeBuilder = new AxeBuilder({ page });

    // Configure rules
    if (config.rules && config.rules.length > 0) {
      axeBuilder = axeBuilder.withRules(config.rules);
    }
    if (config.disableRules && config.disableRules.length > 0) {
      axeBuilder = axeBuilder.disableRules(config.disableRules);
    }
    if (config.tags && config.tags.length > 0) {
      axeBuilder = axeBuilder.withTags(config.tags);
    }

    // Configure scope
    if (selector) {
      axeBuilder = axeBuilder.include(selector);
    }
    if (config.include && config.include.length > 0) {
      for (const inc of config.include) {
        axeBuilder = axeBuilder.include(inc);
      }
    }
    if (config.exclude && config.exclude.length > 0) {
      for (const exc of config.exclude) {
        axeBuilder = axeBuilder.exclude(exc);
      }
    }

    // Run axe analysis
    const results = await axeBuilder.analyze();

    // Process violations
    const violations: AxeViolation[] = results.violations.map((v) => ({
      id: v.id,
      impact: v.impact as AxeViolation['impact'],
      description: v.description,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.length,
    }));

    // Filter out expected violations
    const unexpectedViolations = violations.filter(
      (v) => !expectedViolations.includes(v.id)
    );

    // Determine pass/fail
    const passed = unexpectedViolations.length === 0;

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      measurements: {
        totalViolations: violations.length,
        unexpectedViolations: unexpectedViolations.length,
        passedRules: results.passes.length,
        incompleteRules: results.incomplete.length,
        inapplicableRules: results.inapplicable.length,
      },
      data: {
        violations: unexpectedViolations,
        expectedViolations: expectedViolations,
        summary: {
          critical: violations.filter((v) => v.impact === 'critical').length,
          serious: violations.filter((v) => v.impact === 'serious').length,
          moderate: violations.filter((v) => v.impact === 'moderate').length,
          minor: violations.filter((v) => v.impact === 'minor').length,
        },
      },
    };

    // Build failure message if failed
    let failureMessage: string | undefined;
    if (!passed) {
      const violationSummary = unexpectedViolations
        .slice(0, 5)
        .map((v) => `- ${v.id} (${v.impact}): ${v.help} [${v.nodes} nodes]`)
        .join('\n');

      failureMessage = `Found ${unexpectedViolations.length} unexpected accessibility violation(s):\n${violationSummary}`;
      if (unexpectedViolations.length > 5) {
        failureMessage += `\n... and ${unexpectedViolations.length - 5} more`;
      }

      // Capture screenshot if configured
      if (options?.screenshotOnFailure && options.artifactsDir) {
        try {
          const fs = await import('fs');
          const path = await import('path');
          const screenshotDir = path.join(options.artifactsDir, 'screenshots');
          if (!fs.existsSync(screenshotDir)) {
            fs.mkdirSync(screenshotDir, { recursive: true });
          }
          const screenshotPath = path.join(screenshotDir, `${test.id}-axe-failure.png`);
          await page.screenshot({ path: screenshotPath, fullPage: true });
          evidence.screenshotPath = screenshotPath;
        } catch (screenshotError) {
          // Log screenshot capture failure but don't fail the test
          console.warn(
            `[axe-runner] Failed to capture failure screenshot for test ${test.id}:`,
            screenshotError instanceof Error ? screenshotError.message : String(screenshotError)
          );
        }
      }
    }

    return {
      passed,
      failureMessage,
      evidence,
    };
  } catch (error) {
    return {
      passed: false,
      errorMessage: error instanceof Error ? error.message : String(error),
      evidence: {
        errors: [error instanceof Error ? error.message : String(error)],
      },
    };
  }
};

// =============================================================================
// Registration
// =============================================================================

/**
 * Register the axe runner.
 */
export function registerAxeRunner(): void {
  registerRunner('axe', axeRunner);
}

// Auto-register on import
registerAxeRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create an axe test configuration.
 */
export function createAxeTestConfig(
  options: Partial<AxeRunnerConfig> = {}
): AxeRunnerConfig {
  return {
    rules: options.rules,
    disableRules: options.disableRules,
    tags: options.tags,
    expectedViolations: options.expectedViolations || [],
    selector: options.selector,
    include: options.include,
    exclude: options.exclude,
  };
}

/**
 * Common axe rule sets.
 */
export const AXE_RULE_SETS = {
  /** WCAG 2.0 Level A */
  wcag2a: ['wcag2a'],
  /** WCAG 2.0 Level AA */
  wcag2aa: ['wcag2aa'],
  /** WCAG 2.1 Level A */
  wcag21a: ['wcag21a'],
  /** WCAG 2.1 Level AA */
  wcag21aa: ['wcag21aa'],
  /** Best practices */
  bestPractice: ['best-practice'],
  /** All WCAG rules */
  allWcag: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
} as const;
