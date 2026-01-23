/**
 * DesignForge Design Promote Command Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Create hoisted mock functions
const mockPromote = vi.hoisted(() => vi.fn());
const mockPreviewPromotion = vi.hoisted(() => vi.fn());
const mockLoadConfig = vi.hoisted(() => vi.fn());
const mockGetEnvironment = vi.hoisted(() => vi.fn());

// Mock modules before imports
vi.mock('../../lib/baseline/promotion', () => ({
  createPromotionManager: () => ({
    promote: mockPromote,
    previewPromotion: mockPreviewPromotion,
  }),
}));

vi.mock('../../lib/core/config-loader', () => ({
  loadConfig: mockLoadConfig,
  getEnvironment: mockGetEnvironment,
}));

// Import after mocks
import {
  runDesignPromote,
  type DesignPromoteOptions,
  type DesignPromoteResult,
} from '../../lib/commands/design-promote';

describe('design-promote command', () => {
  const mockPromoteResult = {
    previousVersion: '1.0.0',
    newVersion: '1.0.1',
    masksMerged: 2,
    manifestPath: '/tmp/baseline/manifest.json',
    commitHash: 'abc123',
  };

  const mockPreviewResult = {
    currentVersion: '1.0.0',
    newVersion: '1.0.1',
    masksToMerge: 2,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockLoadConfig.mockResolvedValue({
      pages: [{ path: '/', pageType: 'landing', breakpoints: ['desktop'] }],
    });

    mockPromote.mockResolvedValue(mockPromoteResult);
    mockPreviewPromotion.mockResolvedValue(mockPreviewResult);
    mockGetEnvironment.mockReturnValue('local');
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('runDesignPromote()', () => {
    it('returns success when promotion succeeds', async () => {
      const result = await runDesignPromote();

      expect(result.success).toBe(true);
      expect(result.previousVersion).toBe('1.0.0');
      expect(result.newVersion).toBe('1.0.1');
      expect(result.masksPromoted).toBe(2);
      expect(result.errors).toHaveLength(0);
    });

    it('loads config from specified path', async () => {
      await runDesignPromote({ configPath: '/custom/config.ts' });

      expect(mockLoadConfig).toHaveBeenCalledWith({ configPath: '/custom/config.ts' });
    });

    it('uses default patch bump type', async () => {
      await runDesignPromote();

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({ bumpType: 'patch' })
      );
    });

    it('uses provided bump type', async () => {
      await runDesignPromote({ bumpType: 'minor' });

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({ bumpType: 'minor' })
      );
    });

    it('uses provided approver', async () => {
      await runDesignPromote({ approver: 'test-user' });

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({ approver: 'test-user' })
      );
    });

    it('uses default approver when not provided', async () => {
      await runDesignPromote();

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({ approver: 'unknown' })
      );
    });

    it('passes commit option', async () => {
      await runDesignPromote({ commit: true, message: 'Custom message' });

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({
          commit: true,
          message: 'Custom message',
        })
      );
    });

    it('returns commit hash when commit is created', async () => {
      const result = await runDesignPromote({ commit: true });

      expect(result.commitHash).toBe('abc123');
    });

    it('supports dry run mode', async () => {
      const result = await runDesignPromote({ dryRun: true });

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(result.previousVersion).toBe('1.0.0');
      expect(result.newVersion).toBe('1.0.1');
      expect(result.masksPromoted).toBe(2);
      expect(mockPromote).not.toHaveBeenCalled();
      expect(mockPreviewPromotion).toHaveBeenCalled();
    });

    it('passes approved masks to promote', async () => {
      const masks = [
        {
          id: 'mask-1',
          urlPattern: 'http://localhost:3000/',
          breakpoint: 'desktop' as const,
          selector: '.dynamic',
          status: 'approved' as const,
          reason: 'Dynamic content area',
          proposedBy: 'human' as const,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      await runDesignPromote({ approvedMasks: masks });

      expect(mockPromote).toHaveBeenCalledWith(
        expect.objectContaining({ approvedMasks: masks })
      );
    });

    it('returns error result on failure', async () => {
      mockPromote.mockRejectedValue(new Error('Promotion failed'));

      const result = await runDesignPromote();

      expect(result.success).toBe(false);
      expect(result.errors).toContain('Promotion failed');
    });

    it('handles missing baseline error', async () => {
      mockPromote.mockRejectedValue(new Error('Baseline manifest not found'));

      const result = await runDesignPromote();

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain('Baseline manifest not found');
    });

    it('does not set dry run flag on successful promotion', async () => {
      const result = await runDesignPromote();

      expect(result.dryRun).toBe(false);
    });
  });
});
