/**
 * Tests for DesignForge Issue Deduplicator
 *
 * @module designforge/__tests__/synthesis/deduplicator.test
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  deduplicateIssues,
  isSameIssue,
  extractUniqueIssues,
  groupByChecker,
  groupBySeverity,
  groupByUrl,
  groupByBreakpoint,
  DEFAULT_DEDUP_CONFIG,
  type DeduplicationConfig,
} from '../../lib/synthesis/deduplicator';
import type { DetectedIssue } from '../../lib/types/checkers';

// =============================================================================
// Test Fixtures
// =============================================================================

/**
 * Create a test issue with specified overrides.
 */
function createTestIssue(overrides: Partial<DetectedIssue> = {}): DetectedIssue {
  const baseId = overrides.stableId || 'test-stable-id';
  const checkerName = overrides.checkerName || 'test-checker';
  const ruleId = overrides.ruleId || 'test-rule';
  const url = overrides.url || 'https://example.com/page';
  const breakpoint = overrides.breakpoint || 'desktop';

  return {
    stableId: baseId,
    fingerprints: {
      tier1: `${checkerName}:${ruleId}:example.com`,
      tier2: `${checkerName}:${ruleId}:${url}:${breakpoint}`,
      tier3: `${checkerName}:${ruleId}:${url}:${breakpoint}:100:200`,
    },
    checkerName,
    ruleId,
    severity: 'medium',
    category: 'accessibility',
    url,
    breakpoint,
    message: 'Test issue message',
    lastSeenAt: new Date().toISOString(),
    acknowledged: false,
    ...overrides,
  };
}

/**
 * Create multiple issues with same tier-2 fingerprint but different breakpoints.
 */
function createDuplicateIssuesAcrossBreakpoints(): DetectedIssue[] {
  const baseFingerprint = 'axe-checker:color-contrast:example.com';

  return [
    createTestIssue({
      stableId: 'issue-mobile',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:mobile:100:200`,
      },
      checkerName: 'axe-checker',
      ruleId: 'color-contrast',
      severity: 'high',
      breakpoint: 'mobile',
      url: 'https://example.com/home',
    }),
    createTestIssue({
      stableId: 'issue-tablet',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:tablet:100:200`,
      },
      checkerName: 'axe-checker',
      ruleId: 'color-contrast',
      severity: 'high',
      breakpoint: 'tablet',
      url: 'https://example.com/home',
    }),
    createTestIssue({
      stableId: 'issue-desktop',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:desktop:100:200`,
      },
      checkerName: 'axe-checker',
      ruleId: 'color-contrast',
      severity: 'high',
      breakpoint: 'desktop',
      url: 'https://example.com/home',
    }),
  ];
}

/**
 * Create issues with different severities for tie-breaking tests.
 */
function createIssuesWithDifferentSeverities(): DetectedIssue[] {
  const baseFingerprint = 'test-checker:test-rule:example.com';

  return [
    createTestIssue({
      stableId: 'issue-low',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:mobile:low`,
      },
      severity: 'low',
      breakpoint: 'mobile',
    }),
    createTestIssue({
      stableId: 'issue-critical',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:mobile:critical`,
      },
      severity: 'critical',
      breakpoint: 'mobile',
    }),
    createTestIssue({
      stableId: 'issue-medium',
      fingerprints: {
        tier1: baseFingerprint,
        tier2: baseFingerprint,
        tier3: `${baseFingerprint}:mobile:medium`,
      },
      severity: 'medium',
      breakpoint: 'mobile',
    }),
  ];
}

// =============================================================================
// Deduplication Tests
// =============================================================================

describe('deduplicateIssues', () => {
  it('should return empty result for empty input', () => {
    const result = deduplicateIssues([]);

    expect(result.issues).toEqual([]);
    expect(result.originalCount).toBe(0);
    expect(result.finalCount).toBe(0);
    expect(result.deduplicationRatio).toBe(1);
  });

  it('should handle single issue without modification', () => {
    const issue = createTestIssue();
    const result = deduplicateIssues([issue]);

    expect(result.issues).toHaveLength(1);
    expect(result.originalCount).toBe(1);
    expect(result.finalCount).toBe(1);
    expect(result.deduplicationRatio).toBe(1);
    expect(result.issues[0].representative).toEqual(issue);
    expect(result.issues[0].instanceCount).toBe(1);
  });

  it('should deduplicate issues with same tier-2 fingerprint across breakpoints', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, { tier: 'tier2' });

    expect(result.issues).toHaveLength(1);
    expect(result.originalCount).toBe(3);
    expect(result.finalCount).toBe(1);
    expect(result.deduplicationRatio).toBeCloseTo(1 / 3);
    expect(result.issues[0].instanceCount).toBe(3);
    expect(result.issues[0].affectedBreakpoints).toContain('mobile');
    expect(result.issues[0].affectedBreakpoints).toContain('tablet');
    expect(result.issues[0].affectedBreakpoints).toContain('desktop');
  });

  it('should keep issues separate when using tier-3 fingerprint', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, { tier: 'tier3' });

    expect(result.issues).toHaveLength(3);
    expect(result.originalCount).toBe(3);
    expect(result.finalCount).toBe(3);
    expect(result.deduplicationRatio).toBe(1);
  });

  it('should use default tier-2 for grouping', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues);

    expect(result.config.tier).toBe('tier2');
    expect(result.issues).toHaveLength(1);
  });

  it('should select higher severity as representative', () => {
    const issues = createIssuesWithDifferentSeverities();
    const result = deduplicateIssues(issues, { tier: 'tier2' });

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].representative.severity).toBe('critical');
  });

  it('should prefer desktop breakpoint when severities are equal', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, {
      tier: 'tier2',
      breakpointPreference: ['desktop', 'tablet', 'mobile'],
    });

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].representative.breakpoint).toBe('desktop');
  });

  it('should respect custom breakpoint preference order', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, {
      tier: 'tier2',
      breakpointPreference: ['mobile', 'tablet', 'desktop'],
    });

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].representative.breakpoint).toBe('mobile');
  });

  it('should track all affected breakpoints', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, {
      tier: 'tier2',
      trackAffectedBreakpoints: true,
    });

    expect(result.issues[0].affectedBreakpoints).toHaveLength(3);
    expect(result.issues[0].affectedBreakpoints.sort()).toEqual([
      'desktop',
      'mobile',
      'tablet',
    ]);
  });

  it('should merge evidence when configured', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, {
      tier: 'tier2',
      mergeEvidence: true,
    });

    expect(result.issues[0].mergedEvidence).toHaveLength(3);
  });

  it('should not merge evidence when disabled', () => {
    const issues = createDuplicateIssuesAcrossBreakpoints();
    const result = deduplicateIssues(issues, {
      tier: 'tier2',
      mergeEvidence: false,
    });

    expect(result.issues[0].mergedEvidence).toHaveLength(0);
  });

  it('should track all affected URLs', () => {
    const issues = [
      createTestIssue({
        fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff1' },
        url: 'https://example.com/page1',
      }),
      createTestIssue({
        fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff2' },
        url: 'https://example.com/page2',
      }),
    ];
    const result = deduplicateIssues(issues, { tier: 'tier2' });

    expect(result.issues[0].affectedUrls).toHaveLength(2);
    expect(result.issues[0].affectedUrls).toContain('https://example.com/page1');
    expect(result.issues[0].affectedUrls).toContain('https://example.com/page2');
  });

  it('should sort results by severity then instance count', () => {
    const issues = [
      // Group 1: 2 low severity issues
      createTestIssue({
        fingerprints: { tier1: 'g1', tier2: 'g1', tier3: 'g1a' },
        severity: 'low',
      }),
      createTestIssue({
        fingerprints: { tier1: 'g1', tier2: 'g1', tier3: 'g1b' },
        severity: 'low',
      }),
      // Group 2: 1 critical severity issue
      createTestIssue({
        fingerprints: { tier1: 'g2', tier2: 'g2', tier3: 'g2a' },
        severity: 'critical',
      }),
      // Group 3: 3 medium severity issues
      createTestIssue({
        fingerprints: { tier1: 'g3', tier2: 'g3', tier3: 'g3a' },
        severity: 'medium',
      }),
      createTestIssue({
        fingerprints: { tier1: 'g3', tier2: 'g3', tier3: 'g3b' },
        severity: 'medium',
      }),
      createTestIssue({
        fingerprints: { tier1: 'g3', tier2: 'g3', tier3: 'g3c' },
        severity: 'medium',
      }),
    ];
    const result = deduplicateIssues(issues, { tier: 'tier2' });

    expect(result.issues).toHaveLength(3);
    // Critical first
    expect(result.issues[0].representative.severity).toBe('critical');
    // Then medium (3 instances)
    expect(result.issues[1].representative.severity).toBe('medium');
    expect(result.issues[1].instanceCount).toBe(3);
    // Then low (2 instances)
    expect(result.issues[2].representative.severity).toBe('low');
    expect(result.issues[2].instanceCount).toBe(2);
  });

  it('should calculate correct summary by severity', () => {
    const issues = [
      createTestIssue({
        fingerprints: { tier1: 'crit', tier2: 'crit', tier3: 'crit' },
        severity: 'critical',
      }),
      createTestIssue({
        fingerprints: { tier1: 'high', tier2: 'high', tier3: 'high' },
        severity: 'high',
      }),
      createTestIssue({
        fingerprints: { tier1: 'med', tier2: 'med', tier3: 'med' },
        severity: 'medium',
      }),
    ];
    const result = deduplicateIssues(issues, { tier: 'tier2' });

    expect(result.summary.critical).toBe(1);
    expect(result.summary.high).toBe(1);
    expect(result.summary.medium).toBe(1);
    expect(result.summary.low).toBe(0);
    expect(result.summary.info).toBe(0);
  });

  it('should produce deterministic output ordering', () => {
    const issues = [
      createTestIssue({
        fingerprints: { tier1: 'b', tier2: 'b', tier3: 'b' },
        severity: 'medium',
      }),
      createTestIssue({
        fingerprints: { tier1: 'a', tier2: 'a', tier3: 'a' },
        severity: 'medium',
      }),
    ];

    // Run multiple times and verify same order
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(deduplicateIssues(issues, { tier: 'tier2' }));
    }

    const firstOrder = results[0].issues.map((i) => i.groupFingerprint);
    for (const result of results) {
      const order = result.issues.map((i) => i.groupFingerprint);
      expect(order).toEqual(firstOrder);
    }
  });
});

// =============================================================================
// isSameIssue Tests
// =============================================================================

describe('isSameIssue', () => {
  it('should return true for same tier-2 fingerprint', () => {
    const issue1 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff1' },
    });
    const issue2 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff2' },
    });

    expect(isSameIssue(issue1, issue2, 'tier2')).toBe(true);
  });

  it('should return false for different tier-2 fingerprints', () => {
    const issue1 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'diff1', tier3: 'diff1' },
    });
    const issue2 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'diff2', tier3: 'diff2' },
    });

    expect(isSameIssue(issue1, issue2, 'tier2')).toBe(false);
  });

  it('should use tier2 by default', () => {
    const issue1 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff1' },
    });
    const issue2 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'diff2' },
    });

    expect(isSameIssue(issue1, issue2)).toBe(true);
  });

  it('should respect tier-3 when specified', () => {
    const issue1 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'same' },
    });
    const issue2 = createTestIssue({
      fingerprints: { tier1: 'same', tier2: 'same', tier3: 'same' },
    });

    expect(isSameIssue(issue1, issue2, 'tier3')).toBe(true);
  });
});

// =============================================================================
// extractUniqueIssues Tests
// =============================================================================

describe('extractUniqueIssues', () => {
  it('should extract unique issues from multiple sets', () => {
    const set1 = [
      createTestIssue({ fingerprints: { tier1: 'a', tier2: 'a', tier3: 'a' } }),
      createTestIssue({ fingerprints: { tier1: 'b', tier2: 'b', tier3: 'b' } }),
    ];
    const set2 = [
      createTestIssue({ fingerprints: { tier1: 'a', tier2: 'a', tier3: 'a' } }), // Duplicate
      createTestIssue({ fingerprints: { tier1: 'c', tier2: 'c', tier3: 'c' } }),
    ];

    const unique = extractUniqueIssues([set1, set2]);

    expect(unique).toHaveLength(3);
  });

  it('should keep first occurrence of duplicate', () => {
    const first = createTestIssue({
      fingerprints: { tier1: 'a', tier2: 'a', tier3: 'a' },
      message: 'First',
    });
    const second = createTestIssue({
      fingerprints: { tier1: 'a', tier2: 'a', tier3: 'a' },
      message: 'Second',
    });

    const unique = extractUniqueIssues([[first], [second]]);

    expect(unique).toHaveLength(1);
    expect(unique[0].message).toBe('First');
  });

  it('should handle empty sets', () => {
    const unique = extractUniqueIssues([[], []]);
    expect(unique).toHaveLength(0);
  });
});

// =============================================================================
// Grouping Functions Tests
// =============================================================================

describe('groupByChecker', () => {
  it('should group issues by checker name', () => {
    const issues = [
      createTestIssue({ checkerName: 'axe' }),
      createTestIssue({ checkerName: 'axe' }),
      createTestIssue({ checkerName: 'contrast' }),
    ];

    const groups = groupByChecker(issues);

    expect(groups.size).toBe(2);
    expect(groups.get('axe')).toHaveLength(2);
    expect(groups.get('contrast')).toHaveLength(1);
  });
});

describe('groupBySeverity', () => {
  it('should group issues by severity', () => {
    const issues = [
      createTestIssue({ severity: 'critical' }),
      createTestIssue({ severity: 'high' }),
      createTestIssue({ severity: 'high' }),
    ];

    const groups = groupBySeverity(issues);

    expect(groups.size).toBe(2);
    expect(groups.get('critical')).toHaveLength(1);
    expect(groups.get('high')).toHaveLength(2);
  });
});

describe('groupByUrl', () => {
  it('should group issues by URL', () => {
    const issues = [
      createTestIssue({ url: 'https://example.com/a' }),
      createTestIssue({ url: 'https://example.com/a' }),
      createTestIssue({ url: 'https://example.com/b' }),
    ];

    const groups = groupByUrl(issues);

    expect(groups.size).toBe(2);
    expect(groups.get('https://example.com/a')).toHaveLength(2);
    expect(groups.get('https://example.com/b')).toHaveLength(1);
  });
});

describe('groupByBreakpoint', () => {
  it('should group issues by breakpoint', () => {
    const issues = [
      createTestIssue({ breakpoint: 'mobile' }),
      createTestIssue({ breakpoint: 'desktop' }),
      createTestIssue({ breakpoint: 'desktop' }),
    ];

    const groups = groupByBreakpoint(issues);

    expect(groups.size).toBe(2);
    expect(groups.get('mobile')).toHaveLength(1);
    expect(groups.get('desktop')).toHaveLength(2);
  });

  it('should handle undefined breakpoint as "unknown"', () => {
    const issues = [
      createTestIssue({ breakpoint: undefined }),
    ];

    const groups = groupByBreakpoint(issues);

    expect(groups.get('unknown')).toHaveLength(1);
  });
});

// =============================================================================
// Default Configuration Tests
// =============================================================================

describe('DEFAULT_DEDUP_CONFIG', () => {
  it('should have sensible defaults', () => {
    expect(DEFAULT_DEDUP_CONFIG.tier).toBe('tier2');
    expect(DEFAULT_DEDUP_CONFIG.breakpointPreference).toContain('desktop');
    expect(DEFAULT_DEDUP_CONFIG.mergeEvidence).toBe(true);
    expect(DEFAULT_DEDUP_CONFIG.trackAffectedBreakpoints).toBe(true);
  });
});
