/**
 * Tests for Custom Assertion Verification Runner
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page, ElementHandle } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  customRunner,
  registerCustomRunner,
  registerAssertion,
  getAssertion,
  hasAssertion,
  getRegisteredAssertions,
  createCustomTestConfig,
  createSelectorExistsConfig,
  createSelectorCountConfig,
  createTextContainsConfig,
  createAttributeEqualsConfig,
  CUSTOM_DEFAULTS,
} from '../../../lib/verification/runners/custom-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Test Helpers
// =============================================================================

function createMockElement(overrides: Partial<ElementHandle> = {}): ElementHandle {
  return {
    isVisible: vi.fn().mockResolvedValue(true),
    textContent: vi.fn().mockResolvedValue('Hello World'),
    getAttribute: vi.fn().mockResolvedValue('value'),
    ...overrides,
  } as unknown as ElementHandle;
}

function createMockPage(overrides: Partial<Page> = {}): Page {
  const mockElement = createMockElement();
  return {
    url: vi.fn().mockReturnValue('http://localhost:3000/test'),
    title: vi.fn().mockResolvedValue('Test Page'),
    $: vi.fn().mockResolvedValue(mockElement),
    $$: vi.fn().mockResolvedValue([mockElement]),
    ...overrides,
  } as unknown as Page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-custom-1',
    name: 'Custom Test',
    type: 'custom',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 5000,
    skip: false,
    ...overrides,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Custom Assertion Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Assertion Registry', () => {
    it('should have built-in assertions registered', () => {
      expect(hasAssertion('selector-exists')).toBe(true);
      expect(hasAssertion('selector-not-exists')).toBe(true);
      expect(hasAssertion('selector-count')).toBe(true);
      expect(hasAssertion('selector-visible')).toBe(true);
      expect(hasAssertion('selector-hidden')).toBe(true);
      expect(hasAssertion('text-contains')).toBe(true);
      expect(hasAssertion('text-equals')).toBe(true);
      expect(hasAssertion('attribute-equals')).toBe(true);
      expect(hasAssertion('attribute-contains')).toBe(true);
      expect(hasAssertion('has-class')).toBe(true);
      expect(hasAssertion('page-title-contains')).toBe(true);
      expect(hasAssertion('page-title-equals')).toBe(true);
      expect(hasAssertion('url-contains')).toBe(true);
      expect(hasAssertion('url-matches')).toBe(true);
    });

    it('should return registered assertion names', () => {
      const names = getRegisteredAssertions();
      expect(names).toContain('selector-exists');
      expect(names).toContain('selector-count');
      expect(names.length).toBeGreaterThanOrEqual(14);
    });

    it('should allow registering custom assertions', () => {
      const customFn = vi.fn().mockResolvedValue({ passed: true });
      registerAssertion('my-custom-assertion', customFn);

      expect(hasAssertion('my-custom-assertion')).toBe(true);
      expect(getAssertion('my-custom-assertion')).toBe(customFn);
    });
  });

  describe('selector-exists assertion', () => {
    it('should pass when selector exists', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-exists',
          selector: '.hero',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
      expect(page.$$).toHaveBeenCalledWith('.hero');
    });

    it('should fail when selector does not exist', async () => {
      const page = createMockPage({
        $$: vi.fn().mockResolvedValue([]),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-exists',
          selector: '.nonexistent',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('.nonexistent');
      expect(result.failureMessage).toContain('does not exist');
    });

    it('should fail when no selector provided', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-exists',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('No selector provided');
    });
  });

  describe('selector-not-exists assertion', () => {
    it('should pass when selector does not exist', async () => {
      const page = createMockPage({
        $$: vi.fn().mockResolvedValue([]),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-not-exists',
          selector: '.should-not-exist',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when selector exists', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-not-exists',
          selector: '.exists',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('should not exist');
    });
  });

  describe('selector-count assertion', () => {
    it('should pass when count matches', async () => {
      const mockElements = [createMockElement(), createMockElement(), createMockElement()];
      const page = createMockPage({
        $$: vi.fn().mockResolvedValue(mockElements),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-count',
          selector: '.item',
          expectedCount: 3,
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when count does not match', async () => {
      const mockElements = [createMockElement(), createMockElement()];
      const page = createMockPage({
        $$: vi.fn().mockResolvedValue(mockElements),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-count',
          selector: '.item',
          expectedCount: 5,
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('2');
      expect(result.failureMessage).toContain('5');
    });
  });

  describe('selector-visible assertion', () => {
    it('should pass when element is visible', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-visible',
          selector: '.hero',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when element is not visible', async () => {
      const mockElement = createMockElement({
        isVisible: vi.fn().mockResolvedValue(false),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-visible',
          selector: '.hidden',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('not visible');
    });

    it('should fail when element does not exist', async () => {
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(null),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-visible',
          selector: '.nonexistent',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('does not exist');
    });
  });

  describe('selector-hidden assertion', () => {
    it('should pass when element is hidden', async () => {
      const mockElement = createMockElement({
        isVisible: vi.fn().mockResolvedValue(false),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-hidden',
          selector: '.hidden',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should pass when element does not exist', async () => {
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(null),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-hidden',
          selector: '.nonexistent',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when element is visible', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-hidden',
          selector: '.visible',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('visible');
    });
  });

  describe('text-contains assertion', () => {
    it('should pass when text contains substring', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'text-contains',
          selector: '.heading',
          params: { text: 'Hello' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when text does not contain substring', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'text-contains',
          selector: '.heading',
          params: { text: 'Goodbye' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('does not contain');
    });

    it('should fail when params.text is missing', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'text-contains',
          selector: '.heading',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('No expected text');
    });
  });

  describe('text-equals assertion', () => {
    it('should pass when text equals exactly', async () => {
      const mockElement = createMockElement({
        textContent: vi.fn().mockResolvedValue('Exact Match'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'text-equals',
          selector: '.heading',
          params: { text: 'Exact Match' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when text does not match exactly', async () => {
      const mockElement = createMockElement({
        textContent: vi.fn().mockResolvedValue('Different Text'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'text-equals',
          selector: '.heading',
          params: { text: 'Expected Text' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
    });
  });

  describe('attribute-equals assertion', () => {
    it('should pass when attribute equals value', async () => {
      const mockElement = createMockElement({
        getAttribute: vi.fn().mockResolvedValue('button'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'attribute-equals',
          selector: '.btn',
          params: { attribute: 'type', value: 'button' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when attribute does not equal value', async () => {
      const mockElement = createMockElement({
        getAttribute: vi.fn().mockResolvedValue('submit'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'attribute-equals',
          selector: '.btn',
          params: { attribute: 'type', value: 'button' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
    });

    it('should fail when params are missing', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'attribute-equals',
          selector: '.btn',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('No attribute name');
    });
  });

  describe('has-class assertion', () => {
    it('should pass when element has class', async () => {
      const mockElement = createMockElement({
        getAttribute: vi.fn().mockResolvedValue('btn btn-primary active'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'has-class',
          selector: '.btn',
          params: { className: 'active' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when element does not have class', async () => {
      const mockElement = createMockElement({
        getAttribute: vi.fn().mockResolvedValue('btn btn-primary'),
      });
      const page = createMockPage({
        $: vi.fn().mockResolvedValue(mockElement),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'has-class',
          selector: '.btn',
          params: { className: 'active' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('does not have class');
    });
  });

  describe('page-title-contains assertion', () => {
    it('should pass when title contains text', async () => {
      const page = createMockPage({
        title: vi.fn().mockResolvedValue('Welcome to Test Page'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'page-title-contains',
          params: { text: 'Test' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when title does not contain text', async () => {
      const page = createMockPage({
        title: vi.fn().mockResolvedValue('Welcome Page'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'page-title-contains',
          params: { text: 'Test' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
    });
  });

  describe('url-contains assertion', () => {
    it('should pass when URL contains text', async () => {
      const page = createMockPage({
        url: vi.fn().mockReturnValue('http://localhost:3000/products/123'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'url-contains',
          params: { text: '/products/' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when URL does not contain text', async () => {
      const page = createMockPage({
        url: vi.fn().mockReturnValue('http://localhost:3000/home'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'url-contains',
          params: { text: '/products/' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
    });
  });

  describe('url-matches assertion', () => {
    it('should pass when URL matches pattern', async () => {
      const page = createMockPage({
        url: vi.fn().mockReturnValue('http://localhost:3000/products/123'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'url-matches',
          params: { pattern: '/products/\\d+' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should fail when URL does not match pattern', async () => {
      const page = createMockPage({
        url: vi.fn().mockReturnValue('http://localhost:3000/products/abc'),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'url-matches',
          params: { pattern: '/products/\\d+$' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
    });

    it('should handle invalid regex gracefully', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'url-matches',
          params: { pattern: '[invalid(' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('Invalid regex');
    });
  });

  describe('customRunner error handling', () => {
    it('should fail when assertionName is missing', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {},
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toContain('No assertion name');
    });

    it('should fail when assertion is unknown', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'unknown-assertion',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toContain('Unknown assertion');
      expect(result.errorMessage).toContain('unknown-assertion');
    });

    it('should handle page errors gracefully', async () => {
      const page = createMockPage({
        $: vi.fn().mockRejectedValue(new Error('Page navigation failed')),
      });
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-visible',
          selector: '.hero',
        },
      });

      const result = await customRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Page navigation failed');
    });

    it('should include evidence in results', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          assertionName: 'selector-exists',
          selector: '.hero',
          params: { extra: 'data' },
        },
      });

      const result = await customRunner(test, page);

      expect(result.evidence).toBeDefined();
      expect(result.evidence?.data?.assertionName).toBe('selector-exists');
      expect(result.evidence?.data?.selector).toBe('.hero');
      expect(result.evidence?.data?.params).toEqual({ extra: 'data' });
    });
  });

  describe('registerCustomRunner', () => {
    it('should register the custom runner', () => {
      expect(hasRunner('custom')).toBe(true);
      expect(getRunner('custom')).toBe(customRunner);
    });
  });

  describe('Config factory functions', () => {
    it('createCustomTestConfig should create config with assertion name', () => {
      const config = createCustomTestConfig('selector-exists', {
        selector: '.hero',
      });

      expect(config.assertionName).toBe('selector-exists');
      expect(config.selector).toBe('.hero');
    });

    it('createSelectorExistsConfig should create selector-exists config', () => {
      const config = createSelectorExistsConfig('.hero');

      expect(config.assertionName).toBe('selector-exists');
      expect(config.selector).toBe('.hero');
    });

    it('createSelectorCountConfig should create selector-count config', () => {
      const config = createSelectorCountConfig('.item', 5);

      expect(config.assertionName).toBe('selector-count');
      expect(config.selector).toBe('.item');
      expect(config.expectedCount).toBe(5);
    });

    it('createTextContainsConfig should create text-contains config', () => {
      const config = createTextContainsConfig('.heading', 'Welcome');

      expect(config.assertionName).toBe('text-contains');
      expect(config.selector).toBe('.heading');
      expect(config.params?.text).toBe('Welcome');
    });

    it('createAttributeEqualsConfig should create attribute-equals config', () => {
      const config = createAttributeEqualsConfig('.link', 'href', '/home');

      expect(config.assertionName).toBe('attribute-equals');
      expect(config.selector).toBe('.link');
      expect(config.params?.attribute).toBe('href');
      expect(config.params?.value).toBe('/home');
    });
  });

  describe('CUSTOM_DEFAULTS', () => {
    it('should have correct default values', () => {
      expect(CUSTOM_DEFAULTS.ASSERTION_TIMEOUT_MS).toBe(5000);
      expect(CUSTOM_DEFAULTS.SCREENSHOT_ON_FAILURE).toBe(false);
    });
  });
});
