/**
 * DesignForge Promotion Manager Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  PromotionManager,
  createPromotionManager,
} from '../../lib/baseline/promotion';
import type { Mask } from '../../lib/types/capture';

// Create hoisted mocks
const mockFsPromises = vi.hoisted(() => ({
  readFile: vi.fn().mockResolvedValue('{}'),
  writeFile: vi.fn().mockResolvedValue(undefined),
}));

const mockExecFileSync = vi.hoisted(() => vi.fn());

// Mock fs module
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    default: {
      ...actual,
      promises: mockFsPromises,
    },
    promises: mockFsPromises,
  };
});

// Mock child_process
vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    default: {
      ...actual,
      execFileSync: mockExecFileSync,
    },
    execFileSync: mockExecFileSync,
  };
});

describe('PromotionManager', () => {
  const testBaselineDir = '/tmp/test-baseline';
  let manager: PromotionManager;

  const createMockManifest = (version = '1.0.0') => ({
    schemaVersion: 1,
    version,
    source: {
      baseUrl: 'http://localhost:3000',
      environment: 'local',
    },
    pages: [],
    masks: [] as Mask[],
    acceptedIssues: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  beforeEach(() => {
    manager = new PromotionManager(testBaselineDir);
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe('promote()', () => {
    it('bumps patch version correctly', async () => {
      const mockManifest = createMockManifest('1.0.0');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
      });

      expect(result.previousVersion).toBe('1.0.0');
      expect(result.newVersion).toBe('1.0.1');
      expect(result.masksMerged).toBe(0);
      expect(mockFsPromises.writeFile).toHaveBeenCalled();
    });

    it('bumps minor version correctly', async () => {
      const mockManifest = createMockManifest('1.2.3');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.promote({
        bumpType: 'minor',
        approver: 'test@example.com',
      });

      expect(result.previousVersion).toBe('1.2.3');
      expect(result.newVersion).toBe('1.3.0');
    });

    it('bumps major version correctly', async () => {
      const mockManifest = createMockManifest('2.5.9');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.promote({
        bumpType: 'major',
        approver: 'test@example.com',
      });

      expect(result.previousVersion).toBe('2.5.9');
      expect(result.newVersion).toBe('3.0.0');
    });

    it('merges approved masks', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const approvedMasks: Mask[] = [
        {
          id: 'mask-1',
          selector: '.dynamic-content',
          reason: 'Dynamic content area',
          status: 'approved',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'mask-2',
          selector: '.ad-banner',
          reason: 'Ad banner',
          status: 'approved',
          proposedBy: 'ai',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const result = await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
        approvedMasks,
      });

      expect(result.masksMerged).toBe(2);

      // Verify write was called with merged masks
      const writeCall = mockFsPromises.writeFile.mock.calls[0];
      const writtenManifest = JSON.parse(writeCall[1] as string);
      expect(writtenManifest.masks).toHaveLength(2);
      expect(writtenManifest.masks[0].id).toBe('mask-1');
      expect(writtenManifest.masks[1].id).toBe('mask-2');
    });

    it('only merges masks with approved status', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const masks: Mask[] = [
        {
          id: 'mask-1',
          selector: '.approved',
          reason: 'Approved mask',
          status: 'approved',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'mask-2',
          selector: '.proposed',
          reason: 'Proposed mask',
          status: 'proposed',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'mask-3',
          selector: '.rejected',
          reason: 'Rejected mask',
          status: 'rejected',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const result = await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
        approvedMasks: masks,
      });

      expect(result.masksMerged).toBe(1);
    });

    it('updates existing masks by ID', async () => {
      const existingMask: Mask = {
        id: 'mask-1',
        selector: '.old-selector',
        reason: 'Old reason',
        status: 'approved',
        proposedBy: 'human',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const mockManifest = createMockManifest();
      mockManifest.masks = [existingMask];
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const updatedMask: Mask = {
        id: 'mask-1',
        selector: '.new-selector',
        reason: 'Updated reason',
        status: 'approved',
        proposedBy: 'human',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const result = await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
        approvedMasks: [updatedMask],
      });

      expect(result.masksMerged).toBe(1);

      const writeCall = mockFsPromises.writeFile.mock.calls[0];
      const writtenManifest = JSON.parse(writeCall[1] as string);
      expect(writtenManifest.masks).toHaveLength(1);
      expect(writtenManifest.masks[0].selector).toBe('.new-selector');
      expect(writtenManifest.masks[0].reason).toBe('Updated reason');
    });

    it('updates timestamps and approver', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      await manager.promote({
        bumpType: 'patch',
        approver: 'approver@example.com',
      });

      const writeCall = mockFsPromises.writeFile.mock.calls[0];
      const writtenManifest = JSON.parse(writeCall[1] as string);
      expect(writtenManifest.updatedBy).toBe('approver@example.com');
      expect(writtenManifest.metadata.lastPromotion.by).toBe('approver@example.com');
    });

    it('adds promotion metadata', async () => {
      const mockManifest = createMockManifest('1.0.0');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      await manager.promote({
        bumpType: 'minor',
        approver: 'test@example.com',
      });

      const writeCall = mockFsPromises.writeFile.mock.calls[0];
      const writtenManifest = JSON.parse(writeCall[1] as string);
      expect(writtenManifest.metadata.lastPromotion).toBeDefined();
      expect(writtenManifest.metadata.lastPromotion.from).toBe('1.0.0');
      expect(writtenManifest.metadata.lastPromotion.to).toBe('1.1.0');
    });

    it('commits changes when commit=true', async () => {
      const mockManifest = createMockManifest('1.0.0');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));
      mockExecFileSync.mockReturnValue('abc123def');

      const result = await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
        commit: true,
      });

      expect(mockExecFileSync).toHaveBeenCalledTimes(3);
      expect(mockExecFileSync).toHaveBeenNthCalledWith(
        1,
        'git',
        ['add', expect.stringContaining('manifest.json')],
        expect.any(Object)
      );
      expect(mockExecFileSync).toHaveBeenNthCalledWith(
        2,
        'git',
        ['commit', '-m', expect.stringContaining('promote baseline')],
        expect.any(Object)
      );
      expect(mockExecFileSync).toHaveBeenNthCalledWith(
        3,
        'git',
        ['rev-parse', 'HEAD'],
        expect.any(Object)
      );
      expect(result.commitHash).toBe('abc123def');
    });

    it('uses custom commit message when provided', async () => {
      const mockManifest = createMockManifest('1.0.0');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));
      mockExecFileSync.mockReturnValue('abc123');

      await manager.promote({
        bumpType: 'patch',
        approver: 'test@example.com',
        commit: true,
        message: 'Custom commit message',
      });

      expect(mockExecFileSync).toHaveBeenNthCalledWith(
        2,
        'git',
        ['commit', '-m', 'Custom commit message'],
        expect.any(Object)
      );
    });

    it('throws on invalid version', async () => {
      // Note: Zod schema validates version format before semver
      const mockManifest = createMockManifest('invalid');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      await expect(
        manager.promote({
          bumpType: 'patch',
          approver: 'test@example.com',
        })
      ).rejects.toThrow('Failed to load baseline manifest');
    });

    it('throws when manifest not found', async () => {
      const error = new Error('ENOENT') as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      mockFsPromises.readFile.mockRejectedValue(error);

      await expect(
        manager.promote({
          bumpType: 'patch',
          approver: 'test@example.com',
        })
      ).rejects.toThrow('Baseline manifest not found');
    });
  });

  describe('getCurrentVersion()', () => {
    it('returns current version', async () => {
      const mockManifest = createMockManifest('2.3.4');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const version = await manager.getCurrentVersion();
      expect(version).toBe('2.3.4');
    });
  });

  describe('previewPromotion()', () => {
    it('previews version bump without making changes', async () => {
      const mockManifest = createMockManifest('1.2.3');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const preview = await manager.previewPromotion({
        bumpType: 'minor',
      });

      expect(preview.currentVersion).toBe('1.2.3');
      expect(preview.newVersion).toBe('1.3.0');
      expect(preview.masksToMerge).toBe(0);

      // Should not write anything
      expect(mockFsPromises.writeFile).not.toHaveBeenCalled();
    });

    it('counts approved masks to merge', async () => {
      const mockManifest = createMockManifest('1.0.0');
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const masks: Mask[] = [
        {
          id: '1',
          selector: '.a',
          reason: 'A',
          status: 'approved',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: '2',
          selector: '.b',
          reason: 'B',
          status: 'proposed',
          proposedBy: 'human',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ];

      const preview = await manager.previewPromotion({
        bumpType: 'patch',
        approvedMasks: masks,
      });

      expect(preview.masksToMerge).toBe(1);
    });
  });

  describe('createPromotionManager()', () => {
    it('creates a PromotionManager instance', () => {
      const pm = createPromotionManager('/test/baseline');
      expect(pm).toBeInstanceOf(PromotionManager);
    });
  });
});
