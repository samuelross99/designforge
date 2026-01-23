/**
 * DesignForge Touch Target Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  TouchTargetChecker,
  createTouchTargetChecker,
  boxesOverlap,
  getOverlapArea,
  type TouchTargetCheckerOptions,
} from '../../lib/checkers/touch-target-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';

describe('TouchTargetChecker', () => {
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
    breakpoint: 'mobile',
    viewportWidth: 375,
    screenshot: {
      path: 'screenshots/home-mobile.png',
      hash: 'abc123',
      sizeBytes: 50000,
      createdAt: new Date().toISOString(),
      width: 375,
      height: 812,
      format: 'png',
      devicePixelRatio: 2,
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

  describe('boxesOverlap', () => {
    it('returns true for overlapping boxes', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 25, y: 25, width: 50, height: 50 };
      expect(boxesOverlap(a, b)).toBe(true);
    });

    it('returns false for non-overlapping boxes', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 100, y: 100, width: 50, height: 50 };
      expect(boxesOverlap(a, b)).toBe(false);
    });

    it('returns false for adjacent boxes', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 50, y: 0, width: 50, height: 50 };
      expect(boxesOverlap(a, b)).toBe(false);
    });

    it('respects spacing parameter', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 55, y: 0, width: 50, height: 50 };
      // Without spacing, they don't overlap
      expect(boxesOverlap(a, b, 0)).toBe(false);
      // With 10px spacing requirement, they do overlap
      expect(boxesOverlap(a, b, 10)).toBe(true);
    });
  });

  describe('getOverlapArea', () => {
    it('calculates overlap area correctly', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 25, y: 25, width: 50, height: 50 };
      // Overlap is 25x25 = 625
      expect(getOverlapArea(a, b)).toBe(625);
    });

    it('returns 0 for non-overlapping boxes', () => {
      const a = { x: 0, y: 0, width: 50, height: 50 };
      const b = { x: 100, y: 100, width: 50, height: 50 };
      expect(getOverlapArea(a, b)).toBe(0);
    });

    it('handles complete overlap', () => {
      const a = { x: 0, y: 0, width: 100, height: 100 };
      const b = { x: 25, y: 25, width: 50, height: 50 };
      // Smaller box is completely inside larger
      expect(getOverlapArea(a, b)).toBe(2500); // 50x50
    });
  });

  describe('TouchTargetChecker', () => {
    let mockPage: Page;

    beforeEach(() => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([]),
      } as unknown as Page;
    });

    describe('constructor', () => {
      it('creates checker with default options', () => {
        const checker = new TouchTargetChecker();
        expect(checker.getName()).toBe('touch-target');
        expect(checker.getVersion()).toBe('1.0.0');
      });

      it('accepts custom options', () => {
        const checker = new TouchTargetChecker({
          minSize: 48,
          checkOverlap: false,
        });
        expect(checker.getName()).toBe('touch-target');
      });
    });

    describe('createTouchTargetChecker()', () => {
      it('creates checker instance', () => {
        const checker = createTouchTargetChecker();
        expect(checker).toBeInstanceOf(TouchTargetChecker);
      });
    });

    describe('check()', () => {
      it('returns no issues when all targets meet size requirements', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.submit',
              tagName: 'button',
              role: null,
              bounds: { x: 10, y: 10, width: 100, height: 44 },
              html: '<button class="submit">Submit</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(true);
        expect(result.issues).toHaveLength(0);
      });

      it('detects undersized touch targets', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.tiny',
              tagName: 'button',
              role: null,
              bounds: { x: 10, y: 10, width: 32, height: 32 },
              html: '<button class="tiny">X</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(true);
        expect(result.issues).toHaveLength(1);

        const issue = result.issues[0];
        expect(issue.ruleId).toBe('touch-target-size');
        expect(issue.category).toBe('accessibility');
        expect(issue.message).toContain('32x32px');
        expect(issue.message).toContain('44x44px');
      });

      it('includes bounds in issue', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.small',
              tagName: 'button',
              role: null,
              bounds: { x: 50, y: 100, width: 30, height: 25 },
              html: '<button class="small">OK</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);
        const issue = result.issues[0];

        expect(issue.bounds).toEqual({ x: 50, y: 100, width: 30, height: 25 });
      });

      it('includes WCAG metadata', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'a.tiny-link',
              tagName: 'a',
              role: null,
              bounds: { x: 10, y: 10, width: 20, height: 20 },
              html: '<a class="tiny-link" href="#">X</a>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);
        const issue = result.issues[0];

        expect(issue.wcag).toBeDefined();
        expect(issue.wcag?.criterion).toBe('2.5.8');
        expect(issue.wcag?.level).toBe('AA');
        expect(issue.wcag?.principle).toBe('operable');
      });

      it('detects overlapping targets', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.first',
              tagName: 'button',
              role: null,
              bounds: { x: 0, y: 0, width: 50, height: 50 },
              html: '<button class="first">A</button>',
              isVisible: true,
            },
            {
              selector: 'button.second',
              tagName: 'button',
              role: null,
              bounds: { x: 30, y: 30, width: 50, height: 50 },
              html: '<button class="second">B</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker({ checkOverlap: true });
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // Should have at least one overlap issue
        const overlapIssues = result.issues.filter((i) => i.ruleId === 'touch-target-overlap');
        expect(overlapIssues.length).toBeGreaterThan(0);
      });

      it('includes overlap data in evidence', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.a',
              tagName: 'button',
              role: null,
              bounds: { x: 0, y: 0, width: 50, height: 50 },
              html: '<button class="a">A</button>',
              isVisible: true,
            },
            {
              selector: 'button.b',
              tagName: 'button',
              role: null,
              bounds: { x: 25, y: 25, width: 50, height: 50 },
              html: '<button class="b">B</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker({ checkOverlap: true });
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);
        const overlapIssue = result.issues.find((i) => i.ruleId === 'touch-target-overlap');

        expect(overlapIssue?.evidence?.additionalData?.overlappingSelector).toBe('button.b');
        expect(overlapIssue?.evidence?.additionalData?.overlapArea).toBe(625);
      });

      it('skips overlap check when disabled', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.a',
              tagName: 'button',
              role: null,
              bounds: { x: 0, y: 0, width: 50, height: 50 },
              html: '<button>A</button>',
              isVisible: true,
            },
            {
              selector: 'button.b',
              tagName: 'button',
              role: null,
              bounds: { x: 25, y: 25, width: 50, height: 50 },
              html: '<button>B</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker({ checkOverlap: false });
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // No overlap issues should be reported
        const overlapIssues = result.issues.filter((i) => i.ruleId === 'touch-target-overlap');
        expect(overlapIssues).toHaveLength(0);
      });

      it('assigns severity based on size deficit', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.very-small',
              tagName: 'button',
              role: null,
              bounds: { x: 10, y: 10, width: 16, height: 16 },
              html: '<button>X</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // Very small (< 50% of required) should be high severity
        expect(result.issues[0].severity).toBe('high');
      });

      it('generates stable IDs', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button.small',
              tagName: 'button',
              role: null,
              bounds: { x: 10, y: 10, width: 30, height: 30 },
              html: '<button>X</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.issues[0].stableId).toMatch(/^t2-[a-f0-9]{16}$/);
        expect(result.issues[0].fingerprints.tier1).toMatch(/^t1-/);
      });

      it('handles errors gracefully', async () => {
        mockPage = {
          evaluate: vi.fn().mockRejectedValue(new Error('Page crashed')),
        } as unknown as Page;

        const checker = new TouchTargetChecker();
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        expect(result.success).toBe(false);
        expect(result.error).toBe('Page crashed');
      });

      it('uses custom minSize option', async () => {
        mockPage = {
          evaluate: vi.fn().mockResolvedValue([
            {
              selector: 'button',
              tagName: 'button',
              role: null,
              bounds: { x: 10, y: 10, width: 44, height: 44 },
              html: '<button>OK</button>',
              isVisible: true,
            },
          ]),
        } as unknown as Page;

        // With default 44px, this should pass
        const checker = new TouchTargetChecker({ minSize: 48 });
        const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

        const result = await checker.check(context);

        // With 48px requirement, 44x44 should fail
        expect(result.issues.length).toBe(1);
        expect(result.issues[0].message).toContain('48x48px');
      });
    });
  });
});
