/**
 * DesignForge Threshold Calculator Tests
 */

import { describe, it, expect } from 'vitest';
import {
  calculateThreshold,
  getThreshold,
  exceedsThreshold,
  getThresholdsForPage,
  createThresholdCalculator,
} from '../../lib/diff/threshold-calculator';
import type { PageType, Breakpoint, DesignForgeConfig } from '../../lib/types/config';

describe('Threshold Calculator', () => {
  const mockConfig: Partial<DesignForgeConfig> = {
    thresholds: {
      landing: { visualDiffThreshold: 0.005, isCritical: true, maxConsoleErrors: 0 },
      product: { visualDiffThreshold: 0.01, isCritical: true, maxConsoleErrors: 0 },
      listing: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
      checkout: { visualDiffThreshold: 0.005, isCritical: true, maxConsoleErrors: 0 },
      form: { visualDiffThreshold: 0.01, isCritical: false, maxConsoleErrors: 0 },
      content: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
      utility: { visualDiffThreshold: 0.05, isCritical: false, maxConsoleErrors: 0 },
      other: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
    },
  };

  describe('calculateThreshold', () => {
    it('returns global default when no options provided', () => {
      const result = calculateThreshold();

      expect(result.threshold).toBe(0.01);
      expect(result.source).toBe('global');
      expect(result.multiplier).toBe(1);
    });

    it('uses page-type threshold from config', () => {
      const result = calculateThreshold(mockConfig, { pageType: 'landing' });

      expect(result.threshold).toBe(0.005);
      expect(result.baseThreshold).toBe(0.005);
      expect(result.source).toBe('pageType');
      expect(result.pageType).toBe('landing');
      expect(result.isCritical).toBe(true);
    });

    it('uses page override over page-type threshold', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'landing',
        pageOverride: 0.001,
      });

      expect(result.threshold).toBe(0.001);
      expect(result.source).toBe('pageOverride');
    });

    it('applies breakpoint multiplier', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'landing',
        breakpoint: 'mobile',
      });

      // 0.005 * 1.2 = 0.006
      expect(result.threshold).toBe(0.006);
      expect(result.baseThreshold).toBe(0.005);
      expect(result.multiplier).toBe(1.2);
    });

    it('uses desktop with no multiplier adjustment', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'landing',
        breakpoint: 'desktop',
      });

      expect(result.threshold).toBe(0.005);
      expect(result.multiplier).toBe(1.0);
    });

    it('uses tablet with 1.1 multiplier', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'product',
        breakpoint: 'tablet',
      });

      // 0.01 * 1.1 = 0.011
      expect(result.threshold).toBe(0.011);
      expect(result.multiplier).toBe(1.1);
    });

    it('supports custom breakpoint multipliers', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'landing',
        breakpoint: 'mobile',
        breakpointMultipliers: { mobile: 2.0 },
      });

      // 0.005 * 2.0 = 0.01
      expect(result.threshold).toBe(0.01);
      expect(result.multiplier).toBe(2.0);
    });

    it('uses default page-type threshold when not in config', () => {
      const result = calculateThreshold({}, { pageType: 'landing' });

      // Default for landing is 0.005
      expect(result.threshold).toBe(0.005);
      expect(result.source).toBe('pageType');
    });

    it('returns deterministic results (same inputs = same outputs)', () => {
      const options = {
        pageType: 'listing' as PageType,
        breakpoint: 'mobile' as Breakpoint,
      };

      const result1 = calculateThreshold(mockConfig, options);
      const result2 = calculateThreshold(mockConfig, options);

      expect(result1.threshold).toBe(result2.threshold);
      expect(result1.baseThreshold).toBe(result2.baseThreshold);
      expect(result1.multiplier).toBe(result2.multiplier);
    });

    it('tracks isCritical flag from config', () => {
      const landingResult = calculateThreshold(mockConfig, { pageType: 'landing' });
      const listingResult = calculateThreshold(mockConfig, { pageType: 'listing' });

      expect(landingResult.isCritical).toBe(true);
      expect(listingResult.isCritical).toBe(false);
    });
  });

  describe('getThreshold', () => {
    it('returns threshold value for page type and breakpoint', () => {
      const threshold = getThreshold(mockConfig, 'landing', 'desktop');
      expect(threshold).toBe(0.005);
    });

    it('applies breakpoint multiplier', () => {
      const threshold = getThreshold(mockConfig, 'landing', 'mobile');
      expect(threshold).toBe(0.006);
    });

    it('uses page override when provided', () => {
      const threshold = getThreshold(mockConfig, 'landing', 'desktop', 0.001);
      expect(threshold).toBe(0.001);
    });
  });

  describe('exceedsThreshold', () => {
    it('returns true when score exceeds threshold', () => {
      const exceeds = exceedsThreshold(0.01, mockConfig, 'landing', 'desktop');
      expect(exceeds).toBe(true); // 0.01 > 0.005
    });

    it('returns false when score equals threshold', () => {
      const exceeds = exceedsThreshold(0.005, mockConfig, 'landing', 'desktop');
      expect(exceeds).toBe(false); // 0.005 is not > 0.005
    });

    it('returns false when score is below threshold', () => {
      const exceeds = exceedsThreshold(0.001, mockConfig, 'landing', 'desktop');
      expect(exceeds).toBe(false);
    });

    it('considers breakpoint multiplier', () => {
      // Mobile threshold for landing = 0.006
      const exceeds = exceedsThreshold(0.0055, mockConfig, 'landing', 'mobile');
      expect(exceeds).toBe(false); // 0.0055 < 0.006
    });
  });

  describe('getThresholdsForPage', () => {
    it('returns thresholds for all default breakpoints', () => {
      const thresholds = getThresholdsForPage(mockConfig, 'landing');

      expect(thresholds.mobile.threshold).toBe(0.006);
      expect(thresholds.tablet.threshold).toBe(0.0055);
      expect(thresholds.desktop.threshold).toBe(0.005);
    });

    it('returns thresholds for specified breakpoints', () => {
      const thresholds = getThresholdsForPage(mockConfig, 'landing', ['mobile', 'desktop']);

      expect(Object.keys(thresholds)).toEqual(['mobile', 'desktop']);
    });

    it('applies page override to all breakpoints', () => {
      const thresholds = getThresholdsForPage(mockConfig, 'landing', ['mobile', 'desktop'], 0.01);

      expect(thresholds.mobile.threshold).toBe(0.012); // 0.01 * 1.2
      expect(thresholds.desktop.threshold).toBe(0.01); // 0.01 * 1.0
    });
  });

  describe('createThresholdCalculator', () => {
    it('creates a bound calculator', () => {
      const calculator = createThresholdCalculator(mockConfig);

      expect(calculator.get('landing', 'desktop')).toBe(0.005);
      expect(calculator.exceeds(0.01, 'landing', 'desktop')).toBe(true);
    });

    it('calculate method works with options', () => {
      const calculator = createThresholdCalculator(mockConfig);
      const result = calculator.calculate({
        pageType: 'product',
        breakpoint: 'tablet',
      });

      expect(result.threshold).toBe(0.011);
    });

    it('getForPage method returns all breakpoint thresholds', () => {
      const calculator = createThresholdCalculator(mockConfig);
      const thresholds = calculator.getForPage('landing');

      expect(thresholds.mobile).toBeDefined();
      expect(thresholds.tablet).toBeDefined();
      expect(thresholds.desktop).toBeDefined();
    });
  });

  describe('edge cases', () => {
    it('handles undefined config gracefully', () => {
      const result = calculateThreshold(undefined, { pageType: 'landing' });
      expect(result.threshold).toBe(0.005); // Default for landing
    });

    it('handles empty config gracefully', () => {
      const result = calculateThreshold({}, { pageType: 'landing' });
      expect(result.threshold).toBe(0.005);
    });

    it('handles missing page type in config', () => {
      const partialConfig: Partial<DesignForgeConfig> = {
        thresholds: {
          landing: { visualDiffThreshold: 0.005, isCritical: true, maxConsoleErrors: 0 },
        } as DesignForgeConfig['thresholds'],
      };

      const result = calculateThreshold(partialConfig, { pageType: 'product' });
      expect(result.threshold).toBe(0.01); // Default for product
    });

    it('rounds threshold to 6 decimal places', () => {
      const result = calculateThreshold(mockConfig, {
        pageType: 'listing', // 0.02
        breakpoint: 'tablet', // * 1.1 = 0.022
      });

      // Should be exactly 0.022, not 0.022000000000000002
      expect(result.threshold).toBe(0.022);
      expect(result.threshold.toString()).not.toContain('e');
    });
  });
});
