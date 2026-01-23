/**
 * DesignForge Touch Target Verification Runner
 *
 * Asserts that interactive elements meet minimum touch target size requirements
 * and optionally checks for overlapping targets.
 *
 * @module designforge/lib/verification/runners/touch-target-runner
 */

import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';

// =============================================================================
// Types
// =============================================================================

/**
 * Touch target runner configuration options.
 */
export interface TouchTargetRunnerConfig {
  /** Selectors to check for touch target compliance */
  selectors?: string[];
  /** Minimum width in pixels (default: 44px per WCAG 2.5.5) */
  minWidth?: number;
  /** Minimum height in pixels (default: 44px per WCAG 2.5.5) */
  minHeight?: number;
  /** Whether to check for overlapping targets */
  checkOverlaps?: boolean;
  /** Minimum spacing between targets when checking overlaps (default: 8px) */
  minSpacing?: number;
  /** Whether to fail on first violation or collect all */
  failFast?: boolean;
}

/**
 * Bounding box for an element.
 */
export interface ElementBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

/**
 * Result of touch target measurement for a single element.
 */
export interface TouchTargetMeasurement {
  selector: string;
  element: string;
  bounds: ElementBounds;
  meetsMinWidth: boolean;
  meetsMinHeight: boolean;
  passed: boolean;
}

/**
 * Result of overlap detection between two elements.
 */
export interface OverlapResult {
  element1: string;
  element2: string;
  bounds1: ElementBounds;
  bounds2: ElementBounds;
  overlapArea: number;
  spacing: number;
}

// =============================================================================
// Constants
// =============================================================================

/**
 * Default minimum touch target size per WCAG 2.5.5 (Target Size Enhanced) AAA.
 * WCAG 2.5.8 (Target Size Minimum) AA requires 24x24px.
 */
export const WCAG_TOUCH_TARGET = {
  /** WCAG 2.5.8 AA minimum (24x24px) */
  AA_MIN: 24,
  /** WCAG 2.5.5 AAA enhanced (44x44px) */
  AAA_MIN: 44,
  /** Default minimum spacing between targets */
  DEFAULT_SPACING: 8,
} as const;

/**
 * Default selectors for interactive elements.
 */
export const INTERACTIVE_SELECTORS = [
  'a',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[tabindex]:not([tabindex="-1"])',
] as const;

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Check if two bounding boxes overlap.
 */
export function doRectsOverlap(rect1: ElementBounds, rect2: ElementBounds): boolean {
  return !(
    rect1.right <= rect2.x ||
    rect2.right <= rect1.x ||
    rect1.bottom <= rect2.y ||
    rect2.bottom <= rect1.y
  );
}

/**
 * Calculate the overlap area between two rectangles.
 */
export function calculateOverlapArea(rect1: ElementBounds, rect2: ElementBounds): number {
  const xOverlap = Math.max(
    0,
    Math.min(rect1.right, rect2.right) - Math.max(rect1.x, rect2.x)
  );
  const yOverlap = Math.max(
    0,
    Math.min(rect1.bottom, rect2.bottom) - Math.max(rect1.y, rect2.y)
  );
  return xOverlap * yOverlap;
}

/**
 * Calculate the minimum spacing between two rectangles.
 */
export function calculateSpacing(rect1: ElementBounds, rect2: ElementBounds): number {
  // If they overlap, spacing is negative (or zero)
  if (doRectsOverlap(rect1, rect2)) {
    return 0;
  }

  // Calculate horizontal and vertical gaps
  const horizontalGap = Math.max(0, Math.max(rect2.x - rect1.right, rect1.x - rect2.right));
  const verticalGap = Math.max(0, Math.max(rect2.y - rect1.bottom, rect1.y - rect2.bottom));

  // Return the minimum gap (considering diagonal spacing)
  if (horizontalGap > 0 && verticalGap > 0) {
    // Diagonal - return Euclidean distance
    return Math.sqrt(horizontalGap * horizontalGap + verticalGap * verticalGap);
  }

  // Either horizontal or vertical gap
  return Math.max(horizontalGap, verticalGap);
}

// =============================================================================
// Touch Target Runner Implementation
// =============================================================================

/**
 * Run touch target verification on specified selectors.
 */
export const touchTargetRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as TouchTargetRunnerConfig;
    const selectors = config.selectors || (test.selector ? [test.selector] : INTERACTIVE_SELECTORS.slice());
    const minWidth = config.minWidth ?? WCAG_TOUCH_TARGET.AAA_MIN;
    const minHeight = config.minHeight ?? WCAG_TOUCH_TARGET.AAA_MIN;
    const checkOverlaps = config.checkOverlaps ?? false;
    const minSpacing = config.minSpacing ?? WCAG_TOUCH_TARGET.DEFAULT_SPACING;
    const failFast = config.failFast ?? false;

    const measurements: TouchTargetMeasurement[] = [];
    const failures: TouchTargetMeasurement[] = [];
    const overlaps: OverlapResult[] = [];
    const allBounds: Array<{ element: string; bounds: ElementBounds }> = [];

    // Combine all selectors for querying
    const combinedSelector = selectors.join(', ');
    const elements = await page.$$(combinedSelector);

    for (let i = 0; i < elements.length && (failures.length === 0 || !failFast); i++) {
      const element = elements[i];

      try {
        // Get bounding box and element info
        const info = await element.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return {
            tagName: el.tagName.toLowerCase(),
            text: el.textContent?.slice(0, 30) || '',
            type: (el as HTMLInputElement).type || '',
            bounds: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
              right: rect.right,
              bottom: rect.bottom,
            },
          };
        });

        // Skip elements with zero dimensions (hidden or not rendered)
        if (info.bounds.width === 0 || info.bounds.height === 0) {
          continue;
        }

        const meetsMinWidth = info.bounds.width >= minWidth;
        const meetsMinHeight = info.bounds.height >= minHeight;
        const passed = meetsMinWidth && meetsMinHeight;

        // Build element description
        let elementDesc = `<${info.tagName}`;
        if (info.type) {
          elementDesc += ` type="${info.type}"`;
        }
        elementDesc += `>`;
        if (info.text) {
          elementDesc += `${info.text.slice(0, 20)}${info.text.length > 20 ? '...' : ''}`;
        }
        elementDesc += `</${info.tagName}>`;

        const measurement: TouchTargetMeasurement = {
          selector: combinedSelector,
          element: elementDesc,
          bounds: info.bounds,
          meetsMinWidth,
          meetsMinHeight,
          passed,
        };

        measurements.push(measurement);
        allBounds.push({ element: elementDesc, bounds: info.bounds });

        if (!passed) {
          failures.push(measurement);
        }
      } catch {
        // Skip elements that can't be evaluated
        continue;
      }
    }

    // Check for overlaps if enabled
    if (checkOverlaps && allBounds.length > 1) {
      for (let i = 0; i < allBounds.length; i++) {
        for (let j = i + 1; j < allBounds.length; j++) {
          const elem1 = allBounds[i];
          const elem2 = allBounds[j];
          const overlapArea = calculateOverlapArea(elem1.bounds, elem2.bounds);
          const spacing = calculateSpacing(elem1.bounds, elem2.bounds);

          if (overlapArea > 0 || spacing < minSpacing) {
            overlaps.push({
              element1: elem1.element,
              element2: elem2.element,
              bounds1: elem1.bounds,
              bounds2: elem2.bounds,
              overlapArea,
              spacing,
            });
          }
        }
      }
    }

    // Determine pass/fail
    const sizePassed = failures.length === 0;
    const overlapPassed = overlaps.length === 0;
    const passed = sizePassed && overlapPassed;

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      measurements: {
        totalElements: measurements.length,
        passedElements: measurements.length - failures.length,
        failedElements: failures.length,
        overlappingPairs: overlaps.length,
        minWidth,
        minHeight,
        minSpacing,
        checkOverlaps,
      },
      data: {
        failures: failures.slice(0, 10), // Limit to first 10 failures
        overlaps: overlaps.slice(0, 10), // Limit to first 10 overlaps
        sampleMeasurements: measurements.slice(0, 5), // Include some sample measurements
      },
    };

    // Build failure message if failed
    let failureMessage: string | undefined;
    if (!passed) {
      const parts: string[] = [];

      if (!sizePassed) {
        const sizeSummary = failures
          .slice(0, 3)
          .map(
            (f) =>
              `- ${f.element}: ${Math.round(f.bounds.width)}x${Math.round(f.bounds.height)}px (required ${minWidth}x${minHeight}px)`
          )
          .join('\n');

        parts.push(
          `Found ${failures.length} element(s) below minimum touch target size (${minWidth}x${minHeight}px):\n${sizeSummary}`
        );
        if (failures.length > 3) {
          parts[parts.length - 1] += `\n... and ${failures.length - 3} more`;
        }
      }

      if (!overlapPassed) {
        const overlapSummary = overlaps
          .slice(0, 3)
          .map((o) => {
            if (o.overlapArea > 0) {
              return `- ${o.element1} overlaps ${o.element2} (${Math.round(o.overlapArea)}px² overlap)`;
            }
            return `- ${o.element1} and ${o.element2} are too close (${Math.round(o.spacing)}px spacing, minimum ${minSpacing}px)`;
          })
          .join('\n');

        parts.push(
          `Found ${overlaps.length} overlapping/too-close target pair(s):\n${overlapSummary}`
        );
        if (overlaps.length > 3) {
          parts[parts.length - 1] += `\n... and ${overlaps.length - 3} more`;
        }
      }

      failureMessage = parts.join('\n\n');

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
            `${test.id}-touch-target-failure.png`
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
 * Register the touch target runner.
 */
export function registerTouchTargetRunner(): void {
  registerRunner('touch-target', touchTargetRunner);
}

// Auto-register on import
registerTouchTargetRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a touch target test configuration.
 */
export function createTouchTargetTestConfig(
  options: Partial<TouchTargetRunnerConfig> = {}
): TouchTargetRunnerConfig {
  return {
    selectors: options.selectors,
    minWidth: options.minWidth ?? WCAG_TOUCH_TARGET.AAA_MIN,
    minHeight: options.minHeight ?? WCAG_TOUCH_TARGET.AAA_MIN,
    checkOverlaps: options.checkOverlaps ?? false,
    minSpacing: options.minSpacing ?? WCAG_TOUCH_TARGET.DEFAULT_SPACING,
    failFast: options.failFast ?? false,
  };
}

/**
 * Check if element dimensions meet WCAG AA minimum (24x24px).
 */
export function meetsWcagAA(width: number, height: number): boolean {
  return width >= WCAG_TOUCH_TARGET.AA_MIN && height >= WCAG_TOUCH_TARGET.AA_MIN;
}

/**
 * Check if element dimensions meet WCAG AAA enhanced (44x44px).
 */
export function meetsWcagAAA(width: number, height: number): boolean {
  return width >= WCAG_TOUCH_TARGET.AAA_MIN && height >= WCAG_TOUCH_TARGET.AAA_MIN;
}
