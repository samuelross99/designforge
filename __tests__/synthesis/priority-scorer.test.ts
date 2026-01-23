/**
 * Tests for DesignForge Priority Scorer
 *
 * @module designforge/__tests__/synthesis/priority-scorer
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  SEVERITY_WEIGHTS,
  CATEGORY_WEIGHTS,
  PAGE_TYPE_WEIGHTS,
  REGRESSION_BOOST,
  NEW_ISSUE_BOOST,
  DEFAULT_SCORER_CONFIG,
  getSeverityScore,
  getCategoryScore,
  getPageTypeScore,
  getStatusBoost,
  calculateScore,
  scoreIssues,
  scoreComparedIssues,
  getHighPriorityIssues,
  getTopIssues,
  filterScoredByStatus,
  filterBySeverity,
  groupByCategory,
  explainScore,
  type PriorityScorerConfig,
  type ScoredIssue,
  type PriorityScoringResult,
} from '../../lib/synthesis/priority-scorer';
import { type DetectedIssue } from '../../lib/types/checkers';
import { type ExtendedComparedIssue, type ExtendedIssueStatus } from '../../lib/synthesis/regression-detector';

// =============================================================================
// Test Helpers
// =============================================================================

/**
 * Create a test issue with defaults.
 */
function createIssue(overrides: Partial<DetectedIssue> & { id?: string } = {}): DetectedIssue {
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
    url: 'https://example.com',
    breakpoint: 'desktop',
    pageType: 'landing',
    lastSeenAt: new Date().toISOString(),
    acknowledged: false,
    ...rest,
  };
}

/**
 * Create an ExtendedComparedIssue for testing.
 */
function createComparedIssue(
  issue: DetectedIssue,
  status: ExtendedIssueStatus,
  isInCurrent = true
): ExtendedComparedIssue {
  return {
    issue,
    status,
    isInCurrent,
    wasInBaseline: status !== 'new',
    reason: `Status: ${status}`,
  };
}

// =============================================================================
// Weight Constants Tests
// =============================================================================

describe('Priority Scorer Weight Constants', () => {
  describe('SEVERITY_WEIGHTS', () => {
    it('should have correct severity weights', () => {
      expect(SEVERITY_WEIGHTS.critical).toBe(100);
      expect(SEVERITY_WEIGHTS.high).toBe(75);
      expect(SEVERITY_WEIGHTS.medium).toBe(50);
      expect(SEVERITY_WEIGHTS.low).toBe(25);
      expect(SEVERITY_WEIGHTS.info).toBe(10);
    });

    it('should have descending weights from critical to info', () => {
      expect(SEVERITY_WEIGHTS.critical).toBeGreaterThan(SEVERITY_WEIGHTS.high);
      expect(SEVERITY_WEIGHTS.high).toBeGreaterThan(SEVERITY_WEIGHTS.medium);
      expect(SEVERITY_WEIGHTS.medium).toBeGreaterThan(SEVERITY_WEIGHTS.low);
      expect(SEVERITY_WEIGHTS.low).toBeGreaterThan(SEVERITY_WEIGHTS.info);
    });
  });

  describe('CATEGORY_WEIGHTS', () => {
    it('should weight accessibility highest among non-security categories', () => {
      expect(CATEGORY_WEIGHTS.accessibility).toBe(30);
      expect(CATEGORY_WEIGHTS.accessibility).toBeGreaterThanOrEqual(CATEGORY_WEIGHTS.contrast);
      expect(CATEGORY_WEIGHTS.accessibility).toBeGreaterThanOrEqual(CATEGORY_WEIGHTS.interaction);
    });

    it('should weight security highly', () => {
      expect(CATEGORY_WEIGHTS.security).toBe(30);
    });

    it('should have lower weight for cosmetic categories', () => {
      expect(CATEGORY_WEIGHTS.visual).toBeLessThan(CATEGORY_WEIGHTS.accessibility);
      expect(CATEGORY_WEIGHTS.typography).toBeLessThan(CATEGORY_WEIGHTS.accessibility);
      expect(CATEGORY_WEIGHTS.spacing).toBeLessThan(CATEGORY_WEIGHTS.accessibility);
    });
  });

  describe('PAGE_TYPE_WEIGHTS', () => {
    it('should weight checkout pages highest', () => {
      expect(PAGE_TYPE_WEIGHTS.checkout).toBe(25);
      expect(PAGE_TYPE_WEIGHTS.checkout).toBeGreaterThan(PAGE_TYPE_WEIGHTS.product);
      expect(PAGE_TYPE_WEIGHTS.checkout).toBeGreaterThan(PAGE_TYPE_WEIGHTS.landing);
    });

    it('should weight utility pages lower', () => {
      expect(PAGE_TYPE_WEIGHTS.utility).toBeLessThan(PAGE_TYPE_WEIGHTS.checkout);
      expect(PAGE_TYPE_WEIGHTS.utility).toBeLessThan(PAGE_TYPE_WEIGHTS.product);
    });
  });

  describe('Status Boosts', () => {
    it('should have regression boost higher than new issue boost', () => {
      expect(REGRESSION_BOOST).toBe(50);
      expect(NEW_ISSUE_BOOST).toBe(25);
      expect(REGRESSION_BOOST).toBeGreaterThan(NEW_ISSUE_BOOST);
    });
  });
});

// =============================================================================
// Individual Scoring Functions Tests
// =============================================================================

describe('Individual Scoring Functions', () => {
  describe('getSeverityScore', () => {
    it('should return correct score for each severity', () => {
      expect(getSeverityScore('critical')).toBe(100);
      expect(getSeverityScore('high')).toBe(75);
      expect(getSeverityScore('medium')).toBe(50);
      expect(getSeverityScore('low')).toBe(25);
      expect(getSeverityScore('info')).toBe(10);
    });

    it('should use custom weights when provided', () => {
      const customWeights = { critical: 200, high: 150, medium: 100, low: 50, info: 25 };
      expect(getSeverityScore('critical', customWeights)).toBe(200);
      expect(getSeverityScore('high', customWeights)).toBe(150);
    });

    it('should fall back to info weight for unknown severity', () => {
      expect(getSeverityScore('unknown' as any)).toBe(SEVERITY_WEIGHTS.info);
    });
  });

  describe('getCategoryScore', () => {
    it('should return correct score for accessibility', () => {
      expect(getCategoryScore('accessibility')).toBe(30);
    });

    it('should return correct score for visual', () => {
      expect(getCategoryScore('visual')).toBe(15);
    });

    it('should use custom weights when provided', () => {
      const customWeights = { accessibility: 50, visual: 10 };
      expect(getCategoryScore('accessibility', customWeights)).toBe(50);
    });

    it('should return 0 for unknown category', () => {
      expect(getCategoryScore('unknown' as any)).toBe(0);
    });
  });

  describe('getPageTypeScore', () => {
    it('should return correct score for checkout', () => {
      expect(getPageTypeScore('checkout')).toBe(25);
    });

    it('should return other weight for undefined page type', () => {
      expect(getPageTypeScore(undefined)).toBe(PAGE_TYPE_WEIGHTS.other);
    });

    it('should use custom weights when provided', () => {
      const customWeights = { checkout: 50, product: 40, landing: 30, listing: 20, detail: 10, form: 20, error: 5, other: 0 };
      expect(getPageTypeScore('checkout', customWeights)).toBe(50);
    });
  });

  describe('getStatusBoost', () => {
    const config = DEFAULT_SCORER_CONFIG;

    it('should return regression boost for regression status', () => {
      expect(getStatusBoost('regression', config)).toBe(REGRESSION_BOOST);
    });

    it('should return new issue boost for new status', () => {
      expect(getStatusBoost('new', config)).toBe(NEW_ISSUE_BOOST);
    });

    it('should return 0 for other statuses', () => {
      expect(getStatusBoost('unchanged', config)).toBe(0);
      expect(getStatusBoost('resolved', config)).toBe(0);
      expect(getStatusBoost('waived', config)).toBe(0);
      expect(getStatusBoost(undefined, config)).toBe(0);
    });

    it('should return 0 when status boosting is disabled', () => {
      const noBoostConfig = { ...config, useStatusBoosting: false };
      expect(getStatusBoost('regression', noBoostConfig)).toBe(0);
      expect(getStatusBoost('new', noBoostConfig)).toBe(0);
    });
  });
});

// =============================================================================
// calculateScore Tests
// =============================================================================

describe('calculateScore', () => {
  it('should calculate correct breakdown for basic issue', () => {
    const issue = createIssue({ severity: 'medium', category: 'visual', pageType: 'landing' });
    const breakdown = calculateScore(issue, undefined, DEFAULT_SCORER_CONFIG);

    expect(breakdown.severityScore).toBe(50);
    expect(breakdown.categoryScore).toBe(15);
    expect(breakdown.pageTypeScore).toBe(15);
    expect(breakdown.statusBoost).toBe(0);
    expect(breakdown.totalScore).toBe(80);
  });

  it('should add regression boost', () => {
    const issue = createIssue({ severity: 'high', category: 'accessibility' });
    const breakdown = calculateScore(issue, 'regression', DEFAULT_SCORER_CONFIG);

    expect(breakdown.statusBoost).toBe(50);
    expect(breakdown.totalScore).toBe(75 + 30 + 15 + 50); // 170
  });

  it('should add new issue boost', () => {
    const issue = createIssue({ severity: 'medium', category: 'contrast' });
    const breakdown = calculateScore(issue, 'new', DEFAULT_SCORER_CONFIG);

    expect(breakdown.statusBoost).toBe(25);
  });

  it('should skip page type score when disabled', () => {
    const issue = createIssue({ severity: 'medium', category: 'visual', pageType: 'checkout' });
    const config = { ...DEFAULT_SCORER_CONFIG, usePageTypeWeighting: false };
    const breakdown = calculateScore(issue, undefined, config);

    expect(breakdown.pageTypeScore).toBe(0);
  });
});

// =============================================================================
// ACCEPTANCE CRITERIA TEST
// =============================================================================

describe('Acceptance Criteria: Critical a11y regressions vs low severity cosmetic issues', () => {
  it('Critical a11y regressions should score higher than low severity cosmetic issues', () => {
    // Create critical accessibility regression
    const criticalA11yRegression = createIssue({
      id: 'critical-a11y',
      severity: 'critical',
      category: 'accessibility',
      pageType: 'checkout',
    });

    // Create low severity cosmetic issue (visual/other category)
    const lowCosmeticIssue = createIssue({
      id: 'low-cosmetic',
      severity: 'low',
      category: 'visual',
      pageType: 'other',
    });

    // Build status map
    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(criticalA11yRegression.stableId, 'regression');
    statuses.set(lowCosmeticIssue.stableId, 'unchanged');

    // Score both issues
    const result = scoreIssues([lowCosmeticIssue, criticalA11yRegression], statuses);

    // Find the scored issues
    const criticalScored = result.issues.find(
      (s) => (s.issue as DetectedIssue).stableId === criticalA11yRegression.stableId
    )!;
    const lowScored = result.issues.find(
      (s) => (s.issue as DetectedIssue).stableId === lowCosmeticIssue.stableId
    )!;

    // Critical a11y regression score:
    // Severity (critical): 100
    // Category (accessibility): 30
    // PageType (checkout): 25
    // StatusBoost (regression): 50
    // Total: 205
    expect(criticalScored.score).toBe(205);

    // Low cosmetic issue score:
    // Severity (low): 25
    // Category (visual): 15
    // PageType (other): 5
    // StatusBoost (unchanged): 0
    // Total: 45
    expect(lowScored.score).toBe(45);

    // Verify critical a11y regression scores higher
    expect(criticalScored.score).toBeGreaterThan(lowScored.score);

    // Verify ranking (critical should be rank 1)
    expect(criticalScored.rank).toBe(1);
    expect(lowScored.rank).toBe(2);
  });

  it('should rank issues correctly when mixed in array', () => {
    const issues = [
      createIssue({ id: '1', severity: 'low', category: 'visual' }),
      createIssue({ id: '2', severity: 'critical', category: 'accessibility' }),
      createIssue({ id: '3', severity: 'medium', category: 'contrast' }),
      createIssue({ id: '4', severity: 'high', category: 'security' }),
    ];

    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(issues[1].stableId, 'regression'); // critical a11y as regression

    const result = scoreIssues(issues, statuses);

    // Verify order by score (highest first)
    expect(result.issues[0].score).toBeGreaterThanOrEqual(result.issues[1].score);
    expect(result.issues[1].score).toBeGreaterThanOrEqual(result.issues[2].score);
    expect(result.issues[2].score).toBeGreaterThanOrEqual(result.issues[3].score);

    // Critical a11y regression should be first
    expect((result.issues[0].issue as DetectedIssue).severity).toBe('critical');
    expect((result.issues[0].issue as DetectedIssue).category).toBe('accessibility');
  });
});

// =============================================================================
// scoreIssues Tests
// =============================================================================

describe('scoreIssues', () => {
  it('should return empty result for empty input', () => {
    const result = scoreIssues([]);

    expect(result.issues).toHaveLength(0);
    expect(result.summary.total).toBe(0);
    expect(result.summary.maxScore).toBe(0);
    expect(result.summary.minScore).toBe(0);
    expect(result.summary.avgScore).toBe(0);
  });

  it('should score single issue correctly', () => {
    const issue = createIssue({ severity: 'high', category: 'contrast', pageType: 'product' });
    const result = scoreIssues([issue]);

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0].rank).toBe(1);
    expect(result.issues[0].score).toBe(75 + 25 + 20); // 120
    expect(result.summary.total).toBe(1);
  });

  it('should sort issues by score descending', () => {
    const issues = [
      createIssue({ id: 'low', severity: 'low', category: 'other' }),
      createIssue({ id: 'critical', severity: 'critical', category: 'security' }),
      createIssue({ id: 'medium', severity: 'medium', category: 'visual' }),
    ];

    const result = scoreIssues(issues);

    expect(result.issues[0].score).toBeGreaterThan(result.issues[1].score);
    expect(result.issues[1].score).toBeGreaterThan(result.issues[2].score);
  });

  it('should assign sequential ranks', () => {
    const issues = [
      createIssue({ id: '1' }),
      createIssue({ id: '2' }),
      createIssue({ id: '3' }),
    ];

    const result = scoreIssues(issues);

    expect(result.issues[0].rank).toBe(1);
    expect(result.issues[1].rank).toBe(2);
    expect(result.issues[2].rank).toBe(3);
  });

  it('should calculate summary statistics correctly', () => {
    const issues = [
      createIssue({ id: '1', severity: 'critical', category: 'accessibility', pageType: 'checkout' }),
      createIssue({ id: '2', severity: 'low', category: 'other', pageType: 'other' }),
    ];

    const result = scoreIssues(issues);

    expect(result.summary.total).toBe(2);
    expect(result.summary.maxScore).toBe(100 + 30 + 25); // 155
    expect(result.summary.minScore).toBe(25 + 0 + 5); // 30
    expect(result.summary.avgScore).toBe((155 + 30) / 2); // 92.5
    expect(result.summary.highPriority).toBe(1); // score >= 150
    expect(result.summary.lowPriority).toBe(1); // score < 100
  });

  it('should include status in scored issues', () => {
    const issue = createIssue();
    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(issue.stableId, 'regression');

    const result = scoreIssues([issue], statuses);

    expect(result.issues[0].status).toBe('regression');
  });

  it('should include config in result', () => {
    const result = scoreIssues([createIssue()]);

    expect(result.config).toEqual(DEFAULT_SCORER_CONFIG);
  });

  it('should include timestamp', () => {
    const result = scoreIssues([createIssue()]);

    expect(result.scoredAt).toBeDefined();
    expect(new Date(result.scoredAt).getTime()).not.toBeNaN();
  });
});

// =============================================================================
// scoreComparedIssues Tests
// =============================================================================

describe('scoreComparedIssues', () => {
  it('should only include current issues (not resolved)', () => {
    const currentIssue = createIssue({ id: 'current' });
    const resolvedIssue = createIssue({ id: 'resolved' });

    const comparedIssues: ExtendedComparedIssue[] = [
      createComparedIssue(currentIssue, 'unchanged', true),
      createComparedIssue(resolvedIssue, 'resolved', false),
    ];

    const result = scoreComparedIssues(comparedIssues);

    expect(result.issues).toHaveLength(1);
    expect((result.issues[0].issue as DetectedIssue).stableId).toBe(currentIssue.stableId);
  });

  it('should preserve status from compared issues', () => {
    const issue = createIssue();
    const comparedIssues: ExtendedComparedIssue[] = [
      createComparedIssue(issue, 'regression', true),
    ];

    const result = scoreComparedIssues(comparedIssues);

    expect(result.issues[0].status).toBe('regression');
    expect(result.issues[0].breakdown.statusBoost).toBe(REGRESSION_BOOST);
  });

  it('should handle empty compared issues', () => {
    const result = scoreComparedIssues([]);

    expect(result.issues).toHaveLength(0);
    expect(result.summary.total).toBe(0);
  });

  it('should score new issues with boost', () => {
    const issue = createIssue({ severity: 'medium', category: 'visual' });
    const comparedIssues: ExtendedComparedIssue[] = [
      createComparedIssue(issue, 'new', true),
    ];

    const result = scoreComparedIssues(comparedIssues);

    expect(result.issues[0].breakdown.statusBoost).toBe(NEW_ISSUE_BOOST);
  });
});

// =============================================================================
// Deterministic Tie-Breaking Tests
// =============================================================================

describe('Deterministic Tie-Breaking', () => {
  it('should break ties by severity', () => {
    // Create issues with same total score
    const issueA = createIssue({
      id: 'a',
      severity: 'high', // 75
      category: 'other', // 0
      pageType: 'landing', // 15
      checkerName: 'checker-a',
    }); // Total: 90

    const issueB = createIssue({
      id: 'b',
      severity: 'medium', // 50
      category: 'accessibility', // 30
      pageType: 'content', // 10
      checkerName: 'checker-b',
    }); // Total: 90

    const result = scoreIssues([issueB, issueA]); // Reversed order input

    // Both should have same score
    expect(result.issues[0].score).toBe(result.issues[1].score);

    // Higher severity should come first
    expect((result.issues[0].issue as DetectedIssue).severity).toBe('high');
  });

  it('should break ties by status (regression before new)', () => {
    const regressionIssue = createIssue({
      id: 'regression',
      severity: 'medium',
      category: 'visual',
      pageType: 'landing',
      checkerName: 'checker-a',
    });

    const newIssue = createIssue({
      id: 'new',
      severity: 'medium',
      category: 'visual',
      pageType: 'landing',
      checkerName: 'checker-b',
    });

    const statuses = new Map<string, ExtendedIssueStatus>();
    // Don't give them boost to keep scores equal
    statuses.set(regressionIssue.stableId, 'regression');
    statuses.set(newIssue.stableId, 'new');

    // Disable status boosting so scores are equal
    const config = { ...DEFAULT_SCORER_CONFIG, useStatusBoosting: false };
    const result = scoreIssues([newIssue, regressionIssue], statuses, config);

    // Both have same score (no boost)
    expect(result.issues[0].score).toBe(result.issues[1].score);

    // Regression should come first due to tie-breaking
    expect(result.issues[0].status).toBe('regression');
  });

  it('should break ties by checker name', () => {
    const issueA = createIssue({
      id: 'a',
      severity: 'medium',
      category: 'visual',
      pageType: 'landing',
      checkerName: 'axe-checker',
      ruleId: 'rule-z',
    });

    const issueB = createIssue({
      id: 'b',
      severity: 'medium',
      category: 'visual',
      pageType: 'landing',
      checkerName: 'zod-checker',
      ruleId: 'rule-a',
    });

    const result = scoreIssues([issueB, issueA]);

    // Alphabetically, 'axe-checker' < 'zod-checker'
    expect((result.issues[0].issue as DetectedIssue).checkerName).toBe('axe-checker');
  });

  it('should produce consistent ordering across multiple calls', () => {
    const issues = [
      createIssue({ id: '1', severity: 'medium', category: 'visual', checkerName: 'checker-c' }),
      createIssue({ id: '2', severity: 'medium', category: 'visual', checkerName: 'checker-a' }),
      createIssue({ id: '3', severity: 'medium', category: 'visual', checkerName: 'checker-b' }),
    ];

    const result1 = scoreIssues(issues);
    const result2 = scoreIssues([...issues].reverse());
    const result3 = scoreIssues(issues);

    // All results should have same ordering
    const order1 = result1.issues.map((i) => (i.issue as DetectedIssue).checkerName);
    const order2 = result2.issues.map((i) => (i.issue as DetectedIssue).checkerName);
    const order3 = result3.issues.map((i) => (i.issue as DetectedIssue).checkerName);

    expect(order1).toEqual(order2);
    expect(order2).toEqual(order3);
    expect(order1).toEqual(['checker-a', 'checker-b', 'checker-c']);
  });
});

// =============================================================================
// Utility Functions Tests
// =============================================================================

describe('Utility Functions', () => {
  let result: PriorityScoringResult;

  beforeEach(() => {
    const issues = [
      createIssue({ id: '1', severity: 'critical', category: 'accessibility', pageType: 'checkout' }), // 155
      createIssue({ id: '2', severity: 'high', category: 'security', pageType: 'form' }), // 120
      createIssue({ id: '3', severity: 'medium', category: 'contrast', pageType: 'product' }), // 95
      createIssue({ id: '4', severity: 'low', category: 'visual', pageType: 'landing' }), // 55
      createIssue({ id: '5', severity: 'info', category: 'other', pageType: 'other' }), // 15
    ];

    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(issues[0].stableId, 'regression');
    statuses.set(issues[1].stableId, 'new');

    result = scoreIssues(issues, statuses);
  });

  describe('getHighPriorityIssues', () => {
    it('should return issues with score >= threshold', () => {
      const highPriority = getHighPriorityIssues(result, 150);

      // Only critical a11y regression (205) should be >= 150
      expect(highPriority).toHaveLength(1);
      expect(highPriority[0].score).toBeGreaterThanOrEqual(150);
    });

    it('should use default threshold of 150', () => {
      const highPriority = getHighPriorityIssues(result);

      expect(highPriority.every((i) => i.score >= 150)).toBe(true);
    });
  });

  describe('getTopIssues', () => {
    it('should return top N issues', () => {
      const top3 = getTopIssues(result, 3);

      expect(top3).toHaveLength(3);
      expect(top3[0].rank).toBe(1);
      expect(top3[1].rank).toBe(2);
      expect(top3[2].rank).toBe(3);
    });

    it('should handle N larger than total issues', () => {
      const top10 = getTopIssues(result, 10);

      expect(top10).toHaveLength(5); // Only 5 issues exist
    });
  });

  describe('filterScoredByStatus', () => {
    it('should filter by single status', () => {
      const regressions = filterScoredByStatus(result, ['regression']);

      expect(regressions).toHaveLength(1);
      expect(regressions[0].status).toBe('regression');
    });

    it('should filter by multiple statuses', () => {
      const regressionsAndNew = filterScoredByStatus(result, ['regression', 'new']);

      expect(regressionsAndNew).toHaveLength(2);
    });
  });

  describe('filterBySeverity', () => {
    it('should filter by single severity', () => {
      const criticalOnly = filterBySeverity(result, ['critical']);

      expect(criticalOnly).toHaveLength(1);
      expect((criticalOnly[0].issue as DetectedIssue).severity).toBe('critical');
    });

    it('should filter by multiple severities', () => {
      const highAndCritical = filterBySeverity(result, ['critical', 'high']);

      expect(highAndCritical).toHaveLength(2);
    });
  });

  describe('groupByCategory', () => {
    it('should group issues by category', () => {
      const groups = groupByCategory(result);

      expect(groups.get('accessibility')).toHaveLength(1);
      expect(groups.get('security')).toHaveLength(1);
      expect(groups.get('visual')).toHaveLength(1);
    });

    it('should preserve issues in each group', () => {
      const groups = groupByCategory(result);
      const a11yGroup = groups.get('accessibility')!;

      expect(a11yGroup[0].issue).toBeDefined();
      expect((a11yGroup[0].issue as DetectedIssue).category).toBe('accessibility');
    });
  });

  describe('explainScore', () => {
    it('should explain score breakdown', () => {
      const explanation = explainScore(result.issues[0]);

      expect(explanation).toContain('Severity');
      expect(explanation).toContain('Category');
      expect(explanation).toContain('Total');
    });

    it('should include page type when present', () => {
      const explanation = explainScore(result.issues[0]);

      expect(explanation).toContain('Page Type');
    });

    it('should include status boost when present', () => {
      const scoredWithRegression = result.issues.find((i) => i.status === 'regression')!;
      const explanation = explainScore(scoredWithRegression);

      expect(explanation).toContain('Status Boost');
      expect(explanation).toContain('regression');
    });
  });
});

// =============================================================================
// Custom Configuration Tests
// =============================================================================

describe('Custom Configuration', () => {
  it('should use custom severity weights', () => {
    const issue = createIssue({ severity: 'critical' });
    const customConfig: Partial<PriorityScorerConfig> = {
      severityWeights: { critical: 500, high: 400, medium: 300, low: 200, info: 100 },
    };

    const result = scoreIssues([issue], undefined, customConfig);

    expect(result.issues[0].breakdown.severityScore).toBe(500);
  });

  it('should use custom category weights', () => {
    const issue = createIssue({ category: 'accessibility' });
    const customConfig: Partial<PriorityScorerConfig> = {
      categoryWeights: { accessibility: 100 },
    };

    const result = scoreIssues([issue], undefined, customConfig);

    expect(result.issues[0].breakdown.categoryScore).toBe(100);
  });

  it('should use custom regression boost', () => {
    const issue = createIssue();
    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(issue.stableId, 'regression');

    const customConfig: Partial<PriorityScorerConfig> = {
      regressionBoost: 100,
    };

    const result = scoreIssues([issue], statuses, customConfig);

    expect(result.issues[0].breakdown.statusBoost).toBe(100);
  });

  it('should disable page type weighting', () => {
    const issue = createIssue({ pageType: 'checkout' });
    const customConfig: Partial<PriorityScorerConfig> = {
      usePageTypeWeighting: false,
    };

    const result = scoreIssues([issue], undefined, customConfig);

    expect(result.issues[0].breakdown.pageTypeScore).toBe(0);
  });

  it('should disable status boosting', () => {
    const issue = createIssue();
    const statuses = new Map<string, ExtendedIssueStatus>();
    statuses.set(issue.stableId, 'regression');

    const customConfig: Partial<PriorityScorerConfig> = {
      useStatusBoosting: false,
    };

    const result = scoreIssues([issue], statuses, customConfig);

    expect(result.issues[0].breakdown.statusBoost).toBe(0);
  });
});

// =============================================================================
// Edge Cases Tests
// =============================================================================

describe('Edge Cases', () => {
  it('should handle issue without page type', () => {
    const issue = createIssue();
    delete (issue as any).pageType;

    const result = scoreIssues([issue]);

    expect(result.issues[0].breakdown.pageTypeScore).toBe(PAGE_TYPE_WEIGHTS.other);
  });

  it('should handle large number of issues', () => {
    const issues = Array.from({ length: 1000 }, (_, i) =>
      createIssue({ id: `issue-${i}` })
    );

    const result = scoreIssues(issues);

    expect(result.issues).toHaveLength(1000);
    expect(result.summary.total).toBe(1000);
    // Verify ranking is sequential
    expect(result.issues[0].rank).toBe(1);
    expect(result.issues[999].rank).toBe(1000);
  });

  it('should handle issues with identical scores', () => {
    // Create issues that will have identical scores
    const issues = Array.from({ length: 5 }, (_, i) =>
      createIssue({
        id: `issue-${i}`,
        severity: 'medium',
        category: 'visual',
        pageType: 'landing',
        checkerName: 'test-checker',
        ruleId: 'test-rule',
        url: 'https://example.com',
      })
    );

    const result = scoreIssues(issues);

    // All should have same score but different ranks
    expect(new Set(result.issues.map((i) => i.score)).size).toBe(1);
    expect(new Set(result.issues.map((i) => i.rank)).size).toBe(5);
  });
});
