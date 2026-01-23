/**
 * DesignForge Contrast Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  ContrastChecker,
  createContrastChecker,
  getContrastRatio,
  getRelativeLuminance,
  parseColor,
  type ContrastCheckerOptions,
} from '../../lib/checkers/contrast-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';

describe('ContrastChecker', () => {
  // Mock stability metadata
  const mockStability: StabilityMetadata = {
    animationsDisabled: true,
    transitionsDisabled: true,
    timeFrozen: false,
    fontsLoaded: true,
    imagesLoaded: true,
    networkIdle: true,
    stabilizationTimeMs: 500,
  };

  // Mock capture result
  const mockCapture: CaptureResult = {
    url: 'https://example.com/',
    path: '/',
    pageType: 'landing',
    breakpoint: 'desktop',
    viewportWidth: 1280,
    screenshot: {
      path: 'screenshots/home-desktop.png',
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

  // Mock evidence pack
  const mockEvidencePack: EvidencePack = {
    id: 'pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures: [mockCapture],
    masks: [],
    totalDurationMs: 2500,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: 'artifacts/test',
  };

  describe('parseColor', () => {
    it('parses rgb colors', () => {
      const color = parseColor('rgb(255, 128, 0)');
      expect(color).toEqual({ r: 255, g: 128, b: 0, a: 1 });
    });

    it('parses rgba colors', () => {
      const color = parseColor('rgba(255, 128, 0, 0.5)');
      expect(color).toEqual({ r: 255, g: 128, b: 0, a: 0.5 });
    });

    it('parses hex colors', () => {
      const color = parseColor('#ff8000');
      expect(color).toEqual({ r: 255, g: 128, b: 0, a: 1 });
    });

    it('parses short hex colors', () => {
      const color = parseColor('#f80');
      expect(color).toEqual({ r: 255, g: 136, b: 0, a: 1 });
    });

    it('parses hex with alpha', () => {
      const color = parseColor('#ff800080');
      expect(color).toEqual({ r: 255, g: 128, b: 0, a: 128 / 255 });
    });

    it('returns null for invalid colors', () => {
      expect(parseColor('invalid')).toBeNull();
      expect(parseColor('hsl(0, 100%, 50%)')).toBeNull();
    });
  });

  describe('getRelativeLuminance', () => {
    it('returns 1 for white', () => {
      expect(getRelativeLuminance(255, 255, 255)).toBeCloseTo(1, 5);
    });

    it('returns 0 for black', () => {
      expect(getRelativeLuminance(0, 0, 0)).toBeCloseTo(0, 5);
    });

    it('calculates mid-gray correctly', () => {
      const lum = getRelativeLuminance(128, 128, 128);
      expect(lum).toBeGreaterThan(0.2);
      expect(lum).toBeLessThan(0.3);
    });
  });

  describe('getContrastRatio', () => {
    it('returns 21:1 for black on white', () => {
      const ratio = getContrastRatio('rgb(0, 0, 0)', 'rgb(255, 255, 255)');
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('returns 1:1 for same colors', () => {
      const ratio = getContrastRatio('rgb(128, 128, 128)', 'rgb(128, 128, 128)');
      expect(ratio).toBeCloseTo(1, 2);
    });

    it('calculates common failing contrast', () => {
      // Light gray on white - should be around 2.5:1
      const ratio = getContrastRatio('rgb(153, 153, 153)', 'rgb(255, 255, 255)');
      expect(ratio).toBeGreaterThan(2);
      expect(ratio).toBeLessThan(3);
    });

    it('handles hex colors', () => {
      const ratio = getContrastRatio('#000000', '#ffffff');
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('returns null for invalid colors', () => {
      expect(getContrastRatio('invalid', 'rgb(255, 255, 255)')).toBeNull();
    });
  });

  describe('ContrastChecker', () => {
    let mockPage: Page;

    beforeEach(() => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([]),
      } as unknown as Page;
    });

    describe('constructor', () => {
      it('creates checker with default options', () => {
        const checker = new ContrastChecker();
        expect(checker.getName()).toBe('contrast');
        expect(checker.getVersion()).toBe('1.0.0');
      });

      it('accepts custom options', () => {
        const checker = new ContrastChecker({
          normalTextRatio: 7,
          largeTextRatio: 4.5,
        });
        expect(checker.getName()).toBe('contrast');
      });
    });

    describe('createContrastChecker()', () => {
      it('creates checker instance', () => {
        const checker = createContrastChecker();
        expect(checker).toBeInstanceOf(ContrastChecker);
      });
    });

    describe('check()', () => {
      it('returns no issues when all elements pass', async () => {
        // Mock page returns elements that all pass contrast
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.heading',
              foregroundColor: 'rgb(0, 0, 0)',
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 16,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<h1 class="heading">Test</h1>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(true);
        expect(result.issues).toHaveLength(0);
      });

      it('detects low contrast issues', async () => {
        // Mock page returns elements with low contrast
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.muted-text',
              foregroundColor: 'rgb(153, 153, 153)', // Light gray
              backgroundColor: 'rgb(255, 255, 255)', // White
              contrastRatio: 0,
              fontSize: 14,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<p class="muted-text">Muted text</p>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(true);
        expect(result.issues).toHaveLength(1);

        const issue = result.issues[0];
        expect(issue.ruleId).toBe('color-contrast');
        expect(issue.category).toBe('contrast');
        expect(issue.selector).toBe('.muted-text');
      });

      it('includes color data in evidence', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.muted-text',
              foregroundColor: 'rgb(153, 153, 153)',
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 14,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<p class="muted-text">Muted text</p>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);
        const issue = result.issues[0];

        expect(issue.evidence?.additionalData?.foregroundColor).toBe('rgb(153, 153, 153)');
        expect(issue.evidence?.additionalData?.backgroundColor).toBe('rgb(255, 255, 255)');
        expect(issue.evidence?.additionalData?.contrastRatio).toBeDefined();
        expect(issue.evidence?.additionalData?.requiredRatio).toBe(4.5);
      });

      it('includes WCAG metadata', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.muted-text',
              foregroundColor: 'rgb(153, 153, 153)',
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 14,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<p>Text</p>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);
        const issue = result.issues[0];

        expect(issue.wcag).toBeDefined();
        expect(issue.wcag?.criterion).toBe('1.4.3');
        expect(issue.wcag?.level).toBe('AA');
        expect(issue.wcag?.principle).toBe('perceivable');
      });

      it('uses 3:1 ratio for large text', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.large-heading',
              foregroundColor: 'rgb(100, 100, 100)', // Ratio ~3.5:1
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 24, // Large text (18pt = 24px)
              fontWeight: 400,
              isLargeText: true,
              requiredRatio: 0,
              passes: false,
              html: '<h1>Large heading</h1>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // Should pass because large text only needs 3:1
        expect(result.issues).toHaveLength(0);
      });

      it('generates stable IDs', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.low-contrast',
              foregroundColor: 'rgb(200, 200, 200)',
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 14,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<p>Text</p>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.issues[0].stableId).toMatch(/^t2-[a-f0-9]{16}$/);
        expect(result.issues[0].fingerprints.tier1).toMatch(/^t1-/);
      });

      it('handles errors gracefully', async () => {
        mockPage = {
          evaluate: vi.fn().mockRejectedValue(new Error('Page crashed')),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Page crashed');
      });

      it('calculates severity based on contrast deficit', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: '.very-low',
              foregroundColor: 'rgb(230, 230, 230)', // Very light gray - ratio ~1.2
              backgroundColor: 'rgb(255, 255, 255)',
              contrastRatio: 0,
              fontSize: 14,
              fontWeight: 400,
              isLargeText: false,
              requiredRatio: 0,
              passes: false,
              html: '<p>Text</p>',
            },
          ]),
        } as unknown as Page;

        const checker = new ContrastChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // Very low contrast (deficit > 2) should be high severity
        expect(result.issues[0].severity).toBe('high');
      });
    });
  });
});
