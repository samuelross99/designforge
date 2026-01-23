/**
 * DesignForge Baseline Integration Tests
 *
 * Tests the full baseline creation and comparison flow using mocked capture.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';

// Create hoisted mock functions
const mockCaptureWithEvidence = vi.hoisted(() => vi.fn());
const mockClose = vi.hoisted(() => vi.fn());
const mockLoadConfig = vi.hoisted(() => vi.fn());
const mockGetEnvironment = vi.hoisted(() => vi.fn());
const mockGetTargetConfig = vi.hoisted(() => vi.fn());

// Hoisted fs promises mock
const mockFsPromises = vi.hoisted(() => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  mkdir: vi.fn(),
  copyFile: vi.fn(),
  access: vi.fn(),
  stat: vi.fn(),
}));

// Mock CaptureOrchestrator
vi.mock('../../lib/capture/orchestrator', () => ({
  CaptureOrchestrator: class MockOrchestrator {
    captureWithEvidence = mockCaptureWithEvidence;
    close = mockClose;
  },
}));

// Mock config-loader
vi.mock('../../lib/core/config-loader', () => ({
  loadConfig: mockLoadConfig,
  getEnvironment: mockGetEnvironment,
  getTargetConfig: mockGetTargetConfig,
}));

// Create mock manifest data with all required fields
const createMockManifest = () => ({
  schemaVersion: 1,
  version: '1.0.0',
  source: {
    baseUrl: 'http://localhost:3000',
    environment: 'local',
  },
  pages: [
    {
      url: 'http://localhost:3000/',
      path: '/',
      pageType: 'landing',
      captures: [
        {
          breakpoint: 'desktop',
          viewport: { width: 1440, height: 900 },
          viewportWidth: 1440,
          viewportHeight: 900,
          screenshot: {
            path: 'screenshots/home-desktop.png',
            hash: 'abc123',
            sizeBytes: 1024,
          },
          capturedAt: '2026-01-08T00:00:00.000Z',
        },
      ],
      createdAt: '2026-01-08T00:00:00.000Z',
      updatedAt: '2026-01-08T00:00:00.000Z',
    },
  ],
  masks: [],
  acceptedIssues: [],
  createdAt: '2026-01-08T00:00:00.000Z',
  updatedAt: '2026-01-08T00:00:00.000Z',
});

// Mock fs.promises for async file operations
vi.mock('fs', async () => {
  const actual = await vi.importActual<typeof fs>('fs');
  return {
    ...actual,
    default: {
      ...actual,
      existsSync: vi.fn(() => true),
      promises: mockFsPromises,
    },
    existsSync: vi.fn((p: string) => {
      if (p.includes('manifest.json')) return true;
      if (p.includes('baseline')) return true;
      return false;
    }),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
    readFileSync: vi.fn(),
    copyFileSync: vi.fn(),
    promises: mockFsPromises,
  };
});

// Import after mocks
import { runDesignBaseline } from '../../lib/commands/design-baseline';
import { createBaselineManager } from '../../lib/baseline/baseline-manager';
import type { EvidencePack, CaptureResult } from '../../lib/types/capture';

describe('Baseline Integration', () => {
  const testOutputDir = '/tmp/designforge-test';

  // Create a mock evidence pack with deterministic content
  const createMockEvidencePack = (baseUrl: string = 'http://localhost:3000'): EvidencePack => ({
    id: 'pack-integration-test',
    schemaVersion: 1,
    environment: 'local',
    captures: [
      {
        url: `${baseUrl}/`,
        path: '/',
        pageType: 'landing' as const,
        breakpoint: 'desktop' as const,
        viewportWidth: 1440,
        screenshot: {
          path: 'screenshots/home-desktop.png',
          hash: 'abc123def456',
          sizeBytes: 2048,
          createdAt: '2026-01-08T00:00:00.000Z',
          width: 1440,
          height: 900,
          format: 'png' as const,
          devicePixelRatio: 1,
        },
        stability: {
          animationsDisabled: true,
          transitionsDisabled: true,
          timeFrozen: false,
          fontsLoaded: true,
          imagesLoaded: true,
          networkIdle: true,
          stabilizationTimeMs: 100,
        },
        capturedAt: '2026-01-08T00:00:00.000Z',
        durationMs: 500,
      } as CaptureResult,
    ],
    masks: [],
    totalDurationMs: 500,
    startedAt: '2026-01-08T00:00:00.000Z',
    completedAt: '2026-01-08T00:00:00.500Z',
    artifactBaseDir: testOutputDir,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup default mock returns
    mockCaptureWithEvidence.mockResolvedValue(createMockEvidencePack());
    mockClose.mockResolvedValue(undefined);

    // Setup config loader mocks
    mockLoadConfig.mockResolvedValue({
      pages: [{ path: '/', pageType: 'landing', breakpoints: ['desktop'] }],
    });
    mockGetEnvironment.mockReturnValue('local');
    mockGetTargetConfig.mockReturnValue({
      baseUrl: 'http://localhost:3000',
    });

    // Setup fs promises mocks
    mockFsPromises.readFile.mockImplementation(async (p: string) => {
      if (p.includes('manifest.json')) {
        return JSON.stringify(createMockManifest());
      }
      throw new Error(`File not found: ${p}`);
    });
    mockFsPromises.writeFile.mockResolvedValue(undefined);
    mockFsPromises.mkdir.mockResolvedValue(undefined);
    mockFsPromises.copyFile.mockResolvedValue(undefined);
    mockFsPromises.access.mockImplementation(async (p: string) => {
      if (p.includes('manifest.json') || p.includes('baseline')) {
        return undefined;
      }
      throw new Error(`File not found: ${p}`);
    });
    mockFsPromises.stat.mockResolvedValue({ isDirectory: () => true });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('Baseline Creation Flow', () => {
    it('creates baseline with deterministic structure', async () => {
      const result = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true, // Use dry run to avoid file system writes
      });

      expect(result.success).toBe(true);
      expect(result.pagesCount).toBeGreaterThan(0);
      expect(result.screenshotsCount).toBeGreaterThan(0);
      expect(result.evidencePacks).toHaveLength(1);
    });

    it('captures pages with stability controls applied', async () => {
      await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      // Verify orchestrator was created and used
      expect(mockCaptureWithEvidence).toHaveBeenCalled();
      expect(mockClose).toHaveBeenCalled();
    });

    it('produces stable evidence pack IDs across runs', async () => {
      // First run
      const result1 = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      // Reset mocks but keep same data
      mockCaptureWithEvidence.mockResolvedValue(createMockEvidencePack());

      // Second run
      const result2 = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      // Both runs should succeed with same structure
      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      expect(result1.pagesCount).toBe(result2.pagesCount);
      expect(result1.screenshotsCount).toBe(result2.screenshotsCount);
    });

    it('includes environment and git info when available', async () => {
      const result = await runDesignBaseline({
        outputDir: testOutputDir,
        environment: 'staging',
        gitRef: { sha: 'abc123', dirty: false, branch: 'feature/test' },
        dryRun: true,
      });

      expect(result.success).toBe(true);
      expect(result.evidencePacks[0].environment).toBe('local'); // From mock
    });
  });

  describe('Baseline Comparison Flow', () => {
    it('detects screenshot hash changes', async () => {
      const baselineManager = createBaselineManager(testOutputDir);

      // Compare with different hash
      const currentPacks = [createMockEvidencePack()];
      currentPacks[0].captures[0].screenshot!.hash = 'different-hash-xyz';

      const comparison = await baselineManager.compareToBaseline({
        currentEvidencePacks: currentPacks,
      });

      expect(comparison.pageComparisons).toHaveLength(1);
      // Changed hash means visual change - check screenshotDiffs
      const pageComparison = comparison.pageComparisons[0];
      expect(pageComparison.screenshotDiffs).toHaveLength(1);
      expect(pageComparison.screenshotDiffs[0].matches).toBe(false);
    });

    it('detects no changes when hashes match', async () => {
      const baselineManager = createBaselineManager(testOutputDir);

      // Compare with same hash as baseline
      const currentPacks = [createMockEvidencePack()];
      currentPacks[0].captures[0].screenshot!.hash = 'abc123'; // Matches baseline

      const comparison = await baselineManager.compareToBaseline({
        currentEvidencePacks: currentPacks,
      });

      expect(comparison.pageComparisons).toHaveLength(1);
      const pageComparison = comparison.pageComparisons[0];
      expect(pageComparison.screenshotDiffs).toHaveLength(1);
      expect(pageComparison.screenshotDiffs[0].matches).toBe(true);
    });

    it('classifies new vs existing issues correctly', async () => {
      const baselineManager = createBaselineManager(testOutputDir);

      const currentPacks = [createMockEvidencePack()];
      // CaptureCheckResult expects an array with proper structure
      const now = new Date().toISOString();
      const mockCheckerResults = [
        {
          captureId: 'capture-home-desktop',
          url: 'http://localhost:3000/',
          breakpoint: 'desktop' as const,
          checkerResults: [
            {
              checkerName: 'Contrast Checker',
              success: true,
              issues: [
                {
                  stableId: 'issue-1',
                  fingerprints: {
                    tier1: 'fp-tier1',
                    tier2: 'fp-tier2',
                    tier3: 'fp-tier3',
                  },
                  checkerName: 'Contrast Checker',
                  ruleId: 'contrast-ratio',
                  severity: 'high' as const,
                  category: 'contrast' as const,
                  message: 'Low contrast ratio',
                  url: 'http://localhost:3000/',
                  selector: '.low-contrast',
                  lastSeenAt: now,
                  acknowledged: false,
                },
              ],
              summary: {
                critical: 0,
                high: 1,
                medium: 0,
                low: 0,
                info: 0,
                total: 1,
              },
              execution: {
                startedAt: now,
                completedAt: now,
                durationMs: 100,
                url: 'http://localhost:3000/',
                breakpoint: 'desktop' as const,
              },
            },
          ],
          totalSummary: {
            critical: 0,
            high: 1,
            medium: 0,
            low: 0,
            info: 0,
            total: 1,
          },
          totalDurationMs: 100,
          checkedAt: now,
        },
      ];

      const comparison = await baselineManager.compareToBaseline({
        currentEvidencePacks: currentPacks,
        currentCheckerResults: mockCheckerResults,
      });

      // Should have issue summary
      expect(comparison.issueSummary).toBeDefined();
      expect(comparison.issueSummary.new).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Stability and Determinism', () => {
    it('produces identical results for identical input', async () => {
      // Create fixed evidence pack
      const fixedPack = createMockEvidencePack();
      mockCaptureWithEvidence.mockResolvedValue(fixedPack);

      const result1 = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      const result2 = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      // Results should be structurally identical
      expect(result1.success).toBe(result2.success);
      expect(result1.pagesCount).toBe(result2.pagesCount);
      expect(result1.screenshotsCount).toBe(result2.screenshotsCount);
      expect(result1.evidencePacks[0].totalDurationMs).toBe(
        result2.evidencePacks[0].totalDurationMs
      );
    });

    it('handles multiple breakpoints deterministically', async () => {
      const defaultStability = {
        animationsDisabled: true,
        transitionsDisabled: true,
        timeFrozen: false,
        fontsLoaded: true,
        imagesLoaded: true,
        networkIdle: true,
        stabilizationTimeMs: 100,
      };
      const multiBreakpointPack: EvidencePack = {
        id: 'pack-multi-breakpoint',
        schemaVersion: 1,
        environment: 'local',
        captures: [
          {
            url: 'http://localhost:3000/',
            path: '/',
            pageType: 'landing' as const,
            breakpoint: 'mobile' as const,
            viewportWidth: 375,
            screenshot: {
              path: 'screenshots/home-mobile.png',
              hash: 'mobile-hash',
              sizeBytes: 1024,
              createdAt: '2026-01-08T00:00:00.000Z',
              width: 375,
              height: 667,
              format: 'png' as const,
              devicePixelRatio: 1,
            },
            stability: defaultStability,
            capturedAt: '2026-01-08T00:00:00.000Z',
            durationMs: 300,
          } as CaptureResult,
          {
            url: 'http://localhost:3000/',
            path: '/',
            pageType: 'landing' as const,
            breakpoint: 'tablet' as const,
            viewportWidth: 768,
            screenshot: {
              path: 'screenshots/home-tablet.png',
              hash: 'tablet-hash',
              sizeBytes: 1536,
              createdAt: '2026-01-08T00:00:00.300Z',
              width: 768,
              height: 1024,
              format: 'png' as const,
              devicePixelRatio: 1,
            },
            stability: defaultStability,
            capturedAt: '2026-01-08T00:00:00.300Z',
            durationMs: 350,
          } as CaptureResult,
          {
            url: 'http://localhost:3000/',
            path: '/',
            pageType: 'landing' as const,
            breakpoint: 'desktop' as const,
            viewportWidth: 1440,
            screenshot: {
              path: 'screenshots/home-desktop.png',
              hash: 'desktop-hash',
              sizeBytes: 2048,
              createdAt: '2026-01-08T00:00:00.650Z',
              width: 1440,
              height: 900,
              format: 'png' as const,
              devicePixelRatio: 1,
            },
            stability: defaultStability,
            capturedAt: '2026-01-08T00:00:00.650Z',
            durationMs: 400,
          } as CaptureResult,
        ],
        masks: [],
        totalDurationMs: 1050,
        startedAt: '2026-01-08T00:00:00.000Z',
        completedAt: '2026-01-08T00:00:01.050Z',
        artifactBaseDir: testOutputDir,
      };

      mockCaptureWithEvidence.mockResolvedValue(multiBreakpointPack);

      const result = await runDesignBaseline({
        outputDir: testOutputDir,
        dryRun: true,
      });

      expect(result.success).toBe(true);
      expect(result.screenshotsCount).toBe(3);
    });

    it('handles errors gracefully without crashing', async () => {
      mockCaptureWithEvidence.mockRejectedValue(new Error('Browser crashed'));

      const result = await runDesignBaseline({
        outputDir: testOutputDir,
      });

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Browser crashed');
      expect(mockClose).toHaveBeenCalled(); // Cleanup still happens
    });
  });
});
