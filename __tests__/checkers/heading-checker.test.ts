/**
 * DesignForge Heading Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  HeadingChecker,
  createHeadingChecker,
  type HeadingCheckerOptions,
} from '../../lib/checkers/heading-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';

describe('HeadingChecker', () => {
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

  let mockPage: Page;

  beforeEach(() => {
    mockPage = {
      evaluate: vi.fn().mockResolvedValue([]),
    } as unknown as Page;
  });

  describe('constructor', () => {
    it('creates checker with default options', () => {
      const checker = new HeadingChecker();
      expect(checker.getName()).toBe('heading-hierarchy');
      expect(checker.getVersion()).toBe('1.0.0');
    });

    it('accepts custom options', () => {
      const checker = new HeadingChecker({
        requireSingleH1: false,
        allowSkippedLevels: true,
      });
      expect(checker.getName()).toBe('heading-hierarchy');
    });
  });

  describe('createHeadingChecker()', () => {
    it('creates checker instance', () => {
      const checker = createHeadingChecker();
      expect(checker).toBeInstanceOf(HeadingChecker);
    });
  });

  describe('check()', () => {
    it('returns no issues for valid heading structure', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'Main Title', selector: 'h1', html: '<h1>Main Title</h1>', index: 0 },
          { level: 2, text: 'Section 1', selector: 'h2:nth-of-type(1)', html: '<h2>Section 1</h2>', index: 1 },
          { level: 3, text: 'Subsection', selector: 'h3', html: '<h3>Subsection</h3>', index: 2 },
          { level: 2, text: 'Section 2', selector: 'h2:nth-of-type(2)', html: '<h2>Section 2</h2>', index: 3 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('detects missing H1', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 2, text: 'Section 1', selector: 'h2', html: '<h2>Section 1</h2>', index: 0 },
          { level: 3, text: 'Subsection', selector: 'h3', html: '<h3>Subsection</h3>', index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].ruleId).toBe('heading-missing-h1');
      expect(result.issues[0].severity).toBe('high');
    });

    it('detects multiple H1s', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'First Title', selector: 'h1:nth-of-type(1)', html: '<h1>First Title</h1>', index: 0 },
          { level: 1, text: 'Second Title', selector: 'h1:nth-of-type(2)', html: '<h1>Second Title</h1>', index: 1 },
          { level: 1, text: 'Third Title', selector: 'h1:nth-of-type(3)', html: '<h1>Third Title</h1>', index: 2 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should report 2 duplicate H1 issues (2nd and 3rd)
      const multipleH1Issues = result.issues.filter((i) => i.ruleId === 'heading-multiple-h1');
      expect(multipleH1Issues).toHaveLength(2);
      expect(multipleH1Issues[0].message).toContain('Second Title');
      expect(multipleH1Issues[1].message).toContain('Third Title');
    });

    it('detects skipped heading levels', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'Title', selector: 'h1', html: '<h1>Title</h1>', index: 0 },
          { level: 2, text: 'Section', selector: 'h2', html: '<h2>Section</h2>', index: 1 },
          { level: 4, text: 'Skipped to H4', selector: 'h4', html: '<h4>Skipped to H4</h4>', index: 2 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const skippedIssue = result.issues.find((i) => i.ruleId === 'heading-skipped-level');
      expect(skippedIssue).toBeDefined();
      expect(skippedIssue?.message).toContain('H2 to H4');
      expect(skippedIssue?.evidence?.additionalData?.skippedLevels).toBe(1);
    });

    it('detects empty headings', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'Title', selector: 'h1', html: '<h1>Title</h1>', index: 0 },
          { level: 2, text: '', selector: 'h2.empty', html: '<h2 class="empty"></h2>', index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const emptyIssue = result.issues.find((i) => i.ruleId === 'heading-empty');
      expect(emptyIssue).toBeDefined();
      expect(emptyIssue?.message).toContain('Empty H2');
      expect(emptyIssue?.severity).toBe('high');
    });

    it('includes WCAG metadata', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 2, text: 'No H1', selector: 'h2', html: '<h2>No H1</h2>', index: 0 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.issues[0].wcag).toBeDefined();
      expect(result.issues[0].wcag?.criterion).toBe('1.3.1');
      expect(result.issues[0].wcag?.level).toBe('A');
      expect(result.issues[0].wcag?.principle).toBe('perceivable');
    });

    it('respects requireSingleH1 option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'First', selector: 'h1:nth-of-type(1)', html: '<h1>First</h1>', index: 0 },
          { level: 1, text: 'Second', selector: 'h1:nth-of-type(2)', html: '<h1>Second</h1>', index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker({ requireSingleH1: false });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should not report multiple H1s when option is disabled
      const multipleH1Issues = result.issues.filter((i) => i.ruleId === 'heading-multiple-h1');
      expect(multipleH1Issues).toHaveLength(0);
    });

    it('respects allowSkippedLevels option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'Title', selector: 'h1', html: '<h1>Title</h1>', index: 0 },
          { level: 4, text: 'Skipped', selector: 'h4', html: '<h4>Skipped</h4>', index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker({ allowSkippedLevels: true });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should not report skipped levels when option is disabled
      const skippedIssues = result.issues.filter((i) => i.ruleId === 'heading-skipped-level');
      expect(skippedIssues).toHaveLength(0);
    });

    it('respects checkEmptyHeadings option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: '', selector: 'h1', html: '<h1></h1>', index: 0 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker({ checkEmptyHeadings: false });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should not report empty headings when option is disabled
      const emptyIssues = result.issues.filter((i) => i.ruleId === 'heading-empty');
      expect(emptyIssues).toHaveLength(0);
    });

    it('includes heading text in evidence', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'First Title', selector: 'h1:nth-of-type(1)', html: '<h1>First Title</h1>', index: 0 },
          { level: 1, text: 'Duplicate Title', selector: 'h1:nth-of-type(2)', html: '<h1>Duplicate Title</h1>', index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.issues[0].evidence?.additionalData?.headingText).toBe('Duplicate Title');
    });

    it('generates stable IDs', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 2, text: 'Section', selector: 'h2', html: '<h2>Section</h2>', index: 0 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Missing H1 issue
      expect(result.issues[0].stableId).toMatch(/^t2-[a-f0-9]{16}$/);
    });

    it('handles errors gracefully', async () => {
      mockPage = {
        evaluate: vi.fn().mockRejectedValue(new Error('Page crashed')),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Page crashed');
    });

    it('handles no headings on page', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should report missing H1
      expect(result.issues.length).toBe(1);
      expect(result.issues[0].ruleId).toBe('heading-missing-h1');
    });

    it('allows going back to higher heading levels', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: 'Title', selector: 'h1', html: '<h1>Title</h1>', index: 0 },
          { level: 2, text: 'Section 1', selector: 'h2:nth-of-type(1)', html: '<h2>Section 1</h2>', index: 1 },
          { level: 3, text: 'Subsection', selector: 'h3', html: '<h3>Subsection</h3>', index: 2 },
          { level: 2, text: 'Section 2', selector: 'h2:nth-of-type(2)', html: '<h2>Section 2</h2>', index: 3 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Going from H3 back to H2 is valid (not a skip)
      expect(result.issues).toHaveLength(0);
    });

    it('truncates long heading text in messages', async () => {
      const longText = 'A'.repeat(100);
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          { level: 1, text: longText, selector: 'h1:nth-of-type(1)', html: `<h1>${longText}</h1>`, index: 0 },
          { level: 1, text: longText, selector: 'h1:nth-of-type(2)', html: `<h1>${longText}</h1>`, index: 1 },
        ]),
      } as unknown as Page;

      const checker = new HeadingChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Message should be truncated
      expect(result.issues[0].message.length).toBeLessThan(longText.length + 50);
      expect(result.issues[0].message).toContain('...');
    });
  });
});
