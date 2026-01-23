/**
 * DesignForge Visual Diff Verification Runner
 *
 * Asserts that visual differences between baseline and current screenshots
 * are within acceptable thresholds, with support for masks.
 *
 * @module designforge/lib/verification/runners/visual-diff-runner
 */

import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';
import { diffImages, type DiffOptions, type DiffOutput } from '../../diff/pixel-differ';
import { MaskManager, type MaskFilterOptions } from '../../diff/mask-manager';

// =============================================================================
// Types
// =============================================================================

/**
 * Visual diff runner configuration options.
 */
export interface VisualDiffRunnerConfig {
  /** Path to baseline screenshot */
  baselinePath?: string;
  /** Path to current screenshot (will be captured if not provided) */
  currentPath?: string;
  /** Maximum allowed diff score (0 = identical, 1 = completely different) */
  maxDiffScore?: number;
  /** Pixel comparison threshold (0-1, lower = more strict) */
  pixelThreshold?: number;
  /** Path to masks JSON file */
  masksPath?: string;
  /** Inline masks to apply */
  masks?: Array<{ x: number; y: number; width: number; height: number }>;
  /** URL pattern for mask filtering */
  urlPattern?: string;
  /** Breakpoint for mask filtering */
  breakpoint?: string;
  /** Output directory for diff images */
  outputDir?: string;
  /** Include anti-aliased pixels in comparison */
  includeAntiAlias?: boolean;
  /** Generate diff image even if test passes */
  alwaysGenerateDiff?: boolean;
}

/**
 * Extended diff result with mask info.
 */
export interface VisualDiffResult extends DiffOutput {
  /** Number of masks applied */
  masksApplied: number;
  /** Whether the diff score is within threshold */
  withinThreshold: boolean;
  /** Maximum allowed diff score */
  maxDiffScore: number;
}

// =============================================================================
// Constants
// =============================================================================

/**
 * Default visual diff thresholds.
 */
export const VISUAL_DIFF_DEFAULTS = {
  /** Default maximum diff score (0.1 = 10% different pixels allowed) */
  MAX_DIFF_SCORE: 0.0,
  /** Default pixel threshold for pixelmatch */
  PIXEL_THRESHOLD: 0.1,
} as const;

// =============================================================================
// Visual Diff Runner Implementation
// =============================================================================

/**
 * Run visual diff verification comparing baseline to current screenshot.
 */
export const visualDiffRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as VisualDiffRunnerConfig;
    const maxDiffScore = config.maxDiffScore ?? VISUAL_DIFF_DEFAULTS.MAX_DIFF_SCORE;
    const pixelThreshold = config.pixelThreshold ?? VISUAL_DIFF_DEFAULTS.PIXEL_THRESHOLD;

    // Validate required paths
    if (!config.baselinePath) {
      return {
        passed: false,
        errorMessage: 'baselinePath is required for visual diff verification',
        evidence: {
          errors: ['Missing baselinePath configuration'],
        },
      };
    }

    // Capture current screenshot if not provided
    let currentPath = config.currentPath;
    if (!currentPath) {
      if (!options?.artifactsDir) {
        return {
          passed: false,
          errorMessage: 'Either currentPath or artifactsDir must be provided',
          evidence: {
            errors: ['Missing currentPath and artifactsDir configuration'],
          },
        };
      }

      const fs = await import('fs');
      const path = await import('path');
      const screenshotDir = path.join(options.artifactsDir, 'screenshots');
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }
      currentPath = path.join(screenshotDir, `${test.id}-current.png`);
      await page.screenshot({ path: currentPath, fullPage: true });
    }

    // Load masks
    let maskManager: MaskManager;
    if (config.masksPath) {
      maskManager = MaskManager.fromFile(config.masksPath);
    } else {
      maskManager = new MaskManager([]);
    }

    // Get mask bounding boxes
    const maskFilterOptions: MaskFilterOptions = {
      url: config.urlPattern || test.url,
      breakpoint: config.breakpoint as 'mobile' | 'tablet' | 'desktop' | undefined,
      approvedOnly: true,
    };
    const maskBounds = maskManager.getApprovedBounds(maskFilterOptions);

    // Add inline masks if provided
    const allMasks = [...maskBounds];
    if (config.masks) {
      allMasks.push(...config.masks);
    }

    // Configure diff options
    const diffOptions: DiffOptions = {
      threshold: pixelThreshold,
      includeAntiAlias: config.includeAntiAlias ?? false,
      masks: allMasks,
      outputDir: config.outputDir || options?.artifactsDir,
    };

    // Run pixel diff
    const diffResult = await diffImages(config.baselinePath, currentPath, diffOptions);

    // Determine pass/fail
    const withinThreshold = diffResult.score <= maxDiffScore;
    const passed = withinThreshold && diffResult.dimensionsMatch;

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      measurements: {
        diffScore: diffResult.score,
        maxDiffScore,
        diffPixelCount: diffResult.diffPixelCount,
        totalPixelCount: diffResult.totalPixelCount,
        diffPercentage: Math.round(diffResult.score * 10000) / 100, // Percentage with 2 decimals
        masksApplied: allMasks.length,
        dimensionsMatch: diffResult.dimensionsMatch,
        durationMs: diffResult.durationMs,
      },
      data: {
        baselinePath: config.baselinePath,
        currentPath,
        diffImagePath: diffResult.diffImagePath,
        baselineDimensions: diffResult.baselineDimensions,
        currentDimensions: diffResult.currentDimensions,
        withinThreshold,
      },
    };

    // Include screenshot paths in evidence
    if (diffResult.diffImagePath) {
      evidence.screenshotPath = diffResult.diffImagePath;
    }

    // Build failure message if failed
    let failureMessage: string | undefined;
    if (!passed) {
      const parts: string[] = [];

      if (!diffResult.dimensionsMatch) {
        parts.push(
          `Image dimensions do not match: baseline (${diffResult.baselineDimensions.width}x${diffResult.baselineDimensions.height}) vs current (${diffResult.currentDimensions.width}x${diffResult.currentDimensions.height})`
        );
      }

      if (!withinThreshold) {
        const percentage = Math.round(diffResult.score * 10000) / 100;
        const maxPercentage = Math.round(maxDiffScore * 10000) / 100;
        parts.push(
          `Visual diff score ${percentage}% exceeds threshold ${maxPercentage}% (${diffResult.diffPixelCount} pixels different)`
        );
      }

      if (diffResult.diffImagePath) {
        parts.push(`Diff image saved to: ${diffResult.diffImagePath}`);
      }

      failureMessage = parts.join('\n');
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
 * Register the visual diff runner.
 */
export function registerVisualDiffRunner(): void {
  registerRunner('visual-diff', visualDiffRunner);
}

// Auto-register on import
registerVisualDiffRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a visual diff test configuration.
 */
export function createVisualDiffTestConfig(
  options: Partial<VisualDiffRunnerConfig> = {}
): VisualDiffRunnerConfig {
  return {
    baselinePath: options.baselinePath,
    currentPath: options.currentPath,
    maxDiffScore: options.maxDiffScore ?? VISUAL_DIFF_DEFAULTS.MAX_DIFF_SCORE,
    pixelThreshold: options.pixelThreshold ?? VISUAL_DIFF_DEFAULTS.PIXEL_THRESHOLD,
    masksPath: options.masksPath,
    masks: options.masks,
    urlPattern: options.urlPattern,
    breakpoint: options.breakpoint,
    outputDir: options.outputDir,
    includeAntiAlias: options.includeAntiAlias ?? false,
    alwaysGenerateDiff: options.alwaysGenerateDiff ?? false,
  };
}

/**
 * Check if a diff score is within an acceptable threshold.
 */
export function isWithinThreshold(
  score: number,
  maxScore: number = VISUAL_DIFF_DEFAULTS.MAX_DIFF_SCORE
): boolean {
  return score <= maxScore;
}

/**
 * Calculate percentage difference from score.
 */
export function scoreToPercentage(score: number): number {
  return Math.round(score * 10000) / 100;
}
