/**
 * DesignForge Evidence Pack Builder Tests
 */

import { describe, it, expect } from 'vitest';
import {
  calculateHashFromBuffer,
  getImageDimensionsFromBuffer,
  generatePackId,
  generateCaptureId,
  buildEvidencePack,
  createMinimalCaptureResult,
  type ImageDimensions,
} from '../../lib/capture/evidence-pack';
import type { CaptureResult, StabilityMetadata } from '../../lib/types/capture';

// Note: No fs/promises mock needed - tests use buffer-based functions only

describe('Evidence Pack Builder', () => {
  describe('calculateHashFromBuffer()', () => {
    it('returns consistent hash for same content', () => {
      const buffer = Buffer.from('test content');
      const hash1 = calculateHashFromBuffer(buffer);
      const hash2 = calculateHashFromBuffer(buffer);

      expect(hash1).toBe(hash2);
    });

    it('returns different hash for different content', () => {
      const buffer1 = Buffer.from('content 1');
      const buffer2 = Buffer.from('content 2');

      const hash1 = calculateHashFromBuffer(buffer1);
      const hash2 = calculateHashFromBuffer(buffer2);

      expect(hash1).not.toBe(hash2);
    });

    it('returns hex-encoded SHA-256 hash', () => {
      const buffer = Buffer.from('test');
      const hash = calculateHashFromBuffer(buffer);

      // SHA-256 produces 64 hex characters
      expect(hash).toHaveLength(64);
      expect(hash).toMatch(/^[a-f0-9]+$/);
    });
  });

  describe('getImageDimensionsFromBuffer()', () => {
    it('extracts PNG dimensions', () => {
      // Minimal PNG header with 100x200 dimensions
      const pngHeader = Buffer.alloc(24);
      pngHeader[0] = 0x89;
      pngHeader[1] = 0x50;
      pngHeader[2] = 0x4e;
      pngHeader[3] = 0x47;
      pngHeader[4] = 0x0d;
      pngHeader[5] = 0x0a;
      pngHeader[6] = 0x1a;
      pngHeader[7] = 0x0a;
      // IHDR chunk
      pngHeader.writeUInt32BE(13, 8); // IHDR length
      pngHeader.write('IHDR', 12);
      pngHeader.writeUInt32BE(100, 16); // width
      pngHeader.writeUInt32BE(200, 20); // height

      const result = getImageDimensionsFromBuffer(pngHeader);

      expect(result.width).toBe(100);
      expect(result.height).toBe(200);
      expect(result.format).toBe('png');
    });

    it('returns unknown for unrecognized format', () => {
      const buffer = Buffer.from('not an image');
      const result = getImageDimensionsFromBuffer(buffer);

      expect(result.width).toBe(0);
      expect(result.height).toBe(0);
      expect(result.format).toBe('unknown');
    });

    it('handles empty buffer', () => {
      const buffer = Buffer.alloc(0);
      const result = getImageDimensionsFromBuffer(buffer);

      expect(result.format).toBe('unknown');
    });
  });

  describe('generatePackId()', () => {
    it('generates unique IDs', () => {
      const id1 = generatePackId();
      const id2 = generatePackId();

      expect(id1).not.toBe(id2);
    });

    it('generates IDs with pack- prefix', () => {
      const id = generatePackId();
      expect(id).toMatch(/^pack-[a-f0-9]+$/);
    });
  });

  describe('generateCaptureId()', () => {
    it('generates ID from URL and breakpoint', () => {
      const id = generateCaptureId('http://localhost:3000/about', 'desktop');
      expect(id).toBe('capture-about-desktop');
    });

    it('handles root path', () => {
      const id = generateCaptureId('http://localhost:3000/', 'mobile');
      expect(id).toBe('capture-home-mobile');
    });

    it('handles nested paths', () => {
      const id = generateCaptureId('http://localhost:3000/products/detail', 'tablet');
      expect(id).toBe('capture-products-detail-tablet');
    });
  });

  describe('buildEvidencePack()', () => {
    const mockStability: StabilityMetadata = {
      animationsDisabled: true,
      transitionsDisabled: true,
      timeFrozen: false,
      fontsLoaded: true,
      imagesLoaded: true,
      networkIdle: true,
      stabilizationTimeMs: 500,
    };

    const mockCapture: CaptureResult = {
      url: 'http://localhost:3000/',
      path: '/',
      pageType: 'landing',
      breakpoint: 'desktop',
      viewportWidth: 1280,
      screenshot: {
        path: 'captures/home-desktop.png',
        hash: 'abc123',
        sizeBytes: 50000,
        createdAt: new Date().toISOString(),
        width: 1280,
        height: 2400,
        format: 'png',
        devicePixelRatio: 1,
      },
      stability: mockStability,
      capturedAt: new Date().toISOString(),
      durationMs: 2500,
    };

    it('builds valid evidence pack', () => {
      const pack = buildEvidencePack([mockCapture], {
        environment: 'local',
        artifactBaseDir: 'artifacts/runs/test',
      });

      expect(pack.id).toMatch(/^pack-/);
      expect(pack.environment).toBe('local');
      expect(pack.captures).toHaveLength(1);
      expect(pack.artifactBaseDir).toBe('artifacts/runs/test');
    });

    it('uses provided pack ID', () => {
      const pack = buildEvidencePack([mockCapture], {
        environment: 'staging',
        artifactBaseDir: 'artifacts/runs/test',
        packId: 'custom-pack-id',
      });

      expect(pack.id).toBe('custom-pack-id');
    });

    it('calculates total duration', () => {
      const capture1 = { ...mockCapture, durationMs: 1000 };
      const capture2 = { ...mockCapture, durationMs: 2000 };

      const pack = buildEvidencePack([capture1, capture2], {
        environment: 'local',
        artifactBaseDir: 'artifacts',
      });

      expect(pack.totalDurationMs).toBe(3000);
    });

    it('includes git ref when provided', () => {
      const pack = buildEvidencePack([mockCapture], {
        environment: 'production',
        artifactBaseDir: 'artifacts',
        gitRef: {
          sha: 'abc123def456',
          branch: 'main',
          dirty: false,
        },
      });

      expect(pack.gitRef?.sha).toBe('abc123def456');
      expect(pack.gitRef?.branch).toBe('main');
    });

    it('handles empty captures array', () => {
      const pack = buildEvidencePack([], {
        environment: 'local',
        artifactBaseDir: 'artifacts',
      });

      expect(pack.captures).toHaveLength(0);
      expect(pack.totalDurationMs).toBe(0);
    });
  });

  describe('createMinimalCaptureResult()', () => {
    const mockStability: StabilityMetadata = {
      animationsDisabled: true,
      transitionsDisabled: true,
      timeFrozen: false,
      fontsLoaded: true,
      imagesLoaded: true,
      networkIdle: true,
      stabilizationTimeMs: 300,
    };

    const mockScreenshot = {
      path: 'test.png',
      hash: 'abc123',
      sizeBytes: 1000,
      createdAt: new Date().toISOString(),
      width: 1280,
      height: 800,
      format: 'png' as const,
      devicePixelRatio: 1,
    };

    it('creates capture result for desktop', () => {
      const result = createMinimalCaptureResult(
        'http://localhost:3000/about',
        'desktop',
        mockScreenshot,
        mockStability
      );

      expect(result.url).toBe('http://localhost:3000/about');
      expect(result.path).toBe('/about');
      expect(result.breakpoint).toBe('desktop');
      expect(result.viewportWidth).toBe(1280);
    });

    it('creates capture result for mobile', () => {
      const result = createMinimalCaptureResult(
        'http://localhost:3000/',
        'mobile',
        mockScreenshot,
        mockStability
      );

      expect(result.breakpoint).toBe('mobile');
      expect(result.viewportWidth).toBe(375);
    });

    it('sets correct viewport widths for all breakpoints', () => {
      const breakpoints = ['mobile', 'tablet', 'desktop', 'wide'] as const;
      const expectedWidths = [375, 768, 1280, 1920];

      breakpoints.forEach((breakpoint, index) => {
        const result = createMinimalCaptureResult(
          'http://localhost:3000/',
          breakpoint,
          mockScreenshot,
          mockStability
        );
        expect(result.viewportWidth).toBe(expectedWidths[index]);
      });
    });
  });
});
