/**
 * Tests for Axe Verification Runner
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  axeRunner,
  registerAxeRunner,
  createAxeTestConfig,
  AXE_RULE_SETS,
} from '../../../lib/verification/runners/axe-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Mocks
// =============================================================================

// Use vi.hoisted to ensure mocks are available before vi.mock runs
const { mockInstance, mockFns } = vi.hoisted(() => {
  const analyze = vi.fn();
  const withRules = vi.fn();
  const disableRules = vi.fn();
  const withTags = vi.fn();
  const include = vi.fn();
  const exclude = vi.fn();

  const instance = {
    analyze,
    withRules,
    disableRules,
    withTags,
    include,
    exclude,
  };

  return {
    mockInstance: instance,
    mockFns: { analyze, withRules, disableRules, withTags, include, exclude },
  };
});

// Expose individual mock functions for assertions
let mockAnalyze: ReturnType<typeof vi.fn>;
let mockWithRules: ReturnType<typeof vi.fn>;
let mockDisableRules: ReturnType<typeof vi.fn>;
let mockWithTags: ReturnType<typeof vi.fn>;
let mockInclude: ReturnType<typeof vi.fn>;
let mockExclude: ReturnType<typeof vi.fn>;

// Setup mock before each test - reset and configure chainable returns
function setupMocks() {
  // Reset all mocks
  mockFns.analyze.mockReset();
  mockFns.withRules.mockReset();
  mockFns.disableRules.mockReset();
  mockFns.withTags.mockReset();
  mockFns.include.mockReset();
  mockFns.exclude.mockReset();

  // Make chainable methods return the mock instance
  mockFns.withRules.mockReturnValue(mockInstance);
  mockFns.disableRules.mockReturnValue(mockInstance);
  mockFns.withTags.mockReturnValue(mockInstance);
  mockFns.include.mockReturnValue(mockInstance);
  mockFns.exclude.mockReturnValue(mockInstance);

  // Assign to module-level variables for test assertions
  mockAnalyze = mockFns.analyze;
  mockWithRules = mockFns.withRules;
  mockDisableRules = mockFns.disableRules;
  mockWithTags = mockFns.withTags;
  mockInclude = mockFns.include;
  mockExclude = mockFns.exclude;
}

// Mock AxeBuilder class - uses hoisted mockInstance
vi.mock('@axe-core/playwright', () => {
  return {
    default: class MockAxeBuilder {
      private page: unknown;

      constructor(options: { page: unknown }) {
        this.page = options.page;
      }

      analyze() {
        return mockInstance.analyze();
      }

      withRules(rules: string[]) {
        mockInstance.withRules(rules);
        return this;
      }

      disableRules(rules: string[]) {
        mockInstance.disableRules(rules);
        return this;
      }

      withTags(tags: string[]) {
        mockInstance.withTags(tags);
        return this;
      }

      include(selector: string) {
        mockInstance.include(selector);
        return this;
      }

      exclude(selector: string) {
        mockInstance.exclude(selector);
        return this;
      }
    },
  };
});

// =============================================================================
// Test Helpers
// =============================================================================

function createMockPage(): Page {
  return {
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
  } as unknown as Page;
}

function createTestAcceptanceTest(overrides: Partial<AcceptanceTest> = {}): AcceptanceTest {
  return {
    id: 'test-axe-1',
    name: 'Axe Test',
    type: 'axe',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 30000,
    skip: false,
    ...overrides,
  };
}

function createAxeResults(violations: Array<{
  id: string;
  impact?: 'minor' | 'moderate' | 'serious' | 'critical';
  description?: string;
  help?: string;
  helpUrl?: string;
  nodes?: number;
}> = []) {
  return {
    violations: violations.map((v) => ({
      id: v.id,
      impact: v.impact || 'moderate',
      description: v.description || 'Test description',
      help: v.help || 'Test help',
      helpUrl: v.helpUrl || 'https://example.com/help',
      nodes: Array(v.nodes || 1).fill({ html: '<div>' }),
    })),
    passes: [{ id: 'color-contrast', nodes: [{}] }],
    incomplete: [],
    inapplicable: [{ id: 'some-rule', nodes: [] }],
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Axe Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupMocks();
    mockAnalyze.mockResolvedValue(createAxeResults());
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('axeRunner', () => {
    it('should pass when no violations are found', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.totalViolations).toBe(0);
      expect(result.evidence?.measurements?.unexpectedViolations).toBe(0);
    });

    it('should fail when violations are found', async () => {
      mockAnalyze.mockResolvedValue(
        createAxeResults([
          { id: 'color-contrast', impact: 'serious', nodes: 3 },
          { id: 'image-alt', impact: 'critical', nodes: 2 },
        ])
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('2 unexpected accessibility violation');
      expect(result.failureMessage).toContain('color-contrast');
      expect(result.failureMessage).toContain('image-alt');
      expect(result.evidence?.measurements?.totalViolations).toBe(2);
      expect(result.evidence?.measurements?.unexpectedViolations).toBe(2);
    });

    it('should pass when violations match expected violations', async () => {
      mockAnalyze.mockResolvedValue(
        createAxeResults([
          { id: 'color-contrast', impact: 'moderate' },
        ])
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { expectedViolations: ['color-contrast'] },
      });

      const result = await axeRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.totalViolations).toBe(1);
      expect(result.evidence?.measurements?.unexpectedViolations).toBe(0);
    });

    it('should fail when unexpected violations exist alongside expected ones', async () => {
      mockAnalyze.mockResolvedValue(
        createAxeResults([
          { id: 'color-contrast', impact: 'moderate' },
          { id: 'image-alt', impact: 'critical' },
        ])
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { expectedViolations: ['color-contrast'] },
      });

      const result = await axeRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.evidence?.measurements?.totalViolations).toBe(2);
      expect(result.evidence?.measurements?.unexpectedViolations).toBe(1);
    });

    it('should configure rules when specified', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { rules: ['color-contrast', 'image-alt'] },
      });

      await axeRunner(test, page);

      expect(mockWithRules).toHaveBeenCalledWith(['color-contrast', 'image-alt']);
    });

    it('should disable rules when specified', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { disableRules: ['color-contrast'] },
      });

      await axeRunner(test, page);

      expect(mockDisableRules).toHaveBeenCalledWith(['color-contrast']);
    });

    it('should configure tags when specified', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { tags: ['wcag2aa', 'best-practice'] },
      });

      await axeRunner(test, page);

      expect(mockWithTags).toHaveBeenCalledWith(['wcag2aa', 'best-practice']);
    });

    it('should include test selector', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        selector: '#main-content',
      });

      await axeRunner(test, page);

      expect(mockInclude).toHaveBeenCalledWith('#main-content');
    });

    it('should include config selectors', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { include: ['#header', '#footer'] },
      });

      await axeRunner(test, page);

      expect(mockInclude).toHaveBeenCalledWith('#header');
      expect(mockInclude).toHaveBeenCalledWith('#footer');
    });

    it('should exclude selectors when specified', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { exclude: ['.skip-a11y', '#ignore-me'] },
      });

      await axeRunner(test, page);

      expect(mockExclude).toHaveBeenCalledWith('.skip-a11y');
      expect(mockExclude).toHaveBeenCalledWith('#ignore-me');
    });

    it('should include violation impact summary in evidence', async () => {
      mockAnalyze.mockResolvedValue(
        createAxeResults([
          { id: 'critical-issue', impact: 'critical' },
          { id: 'serious-issue', impact: 'serious' },
          { id: 'moderate-issue', impact: 'moderate' },
          { id: 'minor-issue', impact: 'minor' },
        ])
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      const summary = (result.evidence?.data as Record<string, unknown>)?.summary as Record<string, number>;
      expect(summary.critical).toBe(1);
      expect(summary.serious).toBe(1);
      expect(summary.moderate).toBe(1);
      expect(summary.minor).toBe(1);
    });

    it('should handle errors gracefully', async () => {
      mockAnalyze.mockRejectedValue(new Error('Axe analysis failed'));

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Axe analysis failed');
      expect(result.evidence?.errors).toContain('Axe analysis failed');
    });

    it('should truncate failure message for many violations', async () => {
      mockAnalyze.mockResolvedValue(
        createAxeResults([
          { id: 'issue-1' },
          { id: 'issue-2' },
          { id: 'issue-3' },
          { id: 'issue-4' },
          { id: 'issue-5' },
          { id: 'issue-6' },
          { id: 'issue-7' },
        ])
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      expect(result.failureMessage).toContain('... and 2 more');
    });

    it('should include passed and incomplete rule counts in evidence', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await axeRunner(test, page);

      expect(result.evidence?.measurements?.passedRules).toBe(1);
      expect(result.evidence?.measurements?.incompleteRules).toBe(0);
      expect(result.evidence?.measurements?.inapplicableRules).toBe(1);
    });
  });

  describe('registerAxeRunner', () => {
    it('should register the axe runner', () => {
      // Runner is auto-registered on import, verify it's there
      expect(hasRunner('axe')).toBe(true);
      expect(getRunner('axe')).toBe(axeRunner);
    });
  });

  describe('createAxeTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createAxeTestConfig();

      expect(config.expectedViolations).toEqual([]);
      expect(config.rules).toBeUndefined();
      expect(config.disableRules).toBeUndefined();
    });

    it('should create config with custom options', () => {
      const config = createAxeTestConfig({
        rules: ['color-contrast'],
        disableRules: ['image-alt'],
        tags: ['wcag2aa'],
        expectedViolations: ['known-issue'],
        selector: '#main',
        include: ['#header'],
        exclude: ['.skip'],
      });

      expect(config.rules).toEqual(['color-contrast']);
      expect(config.disableRules).toEqual(['image-alt']);
      expect(config.tags).toEqual(['wcag2aa']);
      expect(config.expectedViolations).toEqual(['known-issue']);
      expect(config.selector).toBe('#main');
      expect(config.include).toEqual(['#header']);
      expect(config.exclude).toEqual(['.skip']);
    });
  });

  describe('AXE_RULE_SETS', () => {
    it('should have WCAG rule sets defined', () => {
      expect(AXE_RULE_SETS.wcag2a).toEqual(['wcag2a']);
      expect(AXE_RULE_SETS.wcag2aa).toEqual(['wcag2aa']);
      expect(AXE_RULE_SETS.wcag21a).toEqual(['wcag21a']);
      expect(AXE_RULE_SETS.wcag21aa).toEqual(['wcag21aa']);
      expect(AXE_RULE_SETS.bestPractice).toEqual(['best-practice']);
      expect(AXE_RULE_SETS.allWcag).toEqual(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
    });
  });
});
