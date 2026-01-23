/**
 * DesignForge AI Gating Tests
 */

import { describe, it, expect } from 'vitest';
import {
  shouldTriggerAI,
  evaluateGatingBatch,
  getGatingSummary,
  createGatingEvaluator,
  type GatingContext,
  type GatingConfig,
  type GatingDecision,
} from '../../lib/diff/ai-gating';
import type { DiffResult, ChangedRegion } from '../../lib/types/diff';

describe('AI Gating', () => {
  const createDiffResult = (overrides: Partial<DiffResult> = {}): DiffResult => ({
    url: 'https://example.com/',
    breakpoint: 'desktop',
    baselinePath: '/baseline/screenshot.png',
    currentPath: '/current/screenshot.png',
    score: 0.02, // 2% diff
    threshold: 0.01,
    exceedsThreshold: true,
    diffPixelCount: 2000,
    totalPixelCount: 100000,
    dimensionsMatch: true,
    baselineDimensions: { width: 1920, height: 1080 },
    currentDimensions: { width: 1920, height: 1080 },
    changedRegions: [],
    aiTriggered: false,
    masksApplied: 0,
    maskIds: [],
    computedAt: new Date().toISOString(),
    durationMs: 150,
    ...overrides,
  });

  const createChangedRegion = (overrides: Partial<ChangedRegion> = {}): ChangedRegion => ({
    bounds: { x: 100, y: 200, width: 300, height: 100 },
    changeType: 'modified',
    confidence: 0.8,
    changedPixels: 5000,
    changePercent: 50,
    ...overrides,
  });

  describe('shouldTriggerAI', () => {
    describe('score threshold rule', () => {
      it('triggers when diff score exceeds threshold', () => {
        const diffResult = createDiffResult({ score: 0.02 }); // 2%
        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'SCORE_EXCEEDS_THRESHOLD')).toBe(true);
      });

      it('does not trigger when score is below threshold', () => {
        const diffResult = createDiffResult({ score: 0.005 }); // 0.5%
        const result = shouldTriggerAI(diffResult);

        expect(result.reasons.some((r) => r.code === 'SCORE_EXCEEDS_THRESHOLD')).toBe(false);
      });

      it('uses lower threshold for critical pages', () => {
        const diffResult = createDiffResult({ score: 0.008 }); // 0.8%
        const context: GatingContext = { isCriticalPage: true };

        const result = shouldTriggerAI(diffResult, context);

        // Should trigger because 0.8% > 0.5% critical threshold
        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'SCORE_EXCEEDS_THRESHOLD')).toBe(true);
      });

      it('respects custom threshold', () => {
        const diffResult = createDiffResult({ score: 0.03 }); // 3%
        const config: GatingConfig = { diffScoreThreshold: 0.05 }; // 5%

        const result = shouldTriggerAI(diffResult, {}, config);

        expect(result.reasons.some((r) => r.code === 'SCORE_EXCEEDS_THRESHOLD')).toBe(false);
      });
    });

    describe('critical page type rule', () => {
      it('identifies critical page types', () => {
        const diffResult = createDiffResult({ score: 0.005 }); // Below threshold
        const context: GatingContext = { pageType: 'checkout' };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'CRITICAL_PAGE_TYPE')).toBe(true);
      });

      it('does not flag non-critical page types', () => {
        const diffResult = createDiffResult({ score: 0.005 });
        const context: GatingContext = { pageType: 'content' };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.reasons.some((r) => r.code === 'CRITICAL_PAGE_TYPE')).toBe(false);
      });

      it('respects custom critical page types', () => {
        const diffResult = createDiffResult({ score: 0.005 });
        const context: GatingContext = { pageType: 'product' };
        const config: GatingConfig = { criticalPageTypes: ['product', 'listing'] };

        const result = shouldTriggerAI(diffResult, context, config);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'CRITICAL_PAGE_TYPE')).toBe(true);
      });
    });

    describe('deterministic blockers rule', () => {
      it('triggers for deterministic blockers', () => {
        const diffResult = createDiffResult({ score: 0.005 });
        const context: GatingContext = {
          hasDeterministicBlockers: true,
          blockers: ['console-error', 'broken-image'],
        };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'DETERMINISTIC_BLOCKERS')).toBe(true);
        expect(result.priority).toBe('critical');
      });

      it('does not trigger without blockers', () => {
        const diffResult = createDiffResult({ score: 0.005 });
        const context: GatingContext = { hasDeterministicBlockers: false };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.reasons.some((r) => r.code === 'DETERMINISTIC_BLOCKERS')).toBe(false);
      });
    });

    describe('critical selector rule', () => {
      it('triggers when critical selectors are affected', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ selector: '.cta-button' }),
            createChangedRegion({ selector: '.hero-title' }),
          ],
        });
        const context: GatingContext = {
          criticalSelectors: ['.cta-button', '.checkout-form'],
        };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'CRITICAL_SELECTOR_CHANGED')).toBe(true);
      });

      it('does not trigger for non-critical selectors', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ selector: '.footer-link' }),
          ],
        });
        const context: GatingContext = {
          criticalSelectors: ['.cta-button'],
        };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.reasons.some((r) => r.code === 'CRITICAL_SELECTOR_CHANGED')).toBe(false);
      });
    });

    describe('significant change types rule', () => {
      it('triggers for removed elements', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'removed' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'SIGNIFICANT_CHANGE_TYPES')).toBe(true);
        expect(result.priority).toBe('high');
      });

      it('triggers for moved elements', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'moved' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'SIGNIFICANT_CHANGE_TYPES')).toBe(true);
      });

      it('does not trigger for modified elements alone', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'modified' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.reasons.some((r) => r.code === 'SIGNIFICANT_CHANGE_TYPES')).toBe(false);
      });

      it('respects custom significant change types', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'style' }),
          ],
        });
        const config: GatingConfig = { alwaysTriggerChangeTypes: ['style'] };

        const result = shouldTriggerAI(diffResult, {}, config);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'SIGNIFICANT_CHANGE_TYPES')).toBe(true);
      });
    });

    describe('multiple regions rule', () => {
      it('triggers for many changed regions', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'modified' }),
            createChangedRegion({ changeType: 'modified' }),
            createChangedRegion({ changeType: 'modified' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'MULTIPLE_REGIONS')).toBe(true);
      });

      it('does not trigger for few regions', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'modified' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.reasons.some((r) => r.code === 'MULTIPLE_REGIONS')).toBe(false);
      });

      it('respects custom region threshold', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          changedRegions: [
            createChangedRegion({ changeType: 'modified' }),
            createChangedRegion({ changeType: 'modified' }),
          ],
        });
        const config: GatingConfig = { minRegionsForAI: 2 };

        const result = shouldTriggerAI(diffResult, {}, config);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'MULTIPLE_REGIONS')).toBe(true);
      });
    });

    describe('dimension mismatch rule', () => {
      it('triggers for dimension mismatch', () => {
        const diffResult = createDiffResult({
          score: 0.005,
          dimensionsMatch: false,
          currentDimensions: { width: 1920, height: 1200 },
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'DIMENSION_MISMATCH')).toBe(true);
        expect(result.priority).toBe('high');
      });
    });

    describe('identical images', () => {
      it('skips AI for identical images by default', () => {
        const diffResult = createDiffResult({ score: 0 });

        const result = shouldTriggerAI(diffResult);

        expect(result.shouldTrigger).toBe(false);
        expect(result.summary).toContain('identical');
      });

      it('can be configured to not skip identical', () => {
        const diffResult = createDiffResult({ score: 0 });
        const config: GatingConfig = { skipForIdentical: false };
        const context: GatingContext = { pageType: 'checkout' };

        const result = shouldTriggerAI(diffResult, context, config);

        // Should trigger because checkout is critical
        expect(result.shouldTrigger).toBe(true);
      });
    });

    describe('audit mode', () => {
      it('triggers AI for any non-zero diff in audit mode', () => {
        const diffResult = createDiffResult({ score: 0.001 }); // Very small diff
        const context: GatingContext = { isAuditMode: true };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.shouldTrigger).toBe(true);
        expect(result.reasons.some((r) => r.code === 'AUDIT_MODE')).toBe(true);
      });

      it('does not trigger for zero diff even in audit mode', () => {
        const diffResult = createDiffResult({ score: 0 });
        const context: GatingContext = { isAuditMode: true };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.shouldTrigger).toBe(false);
      });
    });

    describe('priority determination', () => {
      it('assigns critical priority for deterministic blockers', () => {
        const diffResult = createDiffResult({ score: 0.02 });
        const context: GatingContext = {
          hasDeterministicBlockers: true,
          blockers: ['error'],
        };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.priority).toBe('critical');
      });

      it('assigns high priority for critical page with threshold exceeded', () => {
        const diffResult = createDiffResult({ score: 0.02 });
        const context: GatingContext = { pageType: 'checkout' };

        const result = shouldTriggerAI(diffResult, context);

        expect(result.priority).toBe('high');
      });

      it('assigns medium priority for threshold exceeded alone', () => {
        const diffResult = createDiffResult({ score: 0.02 });

        const result = shouldTriggerAI(diffResult);

        expect(result.priority).toBe('medium');
      });

      it('assigns low priority when no trigger', () => {
        const diffResult = createDiffResult({ score: 0.005 });

        const result = shouldTriggerAI(diffResult);

        expect(result.priority).toBe('low');
      });
    });

    describe('summary generation', () => {
      it('generates summary for single reason', () => {
        const diffResult = createDiffResult({ score: 0.02 });

        const result = shouldTriggerAI(diffResult);

        expect(result.summary).toContain('AI analysis triggered');
        expect(result.summary).toContain('exceeds threshold');
      });

      it('generates summary for multiple reasons', () => {
        const diffResult = createDiffResult({
          score: 0.02,
          changedRegions: [
            createChangedRegion({ changeType: 'removed' }),
          ],
        });

        const result = shouldTriggerAI(diffResult);

        expect(result.summary).toContain('2 reasons');
      });

      it('generates summary for no trigger', () => {
        const diffResult = createDiffResult({ score: 0.005 });

        const result = shouldTriggerAI(diffResult);

        expect(result.summary).toContain('not triggered');
      });
    });
  });

  describe('evaluateGatingBatch', () => {
    it('evaluates multiple diff results', () => {
      const results = [
        createDiffResult({ url: 'https://example.com/', score: 0.02 }),
        createDiffResult({ url: 'https://example.com/about', score: 0.005 }),
      ];

      const decisions = evaluateGatingBatch(results);

      expect(decisions.size).toBe(2);
      expect(decisions.get('https://example.com/:desktop')?.shouldTrigger).toBe(true);
      expect(decisions.get('https://example.com/about:desktop')?.shouldTrigger).toBe(false);
    });

    it('applies context to all results', () => {
      const results = [
        createDiffResult({ url: 'https://example.com/', score: 0.005 }),
        createDiffResult({ url: 'https://example.com/checkout', score: 0.005 }),
      ];
      const context: GatingContext = { pageType: 'checkout' };

      const decisions = evaluateGatingBatch(results, context);

      // Both should trigger because checkout is critical
      for (const decision of decisions.values()) {
        expect(decision.shouldTrigger).toBe(true);
      }
    });
  });

  describe('getGatingSummary', () => {
    it('calculates summary statistics', () => {
      const decisions = new Map<string, GatingDecision>([
        ['page1:desktop', {
          shouldTrigger: true,
          reasons: [{ code: 'SCORE_EXCEEDS_THRESHOLD', message: 'test' }],
          priority: 'medium',
          summary: 'test',
        }],
        ['page2:desktop', {
          shouldTrigger: true,
          reasons: [
            { code: 'SCORE_EXCEEDS_THRESHOLD', message: 'test' },
            { code: 'CRITICAL_PAGE_TYPE', message: 'test' },
          ],
          priority: 'high',
          summary: 'test',
        }],
        ['page3:desktop', {
          shouldTrigger: false,
          reasons: [],
          priority: 'low',
          summary: 'test',
        }],
      ]);

      const summary = getGatingSummary(decisions);

      expect(summary.total).toBe(3);
      expect(summary.triggered).toBe(2);
      expect(summary.skipped).toBe(1);
      expect(summary.byPriority.high).toBe(1);
      expect(summary.byPriority.medium).toBe(1);
      expect(summary.topReasons[0]).toEqual({ code: 'SCORE_EXCEEDS_THRESHOLD', count: 2 });
    });
  });

  describe('createGatingEvaluator', () => {
    it('creates bound evaluator', () => {
      const context: GatingContext = { pageType: 'checkout' };
      const config: GatingConfig = { diffScoreThreshold: 0.05 };

      const evaluator = createGatingEvaluator(context, config);

      expect(evaluator.getContext()).toEqual(context);
      expect(evaluator.getConfig()).toEqual(config);
    });

    it('evaluates with bound context and config', () => {
      const context: GatingContext = { pageType: 'checkout' };
      const evaluator = createGatingEvaluator(context);

      const diffResult = createDiffResult({ score: 0.005 });
      const result = evaluator.evaluate(diffResult);

      // Should trigger because checkout is critical
      expect(result.shouldTrigger).toBe(true);
    });

    it('evaluates batch with bound context', () => {
      const evaluator = createGatingEvaluator({ pageType: 'checkout' });
      const results = [
        createDiffResult({ url: 'https://example.com/', score: 0.005 }),
      ];

      const decisions = evaluator.evaluateBatch(results);

      expect(decisions.get('https://example.com/:desktop')?.shouldTrigger).toBe(true);
    });
  });
});
