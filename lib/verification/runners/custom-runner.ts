/**
 * DesignForge Custom Assertion Verification Runner
 *
 * Runs predefined assertions over page state. Supports common checks like
 * selector existence, element count, text content, and attribute validation.
 *
 * IMPORTANT: No arbitrary code execution - only predefined assertions are allowed.
 *
 * @module designforge/lib/verification/runners/custom-runner
 */

import type { Page, ElementHandle } from 'playwright';
import type { AcceptanceTest, CustomTestConfig } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';

// =============================================================================
// Types
// =============================================================================

/**
 * Built-in assertion types.
 */
export type BuiltinAssertionType =
  | 'selector-exists'
  | 'selector-not-exists'
  | 'selector-count'
  | 'selector-visible'
  | 'selector-hidden'
  | 'text-contains'
  | 'text-equals'
  | 'attribute-equals'
  | 'attribute-contains'
  | 'has-class'
  | 'page-title-contains'
  | 'page-title-equals'
  | 'url-contains'
  | 'url-matches';

/**
 * Assertion function signature.
 */
export type AssertionFunction = (
  page: Page,
  config: CustomTestConfig
) => Promise<AssertionResult>;

/**
 * Assertion result.
 */
export interface AssertionResult {
  passed: boolean;
  message?: string;
  actual?: unknown;
  expected?: unknown;
}

/**
 * Custom runner configuration.
 */
export interface CustomRunnerConfig extends CustomTestConfig {
  /** Timeout for assertions in milliseconds */
  assertionTimeoutMs?: number;
  /** Take screenshot on failure */
  screenshotOnFailure?: boolean;
}

// =============================================================================
// Constants
// =============================================================================

/**
 * Default configuration values.
 */
export const CUSTOM_DEFAULTS = {
  ASSERTION_TIMEOUT_MS: 5000,
  SCREENSHOT_ON_FAILURE: false,
} as const;

// =============================================================================
// Assertion Registry
// =============================================================================

/**
 * Registry of built-in assertions.
 */
const assertionRegistry = new Map<string, AssertionFunction>();

/**
 * Register a custom assertion.
 */
export function registerAssertion(name: string, fn: AssertionFunction): void {
  assertionRegistry.set(name, fn);
}

/**
 * Get a registered assertion.
 */
export function getAssertion(name: string): AssertionFunction | undefined {
  return assertionRegistry.get(name);
}

/**
 * Check if an assertion is registered.
 */
export function hasAssertion(name: string): boolean {
  return assertionRegistry.has(name);
}

/**
 * Get all registered assertion names.
 */
export function getRegisteredAssertions(): string[] {
  return Array.from(assertionRegistry.keys());
}

// =============================================================================
// Built-in Assertions
// =============================================================================

/**
 * Assert selector exists on page.
 */
async function selectorExists(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }

  const elements = await page.$$(selector);
  const count = elements.length;

  if (count > 0) {
    return {
      passed: true,
      message: `Selector "${selector}" exists (found ${count} element${count === 1 ? '' : 's'})`,
      actual: count,
      expected: '>= 1',
    };
  }

  return {
    passed: false,
    message: `Selector "${selector}" does not exist`,
    actual: 0,
    expected: '>= 1',
  };
}

/**
 * Assert selector does not exist on page.
 */
async function selectorNotExists(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }

  const elements = await page.$$(selector);
  const count = elements.length;

  if (count === 0) {
    return {
      passed: true,
      message: `Selector "${selector}" does not exist as expected`,
      actual: 0,
      expected: 0,
    };
  }

  return {
    passed: false,
    message: `Selector "${selector}" should not exist but found ${count} element${count === 1 ? '' : 's'}`,
    actual: count,
    expected: 0,
  };
}

/**
 * Assert specific element count.
 */
async function selectorCount(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const expectedCount = config.expectedCount ?? 1;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }

  const elements = await page.$$(selector);
  const actualCount = elements.length;

  if (actualCount === expectedCount) {
    return {
      passed: true,
      message: `Selector "${selector}" has ${expectedCount} element${expectedCount === 1 ? '' : 's'}`,
      actual: actualCount,
      expected: expectedCount,
    };
  }

  return {
    passed: false,
    message: `Selector "${selector}" has ${actualCount} element${actualCount === 1 ? '' : 's'}, expected ${expectedCount}`,
    actual: actualCount,
    expected: expectedCount,
  };
}

/**
 * Assert selector is visible.
 */
async function selectorVisible(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: 'visible',
    };
  }

  const isVisible = await element.isVisible();
  if (isVisible) {
    return {
      passed: true,
      message: `Selector "${selector}" is visible`,
      actual: 'visible',
      expected: 'visible',
    };
  }

  return {
    passed: false,
    message: `Selector "${selector}" is not visible`,
    actual: 'hidden',
    expected: 'visible',
  };
}

/**
 * Assert selector is hidden.
 */
async function selectorHidden(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }

  const element = await page.$(selector);
  if (!element) {
    // Element doesn't exist = considered hidden
    return {
      passed: true,
      message: `Selector "${selector}" is hidden (does not exist)`,
      actual: 'not found',
      expected: 'hidden',
    };
  }

  const isVisible = await element.isVisible();
  if (!isVisible) {
    return {
      passed: true,
      message: `Selector "${selector}" is hidden`,
      actual: 'hidden',
      expected: 'hidden',
    };
  }

  return {
    passed: false,
    message: `Selector "${selector}" is visible, expected hidden`,
    actual: 'visible',
    expected: 'hidden',
  };
}

/**
 * Assert element text contains substring.
 */
async function textContains(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const expectedText = config.params?.text as string | undefined;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }
  if (!expectedText) {
    return { passed: false, message: 'No expected text provided in params.text' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: `contains "${expectedText}"`,
    };
  }

  const actualText = await element.textContent();
  const normalizedActual = (actualText || '').trim();

  if (normalizedActual.includes(expectedText)) {
    return {
      passed: true,
      message: `Text contains "${expectedText}"`,
      actual: normalizedActual.length > 100 ? normalizedActual.substring(0, 100) + '...' : normalizedActual,
      expected: `contains "${expectedText}"`,
    };
  }

  return {
    passed: false,
    message: `Text does not contain "${expectedText}"`,
    actual: normalizedActual.length > 100 ? normalizedActual.substring(0, 100) + '...' : normalizedActual,
    expected: `contains "${expectedText}"`,
  };
}

/**
 * Assert element text equals exactly.
 */
async function textEquals(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const expectedText = config.params?.text as string | undefined;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }
  if (expectedText === undefined) {
    return { passed: false, message: 'No expected text provided in params.text' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: `"${expectedText}"`,
    };
  }

  const actualText = await element.textContent();
  const normalizedActual = (actualText || '').trim();

  if (normalizedActual === expectedText) {
    return {
      passed: true,
      message: `Text equals "${expectedText}"`,
      actual: normalizedActual,
      expected: expectedText,
    };
  }

  return {
    passed: false,
    message: `Text does not equal expected`,
    actual: normalizedActual.length > 100 ? normalizedActual.substring(0, 100) + '...' : normalizedActual,
    expected: expectedText,
  };
}

/**
 * Assert element attribute equals value.
 */
async function attributeEquals(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const attrName = config.params?.attribute as string | undefined;
  const expectedValue = config.params?.value as string | undefined;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }
  if (!attrName) {
    return { passed: false, message: 'No attribute name provided in params.attribute' };
  }
  if (expectedValue === undefined) {
    return { passed: false, message: 'No expected value provided in params.value' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: `${attrName}="${expectedValue}"`,
    };
  }

  const actualValue = await element.getAttribute(attrName);

  if (actualValue === expectedValue) {
    return {
      passed: true,
      message: `Attribute "${attrName}" equals "${expectedValue}"`,
      actual: actualValue,
      expected: expectedValue,
    };
  }

  return {
    passed: false,
    message: `Attribute "${attrName}" does not equal expected`,
    actual: actualValue ?? 'null',
    expected: expectedValue,
  };
}

/**
 * Assert element attribute contains substring.
 */
async function attributeContains(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const attrName = config.params?.attribute as string | undefined;
  const expectedSubstring = config.params?.value as string | undefined;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }
  if (!attrName) {
    return { passed: false, message: 'No attribute name provided in params.attribute' };
  }
  if (!expectedSubstring) {
    return { passed: false, message: 'No expected substring provided in params.value' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: `${attrName} contains "${expectedSubstring}"`,
    };
  }

  const actualValue = await element.getAttribute(attrName);

  if (actualValue && actualValue.includes(expectedSubstring)) {
    return {
      passed: true,
      message: `Attribute "${attrName}" contains "${expectedSubstring}"`,
      actual: actualValue,
      expected: `contains "${expectedSubstring}"`,
    };
  }

  return {
    passed: false,
    message: `Attribute "${attrName}" does not contain "${expectedSubstring}"`,
    actual: actualValue ?? 'null',
    expected: `contains "${expectedSubstring}"`,
  };
}

/**
 * Assert element has CSS class.
 */
async function hasClass(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const selector = config.selector;
  const className = config.params?.className as string | undefined;

  if (!selector) {
    return { passed: false, message: 'No selector provided' };
  }
  if (!className) {
    return { passed: false, message: 'No class name provided in params.className' };
  }

  const element = await page.$(selector);
  if (!element) {
    return {
      passed: false,
      message: `Selector "${selector}" does not exist`,
      actual: 'not found',
      expected: `has class "${className}"`,
    };
  }

  const classAttr = await element.getAttribute('class');
  const classes = (classAttr || '').split(/\s+/);

  if (classes.includes(className)) {
    return {
      passed: true,
      message: `Element has class "${className}"`,
      actual: classAttr,
      expected: `has class "${className}"`,
    };
  }

  return {
    passed: false,
    message: `Element does not have class "${className}"`,
    actual: classAttr ?? 'no classes',
    expected: `has class "${className}"`,
  };
}

/**
 * Assert page title contains substring.
 */
async function pageTitleContains(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const expectedText = config.params?.text as string | undefined;

  if (!expectedText) {
    return { passed: false, message: 'No expected text provided in params.text' };
  }

  const title = await page.title();

  if (title.includes(expectedText)) {
    return {
      passed: true,
      message: `Page title contains "${expectedText}"`,
      actual: title,
      expected: `contains "${expectedText}"`,
    };
  }

  return {
    passed: false,
    message: `Page title does not contain "${expectedText}"`,
    actual: title,
    expected: `contains "${expectedText}"`,
  };
}

/**
 * Assert page title equals exactly.
 */
async function pageTitleEquals(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const expectedText = config.params?.text as string | undefined;

  if (expectedText === undefined) {
    return { passed: false, message: 'No expected text provided in params.text' };
  }

  const title = await page.title();

  if (title === expectedText) {
    return {
      passed: true,
      message: `Page title equals "${expectedText}"`,
      actual: title,
      expected: expectedText,
    };
  }

  return {
    passed: false,
    message: `Page title does not equal expected`,
    actual: title,
    expected: expectedText,
  };
}

/**
 * Assert URL contains substring.
 */
async function urlContains(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const expectedText = config.params?.text as string | undefined;

  if (!expectedText) {
    return { passed: false, message: 'No expected text provided in params.text' };
  }

  const url = page.url();

  if (url.includes(expectedText)) {
    return {
      passed: true,
      message: `URL contains "${expectedText}"`,
      actual: url,
      expected: `contains "${expectedText}"`,
    };
  }

  return {
    passed: false,
    message: `URL does not contain "${expectedText}"`,
    actual: url,
    expected: `contains "${expectedText}"`,
  };
}

/**
 * Assert URL matches pattern (string or regex pattern).
 */
async function urlMatches(
  page: Page,
  config: CustomTestConfig
): Promise<AssertionResult> {
  const pattern = config.params?.pattern as string | undefined;

  if (!pattern) {
    return { passed: false, message: 'No pattern provided in params.pattern' };
  }

  const url = page.url();

  try {
    const regex = new RegExp(pattern);
    if (regex.test(url)) {
      return {
        passed: true,
        message: `URL matches pattern "${pattern}"`,
        actual: url,
        expected: `matches /${pattern}/`,
      };
    }

    return {
      passed: false,
      message: `URL does not match pattern "${pattern}"`,
      actual: url,
      expected: `matches /${pattern}/`,
    };
  } catch {
    return {
      passed: false,
      message: `Invalid regex pattern: "${pattern}"`,
      actual: url,
      expected: `matches /${pattern}/`,
    };
  }
}

// Register all built-in assertions
registerAssertion('selector-exists', selectorExists);
registerAssertion('selector-not-exists', selectorNotExists);
registerAssertion('selector-count', selectorCount);
registerAssertion('selector-visible', selectorVisible);
registerAssertion('selector-hidden', selectorHidden);
registerAssertion('text-contains', textContains);
registerAssertion('text-equals', textEquals);
registerAssertion('attribute-equals', attributeEquals);
registerAssertion('attribute-contains', attributeContains);
registerAssertion('has-class', hasClass);
registerAssertion('page-title-contains', pageTitleContains);
registerAssertion('page-title-equals', pageTitleEquals);
registerAssertion('url-contains', urlContains);
registerAssertion('url-matches', urlMatches);

// =============================================================================
// Custom Runner Implementation
// =============================================================================

/**
 * Run custom assertion verification test.
 */
export const customRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as unknown as CustomRunnerConfig;

    if (!config.assertionName) {
      return {
        passed: false,
        errorMessage: 'No assertion name provided in config',
        evidence: {
          errors: ['Missing assertionName in test config'],
        },
      };
    }

    // Look up the assertion function
    const assertionFn = getAssertion(config.assertionName);

    if (!assertionFn) {
      const availableAssertions = getRegisteredAssertions();
      return {
        passed: false,
        errorMessage: `Unknown assertion: "${config.assertionName}"`,
        evidence: {
          errors: [
            `Unknown assertion: "${config.assertionName}"`,
            `Available assertions: ${availableAssertions.join(', ')}`,
          ],
        },
      };
    }

    // Run the assertion
    const result = await assertionFn(page, config);

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      data: {
        assertionName: config.assertionName,
        selector: config.selector,
        params: config.params,
        actual: result.actual,
        expected: result.expected,
      },
    };

    if (!result.passed) {
      return {
        passed: false,
        failureMessage: result.message || `Assertion "${config.assertionName}" failed`,
        evidence,
      };
    }

    return {
      passed: true,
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
 * Register the custom runner.
 */
export function registerCustomRunner(): void {
  registerRunner('custom', customRunner);
}

// Auto-register on import
registerCustomRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a custom test configuration.
 */
export function createCustomTestConfig(
  assertionName: string,
  options: Omit<CustomRunnerConfig, 'assertionName'> = {}
): CustomRunnerConfig {
  return {
    assertionName,
    ...options,
  };
}

/**
 * Create a selector-exists test config.
 */
export function createSelectorExistsConfig(selector: string): CustomRunnerConfig {
  return {
    assertionName: 'selector-exists',
    selector,
  };
}

/**
 * Create a selector-count test config.
 */
export function createSelectorCountConfig(
  selector: string,
  expectedCount: number
): CustomRunnerConfig {
  return {
    assertionName: 'selector-count',
    selector,
    expectedCount,
  };
}

/**
 * Create a text-contains test config.
 */
export function createTextContainsConfig(
  selector: string,
  text: string
): CustomRunnerConfig {
  return {
    assertionName: 'text-contains',
    selector,
    params: { text },
  };
}

/**
 * Create an attribute-equals test config.
 */
export function createAttributeEqualsConfig(
  selector: string,
  attribute: string,
  value: string
): CustomRunnerConfig {
  return {
    assertionName: 'attribute-equals',
    selector,
    params: { attribute, value },
  };
}
