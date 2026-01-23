/**
 * DesignForge Pixel Differ
 *
 * Pixel-level image diffing using pixelmatch.
 * Produces diff images and normalized scores.
 *
 * @module designforge/lib/diff/pixel-differ
 */

import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import * as fs from 'fs';
import * as path from 'path';
import type { BoundingBox } from '../types/diff';

/**
 * Options for pixel diff comparison.
 */
export interface DiffOptions {
  /** Threshold for considering pixels different (0-1, default: 0.1) */
  threshold?: number;
  /** Include anti-aliased pixels in diff (default: false) */
  includeAntiAlias?: boolean;
  /** Alpha threshold for transparent pixels (0-1, default: 0.1) */
  alphaThreshold?: number;
  /** Color for highlighting differences [R, G, B] (default: [255, 0, 255]) */
  diffColor?: [number, number, number];
  /** Output directory for diff images */
  outputDir?: string;
  /** Masks to apply (regions to ignore) */
  masks?: BoundingBox[];
}

/**
 * Result from pixel-level image diff.
 */
export interface DiffOutput {
  /** Normalized diff score (0 = identical, 1 = completely different) */
  score: number;
  /** Raw count of different pixels */
  diffPixelCount: number;
  /** Total pixel count in the images */
  totalPixelCount: number;
  /** Whether dimensions match between images */
  dimensionsMatch: boolean;
  /** Baseline image dimensions */
  baselineDimensions: { width: number; height: number };
  /** Current image dimensions */
  currentDimensions: { width: number; height: number };
  /** Path to generated diff image (if generated) */
  diffImagePath?: string;
  /** Duration of diff computation in milliseconds */
  durationMs: number;
}

/**
 * Read a PNG file and return the parsed PNG object.
 */
async function readPNG(filePath: string): Promise<PNG> {
  return new Promise((resolve, reject) => {
    const png = new PNG();
    fs.createReadStream(filePath)
      .pipe(png)
      .on('parsed', function (this: PNG) {
        resolve(this);
      })
      .on('error', reject);
  });
}

/**
 * Write a PNG object to a file.
 */
async function writePNG(png: PNG, filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const stream = fs.createWriteStream(filePath);
    png.pack().pipe(stream);
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

/**
 * Apply masks to an image by setting masked regions to transparent.
 * Returns a new PNG with masks applied.
 */
function applyMasks(png: PNG, masks: BoundingBox[]): PNG {
  const masked = new PNG({ width: png.width, height: png.height });
  png.data.copy(masked.data);

  for (const mask of masks) {
    const startX = Math.max(0, mask.x);
    const startY = Math.max(0, mask.y);
    const endX = Math.min(png.width, mask.x + mask.width);
    const endY = Math.min(png.height, mask.y + mask.height);

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const idx = (png.width * y + x) << 2;
        // Set to fully transparent (won't affect diff)
        masked.data[idx] = 0; // R
        masked.data[idx + 1] = 0; // G
        masked.data[idx + 2] = 0; // B
        masked.data[idx + 3] = 0; // A (transparent)
      }
    }
  }

  return masked;
}

/**
 * Round a number to a fixed number of decimal places for deterministic output.
 */
function roundScore(value: number, decimals: number = 6): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Compare two images pixel-by-pixel.
 *
 * @param baselinePath - Path to the baseline image
 * @param currentPath - Path to the current image
 * @param options - Diff options
 * @returns Diff output with score, pixel count, and optional diff image path
 */
export async function diffImages(
  baselinePath: string,
  currentPath: string,
  options: DiffOptions = {}
): Promise<DiffOutput> {
  const startTime = Date.now();

  const {
    threshold = 0.1,
    includeAntiAlias = false,
    alphaThreshold = 0.1,
    diffColor = [255, 0, 255],
    outputDir,
    masks = [],
  } = options;

  // Read both images
  let baseline = await readPNG(baselinePath);
  let current = await readPNG(currentPath);

  const baselineDimensions = { width: baseline.width, height: baseline.height };
  const currentDimensions = { width: current.width, height: current.height };
  const dimensionsMatch =
    baseline.width === current.width && baseline.height === current.height;

  // If dimensions don't match, we can't do a proper diff
  // Return max diff score
  if (!dimensionsMatch) {
    return {
      score: 1,
      diffPixelCount: Math.max(
        baseline.width * baseline.height,
        current.width * current.height
      ),
      totalPixelCount: Math.max(
        baseline.width * baseline.height,
        current.width * current.height
      ),
      dimensionsMatch,
      baselineDimensions,
      currentDimensions,
      durationMs: Date.now() - startTime,
    };
  }

  // Apply masks if provided
  if (masks.length > 0) {
    baseline = applyMasks(baseline, masks);
    current = applyMasks(current, masks);
  }

  const width = baseline.width;
  const height = baseline.height;
  const totalPixelCount = width * height;

  // Create diff image buffer
  const diff = new PNG({ width, height });

  // Run pixelmatch
  const diffPixelCount = pixelmatch(
    baseline.data,
    current.data,
    diff.data,
    width,
    height,
    {
      threshold,
      includeAA: includeAntiAlias,
      alpha: alphaThreshold,
      diffColor,
      diffColorAlt: diffColor,
    }
  );

  // Calculate normalized score (0 to 1)
  const score = roundScore(totalPixelCount > 0 ? diffPixelCount / totalPixelCount : 0);

  // Generate diff image path if output directory provided
  let diffImagePath: string | undefined;
  if (outputDir && diffPixelCount > 0) {
    const baselineName = path.basename(baselinePath, path.extname(baselinePath));
    diffImagePath = path.join(outputDir, `${baselineName}-diff.png`);
    await writePNG(diff, diffImagePath);
  }

  return {
    score,
    diffPixelCount,
    totalPixelCount,
    dimensionsMatch,
    baselineDimensions,
    currentDimensions,
    diffImagePath,
    durationMs: Date.now() - startTime,
  };
}

/**
 * Check if two images are identical (score = 0).
 */
export async function imagesAreIdentical(
  baselinePath: string,
  currentPath: string,
  options?: Omit<DiffOptions, 'outputDir'>
): Promise<boolean> {
  const result = await diffImages(baselinePath, currentPath, options);
  return result.score === 0 && result.dimensionsMatch;
}
