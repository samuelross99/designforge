/**
 * DesignForge Base Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  BaseChecker,
  createCheckContext,
  combineCheckerResults,
  type RawIssue,
  type CheckContext,
  type BaseCheckerOptions,
} from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';
import type { CheckerResult } from '../../lib/types/checkers';

// Create a toy checker for testing
class ToyChecker extends BaseChecker {
  private issuesToReturn: RawIssue[] = [];
  private shouldThrow = false;

  constructor(options?: Partial<BaseCheckerOptions>) {
    super({
      name: 'toy-checker',
      version: '1.0.0',
      defaultCategory: 'other',
      ...options,
    });
  }

  setIssues(issues: RawIssue[]): void {
    this.issuesToReturn = issues;
  }

  setShouldThrow(shouldThrow: boolean): void {
    this.shouldThrow = shouldThrow;
  }

  protected async runCheck(_context: CheckContext): Promise<RawIssue[]> {
    if (this.shouldThrow) {
      throw new Error('Checker failed intentionally');
    }
    return this.issuesToReturn;
  }
}

describe('BaseChecker', () => {
  // Mock Page
  const mockPage = {} as Page;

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
    url: 'https://example.com/products/123',
    path: '/products/123',
    pageType: 'product',
    breakpoint: 'desktop',
    viewportWidth: 1280,
    screenshot: {
      path: 'screenshots/products-123-desktop.png',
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

  let checker: ToyChecker;
  let context: CheckContext;

  beforeEach(() => {
    checker = new ToyChecker();
    context = createCheckContext(mockPage, mockEvidencePack, mockCapture);
  });

  describe('constructor', () => {
    it('sets name and version', () => {
      expect(checker.getName()).toBe('toy-checker');
      expect(checker.getVersion()).toBe('1.0.0');
    });

    it('uses custom options', () => {
      const customChecker = new ToyChecker({
        name: 'custom-checker',
        version: '2.0.0',
        defaultCategory: 'accessibility',
      });

      expect(customChecker.getName()).toBe('custom-checker');
      expect(customChecker.getVersion()).toBe('2.0.0');
    });
  });

  describe('check()', () => {
    it('returns successful result with no issues', async () => {
      checker.setIssues([]);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
      expect(result.summary.total).toBe(0);
      expect(result.checkerName).toBe('toy-checker');
    });

    it('returns issues when found', async () => {
      checker.setIssues([
        {
          ruleId: 'test-rule',
          severity: 'high',
          category: 'accessibility',
          selector: '.btn',
          message: 'Test issue found',
        },
      ]);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(1);
      expect(result.summary.high).toBe(1);
      expect(result.summary.total).toBe(1);
    });

    it('normalizes issues with stable IDs', async () => {
      checker.setIssues([
        {
          ruleId: 'contrast-check',
          severity: 'medium',
          category: 'contrast',
          selector: '.text-muted',
          message: 'Contrast too low',
        },
      ]);

      const result = await checker.check(context);
      const issue = result.issues[0];

      expect(issue.stableId).toMatch(/^t2-[a-f0-9]{16}$/);
      expect(issue.fingerprints.tier1).toMatch(/^t1-/);
      expect(issue.fingerprints.tier2).toMatch(/^t2-/);
      expect(issue.fingerprints.tier3).toMatch(/^t3-/);
      expect(issue.checkerName).toBe('toy-checker');
      expect(issue.url).toBe('https://example.com/products/123');
      expect(issue.breakpoint).toBe('desktop');
    });

    it('handles errors gracefully', async () => {
      checker.setShouldThrow(true);

      const result = await checker.check(context);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Checker failed intentionally');
      expect(result.issues).toHaveLength(0);
    });

    it('records execution timing', async () => {
      checker.setIssues([]);

      const result = await checker.check(context);

      expect(result.execution.startedAt).toBeDefined();
      expect(result.execution.completedAt).toBeDefined();
      expect(result.execution.durationMs).toBeGreaterThanOrEqual(0);
      expect(result.execution.url).toBe('https://example.com/products/123');
      expect(result.execution.breakpoint).toBe('desktop');
    });

    it('calculates summary correctly', async () => {
      checker.setIssues([
        { ruleId: 'r1', severity: 'critical', category: 'accessibility', message: 'm1' },
        { ruleId: 'r2', severity: 'high', category: 'accessibility', message: 'm2' },
        { ruleId: 'r3', severity: 'high', category: 'accessibility', message: 'm3' },
        { ruleId: 'r4', severity: 'medium', category: 'contrast', message: 'm4' },
        { ruleId: 'r5', severity: 'low', category: 'other', message: 'm5' },
        { ruleId: 'r6', severity: 'info', category: 'other', message: 'm6' },
      ]);

      const result = await checker.check(context);

      expect(result.summary.critical).toBe(1);
      expect(result.summary.high).toBe(2);
      expect(result.summary.medium).toBe(1);
      expect(result.summary.low).toBe(1);
      expect(result.summary.info).toBe(1);
      expect(result.summary.total).toBe(6);
    });

    it('preserves WCAG metadata', async () => {
      checker.setIssues([
        {
          ruleId: 'color-contrast',
          severity: 'high',
          category: 'contrast',
          message: 'Insufficient contrast',
          wcag: {
            criterion: '1.4.3',
            level: 'AA',
            principle: 'perceivable',
            tags: ['wcag2aa', 'wcag143'],
          },
        },
      ]);

      const result = await checker.check(context);
      const issue = result.issues[0];

      expect(issue.wcag).toBeDefined();
      expect(issue.wcag?.criterion).toBe('1.4.3');
      expect(issue.wcag?.level).toBe('AA');
      expect(issue.wcag?.principle).toBe('perceivable');
    });

    it('preserves fix metadata', async () => {
      checker.setIssues([
        {
          ruleId: 'missing-alt',
          severity: 'high',
          category: 'accessibility',
          message: 'Image missing alt text',
          fix: {
            suggestion: 'Add alt text to describe the image',
            effort: 'trivial',
            automated: true,
          },
        },
      ]);

      const result = await checker.check(context);
      const issue = result.issues[0];

      expect(issue.fix).toBeDefined();
      expect(issue.fix?.suggestion).toBe('Add alt text to describe the image');
      expect(issue.fix?.effort).toBe('trivial');
      expect(issue.fix?.automated).toBe(true);
    });

    it('captures HTML snippet in evidence', async () => {
      checker.setIssues([
        {
          ruleId: 'button-name',
          severity: 'high',
          category: 'accessibility',
          message: 'Button has no accessible name',
          htmlSnippet: '<button class="icon-only"></button>',
        },
      ]);

      const result = await checker.check(context);
      const issue = result.issues[0];

      expect(issue.evidence).toBeDefined();
      expect(issue.evidence?.htmlSnippet).toBe('<button class="icon-only"></button>');
    });

    it('preserves additional data in evidence', async () => {
      checker.setIssues([
        {
          ruleId: 'contrast-ratio',
          severity: 'high',
          category: 'contrast',
          message: 'Low contrast',
          // Additional data not in core fields
          foregroundColor: '#666666',
          backgroundColor: '#ffffff',
          contrastRatio: 2.5,
        },
      ]);

      const result = await checker.check(context);
      const issue = result.issues[0];

      expect(issue.evidence?.additionalData).toBeDefined();
      expect(issue.evidence?.additionalData?.foregroundColor).toBe('#666666');
      expect(issue.evidence?.additionalData?.backgroundColor).toBe('#ffffff');
      expect(issue.evidence?.additionalData?.contrastRatio).toBe(2.5);
    });
  });

  describe('createCheckContext()', () => {
    it('creates context with all required fields', () => {
      const ctx = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      expect(ctx.page).toBe(mockPage);
      expect(ctx.evidencePack).toBe(mockEvidencePack);
      expect(ctx.capture).toBe(mockCapture);
      expect(ctx.url).toBe('https://example.com/products/123');
      expect(ctx.breakpoint).toBe('desktop');
      expect(ctx.pageType).toBe('product');
    });
  });

  describe('combineCheckerResults()', () => {
    it('combines multiple checker results', () => {
      const result1: CheckerResult = {
        checkerName: 'checker-1',
        success: true,
        issues: [
          {
            stableId: 'id1',
            fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
            checkerName: 'checker-1',
            ruleId: 'rule1',
            severity: 'high',
            category: 'accessibility',
            url: 'https://example.com/',
            message: 'Issue 1',
            lastSeenAt: new Date().toISOString(),
            acknowledged: false,
          },
        ],
        summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
        execution: {
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: 100,
          url: 'https://example.com/',
        },
      };

      const result2: CheckerResult = {
        checkerName: 'checker-2',
        success: true,
        issues: [
          {
            stableId: 'id2',
            fingerprints: { tier1: 't1b', tier2: 't2b', tier3: 't3b' },
            checkerName: 'checker-2',
            ruleId: 'rule2',
            severity: 'critical',
            category: 'contrast',
            url: 'https://example.com/',
            message: 'Issue 2',
            lastSeenAt: new Date().toISOString(),
            acknowledged: false,
          },
          {
            stableId: 'id3',
            fingerprints: { tier1: 't1c', tier2: 't2c', tier3: 't3c' },
            checkerName: 'checker-2',
            ruleId: 'rule3',
            severity: 'medium',
            category: 'contrast',
            url: 'https://example.com/',
            message: 'Issue 3',
            lastSeenAt: new Date().toISOString(),
            acknowledged: false,
          },
        ],
        summary: { critical: 1, high: 0, medium: 1, low: 0, info: 0, total: 2 },
        execution: {
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: 200,
          url: 'https://example.com/',
        },
      };

      const combined = combineCheckerResults([result1, result2]);

      expect(combined.totalSummary.critical).toBe(1);
      expect(combined.totalSummary.high).toBe(1);
      expect(combined.totalSummary.medium).toBe(1);
      expect(combined.totalSummary.total).toBe(3);
      expect(combined.allIssues).toHaveLength(3);
    });

    it('handles empty results', () => {
      const combined = combineCheckerResults([]);

      expect(combined.totalSummary.total).toBe(0);
      expect(combined.allIssues).toHaveLength(0);
    });
  });

  describe('Stable ID consistency', () => {
    it('generates same stable ID for same issue across runs', async () => {
      const issue: RawIssue = {
        ruleId: 'button-name',
        severity: 'high',
        category: 'accessibility',
        selector: '.submit-btn',
        message: 'Button has no accessible name',
      };

      // Run check twice
      checker.setIssues([issue]);
      const result1 = await checker.check(context);

      checker.setIssues([issue]);
      const result2 = await checker.check(context);

      // Same stable ID
      expect(result1.issues[0].stableId).toBe(result2.issues[0].stableId);
      expect(result1.issues[0].fingerprints).toEqual(result2.issues[0].fingerprints);
    });

    it('generates different stable ID for different selectors', async () => {
      checker.setIssues([
        {
          ruleId: 'button-name',
          severity: 'high',
          category: 'accessibility',
          selector: '.submit-btn',
          message: 'Button has no accessible name',
        },
      ]);
      const result1 = await checker.check(context);

      checker.setIssues([
        {
          ruleId: 'button-name',
          severity: 'high',
          category: 'accessibility',
          selector: '.cancel-btn',
          message: 'Button has no accessible name',
        },
      ]);
      const result2 = await checker.check(context);

      // Different stable IDs at tier 2 (selector matters)
      expect(result1.issues[0].fingerprints.tier2).not.toBe(
        result2.issues[0].fingerprints.tier2
      );

      // Same at tier 1 (just checker + rule + url pattern)
      expect(result1.issues[0].fingerprints.tier1).toBe(
        result2.issues[0].fingerprints.tier1
      );
    });
  });
});
