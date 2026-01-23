/**
 * DesignForge Visual Comparator
 *
 * Compares original site screenshots against generated site screenshots.
 * Uses pixel-level comparison with configurable thresholds.
 *
 * @module designforge/lib/browser/visual-comparator
 */

import { join } from 'path';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { existsSync } from 'fs';
import type { Breakpoint, VisualComparisonResult, DiffRegion, VisualComparisonOptions } from './types';
import { BREAKPOINT_CONFIGS } from './types';

// We'll use a lightweight pixel comparison approach
// For production, you might want to use pixelmatch or similar

// =============================================================================
// Types
// =============================================================================

export interface ComparisonReport {
  /** Clone ID */
  cloneId: string;
  /** Report generation time */
  generatedAt: string;
  /** Overall pass/fail status */
  passed: boolean;
  /** Average similarity score across all pages */
  averageSimilarity: number;
  /** Pages that passed */
  passedCount: number;
  /** Pages that failed */
  failedCount: number;
  /** Total pages compared */
  totalPages: number;
  /** Comparison results per page */
  results: VisualComparisonResult[];
  /** Summary by breakpoint */
  breakpointSummary: Record<Breakpoint, {
    averageSimilarity: number;
    passedCount: number;
    failedCount: number;
  }>;
}

export interface ComparatorConfig {
  /** Clone ID */
  cloneId: string;
  /** Base directory for screenshots */
  baseDir: string;
  /** Similarity threshold (0-100, default 85) */
  threshold?: number;
  /** Include diff image generation */
  generateDiffImages?: boolean;
  /** Regions to ignore (e.g., dynamic content areas) */
  ignoreRegions?: Array<{
    pageId: string;
    breakpoint?: Breakpoint;
    region: { x: number; y: number; width: number; height: number };
    reason: string;
  }>;
}

// =============================================================================
// PNG Utilities (Simple implementation)
// =============================================================================

interface PNGData {
  width: number;
  height: number;
  data: Uint8Array; // RGBA data
}

/**
 * Simple PNG decoder for comparison purposes.
 * In production, use pngjs or sharp for better performance.
 */
async function decodePNG(buffer: Buffer): Promise<PNGData> {
  // This is a simplified implementation
  // For production, use a proper PNG library
  try {
    // Use sharp if available, otherwise fall back to basic comparison
    const sharp = await import('sharp').catch(() => null);

    if (sharp) {
      const image = sharp.default(buffer);
      const metadata = await image.metadata();
      const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });

      return {
        width: metadata.width || 0,
        height: metadata.height || 0,
        data: new Uint8Array(data),
      };
    }
  } catch {
    // Sharp not available
  }

  // Fallback: return placeholder that will result in 0% similarity
  // This ensures the comparison still runs but flags images as different
  return {
    width: 0,
    height: 0,
    data: new Uint8Array(0),
  };
}

/**
 * Encode RGBA data to PNG buffer.
 */
async function encodePNG(data: PNGData): Promise<Buffer> {
  try {
    const sharp = await import('sharp').catch(() => null);

    if (sharp) {
      return sharp.default(Buffer.from(data.data), {
        raw: {
          width: data.width,
          height: data.height,
          channels: 4,
        },
      })
        .png()
        .toBuffer();
    }
  } catch {
    // Sharp not available
  }

  return Buffer.from([]);
}

// =============================================================================
// Visual Comparator
// =============================================================================

export class VisualComparator {
  private config: Required<ComparatorConfig>;
  private originalDir: string;
  private generatedDir: string;
  private diffDir: string;

  constructor(config: ComparatorConfig) {
    this.config = {
      threshold: 85,
      generateDiffImages: true,
      ignoreRegions: [],
      ...config,
    };
    this.originalDir = join(config.baseDir, 'original');
    this.generatedDir = join(config.baseDir, 'generated');
    this.diffDir = join(config.baseDir, 'diffs');
  }

  /**
   * Initialize the comparator (create diff directory).
   */
  async initialize(): Promise<void> {
    await mkdir(this.diffDir, { recursive: true });
  }

  /**
   * Compare a single page at a specific breakpoint.
   */
  async comparePage(
    pageId: string,
    breakpoint: Breakpoint
  ): Promise<VisualComparisonResult> {
    const originalPath = join(this.originalDir, 'pages', pageId, `${breakpoint}.png`);
    const generatedPath = join(this.generatedDir, 'pages', pageId, `${breakpoint}.png`);
    const diffPath = join(this.diffDir, pageId, `${breakpoint}-diff.png`);

    // Ensure diff directory exists
    await mkdir(join(this.diffDir, pageId), { recursive: true });

    // Check if both files exist
    if (!existsSync(originalPath)) {
      return this.createMissingResult(pageId, breakpoint, 'original', originalPath, generatedPath, diffPath);
    }
    if (!existsSync(generatedPath)) {
      return this.createMissingResult(pageId, breakpoint, 'generated', originalPath, generatedPath, diffPath);
    }

    // Read images
    const originalBuffer = await readFile(originalPath);
    const generatedBuffer = await readFile(generatedPath);

    // Decode images
    const original = await decodePNG(originalBuffer);
    const generated = await decodePNG(generatedBuffer);

    // Handle size mismatch
    if (original.width !== generated.width || original.height !== generated.height) {
      return this.createSizeMismatchResult(
        pageId,
        breakpoint,
        originalPath,
        generatedPath,
        diffPath,
        original,
        generated
      );
    }

    // Get ignore regions for this page/breakpoint
    const ignoreRegions = this.config.ignoreRegions.filter(
      (r) =>
        r.pageId === pageId &&
        (r.breakpoint === undefined || r.breakpoint === breakpoint)
    );

    // Compare pixels
    const comparison = this.comparePixels(
      original,
      generated,
      ignoreRegions.map((r) => r.region)
    );

    // Generate diff image
    if (this.config.generateDiffImages && comparison.diffData) {
      const diffBuffer = await encodePNG({
        width: original.width,
        height: original.height,
        data: comparison.diffData,
      });
      if (diffBuffer.length > 0) {
        await writeFile(diffPath, diffBuffer);
      }
    }

    const similarityScore = (1 - comparison.diffPixels / comparison.totalPixels) * 100;

    return {
      pageId,
      breakpoint,
      originalPath,
      generatedPath,
      diffPath,
      similarityScore,
      diffPixels: comparison.diffPixels,
      totalPixels: comparison.totalPixels,
      differences: comparison.regions,
      passed: similarityScore >= this.config.threshold,
    };
  }

  /**
   * Compare all pages across all breakpoints.
   */
  async compareAll(
    pageIds: string[],
    breakpoints: Breakpoint[] = ['mobile', 'tablet', 'desktop', 'wide']
  ): Promise<ComparisonReport> {
    await this.initialize();

    const results: VisualComparisonResult[] = [];
    const breakpointSummary: Record<Breakpoint, { averageSimilarity: number; passedCount: number; failedCount: number }> = {
      mobile: { averageSimilarity: 0, passedCount: 0, failedCount: 0 },
      tablet: { averageSimilarity: 0, passedCount: 0, failedCount: 0 },
      desktop: { averageSimilarity: 0, passedCount: 0, failedCount: 0 },
      wide: { averageSimilarity: 0, passedCount: 0, failedCount: 0 },
    };

    for (const pageId of pageIds) {
      for (const breakpoint of breakpoints) {
        const result = await this.comparePage(pageId, breakpoint);
        results.push(result);

        // Update breakpoint summary
        const summary = breakpointSummary[breakpoint];
        summary.averageSimilarity += result.similarityScore;
        if (result.passed) {
          summary.passedCount++;
        } else {
          summary.failedCount++;
        }
      }
    }

    // Calculate averages
    for (const breakpoint of breakpoints) {
      const summary = breakpointSummary[breakpoint];
      const total = summary.passedCount + summary.failedCount;
      if (total > 0) {
        summary.averageSimilarity /= total;
      }
    }

    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;
    const totalSimilarity = results.reduce((sum, r) => sum + r.similarityScore, 0);

    const report: ComparisonReport = {
      cloneId: this.config.cloneId,
      generatedAt: new Date().toISOString(),
      passed: failedCount === 0,
      averageSimilarity: results.length > 0 ? totalSimilarity / results.length : 0,
      passedCount,
      failedCount,
      totalPages: pageIds.length,
      results,
      breakpointSummary,
    };

    // Save report
    await this.saveReport(report);

    return report;
  }

  /**
   * Compare pixel data between two images.
   */
  private comparePixels(
    original: PNGData,
    generated: PNGData,
    ignoreRegions: Array<{ x: number; y: number; width: number; height: number }>
  ): {
    diffPixels: number;
    totalPixels: number;
    regions: DiffRegion[];
    diffData: Uint8Array;
  } {
    const width = original.width;
    const height = original.height;
    const totalPixels = width * height;
    let diffPixels = 0;

    // Create diff image data (RGBA)
    const diffData = new Uint8Array(totalPixels * 4);

    // Track diff regions (simplified - just count different areas)
    const diffMap: boolean[][] = Array(height)
      .fill(null)
      .map(() => Array(width).fill(false));

    // Compare each pixel
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // Check if pixel is in ignore region
        const isIgnored = ignoreRegions.some(
          (r) =>
            x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
        );

        const i = (y * width + x) * 4;

        if (isIgnored) {
          // Mark ignored pixels as blue in diff
          diffData[i] = 0;
          diffData[i + 1] = 0;
          diffData[i + 2] = 255;
          diffData[i + 3] = 128;
          continue;
        }

        // Get pixel values
        const or = original.data[i];
        const og = original.data[i + 1];
        const ob = original.data[i + 2];
        const oa = original.data[i + 3];

        const gr = generated.data[i];
        const gg = generated.data[i + 1];
        const gb = generated.data[i + 2];
        const ga = generated.data[i + 3];

        // Calculate color difference
        const diff =
          Math.abs(or - gr) +
          Math.abs(og - gg) +
          Math.abs(ob - gb) +
          Math.abs(oa - ga);

        // Threshold for considering pixels different (adjust as needed)
        const isDifferent = diff > 50;

        if (isDifferent) {
          diffPixels++;
          diffMap[y][x] = true;

          // Mark different pixels as red in diff image
          diffData[i] = 255;
          diffData[i + 1] = 0;
          diffData[i + 2] = 0;
          diffData[i + 3] = 255;
        } else {
          // Semi-transparent original for context
          diffData[i] = or;
          diffData[i + 1] = og;
          diffData[i + 2] = ob;
          diffData[i + 3] = Math.floor(oa * 0.3);
        }
      }
    }

    // Find connected regions of differences
    const regions = this.findDiffRegions(diffMap, width, height);

    return {
      diffPixels,
      totalPixels,
      regions,
      diffData,
    };
  }

  /**
   * Find connected regions of different pixels.
   */
  private findDiffRegions(
    diffMap: boolean[][],
    width: number,
    height: number
  ): DiffRegion[] {
    const regions: DiffRegion[] = [];
    const visited: boolean[][] = Array(height)
      .fill(null)
      .map(() => Array(width).fill(false));

    const minRegionSize = 100; // Minimum pixels to be considered a region

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (diffMap[y][x] && !visited[y][x]) {
          // Flood fill to find region bounds
          const region = this.floodFill(diffMap, visited, x, y, width, height);

          if (region.pixelCount >= minRegionSize) {
            regions.push({
              bounds: {
                x: region.minX,
                y: region.minY,
                width: region.maxX - region.minX + 1,
                height: region.maxY - region.minY + 1,
              },
              intensity: Math.min(100, Math.round(region.pixelCount / 10)),
            });
          }
        }
      }
    }

    return regions;
  }

  /**
   * Flood fill to find region bounds.
   */
  private floodFill(
    diffMap: boolean[][],
    visited: boolean[][],
    startX: number,
    startY: number,
    width: number,
    height: number
  ): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixelCount: number;
  } {
    const result = {
      minX: startX,
      minY: startY,
      maxX: startX,
      maxY: startY,
      pixelCount: 0,
    };

    const stack: Array<[number, number]> = [[startX, startY]];

    while (stack.length > 0) {
      const [x, y] = stack.pop()!;

      if (
        x < 0 ||
        x >= width ||
        y < 0 ||
        y >= height ||
        visited[y][x] ||
        !diffMap[y][x]
      ) {
        continue;
      }

      visited[y][x] = true;
      result.pixelCount++;
      result.minX = Math.min(result.minX, x);
      result.minY = Math.min(result.minY, y);
      result.maxX = Math.max(result.maxX, x);
      result.maxY = Math.max(result.maxY, y);

      // Check neighbors (simplified - only 4-connected for performance)
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }

    return result;
  }

  /**
   * Create a result for missing file.
   */
  private createMissingResult(
    pageId: string,
    breakpoint: Breakpoint,
    missingType: 'original' | 'generated',
    originalPath: string,
    generatedPath: string,
    diffPath: string
  ): VisualComparisonResult {
    return {
      pageId,
      breakpoint,
      originalPath,
      generatedPath,
      diffPath,
      similarityScore: 0,
      diffPixels: 0,
      totalPixels: 0,
      differences: [
        {
          bounds: { x: 0, y: 0, width: 0, height: 0 },
          intensity: 100,
          description: `Missing ${missingType} screenshot`,
        },
      ],
      passed: false,
    };
  }

  /**
   * Create a result for size mismatch.
   */
  private createSizeMismatchResult(
    pageId: string,
    breakpoint: Breakpoint,
    originalPath: string,
    generatedPath: string,
    diffPath: string,
    original: PNGData,
    generated: PNGData
  ): VisualComparisonResult {
    return {
      pageId,
      breakpoint,
      originalPath,
      generatedPath,
      diffPath,
      similarityScore: 0,
      diffPixels: 0,
      totalPixels: 0,
      differences: [
        {
          bounds: { x: 0, y: 0, width: 0, height: 0 },
          intensity: 100,
          description: `Size mismatch: original ${original.width}x${original.height}, generated ${generated.width}x${generated.height}`,
        },
      ],
      passed: false,
    };
  }

  /**
   * Save comparison report.
   */
  private async saveReport(report: ComparisonReport): Promise<void> {
    const reportPath = join(this.diffDir, 'comparison-report.json');
    await writeFile(reportPath, JSON.stringify(report, null, 2));
  }

  /**
   * Load comparison report.
   */
  static async loadReport(baseDir: string): Promise<ComparisonReport | null> {
    const reportPath = join(baseDir, 'diffs', 'comparison-report.json');
    if (!existsSync(reportPath)) {
      return null;
    }
    const data = await readFile(reportPath, 'utf-8');
    return JSON.parse(data);
  }
}

/**
 * Compare original and generated screenshots.
 */
export async function compareScreenshots(options: {
  cloneId: string;
  baseDir: string;
  pageIds: string[];
  breakpoints?: Breakpoint[];
  threshold?: number;
}): Promise<ComparisonReport> {
  const comparator = new VisualComparator({
    cloneId: options.cloneId,
    baseDir: options.baseDir,
    threshold: options.threshold,
  });

  return comparator.compareAll(options.pageIds, options.breakpoints);
}
