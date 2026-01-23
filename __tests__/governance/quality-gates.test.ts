/**
 * Tests for DesignForge Quality Gates
 *
 * @module designforge/__tests__/governance/quality-gates
 */

import { describe, it, expect } from 'vitest';
import {
  evaluateGate,
  getGateConfig,
  wouldIssueFail,
  getBlockingIssues,
  getGateFailingIssues,
  formatGateResult,
  formatGateResultMarkdown,
  SMOKE_GATE_CONFIG,
  REVIEW_GATE_CONFIG,
  AUDIT_GATE_CONFIG,
  type GateResult,
} from '../../lib/governance/quality-gates';
import { type DetectedIssue } from '../../lib/types/checkers';
import {
  type ExtendedComparedIssue,
  type ExtendedIssueStatus,
} from '../../lib/synthesis/regression-detector';

// =============================================================================
// Test Helpers
// =============================================================================

function createTestIssue(
  overrides: Partial<DetectedIssue> & { id?: string } = {}
): DetectedIssue {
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

function createExtendedComparedIssue(
  issue: DetectedIssue,
  status: ExtendedIssueStatus
): ExtendedComparedIssue {
  return {
    issue,
    status,
    isInCurrent: true,
    wasInBaseline: status !== 'new',
    reason: `Status: ${status}`,
  };
}

// =============================================================================
// Gate Configuration Tests
// =============================================================================

describe('Gate Configurations', () => {
  describe('getGateConfig', () => {
    it('should return SMOKE_GATE_CONFIG for smoke mode', () => {
      const config = getGateConfig('smoke');
      expect(config.mode).toBe('smoke');
      expect(config.canFail).toBe(true);
      expect(config.aiGatingEnabled).toBe(false);
    });

    it('should return REVIEW_GATE_CONFIG for review mode', () => {
      const config = getGateConfig('review');
      expect(config.mode).toBe('review');
      expect(config.canFail).toBe(true);
      expect(config.aiGatingEnabled).toBe(true);
    });

    it('should return AUDIT_GATE_CONFIG for audit mode', () => {
      const config = getGateConfig('audit');
      expect(config.mode).toBe('audit');
      expect(config.canFail).toBe(false);
      expect(config.aiGatingEnabled).toBe(true);
    });
  });

  describe('SMOKE_GATE_CONFIG', () => {
    it('should have critical issues fail gate', () => {
      expect(SMOKE_GATE_CONFIG.severityConfig.critical.failsGate).toBe(true);
    });

    it('should have non-critical issues not fail gate', () => {
      expect(SMOKE_GATE_CONFIG.severityConfig.high.failsGate).toBe(false);
      expect(SMOKE_GATE_CONFIG.severityConfig.medium.failsGate).toBe(false);
      expect(SMOKE_GATE_CONFIG.severityConfig.low.failsGate).toBe(false);
    });

    it('should not have AI gating enabled', () => {
      expect(SMOKE_GATE_CONFIG.aiGatingEnabled).toBe(false);
    });

    it('should not fail on regressions or new issues', () => {
      expect(SMOKE_GATE_CONFIG.statusConfig.regressionsFail).toBe(false);
      expect(SMOKE_GATE_CONFIG.statusConfig.newIssuesFail).toBe(false);
    });
  });

  describe('REVIEW_GATE_CONFIG', () => {
    it('should have critical and high issues fail gate', () => {
      expect(REVIEW_GATE_CONFIG.severityConfig.critical.failsGate).toBe(true);
      expect(REVIEW_GATE_CONFIG.severityConfig.high.failsGate).toBe(true);
    });

    it('should fail on regressions and new issues', () => {
      expect(REVIEW_GATE_CONFIG.statusConfig.regressionsFail).toBe(true);
      expect(REVIEW_GATE_CONFIG.statusConfig.newIssuesFail).toBe(true);
    });

    it('should have AI gating enabled', () => {
      expect(REVIEW_GATE_CONFIG.aiGatingEnabled).toBe(true);
    });
  });

  describe('AUDIT_GATE_CONFIG', () => {
    it('should not fail gate for any severity', () => {
      expect(AUDIT_GATE_CONFIG.severityConfig.critical.failsGate).toBe(false);
      expect(AUDIT_GATE_CONFIG.severityConfig.high.failsGate).toBe(false);
      expect(AUDIT_GATE_CONFIG.severityConfig.medium.failsGate).toBe(false);
    });

    it('should not fail gate', () => {
      expect(AUDIT_GATE_CONFIG.canFail).toBe(false);
    });

    it('should have AI gating enabled', () => {
      expect(AUDIT_GATE_CONFIG.aiGatingEnabled).toBe(true);
    });
  });
});

// =============================================================================
// Gate Evaluation Tests
// =============================================================================

describe('evaluateGate', () => {
  describe('with DetectedIssue array', () => {
    it('should pass with no issues', () => {
      const result = evaluateGate({
        issues: [],
        mode: 'smoke',
      });

      expect(result.passed).toBe(true);
      expect(result.failureReasons).toHaveLength(0);
      expect(result.summary.total).toBe(0);
    });

    it('should fail smoke mode with critical issue', () => {
      const issues = [createTestIssue({ severity: 'critical' })];

      const result = evaluateGate({
        issues,
        mode: 'smoke',
      });

      expect(result.passed).toBe(false);
      expect(result.failureReasons.length).toBeGreaterThan(0);
      expect(result.failureReasons[0].type).toBe('severity');
    });

    it('should pass smoke mode with high issue', () => {
      const issues = [createTestIssue({ severity: 'high' })];

      const result = evaluateGate({
        issues,
        mode: 'smoke',
      });

      expect(result.passed).toBe(true);
      expect(result.failureReasons).toHaveLength(0);
    });

    it('should fail review mode with critical issue', () => {
      const issues = [createTestIssue({ severity: 'critical' })];

      const result = evaluateGate({
        issues,
        mode: 'review',
      });

      expect(result.passed).toBe(false);
    });

    it('should fail review mode with high issue', () => {
      const issues = [createTestIssue({ severity: 'high' })];

      const result = evaluateGate({
        issues,
        mode: 'review',
      });

      expect(result.passed).toBe(false);
    });
  });

  describe('with ExtendedComparedIssue array', () => {
    it('should fail review mode on regression', () => {
      const issue = createTestIssue({ severity: 'medium' });
      const comparedIssue = createExtendedComparedIssue(issue, 'regression');

      const result = evaluateGate({
        issues: [comparedIssue],
        mode: 'review',
      });

      expect(result.passed).toBe(false);
      expect(result.failureReasons.some((r) => r.type === 'regression')).toBe(
        true
      );
    });

    it('should pass smoke mode on regression (smoke ignores regressions)', () => {
      const issue = createTestIssue({ severity: 'medium' });
      const comparedIssue = createExtendedComparedIssue(issue, 'regression');

      const result = evaluateGate({
        issues: [comparedIssue],
        mode: 'smoke',
      });

      expect(result.passed).toBe(true);
    });

    it('should fail review mode on new issues', () => {
      const issue = createTestIssue({ severity: 'low' });
      const comparedIssue = createExtendedComparedIssue(issue, 'new');

      const result = evaluateGate({
        issues: [comparedIssue],
        mode: 'review',
      });

      expect(result.passed).toBe(false);
      expect(result.failureReasons.some((r) => r.type === 'new-issue')).toBe(
        true
      );
    });

    it('should not fail on unchanged issues', () => {
      const issue = createTestIssue({ severity: 'medium' });
      const comparedIssue = createExtendedComparedIssue(issue, 'unchanged');

      const result = evaluateGate({
        issues: [comparedIssue],
        mode: 'review',
      });

      expect(result.passed).toBe(true);
    });

    it('should not fail on waived issues', () => {
      const issue = createTestIssue({ severity: 'medium' });
      const comparedIssue = createExtendedComparedIssue(issue, 'waived');

      const result = evaluateGate({
        issues: [comparedIssue],
        mode: 'review',
      });

      expect(result.passed).toBe(true);
    });
  });

  describe('audit mode', () => {
    it('should never hard-fail regardless of issues', () => {
      const issues = [
        createTestIssue({ severity: 'critical' }),
        createTestIssue({ severity: 'high' }),
      ];
      const comparedIssues = issues.map((issue) =>
        createExtendedComparedIssue(issue, 'regression')
      );

      const result = evaluateGate({
        issues: comparedIssues,
        mode: 'audit',
      });

      expect(result.passed).toBe(true);
      expect(result.canFail).toBe(false);
    });

    it('should include release gate summary', () => {
      const issues = [createTestIssue({ severity: 'critical' })];

      const result = evaluateGate({
        issues,
        mode: 'audit',
      });

      expect(result.releaseGateSummary).toBeDefined();
      expect(result.releaseGateSummary?.criticalCount).toBe(1);
    });

    it('should not recommend release with critical issues', () => {
      const issues = [createTestIssue({ severity: 'critical' })];

      const result = evaluateGate({
        issues,
        mode: 'audit',
      });

      expect(result.releaseGateSummary?.releaseRecommended).toBe(false);
    });

    it('should recommend release with no blockers', () => {
      const issues = [createTestIssue({ severity: 'low' })];

      const result = evaluateGate({
        issues,
        mode: 'audit',
      });

      expect(result.releaseGateSummary?.releaseRecommended).toBe(true);
    });
  });

  describe('summary counts', () => {
    it('should count issues by severity', () => {
      const issues = [
        createTestIssue({ severity: 'critical' }),
        createTestIssue({ severity: 'critical' }),
        createTestIssue({ severity: 'high' }),
        createTestIssue({ severity: 'medium' }),
        createTestIssue({ severity: 'low' }),
      ];

      const result = evaluateGate({
        issues,
        mode: 'audit',
      });

      expect(result.summary.bySeverity.critical).toBe(2);
      expect(result.summary.bySeverity.high).toBe(1);
      expect(result.summary.bySeverity.medium).toBe(1);
      expect(result.summary.bySeverity.low).toBe(1);
    });

    it('should count issues by status', () => {
      const issues = [
        createExtendedComparedIssue(createTestIssue(), 'new'),
        createExtendedComparedIssue(createTestIssue(), 'new'),
        createExtendedComparedIssue(createTestIssue(), 'regression'),
        createExtendedComparedIssue(createTestIssue(), 'unchanged'),
      ];

      const result = evaluateGate({
        issues,
        mode: 'audit',
      });

      expect(result.summary.byStatus.new).toBe(2);
      expect(result.summary.byStatus.regression).toBe(1);
      expect(result.summary.byStatus.unchanged).toBe(1);
    });

    it('should count blockers correctly', () => {
      const issues = [
        createTestIssue({ severity: 'critical' }),
        createTestIssue({ severity: 'high' }),
        createTestIssue({ severity: 'medium' }),
      ];

      const resultSmoke = evaluateGate({ issues, mode: 'smoke' });
      expect(resultSmoke.summary.blockers).toBe(1); // Only critical

      const resultAudit = evaluateGate({ issues, mode: 'audit' });
      expect(resultAudit.summary.blockers).toBe(2); // Critical and high
    });
  });
});

// =============================================================================
// Helper Function Tests
// =============================================================================

describe('wouldIssueFail', () => {
  it('should return true for critical in smoke mode', () => {
    const issue = createTestIssue({ severity: 'critical' });
    expect(wouldIssueFail(issue, 'smoke')).toBe(true);
  });

  it('should return false for high in smoke mode', () => {
    const issue = createTestIssue({ severity: 'high' });
    expect(wouldIssueFail(issue, 'smoke')).toBe(false);
  });

  it('should return true for high in review mode', () => {
    const issue = createTestIssue({ severity: 'high' });
    expect(wouldIssueFail(issue, 'review')).toBe(true);
  });

  it('should return true for regression in review mode', () => {
    const issue = createTestIssue({ severity: 'medium' });
    const comparedIssue = createExtendedComparedIssue(issue, 'regression');
    expect(wouldIssueFail(comparedIssue, 'review')).toBe(true);
  });

  it('should return false for unchanged in review mode', () => {
    const issue = createTestIssue({ severity: 'medium' });
    const comparedIssue = createExtendedComparedIssue(issue, 'unchanged');
    expect(wouldIssueFail(comparedIssue, 'review')).toBe(false);
  });
});

describe('getBlockingIssues', () => {
  it('should return only blockers', () => {
    const issues = [
      createTestIssue({ severity: 'critical' }),
      createTestIssue({ severity: 'high' }),
      createTestIssue({ severity: 'medium' }),
    ];

    const blockers = getBlockingIssues(issues, 'smoke');
    expect(blockers).toHaveLength(1);
    expect((blockers[0] as DetectedIssue).severity).toBe('critical');
  });

  it('should return critical and high blockers in audit mode', () => {
    const issues = [
      createTestIssue({ severity: 'critical' }),
      createTestIssue({ severity: 'high' }),
      createTestIssue({ severity: 'medium' }),
    ];

    const blockers = getBlockingIssues(issues, 'audit');
    expect(blockers).toHaveLength(2);
  });
});

describe('getGateFailingIssues', () => {
  it('should return issues that would fail the gate', () => {
    const issues = [
      createTestIssue({ severity: 'critical' }),
      createTestIssue({ severity: 'high' }),
      createTestIssue({ severity: 'medium' }),
    ];

    const failing = getGateFailingIssues(issues, 'smoke');
    expect(failing).toHaveLength(1); // Only critical

    // In review mode: critical (severity), high (severity), medium (new issue - plain DetectedIssue defaults to 'new')
    const failingReview = getGateFailingIssues(issues, 'review');
    expect(failingReview).toHaveLength(3); // All treated as new issues in review mode
  });

  it('should not count unchanged issues as failing in review mode', () => {
    const issues = [
      createTestIssue({ severity: 'critical' }),
      createExtendedComparedIssue(
        createTestIssue({ severity: 'medium' }),
        'unchanged'
      ),
    ];

    const failing = getGateFailingIssues(issues, 'review');
    expect(failing).toHaveLength(1); // Only critical, unchanged medium doesn't fail
  });
});

// =============================================================================
// Formatting Tests
// =============================================================================

describe('formatGateResult', () => {
  it('should format passing result', () => {
    const result = evaluateGate({
      issues: [],
      mode: 'smoke',
    });

    const formatted = formatGateResult(result);
    expect(formatted).toContain('PASSED');
    expect(formatted).toContain('smoke');
  });

  it('should format failing result with reasons', () => {
    const issues = [createTestIssue({ severity: 'critical' })];
    const result = evaluateGate({
      issues,
      mode: 'smoke',
    });

    const formatted = formatGateResult(result);
    expect(formatted).toContain('FAILED');
    expect(formatted).toContain('Failure Reasons');
    expect(formatted).toContain('critical');
  });

  it('should include release gate summary for audit mode', () => {
    const result = evaluateGate({
      issues: [createTestIssue({ severity: 'critical' })],
      mode: 'audit',
    });

    const formatted = formatGateResult(result);
    expect(formatted).toContain('Release Gate Summary');
  });
});

describe('formatGateResultMarkdown', () => {
  it('should format as markdown with tables', () => {
    const result = evaluateGate({
      issues: [createTestIssue({ severity: 'high' })],
      mode: 'review',
    });

    const markdown = formatGateResultMarkdown(result);
    expect(markdown).toContain('## Quality Gate');
    expect(markdown).toContain('| Metric | Count |');
    expect(markdown).toContain('| Severity | Count |');
  });
});

// =============================================================================
// Acceptance Criteria Tests
// =============================================================================

describe('Acceptance Criteria', () => {
  it('same issue set produces different gate outcomes depending on mode', () => {
    // Story 58: Unit tests show the same issue set produces different gate outcomes depending on mode

    // Create a mixed set of issues
    const criticalIssue = createTestIssue({ severity: 'critical', id: 'crit-1' });
    const highIssue = createTestIssue({ severity: 'high', id: 'high-1' });
    const mediumNewIssue = createExtendedComparedIssue(
      createTestIssue({ severity: 'medium', id: 'med-new' }),
      'new'
    );
    const mediumRegressionIssue = createExtendedComparedIssue(
      createTestIssue({ severity: 'medium', id: 'med-reg' }),
      'regression'
    );
    const lowUnchangedIssue = createExtendedComparedIssue(
      createTestIssue({ severity: 'low', id: 'low-unchanged' }),
      'unchanged'
    );

    const issues = [
      criticalIssue,
      highIssue,
      mediumNewIssue,
      mediumRegressionIssue,
      lowUnchangedIssue,
    ];

    // SMOKE mode: only critical fails
    const smokeResult = evaluateGate({
      issues,
      mode: 'smoke',
    });

    // REVIEW mode: critical, high, new, and regressions fail
    const reviewResult = evaluateGate({
      issues,
      mode: 'review',
    });

    // AUDIT mode: never hard-fails
    const auditResult = evaluateGate({
      issues,
      mode: 'audit',
    });

    // Verify different outcomes for the same issue set
    expect(smokeResult.passed).toBe(false); // Critical issue fails
    expect(smokeResult.failureReasons).toHaveLength(1); // Only critical

    expect(reviewResult.passed).toBe(false); // Multiple failures
    expect(reviewResult.failureReasons.length).toBeGreaterThan(1); // Critical, high, new, regression

    expect(auditResult.passed).toBe(true); // Never hard-fails
    expect(auditResult.canFail).toBe(false);
    expect(auditResult.releaseGateSummary).toBeDefined();
    expect(auditResult.releaseGateSummary?.releaseRecommended).toBe(false); // Due to critical

    // Verify the different failure counts
    const smokeFailingIssues = getGateFailingIssues(issues, 'smoke');
    const reviewFailingIssues = getGateFailingIssues(issues, 'review');
    const auditFailingIssues = getGateFailingIssues(issues, 'audit');

    expect(smokeFailingIssues.length).toBeLessThan(reviewFailingIssues.length);
    expect(auditFailingIssues).toHaveLength(0); // Audit has no failing issues

    // Additional verification: modes have distinct behavior
    expect(smokeResult.mode).toBe('smoke');
    expect(reviewResult.mode).toBe('review');
    expect(auditResult.mode).toBe('audit');

    // Verify that failure reasons differ
    const smokeHasRegression = smokeResult.failureReasons.some(
      (r) => r.type === 'regression'
    );
    const reviewHasRegression = reviewResult.failureReasons.some(
      (r) => r.type === 'regression'
    );

    expect(smokeHasRegression).toBe(false); // Smoke ignores regressions
    expect(reviewHasRegression).toBe(true); // Review catches regressions
  });
});
