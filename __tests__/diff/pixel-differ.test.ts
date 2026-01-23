/**
 * DesignForge Pixel Differ Tests
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PNG } from 'pngjs';
import * as fs from 'fs';
import * as path from 'path';
import { diffImages, imagesAreIdentical } from '../../lib/diff/pixel-differ';

const TEST_DIR = path.join(__dirname, '../fixtures/diff-test-images');
const OUTPUT_DIR = path.join(__dirname, '../fixtures/diff-output');

/**
 * Create a simple solid color PNG image.
 */
function createSolidPNG(
  width: number,
  height: number,
  color: [number, number, number, number]
): PNG {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2;
      png.data[idx] = color[0]; // R
      png.data[idx + 1] = color[1]; // G
      png.data[idx + 2] = color[2]; // B
      png.data[idx + 3] = color[3]; // A
    }
  }
  return png;
}

/**
 * Create a PNG with a colored rectangle on a background.
 */
function createPNGWithRect(
  width: number,
  height: number,
  bgColor: [number, number, number, number],
  rectColor: [number, number, number, number],
  rect: { x: number; y: number; width: number; height: number }
): PNG {
  const png = createSolidPNG(width, height, bgColor);

  const startX = Math.max(0, rect.x);
  const startY = Math.max(0, rect.y);
  const endX = Math.min(width, rect.x + rect.width);
  const endY = Math.min(height, rect.y + rect.height);

  for (let y = startY; y < endY; y++) {
    for (let x = startX; x < endX; x++) {
      const idx = (width * y + x) << 2;
      png.data[idx] = rectColor[0];
      png.data[idx + 1] = rectColor[1];
      png.data[idx + 2] = rectColor[2];
      png.data[idx + 3] = rectColor[3];
    }
  }
  return png;
}

/**
 * Save a PNG to a file synchronously.
 */
function savePNGSync(png: PNG, filePath: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const buffer = PNG.sync.write(png);
  fs.writeFileSync(filePath, buffer);
}

describe('Pixel Differ', () => {
  const identicalA = path.join(TEST_DIR, 'identical-a.png');
  const identicalB = path.join(TEST_DIR, 'identical-b.png');
  const differentA = path.join(TEST_DIR, 'different-a.png');
  const differentB = path.join(TEST_DIR, 'different-b.png');
  const smallImage = path.join(TEST_DIR, 'small.png');
  const largeImage = path.join(TEST_DIR, 'large.png');
  const withRect = path.join(TEST_DIR, 'with-rect.png');
  const withoutRect = path.join(TEST_DIR, 'without-rect.png');

  beforeAll(() => {
    // Create test fixtures directory
    if (!fs.existsSync(TEST_DIR)) {
      fs.mkdirSync(TEST_DIR, { recursive: true });
    }
    if (!fs.existsSync(OUTPUT_DIR)) {
      fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    // Create identical images (white 100x100)
    const white = createSolidPNG(100, 100, [255, 255, 255, 255]);
    savePNGSync(white, identicalA);
    savePNGSync(white, identicalB);

    // Create completely different images
    const red = createSolidPNG(100, 100, [255, 0, 0, 255]);
    const blue = createSolidPNG(100, 100, [0, 0, 255, 255]);
    savePNGSync(red, differentA);
    savePNGSync(blue, differentB);

    // Create different sized images
    const small = createSolidPNG(50, 50, [128, 128, 128, 255]);
    const large = createSolidPNG(200, 200, [128, 128, 128, 255]);
    savePNGSync(small, smallImage);
    savePNGSync(large, largeImage);

    // Create images with/without a colored rectangle (for mask testing)
    const bgWhite = createSolidPNG(100, 100, [255, 255, 255, 255]);
    const withRedRect = createPNGWithRect(
      100,
      100,
      [255, 255, 255, 255],
      [255, 0, 0, 255],
      { x: 20, y: 20, width: 30, height: 30 }
    );
    savePNGSync(bgWhite, withoutRect);
    savePNGSync(withRedRect, withRect);
  });

  afterAll(() => {
    // Clean up test fixtures
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
    if (fs.existsSync(OUTPUT_DIR)) {
      fs.rmSync(OUTPUT_DIR, { recursive: true });
    }
  });

  describe('diffImages', () => {
    it('returns score 0 for identical images', async () => {
      const result = await diffImages(identicalA, identicalB);

      expect(result.score).toBe(0);
      expect(result.diffPixelCount).toBe(0);
      expect(result.totalPixelCount).toBe(10000); // 100x100
      expect(result.dimensionsMatch).toBe(true);
      expect(result.baselineDimensions).toEqual({ width: 100, height: 100 });
      expect(result.currentDimensions).toEqual({ width: 100, height: 100 });
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('returns score > 0 for different images', async () => {
      const result = await diffImages(differentA, differentB);

      expect(result.score).toBeGreaterThan(0);
      expect(result.diffPixelCount).toBeGreaterThan(0);
      expect(result.dimensionsMatch).toBe(true);
    });

    it('returns score 1 for completely different images', async () => {
      const result = await diffImages(differentA, differentB, { threshold: 0 });

      // With threshold 0, every pixel should be different
      expect(result.score).toBe(1);
      expect(result.diffPixelCount).toBe(10000);
    });

    it('handles dimension mismatch', async () => {
      const result = await diffImages(smallImage, largeImage);

      expect(result.score).toBe(1);
      expect(result.dimensionsMatch).toBe(false);
      expect(result.baselineDimensions).toEqual({ width: 50, height: 50 });
      expect(result.currentDimensions).toEqual({ width: 200, height: 200 });
    });

    it('generates diff image when outputDir provided', async () => {
      const result = await diffImages(differentA, differentB, {
        outputDir: OUTPUT_DIR,
      });

      expect(result.diffImagePath).toBeDefined();
      expect(fs.existsSync(result.diffImagePath!)).toBe(true);
    });

    it('does not generate diff image for identical images', async () => {
      const result = await diffImages(identicalA, identicalB, {
        outputDir: OUTPUT_DIR,
      });

      expect(result.diffImagePath).toBeUndefined();
    });

    it('applies masks to ignore dynamic regions', async () => {
      // Without mask, images should be different
      const withoutMask = await diffImages(withRect, withoutRect);
      expect(withoutMask.score).toBeGreaterThan(0);

      // With mask covering the red rectangle, images should appear identical
      const withMask = await diffImages(withRect, withoutRect, {
        masks: [{ x: 20, y: 20, width: 30, height: 30 }],
      });
      expect(withMask.score).toBe(0);
    });

    it('respects threshold option', async () => {
      // High threshold = more tolerant
      const highThreshold = await diffImages(differentA, differentB, {
        threshold: 1.0,
      });

      // Low threshold = less tolerant
      const lowThreshold = await diffImages(differentA, differentB, {
        threshold: 0.0,
      });

      // Higher threshold should result in fewer detected differences
      expect(highThreshold.diffPixelCount).toBeLessThanOrEqual(
        lowThreshold.diffPixelCount
      );
    });

    it('returns deterministic scores (no floating point variance)', async () => {
      const result1 = await diffImages(withRect, withoutRect);
      const result2 = await diffImages(withRect, withoutRect);

      expect(result1.score).toBe(result2.score);
      expect(result1.diffPixelCount).toBe(result2.diffPixelCount);
    });
  });

  describe('imagesAreIdentical', () => {
    it('returns true for identical images', async () => {
      const result = await imagesAreIdentical(identicalA, identicalB);
      expect(result).toBe(true);
    });

    it('returns false for different images', async () => {
      const result = await imagesAreIdentical(differentA, differentB);
      expect(result).toBe(false);
    });

    it('returns false for dimension mismatch', async () => {
      const result = await imagesAreIdentical(smallImage, largeImage);
      expect(result).toBe(false);
    });
  });
});
