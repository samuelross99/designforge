/**
 * Tests for Contrast Verification Runner
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Page, ElementHandle } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  contrastRunner,
  registerContrastRunner,
  createContrastTestConfig,
  parseColor,
  calculateLuminance,
  calculateContrastRatio,
  getRequiredRatio,
  meetsWcagLevel,
  WCAG_CONTRAST_THRESHOLDS,
} from '../../../lib/verification/runners/contrast-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Test Helpers
// =============================================================================

function createMockPage(elements: Array<{
  selector: string;
  color: string;
  backgroundColor: string;
  tagName?: string;
  textContent?: string;
}> = []): Page {
  const mockElements: ElementHandle[] = elements.map((el) => ({
    evaluate: vi.fn().mockResolvedValue({
      color: el.color,
      backgroundColor: el.backgroundColor,
      tagName: el.tagName || 'span',
      textContent: el.textContent || 'Sample text',
    }),
  })) as unknown as ElementHandle[];

  return {
    $$: vi.fn().mockImplementation((selector) => {
      const matching = elements.filter((el) => el.selector === selector);
      if (matching.length > 0) {
        return Promise.resolve(
          matching.map((el) => ({
            evaluate: vi.fn().mockResolvedValue({
              color: el.color,
              backgroundColor: el.backgroundColor,
              tagName: el.tagName || 'span',
              textContent: el.textContent || 'Sample text',
            }),
          }))
        );
      }
      return Promise.resolve(mockElements);
    }),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
  } as unknown as Page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-contrast-1',
    name: 'Contrast Test',
    type: 'contrast',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 30000,
    skip: false,
    ...overrides,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Contrast Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('parseColor', () => {
    it('should parse rgb() format', () => {
      const color = parseColor('rgb(255, 128, 64)');
      expect(color).toEqual({ r: 255, g: 128, b: 64 });
    });

    it('should parse rgba() format', () => {
      const color = parseColor('rgba(100, 150, 200, 0.5)');
      expect(color).toEqual({ r: 100, g: 150, b: 200 });
    });

    it('should parse hex format', () => {
      const color = parseColor('#ff8040');
      expect(color).toEqual({ r: 255, g: 128, b: 64 });
    });

    it('should parse shorthand hex format', () => {
      const color = parseColor('#f84');
      expect(color).toEqual({ r: 255, g: 136, b: 68 });
    });

    it('should parse hex without #', () => {
      const color = parseColor('ff8040');
      expect(color).toEqual({ r: 255, g: 128, b: 64 });
    });

    it('should return null for invalid color', () => {
      expect(parseColor('invalid')).toBeNull();
      expect(parseColor('hsl(0, 100%, 50%)')).toBeNull();
    });
  });

  describe('calculateLuminance', () => {
    it('should return 0 for pure black', () => {
      const luminance = calculateLuminance({ r: 0, g: 0, b: 0 });
      expect(luminance).toBe(0);
    });

    it('should return 1 for pure white', () => {
      const luminance = calculateLuminance({ r: 255, g: 255, b: 255 });
      expect(luminance).toBeCloseTo(1, 5);
    });

    it('should calculate luminance for mid-gray', () => {
      const luminance = calculateLuminance({ r: 128, g: 128, b: 128 });
      expect(luminance).toBeGreaterThan(0);
      expect(luminance).toBeLessThan(1);
    });
  });

  describe('calculateContrastRatio', () => {
    it('should return 21 for black on white', () => {
      const black = { r: 0, g: 0, b: 0 };
      const white = { r: 255, g: 255, b: 255 };
      const ratio = calculateContrastRatio(black, white);
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('should return 1 for same colors', () => {
      const color = { r: 128, g: 128, b: 128 };
      const ratio = calculateContrastRatio(color, color);
      expect(ratio).toBe(1);
    });

    it('should be symmetric (order independent)', () => {
      const color1 = { r: 100, g: 50, b: 200 };
      const color2 = { r: 200, g: 150, b: 50 };
      const ratio1 = calculateContrastRatio(color1, color2);
      const ratio2 = calculateContrastRatio(color2, color1);
      expect(ratio1).toBe(ratio2);
    });
  });

  describe('getRequiredRatio', () => {
    it('should return correct thresholds for WCAG AA', () => {
      expect(getRequiredRatio('AA', 'normal')).toBe(WCAG_CONTRAST_THRESHOLDS.AA_NORMAL);
      expect(getRequiredRatio('AA', 'large')).toBe(WCAG_CONTRAST_THRESHOLDS.AA_LARGE);
    });

    it('should return correct thresholds for WCAG AAA', () => {
      expect(getRequiredRatio('AAA', 'normal')).toBe(WCAG_CONTRAST_THRESHOLDS.AAA_NORMAL);
      expect(getRequiredRatio('AAA', 'large')).toBe(WCAG_CONTRAST_THRESHOLDS.AAA_LARGE);
    });
  });

  describe('meetsWcagLevel', () => {
    it('should return true when ratio meets threshold', () => {
      expect(meetsWcagLevel(4.5, 'AA', 'normal')).toBe(true);
      expect(meetsWcagLevel(7.0, 'AAA', 'normal')).toBe(true);
      expect(meetsWcagLevel(3.0, 'AA', 'large')).toBe(true);
    });

    it('should return false when ratio is below threshold', () => {
      expect(meetsWcagLevel(4.4, 'AA', 'normal')).toBe(false);
      expect(meetsWcagLevel(6.9, 'AAA', 'normal')).toBe(false);
      expect(meetsWcagLevel(2.9, 'AA', 'large')).toBe(false);
    });
  });

  describe('contrastRunner', () => {
    it('should pass when all elements have sufficient contrast', async () => {
      const page = createMockPage([
        {
          selector: '.text',
          color: 'rgb(0, 0, 0)', // Black
          backgroundColor: 'rgb(255, 255, 255)', // White
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.text'] },
      });

      const result = await contrastRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.failedElements).toBe(0);
    });

    it('should fail when contrast is below threshold', async () => {
      const page = createMockPage([
        {
          selector: '.low-contrast',
          color: 'rgb(150, 150, 150)', // Light gray
          backgroundColor: 'rgb(200, 200, 200)', // Lighter gray
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.low-contrast'] },
      });

      const result = await contrastRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('insufficient contrast');
      expect(result.evidence?.measurements?.failedElements).toBe(1);
    });

    it('should skip transparent backgrounds', async () => {
      const page = createMockPage([
        {
          selector: '.transparent-bg',
          color: 'rgb(100, 100, 100)',
          backgroundColor: 'rgba(255, 255, 255, 0)', // Fully transparent
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.transparent-bg'] },
      });

      const result = await contrastRunner(test, page);

      // Should pass since transparent backgrounds are skipped
      expect(result.passed).toBe(true);
    });

    it('should use WCAG AAA thresholds when configured', async () => {
      const page = createMockPage([
        {
          selector: '.text',
          color: 'rgb(0, 0, 0)', // Black
          backgroundColor: 'rgb(180, 180, 180)', // Gray - passes AA but not AAA
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.text'], wcagLevel: 'AAA' },
      });

      const result = await contrastRunner(test, page);

      // May fail with AAA threshold (7:1 for normal text)
      // The gray gives around 5.32:1 contrast
      expect(result.evidence?.measurements?.wcagLevel).toBe('AAA');
      expect(result.evidence?.measurements?.requiredRatio).toBe(7.0);
    });

    it('should use large text thresholds when configured', async () => {
      const page = createMockPage([
        {
          selector: '.large-text',
          color: 'rgb(0, 0, 0)',
          backgroundColor: 'rgb(200, 200, 200)',
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.large-text'], textSize: 'large' },
      });

      const result = await contrastRunner(test, page);

      expect(result.evidence?.measurements?.textSize).toBe('large');
      expect(result.evidence?.measurements?.requiredRatio).toBe(3.0);
    });

    it('should use custom minRatio when specified', async () => {
      const page = createMockPage([
        {
          selector: '.custom',
          color: 'rgb(0, 0, 0)',
          backgroundColor: 'rgb(255, 255, 255)',
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.custom'], minRatio: 10.0 },
      });

      const result = await contrastRunner(test, page);

      expect(result.evidence?.measurements?.requiredRatio).toBe(10.0);
    });

    it('should handle errors gracefully', async () => {
      const page = {
        $$: vi.fn().mockRejectedValue(new Error('Page not loaded')),
        screenshot: vi.fn(),
      } as unknown as Page;
      const test = createTestAcceptanceTest();

      const result = await contrastRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Page not loaded');
    });

    it('should include failure details in evidence', async () => {
      const page = createMockPage([
        {
          selector: '.fail',
          color: 'rgb(180, 180, 180)',
          backgroundColor: 'rgb(200, 200, 200)',
          tagName: 'p',
          textContent: 'Low contrast paragraph',
        },
      ]);
      const test = createTestAcceptanceTest({
        config: { selectors: ['.fail'] },
      });

      const result = await contrastRunner(test, page);

      expect(result.passed).toBe(false);
      const data = result.evidence?.data as Record<string, unknown>;
      expect(data.failures).toBeDefined();
      expect(Array.isArray(data.failures)).toBe(true);
    });
  });

  describe('registerContrastRunner', () => {
    it('should register the contrast runner', () => {
      // Runner is auto-registered on import
      expect(hasRunner('contrast')).toBe(true);
      expect(getRunner('contrast')).toBe(contrastRunner);
    });
  });

  describe('createContrastTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createContrastTestConfig();

      expect(config.wcagLevel).toBe('AA');
      expect(config.textSize).toBe('normal');
      expect(config.failFast).toBe(false);
    });

    it('should create config with custom options', () => {
      const config = createContrastTestConfig({
        selectors: ['.heading', '.body'],
        minRatio: 7.0,
        wcagLevel: 'AAA',
        textSize: 'large',
        failFast: true,
      });

      expect(config.selectors).toEqual(['.heading', '.body']);
      expect(config.minRatio).toBe(7.0);
      expect(config.wcagLevel).toBe('AAA');
      expect(config.textSize).toBe('large');
      expect(config.failFast).toBe(true);
    });
  });

  describe('WCAG_CONTRAST_THRESHOLDS', () => {
    it('should have correct threshold values', () => {
      expect(WCAG_CONTRAST_THRESHOLDS.AA_NORMAL).toBe(4.5);
      expect(WCAG_CONTRAST_THRESHOLDS.AA_LARGE).toBe(3.0);
      expect(WCAG_CONTRAST_THRESHOLDS.AAA_NORMAL).toBe(7.0);
      expect(WCAG_CONTRAST_THRESHOLDS.AAA_LARGE).toBe(4.5);
    });
  });
});
