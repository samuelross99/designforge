/**
 * DesignForge Contrast Verification Runner
 *
 * Measures color contrast on specified selectors and compares to WCAG thresholds.
 * Fails when contrast is below configured minimum ratio.
 *
 * @module designforge/lib/verification/runners/contrast-runner
 */

import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';

// =============================================================================
// Types
// =============================================================================

/**
 * Contrast runner configuration options.
 */
export interface ContrastRunnerConfig {
  /** Selectors to check contrast for */
  selectors?: string[];
  /** Minimum contrast ratio threshold (default: 4.5 for WCAG AA normal text) */
  minRatio?: number;
  /** WCAG level to check against */
  wcagLevel?: 'AA' | 'AAA';
  /** Text size category for threshold determination */
  textSize?: 'normal' | 'large';
  /** Whether to fail on first violation or collect all */
  failFast?: boolean;
}

/**
 * Color represented as RGB values.
 */
export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Result of contrast measurement for a single element.
 */
export interface ContrastMeasurement {
  selector: string;
  element: string;
  foreground: string;
  background: string;
  contrastRatio: number;
  requiredRatio: number;
  passed: boolean;
  wcagLevel: 'AA' | 'AAA';
  textSize: 'normal' | 'large';
}

// =============================================================================
// WCAG Contrast Thresholds
// =============================================================================

export const WCAG_CONTRAST_THRESHOLDS = {
  /** WCAG AA - Normal text (< 18pt or < 14pt bold) */
  AA_NORMAL: 4.5,
  /** WCAG AA - Large text (>= 18pt or >= 14pt bold) */
  AA_LARGE: 3.0,
  /** WCAG AAA - Normal text */
  AAA_NORMAL: 7.0,
  /** WCAG AAA - Large text */
  AAA_LARGE: 4.5,
} as const;

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Parse a CSS color string to RGB values.
 */
export function parseColor(colorString: string): RGBColor | null {
  // Handle rgb() and rgba() format
  const rgbMatch = colorString.match(
    /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*[\d.]+)?\)/
  );
  if (rgbMatch) {
    return {
      r: parseInt(rgbMatch[1], 10),
      g: parseInt(rgbMatch[2], 10),
      b: parseInt(rgbMatch[3], 10),
    };
  }

  // Handle hex format
  const hexMatch = colorString.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (hexMatch) {
    return {
      r: parseInt(hexMatch[1], 16),
      g: parseInt(hexMatch[2], 16),
      b: parseInt(hexMatch[3], 16),
    };
  }

  // Handle shorthand hex format
  const shortHexMatch = colorString.match(/^#?([a-f\d])([a-f\d])([a-f\d])$/i);
  if (shortHexMatch) {
    return {
      r: parseInt(shortHexMatch[1] + shortHexMatch[1], 16),
      g: parseInt(shortHexMatch[2] + shortHexMatch[2], 16),
      b: parseInt(shortHexMatch[3] + shortHexMatch[3], 16),
    };
  }

  return null;
}

/**
 * Calculate relative luminance of an RGB color.
 * Formula from WCAG 2.1: https://www.w3.org/WAI/GL/wiki/Relative_luminance
 */
export function calculateLuminance(color: RGBColor): number {
  const sRGB = [color.r / 255, color.g / 255, color.b / 255];
  const [r, g, b] = sRGB.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calculate contrast ratio between two colors.
 * Formula from WCAG 2.1: https://www.w3.org/WAI/GL/wiki/Contrast_ratio
 */
export function calculateContrastRatio(
  foreground: RGBColor,
  background: RGBColor
): number {
  const l1 = calculateLuminance(foreground);
  const l2 = calculateLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Get the required contrast ratio for a given WCAG level and text size.
 */
export function getRequiredRatio(
  wcagLevel: 'AA' | 'AAA',
  textSize: 'normal' | 'large'
): number {
  if (wcagLevel === 'AAA') {
    return textSize === 'large'
      ? WCAG_CONTRAST_THRESHOLDS.AAA_LARGE
      : WCAG_CONTRAST_THRESHOLDS.AAA_NORMAL;
  }
  return textSize === 'large'
    ? WCAG_CONTRAST_THRESHOLDS.AA_LARGE
    : WCAG_CONTRAST_THRESHOLDS.AA_NORMAL;
}

// =============================================================================
// Contrast Runner Implementation
// =============================================================================

/**
 * Run contrast verification on specified selectors.
 */
export const contrastRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as ContrastRunnerConfig;
    const selectors = config.selectors || (test.selector ? [test.selector] : ['body *']);
    const wcagLevel = config.wcagLevel || 'AA';
    const textSize = config.textSize || 'normal';
    const minRatio = config.minRatio || getRequiredRatio(wcagLevel, textSize);
    const failFast = config.failFast ?? false;

    const measurements: ContrastMeasurement[] = [];
    const failures: ContrastMeasurement[] = [];

    for (const selector of selectors) {
      // Get all matching elements
      const elements = await page.$$(selector);

      for (let i = 0; i < elements.length && (failures.length === 0 || !failFast); i++) {
        const element = elements[i];

        try {
          // Get computed styles
          const styles = await element.evaluate((el) => {
            const computed = window.getComputedStyle(el);
            return {
              color: computed.color,
              backgroundColor: computed.backgroundColor,
              tagName: el.tagName.toLowerCase(),
              textContent: el.textContent?.slice(0, 50) || '',
            };
          });

          // Parse colors
          const foreground = parseColor(styles.color);
          const background = parseColor(styles.backgroundColor);

          // Skip if colors couldn't be parsed or background is transparent
          if (!foreground || !background) {
            continue;
          }

          // Skip transparent backgrounds (rgba with alpha 0)
          if (styles.backgroundColor.includes('rgba') && styles.backgroundColor.includes(', 0)')) {
            continue;
          }

          // Calculate contrast ratio
          const contrastRatio = calculateContrastRatio(foreground, background);
          const passed = contrastRatio >= minRatio;

          const measurement: ContrastMeasurement = {
            selector,
            element: `<${styles.tagName}>${styles.textContent.slice(0, 30)}${styles.textContent.length > 30 ? '...' : ''}</${styles.tagName}>`,
            foreground: styles.color,
            background: styles.backgroundColor,
            contrastRatio: Math.round(contrastRatio * 100) / 100,
            requiredRatio: minRatio,
            passed,
            wcagLevel,
            textSize,
          };

          measurements.push(measurement);
          if (!passed) {
            failures.push(measurement);
          }
        } catch {
          // Skip elements that can't be evaluated
          continue;
        }
      }
    }

    // Determine pass/fail
    const passed = failures.length === 0;

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      measurements: {
        totalElements: measurements.length,
        passedElements: measurements.length - failures.length,
        failedElements: failures.length,
        wcagLevel,
        textSize,
        requiredRatio: minRatio,
      },
      data: {
        failures: failures.slice(0, 10), // Limit to first 10 failures
        sampleMeasurements: measurements.slice(0, 5), // Include some sample measurements
      },
    };

    // Build failure message if failed
    let failureMessage: string | undefined;
    if (!passed) {
      const failureSummary = failures
        .slice(0, 5)
        .map(
          (f) =>
            `- ${f.element}: ${f.contrastRatio}:1 (required ${f.requiredRatio}:1)`
        )
        .join('\n');

      failureMessage = `Found ${failures.length} element(s) with insufficient contrast (WCAG ${wcagLevel} ${textSize} text):\n${failureSummary}`;
      if (failures.length > 5) {
        failureMessage += `\n... and ${failures.length - 5} more`;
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
          const screenshotPath = path.join(
            screenshotDir,
            `${test.id}-contrast-failure.png`
          );
          await page.screenshot({ path: screenshotPath, fullPage: true });
          evidence.screenshotPath = screenshotPath;
        } catch {
          // Ignore screenshot errors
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
 * Register the contrast runner.
 */
export function registerContrastRunner(): void {
  registerRunner('contrast', contrastRunner);
}

// Auto-register on import
registerContrastRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a contrast test configuration.
 */
export function createContrastTestConfig(
  options: Partial<ContrastRunnerConfig> = {}
): ContrastRunnerConfig {
  return {
    selectors: options.selectors,
    minRatio: options.minRatio,
    wcagLevel: options.wcagLevel || 'AA',
    textSize: options.textSize || 'normal',
    failFast: options.failFast ?? false,
  };
}

/**
 * Check if a contrast ratio meets a specific WCAG level.
 */
export function meetsWcagLevel(
  ratio: number,
  level: 'AA' | 'AAA',
  textSize: 'normal' | 'large'
): boolean {
  return ratio >= getRequiredRatio(level, textSize);
}
