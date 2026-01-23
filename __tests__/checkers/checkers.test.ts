/**
 * DesignForge Checker Types Tests
 */

import { describe, it, expect } from 'vitest';
import {
  DetectedIssueSchema,
  CheckerResultSchema,
  WCAGMetadataSchema,
  FixMetadataSchema,
  IssueEvidenceSchema,
  TieredFingerprintSchema,
  AcceptedIssueSchema,
  CaptureCheckResultSchema,
  type DetectedIssue,
  type CheckerResult,
  type WCAGMetadata,
  type FixMetadata,
} from '../../lib/types/checkers';

describe('Checker Types', () => {
  describe('WCAGMetadataSchema', () => {
    it('validates complete WCAG metadata', () => {
      const wcag: WCAGMetadata = {
        criterion: '1.4.3',
        level: 'AA',
        principle: 'perceivable',
        name: 'Contrast (Minimum)',
        tags: ['wcag2aa', 'wcag143'],
      };

      const result = WCAGMetadataSchema.parse(wcag);
      expect(result.criterion).toBe('1.4.3');
      expect(result.level).toBe('AA');
      expect(result.principle).toBe('perceivable');
    });

    it('applies default empty tags array', () => {
      const wcag = {
        criterion: '2.4.1',
        level: 'A',
        principle: 'operable',
      };

      const result = WCAGMetadataSchema.parse(wcag);
      expect(result.tags).toEqual([]);
    });
  });

  describe('FixMetadataSchema', () => {
    it('validates complete fix metadata', () => {
      const fix: FixMetadata = {
        suggestion: 'Add alt text to the image',
        effort: 'trivial',
        automated: true,
        codeSnippet: '<img src="..." alt="Description">',
        documentationUrl: 'https://www.w3.org/WAI/tutorials/images/',
      };

      const result = FixMetadataSchema.parse(fix);
      expect(result.suggestion).toBe('Add alt text to the image');
      expect(result.automated).toBe(true);
    });

    it('applies default automated=false', () => {
      const fix = {
        suggestion: 'Increase contrast ratio',
      };

      const result = FixMetadataSchema.parse(fix);
      expect(result.automated).toBe(false);
    });
  });

  describe('IssueEvidenceSchema', () => {
    it('validates evidence with HTML snippet', () => {
      const evidence = {
        htmlSnippet: '<button class="btn"></button>',
        computedStyles: {
          color: 'rgb(128, 128, 128)',
          backgroundColor: 'rgb(255, 255, 255)',
        },
      };

      const result = IssueEvidenceSchema.parse(evidence);
      expect(result.htmlSnippet).toBe('<button class="btn"></button>');
      expect(result.computedStyles?.color).toBe('rgb(128, 128, 128)');
    });

    it('validates evidence with screenshot reference', () => {
      const evidence = {
        screenshotPath: 'artifacts/runs/pack-123/home-desktop.png',
        screenshotBounds: { x: 100, y: 200, width: 50, height: 30 },
      };

      const result = IssueEvidenceSchema.parse(evidence);
      expect(result.screenshotPath).toBeDefined();
      expect(result.screenshotBounds?.x).toBe(100);
    });
  });

  describe('TieredFingerprintSchema', () => {
    it('validates tiered fingerprints', () => {
      const fingerprints = {
        tier1: 'axe-contrast-/products/*',
        tier2: 'axe-contrast-.btn-primary-desktop',
        tier3: 'axe-contrast-.btn-primary-desktop-100-200-50-30',
      };

      const result = TieredFingerprintSchema.parse(fingerprints);
      expect(result.tier1).toBe('axe-contrast-/products/*');
      expect(result.tier2).toBe('axe-contrast-.btn-primary-desktop');
      expect(result.tier3).toBe('axe-contrast-.btn-primary-desktop-100-200-50-30');
    });
  });

  describe('DetectedIssueSchema', () => {
    const validIssue: DetectedIssue = {
      stableId: 'issue-abc123',
      fingerprints: {
        tier1: 'axe-color-contrast-/products/*',
        tier2: 'axe-color-contrast-.btn-primary-desktop',
        tier3: 'axe-color-contrast-.btn-primary-desktop-hash123',
      },
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      selector: '.btn-primary',
      url: 'http://localhost:3000/products/123',
      urlPattern: '/products/*',
      breakpoint: 'desktop',
      pageType: 'product',
      message: 'Element has insufficient color contrast of 2.5:1',
      help: 'Ensure the contrast between foreground and background meets WCAG 2 AA',
      helpUrl: 'https://dequeuniversity.com/rules/axe/4.4/color-contrast',
      evidence: {
        htmlSnippet: '<button class="btn-primary">Buy Now</button>',
        computedStyles: {
          color: 'rgb(150, 150, 150)',
          backgroundColor: 'rgb(255, 255, 255)',
        },
      },
      wcag: {
        criterion: '1.4.3',
        level: 'AA',
        principle: 'perceivable',
        tags: ['wcag2aa', 'wcag143'],
      },
      fix: {
        suggestion: 'Change the button text color to a darker shade',
        effort: 'trivial',
        automated: false,
      },
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    };

    it('validates a complete detected issue', () => {
      const result = DetectedIssueSchema.parse(validIssue);
      expect(result.stableId).toBe('issue-abc123');
      expect(result.checkerName).toBe('axe');
      expect(result.ruleId).toBe('color-contrast');
      expect(result.severity).toBe('high');
    });

    it('applies default acknowledged=false', () => {
      const issue = { ...validIssue };
      delete (issue as Partial<DetectedIssue>).acknowledged;

      const result = DetectedIssueSchema.parse(issue);
      expect(result.acknowledged).toBe(false);
    });

    it('validates issue without optional fields', () => {
      const minimalIssue = {
        stableId: 'issue-min',
        fingerprints: {
          tier1: 'checker-rule-/*',
          tier2: 'checker-rule-selector',
          tier3: 'checker-rule-selector-hash',
        },
        checkerName: 'test-checker',
        ruleId: 'test-rule',
        severity: 'medium',
        category: 'other',
        url: 'http://localhost:3000/',
        message: 'Test issue',
        lastSeenAt: new Date().toISOString(),
      };

      const result = DetectedIssueSchema.parse(minimalIssue);
      expect(result.stableId).toBe('issue-min');
      expect(result.wcag).toBeUndefined();
      expect(result.fix).toBeUndefined();
    });
  });

  describe('CheckerResultSchema', () => {
    const validResult: CheckerResult = {
      checkerName: 'axe',
      checkerVersion: '4.7.0',
      success: true,
      issues: [],
      summary: {
        critical: 0,
        high: 1,
        medium: 2,
        low: 3,
        info: 5,
        total: 11,
      },
      execution: {
        startedAt: '2024-01-01T00:00:00.000Z',
        completedAt: '2024-01-01T00:00:02.500Z',
        durationMs: 2500,
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
      },
    };

    it('validates a successful checker result', () => {
      const result = CheckerResultSchema.parse(validResult);
      expect(result.checkerName).toBe('axe');
      expect(result.success).toBe(true);
      expect(result.summary.total).toBe(11);
    });

    it('validates a failed checker result', () => {
      const failedResult = {
        ...validResult,
        success: false,
        error: 'Checker timed out after 30s',
        issues: [],
      };

      const result = CheckerResultSchema.parse(failedResult);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Checker timed out after 30s');
    });

    it('applies default empty issues array', () => {
      const resultWithoutIssues = { ...validResult };
      delete (resultWithoutIssues as Partial<CheckerResult>).issues;

      const result = CheckerResultSchema.parse(resultWithoutIssues);
      expect(result.issues).toEqual([]);
    });
  });

  describe('CaptureCheckResultSchema', () => {
    it('validates aggregate capture check result', () => {
      const captureResult = {
        captureId: 'capture-home-desktop',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
        checkerResults: [],
        totalSummary: {
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          info: 0,
          total: 0,
        },
        checkedAt: new Date().toISOString(),
      };

      const result = CaptureCheckResultSchema.parse(captureResult);
      expect(result.captureId).toBe('capture-home-desktop');
      expect(result.breakpoint).toBe('desktop');
    });
  });

  describe('AcceptedIssueSchema', () => {
    it('validates accepted issue tracking', () => {
      const accepted = {
        matchTier: 'tier2',
        fingerprint: 'axe-color-contrast-.legacy-button-desktop',
        reason: 'Legacy component, will be redesigned in Q2',
        acceptedBy: 'john@example.com',
        acceptedAt: '2024-01-15T10:30:00.000Z',
        expiresAt: '2024-06-30T23:59:59.000Z',
      };

      const result = AcceptedIssueSchema.parse(accepted);
      expect(result.matchTier).toBe('tier2');
      expect(result.fingerprint).toBe('axe-color-contrast-.legacy-button-desktop');
    });

    it('allows accepted issue without expiration', () => {
      const accepted = {
        matchTier: 'tier1',
        fingerprint: 'manual-third-party-widget-/*',
        reason: 'Third-party widget, cannot be modified',
        acceptedBy: 'jane@example.com',
        acceptedAt: '2024-01-20T14:00:00.000Z',
      };

      const result = AcceptedIssueSchema.parse(accepted);
      expect(result.expiresAt).toBeUndefined();
    });
  });

  describe('Issue categories', () => {
    it('covers all expected categories', () => {
      const categories = [
        'accessibility',
        'contrast',
        'typography',
        'spacing',
        'responsive',
        'performance',
        'seo',
        'security',
        'best-practice',
        'visual',
        'interaction',
        'content',
        'other',
      ];

      categories.forEach((category) => {
        const issue = {
          stableId: 'test',
          fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
          checkerName: 'test',
          ruleId: 'test',
          severity: 'low',
          category,
          url: 'http://localhost:3000/',
          message: 'Test',
          lastSeenAt: new Date().toISOString(),
        };

        const result = DetectedIssueSchema.parse(issue);
        expect(result.category).toBe(category);
      });
    });
  });

  describe('Severity levels', () => {
    it('accepts all severity levels', () => {
      const severities = ['critical', 'high', 'medium', 'low', 'info'];

      severities.forEach((severity) => {
        const issue = {
          stableId: 'test',
          fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
          checkerName: 'test',
          ruleId: 'test',
          severity,
          category: 'other',
          url: 'http://localhost:3000/',
          message: 'Test',
          lastSeenAt: new Date().toISOString(),
        };

        const result = DetectedIssueSchema.parse(issue);
        expect(result.severity).toBe(severity);
      });
    });
  });
});
