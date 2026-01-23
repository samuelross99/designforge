/**
 * Tests for Touch Target Verification Runner
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Page, ElementHandle } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  touchTargetRunner,
  registerTouchTargetRunner,
  createTouchTargetTestConfig,
  doRectsOverlap,
  calculateOverlapArea,
  calculateSpacing,
  meetsWcagAA,
  meetsWcagAAA,
  WCAG_TOUCH_TARGET,
  INTERACTIVE_SELECTORS,
  type ElementBounds,
} from '../../../lib/verification/runners/touch-target-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Test Helpers
// =============================================================================

function createMockPage(
  elements: Array<{
    tagName: string;
    type?: string;
    text?: string;
    bounds: ElementBounds;
  }> = []
): Page {
  const mockElements: ElementHandle[] = elements.map((el) => ({
    evaluate: vi.fn().mockResolvedValue({
      tagName: el.tagName,
      text: el.text || '',
      type: el.type || '',
      bounds: el.bounds,
    }),
  })) as unknown as ElementHandle[];

  return {
    $$: vi.fn().mockResolvedValue(mockElements),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
  } as unknown as Page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-touch-target-1',
    name: 'Touch Target Test',
    type: 'touch-target',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 30000,
    skip: false,
    ...overrides,
  };
}

function createBounds(
  x: number,
  y: number,
  width: number,
  height: number
): ElementBounds {
  return {
    x,
    y,
    width,
    height,
    right: x + width,
    bottom: y + height,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Touch Target Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('doRectsOverlap', () => {
    it('should return true for overlapping rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(25, 25, 50, 50);
      expect(doRectsOverlap(rect1, rect2)).toBe(true);
    });

    it('should return false for non-overlapping rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(100, 100, 50, 50);
      expect(doRectsOverlap(rect1, rect2)).toBe(false);
    });

    it('should return false for adjacent rectangles (no overlap)', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(50, 0, 50, 50);
      expect(doRectsOverlap(rect1, rect2)).toBe(false);
    });

    it('should return true when one rectangle contains another', () => {
      const rect1 = createBounds(0, 0, 100, 100);
      const rect2 = createBounds(25, 25, 50, 50);
      expect(doRectsOverlap(rect1, rect2)).toBe(true);
    });
  });

  describe('calculateOverlapArea', () => {
    it('should return correct overlap area for overlapping rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(25, 25, 50, 50);
      expect(calculateOverlapArea(rect1, rect2)).toBe(625); // 25 * 25
    });

    it('should return 0 for non-overlapping rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(100, 100, 50, 50);
      expect(calculateOverlapArea(rect1, rect2)).toBe(0);
    });

    it('should return inner area when one contains another', () => {
      const rect1 = createBounds(0, 0, 100, 100);
      const rect2 = createBounds(25, 25, 50, 50);
      expect(calculateOverlapArea(rect1, rect2)).toBe(2500); // 50 * 50
    });
  });

  describe('calculateSpacing', () => {
    it('should return 0 for overlapping rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(25, 25, 50, 50);
      expect(calculateSpacing(rect1, rect2)).toBe(0);
    });

    it('should return horizontal gap for horizontally separated rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(70, 0, 50, 50);
      expect(calculateSpacing(rect1, rect2)).toBe(20); // 70 - 50
    });

    it('should return vertical gap for vertically separated rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(0, 80, 50, 50);
      expect(calculateSpacing(rect1, rect2)).toBe(30); // 80 - 50
    });

    it('should return diagonal distance for diagonally separated rectangles', () => {
      const rect1 = createBounds(0, 0, 50, 50);
      const rect2 = createBounds(80, 80, 50, 50);
      // Horizontal gap: 30, Vertical gap: 30, Diagonal: sqrt(30^2 + 30^2) ≈ 42.43
      const spacing = calculateSpacing(rect1, rect2);
      expect(spacing).toBeCloseTo(42.43, 1);
    });
  });

  describe('meetsWcagAA', () => {
    it('should return true for elements meeting AA minimum', () => {
      expect(meetsWcagAA(24, 24)).toBe(true);
      expect(meetsWcagAA(30, 30)).toBe(true);
      expect(meetsWcagAA(44, 44)).toBe(true);
    });

    it('should return false for elements below AA minimum', () => {
      expect(meetsWcagAA(23, 24)).toBe(false);
      expect(meetsWcagAA(24, 23)).toBe(false);
      expect(meetsWcagAA(20, 20)).toBe(false);
    });
  });

  describe('meetsWcagAAA', () => {
    it('should return true for elements meeting AAA enhanced', () => {
      expect(meetsWcagAAA(44, 44)).toBe(true);
      expect(meetsWcagAAA(50, 50)).toBe(true);
      expect(meetsWcagAAA(100, 100)).toBe(true);
    });

    it('should return false for elements below AAA enhanced', () => {
      expect(meetsWcagAAA(43, 44)).toBe(false);
      expect(meetsWcagAAA(44, 43)).toBe(false);
      expect(meetsWcagAAA(24, 24)).toBe(false);
    });
  });

  describe('touchTargetRunner', () => {
    it('should pass when all elements meet minimum size', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Click me', bounds: createBounds(0, 0, 50, 50) },
        { tagName: 'a', text: 'Link', bounds: createBounds(100, 0, 60, 44) },
      ]);
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.failedElements).toBe(0);
    });

    it('should fail when elements are below minimum size', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Small', bounds: createBounds(0, 0, 30, 30) },
        { tagName: 'a', text: 'Tiny', bounds: createBounds(100, 0, 20, 20) },
      ]);
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('below minimum touch target size');
      expect(result.evidence?.measurements?.failedElements).toBe(2);
    });

    it('should skip elements with zero dimensions', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Visible', bounds: createBounds(0, 0, 50, 50) },
        { tagName: 'button', text: 'Hidden', bounds: createBounds(0, 0, 0, 0) },
      ]);
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.totalElements).toBe(1);
    });

    it('should use custom minimum dimensions', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Medium', bounds: createBounds(0, 0, 30, 30) },
      ]);
      const test = createTestAcceptanceTest({
        config: { minWidth: 24, minHeight: 24 },
      });

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.minWidth).toBe(24);
      expect(result.evidence?.measurements?.minHeight).toBe(24);
    });

    it('should check overlaps when enabled', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Button 1', bounds: createBounds(0, 0, 50, 50) },
        { tagName: 'button', text: 'Button 2', bounds: createBounds(25, 25, 50, 50) },
      ]);
      const test = createTestAcceptanceTest({
        config: { checkOverlaps: true },
      });

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('overlapping');
      expect(result.evidence?.measurements?.overlappingPairs).toBe(1);
    });

    it('should check spacing between targets when enabled', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Button 1', bounds: createBounds(0, 0, 50, 50) },
        { tagName: 'button', text: 'Button 2', bounds: createBounds(52, 0, 50, 50) },
      ]);
      const test = createTestAcceptanceTest({
        config: { checkOverlaps: true, minSpacing: 8 },
      });

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('too close');
    });

    it('should pass when spacing is sufficient', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Button 1', bounds: createBounds(0, 0, 50, 50) },
        { tagName: 'button', text: 'Button 2', bounds: createBounds(60, 0, 50, 50) },
      ]);
      const test = createTestAcceptanceTest({
        config: { checkOverlaps: true, minSpacing: 8 },
      });

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should handle errors gracefully', async () => {
      const page = {
        $$: vi.fn().mockRejectedValue(new Error('Page not loaded')),
        screenshot: vi.fn(),
      } as unknown as Page;
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Page not loaded');
    });

    it('should include element measurements in evidence', async () => {
      const page = createMockPage([
        { tagName: 'button', text: 'Test Button', bounds: createBounds(10, 20, 50, 60) },
      ]);
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.evidence?.measurements?.totalElements).toBe(1);
      expect(result.evidence?.measurements?.passedElements).toBe(1);
      const data = result.evidence?.data as Record<string, unknown>;
      expect(Array.isArray(data.sampleMeasurements)).toBe(true);
    });

    it('should use custom selectors when provided', async () => {
      const page = createMockPage([
        { tagName: 'div', text: 'Custom', bounds: createBounds(0, 0, 50, 50) },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.custom-button'] },
      });

      await touchTargetRunner(test, page);

      expect(page.$$).toHaveBeenCalledWith('.custom-button');
    });

    it('should truncate failure message for many failures', async () => {
      const elements = Array(10)
        .fill(null)
        .map((_, i) => ({
          tagName: 'button',
          text: `Button ${i}`,
          bounds: createBounds(i * 50, 0, 20, 20),
        }));
      const page = createMockPage(elements);
      const test = createTestAcceptanceTest();

      const result = await touchTargetRunner(test, page);

      expect(result.failureMessage).toContain('... and');
    });
  });

  describe('registerTouchTargetRunner', () => {
    it('should register the touch target runner', () => {
      // Runner is auto-registered on import
      expect(hasRunner('touch-target')).toBe(true);
      expect(getRunner('touch-target')).toBe(touchTargetRunner);
    });
  });

  describe('createTouchTargetTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createTouchTargetTestConfig();

      expect(config.minWidth).toBe(44);
      expect(config.minHeight).toBe(44);
      expect(config.checkOverlaps).toBe(false);
      expect(config.minSpacing).toBe(8);
      expect(config.failFast).toBe(false);
    });

    it('should create config with custom options', () => {
      const config = createTouchTargetTestConfig({
        selectors: ['.btn', 'a.link'],
        minWidth: 24,
        minHeight: 24,
        checkOverlaps: true,
        minSpacing: 4,
        failFast: true,
      });

      expect(config.selectors).toEqual(['.btn', 'a.link']);
      expect(config.minWidth).toBe(24);
      expect(config.minHeight).toBe(24);
      expect(config.checkOverlaps).toBe(true);
      expect(config.minSpacing).toBe(4);
      expect(config.failFast).toBe(true);
    });
  });

  describe('WCAG_TOUCH_TARGET', () => {
    it('should have correct threshold values', () => {
      expect(WCAG_TOUCH_TARGET.AA_MIN).toBe(24);
      expect(WCAG_TOUCH_TARGET.AAA_MIN).toBe(44);
      expect(WCAG_TOUCH_TARGET.DEFAULT_SPACING).toBe(8);
    });
  });

  describe('INTERACTIVE_SELECTORS', () => {
    it('should include common interactive elements', () => {
      expect(INTERACTIVE_SELECTORS).toContain('a');
      expect(INTERACTIVE_SELECTORS).toContain('button');
      expect(INTERACTIVE_SELECTORS).toContain('input:not([type="hidden"])');
      expect(INTERACTIVE_SELECTORS).toContain('select');
      expect(INTERACTIVE_SELECTORS).toContain('[role="button"]');
    });
  });
});
