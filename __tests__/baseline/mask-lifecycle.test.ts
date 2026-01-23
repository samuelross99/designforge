/**
 * DesignForge Mask Lifecycle Manager Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mask } from '../../lib/types/capture';

// Create mock functions using vi.hoisted
const mocks = vi.hoisted(() => ({
  readFile: vi.fn(),
  writeFile: vi.fn(),
  mkdir: vi.fn(),
  existsSync: vi.fn(),
}));

// Mock fs/promises - need default export for ESM compatibility
vi.mock('fs/promises', () => ({
  default: {
    readFile: mocks.readFile,
    writeFile: mocks.writeFile,
    mkdir: mocks.mkdir,
  },
  readFile: mocks.readFile,
  writeFile: mocks.writeFile,
  mkdir: mocks.mkdir,
}));

// Mock fs - need default export for ESM compatibility
vi.mock('fs', () => ({
  default: {
    existsSync: mocks.existsSync,
  },
  existsSync: mocks.existsSync,
}));

// Import AFTER mocks are set up
import {
  MaskLifecycleManager,
  createMaskLifecycleManager,
  DEFAULT_MASKS_FILE,
  type ProposeMaskOptions,
} from '../../lib/baseline/mask-lifecycle';

describe('MaskLifecycleManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.existsSync.mockReturnValue(false);
    mocks.writeFile.mockResolvedValue(undefined);
    mocks.mkdir.mockResolvedValue(undefined);
  });

  describe('constructor', () => {
    it('uses default file path when not specified', () => {
      const manager = new MaskLifecycleManager();
      // Manager created successfully
      expect(manager).toBeDefined();
    });

    it('uses custom file path when specified', () => {
      const manager = new MaskLifecycleManager('/custom/path/masks.json');
      expect(manager).toBeDefined();
    });
  });

  describe('loadMasks()', () => {
    it('creates empty masks file if it does not exist', async () => {
      mocks.existsSync.mockReturnValue(false);

      const manager = new MaskLifecycleManager();
      const masks = await manager.loadMasks();

      expect(masks).toEqual([]);
      expect(mocks.writeFile).toHaveBeenCalled();
    });

    it('loads existing masks from file', async () => {
      const existingMasks: Mask[] = [
        {
          id: 'mask-123',
          selector: '.dynamic-content',
          reason: 'Dynamic content',
          status: 'approved',
          proposedBy: 'human',
          createdAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        },
      ];

      mocks.existsSync.mockReturnValue(true);
      mocks.readFile.mockResolvedValue(
        JSON.stringify({
          schemaVersion: 1,
          masks: existingMasks,
          updatedAt: '2024-01-01T00:00:00.000Z',
        })
      );

      const manager = new MaskLifecycleManager();
      const masks = await manager.loadMasks();

      expect(masks).toHaveLength(1);
      expect(masks[0].id).toBe('mask-123');
    });
  });

  describe('proposeMask()', () => {
    it('creates a new proposed mask with selector', async () => {
      const manager = new MaskLifecycleManager();

      const options: ProposeMaskOptions = {
        selector: '.ad-banner',
        reason: 'Advertising content changes frequently',
        urlPattern: '/products/*',
        breakpoint: 'desktop',
        proposedBy: 'human',
      };

      const mask = await manager.proposeMask(options);

      expect(mask.id).toMatch(/^mask-/);
      expect(mask.selector).toBe('.ad-banner');
      expect(mask.reason).toBe('Advertising content changes frequently');
      expect(mask.urlPattern).toBe('/products/*');
      expect(mask.breakpoint).toBe('desktop');
      expect(mask.status).toBe('proposed');
      expect(mask.proposedBy).toBe('human');
      expect(mask.createdAt).toBeDefined();
      expect(mask.updatedAt).toBeDefined();
    });

    it('creates a new proposed mask with bounds', async () => {
      const manager = new MaskLifecycleManager();

      const options: ProposeMaskOptions = {
        bounds: { x: 100, y: 200, width: 300, height: 400 },
        reason: 'Dynamic region',
      };

      const mask = await manager.proposeMask(options);

      expect(mask.bounds).toEqual({ x: 100, y: 200, width: 300, height: 400 });
      expect(mask.selector).toBeUndefined();
    });

    it('throws error if neither selector nor bounds provided', async () => {
      const manager = new MaskLifecycleManager();

      await expect(
        manager.proposeMask({ reason: 'No selector or bounds' })
      ).rejects.toThrow('Either selector or bounds must be provided');
    });

    it('saves masks after proposing', async () => {
      const manager = new MaskLifecycleManager();

      await manager.proposeMask({
        selector: '.test',
        reason: 'Test mask',
      });

      expect(mocks.writeFile).toHaveBeenCalled();
    });
  });

  describe('approveMask()', () => {
    it('approves a proposed mask', async () => {
      const manager = new MaskLifecycleManager();

      const proposed = await manager.proposeMask({
        selector: '.pending',
        reason: 'Pending approval',
      });

      expect(proposed.status).toBe('proposed');

      const approved = await manager.approveMask(proposed.id);

      expect(approved.status).toBe('approved');
      expect(approved.id).toBe(proposed.id);
    });

    it('throws error if mask not found', async () => {
      const manager = new MaskLifecycleManager();
      await manager.loadMasks();

      await expect(manager.approveMask('nonexistent')).rejects.toThrow(
        'Mask not found: nonexistent'
      );
    });

    it('throws error if mask already approved', async () => {
      const manager = new MaskLifecycleManager();

      const proposed = await manager.proposeMask({
        selector: '.test',
        reason: 'Test',
      });
      await manager.approveMask(proposed.id);

      await expect(manager.approveMask(proposed.id)).rejects.toThrow(
        'Cannot approve mask with status: approved'
      );
    });
  });

  describe('rejectMask()', () => {
    it('rejects a proposed mask', async () => {
      const manager = new MaskLifecycleManager();

      const proposed = await manager.proposeMask({
        selector: '.unwanted',
        reason: 'Will be rejected',
      });

      const rejected = await manager.rejectMask(proposed.id);

      expect(rejected.status).toBe('rejected');
      expect(rejected.id).toBe(proposed.id);
    });

    it('throws error if mask not found', async () => {
      const manager = new MaskLifecycleManager();
      await manager.loadMasks();

      await expect(manager.rejectMask('nonexistent')).rejects.toThrow(
        'Mask not found: nonexistent'
      );
    });

    it('throws error if mask already rejected', async () => {
      const manager = new MaskLifecycleManager();

      const proposed = await manager.proposeMask({
        selector: '.test',
        reason: 'Test',
      });
      await manager.rejectMask(proposed.id);

      await expect(manager.rejectMask(proposed.id)).rejects.toThrow(
        'Cannot reject mask with status: rejected'
      );
    });
  });

  describe('getApprovedMasks()', () => {
    it('returns only approved masks', async () => {
      const manager = new MaskLifecycleManager();

      const mask1 = await manager.proposeMask({
        selector: '.mask1',
        reason: 'Mask 1',
      });
      const mask2 = await manager.proposeMask({
        selector: '.mask2',
        reason: 'Mask 2',
      });
      const mask3 = await manager.proposeMask({
        selector: '.mask3',
        reason: 'Mask 3',
      });

      await manager.approveMask(mask1.id);
      await manager.approveMask(mask3.id);
      await manager.rejectMask(mask2.id);

      const approved = await manager.getApprovedMasks();

      expect(approved).toHaveLength(2);
      expect(approved.map((m) => m.id)).toContain(mask1.id);
      expect(approved.map((m) => m.id)).toContain(mask3.id);
      expect(approved.map((m) => m.id)).not.toContain(mask2.id);
    });

    it('filters by breakpoint', async () => {
      const manager = new MaskLifecycleManager();

      const desktopMask = await manager.proposeMask({
        selector: '.desktop',
        reason: 'Desktop only',
        breakpoint: 'desktop',
      });
      const mobileMask = await manager.proposeMask({
        selector: '.mobile',
        reason: 'Mobile only',
        breakpoint: 'mobile',
      });
      const globalMask = await manager.proposeMask({
        selector: '.global',
        reason: 'All breakpoints',
      });

      await manager.approveMask(desktopMask.id);
      await manager.approveMask(mobileMask.id);
      await manager.approveMask(globalMask.id);

      const desktopApproved = await manager.getApprovedMasks({ breakpoint: 'desktop' });

      // Should include desktop-specific and global masks
      expect(desktopApproved).toHaveLength(2);
      expect(desktopApproved.map((m) => m.id)).toContain(desktopMask.id);
      expect(desktopApproved.map((m) => m.id)).toContain(globalMask.id);
      expect(desktopApproved.map((m) => m.id)).not.toContain(mobileMask.id);
    });

    it('filters by URL pattern', async () => {
      const manager = new MaskLifecycleManager();

      const productMask = await manager.proposeMask({
        selector: '.product-ad',
        reason: 'Product page ads',
        urlPattern: '/products/*',
      });
      const homeMask = await manager.proposeMask({
        selector: '.home-banner',
        reason: 'Home page banner',
        urlPattern: '/',
      });
      const globalMask = await manager.proposeMask({
        selector: '.global-ad',
        reason: 'Global ad',
      });

      await manager.approveMask(productMask.id);
      await manager.approveMask(homeMask.id);
      await manager.approveMask(globalMask.id);

      const productApproved = await manager.getApprovedMasks({ url: '/products/123' });

      // Should include product pattern match and global masks
      expect(productApproved).toHaveLength(2);
      expect(productApproved.map((m) => m.id)).toContain(productMask.id);
      expect(productApproved.map((m) => m.id)).toContain(globalMask.id);
      expect(productApproved.map((m) => m.id)).not.toContain(homeMask.id);
    });
  });

  describe('getMasks()', () => {
    it('returns all masks when no filter specified', async () => {
      const manager = new MaskLifecycleManager();

      await manager.proposeMask({ selector: '.mask1', reason: 'Mask 1' });
      await manager.proposeMask({ selector: '.mask2', reason: 'Mask 2' });

      const all = await manager.getMasks();

      expect(all).toHaveLength(2);
    });

    it('filters by status', async () => {
      const manager = new MaskLifecycleManager();

      const mask1 = await manager.proposeMask({ selector: '.mask1', reason: 'Mask 1' });
      await manager.proposeMask({ selector: '.mask2', reason: 'Mask 2' });
      await manager.approveMask(mask1.id);

      const proposed = await manager.getMasks({ status: 'proposed' });
      const approved = await manager.getMasks({ status: 'approved' });

      expect(proposed).toHaveLength(1);
      expect(approved).toHaveLength(1);
    });
  });

  describe('deleteMask()', () => {
    it('deletes an existing mask', async () => {
      const manager = new MaskLifecycleManager();

      const mask = await manager.proposeMask({
        selector: '.to-delete',
        reason: 'Will be deleted',
      });

      const result = await manager.deleteMask(mask.id);
      expect(result).toBe(true);

      const all = await manager.getAllMasks();
      expect(all).toHaveLength(0);
    });

    it('returns false for non-existent mask', async () => {
      const manager = new MaskLifecycleManager();
      await manager.loadMasks();

      const result = await manager.deleteMask('nonexistent');
      expect(result).toBe(false);
    });
  });

  describe('getMaskById()', () => {
    it('returns mask by ID', async () => {
      const manager = new MaskLifecycleManager();

      const created = await manager.proposeMask({
        selector: '.find-me',
        reason: 'Find this mask',
      });

      const found = await manager.getMaskById(created.id);

      expect(found).toBeDefined();
      expect(found?.id).toBe(created.id);
    });

    it('returns undefined for non-existent ID', async () => {
      const manager = new MaskLifecycleManager();
      await manager.loadMasks();

      const found = await manager.getMaskById('nonexistent');
      expect(found).toBeUndefined();
    });
  });

  describe('URL pattern matching', () => {
    it('matches exact URLs', async () => {
      const manager = new MaskLifecycleManager();

      const mask = await manager.proposeMask({
        selector: '.exact',
        reason: 'Exact match',
        urlPattern: '/about',
      });
      await manager.approveMask(mask.id);

      const matches = await manager.getApprovedMasks({ url: '/about' });
      const noMatches = await manager.getApprovedMasks({ url: '/about-us' });

      expect(matches.map((m) => m.id)).toContain(mask.id);
      expect(noMatches.map((m) => m.id)).not.toContain(mask.id);
    });

    it('matches single-segment wildcards', async () => {
      const manager = new MaskLifecycleManager();

      const mask = await manager.proposeMask({
        selector: '.product',
        reason: 'Product pages',
        urlPattern: '/products/*',
      });
      await manager.approveMask(mask.id);

      const matches = await manager.getApprovedMasks({ url: '/products/123' });
      const noMatches = await manager.getApprovedMasks({ url: '/products/123/details' });

      expect(matches.map((m) => m.id)).toContain(mask.id);
      expect(noMatches.map((m) => m.id)).not.toContain(mask.id);
    });

    it('matches multi-segment wildcards', async () => {
      const manager = new MaskLifecycleManager();

      const mask = await manager.proposeMask({
        selector: '.nested',
        reason: 'Nested pages',
        urlPattern: '/docs/**',
      });
      await manager.approveMask(mask.id);

      const matches1 = await manager.getApprovedMasks({ url: '/docs/intro' });
      const matches2 = await manager.getApprovedMasks({ url: '/docs/guides/getting-started' });

      expect(matches1.map((m) => m.id)).toContain(mask.id);
      expect(matches2.map((m) => m.id)).toContain(mask.id);
    });
  });

  describe('createMaskLifecycleManager()', () => {
    it('creates manager with default path', () => {
      const manager = createMaskLifecycleManager();
      expect(manager).toBeInstanceOf(MaskLifecycleManager);
    });

    it('creates manager with custom path', () => {
      const manager = createMaskLifecycleManager('/custom/path.json');
      expect(manager).toBeInstanceOf(MaskLifecycleManager);
    });
  });

  describe('DEFAULT_MASKS_FILE', () => {
    it('has expected value', () => {
      expect(DEFAULT_MASKS_FILE).toBe('designforge/artifacts/baseline/masks.json');
    });
  });
});
