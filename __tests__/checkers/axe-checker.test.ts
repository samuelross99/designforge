/**
 * DesignForge Axe Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  AxeChecker,
  createAxeChecker,
  type AxeCheckerOptions,
} from '../../lib/checkers/axe-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';

// Mock axe-core results
const mockAxeResults = {
  violations: [
    {
      id: 'color-contrast',
      impact: 'serious' as const,
      description: 'Ensures the contrast between foreground and background colors meets WCAG 2 AA minimum contrast ratio thresholds',
      help: 'Elements must meet minimum color contrast ratio thresholds',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.6/color-contrast',
      tags: ['cat.color', 'wcag2aa', 'wcag143', 'ACT'],
      nodes: [
        {
          html: '<p class="low-contrast">Light gray text</p>',
          target: ['.low-contrast'],
          xpath: ['/html/body/p[1]'],
          failureSummary: 'Fix any of the following: Element has insufficient color contrast of 2.5 (foreground color: #999999, background color: #ffffff, font size: 12.0pt, font weight: normal).',
        },
      ],
    },
    {
      id: 'image-alt',
      impact: 'critical' as const,
      description: 'Ensures <img> elements have alternate text or a role of none or presentation',
      help: 'Images must have alternate text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.6/image-alt',
      tags: ['cat.text-alternatives', 'wcag2a', 'wcag111', 'section508', 'ACT'],
      nodes: [
        {
          html: '<img src="banner.jpg">',
          target: ['img[src="banner.jpg"]'],
          xpath: ['/html/body/img[1]'],
          failureSummary: 'Fix any of the following: Element does not have an alt attribute.',
        },
        {
          html: '<img src="logo.png">',
          target: ['img[src="logo.png"]'],
          xpath: ['/html/body/img[2]'],
          failureSummary: 'Fix any of the following: Element does not have an alt attribute.',
        },
      ],
    },
    {
      id: 'button-name',
      impact: 'critical' as const,
      description: 'Ensures buttons have discernible text',
      help: 'Buttons must have discernible text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.6/button-name',
      tags: ['cat.name-role-value', 'wcag2a', 'wcag412', 'section508', 'ACT'],
      nodes: [
        {
          html: '<button class="icon-btn"><i class="fa fa-search"></i></button>',
          target: ['.icon-btn'],
          xpath: ['/html/body/button[1]'],
          failureSummary: 'Fix any of the following: Element does not have inner text that is visible to screen readers.',
        },
      ],
    },
  ],
  passes: [],
  incomplete: [],
  inapplicable: [],
};

describe('AxeChecker', () => {
  // Mock Page that simulates axe-core execution
  let mockPage: Page;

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

  beforeEach(() => {
    // Create mock page with evaluate function
    mockPage = {
      evaluate: vi.fn()
        // First call: inject axe-core source
        .mockResolvedValueOnce(undefined)
        // Second call: run axe
        .mockResolvedValueOnce(mockAxeResults),
    } as unknown as Page;
  });

  describe('constructor', () => {
    it('creates checker with default options', () => {
      const checker = new AxeChecker();
      expect(checker.getName()).toBe('axe');
      expect(checker.getVersion()).toBe('1.0.0');
    });

    it('accepts custom options', () => {
      const checker = new AxeChecker({
        runOnly: ['wcag2aa'],
        disabledRules: ['color-contrast'],
      });
      expect(checker.getName()).toBe('axe');
    });
  });

  describe('createAxeChecker()', () => {
    it('creates checker instance', () => {
      const checker = createAxeChecker();
      expect(checker).toBeInstanceOf(AxeChecker);
    });

    it('accepts options', () => {
      const options: AxeCheckerOptions = {
        runOnly: ['wcag2a', 'wcag2aa'],
      };
      const checker = createAxeChecker(options);
      expect(checker).toBeInstanceOf(AxeChecker);
    });
  });

  describe('check()', () => {
    it('returns issues for violations', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      // 1 color-contrast + 2 image-alt + 1 button-name = 4 issues
      expect(result.issues).toHaveLength(4);
      expect(result.checkerName).toBe('axe');
    });

    it('maps axe impact to severity correctly', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Find issues by ruleId and check severity
      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');
      const altIssue = result.issues.find((i) => i.ruleId === 'image-alt');
      const buttonIssue = result.issues.find((i) => i.ruleId === 'button-name');

      // serious -> high
      expect(contrastIssue?.severity).toBe('high');
      // critical -> critical
      expect(altIssue?.severity).toBe('critical');
      expect(buttonIssue?.severity).toBe('critical');
    });

    it('extracts WCAG metadata from tags', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Check color-contrast issue (wcag143 -> 1.4.3, wcag2aa -> AA)
      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');
      expect(contrastIssue?.wcag).toBeDefined();
      expect(contrastIssue?.wcag?.criterion).toBe('1.4.3');
      expect(contrastIssue?.wcag?.level).toBe('AA');
      expect(contrastIssue?.wcag?.principle).toBe('perceivable'); // 1.x.x = perceivable

      // Check image-alt issue (wcag111 -> 1.1.1, wcag2a -> A)
      const altIssue = result.issues.find((i) => i.ruleId === 'image-alt');
      expect(altIssue?.wcag).toBeDefined();
      expect(altIssue?.wcag?.criterion).toBe('1.1.1');
      expect(altIssue?.wcag?.level).toBe('A');
      expect(altIssue?.wcag?.principle).toBe('perceivable');

      // Check button-name issue (wcag412 -> 4.1.2, wcag2a -> A)
      const buttonIssue = result.issues.find((i) => i.ruleId === 'button-name');
      expect(buttonIssue?.wcag).toBeDefined();
      expect(buttonIssue?.wcag?.criterion).toBe('4.1.2');
      expect(buttonIssue?.wcag?.level).toBe('A');
      expect(buttonIssue?.wcag?.principle).toBe('robust'); // 4.x.x = robust
    });

    it('includes HTML snippets in evidence', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');
      expect(contrastIssue?.evidence?.htmlSnippet).toBe(
        '<p class="low-contrast">Light gray text</p>'
      );
    });

    it('includes help URL', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');
      expect(contrastIssue?.helpUrl).toBe(
        'https://dequeuniversity.com/rules/axe/4.6/color-contrast'
      );
    });

    it('stores axe-specific data in evidence', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');
      expect(contrastIssue?.evidence?.additionalData?.axeImpact).toBe('serious');
      expect(contrastIssue?.evidence?.additionalData?.axeTags).toContain('wcag2aa');
      expect(contrastIssue?.evidence?.additionalData?.failureSummary).toContain(
        'insufficient color contrast'
      );
    });

    it('calculates summary correctly', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.summary.critical).toBe(3); // 2 image-alt + 1 button-name
      expect(result.summary.high).toBe(1); // 1 color-contrast
      expect(result.summary.total).toBe(4);
    });

    it('generates stable IDs for issues', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // All issues should have stable IDs
      for (const issue of result.issues) {
        expect(issue.stableId).toMatch(/^t2-[a-f0-9]{16}$/);
        expect(issue.fingerprints.tier1).toMatch(/^t1-/);
        expect(issue.fingerprints.tier2).toMatch(/^t2-/);
        expect(issue.fingerprints.tier3).toMatch(/^t3-/);
      }
    });

    it('returns empty issues when no violations', async () => {
      // Override mock to return no violations
      mockPage = {
        evaluate: vi.fn()
          .mockResolvedValueOnce(undefined)
          .mockResolvedValueOnce({
            violations: [],
            passes: [],
            incomplete: [],
            inapplicable: [],
          }),
      } as unknown as Page;

      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.summary.total).toBe(0);
    });

    it('handles errors gracefully', async () => {
      // Override mock to throw error
      mockPage = {
        evaluate: vi.fn().mockRejectedValueOnce(new Error('Page crashed')),
      } as unknown as Page;

      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Page crashed');
      expect(result.issues).toHaveLength(0);
    });
  });

  describe('WCAG metadata extraction', () => {
    it('handles 3-digit WCAG criterion (111 -> 1.1.1)', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);
      const altIssue = result.issues.find((i) => i.ruleId === 'image-alt');

      expect(altIssue?.wcag?.criterion).toBe('1.1.1');
    });

    it('handles 4-digit WCAG criterion (412 -> 4.1.2)', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);
      const buttonIssue = result.issues.find((i) => i.ruleId === 'button-name');

      // wcag412 should become 4.1.2
      expect(buttonIssue?.wcag?.criterion).toBe('4.1.2');
    });

    it('includes WCAG tags in metadata', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);
      const contrastIssue = result.issues.find((i) => i.ruleId === 'color-contrast');

      expect(contrastIssue?.wcag?.tags).toContain('wcag2aa');
      expect(contrastIssue?.wcag?.tags).toContain('wcag143');
    });
  });

  describe('issue deduplication across nodes', () => {
    it('creates separate issues for each affected node', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // image-alt has 2 nodes, so should create 2 issues
      const altIssues = result.issues.filter((i) => i.ruleId === 'image-alt');
      expect(altIssues).toHaveLength(2);

      // Each should have a different selector
      const selectors = altIssues.map((i) => i.selector);
      expect(selectors).toContain('img[src="banner.jpg"]');
      expect(selectors).toContain('img[src="logo.png"]');
    });

    it('each node issue has unique stable ID', async () => {
      const checker = new AxeChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const altIssues = result.issues.filter((i) => i.ruleId === 'image-alt');
      const stableIds = altIssues.map((i) => i.stableId);

      // Should have different stable IDs (due to different selectors)
      expect(new Set(stableIds).size).toBe(altIssues.length);
    });
  });
});
