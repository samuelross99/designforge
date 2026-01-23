/**
 * Tests for DesignForge Known Debt Tracker
 *
 * @module designforge/__tests__/governance/debt-tracker
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  DebtTracker,
  createDebtTracker,
  createDebtTrackerInDir,
  isDebtOverdue,
  getDaysUntilTargetFix,
  createTargetFixDate,
  severityToPriority,
  DEFAULT_DEBT_FILE,
} from '../../lib/governance/debt-tracker';
import { type DetectedIssue } from '../../lib/types/checkers';
import { type KnownDebt } from '../../lib/types/governance';

// =============================================================================
// Test Helpers
// =============================================================================

const TEST_DIR = path.join(process.cwd(), '.test-debt');
const TEST_FILE = path.join(TEST_DIR, 'known-debt.json');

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
    message: 'Test issue message',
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
// DebtTracker Tests
// =============================================================================

describe('DebtTracker', () => {
  describe('constructor and loading', () => {
    it('should create file if missing when createIfMissing is true', () => {
      const tracker = createDebtTracker(TEST_FILE, { createIfMissing: true });
      tracker.loadSync();

      expect(fs.existsSync(TEST_FILE)).toBe(true);
    });

    it('should throw if file missing and createIfMissing is false', () => {
      const tracker = createDebtTracker(TEST_FILE, { createIfMissing: false });

      expect(() => tracker.loadSync()).toThrow('Debt file not found');
    });

    it('should load existing debt entries from file', () => {
      // Create file with existing debt entry
      const existingCollection = {
        version: 1,
        updatedAt: new Date().toISOString(),
        entries: [
          {
            id: crypto.randomUUID(),
            stableId: 'existing-stable-id',
            title: 'Existing debt',
            severity: 'medium',
            category: 'contrast',
            priority: 'p2',
            status: 'open',
            affectedRoutes: [],
            affectedBreakpoints: [],
            identifiedAt: new Date().toISOString(),
            identifiedBy: 'test',
            detectionCount: 1,
            notes: [],
          },
        ],
      };
      fs.writeFileSync(TEST_FILE, JSON.stringify(existingCollection, null, 2));

      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.getDebtByStableId('existing-stable-id');
      expect(debt).toBeDefined();
      expect(debt?.title).toBe('Existing debt');
    });

    it('should auto-save after mutations when autoSave is true', () => {
      const tracker = createDebtTracker(TEST_FILE, { autoSave: true });
      tracker.loadSync();

      tracker.addDebt({
        stableId: 'test-stable-id',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      // Read the file directly to verify save occurred
      const content = JSON.parse(fs.readFileSync(TEST_FILE, 'utf-8'));
      expect(content.entries).toHaveLength(1);
      expect(content.entries[0].stableId).toBe('test-stable-id');
    });

    it('should not auto-save when autoSave is false', () => {
      const tracker = createDebtTracker(TEST_FILE, { autoSave: false });
      tracker.loadSync();

      tracker.addDebt({
        stableId: 'test-stable-id',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      // Read the file directly
      const content = JSON.parse(fs.readFileSync(TEST_FILE, 'utf-8'));
      expect(content.entries).toHaveLength(0);
    });
  });

  describe('addDebt', () => {
    it('should add a debt entry with required fields', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'issue-1',
        title: 'Missing alt text',
        severity: 'high',
        category: 'accessibility',
      });

      expect(debt.id).toBeDefined();
      expect(debt.stableId).toBe('issue-1');
      expect(debt.title).toBe('Missing alt text');
      expect(debt.severity).toBe('high');
      expect(debt.category).toBe('accessibility');
      expect(debt.status).toBe('open');
    });

    it('should add a debt entry with optional fields', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const targetDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const debt = tracker.addDebt({
        stableId: 'issue-2',
        title: 'Low contrast text',
        severity: 'medium',
        category: 'contrast',
        description: 'Text on hero section has insufficient contrast',
        priority: 'p1',
        affectedRoutes: ['/home', '/about'],
        affectedBreakpoints: ['mobile', 'tablet'],
        identifiedBy: 'design-review',
        targetFixDate: targetDate,
        ticketRef: 'JIRA-123',
      });

      expect(debt.description).toBe('Text on hero section has insufficient contrast');
      expect(debt.priority).toBe('p1');
      expect(debt.affectedRoutes).toEqual(['/home', '/about']);
      expect(debt.affectedBreakpoints).toEqual(['mobile', 'tablet']);
      expect(debt.identifiedBy).toBe('design-review');
      expect(debt.targetFixDate).toBe(targetDate);
      expect(debt.ticketRef).toBe('JIRA-123');
    });

    it('should default to p3 priority when not specified', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test issue',
        severity: 'critical',
        category: 'accessibility',
      });

      // Default priority is p3 regardless of severity
      expect(debt.priority).toBe('p3');
    });

    it('should use specified priority when provided', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const p0 = tracker.addDebt({
        stableId: 'p0-1',
        title: 'P0 issue',
        severity: 'critical',
        category: 'accessibility',
        priority: 'p0',
      });

      const p1 = tracker.addDebt({
        stableId: 'p1-1',
        title: 'P1 issue',
        severity: 'high',
        category: 'contrast',
        priority: 'p1',
      });

      expect(p0.priority).toBe('p0');
      expect(p1.priority).toBe('p1');
    });
  });

  describe('addDebtFromIssue', () => {
    it('should create debt entry from detected issue', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const issue = createTestIssue({
        severity: 'high',
        category: 'accessibility',
        message: 'Missing aria-label on button',
      });

      const debt = tracker.addDebtFromIssue(issue);

      expect(debt.stableId).toBe(issue.stableId);
      expect(debt.title).toBe('Missing aria-label on button');
      expect(debt.severity).toBe('high');
      expect(debt.category).toBe('accessibility');
    });

    it('should map issue categories to debt categories', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      // Test categories that map to specific debt categories
      const contrastIssue = createTestIssue({ category: 'contrast' });
      expect(tracker.addDebtFromIssue(contrastIssue).category).toBe('contrast');

      const responsiveIssue = createTestIssue({ category: 'responsive' });
      expect(tracker.addDebtFromIssue(responsiveIssue).category).toBe('responsiveness');

      const interactionIssue = createTestIssue({ category: 'interaction' });
      expect(tracker.addDebtFromIssue(interactionIssue).category).toBe('touch-target');

      const typographyIssue = createTestIssue({ category: 'typography' });
      expect(tracker.addDebtFromIssue(typographyIssue).category).toBe('typography');

      const spacingIssue = createTestIssue({ category: 'spacing' });
      expect(tracker.addDebtFromIssue(spacingIssue).category).toBe('layout');

      const performanceIssue = createTestIssue({ category: 'performance' });
      expect(tracker.addDebtFromIssue(performanceIssue).category).toBe('performance');

      const seoIssue = createTestIssue({ category: 'seo' });
      expect(tracker.addDebtFromIssue(seoIssue).category).toBe('seo');

      // Test unmapped category defaults to 'other'
      const contentIssue = createTestIssue({ category: 'content' });
      expect(tracker.addDebtFromIssue(contentIssue).category).toBe('other');
    });

    it('should allow overriding title and other fields', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const issue = createTestIssue();
      const debt = tracker.addDebtFromIssue(issue, {
        title: 'Custom title for debt',
        priority: 'p0',
        ticketRef: 'JIRA-456',
        identifiedBy: 'manual-review',
      });

      expect(debt.title).toBe('Custom title for debt');
      expect(debt.priority).toBe('p0');
      expect(debt.ticketRef).toBe('JIRA-456');
      expect(debt.identifiedBy).toBe('manual-review');
    });
  });

  describe('getDebt and getDebtByStableId', () => {
    it('should get debt entry by ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const added = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const retrieved = tracker.getDebt(added.id);
      expect(retrieved).toBeDefined();
      expect(retrieved?.stableId).toBe('test-1');
    });

    it('should get debt entry by stable ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      tracker.addDebt({
        stableId: 'stable-123',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const retrieved = tracker.getDebtByStableId('stable-123');
      expect(retrieved).toBeDefined();
      expect(retrieved?.title).toBe('Test debt');
    });

    it('should return undefined for non-existent ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(tracker.getDebt('non-existent')).toBeUndefined();
      expect(tracker.getDebtByStableId('non-existent')).toBeUndefined();
    });

    it('should not return fixed or wont-fix items by stable ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'fixed-debt',
        title: 'Fixed debt',
        severity: 'medium',
        category: 'contrast',
      });

      tracker.markFixed(debt.id);

      expect(tracker.getDebtByStableId('fixed-debt')).toBeUndefined();
    });
  });

  describe('updateDebt', () => {
    it('should update debt entry fields', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Original title',
        severity: 'medium',
        category: 'contrast',
      });

      const updated = tracker.updateDebt(debt.id, {
        title: 'Updated title',
        priority: 'p0',
        ticketRef: 'TICKET-123',
      });

      expect(updated).toBeDefined();
      expect(updated?.title).toBe('Updated title');
      expect(updated?.priority).toBe('p0');
      expect(updated?.ticketRef).toBe('TICKET-123');
    });

    it('should update statusChangedAt when status changes', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const originalStatusChangedAt = debt.statusChangedAt;

      // Wait a tiny bit to ensure timestamp difference
      const updated = tracker.updateDebt(debt.id, { status: 'in-progress' });

      expect(updated?.status).toBe('in-progress');
      expect(updated?.statusChangedAt).not.toBe(originalStatusChangedAt);
    });

    it('should return undefined for non-existent ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const updated = tracker.updateDebt('non-existent', { title: 'New title' });
      expect(updated).toBeUndefined();
    });
  });

  describe('markFixed and markWontFix', () => {
    it('should mark debt as fixed', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const result = tracker.markFixed(debt.id);
      expect(result).toBe(true);

      const updated = tracker.getDebt(debt.id);
      expect(updated?.status).toBe('fixed');
    });

    it('should mark debt as wont-fix', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const result = tracker.markWontFix(debt.id);
      expect(result).toBe(true);

      const updated = tracker.getDebt(debt.id);
      expect(updated?.status).toBe('wont-fix');
    });

    it('should return false for non-existent ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(tracker.markFixed('non-existent')).toBe(false);
      expect(tracker.markWontFix('non-existent')).toBe(false);
    });
  });

  describe('addNote', () => {
    it('should add note to debt entry', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      const result = tracker.addNote(debt.id, 'This needs design review', 'reviewer');
      expect(result).toBe(true);

      const updated = tracker.getDebt(debt.id);
      expect(updated?.notes).toHaveLength(1);
      expect(updated?.notes[0].content).toBe('This needs design review');
      expect(updated?.notes[0].author).toBe('reviewer');
    });

    it('should return false for non-existent ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(tracker.addNote('non-existent', 'Note', 'author')).toBe(false);
    });
  });

  describe('incrementDetectionCount', () => {
    it('should increment detection count for debt entry', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      expect(debt.detectionCount).toBe(1);

      tracker.incrementDetectionCount('test-1');
      const updated = tracker.getDebtByStableId('test-1');
      expect(updated?.detectionCount).toBe(2);
    });

    it('should return false for non-existent stable ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(tracker.incrementDetectionCount('non-existent')).toBe(false);
    });
  });

  describe('deleteDebt', () => {
    it('should delete debt entry', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const debt = tracker.addDebt({
        stableId: 'test-1',
        title: 'Test debt',
        severity: 'medium',
        category: 'contrast',
      });

      expect(tracker.getCount()).toBe(1);

      const result = tracker.deleteDebt(debt.id);
      expect(result).toBe(true);
      expect(tracker.getCount()).toBe(0);
    });

    it('should return false for non-existent ID', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(tracker.deleteDebt('non-existent')).toBe(false);
    });
  });

  describe('listDebt', () => {
    let tracker: DebtTracker;

    beforeEach(() => {
      tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      // Add various debt entries
      tracker.addDebt({
        stableId: 'critical-1',
        title: 'Critical accessibility issue',
        severity: 'critical',
        category: 'accessibility',
        priority: 'p0',
      });

      tracker.addDebt({
        stableId: 'high-1',
        title: 'High contrast issue',
        severity: 'high',
        category: 'contrast',
        priority: 'p1',
      });

      tracker.addDebt({
        stableId: 'medium-1',
        title: 'Medium layout issue',
        severity: 'medium',
        category: 'layout',
        priority: 'p2',
        affectedRoutes: ['/home'],
        affectedBreakpoints: ['mobile'],
      });

      tracker.addDebt({
        stableId: 'low-1',
        title: 'Low typography issue',
        severity: 'low',
        category: 'typography',
        priority: 'p3',
        ticketRef: 'TICKET-1',
      });

      // Add an overdue debt
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7);
      tracker.addDebt({
        stableId: 'overdue-1',
        title: 'Overdue issue',
        severity: 'high',
        category: 'responsiveness',
        targetFixDate: pastDate.toISOString(),
      });
    });

    it('should list all active debt entries', () => {
      const all = tracker.listDebt();
      expect(all).toHaveLength(5);
    });

    it('should filter by severity', () => {
      const high = tracker.listDebt({ severity: ['high'] });
      expect(high).toHaveLength(2); // high-1 and overdue-1

      const critical = tracker.listDebt({ severity: ['critical'] });
      expect(critical).toHaveLength(1);
    });

    it('should filter by category', () => {
      const contrast = tracker.listDebt({ category: ['contrast'] });
      expect(contrast).toHaveLength(1);
      expect(contrast[0].title).toBe('High contrast issue');
    });

    it('should filter by priority', () => {
      const highPriority = tracker.listDebt({ priority: ['p0', 'p1'] });
      expect(highPriority).toHaveLength(2); // critical (p0), high (p1)
    });

    it('should filter by overdue only', () => {
      const overdue = tracker.listDebt({ overdueOnly: true });
      expect(overdue).toHaveLength(1);
      expect(overdue[0].title).toBe('Overdue issue');
    });

    it('should filter by tickets only', () => {
      const withTicket = tracker.listDebt({ withTicketOnly: true });
      expect(withTicket).toHaveLength(1);
      expect(withTicket[0].title).toBe('Low typography issue');
    });

    it('should filter by route', () => {
      const homeRoute = tracker.listDebt({ route: '/home' });
      expect(homeRoute).toHaveLength(1);
      expect(homeRoute[0].title).toBe('Medium layout issue');
    });

    it('should filter by breakpoint', () => {
      const mobile = tracker.listDebt({ breakpoint: 'mobile' });
      expect(mobile).toHaveLength(1);
      expect(mobile[0].title).toBe('Medium layout issue');
    });

    it('should exclude fixed and wont-fix by default', () => {
      const debt = tracker.listDebt()[0];
      tracker.markFixed(debt.id);

      const active = tracker.listDebt();
      expect(active).toHaveLength(4);
    });

    it('should include fixed when explicitly requested', () => {
      const debt = tracker.listDebt()[0];
      tracker.markFixed(debt.id);

      const withFixed = tracker.listDebt({ status: ['open', 'in-progress', 'fixed'] });
      expect(withFixed).toHaveLength(5);
    });
  });

  describe('getCount, getOverdue, getHighPriority, getBySeverity, getByCategory', () => {
    let tracker: DebtTracker;

    beforeEach(() => {
      tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      tracker.addDebt({
        stableId: 'critical-1',
        title: 'Critical issue',
        severity: 'critical',
        category: 'accessibility',
        priority: 'p0',
      });

      tracker.addDebt({
        stableId: 'high-1',
        title: 'High issue',
        severity: 'high',
        category: 'contrast',
        priority: 'p1',
      });

      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);
      tracker.addDebt({
        stableId: 'overdue-1',
        title: 'Overdue issue',
        severity: 'medium',
        category: 'layout',
        targetFixDate: pastDate.toISOString(),
      });
    });

    it('should return correct count', () => {
      expect(tracker.getCount()).toBe(3);
    });

    it('should return count with filter', () => {
      expect(tracker.getCount({ severity: ['critical'] })).toBe(1);
    });

    it('should return overdue items', () => {
      const overdue = tracker.getOverdue();
      expect(overdue).toHaveLength(1);
      expect(overdue[0].title).toBe('Overdue issue');
    });

    it('should return high priority items', () => {
      const highPriority = tracker.getHighPriority();
      expect(highPriority).toHaveLength(2);
    });

    it('should return items by severity', () => {
      const critical = tracker.getBySeverity('critical');
      expect(critical).toHaveLength(1);
    });

    it('should return items by category', () => {
      const contrast = tracker.getByCategory('contrast');
      expect(contrast).toHaveLength(1);
    });
  });

  describe('isKnownDebt', () => {
    it('should return true for known debt issue', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const issue = createTestIssue();
      tracker.addDebtFromIssue(issue);

      expect(tracker.isKnownDebt(issue)).toBe(true);
    });

    it('should return false for unknown issue', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      const issue = createTestIssue();
      expect(tracker.isKnownDebt(issue)).toBe(false);
    });
  });

  describe('getSummary', () => {
    it('should return debt summary', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      tracker.addDebt({
        stableId: 'crit-1',
        title: 'Critical',
        severity: 'critical',
        category: 'accessibility',
      });
      tracker.addDebt({
        stableId: 'high-1',
        title: 'High',
        severity: 'high',
        category: 'contrast',
      });
      tracker.addDebt({
        stableId: 'high-2',
        title: 'High 2',
        severity: 'high',
        category: 'contrast',
      });

      const summary = tracker.getSummary();

      expect(summary.total).toBe(3);
      expect(summary.bySeverity.critical).toBe(1);
      expect(summary.bySeverity.high).toBe(2);
      expect(summary.byCategory.accessibility).toBe(1);
      expect(summary.byCategory.contrast).toBe(2);
    });
  });

  describe('generateReport', () => {
    it('should generate debt report with markdown', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      // Add some debt
      tracker.addDebt({
        stableId: 'critical-1',
        title: 'Critical accessibility issue',
        severity: 'critical',
        category: 'accessibility',
        priority: 'p0',
      });

      // Add overdue debt
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 7);
      tracker.addDebt({
        stableId: 'overdue-1',
        title: 'Overdue contrast issue',
        severity: 'high',
        category: 'contrast',
        targetFixDate: pastDate.toISOString(),
        ticketRef: 'JIRA-123',
      });

      const report = tracker.generateReport();

      expect(report.total).toBe(2);
      expect(report.generatedAt).toBeDefined();
      expect(report.overdue).toHaveLength(1);
      expect(report.highPriority).toHaveLength(1); // Only critical (p0) since overdue doesn't have explicit p1
      expect(report.markdown).toContain('## Known Design Debt Report');
      expect(report.markdown).toContain('**Total Active Debt:** 2');
      expect(report.markdown).toContain('### Overdue Items');
      expect(report.markdown).toContain('### High Priority (P0/P1)');
    });
  });
});

// =============================================================================
// Factory Function Tests
// =============================================================================

describe('Factory functions', () => {
  describe('createDebtTracker', () => {
    it('should create tracker with specified file path', () => {
      const tracker = createDebtTracker(TEST_FILE);
      tracker.loadSync();

      expect(fs.existsSync(TEST_FILE)).toBe(true);
    });
  });

  describe('createDebtTrackerInDir', () => {
    it('should create tracker with default file name in directory', () => {
      const tracker = createDebtTrackerInDir(TEST_DIR);
      tracker.loadSync();

      const expectedPath = path.join(TEST_DIR, DEFAULT_DEBT_FILE);
      expect(fs.existsSync(expectedPath)).toBe(true);
    });
  });
});

// =============================================================================
// Utility Function Tests
// =============================================================================

describe('Utility functions', () => {
  describe('isDebtOverdue', () => {
    it('should return true for overdue debt', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);

      const debt = {
        targetFixDate: pastDate.toISOString(),
      } as KnownDebt;

      expect(isDebtOverdue(debt)).toBe(true);
    });

    it('should return false for future target date', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      const debt = {
        targetFixDate: futureDate.toISOString(),
      } as KnownDebt;

      expect(isDebtOverdue(debt)).toBe(false);
    });

    it('should return false for debt without target date', () => {
      const debt = {} as KnownDebt;
      expect(isDebtOverdue(debt)).toBe(false);
    });
  });

  describe('getDaysUntilTargetFix', () => {
    it('should return positive days for future date', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 7);

      const debt = {
        targetFixDate: futureDate.toISOString(),
      } as KnownDebt;

      const days = getDaysUntilTargetFix(debt);
      expect(days).toBeGreaterThanOrEqual(6);
      expect(days).toBeLessThanOrEqual(8);
    });

    it('should return negative days for past date', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 3);

      const debt = {
        targetFixDate: pastDate.toISOString(),
      } as KnownDebt;

      const days = getDaysUntilTargetFix(debt);
      expect(days).toBeLessThanOrEqual(-2);
      expect(days).toBeGreaterThanOrEqual(-4);
    });

    it('should return null for debt without target date', () => {
      const debt = {} as KnownDebt;
      expect(getDaysUntilTargetFix(debt)).toBeNull();
    });
  });

  describe('createTargetFixDate', () => {
    it('should create date N days from now', () => {
      const targetDate = createTargetFixDate(7);
      const parsed = new Date(targetDate);
      const now = new Date();
      const diffDays = Math.round(
        (parsed.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );

      expect(diffDays).toBeGreaterThanOrEqual(6);
      expect(diffDays).toBeLessThanOrEqual(8);
    });
  });

  describe('severityToPriority', () => {
    it('should map severity to priority', () => {
      expect(severityToPriority('critical')).toBe('p0');
      expect(severityToPriority('high')).toBe('p1');
      expect(severityToPriority('medium')).toBe('p2');
      expect(severityToPriority('low')).toBe('p3');
      expect(severityToPriority('unknown')).toBe('p4');
    });
  });
});

// =============================================================================
// Acceptance Criteria Tests
// =============================================================================

describe('Acceptance Criteria', () => {
  it('should increase debt count when adding entry and be queryable by stableId', () => {
    // Story 57: Adding a debt entry increases debt counts and can be queried by stableId
    const tracker = createDebtTracker(TEST_FILE);
    tracker.loadSync();

    // Initial count should be 0
    expect(tracker.getCount()).toBe(0);

    // Add first debt entry
    const debt1 = tracker.addDebt({
      stableId: 'issue-stable-id-1',
      title: 'First debt entry',
      severity: 'high',
      category: 'accessibility',
    });

    // Count should increase to 1
    expect(tracker.getCount()).toBe(1);

    // Should be queryable by stableId
    const retrieved1 = tracker.getDebtByStableId('issue-stable-id-1');
    expect(retrieved1).toBeDefined();
    expect(retrieved1?.id).toBe(debt1.id);
    expect(retrieved1?.title).toBe('First debt entry');

    // Add second debt entry
    const debt2 = tracker.addDebt({
      stableId: 'issue-stable-id-2',
      title: 'Second debt entry',
      severity: 'medium',
      category: 'contrast',
    });

    // Count should increase to 2
    expect(tracker.getCount()).toBe(2);

    // Both should be queryable by stableId
    const retrieved2 = tracker.getDebtByStableId('issue-stable-id-2');
    expect(retrieved2).toBeDefined();
    expect(retrieved2?.id).toBe(debt2.id);
    expect(retrieved2?.title).toBe('Second debt entry');

    // Original still queryable
    expect(tracker.getDebtByStableId('issue-stable-id-1')).toBeDefined();
  });
});
