/**
 * Tests for Lighthouse Verification Runner
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  lighthouseRunner,
  registerLighthouseRunner,
  createLighthouseTestConfig,
  scoresPassThresholds,
  getFailingCategories,
  formatScores,
  LIGHTHOUSE_DEFAULTS,
  type LighthouseScores,
} from '../../../lib/verification/runners/lighthouse-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Mocks
// =============================================================================

// Create mock result factory
function createMockLighthouseResult(scores: {
  performance?: number;
  accessibility?: number;
  bestPractices?: number;
  seo?: number;
} = {}) {
  return {
    lhr: {
      categories: {
        performance: { score: scores.performance ?? 0.9, id: 'performance', title: 'Performance', auditRefs: [] },
        accessibility: { score: scores.accessibility ?? 0.95, id: 'accessibility', title: 'Accessibility', auditRefs: [] },
        'best-practices': { score: scores.bestPractices ?? 0.85, id: 'best-practices', title: 'Best Practices', auditRefs: [] },
        seo: { score: scores.seo ?? 0.92, id: 'seo', title: 'SEO', auditRefs: [] },
      },
      audits: { 'first-contentful-paint': {}, 'speed-index': {} },
      fetchTime: '2026-01-09T00:00:00.000Z',
      finalDisplayedUrl: 'http://localhost:3000/',
    },
    report: ['{"json": "report"}', '<html>report</html>'],
    artifacts: {},
  };
}

const mockLighthouse = vi.fn().mockResolvedValue(createMockLighthouseResult());

vi.mock('lighthouse', () => ({
  default: mockLighthouse,
}));

// Mock chrome-launcher module
const mockChromeKill = vi.fn().mockResolvedValue(undefined);
vi.mock('chrome-launcher', () => ({
  launch: vi.fn().mockResolvedValue({
    port: 9222,
    kill: mockChromeKill,
  }),
}));

// =============================================================================
// Test Helpers
// =============================================================================

function createMockPage(): Page {
  return {
    url: vi.fn().mockReturnValue('http://localhost:3000/'),
    waitForTimeout: vi.fn().mockResolvedValue(undefined),
  } as unknown as Page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-lighthouse-1',
    name: 'Lighthouse Test',
    type: 'lighthouse-score',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 60000,
    skip: false,
    ...overrides,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Lighthouse Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChromeKill.mockReset();
    mockLighthouse.mockResolvedValue(createMockLighthouseResult());
  });

  describe('scoresPassThresholds', () => {
    it('should return true when all scores pass', () => {
      const scores: LighthouseScores = {
        performance: 90,
        accessibility: 95,
        bestPractices: 85,
        seo: 92,
      };
      const thresholds: LighthouseScores = {
        performance: 50,
        accessibility: 90,
        bestPractices: 80,
        seo: 80,
      };

      expect(scoresPassThresholds(scores, thresholds)).toBe(true);
    });

    it('should return false when any score fails', () => {
      const scores: LighthouseScores = {
        performance: 45,
        accessibility: 95,
        bestPractices: 85,
        seo: 92,
      };
      const thresholds: LighthouseScores = {
        performance: 50,
        accessibility: 90,
        bestPractices: 80,
        seo: 80,
      };

      expect(scoresPassThresholds(scores, thresholds)).toBe(false);
    });

    it('should handle partial scores', () => {
      const scores: LighthouseScores = {
        performance: 90,
      };
      const thresholds: LighthouseScores = {
        performance: 50,
        accessibility: 90,
      };

      // Only performance is checked since only it exists in scores
      expect(scoresPassThresholds(scores, thresholds)).toBe(true);
    });
  });

  describe('getFailingCategories', () => {
    it('should return empty array when all pass', () => {
      const scores: LighthouseScores = {
        performance: 90,
        accessibility: 95,
      };
      const thresholds: LighthouseScores = {
        performance: 50,
        accessibility: 90,
      };

      expect(getFailingCategories(scores, thresholds)).toEqual([]);
    });

    it('should return failing categories', () => {
      const scores: LighthouseScores = {
        performance: 45,
        accessibility: 85,
        bestPractices: 90,
      };
      const thresholds: LighthouseScores = {
        performance: 50,
        accessibility: 90,
        bestPractices: 80,
      };

      const failing = getFailingCategories(scores, thresholds);

      expect(failing).toHaveLength(2);
      expect(failing).toContainEqual({ category: 'performance', score: 45, threshold: 50 });
      expect(failing).toContainEqual({ category: 'accessibility', score: 85, threshold: 90 });
    });
  });

  describe('formatScores', () => {
    it('should format all scores', () => {
      const scores: LighthouseScores = {
        performance: 90,
        accessibility: 95,
        bestPractices: 85,
        seo: 92,
      };

      const formatted = formatScores(scores);

      expect(formatted).toContain('Performance: 90');
      expect(formatted).toContain('Accessibility: 95');
      expect(formatted).toContain('Best Practices: 85');
      expect(formatted).toContain('SEO: 92');
    });

    it('should handle partial scores', () => {
      const scores: LighthouseScores = {
        performance: 90,
      };

      const formatted = formatScores(scores);

      expect(formatted).toBe('Performance: 90');
    });

    it('should include PWA when present', () => {
      const scores: LighthouseScores = {
        pwa: 80,
      };

      const formatted = formatScores(scores);

      expect(formatted).toBe('PWA: 80');
    });
  });

  describe('lighthouseRunner', () => {
    it('should pass when all scores meet thresholds', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          thresholds: {
            performance: 50,
            accessibility: 90,
            bestPractices: 80,
            seo: 80,
          },
        },
      });

      const result = await lighthouseRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.performance).toBe(90);
      expect(result.evidence?.measurements?.accessibility).toBe(95);
    });

    it('should fail when scores are below thresholds', async () => {
      mockLighthouse.mockResolvedValue(createMockLighthouseResult({
        performance: 0.4,
        accessibility: 0.85,
        bestPractices: 0.75,
        seo: 0.7,
      }));

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          thresholds: {
            performance: 50,
            accessibility: 90,
            bestPractices: 80,
            seo: 80,
          },
        },
      });

      const result = await lighthouseRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('performance');
      expect(result.failureMessage).toContain('40');
      expect(result.failureMessage).toContain('50');
    });

    it('should include scores in evidence', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await lighthouseRunner(test, page);

      expect(result.evidence?.measurements?.performance).toBe(90);
      expect(result.evidence?.measurements?.accessibility).toBe(95);
      expect(result.evidence?.measurements?.bestPractices).toBe(85);
      expect(result.evidence?.measurements?.seo).toBe(92);
    });

    it('should kill Chrome after running', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest();

      await lighthouseRunner(test, page);

      expect(mockChromeKill).toHaveBeenCalled();
    });

    it('should wait before running when configured', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          waitBeforeMs: 1000,
        },
      });

      await lighthouseRunner(test, page);

      expect(page.waitForTimeout).toHaveBeenCalledWith(1000);
    });

    it('should handle Lighthouse errors gracefully', async () => {
      mockLighthouse.mockRejectedValue(new Error('Chrome connection failed'));

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await lighthouseRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Chrome connection failed');
    });

    it('should handle missing Lighthouse results', async () => {
      mockLighthouse.mockResolvedValue(undefined);

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await lighthouseRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toContain('failed to produce results');
    });

    it('should use default thresholds when not provided', async () => {
      mockLighthouse.mockResolvedValue(createMockLighthouseResult({
        performance: 0.49, // Below default 50
        accessibility: 0.95,
        bestPractices: 0.85,
        seo: 0.85,
      }));

      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await lighthouseRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('performance');
    });

    it('should respect category selection', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          categories: ['performance', 'accessibility'],
          thresholds: {
            performance: 50,
            accessibility: 90,
          },
        },
      });

      await lighthouseRunner(test, page);

      expect(mockLighthouse).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          onlyCategories: ['performance', 'accessibility'],
        })
      );
    });
  });

  describe('registerLighthouseRunner', () => {
    it('should register the lighthouse runner', () => {
      // Runner is auto-registered on import
      expect(hasRunner('lighthouse-score')).toBe(true);
      expect(getRunner('lighthouse-score')).toBe(lighthouseRunner);
    });
  });

  describe('createLighthouseTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createLighthouseTestConfig();

      expect(config.thresholds?.performance).toBe(LIGHTHOUSE_DEFAULTS.PERFORMANCE_THRESHOLD);
      expect(config.thresholds?.accessibility).toBe(LIGHTHOUSE_DEFAULTS.ACCESSIBILITY_THRESHOLD);
      expect(config.thresholds?.bestPractices).toBe(LIGHTHOUSE_DEFAULTS.BEST_PRACTICES_THRESHOLD);
      expect(config.thresholds?.seo).toBe(LIGHTHOUSE_DEFAULTS.SEO_THRESHOLD);
      expect(config.mobile).toBe(false);
      expect(config.cpuThrottle).toBe(LIGHTHOUSE_DEFAULTS.CPU_THROTTLE);
      expect(config.networkThrottle).toBe('none');
      expect(config.saveReport).toBe(false);
    });

    it('should create config with custom options', () => {
      const config = createLighthouseTestConfig({
        thresholds: {
          performance: 80,
          accessibility: 100,
        },
        mobile: true,
        cpuThrottle: 4,
        networkThrottle: 'slow-4g',
        saveReport: true,
        categories: ['performance'],
      });

      expect(config.thresholds?.performance).toBe(80);
      expect(config.thresholds?.accessibility).toBe(100);
      expect(config.mobile).toBe(true);
      expect(config.cpuThrottle).toBe(4);
      expect(config.networkThrottle).toBe('slow-4g');
      expect(config.saveReport).toBe(true);
      expect(config.categories).toEqual(['performance']);
    });
  });

  describe('LIGHTHOUSE_DEFAULTS', () => {
    it('should have correct default values', () => {
      expect(LIGHTHOUSE_DEFAULTS.PERFORMANCE_THRESHOLD).toBe(50);
      expect(LIGHTHOUSE_DEFAULTS.ACCESSIBILITY_THRESHOLD).toBe(90);
      expect(LIGHTHOUSE_DEFAULTS.BEST_PRACTICES_THRESHOLD).toBe(80);
      expect(LIGHTHOUSE_DEFAULTS.SEO_THRESHOLD).toBe(80);
      expect(LIGHTHOUSE_DEFAULTS.CPU_THROTTLE).toBe(1);
    });
  });
});
