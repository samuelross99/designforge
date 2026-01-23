/**
 * Tests for DesignForge Waiver Manager
 *
 * @module designforge/__tests__/governance/waiver-manager
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  WaiverManager,
  createWaiverManager,
  createWaiverManagerInDir,
  isWaiverExpired,
  getDaysUntilExpiry,
  createExpiryDate,
  createGlobalScope,
  createScopedWaiver,
  DEFAULT_WAIVER_FILE,
} from '../../lib/governance/waiver-manager';
import { type DetectedIssue } from '../../lib/types/checkers';
import { type Waiver } from '../../lib/types/governance';

// =============================================================================
// Test Helpers
// =============================================================================

const TEST_DIR = path.join(process.cwd(), '.test-waivers');
const TEST_FILE = path.join(TEST_DIR, 'waivers.json');

function createTestIssue(overrides: Partial<DetectedIssue> & { id?: string } = {}): DetectedIssue {
  const id = overrides.id || crypto.randomUUID();
  const { id: _id, ...rest } = overrides;
  return {
    stableId: `stable-${id}`,
    fingerprints: {
      tier1: `tier1-${id}`,
      tier2: `tier2-${id}`,
      tier3: `tier3-${id}`,
    },
    checkerName: 'test-checker',
    ruleId: 'test-rule',
    severity: 'medium',
    category: 'visual',
    message: 'Test issue',
    url: 'https://example.com/page',
    breakpoint: 'desktop',
    pageType: 'landing',
    lastSeenAt: new Date().toISOString(),
    acknowledged: false,
    ...rest,
  };
}

function cleanup() {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  }
}

// =============================================================================
// Setup and Teardown
// =============================================================================

beforeEach(() => {
  cleanup();
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  cleanup();
});

// =============================================================================
// WaiverManager Tests
// =============================================================================

describe('WaiverManager', () => {
  describe('constructor and loading', () => {
    it('should create file if missing when createIfMissing is true', () => {
      const manager = createWaiverManager(TEST_FILE, { createIfMissing: true });
      manager.loadSync();

      expect(fs.existsSync(TEST_FILE)).toBe(true);
    });

    it('should throw if file missing and createIfMissing is false', () => {
      const manager = createWaiverManager(TEST_FILE, { createIfMissing: false });

      expect(() => manager.loadSync()).toThrow('Waiver file not found');
    });

    it('should load existing waivers from file', () => {
      // Create file with existing waiver
      const existingCollection = {
        version: 1,
        updatedAt: new Date().toISOString(),
        waivers: [
          {
            id: crypto.randomUUID(),
            stableId: 'stable-123',
            reason: 'Test waiver reason',
            createdBy: 'test-user',
            createdAt: new Date().toISOString(),
            status: 'active',
            scope: { isGlobal: true, routes: [], breakpoints: [], pageTypes: [], checkers: [] },
            applicationCount: 0,
          },
        ],
      };
      fs.writeFileSync(TEST_FILE, JSON.stringify(existingCollection));

      const manager = createWaiverManager(TEST_FILE);
      const collection = manager.loadSync();

      expect(collection.waivers).toHaveLength(1);
      expect(collection.waivers[0].stableId).toBe('stable-123');
    });
  });

  describe('addWaiver', () => {
    it('should add a new waiver with global scope', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-1',
        reason: 'Known issue, will fix in next sprint',
        createdBy: 'test-user',
      });

      expect(waiver.id).toBeDefined();
      expect(waiver.stableId).toBe('stable-issue-1');
      expect(waiver.scope.isGlobal).toBe(true);
      expect(waiver.status).toBe('active');
    });

    it('should add a waiver with custom scope', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const scope = createScopedWaiver({
        routes: ['/checkout'],
        breakpoints: ['mobile'],
      });

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-2',
        reason: 'Mobile checkout specific issue',
        createdBy: 'test-user',
        scope,
      });

      expect(waiver.scope.isGlobal).toBe(false);
      expect(waiver.scope.routes).toContain('/checkout');
      expect(waiver.scope.breakpoints).toContain('mobile');
    });

    it('should add a waiver with expiry date', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const expiresAt = createExpiryDate(30);

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-3',
        reason: 'Temporary waiver for 30 days',
        createdBy: 'test-user',
        expiresAt,
      });

      expect(waiver.expiresAt).toBe(expiresAt);
    });

    it('should auto-save after adding waiver', () => {
      const manager = createWaiverManager(TEST_FILE, { autoSave: true });
      manager.loadSync();

      manager.addWaiver({
        stableId: 'stable-issue-4',
        reason: 'Auto-saved waiver',
        createdBy: 'test-user',
      });

      // Reload from file
      const manager2 = createWaiverManager(TEST_FILE);
      const collection = manager2.loadSync();

      expect(collection.waivers).toHaveLength(1);
    });
  });

  describe('getWaiver and getWaiverByStableId', () => {
    it('should get waiver by ID', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const added = manager.addWaiver({
        stableId: 'stable-issue-5',
        reason: 'Test waiver',
        createdBy: 'test-user',
      });

      const retrieved = manager.getWaiver(added.id);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(added.id);
    });

    it('should get waiver by stable ID', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      manager.addWaiver({
        stableId: 'stable-issue-6',
        reason: 'Test waiver',
        createdBy: 'test-user',
      });

      const retrieved = manager.getWaiverByStableId('stable-issue-6');

      expect(retrieved).toBeDefined();
      expect(retrieved!.stableId).toBe('stable-issue-6');
    });

    it('should return undefined for non-existent waiver', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      expect(manager.getWaiver('non-existent-id')).toBeUndefined();
      expect(manager.getWaiverByStableId('non-existent-stable')).toBeUndefined();
    });
  });

  describe('updateWaiver', () => {
    it('should update waiver properties', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-7',
        reason: 'Original reason',
        createdBy: 'test-user',
      });

      const updated = manager.updateWaiver(waiver.id, {
        reason: 'Updated reason',
        notes: 'Added notes',
      });

      expect(updated).toBeDefined();
      expect(updated!.reason).toBe('Updated reason');
      expect(updated!.notes).toBe('Added notes');
      // Original fields preserved
      expect(updated!.createdBy).toBe('test-user');
    });

    it('should return undefined for non-existent waiver', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const result = manager.updateWaiver('non-existent-id', { reason: 'New reason' });

      expect(result).toBeUndefined();
    });
  });

  describe('revokeWaiver', () => {
    it('should revoke an active waiver', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-8',
        reason: 'Waiver to revoke',
        createdBy: 'test-user',
      });

      const result = manager.revokeWaiver(waiver.id);

      expect(result).toBe(true);

      const retrieved = manager.getWaiver(waiver.id);
      expect(retrieved!.status).toBe('revoked');
    });

    it('should return false for non-existent waiver', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const result = manager.revokeWaiver('non-existent-id');

      expect(result).toBe(false);
    });
  });

  describe('deleteWaiver', () => {
    it('should delete a waiver', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const waiver = manager.addWaiver({
        stableId: 'stable-issue-9',
        reason: 'Waiver to delete',
        createdBy: 'test-user',
      });

      const result = manager.deleteWaiver(waiver.id);

      expect(result).toBe(true);
      expect(manager.getWaiver(waiver.id)).toBeUndefined();
    });
  });

  describe('listWaivers', () => {
    it('should list all active waivers', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      manager.addWaiver({
        stableId: 'stable-1',
        reason: 'Active waiver 1',
        createdBy: 'test-user',
      });

      manager.addWaiver({
        stableId: 'stable-2',
        reason: 'Active waiver 2',
        createdBy: 'test-user',
      });

      const waivers = manager.listWaivers();

      expect(waivers).toHaveLength(2);
    });

    it('should filter by status', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const waiver1 = manager.addWaiver({
        stableId: 'stable-1',
        reason: 'Active waiver',
        createdBy: 'test-user',
      });

      manager.addWaiver({
        stableId: 'stable-2',
        reason: 'To be revoked',
        createdBy: 'test-user',
      });

      manager.revokeWaiver(manager.listWaivers()[1].id);

      const activeWaivers = manager.listWaivers({ status: 'active' });
      const revokedWaivers = manager.listWaivers({ status: 'revoked' });

      expect(activeWaivers).toHaveLength(1);
      expect(revokedWaivers).toHaveLength(1);
    });

    it('should filter by stable ID', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      manager.addWaiver({
        stableId: 'stable-target',
        reason: 'Target waiver',
        createdBy: 'test-user',
      });

      manager.addWaiver({
        stableId: 'stable-other',
        reason: 'Other waiver',
        createdBy: 'test-user',
      });

      const filtered = manager.listWaivers({ stableId: 'stable-target' });

      expect(filtered).toHaveLength(1);
      expect(filtered[0].stableId).toBe('stable-target');
    });
  });
});

// =============================================================================
// ACCEPTANCE CRITERIA TESTS
// =============================================================================

describe('Acceptance Criteria: Waiver expiry behavior', () => {
  it('An expired waiver does not suppress an issue', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'test-issue' });

    // Add waiver that expired yesterday
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Expired waiver',
      createdBy: 'test-user',
      expiresAt: yesterday.toISOString(),
    });

    // Check if issue is waived
    const result = manager.isWaived(issue);

    expect(result.waived).toBe(false);
    expect(result.reason).toContain('expired');
  });

  it('A valid waiver does suppress an issue', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'test-issue-2' });

    // Add waiver that expires in 30 days
    const future = new Date();
    future.setDate(future.getDate() + 30);

    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Valid waiver',
      createdBy: 'test-user',
      expiresAt: future.toISOString(),
    });

    // Check if issue is waived
    const result = manager.isWaived(issue);

    expect(result.waived).toBe(true);
    expect(result.waiver).toBeDefined();
  });

  it('A waiver without expiry date permanently suppresses an issue', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'test-issue-3' });

    // Add waiver without expiry
    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Permanent waiver',
      createdBy: 'test-user',
      // No expiresAt
    });

    // Check if issue is waived
    const result = manager.isWaived(issue);

    expect(result.waived).toBe(true);
  });
});

// =============================================================================
// isWaived Tests
// =============================================================================

describe('isWaived', () => {
  it('should return false when no waiver exists', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue();

    const result = manager.isWaived(issue);

    expect(result.waived).toBe(false);
    expect(result.reason).toBe('No matching waiver found');
  });

  it('should match waiver by tier1 fingerprint', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'fp-test' });

    manager.addWaiver({
      stableId: issue.fingerprints.tier1,
      reason: 'Matched by tier1',
      createdBy: 'test-user',
    });

    const result = manager.isWaived(issue);

    expect(result.waived).toBe(true);
  });

  it('should match waiver by tier2 fingerprint', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'fp-test-2' });

    manager.addWaiver({
      stableId: issue.fingerprints.tier2,
      reason: 'Matched by tier2',
      createdBy: 'test-user',
    });

    const result = manager.isWaived(issue);

    expect(result.waived).toBe(true);
  });

  it('should not waive if revoked', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'revoked-test' });

    const waiver = manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Will be revoked',
      createdBy: 'test-user',
    });

    manager.revokeWaiver(waiver.id);

    const result = manager.isWaived(issue);

    expect(result.waived).toBe(false);
    expect(result.reason).toContain('revoked');
  });

  it('should respect scoped waivers', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const mobileIssue = createTestIssue({
      id: 'mobile-issue',
      breakpoint: 'mobile',
    });

    const desktopIssue = createTestIssue({
      id: 'desktop-issue',
      breakpoint: 'desktop',
    });

    // Add waiver only for mobile
    manager.addWaiver({
      stableId: mobileIssue.stableId,
      reason: 'Mobile only waiver',
      createdBy: 'test-user',
      scope: createScopedWaiver({ breakpoints: ['mobile'] }),
    });

    // Also add same stableId for desktop but scoped to mobile
    // This tests that desktop is NOT waived
    manager.addWaiver({
      stableId: desktopIssue.stableId,
      reason: 'Also mobile only',
      createdBy: 'test-user',
      scope: createScopedWaiver({ breakpoints: ['mobile'] }),
    });

    const mobileResult = manager.isWaived(mobileIssue);
    const desktopResult = manager.isWaived(desktopIssue);

    expect(mobileResult.waived).toBe(true);
    expect(desktopResult.waived).toBe(false);
  });
});

// =============================================================================
// applyWaivers Tests
// =============================================================================

describe('applyWaivers', () => {
  it('should categorize waived and not-waived issues', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const waivedIssue = createTestIssue({ id: 'waived' });
    const notWaivedIssue = createTestIssue({ id: 'not-waived' });

    manager.addWaiver({
      stableId: waivedIssue.stableId,
      reason: 'Waived issue',
      createdBy: 'test-user',
    });

    const result = manager.applyWaivers([waivedIssue, notWaivedIssue]);

    expect(result.waived).toHaveLength(1);
    expect(result.notWaived).toHaveLength(1);
    expect(result.summary.total).toBe(2);
    expect(result.summary.waivedCount).toBe(1);
    expect(result.summary.notWaivedCount).toBe(1);
  });

  it('should track expired waivers separately', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'expired-waiver-issue' });

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Expired waiver',
      createdBy: 'test-user',
      expiresAt: yesterday.toISOString(),
    });

    const result = manager.applyWaivers([issue]);

    expect(result.waived).toHaveLength(0);
    expect(result.notWaived).toHaveLength(1);
    expect(result.expiredWaivers).toHaveLength(1);
    expect(result.summary.expiredWaiverCount).toBe(1);
  });

  it('should increment application count for applied waivers', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'count-test' });

    const waiver = manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Count test',
      createdBy: 'test-user',
    });

    // Apply waiver multiple times
    manager.applyWaivers([issue]);
    manager.applyWaivers([issue]);
    manager.applyWaivers([issue]);

    const updated = manager.getWaiver(waiver.id);

    expect(updated!.applicationCount).toBe(3);
  });
});

// =============================================================================
// getExpiredWaiverWarnings Tests
// =============================================================================

describe('getExpiredWaiverWarnings', () => {
  it('should return warnings for expired waivers with matching issues', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'warning-test' });

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 5);

    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Expired 5 days ago',
      createdBy: 'test-user',
      expiresAt: yesterday.toISOString(),
    });

    const warnings = manager.getExpiredWaiverWarnings([issue]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0].expiredDaysAgo).toBe(5);
    expect(warnings[0].affectedIssue).toBeDefined();
  });

  it('should not return warnings for non-expired waivers', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const issue = createTestIssue({ id: 'non-expired' });

    const future = new Date();
    future.setDate(future.getDate() + 30);

    manager.addWaiver({
      stableId: issue.stableId,
      reason: 'Not expired yet',
      createdBy: 'test-user',
      expiresAt: future.toISOString(),
    });

    const warnings = manager.getExpiredWaiverWarnings([issue]);

    expect(warnings).toHaveLength(0);
  });
});

// =============================================================================
// filterUnwaivedIssues Tests
// =============================================================================

describe('filterUnwaivedIssues', () => {
  it('should return only issues without waivers', () => {
    const manager = createWaiverManager(TEST_FILE);
    manager.loadSync();

    const waivedIssue = createTestIssue({ id: 'waived-filter' });
    const unwaivedIssue1 = createTestIssue({ id: 'unwaived-1' });
    const unwaivedIssue2 = createTestIssue({ id: 'unwaived-2' });

    manager.addWaiver({
      stableId: waivedIssue.stableId,
      reason: 'Waived issue - will fix later',
      createdBy: 'test-user',
    });

    const filtered = manager.filterUnwaivedIssues([
      waivedIssue,
      unwaivedIssue1,
      unwaivedIssue2,
    ]);

    expect(filtered).toHaveLength(2);
    expect(filtered.map((i) => i.stableId)).not.toContain(waivedIssue.stableId);
  });
});

// =============================================================================
// Maintenance Operations Tests
// =============================================================================

describe('Maintenance Operations', () => {
  describe('updateExpiredStatus', () => {
    it('should mark expired waivers with expired status', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      manager.addWaiver({
        stableId: 'stable-expired',
        reason: 'Should be marked expired',
        createdBy: 'test-user',
        expiresAt: yesterday.toISOString(),
      });

      const count = manager.updateExpiredStatus();

      expect(count).toBe(1);

      const waivers = manager.listWaivers({ status: 'expired', includeExpired: true });
      expect(waivers).toHaveLength(1);
    });
  });

  describe('cleanupOldWaivers', () => {
    it('should remove old revoked waivers', () => {
      const manager = createWaiverManager(TEST_FILE, { autoSave: false });
      manager.loadSync();

      // Add and revoke a waiver
      const waiver = manager.addWaiver({
        stableId: 'stable-cleanup',
        reason: 'To be cleaned up',
        createdBy: 'test-user',
      });

      manager.revokeWaiver(waiver.id);

      // Force the createdAt to be old
      const collection = manager.getCollection();
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 100);
      collection.waivers[0].createdAt = oldDate.toISOString();

      const removed = manager.cleanupOldWaivers({ olderThanDays: 90 });

      expect(removed).toBe(1);
      expect(manager.listWaivers({ includeExpired: true })).toHaveLength(0);
    });

    it('should keep active waivers regardless of age', () => {
      const manager = createWaiverManager(TEST_FILE, { autoSave: false });
      manager.loadSync();

      manager.addWaiver({
        stableId: 'stable-keep',
        reason: 'Active waiver',
        createdBy: 'test-user',
      });

      // Force the createdAt to be old
      const collection = manager.getCollection();
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 100);
      collection.waivers[0].createdAt = oldDate.toISOString();

      const removed = manager.cleanupOldWaivers({ olderThanDays: 90 });

      expect(removed).toBe(0);
      expect(manager.listWaivers()).toHaveLength(1);
    });
  });
});

// =============================================================================
// Utility Functions Tests
// =============================================================================

describe('Utility Functions', () => {
  describe('isWaiverExpired', () => {
    it('should return true for expired waiver', () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      const waiver = {
        expiresAt: yesterday.toISOString(),
      } as Waiver;

      expect(isWaiverExpired(waiver)).toBe(true);
    });

    it('should return false for non-expired waiver', () => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);

      const waiver = {
        expiresAt: tomorrow.toISOString(),
      } as Waiver;

      expect(isWaiverExpired(waiver)).toBe(false);
    });

    it('should return false for waiver without expiry', () => {
      const waiver = {} as Waiver;

      expect(isWaiverExpired(waiver)).toBe(false);
    });
  });

  describe('getDaysUntilExpiry', () => {
    it('should return positive days for future expiry', () => {
      const future = new Date();
      future.setDate(future.getDate() + 10);

      const waiver = {
        expiresAt: future.toISOString(),
      } as Waiver;

      const days = getDaysUntilExpiry(waiver);

      expect(days).toBeGreaterThanOrEqual(9);
      expect(days).toBeLessThanOrEqual(11);
    });

    it('should return negative days for past expiry', () => {
      const past = new Date();
      past.setDate(past.getDate() - 5);

      const waiver = {
        expiresAt: past.toISOString(),
      } as Waiver;

      const days = getDaysUntilExpiry(waiver);

      expect(days).toBeLessThan(0);
    });

    it('should return null for waiver without expiry', () => {
      const waiver = {} as Waiver;

      expect(getDaysUntilExpiry(waiver)).toBeNull();
    });
  });

  describe('createExpiryDate', () => {
    it('should create date N days from now', () => {
      const expiry = createExpiryDate(30);
      const date = new Date(expiry);
      const now = new Date();

      const diffDays = Math.round(
        (date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );

      expect(diffDays).toBe(30);
    });
  });
});

// =============================================================================
// Factory Functions Tests
// =============================================================================

describe('Factory Functions', () => {
  describe('createWaiverManager', () => {
    it('should create manager with specified file path', () => {
      const manager = createWaiverManager(TEST_FILE);
      manager.loadSync();

      expect(fs.existsSync(TEST_FILE)).toBe(true);
    });
  });

  describe('createWaiverManagerInDir', () => {
    it('should create manager with default file name in directory', () => {
      const manager = createWaiverManagerInDir(TEST_DIR);
      manager.loadSync();

      expect(fs.existsSync(path.join(TEST_DIR, DEFAULT_WAIVER_FILE))).toBe(true);
    });
  });
});
