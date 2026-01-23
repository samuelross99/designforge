/**
 * DesignForge Mask Manager Tests
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { MaskManager, createMask, MaskCollectionSchema } from '../../lib/diff/mask-manager';
import type { Mask } from '../../lib/types/capture';
import type { Breakpoint } from '../../lib/types/config';

const TEST_DIR = path.join(__dirname, '../fixtures/mask-test');

describe('MaskManager', () => {
  const testMaskFile = path.join(TEST_DIR, 'masks.json');

  beforeAll(() => {
    if (!fs.existsSync(TEST_DIR)) {
      fs.mkdirSync(TEST_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  beforeEach(() => {
    // Clean up test file before each test
    if (fs.existsSync(testMaskFile)) {
      fs.unlinkSync(testMaskFile);
    }
  });

  describe('createMask', () => {
    it('creates a mask with required fields', () => {
      const mask = createMask({ reason: 'Dynamic content area' });

      expect(mask.reason).toBe('Dynamic content area');
      expect(mask.id).toBeDefined();
      expect(mask.status).toBe('proposed');
      expect(mask.proposedBy).toBe('human');
      expect(mask.createdAt).toBeDefined();
      expect(mask.updatedAt).toBeDefined();
    });

    it('creates a mask with bounds', () => {
      const mask = createMask({
        reason: 'Banner area',
        bounds: { x: 0, y: 0, width: 100, height: 50 },
      });

      expect(mask.bounds).toEqual({ x: 0, y: 0, width: 100, height: 50 });
    });

    it('creates a mask with selector', () => {
      const mask = createMask({
        reason: 'User avatar',
        selector: '.user-avatar',
      });

      expect(mask.selector).toBe('.user-avatar');
    });

    it('allows custom id and status', () => {
      const mask = createMask({
        id: 'custom-mask-id',
        reason: 'Test mask',
        status: 'approved',
      });

      expect(mask.id).toBe('custom-mask-id');
      expect(mask.status).toBe('approved');
    });
  });

  describe('MaskManager construction', () => {
    it('creates empty manager', () => {
      const manager = new MaskManager();
      expect(manager.getAllMasks()).toHaveLength(0);
    });

    it('creates manager with initial masks', () => {
      const masks = [
        createMask({ reason: 'Mask 1' }),
        createMask({ reason: 'Mask 2' }),
      ];
      const manager = new MaskManager(masks);
      expect(manager.getAllMasks()).toHaveLength(2);
    });
  });

  describe('MaskManager.fromFile', () => {
    it('returns empty manager for non-existent file', () => {
      const manager = MaskManager.fromFile('/non/existent/file.json');
      expect(manager.getAllMasks()).toHaveLength(0);
    });

    it('loads masks from collection file', () => {
      const collection = {
        version: 1,
        masks: [
          createMask({ id: 'mask-1', reason: 'Test 1' }),
          createMask({ id: 'mask-2', reason: 'Test 2' }),
        ],
        lastUpdated: new Date().toISOString(),
      };
      fs.writeFileSync(testMaskFile, JSON.stringify(collection));

      const manager = MaskManager.fromFile(testMaskFile);
      expect(manager.getAllMasks()).toHaveLength(2);
    });

    it('loads masks from array file', () => {
      const masks = [
        createMask({ id: 'mask-1', reason: 'Test 1' }),
        createMask({ id: 'mask-2', reason: 'Test 2' }),
      ];
      fs.writeFileSync(testMaskFile, JSON.stringify(masks));

      const manager = MaskManager.fromFile(testMaskFile);
      expect(manager.getAllMasks()).toHaveLength(2);
    });
  });

  describe('MaskManager.fromEvidencePack', () => {
    it('creates manager from evidence pack with masks', () => {
      const evidencePack = {
        masks: [
          createMask({ reason: 'From evidence pack' }),
        ],
      };

      const manager = MaskManager.fromEvidencePack(evidencePack);
      expect(manager.getAllMasks()).toHaveLength(1);
    });

    it('handles evidence pack without masks', () => {
      const manager = MaskManager.fromEvidencePack({});
      expect(manager.getAllMasks()).toHaveLength(0);
    });
  });

  describe('getMasks filtering', () => {
    let manager: MaskManager;

    beforeEach(() => {
      const masks: Mask[] = [
        createMask({
          id: 'approved-all',
          reason: 'Applies everywhere',
          status: 'approved',
        }),
        createMask({
          id: 'approved-home',
          reason: 'Home page only',
          status: 'approved',
          urlPattern: 'http://localhost:3000/',
        }),
        createMask({
          id: 'approved-desktop',
          reason: 'Desktop only',
          status: 'approved',
          breakpoint: 'desktop' as Breakpoint,
        }),
        createMask({
          id: 'proposed-all',
          reason: 'Not yet approved',
          status: 'proposed',
        }),
        createMask({
          id: 'rejected-all',
          reason: 'Rejected mask',
          status: 'rejected',
        }),
        createMask({
          id: 'pattern-glob',
          reason: 'Glob pattern',
          status: 'approved',
          urlPattern: 'http://localhost:3000/blog/*',
        }),
      ];
      manager = new MaskManager(masks);
    });

    it('returns only approved masks by default', () => {
      const masks = manager.getMasks();
      expect(masks.every(m => m.status === 'approved')).toBe(true);
      expect(masks).toHaveLength(4);
    });

    it('includes all masks when approvedOnly is false', () => {
      const masks = manager.getMasks({ approvedOnly: false });
      expect(masks).toHaveLength(6);
    });

    it('filters by exact URL', () => {
      const masks = manager.getMasks({ url: 'http://localhost:3000/' });
      expect(masks.some(m => m.id === 'approved-home')).toBe(true);
      expect(masks.some(m => m.id === 'approved-all')).toBe(true);
    });

    it('filters by URL glob pattern', () => {
      const masks = manager.getMasks({ url: 'http://localhost:3000/blog/post-1' });
      expect(masks.some(m => m.id === 'pattern-glob')).toBe(true);
      expect(masks.some(m => m.id === 'approved-all')).toBe(true);
    });

    it('filters by breakpoint', () => {
      const masks = manager.getMasks({ breakpoint: 'desktop' });
      expect(masks.some(m => m.id === 'approved-desktop')).toBe(true);
      expect(masks.some(m => m.id === 'approved-all')).toBe(true);
    });

    it('excludes masks for other breakpoints', () => {
      const masks = manager.getMasks({ breakpoint: 'mobile' });
      expect(masks.some(m => m.id === 'approved-desktop')).toBe(false);
    });
  });

  describe('getApprovedBounds', () => {
    it('returns bounds from masks with bounds', () => {
      const manager = new MaskManager([
        createMask({
          reason: 'With bounds',
          bounds: { x: 10, y: 20, width: 100, height: 50 },
          status: 'approved',
        }),
      ]);

      const bounds = manager.getApprovedBounds();
      expect(bounds).toHaveLength(1);
      expect(bounds[0]).toEqual({ x: 10, y: 20, width: 100, height: 50 });
    });

    it('skips masks without bounds', () => {
      const manager = new MaskManager([
        createMask({
          reason: 'Selector only',
          selector: '.dynamic',
          status: 'approved',
        }),
      ]);

      const bounds = manager.getApprovedBounds();
      expect(bounds).toHaveLength(0);
    });

    it('includes cached resolved bounds for selector masks', () => {
      const mask = createMask({
        id: 'selector-mask',
        reason: 'Selector based',
        selector: '.dynamic',
        status: 'approved',
      });
      const manager = new MaskManager([mask]);

      // Cache resolved bounds
      manager.cacheResolvedBounds('selector-mask', { x: 50, y: 100, width: 200, height: 150 });

      const bounds = manager.getApprovedBounds();
      expect(bounds).toHaveLength(1);
      expect(bounds[0]).toEqual({ x: 50, y: 100, width: 200, height: 150 });
    });
  });

  describe('mask management operations', () => {
    it('adds a mask', () => {
      const manager = new MaskManager();
      const mask = createMask({ reason: 'New mask' });
      manager.addMask(mask);
      expect(manager.getAllMasks()).toHaveLength(1);
    });

    it('removes a mask by ID', () => {
      const manager = new MaskManager([
        createMask({ id: 'keep', reason: 'Keep this' }),
        createMask({ id: 'remove', reason: 'Remove this' }),
      ]);

      const removed = manager.removeMask('remove');
      expect(removed).toBe(true);
      expect(manager.getAllMasks()).toHaveLength(1);
      expect(manager.getAllMasks()[0].id).toBe('keep');
    });

    it('returns false when removing non-existent mask', () => {
      const manager = new MaskManager();
      const removed = manager.removeMask('non-existent');
      expect(removed).toBe(false);
    });

    it('updates mask status', () => {
      const manager = new MaskManager([
        createMask({ id: 'test', reason: 'Test', status: 'proposed' }),
      ]);

      const updated = manager.updateMaskStatus('test', 'approved');
      expect(updated).toBe(true);
      expect(manager.getAllMasks()[0].status).toBe('approved');
    });
  });

  describe('saveToFile', () => {
    it('saves masks to JSON file', () => {
      const manager = new MaskManager([
        createMask({ id: 'save-test', reason: 'Test save' }),
      ]);

      manager.saveToFile(testMaskFile);

      expect(fs.existsSync(testMaskFile)).toBe(true);
      const content = JSON.parse(fs.readFileSync(testMaskFile, 'utf-8'));
      expect(MaskCollectionSchema.parse(content)).toBeDefined();
      expect(content.masks).toHaveLength(1);
    });
  });

  describe('status tracking', () => {
    it('gets status counts', () => {
      const manager = new MaskManager([
        createMask({ reason: '1', status: 'proposed' }),
        createMask({ reason: '2', status: 'proposed' }),
        createMask({ reason: '3', status: 'approved' }),
        createMask({ reason: '4', status: 'rejected' }),
      ]);

      const counts = manager.getStatusCounts();
      expect(counts).toEqual({ proposed: 2, approved: 1, rejected: 1 });
    });

    it('gets masks needing review', () => {
      const manager = new MaskManager([
        createMask({ id: 'p1', reason: '1', status: 'proposed' }),
        createMask({ id: 'p2', reason: '2', status: 'proposed' }),
        createMask({ id: 'a1', reason: '3', status: 'approved' }),
      ]);

      const needsReview = manager.getMasksNeedingReview();
      expect(needsReview).toHaveLength(2);
      expect(needsReview.every(m => m.status === 'proposed')).toBe(true);
    });
  });
});
