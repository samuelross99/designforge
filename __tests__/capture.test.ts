/**
 * DesignForge Capture Types Tests
 */

import { describe, it, expect } from 'vitest';
import {
  EvidencePackSchema,
  CaptureResultSchema,
  MaskSchema,
  ScreenshotArtifactSchema,
  StabilityMetadataSchema,
} from '../lib/types/capture';

describe('Capture Types', () => {
  const now = new Date().toISOString();

  describe('EvidencePackSchema', () => {
    it('parses a representative sample pack', () => {
      const samplePack = {
        id: 'pack-001',
        schemaVersion: 1,
        environment: 'local',
        gitRef: {
          sha: 'abc123def456',
          branch: 'main',
          dirty: false,
        },
        captures: [
          {
            url: 'http://localhost:3000/',
            path: '/',
            pageType: 'landing',
            breakpoint: 'desktop',
            viewportWidth: 1280,
            screenshot: {
              path: 'captures/home-desktop.png',
              hash: 'sha256-abc123',
              sizeBytes: 50000,
              createdAt: now,
              width: 1280,
              height: 2400,
              format: 'png',
              devicePixelRatio: 1,
            },
            stability: {
              animationsDisabled: true,
              transitionsDisabled: true,
              timeFrozen: false,
              fontsLoaded: true,
              imagesLoaded: true,
              networkIdle: true,
              stabilizationTimeMs: 500,
            },
            capturedAt: now,
            durationMs: 2500,
          },
        ],
        masks: [],
        totalDurationMs: 3000,
        startedAt: now,
        completedAt: now,
        artifactBaseDir: 'designforge/artifacts/runs/pack-001',
      };

      const parsed = EvidencePackSchema.parse(samplePack);

      expect(parsed.id).toBe('pack-001');
      expect(parsed.environment).toBe('local');
      expect(parsed.captures).toHaveLength(1);
      expect(parsed.captures[0].url).toBe('http://localhost:3000/');
      expect(parsed.captures[0].screenshot.width).toBe(1280);
    });

    it('applies defaults correctly', () => {
      const minimalPack = {
        id: 'pack-002',
        environment: 'staging',
        captures: [],
        totalDurationMs: 0,
        startedAt: now,
        completedAt: now,
        artifactBaseDir: 'artifacts/runs/pack-002',
      };

      const parsed = EvidencePackSchema.parse(minimalPack);

      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.masks).toEqual([]);
    });
  });

  describe('CaptureResultSchema', () => {
    it('parses a valid capture result', () => {
      const captureResult = {
        url: 'http://localhost:3000/about',
        path: '/about',
        pageType: 'content',
        breakpoint: 'mobile',
        viewportWidth: 375,
        screenshot: {
          path: 'captures/about-mobile.png',
          hash: 'sha256-def456',
          sizeBytes: 30000,
          createdAt: now,
          width: 375,
          height: 1200,
        },
        stability: {
          animationsDisabled: true,
          transitionsDisabled: true,
          stabilizationTimeMs: 300,
        },
        capturedAt: now,
        durationMs: 1500,
      };

      const parsed = CaptureResultSchema.parse(captureResult);

      expect(parsed.path).toBe('/about');
      expect(parsed.pageType).toBe('content');
      expect(parsed.breakpoint).toBe('mobile');
    });
  });

  describe('MaskSchema', () => {
    it('parses a mask with selector', () => {
      const mask = {
        id: 'mask-001',
        selector: '.dynamic-banner',
        reason: 'Banner content changes frequently',
        status: 'approved',
        proposedBy: 'human',
        createdAt: now,
        updatedAt: now,
      };

      const parsed = MaskSchema.parse(mask);

      expect(parsed.id).toBe('mask-001');
      expect(parsed.selector).toBe('.dynamic-banner');
      expect(parsed.status).toBe('approved');
    });

    it('parses a mask with bounds', () => {
      const mask = {
        id: 'mask-002',
        bounds: { x: 10, y: 20, width: 100, height: 50 },
        reason: 'Date/time display',
        urlPattern: '/dashboard/*',
        breakpoint: 'desktop',
        status: 'proposed',
        proposedBy: 'ai',
        createdAt: now,
        updatedAt: now,
      };

      const parsed = MaskSchema.parse(mask);

      expect(parsed.bounds?.x).toBe(10);
      expect(parsed.urlPattern).toBe('/dashboard/*');
      expect(parsed.breakpoint).toBe('desktop');
    });
  });

  describe('ScreenshotArtifactSchema', () => {
    it('parses with defaults', () => {
      const screenshot = {
        path: 'test.png',
        hash: 'sha256-test',
        sizeBytes: 1000,
        createdAt: now,
        width: 800,
        height: 600,
      };

      const parsed = ScreenshotArtifactSchema.parse(screenshot);

      expect(parsed.format).toBe('png');
      expect(parsed.devicePixelRatio).toBe(1);
    });
  });

  describe('StabilityMetadataSchema', () => {
    it('parses with defaults', () => {
      const stability = {
        stabilizationTimeMs: 250,
      };

      const parsed = StabilityMetadataSchema.parse(stability);

      expect(parsed.animationsDisabled).toBe(false);
      expect(parsed.transitionsDisabled).toBe(false);
      expect(parsed.timeFrozen).toBe(false);
      expect(parsed.fontsLoaded).toBe(false);
      expect(parsed.imagesLoaded).toBe(false);
      expect(parsed.networkIdle).toBe(false);
    });
  });
});
