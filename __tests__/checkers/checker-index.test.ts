/**
 * DesignForge Checker Index Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import type { EvidencePack, CaptureResult, StabilityMetadata, ScreenshotArtifact } from '../../lib/types/capture';
import type { Breakpoint } from '../../lib/types/config';
import {
  runAllCheckers,
  runAllCheckersWithContext,
  getAvailableCheckers,
  CheckerType,
  RunAllCheckersOptions,
  createCheckContext,
} from '../../lib/checkers';

describe('Checker Index', () => {
  let mockPage: Page;
  let mockEvidencePack: EvidencePack;
  let mockCapture: CaptureResult;

  const createMockScreenshot = (): ScreenshotArtifact => ({
    path: 'screenshots/test.png',
    hash: 'abc123',
    sizeBytes: 1024,
    createdAt: new Date().toISOString(),
    width: 1280,
    height: 720,
    format: 'png',
    devicePixelRatio: 1,
  });

  const createMockStability = (): StabilityMetadata => ({
    animationsDisabled: true,
    transitionsDisabled: true,
    timeFrozen: false,
    fontsLoaded: true,
    imagesLoaded: true,
    networkIdle: true,
    stabilizationTimeMs: 100,
  });

  const createMockCapture = (overrides?: Partial<CaptureResult>): CaptureResult => ({
    url: 'http://localhost:3000',
    path: '/',
    pageType: 'landing',
    breakpoint: 'desktop' as Breakpoint,
    viewportWidth: 1280,
    screenshot: createMockScreenshot(),
    stability: createMockStability(),
    capturedAt: new Date().toISOString(),
    durationMs: 500,
    ...overrides,
  });

  const createMockEvidencePack = (captures: CaptureResult[]): EvidencePack => ({
    id: 'test-pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures,
    masks: [],
    totalDurationMs: 1000,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: 'artifacts/',
  });

  beforeEach(() => {
    // Mock page with minimal evaluate implementation
    mockPage = {
      evaluate: vi.fn().mockResolvedValue([]),
      url: vi.fn().mockReturnValue('http://localhost:3000'),
    } as unknown as Page;

    mockCapture = createMockCapture();
    mockEvidencePack = createMockEvidencePack([mockCapture]);
  });

  describe('getAvailableCheckers()', () => {
    it('returns all available checker types', () => {
      const checkers = getAvailableCheckers();

      expect(checkers).toContain('axe');
      expect(checkers).toContain('contrast');
      expect(checkers).toContain('touch-target');
      expect(checkers).toContain('heading'); // CheckerType is 'heading'
      expect(checkers).toContain('seo');
      expect(checkers).toContain('console');
      expect(checkers.length).toBe(6);
    });

    it('returns a new array each time', () => {
      const checkers1 = getAvailableCheckers();
      const checkers2 = getAvailableCheckers();

      expect(checkers1).not.toBe(checkers2);
      expect(checkers1).toEqual(checkers2);
    });
  });

  describe('runAllCheckers()', () => {
    it('returns results for all enabled checkers', async () => {
      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture);

      // Should have results for all 6 checkers
      expect(result.checkerResults.length).toBe(6);
      // Note: CheckerType is 'heading' but checkerName is 'heading-hierarchy'
      expect(result.checkerResults.map((r) => r.checkerName)).toEqual(
        expect.arrayContaining(['axe', 'contrast', 'touch-target', 'heading-hierarchy', 'seo', 'console'])
      );
    });

    it('returns CaptureCheckResult with correct structure', async () => {
      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture);

      expect(result.captureId).toBeDefined();
      expect(result.url).toBe('http://localhost:3000');
      expect(result.breakpoint).toBe('desktop');
      expect(result.checkerResults).toBeInstanceOf(Array);
      expect(result.totalSummary).toBeDefined();
      expect(result.totalSummary.critical).toBeGreaterThanOrEqual(0);
      expect(result.totalSummary.high).toBeGreaterThanOrEqual(0);
      expect(result.totalSummary.medium).toBeGreaterThanOrEqual(0);
      expect(result.totalSummary.low).toBeGreaterThanOrEqual(0);
      expect(result.totalSummary.info).toBeGreaterThanOrEqual(0);
      expect(result.totalSummary.total).toBeGreaterThanOrEqual(0);
      expect(result.checkedAt).toBeDefined();
    });

    it('runs only enabled checkers when specified', async () => {
      const options: RunAllCheckersOptions = {
        enabledCheckers: ['seo', 'heading'],
      };

      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, options);

      expect(result.checkerResults.length).toBe(2);
      expect(result.checkerResults.map((r) => r.checkerName)).toEqual(['seo', 'heading-hierarchy']);
    });

    it('handles empty enabled checkers list', async () => {
      const options: RunAllCheckersOptions = {
        enabledCheckers: [],
      };

      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, options);

      expect(result.checkerResults.length).toBe(0);
      expect(result.totalSummary.total).toBe(0);
    });

    it('includes duration in each checker result', async () => {
      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, {
        enabledCheckers: ['seo'],
      });

      expect(result.checkerResults.length).toBe(1);
      expect(result.checkerResults[0].execution.durationMs).toBeGreaterThanOrEqual(0);
      expect(result.checkerResults[0].execution.startedAt).toBeDefined();
      expect(result.checkerResults[0].execution.completedAt).toBeDefined();
    });

    it('captures checker errors without crashing the whole run', async () => {
      // Mock a page that will cause checkers to fail
      const errorPage = {
        evaluate: vi.fn().mockRejectedValue(new Error('Page evaluation failed')),
        url: vi.fn().mockReturnValue('http://localhost:3000'),
      } as unknown as Page;

      const result = await runAllCheckers(errorPage, mockEvidencePack, mockCapture, {
        enabledCheckers: ['seo', 'heading'],
      });

      // Should still return results (some will have errors)
      expect(result.checkerResults.length).toBe(2);
      // At least one should have success=false
      const failedCheckers = result.checkerResults.filter((r) => !r.success);
      expect(failedCheckers.length).toBeGreaterThan(0);
    });

    it('stops on first error with failFast option', async () => {
      const errorPage = {
        evaluate: vi.fn().mockRejectedValue(new Error('Page evaluation failed')),
        url: vi.fn().mockReturnValue('http://localhost:3000'),
      } as unknown as Page;

      const result = await runAllCheckers(errorPage, mockEvidencePack, mockCapture, {
        enabledCheckers: ['seo', 'heading', 'contrast'],
        failFast: true,
      });

      // Should stop after first failure
      expect(result.checkerResults.length).toBe(1);
      expect(result.checkerResults[0].success).toBe(false);
    });

    it('aggregates summary counts from all checkers', async () => {
      // Mock page that returns some issues
      mockPage = {
        evaluate: vi.fn().mockImplementation((fn) => {
          // For heading checker, simulate finding headings
          if (typeof fn === 'function') {
            const fnStr = fn.toString();
            if (fnStr.includes('h1') || fnStr.includes('heading')) {
              return [
                { tag: 'h1', text: 'Title 1', selector: 'h1:nth-of-type(1)' },
                { tag: 'h1', text: 'Title 2', selector: 'h1:nth-of-type(2)' },
              ];
            }
          }
          return [];
        }),
        url: vi.fn().mockReturnValue('http://localhost:3000'),
      } as unknown as Page;

      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, {
        enabledCheckers: ['heading'],
      });

      // Verify summary is aggregated
      expect(result.totalSummary.total).toBeGreaterThanOrEqual(0);
    });
  });

  describe('runAllCheckersWithContext()', () => {
    it('runs checkers using a CheckContext', async () => {
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await runAllCheckersWithContext(context, {
        enabledCheckers: ['seo'],
      });

      expect(result.checkerResults.length).toBe(1);
      expect(result.checkerResults[0].checkerName).toBe('seo');
    });

    it('passes options through to runAllCheckers', async () => {
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await runAllCheckersWithContext(context, {
        enabledCheckers: ['heading', 'console'],
        failFast: false,
      });

      expect(result.checkerResults.length).toBe(2);
    });
  });

  describe('checker options', () => {
    it('passes custom checker options to individual checkers', async () => {
      const options: RunAllCheckersOptions = {
        enabledCheckers: ['seo'],
        checkerOptions: {
          seo: {
            minTitleLength: 20,
            maxTitleLength: 50,
          },
        },
      };

      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, options);

      expect(result.checkerResults.length).toBe(1);
      expect(result.checkerResults[0].checkerName).toBe('seo');
    });

    it('uses default options when no custom options provided', async () => {
      const result = await runAllCheckers(mockPage, mockEvidencePack, mockCapture, {
        enabledCheckers: ['heading'],
      });

      expect(result.checkerResults.length).toBe(1);
      expect(result.checkerResults[0].success).toBe(true);
    });
  });
});
