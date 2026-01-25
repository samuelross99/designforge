/**
 * DesignForge Clone Visual Validator
 *
 * Captures and compares screenshots between original and cloned sites
 * to validate visual fidelity.
 *
 * @module designforge/lib/clone/validation/clone-visual-validator
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  ScreenshotService,
  getScreenshotService,
  ViewportConfig,
  DEFAULT_VIEWPORTS,
} from '../../preview/screenshot-service';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

// =============================================================================
// Types
// =============================================================================

export type BreakpointName = 'mobile' | 'tablet' | 'desktop';

export interface ValidationOptions {
  /** Viewport breakpoints to validate (default: ['desktop']) */
  breakpoints?: BreakpointName[];
  /** Difference threshold 0-1 where 0 is exact match (default: 0.3) */
  threshold?: number;
  /** Directory to save screenshots and diffs (default: /tmp/clone-validation) */
  outputDir?: string;
  /** Whether to save screenshots to disk (default: true) */
  saveScreenshots?: boolean;
  /** Timeout for page load in ms (default: 30000) */
  pageTimeout?: number;
  /** Additional wait time after page load in ms (default: 2000) */
  waitAfterLoad?: number;
}

export interface PageValidationResult {
  /** Original URL tested */
  url: string;
  /** Clone URL tested */
  cloneUrl: string;
  /** Viewport breakpoint name */
  breakpoint: BreakpointName;
  /** Path to original screenshot */
  originalScreenshot: string;
  /** Path to clone screenshot */
  cloneScreenshot: string;
  /** Path to diff screenshot showing differences */
  diffScreenshot: string;
  /** Similarity score 0-100% */
  similarityScore: number;
  /** Number of different pixels */
  diffPixels: number;
  /** Total pixels compared */
  totalPixels: number;
  /** Whether this breakpoint passed validation */
  passed: boolean;
}

export interface CloneValidationResult {
  /** Overall similarity score 0-100% */
  overallScore: number;
  /** Results for each page/breakpoint combination */
  pages: PageValidationResult[];
  /** Whether validation passed overall */
  passed: boolean;
  /** Threshold used for validation */
  threshold: number;
  /** Total duration in ms */
  durationMs: number;
  /** Errors encountered during validation */
  errors?: string[];
}

// =============================================================================
// Default Options
// =============================================================================

const DEFAULT_OPTIONS: Required<ValidationOptions> = {
  breakpoints: ['desktop'],
  threshold: 0.3,
  outputDir: '/tmp/clone-validation',
  saveScreenshots: true,
  pageTimeout: 30000,
  waitAfterLoad: 2000,
};

// =============================================================================
// Clone Visual Validator
// =============================================================================

export class CloneVisualValidator {
  private screenshotService: ScreenshotService;

  constructor() {
    this.screenshotService = getScreenshotService();
  }

  /**
   * Validate a clone by comparing screenshots with the original.
   */
  async validate(
    originalUrl: string,
    cloneUrl: string,
    options: ValidationOptions = {}
  ): Promise<CloneValidationResult> {
    const startTime = Date.now();
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const results: PageValidationResult[] = [];
    const errors: string[] = [];

    // Ensure output directory exists
    if (opts.saveScreenshots) {
      await fs.mkdir(opts.outputDir, { recursive: true });
    }

    // Get viewport configs for requested breakpoints
    const viewports = opts.breakpoints.map(name =>
      DEFAULT_VIEWPORTS.find(v => v.name === name) || DEFAULT_VIEWPORTS[0]
    );

    console.log(`[CloneVisualValidator] Validating ${originalUrl} vs ${cloneUrl}`);
    console.log(`[CloneVisualValidator] Breakpoints: ${opts.breakpoints.join(', ')}`);

    for (const viewport of viewports) {
      try {
        console.log(`[CloneVisualValidator] Capturing ${viewport.name} screenshots...`);

        // Capture original
        const originalResult = await this.screenshotService.captureFromURL(originalUrl, {
          viewports: [viewport],
          fullPage: true,
          waitForTimeout: opts.waitAfterLoad,
        });

        if (!originalResult.success || originalResult.screenshots.length === 0) {
          errors.push(`Failed to capture original at ${viewport.name}: ${originalResult.error}`);
          continue;
        }

        // Capture clone
        const cloneResult = await this.screenshotService.captureFromURL(cloneUrl, {
          viewports: [viewport],
          fullPage: true,
          waitForTimeout: opts.waitAfterLoad,
        });

        if (!cloneResult.success || cloneResult.screenshots.length === 0) {
          errors.push(`Failed to capture clone at ${viewport.name}: ${cloneResult.error}`);
          continue;
        }

        const originalBuffer = originalResult.screenshots[0].data;
        const cloneBuffer = cloneResult.screenshots[0].data;

        // Compare images
        const comparison = await this.compareImages(originalBuffer, cloneBuffer);

        // Save screenshots if requested
        let originalPath = '';
        let clonePath = '';
        let diffPath = '';

        if (opts.saveScreenshots) {
          const timestamp = Date.now();
          originalPath = path.join(opts.outputDir, `original-${viewport.name}-${timestamp}.png`);
          clonePath = path.join(opts.outputDir, `clone-${viewport.name}-${timestamp}.png`);
          diffPath = path.join(opts.outputDir, `diff-${viewport.name}-${timestamp}.png`);

          await fs.writeFile(originalPath, originalBuffer);
          await fs.writeFile(clonePath, cloneBuffer);
          await fs.writeFile(diffPath, comparison.diffBuffer);

          console.log(`[CloneVisualValidator] Saved screenshots to ${opts.outputDir}`);
        }

        const similarityScore = (1 - comparison.diffRatio) * 100;
        const passed = comparison.diffRatio <= opts.threshold;

        results.push({
          url: originalUrl,
          cloneUrl,
          breakpoint: viewport.name as BreakpointName,
          originalScreenshot: originalPath,
          cloneScreenshot: clonePath,
          diffScreenshot: diffPath,
          similarityScore,
          diffPixels: comparison.diffPixels,
          totalPixels: comparison.totalPixels,
          passed,
        });

        console.log(`[CloneVisualValidator] ${viewport.name}: ${similarityScore.toFixed(1)}% similar (${comparison.diffPixels} diff pixels)`);

      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        errors.push(`Error validating ${viewport.name}: ${message}`);
        console.error(`[CloneVisualValidator] Error at ${viewport.name}:`, error);
      }
    }

    // Calculate overall score
    const overallScore = results.length > 0
      ? results.reduce((sum, r) => sum + r.similarityScore, 0) / results.length
      : 0;

    const passed = results.length > 0 && results.every(r => r.passed);

    return {
      overallScore,
      pages: results,
      passed,
      threshold: opts.threshold,
      durationMs: Date.now() - startTime,
      errors: errors.length > 0 ? errors : undefined,
    };
  }

  /**
   * Compare two PNG images and return diff data.
   */
  private async compareImages(
    buffer1: Buffer,
    buffer2: Buffer
  ): Promise<{
    diffRatio: number;
    diffPixels: number;
    totalPixels: number;
    diffBuffer: Buffer;
  }> {
    // Parse PNG images
    const img1 = PNG.sync.read(buffer1);
    const img2 = PNG.sync.read(buffer2);

    // Determine comparison dimensions (use smaller of the two)
    const width = Math.min(img1.width, img2.width);
    const height = Math.min(img1.height, img2.height);

    // Resize images if needed to match dimensions
    const img1Resized = this.resizeImage(img1, width, height);
    const img2Resized = this.resizeImage(img2, width, height);

    // Create output image for diff
    const diffImg = new PNG({ width, height });

    // Run pixel comparison
    const diffPixels = pixelmatch(
      img1Resized.data,
      img2Resized.data,
      diffImg.data,
      width,
      height,
      {
        threshold: 0.1, // Per-pixel color threshold
        includeAA: true, // Include anti-aliased pixels
        alpha: 0.1, // Blend factor of original image in diff
        diffColor: [255, 0, 255], // Magenta for differences
        diffColorAlt: [0, 255, 255], // Cyan for anti-aliased differences
      }
    );

    const totalPixels = width * height;
    const diffRatio = diffPixels / totalPixels;

    return {
      diffRatio,
      diffPixels,
      totalPixels,
      diffBuffer: PNG.sync.write(diffImg),
    };
  }

  /**
   * Resize an image to target dimensions.
   * Uses simple pixel sampling (not interpolation) for speed.
   */
  private resizeImage(img: PNG, targetWidth: number, targetHeight: number): PNG {
    if (img.width === targetWidth && img.height === targetHeight) {
      return img;
    }

    const resized = new PNG({ width: targetWidth, height: targetHeight });

    for (let y = 0; y < targetHeight; y++) {
      for (let x = 0; x < targetWidth; x++) {
        // Map target coordinates to source coordinates
        const srcX = Math.floor((x / targetWidth) * img.width);
        const srcY = Math.floor((y / targetHeight) * img.height);

        const srcIdx = (srcY * img.width + srcX) * 4;
        const dstIdx = (y * targetWidth + x) * 4;

        resized.data[dstIdx] = img.data[srcIdx];
        resized.data[dstIdx + 1] = img.data[srcIdx + 1];
        resized.data[dstIdx + 2] = img.data[srcIdx + 2];
        resized.data[dstIdx + 3] = img.data[srcIdx + 3];
      }
    }

    return resized;
  }

  /**
   * Validate multiple pages.
   */
  async validateMultiplePages(
    pages: Array<{ originalUrl: string; cloneUrl: string }>,
    options: ValidationOptions = {}
  ): Promise<CloneValidationResult> {
    const startTime = Date.now();
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const allResults: PageValidationResult[] = [];
    const allErrors: string[] = [];

    for (const page of pages) {
      const result = await this.validate(page.originalUrl, page.cloneUrl, opts);
      allResults.push(...result.pages);
      if (result.errors) {
        allErrors.push(...result.errors);
      }
    }

    const overallScore = allResults.length > 0
      ? allResults.reduce((sum, r) => sum + r.similarityScore, 0) / allResults.length
      : 0;

    const passed = allResults.length > 0 && allResults.every(r => r.passed);

    return {
      overallScore,
      pages: allResults,
      passed,
      threshold: opts.threshold,
      durationMs: Date.now() - startTime,
      errors: allErrors.length > 0 ? allErrors : undefined,
    };
  }

  /**
   * Close the underlying screenshot service.
   */
  async close(): Promise<void> {
    await this.screenshotService.close();
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create a new CloneVisualValidator instance.
 */
export function createCloneVisualValidator(): CloneVisualValidator {
  return new CloneVisualValidator();
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Format validation result as a report string.
 */
export function formatValidationReport(result: CloneValidationResult): string {
  const lines: string[] = [
    '=== CLONE VISUAL VALIDATION REPORT ===',
    '',
    `Overall Similarity: ${result.overallScore.toFixed(1)}%`,
    `Status: ${result.passed ? 'PASSED' : 'FAILED'}`,
    `Threshold: ${(1 - result.threshold) * 100}%`,
    `Duration: ${result.durationMs}ms`,
    '',
    'Results by Breakpoint:',
  ];

  for (const page of result.pages) {
    lines.push(`  ${page.breakpoint}: ${page.similarityScore.toFixed(1)}% (${page.diffPixels.toLocaleString()} diff pixels)`);
    lines.push(`    Status: ${page.passed ? 'PASSED' : 'FAILED'}`);
    if (page.originalScreenshot) {
      lines.push(`    Original: ${page.originalScreenshot}`);
      lines.push(`    Clone: ${page.cloneScreenshot}`);
      lines.push(`    Diff: ${page.diffScreenshot}`);
    }
    lines.push('');
  }

  if (result.errors && result.errors.length > 0) {
    lines.push('Errors:');
    for (const error of result.errors) {
      lines.push(`  - ${error}`);
    }
  }

  return lines.join('\n');
}
