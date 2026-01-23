/**
 * Tests for Visual Diff Verification Runner
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  visualDiffRunner,
  registerVisualDiffRunner,
  createVisualDiffTestConfig,
  isWithinThreshold,
  scoreToPercentage,
  VISUAL_DIFF_DEFAULTS,
} from '../../../lib/verification/runners/visual-diff-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Mocks
// =============================================================================

// Mock the pixel-differ module
vi.mock('../../../lib/diff/pixel-differ', () => ({
  diffImages: vi.fn(),
}));

// Mock the mask-manager module using vi.hoisted for proper hoisting
const { mockGetApprovedBounds, MockMaskManagerClass } = vi.hoisted(() => {
  const mockGetApprovedBounds = vi.fn().mockReturnValue([]);

  // Use a proper class for mocking - this allows `new MaskManager()` to work
  class MockMaskManagerClass {
    static fromFile = vi.fn();
    getApprovedBounds = mockGetApprovedBounds;

    constructor() {
      // Constructor can be called with any args
    }
  }

  // Make fromFile return an instance
  MockMaskManagerClass.fromFile.mockImplementation(() => new MockMaskManagerClass());

  return { mockGetApprovedBounds, MockMaskManagerClass };
});

vi.mock('../../../lib/diff/mask-manager', () => ({
  MaskManager: MockMaskManagerClass,
}));

// Import mocked functions
import { diffImages } from '../../../lib/diff/pixel-differ';
import { MaskManager } from '../../../lib/diff/mask-manager';

const mockDiffImages = diffImages as ReturnType<typeof vi.fn>;
const mockMaskManagerFromFile = MockMaskManagerClass.fromFile;

// =============================================================================
// Test Helpers
// =============================================================================

function createMockPage(): Page {
  return {
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
  } as unknown as Page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-visual-diff-1',
    name: 'Visual Diff Test',
    type: 'visual-diff',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 30000,
    skip: false,
    ...overrides,
  };
}

function createMockDiffResult(overrides: Partial<{
  score: number;
  diffPixelCount: number;
  totalPixelCount: number;
  dimensionsMatch: boolean;
  baselineDimensions: { width: number; height: number };
  currentDimensions: { width: number; height: number };
  diffImagePath?: string;
  durationMs: number;
}> = {}) {
  return {
    score: 0,
    diffPixelCount: 0,
    totalPixelCount: 100000,
    dimensionsMatch: true,
    baselineDimensions: { width: 1920, height: 1080 },
    currentDimensions: { width: 1920, height: 1080 },
    durationMs: 150,
    ...overrides,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Visual Diff Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDiffImages.mockResolvedValue(createMockDiffResult());
    // Reset mock implementations
    mockMaskManagerFromFile.mockImplementation(() => new MockMaskManagerClass());
    mockGetApprovedBounds.mockReturnValue([]);
  });

  describe('isWithinThreshold', () => {
    it('should return true when score is within threshold', () => {
      expect(isWithinThreshold(0, 0.1)).toBe(true);
      expect(isWithinThreshold(0.05, 0.1)).toBe(true);
      expect(isWithinThreshold(0.1, 0.1)).toBe(true);
    });

    it('should return false when score exceeds threshold', () => {
      expect(isWithinThreshold(0.11, 0.1)).toBe(false);
      expect(isWithinThreshold(0.5, 0.1)).toBe(false);
      expect(isWithinThreshold(1, 0.1)).toBe(false);
    });

    it('should use default threshold when not provided', () => {
      expect(isWithinThreshold(0)).toBe(true);
      expect(isWithinThreshold(0.01)).toBe(false); // Default is 0
    });
  });

  describe('scoreToPercentage', () => {
    it('should convert score to percentage correctly', () => {
      expect(scoreToPercentage(0)).toBe(0);
      expect(scoreToPercentage(0.1)).toBe(10);
      expect(scoreToPercentage(0.5)).toBe(50);
      expect(scoreToPercentage(1)).toBe(100);
    });

    it('should round to 2 decimal places', () => {
      expect(scoreToPercentage(0.123456)).toBe(12.35);
      expect(scoreToPercentage(0.001)).toBe(0.1);
    });
  });

  describe('visualDiffRunner', () => {
    it('should fail when baselinePath is not provided', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest();

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toContain('baselinePath is required');
    });

    it('should fail when currentPath and artifactsDir are not provided', async () => {
      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: { baselinePath: '/path/to/baseline.png' },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toContain('currentPath or artifactsDir');
    });

    it('should pass when images are identical', async () => {
      mockDiffImages.mockResolvedValue(createMockDiffResult({ score: 0 }));

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.diffScore).toBe(0);
    });

    it('should fail when diff score exceeds threshold', async () => {
      mockDiffImages.mockResolvedValue(
        createMockDiffResult({ score: 0.15, diffPixelCount: 15000 })
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          maxDiffScore: 0.1,
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('exceeds threshold');
      expect(result.evidence?.measurements?.diffScore).toBe(0.15);
    });

    it('should fail when dimensions do not match', async () => {
      mockDiffImages.mockResolvedValue(
        createMockDiffResult({
          dimensionsMatch: false,
          baselineDimensions: { width: 1920, height: 1080 },
          currentDimensions: { width: 1280, height: 720 },
        })
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('dimensions do not match');
    });

    it('should pass with custom maxDiffScore', async () => {
      mockDiffImages.mockResolvedValue(createMockDiffResult({ score: 0.05 }));

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          maxDiffScore: 0.1, // 10% allowed
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(true);
    });

    it('should load masks from file when masksPath is provided', async () => {
      mockDiffImages.mockResolvedValue(createMockDiffResult());

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          masksPath: '/path/to/masks.json',
        },
      });

      await visualDiffRunner(test, page);

      expect(MaskManager.fromFile).toHaveBeenCalledWith('/path/to/masks.json');
    });

    it('should apply inline masks', async () => {
      mockDiffImages.mockResolvedValue(createMockDiffResult());

      const page = createMockPage();
      const inlineMasks = [
        { x: 0, y: 0, width: 100, height: 50 },
        { x: 200, y: 100, width: 50, height: 50 },
      ];
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          masks: inlineMasks,
        },
      });

      await visualDiffRunner(test, page);

      expect(mockDiffImages).toHaveBeenCalledWith(
        '/path/to/baseline.png',
        '/path/to/current.png',
        expect.objectContaining({
          masks: expect.arrayContaining(inlineMasks),
        })
      );
    });

    it('should include diff image path in evidence', async () => {
      mockDiffImages.mockResolvedValue(
        createMockDiffResult({
          score: 0.1,
          diffImagePath: '/path/to/diff.png',
        })
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          maxDiffScore: 0.2,
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.evidence?.screenshotPath).toBe('/path/to/diff.png');
      const data = result.evidence?.data as Record<string, unknown>;
      expect(data.diffImagePath).toBe('/path/to/diff.png');
    });

    it('should handle errors gracefully', async () => {
      mockDiffImages.mockRejectedValue(new Error('File not found'));

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('File not found');
    });

    it('should include measurement details in evidence', async () => {
      mockDiffImages.mockResolvedValue(
        createMockDiffResult({
          score: 0.05,
          diffPixelCount: 5000,
          totalPixelCount: 100000,
          durationMs: 200,
        })
      );

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          maxDiffScore: 0.1,
        },
      });

      const result = await visualDiffRunner(test, page);

      expect(result.evidence?.measurements?.diffScore).toBe(0.05);
      expect(result.evidence?.measurements?.diffPixelCount).toBe(5000);
      expect(result.evidence?.measurements?.totalPixelCount).toBe(100000);
      expect(result.evidence?.measurements?.diffPercentage).toBe(5);
      expect(result.evidence?.measurements?.durationMs).toBe(200);
    });

    it('should pass custom pixel threshold to diffImages', async () => {
      mockDiffImages.mockResolvedValue(createMockDiffResult());

      const page = createMockPage();
      const test = createTestAcceptanceTest({
        config: {
          baselinePath: '/path/to/baseline.png',
          currentPath: '/path/to/current.png',
          pixelThreshold: 0.2,
        },
      });

      await visualDiffRunner(test, page);

      expect(mockDiffImages).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        expect.objectContaining({ threshold: 0.2 })
      );
    });
  });

  describe('registerVisualDiffRunner', () => {
    it('should register the visual diff runner', () => {
      // Runner is auto-registered on import
      expect(hasRunner('visual-diff')).toBe(true);
      expect(getRunner('visual-diff')).toBe(visualDiffRunner);
    });
  });

  describe('createVisualDiffTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createVisualDiffTestConfig();

      expect(config.maxDiffScore).toBe(0);
      expect(config.pixelThreshold).toBe(0.1);
      expect(config.includeAntiAlias).toBe(false);
      expect(config.alwaysGenerateDiff).toBe(false);
    });

    it('should create config with custom options', () => {
      const config = createVisualDiffTestConfig({
        baselinePath: '/path/to/baseline.png',
        currentPath: '/path/to/current.png',
        maxDiffScore: 0.05,
        pixelThreshold: 0.2,
        masksPath: '/path/to/masks.json',
        masks: [{ x: 0, y: 0, width: 100, height: 100 }],
        includeAntiAlias: true,
        alwaysGenerateDiff: true,
      });

      expect(config.baselinePath).toBe('/path/to/baseline.png');
      expect(config.currentPath).toBe('/path/to/current.png');
      expect(config.maxDiffScore).toBe(0.05);
      expect(config.pixelThreshold).toBe(0.2);
      expect(config.masksPath).toBe('/path/to/masks.json');
      expect(config.masks).toHaveLength(1);
      expect(config.includeAntiAlias).toBe(true);
      expect(config.alwaysGenerateDiff).toBe(true);
    });
  });

  describe('VISUAL_DIFF_DEFAULTS', () => {
    it('should have correct default values', () => {
      expect(VISUAL_DIFF_DEFAULTS.MAX_DIFF_SCORE).toBe(0);
      expect(VISUAL_DIFF_DEFAULTS.PIXEL_THRESHOLD).toBe(0.1);
    });
  });
});
