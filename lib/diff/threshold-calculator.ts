/**
 * DesignForge Threshold Calculator
 *
 * Computes adaptive diff thresholds based on:
 * - Default config thresholds
 * - Page-type specific overrides
 * - Breakpoint adjustments
 *
 * Formula:
 *   effectiveThreshold = baseThreshold * breakpointMultiplier
 *
 * Where:
 *   baseThreshold = pageSpecific ?? pageTypeDefault ?? globalDefault
 *   breakpointMultiplier = config value for breakpoint (defaults to 1.0)
 *
 * @module designforge/lib/diff/threshold-calculator
 */

import type { PageType, Breakpoint, PageThresholds, DesignForgeConfig } from '../types/config';

/**
 * Default multipliers for breakpoints.
 * Mobile tends to have more variation due to responsive behavior.
 */
const DEFAULT_BREAKPOINT_MULTIPLIERS: Record<Breakpoint, number> = {
  mobile: 1.2, // 20% more tolerance for mobile
  tablet: 1.1, // 10% more tolerance for tablet
  desktop: 1.0, // No adjustment for desktop (baseline)
  wide: 1.0, // No adjustment for wide (same as desktop)
};

/**
 * Default global threshold if no config is provided.
 */
const DEFAULT_GLOBAL_THRESHOLD = 0.01;

/**
 * Default thresholds by page type.
 */
const DEFAULT_PAGE_TYPE_THRESHOLDS: Record<PageType, number> = {
  landing: 0.005,
  product: 0.01,
  listing: 0.02,
  checkout: 0.005,
  form: 0.01,
  content: 0.02,
  utility: 0.05,
  other: 0.02,
};

/**
 * Options for threshold calculation.
 */
export interface ThresholdOptions {
  /** Page type for threshold lookup */
  pageType?: PageType;
  /** Breakpoint for multiplier adjustment */
  breakpoint?: Breakpoint;
  /** Page-specific threshold override */
  pageOverride?: number;
  /** Custom breakpoint multipliers */
  breakpointMultipliers?: Partial<Record<Breakpoint, number>>;
}

/**
 * Result from threshold calculation.
 */
export interface ThresholdResult {
  /** Effective threshold to use */
  threshold: number;
  /** Base threshold before adjustments */
  baseThreshold: number;
  /** Multiplier applied */
  multiplier: number;
  /** Source of the base threshold */
  source: 'pageOverride' | 'pageType' | 'global';
  /** Page type used (if any) */
  pageType?: PageType;
  /** Breakpoint used (if any) */
  breakpoint?: Breakpoint;
  /** Whether this page is marked critical */
  isCritical: boolean;
}

/**
 * Round threshold to 6 decimal places for deterministic output.
 */
function roundThreshold(value: number): number {
  return Math.round(value * 1000000) / 1000000;
}

/**
 * Calculate the effective diff threshold.
 *
 * Priority (highest to lowest):
 * 1. Page-specific override
 * 2. Page-type threshold from config
 * 3. Global default
 *
 * The result is then multiplied by breakpoint adjustment factor.
 */
export function calculateThreshold(
  config?: Partial<DesignForgeConfig>,
  options: ThresholdOptions = {}
): ThresholdResult {
  const {
    pageType,
    breakpoint,
    pageOverride,
    breakpointMultipliers = {},
  } = options;

  // Determine base threshold
  let baseThreshold: number;
  let source: 'pageOverride' | 'pageType' | 'global';
  let isCritical = false;

  if (pageOverride !== undefined) {
    // Page-specific override takes highest priority
    baseThreshold = pageOverride;
    source = 'pageOverride';
  } else if (pageType && config?.thresholds?.[pageType]) {
    // Page-type threshold from config
    const pageTypeThresholds = config.thresholds[pageType] as PageThresholds;
    baseThreshold = pageTypeThresholds.visualDiffThreshold ?? DEFAULT_PAGE_TYPE_THRESHOLDS[pageType];
    isCritical = pageTypeThresholds.isCritical ?? false;
    source = 'pageType';
  } else if (pageType) {
    // Use default page-type threshold
    baseThreshold = DEFAULT_PAGE_TYPE_THRESHOLDS[pageType];
    source = 'pageType';
  } else {
    // Fall back to global default
    baseThreshold = DEFAULT_GLOBAL_THRESHOLD;
    source = 'global';
  }

  // Determine breakpoint multiplier
  let multiplier = 1.0;
  if (breakpoint) {
    multiplier = breakpointMultipliers[breakpoint] ??
                 DEFAULT_BREAKPOINT_MULTIPLIERS[breakpoint] ??
                 1.0;
  }

  // Calculate final threshold
  const threshold = roundThreshold(baseThreshold * multiplier);

  return {
    threshold,
    baseThreshold,
    multiplier,
    source,
    pageType,
    breakpoint,
    isCritical,
  };
}

/**
 * Get threshold for a specific page and breakpoint combination.
 * Convenience wrapper around calculateThreshold.
 */
export function getThreshold(
  config: Partial<DesignForgeConfig> | undefined,
  pageType: PageType,
  breakpoint: Breakpoint,
  pageOverride?: number
): number {
  const result = calculateThreshold(config, {
    pageType,
    breakpoint,
    pageOverride,
  });
  return result.threshold;
}

/**
 * Check if a diff score exceeds the threshold.
 */
export function exceedsThreshold(
  score: number,
  config: Partial<DesignForgeConfig> | undefined,
  pageType: PageType,
  breakpoint: Breakpoint,
  pageOverride?: number
): boolean {
  const threshold = getThreshold(config, pageType, breakpoint, pageOverride);
  return score > threshold;
}

/**
 * Get all thresholds for a set of breakpoints.
 */
export function getThresholdsForPage(
  config: Partial<DesignForgeConfig> | undefined,
  pageType: PageType,
  breakpoints: Breakpoint[] = ['mobile', 'tablet', 'desktop'],
  pageOverride?: number
): Record<Breakpoint, ThresholdResult> {
  const results: Partial<Record<Breakpoint, ThresholdResult>> = {};

  for (const breakpoint of breakpoints) {
    results[breakpoint] = calculateThreshold(config, {
      pageType,
      breakpoint,
      pageOverride,
    });
  }

  return results as Record<Breakpoint, ThresholdResult>;
}

/**
 * Create a threshold calculator bound to a specific config.
 */
export function createThresholdCalculator(config: Partial<DesignForgeConfig>) {
  return {
    calculate: (options: ThresholdOptions) => calculateThreshold(config, options),
    get: (pageType: PageType, breakpoint: Breakpoint, pageOverride?: number) =>
      getThreshold(config, pageType, breakpoint, pageOverride),
    exceeds: (score: number, pageType: PageType, breakpoint: Breakpoint, pageOverride?: number) =>
      exceedsThreshold(score, config, pageType, breakpoint, pageOverride),
    getForPage: (pageType: PageType, breakpoints?: Breakpoint[], pageOverride?: number) =>
      getThresholdsForPage(config, pageType, breakpoints, pageOverride),
  };
}
