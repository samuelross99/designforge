/**
 * DesignForge Diff Type Tests
 *
 * Tests for diff schemas and type validation.
 */

import { describe, it, expect } from 'vitest';
import {
  BoundingBoxSchema,
  ChangeTypeSchema,
  ChangedRegionSchema,
  DiffResultSchema,
  AiVerdictSchema,
  AiChangeCategorySchema,
  AiGatingDecisionSchema,
  DiffSummarySchema,
  DiffConfigSchema,
  type BoundingBox,
  type ChangeType,
  type ChangedRegion,
  type DiffResult,
  type AiVerdict,
  type AiChangeCategory,
  type AiGatingDecision,
  type DiffSummary,
  type DiffConfig,
} from '../../lib/types/diff';

describe('Diff Types', () => {
  describe('BoundingBoxSchema', () => {
    it('validates valid bounding box', () => {
      const box: BoundingBox = {
        x: 100,
        y: 200,
        width: 300,
        height: 400,
      };

      const result = BoundingBoxSchema.parse(box);
      expect(result.x).toBe(100);
      expect(result.y).toBe(200);
      expect(result.width).toBe(300);
      expect(result.height).toBe(400);
    });

    it('allows negative coordinates (for element positioning)', () => {
      // BoundingBox allows negative coords for elements partially off-screen
      const box = BoundingBoxSchema.parse({ x: -10, y: -5, width: 100, height: 100 });
      expect(box.x).toBe(-10);
      expect(box.y).toBe(-5);
    });

    it('rejects negative dimensions', () => {
      expect(() =>
        BoundingBoxSchema.parse({ x: 0, y: 0, width: -10, height: 100 })
      ).toThrow();
    });
  });

  describe('ChangeTypeSchema', () => {
    it('validates all change types', () => {
      const types: ChangeType[] = [
        'added',
        'removed',
        'modified',
        'moved',
        'resized',
        'style',
        'unknown',
      ];

      types.forEach((type) => {
        expect(ChangeTypeSchema.parse(type)).toBe(type);
      });
    });

    it('rejects invalid change type', () => {
      expect(() => ChangeTypeSchema.parse('invalid')).toThrow();
    });
  });

  describe('ChangedRegionSchema', () => {
    it('validates complete changed region', () => {
      const region: ChangedRegion = {
        bounds: { x: 10, y: 20, width: 100, height: 50 },
        changeType: 'modified',
        confidence: 0.95,
        changedPixels: 500,
        changePercent: 10.5,
        selector: '.hero-section',
        description: 'Hero image changed',
      };

      const result = ChangedRegionSchema.parse(region);
      expect(result.changeType).toBe('modified');
      expect(result.confidence).toBe(0.95);
    });

    it('validates minimal changed region', () => {
      const region = {
        bounds: { x: 0, y: 0, width: 50, height: 50 },
        changeType: 'added',
      };

      const result = ChangedRegionSchema.parse(region);
      expect(result.bounds.x).toBe(0);
      expect(result.changeType).toBe('added');
    });
  });

  describe('DiffResultSchema', () => {
    it('validates complete diff result', () => {
      const diffResult: DiffResult = {
        baselineEntryId: 'entry-123',
        currentCaptureId: 'capture-456',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
        baselinePath: 'baseline/home-desktop.png',
        currentPath: 'current/home-desktop.png',
        diffImagePath: 'diff/home-desktop-diff.png',
        score: 0.02,
        threshold: 0.01,
        exceedsThreshold: true,
        diffPixelCount: 1500,
        totalPixelCount: 1296000,
        dimensionsMatch: true,
        baselineDimensions: { width: 1440, height: 900 },
        currentDimensions: { width: 1440, height: 900 },
        changedRegions: [
          {
            bounds: { x: 100, y: 200, width: 300, height: 100 },
            changeType: 'modified',
          },
        ],
        aiTriggered: true,
        masksApplied: 2,
        maskIds: ['mask-1', 'mask-2'],
        computedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 150,
      };

      const result = DiffResultSchema.parse(diffResult);
      expect(result.score).toBe(0.02);
      expect(result.exceedsThreshold).toBe(true);
      expect(result.aiTriggered).toBe(true);
      expect(result.changedRegions).toHaveLength(1);
    });

    it('validates minimal diff result', () => {
      const diffResult = {
        url: 'http://localhost:3000/',
        breakpoint: 'mobile',
        baselinePath: 'baseline/home-mobile.png',
        currentPath: 'current/home-mobile.png',
        score: 0,
        threshold: 0.01,
        exceedsThreshold: false,
        diffPixelCount: 0,
        totalPixelCount: 375000,
        dimensionsMatch: true,
        baselineDimensions: { width: 375, height: 1000 },
        currentDimensions: { width: 375, height: 1000 },
        computedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 100,
      };

      const result = DiffResultSchema.parse(diffResult);
      expect(result.score).toBe(0);
      expect(result.exceedsThreshold).toBe(false);
      expect(result.aiTriggered).toBe(false);
      expect(result.changedRegions).toEqual([]);
    });

    it('validates score boundaries', () => {
      const base = {
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        baselinePath: 'a.png',
        currentPath: 'b.png',
        threshold: 0.5,
        exceedsThreshold: false,
        diffPixelCount: 0,
        totalPixelCount: 1000,
        dimensionsMatch: true,
        baselineDimensions: { width: 100, height: 100 },
        currentDimensions: { width: 100, height: 100 },
        computedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 10,
      };

      // Score 0 (identical)
      expect(DiffResultSchema.parse({ ...base, score: 0 }).score).toBe(0);
      // Score 1 (completely different)
      expect(DiffResultSchema.parse({ ...base, score: 1 }).score).toBe(1);
      // Score in between
      expect(DiffResultSchema.parse({ ...base, score: 0.5 }).score).toBe(0.5);
    });
  });

  describe('AiGatingDecisionSchema', () => {
    it('validates complete AI decision', () => {
      const decision: AiGatingDecision = {
        verdict: 'acceptable',
        confidence: 0.92,
        category: 'style',
        reasoning:
          'The change appears to be an intentional style update to the button hover state.',
        isIntentional: true,
        isRegression: false,
        isFlaky: false,
        suggestedAction: 'Update baseline to reflect new button styles.',
        relatedIssues: ['DESIGN-123'],
        model: 'claude-3-opus',
        analyzedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 2500,
      };

      const result = AiGatingDecisionSchema.parse(decision);
      expect(result.verdict).toBe('acceptable');
      expect(result.confidence).toBe(0.92);
      expect(result.category).toBe('style');
      expect(result.isIntentional).toBe(true);
    });

    it('validates all verdict types', () => {
      const verdicts: AiVerdict[] = [
        'acceptable',
        'review_required',
        'reject',
        'inconclusive',
      ];

      verdicts.forEach((verdict) => {
        expect(AiVerdictSchema.parse(verdict)).toBe(verdict);
      });
    });

    it('validates all change categories', () => {
      const categories: AiChangeCategory[] = [
        'content',
        'layout',
        'style',
        'animation',
        'responsive',
        'data',
        'rendering',
        'intentional',
        'regression',
        'flaky',
        'unknown',
      ];

      categories.forEach((category) => {
        expect(AiChangeCategorySchema.parse(category)).toBe(category);
      });
    });

    it('validates minimal AI decision', () => {
      const decision = {
        verdict: 'review_required',
        confidence: 0.6,
        category: 'unknown',
        reasoning: 'Unable to determine if change is intentional.',
        analyzedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 1000,
      };

      const result = AiGatingDecisionSchema.parse(decision);
      expect(result.verdict).toBe('review_required');
    });
  });

  describe('DiffSummarySchema', () => {
    it('validates complete diff summary', () => {
      const summary: DiffSummary = {
        totalComparisons: 10,
        passed: 7,
        failed: 3,
        aiTriggered: 2,
        aiVerdicts: {
          acceptable: 1,
          reviewRequired: 1,
          reject: 0,
          inconclusive: 0,
        },
        averageScore: 0.015,
        maxScore: 0.08,
        worstOffenders: [
          { url: 'http://localhost:3000/about', breakpoint: 'mobile', score: 0.08 },
          { url: 'http://localhost:3000/contact', breakpoint: 'tablet', score: 0.05 },
        ],
      };

      const result = DiffSummarySchema.parse(summary);
      expect(result.totalComparisons).toBe(10);
      expect(result.passed).toBe(7);
      expect(result.failed).toBe(3);
      expect(result.worstOffenders).toHaveLength(2);
    });
  });

  describe('DiffConfigSchema', () => {
    it('validates custom config', () => {
      const config: DiffConfig = {
        threshold: 0.02,
        aiTriggerThreshold: 0.01,
        generateDiffImage: true,
        diffColor: [255, 0, 0],
        alphaThreshold: 0.2,
        includeAntiAlias: true,
        detectRegions: true,
        minRegionSize: 50,
      };

      const result = DiffConfigSchema.parse(config);
      expect(result.threshold).toBe(0.02);
      expect(result.diffColor).toEqual([255, 0, 0]);
    });

    it('applies defaults for empty config', () => {
      const result = DiffConfigSchema.parse({});
      expect(result.threshold).toBe(0.01);
      expect(result.aiTriggerThreshold).toBe(0.005);
      expect(result.generateDiffImage).toBe(true);
      expect(result.diffColor).toEqual([255, 0, 255]);
      expect(result.alphaThreshold).toBe(0.1);
      expect(result.includeAntiAlias).toBe(false);
      expect(result.detectRegions).toBe(true);
      expect(result.minRegionSize).toBe(100);
    });
  });
});
