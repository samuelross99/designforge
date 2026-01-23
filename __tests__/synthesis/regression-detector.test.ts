/**
 * Tests for the regression detector module.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  detectRegressions,
  filterByStatus,
  getNewIssues,
  getRegressions,
  getBlockingIssues,
  getSuppressedIssues,
  hasRegressions,
  hasNewIssues,
  hasBlockingIssues,
  toStandardStatus,
  updateHistoricalTracking,
  createEmptyTracking,
  DEFAULT_REGRESSION_CONFIG,
  type RegressionDetectionResult,
  type HistoricalIssueTracking,
} from '../../lib/synthesis/regression-detector';
import type { DetectedIssue, AcceptedIssue } from '../../lib/types/checkers';
import type { BaselineManifest } from '../../lib/types/baseline';
import type { Waiver, KnownDebt } from '../../lib/types/governance';

// =============================================================================
// Test Fixtures
// =============================================================================

function createIssue(overrides: Partial<DetectedIssue> & { id?: string } = {}): DetectedIssue {
  const id = overrides.id || crypto.randomUUID();
  // Remove id from overrides before spreading since it's not part of the schema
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
    category: 'accessibility',
    message: 'Test issue',
    url: 'https://example.com',
    lastSeenAt: new Date().toISOString(),
    acknowledged: false,
    ...rest,
  };
}

function createAcceptedIssue(
  fingerprint: string,
  overrides: Partial<AcceptedIssue> = {}
): AcceptedIssue {
  return {
    matchTier: 'tier1',
    fingerprint,
    reason: 'Test acceptance',
    acceptedBy: 'test-user',
    acceptedAt: new Date().toISOString(),
    ...overrides,
  };
}

function createWaiver(
  stableId: string,
  overrides: Partial<Waiver> = {}
): Waiver {
  return {
    id: crypto.randomUUID(),
    stableId,
    reason: 'Test waiver reason',
    createdBy: 'test-user',
    createdAt: new Date().toISOString(),
    status: 'active',
    scope: { isGlobal: true, routes: [], breakpoints: [], pageTypes: [], checkers: [] },
    applicationCount: 0,
    ...overrides,
  };
}

function createKnownDebt(
  stableId: string,
  overrides: Partial<KnownDebt> = {}
): KnownDebt {
  return {
    id: crypto.randomUUID(),
    stableId,
    title: 'Test debt',
    severity: 'medium',
    category: 'accessibility',
    priority: 'p3',
    identifiedAt: new Date().toISOString(),
    status: 'open',
    affectedRoutes: [],
    affectedBreakpoints: [],
    notes: [],
    detectionCount: 1,
    ...overrides,
  };
}

function createBaselineManifest(
  acceptedIssues: AcceptedIssue[] = []
): BaselineManifest {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    version: '1.0.0',
    source: {
      baseUrl: 'https://example.com',
      environment: 'local',
    },
    pages: [],
    masks: [],
    acceptedIssues,
    createdAt: now,
    updatedAt: now,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('detectRegressions', () => {
  it('should return empty result for empty input', () => {
    const result = detectRegressions([]);

    expect(result.issues).toHaveLength(0);
    expect(result.summary.totalCurrent).toBe(0);
    expect(result.summary.totalBaseline).toBe(0);
  });

  it('should classify issues as new when no baseline exists', () => {
    const issues = [createIssue()];
    const result = detectRegressions(issues);

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].status).toBe('new');
    expect(result.issues[0].wasInBaseline).toBe(false);
    expect(result.issues[0].isInCurrent).toBe(true);
    expect(result.summary.new).toBe(1);
  });

  it('should classify issues as new when not in baseline', () => {
    const issues = [createIssue()];
    const baseline = createBaselineManifest();
    const result = detectRegressions(issues, baseline);

    expect(result.issues[0].status).toBe('new');
    expect(result.summary.new).toBe(1);
  });

  it('should classify issues as unchanged when in baseline', () => {
    const issue = createIssue();
    const accepted = createAcceptedIssue(issue.fingerprints.tier1);
    const baseline = createBaselineManifest([accepted]);

    const result = detectRegressions([issue], baseline);

    // When in baseline accepted issues, it's classified as 'accepted'
    expect(result.issues[0].status).toBe('accepted');
    expect(result.issues[0].wasInBaseline).toBe(true);
    expect(result.issues[0].isInCurrent).toBe(true);
  });

  it('should classify resolved issues in baseline but not in current', () => {
    const accepted = createAcceptedIssue('resolved-issue-id');
    const baseline = createBaselineManifest([accepted]);

    // No current issues
    const result = detectRegressions([], baseline);

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].status).toBe('resolved');
    expect(result.issues[0].wasInBaseline).toBe(true);
    expect(result.issues[0].isInCurrent).toBe(false);
    expect(result.summary.resolved).toBe(1);
  });

  it('should classify reintroduced issue as regression', () => {
    const issue = createIssue();
    const tier1 = issue.fingerprints.tier1;

    // Historical tracking shows this was resolved
    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [tier1]: {
          stableId: tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: true,
          resolvedAt: '2024-01-02T00:00:00Z',
        },
      },
      updatedAt: new Date().toISOString(),
    };

    const result = detectRegressions([issue], undefined, [], [], tracking);

    expect(result.issues[0].status).toBe('regression');
    expect(result.summary.regressions).toBe(1);
  });

  it('should classify issue with active waiver as waived', () => {
    const issue = createIssue();
    const waiver = createWaiver(issue.fingerprints.tier1);

    const result = detectRegressions([issue], undefined, [waiver]);

    expect(result.issues[0].status).toBe('waived');
    expect(result.issues[0].waiver).toBe(waiver);
    expect(result.summary.waived).toBe(1);
  });

  it('should not waive issue with expired waiver', () => {
    const issue = createIssue();
    const waiver = createWaiver(issue.fingerprints.tier1, {
      expiresAt: '2020-01-01T00:00:00Z', // Expired
    });

    const result = detectRegressions([issue], undefined, [waiver]);

    expect(result.issues[0].status).toBe('new');
    expect(result.expiredWaiverWarnings).toHaveLength(1);
    expect(result.expiredWaiverWarnings[0].stableId).toBe(issue.fingerprints.tier1);
  });

  it('should classify issue with known debt as known-debt', () => {
    const issue = createIssue();
    const debt = createKnownDebt(issue.fingerprints.tier1);

    const result = detectRegressions([issue], undefined, [], [debt]);

    expect(result.issues[0].status).toBe('known-debt');
    expect(result.issues[0].knownDebt).toBe(debt);
    expect(result.summary.knownDebt).toBe(1);
  });

  it('should not classify fixed debt as known-debt', () => {
    const issue = createIssue();
    const debt = createKnownDebt(issue.fingerprints.tier1, {
      status: 'fixed',
    });

    const result = detectRegressions([issue], undefined, [], [debt]);

    expect(result.issues[0].status).toBe('new');
    expect(result.summary.knownDebt).toBe(0);
  });

  it('should prioritize waiver over known debt', () => {
    const issue = createIssue();
    const waiver = createWaiver(issue.fingerprints.tier1);
    const debt = createKnownDebt(issue.fingerprints.tier1);

    const result = detectRegressions([issue], undefined, [waiver], [debt]);

    expect(result.issues[0].status).toBe('waived');
  });

  it('should use configured matching tier', () => {
    const issue1 = createIssue({ id: 'issue-1' });
    const issue2 = createIssue({
      id: 'issue-2',
      fingerprints: {
        tier1: issue1.fingerprints.tier1, // Same tier1
        tier2: 'different-tier2',
        tier3: 'different-tier3',
      },
    });

    // Using tier1 should match
    const accepted = createAcceptedIssue(issue1.fingerprints.tier1);
    const baseline = createBaselineManifest([accepted]);

    const result = detectRegressions([issue2], baseline, [], [], undefined, {
      matchingTier: 'tier1',
    });

    expect(result.issues[0].status).toBe('accepted');
  });

  it('should include resolved issues when configured', () => {
    const accepted = createAcceptedIssue('old-issue');
    const baseline = createBaselineManifest([accepted]);

    const resultIncluded = detectRegressions([], baseline, [], [], undefined, {
      includeResolved: true,
    });
    const resultExcluded = detectRegressions([], baseline, [], [], undefined, {
      includeResolved: false,
    });

    expect(resultIncluded.issues).toHaveLength(1);
    expect(resultExcluded.issues).toHaveLength(0);
  });
});

describe('filterByStatus', () => {
  let result: RegressionDetectionResult;

  beforeEach(() => {
    const issues = [
      createIssue({ id: 'new-1' }),
      createIssue({ id: 'new-2' }),
    ];
    const waiver = createWaiver(issues[1].fingerprints.tier1);
    result = detectRegressions(issues, undefined, [waiver]);
  });

  it('should filter by single status', () => {
    const newIssues = filterByStatus(result, ['new']);
    expect(newIssues).toHaveLength(1);
    expect(newIssues[0].status).toBe('new');
  });

  it('should filter by multiple statuses', () => {
    const filtered = filterByStatus(result, ['new', 'waived']);
    expect(filtered).toHaveLength(2);
  });
});

describe('getNewIssues', () => {
  it('should return only new issues', () => {
    const issues = [createIssue(), createIssue()];
    const result = detectRegressions(issues);

    const newIssues = getNewIssues(result);
    expect(newIssues).toHaveLength(2);
    expect(newIssues.every((i) => i.status === 'new')).toBe(true);
  });
});

describe('getRegressions', () => {
  it('should return only regression issues', () => {
    const issue = createIssue();
    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [issue.fingerprints.tier1]: {
          stableId: issue.fingerprints.tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: true,
          resolvedAt: '2024-01-02T00:00:00Z',
        },
      },
      updatedAt: new Date().toISOString(),
    };

    const result = detectRegressions([issue], undefined, [], [], tracking);
    const regressions = getRegressions(result);

    expect(regressions).toHaveLength(1);
    expect(regressions[0].status).toBe('regression');
  });
});

describe('getBlockingIssues', () => {
  it('should return new and regression issues', () => {
    const newIssue = createIssue({ id: 'new' });
    const regressionIssue = createIssue({ id: 'regression' });

    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [regressionIssue.fingerprints.tier1]: {
          stableId: regressionIssue.fingerprints.tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: true,
          resolvedAt: '2024-01-02T00:00:00Z',
        },
      },
      updatedAt: new Date().toISOString(),
    };

    const result = detectRegressions([newIssue, regressionIssue], undefined, [], [], tracking);
    const blocking = getBlockingIssues(result);

    expect(blocking).toHaveLength(2);
  });
});

describe('getSuppressedIssues', () => {
  it('should return waived, known-debt, and accepted issues', () => {
    const waivedIssue = createIssue({ id: 'waived' });
    const debtIssue = createIssue({ id: 'debt' });
    const acceptedIssue = createIssue({ id: 'accepted' });

    const waiver = createWaiver(waivedIssue.fingerprints.tier1);
    const debt = createKnownDebt(debtIssue.fingerprints.tier1);
    const accepted = createAcceptedIssue(acceptedIssue.fingerprints.tier1);
    const baseline = createBaselineManifest([accepted]);

    const result = detectRegressions(
      [waivedIssue, debtIssue, acceptedIssue],
      baseline,
      [waiver],
      [debt]
    );
    const suppressed = getSuppressedIssues(result);

    expect(suppressed).toHaveLength(3);
  });
});

describe('hasRegressions', () => {
  it('should return true when regressions exist', () => {
    const issue = createIssue();
    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [issue.fingerprints.tier1]: {
          stableId: issue.fingerprints.tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: true,
          resolvedAt: '2024-01-02T00:00:00Z',
        },
      },
      updatedAt: new Date().toISOString(),
    };

    const result = detectRegressions([issue], undefined, [], [], tracking);
    expect(hasRegressions(result)).toBe(true);
  });

  it('should return false when no regressions', () => {
    const result = detectRegressions([createIssue()]);
    expect(hasRegressions(result)).toBe(false);
  });
});

describe('hasNewIssues', () => {
  it('should return true when new issues exist', () => {
    const result = detectRegressions([createIssue()]);
    expect(hasNewIssues(result)).toBe(true);
  });

  it('should return false when no new issues', () => {
    const result = detectRegressions([]);
    expect(hasNewIssues(result)).toBe(false);
  });
});

describe('hasBlockingIssues', () => {
  it('should return true when new issues exist', () => {
    const result = detectRegressions([createIssue()]);
    expect(hasBlockingIssues(result)).toBe(true);
  });

  it('should return true when regressions exist', () => {
    const issue = createIssue();
    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [issue.fingerprints.tier1]: {
          stableId: issue.fingerprints.tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: true,
          resolvedAt: '2024-01-02T00:00:00Z',
        },
      },
      updatedAt: new Date().toISOString(),
    };

    const result = detectRegressions([issue], undefined, [], [], tracking);
    expect(hasBlockingIssues(result)).toBe(true);
  });

  it('should return false when only waived issues', () => {
    const issue = createIssue();
    const waiver = createWaiver(issue.fingerprints.tier1);

    const result = detectRegressions([issue], undefined, [waiver]);
    expect(hasBlockingIssues(result)).toBe(false);
  });
});

describe('toStandardStatus', () => {
  it('should map known-debt to accepted', () => {
    expect(toStandardStatus('known-debt')).toBe('accepted');
  });

  it('should map waived to accepted', () => {
    expect(toStandardStatus('waived')).toBe('accepted');
  });

  it('should preserve standard statuses', () => {
    expect(toStandardStatus('new')).toBe('new');
    expect(toStandardStatus('resolved')).toBe('resolved');
    expect(toStandardStatus('regression')).toBe('regression');
    expect(toStandardStatus('unchanged')).toBe('unchanged');
    expect(toStandardStatus('accepted')).toBe('accepted');
  });
});

describe('updateHistoricalTracking', () => {
  it('should add new issues to tracking', () => {
    const issue = createIssue();
    const result = detectRegressions([issue]);

    const tracking = updateHistoricalTracking(undefined, result, 'run-1');

    expect(tracking.issues[issue.fingerprints.tier1]).toBeDefined();
    expect(tracking.issues[issue.fingerprints.tier1].runIds).toContain('run-1');
  });

  it('should update existing issues', () => {
    const issue = createIssue();
    const tier1 = issue.fingerprints.tier1;

    const existingTracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [tier1]: {
          stableId: tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: false,
        },
      },
      updatedAt: '2024-01-01T00:00:00Z',
    };

    const result = detectRegressions([issue]);
    const tracking = updateHistoricalTracking(existingTracking, result, 'run-2');

    expect(tracking.issues[tier1].runIds).toEqual(['run-1', 'run-2']);
    expect(tracking.issues[tier1].firstDetectedAt).toBe('2024-01-01T00:00:00Z');
  });

  it('should mark resolved issues', () => {
    const accepted = createAcceptedIssue('resolved-id');
    const baseline = createBaselineManifest([accepted]);

    const existingTracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        'resolved-id': {
          stableId: 'resolved-id',
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-01T00:00:00Z',
          runIds: ['run-1'],
          wasResolved: false,
        },
      },
      updatedAt: '2024-01-01T00:00:00Z',
    };

    // No current issues means the baseline issue is resolved
    const result = detectRegressions([], baseline);
    const tracking = updateHistoricalTracking(existingTracking, result, 'run-2');

    expect(tracking.issues['resolved-id'].wasResolved).toBe(true);
    expect(tracking.issues['resolved-id'].resolvedAt).toBeDefined();
  });
});

describe('createEmptyTracking', () => {
  it('should create valid empty tracking object', () => {
    const tracking = createEmptyTracking();

    expect(tracking.version).toBe(1);
    expect(tracking.issues).toEqual({});
    expect(tracking.updatedAt).toBeDefined();
  });
});

describe('DEFAULT_REGRESSION_CONFIG', () => {
  it('should have sensible defaults', () => {
    expect(DEFAULT_REGRESSION_CONFIG.matchingTier).toBe('tier2');
    expect(DEFAULT_REGRESSION_CONFIG.checkWaiverExpiry).toBe(true);
    expect(DEFAULT_REGRESSION_CONFIG.includeResolved).toBe(true);
  });
});

describe('Acceptance Criteria', () => {
  it('should classify reintroduced issue previously resolved as regression', () => {
    // This is the core acceptance criteria for Story 54
    const issue = createIssue({ id: 'flaky-button-issue' });
    const tier1 = issue.fingerprints.tier1;

    // Simulate historical tracking where issue was found and later resolved
    const tracking: HistoricalIssueTracking = {
      version: 1,
      issues: {
        [tier1]: {
          stableId: tier1,
          firstDetectedAt: '2024-01-01T00:00:00Z',
          lastSeenAt: '2024-01-15T00:00:00Z',
          runIds: ['run-1', 'run-2', 'run-3'],
          wasResolved: true,
          resolvedAt: '2024-01-20T00:00:00Z',
        },
      },
      updatedAt: '2024-01-20T00:00:00Z',
    };

    // Now the issue reappears
    const result = detectRegressions([issue], undefined, [], [], tracking);

    // Verify it's classified as regression
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].status).toBe('regression');
    expect(result.issues[0].reason).toContain('Previously resolved');
    expect(result.issues[0].reason).toContain('reappeared');
    expect(result.summary.regressions).toBe(1);
    expect(hasRegressions(result)).toBe(true);
  });
});
