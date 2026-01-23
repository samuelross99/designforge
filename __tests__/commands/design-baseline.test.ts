/**
 * DesignForge Design Baseline Command Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Create hoisted mock functions
const mockCaptureWithEvidence = vi.hoisted(() => vi.fn());
const mockClose = vi.hoisted(() => vi.fn());
const mockCreateBaseline = vi.hoisted(() => vi.fn());
const mockLoadBaseline = vi.hoisted(() => vi.fn());
const mockLoadConfig = vi.hoisted(() => vi.fn());
const mockGetTargetConfig = vi.hoisted(() => vi.fn());
const mockGetEnvironment = vi.hoisted(() => vi.fn());

// Mock modules before imports
vi.mock('../../lib/capture/orchestrator', () => {
  return {
    CaptureOrchestrator: class MockOrchestrator {
      captureWithEvidence = mockCaptureWithEvidence;
      close = mockClose;
    },
  };
});

vi.mock('../../lib/baseline/baseline-manager', () => ({
  createBaselineManager: () => ({
    createBaseline: mockCreateBaseline,
    loadBaseline: mockLoadBaseline,
  }),
}));

vi.mock('../../lib/core/config-loader', () => ({
  loadConfig: mockLoadConfig,
  getTargetConfig: mockGetTargetConfig,
  getEnvironment: mockGetEnvironment,
}));

// Import after mocks
import {
  runDesignBaseline,
  type DesignBaselineOptions,
  type DesignBaselineResult,
} from '../../lib/commands/design-baseline';

describe('design-baseline command', () => {
  const mockEvidencePack = {
    id: 'pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures: [
      {
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
        screenshot: {
          path: 'screenshots/home-desktop.png',
          hash: 'abc123',
          sizeBytes: 1024,
        },
        durationMs: 1500,
      },
    ],
    masks: [],
    totalDurationMs: 1500,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: '/tmp/artifacts',
  };

  const mockBaselineResult = {
    baselineDir: '/tmp/baseline',
    manifestPath: '/tmp/baseline/manifest.json',
    manifest: {
      schemaVersion: 1,
      version: '1.0.0',
      source: { baseUrl: 'http://localhost:3000' },
      pages: [],
      masks: [],
      acceptedIssues: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    pageCount: 1,
    artifactCount: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockLoadConfig.mockResolvedValue({
      pages: [{ path: '/', pageType: 'landing', breakpoints: ['desktop'] }],
    });

    mockCaptureWithEvidence.mockResolvedValue(mockEvidencePack);
    mockClose.mockResolvedValue(undefined);
    mockCreateBaseline.mockResolvedValue(mockBaselineResult);
    mockLoadBaseline.mockResolvedValue(mockBaselineResult.manifest);

    mockGetTargetConfig.mockReturnValue({
      baseUrl: 'http://localhost:3000',
    });

    mockGetEnvironment.mockReturnValue('local');
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('runDesignBaseline()', () => {
    it('returns success when baseline created successfully', async () => {
      const result = await runDesignBaseline();

      expect(result.success).toBe(true);
      expect(result.pagesCount).toBe(1);
      expect(result.screenshotsCount).toBe(1);
      expect(result.errors).toHaveLength(0);
    });

    it('loads config from specified path', async () => {
      await runDesignBaseline({ configPath: '/custom/config.ts' });

      expect(mockLoadConfig).toHaveBeenCalledWith({ configPath: '/custom/config.ts' });
    });

    it('uses provided environment', async () => {
      await runDesignBaseline({ environment: 'staging' });

      expect(mockGetTargetConfig).toHaveBeenCalledWith(expect.anything(), 'staging');
    });

    it('closes orchestrator after capture', async () => {
      await runDesignBaseline();

      expect(mockClose).toHaveBeenCalled();
    });

    it('closes orchestrator even on error', async () => {
      mockCaptureWithEvidence.mockRejectedValue(new Error('Capture failed'));

      await runDesignBaseline();

      expect(mockClose).toHaveBeenCalled();
    });

    it('returns error result on failure', async () => {
      mockCaptureWithEvidence.mockRejectedValue(new Error('Capture failed'));

      const result = await runDesignBaseline();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Capture failed');
    });

    it('handles missing target URL', async () => {
      mockGetTargetConfig.mockReturnValue(null);

      const result = await runDesignBaseline();

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('No target URL configured');
    });

    it('creates baseline with provided version', async () => {
      await runDesignBaseline({ version: '2.0.0' });

      expect(mockCreateBaseline).toHaveBeenCalledWith(
        expect.objectContaining({ version: '2.0.0' })
      );
    });

    it('creates baseline with provided name and notes', async () => {
      await runDesignBaseline({
        name: 'Test Baseline',
        notes: 'Test notes',
      });

      expect(mockCreateBaseline).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Test Baseline',
          notes: 'Test notes',
        })
      );
    });

    it('supports dry run mode', async () => {
      const result = await runDesignBaseline({ dryRun: true });

      expect(result.success).toBe(true);
      expect(mockCreateBaseline).not.toHaveBeenCalled();
    });

    it('returns evidence packs', async () => {
      const result = await runDesignBaseline();

      expect(result.evidencePacks).toHaveLength(1);
      expect(result.evidencePacks[0].id).toBe('pack-123');
    });

    it('returns manifest path when baseline created', async () => {
      const result = await runDesignBaseline();

      expect(result.manifestPath).toBe('/tmp/baseline/manifest.json');
    });

    it('returns baseline path when baseline created', async () => {
      const result = await runDesignBaseline();

      expect(result.baselinePath).toBe('/tmp/baseline');
    });

    it('includes capture time in result', async () => {
      const result = await runDesignBaseline();

      expect(result.captureTimeMs).toBe(1500);
    });
  });
});
