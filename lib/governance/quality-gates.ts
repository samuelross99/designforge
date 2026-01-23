/**
 * DesignForge Quality Gates
 *
 * Mode-specific pass/fail behavior for CI integration.
 * - smoke: deterministic blockers only, no AI gating
 * - review: regressions + critical issues fail
 * - audit: never hard-fail, report release gate summary
 *
 * @module designforge/lib/governance/quality-gates
 */

import { z } from 'zod';
import { type RunMode, RunModeSchema, type Severity } from '../types/config';
import { type DetectedIssue } from '../types/checkers';
import {
  type ExtendedComparedIssue,
  type ExtendedIssueStatus,
} from '../synthesis/regression-detector';

// =============================================================================
// Gate Configuration
// =============================================================================

/**
 * Configuration for a specific severity level.
 */
export const SeverityGateConfigSchema = z.object({
  /** Whether this severity causes a gate failure */
  failsGate: z.boolean(),
  /** Whether this severity is a blocker (prevents release) */
  isBlocker: z.boolean(),
  /** Minimum count to trigger failure (0 = any) */
  threshold: z.number().int().nonnegative().default(0),
});
export type SeverityGateConfig = z.infer<typeof SeverityGateConfigSchema>;

/**
 * Configuration for status-based gate behavior.
 */
export const StatusGateConfigSchema = z.object({
  /** Whether new issues fail the gate */
  newIssuesFail: z.boolean(),
  /** Whether regressions fail the gate */
  regressionsFail: z.boolean(),
  /** Whether unchanged issues are counted as failures */
  unchangedIssuesFail: z.boolean(),
});
export type StatusGateConfig = z.infer<typeof StatusGateConfigSchema>;

/**
 * Quality gate configuration for a run mode.
 */
export const QualityGateConfigSchema = z.object({
  /** Run mode this config applies to */
  mode: RunModeSchema,
  /** Whether the gate can hard-fail */
  canFail: z.boolean(),
  /** Whether AI gating is enabled */
  aiGatingEnabled: z.boolean(),
  /** Severity configurations */
  severityConfig: z.record(z.string(), SeverityGateConfigSchema),
  /** Status configurations */
  statusConfig: StatusGateConfigSchema,
  /** Description of the gate behavior */
  description: z.string(),
});
export type QualityGateConfig = z.infer<typeof QualityGateConfigSchema>;

// =============================================================================
// Default Configurations
// =============================================================================

/**
 * Smoke mode: Fast, deterministic checks only. No AI.
 * - Only critical blockers fail
 * - No AI gating
 * - Deterministic results
 */
export const SMOKE_GATE_CONFIG: QualityGateConfig = {
  mode: 'smoke',
  canFail: true,
  aiGatingEnabled: false,
  severityConfig: {
    critical: { failsGate: true, isBlocker: true, threshold: 0 },
    high: { failsGate: false, isBlocker: false, threshold: 0 },
    medium: { failsGate: false, isBlocker: false, threshold: 0 },
    low: { failsGate: false, isBlocker: false, threshold: 0 },
    info: { failsGate: false, isBlocker: false, threshold: 0 },
  },
  statusConfig: {
    newIssuesFail: false,
    regressionsFail: false,
    unchangedIssuesFail: false,
  },
  description:
    'Smoke mode: deterministic blockers only. Critical issues fail immediately.',
};

/**
 * Review mode: Full analysis including regressions.
 * - Critical issues and regressions fail
 * - AI gating enabled
 * - Suitable for PR reviews
 */
export const REVIEW_GATE_CONFIG: QualityGateConfig = {
  mode: 'review',
  canFail: true,
  aiGatingEnabled: true,
  severityConfig: {
    critical: { failsGate: true, isBlocker: true, threshold: 0 },
    high: { failsGate: true, isBlocker: false, threshold: 0 },
    medium: { failsGate: false, isBlocker: false, threshold: 0 },
    low: { failsGate: false, isBlocker: false, threshold: 0 },
    info: { failsGate: false, isBlocker: false, threshold: 0 },
  },
  statusConfig: {
    newIssuesFail: true,
    regressionsFail: true,
    unchangedIssuesFail: false,
  },
  description:
    'Review mode: regressions and critical/high issues fail. AI gating enabled.',
};

/**
 * Audit mode: Comprehensive audit. Never hard-fails.
 * - Reports all issues
 * - AI gating enabled
 * - No hard failures, only release gate summaries
 */
export const AUDIT_GATE_CONFIG: QualityGateConfig = {
  mode: 'audit',
  canFail: false,
  aiGatingEnabled: true,
  severityConfig: {
    critical: { failsGate: false, isBlocker: true, threshold: 0 },
    high: { failsGate: false, isBlocker: true, threshold: 0 },
    medium: { failsGate: false, isBlocker: false, threshold: 0 },
    low: { failsGate: false, isBlocker: false, threshold: 0 },
    info: { failsGate: false, isBlocker: false, threshold: 0 },
  },
  statusConfig: {
    newIssuesFail: false,
    regressionsFail: false,
    unchangedIssuesFail: false,
  },
  description:
    'Audit mode: comprehensive analysis. Never hard-fails. Reports release gate summary.',
};

/**
 * Get gate configuration for a run mode.
 */
export function getGateConfig(mode: RunMode): QualityGateConfig {
  switch (mode) {
    case 'smoke':
      return SMOKE_GATE_CONFIG;
    case 'review':
      return REVIEW_GATE_CONFIG;
    case 'audit':
      return AUDIT_GATE_CONFIG;
    default:
      return SMOKE_GATE_CONFIG;
  }
}

// =============================================================================
// Gate Result Types
// =============================================================================

/**
 * Individual gate failure reason.
 */
export const GateFailureReasonSchema = z.object({
  /** Type of failure */
  type: z.enum(['severity', 'regression', 'new-issue', 'threshold']),
  /** Description of the failure */
  message: z.string(),
  /** Number of issues causing this failure */
  count: z.number().int().nonnegative(),
  /** Whether this is a blocker */
  isBlocker: z.boolean(),
  /** Example issues (limited) */
  examples: z.array(z.string()).max(5),
});
export type GateFailureReason = z.infer<typeof GateFailureReasonSchema>;

/**
 * Release gate summary for audit mode.
 */
export const ReleaseGateSummarySchema = z.object({
  /** Total blockers found */
  blockerCount: z.number().int().nonnegative(),
  /** Critical issues */
  criticalCount: z.number().int().nonnegative(),
  /** High severity issues */
  highCount: z.number().int().nonnegative(),
  /** Regressions found */
  regressionCount: z.number().int().nonnegative(),
  /** New issues found */
  newIssueCount: z.number().int().nonnegative(),
  /** Whether release is recommended */
  releaseRecommended: z.boolean(),
  /** Summary message */
  message: z.string(),
  /** Recommendations for release */
  recommendations: z.array(z.string()),
});
export type ReleaseGateSummary = z.infer<typeof ReleaseGateSummarySchema>;

/**
 * Quality gate evaluation result.
 */
export const GateResultSchema = z.object({
  /** Run mode used for evaluation */
  mode: RunModeSchema,
  /** Whether the gate passed */
  passed: z.boolean(),
  /** Whether the gate could fail (audit mode can't) */
  canFail: z.boolean(),
  /** Failure reasons if any */
  failureReasons: z.array(GateFailureReasonSchema),
  /** Summary counts */
  summary: z.object({
    total: z.number().int().nonnegative(),
    byStatus: z.record(z.string(), z.number().int().nonnegative()),
    bySeverity: z.record(z.string(), z.number().int().nonnegative()),
    blockers: z.number().int().nonnegative(),
    regressions: z.number().int().nonnegative(),
    newIssues: z.number().int().nonnegative(),
  }),
  /** Release gate summary (for audit mode) */
  releaseGateSummary: ReleaseGateSummarySchema.optional(),
  /** Evaluation timestamp */
  evaluatedAt: z.string().datetime(),
});
export type GateResult = z.infer<typeof GateResultSchema>;

// =============================================================================
// Quality Gate Evaluator
// =============================================================================

/**
 * Type for items that can be evaluated by the gate.
 */
export type GateIssueInput = DetectedIssue | ExtendedComparedIssue;

/**
 * Input for quality gate evaluation.
 */
export interface GateEvaluationInput {
  /** Issues to evaluate (can be DetectedIssue or ExtendedComparedIssue or mixed) */
  issues: GateIssueInput[];
  /** Run mode */
  mode: RunMode;
  /** Custom gate configuration (optional) */
  config?: QualityGateConfig;
}

/**
 * Type guard to check if issues are ExtendedComparedIssue.
 */
function isExtendedComparedIssues(
  issues: DetectedIssue[] | ExtendedComparedIssue[]
): issues is ExtendedComparedIssue[] {
  if (issues.length === 0) return false;
  return 'status' in issues[0] && 'issue' in issues[0];
}

/**
 * Extract the actual DetectedIssue from input.
 */
function extractIssue(
  item: DetectedIssue | ExtendedComparedIssue
): DetectedIssue {
  if ('issue' in item && 'status' in item) {
    return item.issue;
  }
  return item;
}

/**
 * Extract the status from ExtendedComparedIssue or determine from DetectedIssue.
 */
function extractStatus(
  item: DetectedIssue | ExtendedComparedIssue
): ExtendedIssueStatus {
  if ('status' in item && 'issue' in item) {
    return item.status as ExtendedIssueStatus;
  }
  // Default: treat as 'new' for plain DetectedIssue
  return 'new';
}

/**
 * Evaluate quality gate for a set of issues.
 */
export function evaluateGate(input: GateEvaluationInput): GateResult {
  const { issues, mode, config: customConfig } = input;
  const config = customConfig || getGateConfig(mode);

  const failureReasons: GateFailureReason[] = [];
  const byStatus: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  let blockers = 0;
  let regressions = 0;
  let newIssues = 0;

  // Process each issue
  for (const item of issues) {
    const issue = extractIssue(item);
    const status = extractStatus(item);

    // Count by status
    byStatus[status] = (byStatus[status] || 0) + 1;

    // Count by severity
    bySeverity[issue.severity] = (bySeverity[issue.severity] || 0) + 1;

    // Check severity config
    const severityConfig = config.severityConfig[issue.severity];
    if (severityConfig?.isBlocker) {
      blockers++;
    }

    // Count regressions and new issues
    if (status === 'regression') {
      regressions++;
    } else if (status === 'new') {
      newIssues++;
    }
  }

  // Evaluate gate failures
  // 1. Check severity-based failures
  for (const [severity, count] of Object.entries(bySeverity)) {
    const severityConfig = config.severityConfig[severity];
    if (severityConfig?.failsGate && count > severityConfig.threshold) {
      const examples = issues
        .filter((item) => extractIssue(item).severity === severity)
        .slice(0, 5)
        .map((item) => extractIssue(item).message);

      failureReasons.push({
        type: 'severity',
        message: `${count} ${severity} issue${count > 1 ? 's' : ''} found`,
        count,
        isBlocker: severityConfig.isBlocker,
        examples,
      });
    }
  }

  // 2. Check regression failures
  if (config.statusConfig.regressionsFail && regressions > 0) {
    const examples = issues
      .filter((item) => extractStatus(item) === 'regression')
      .slice(0, 5)
      .map((item) => extractIssue(item).message);

    failureReasons.push({
      type: 'regression',
      message: `${regressions} regression${regressions > 1 ? 's' : ''} found`,
      count: regressions,
      isBlocker: true,
      examples,
    });
  }

  // 3. Check new issue failures
  if (config.statusConfig.newIssuesFail && newIssues > 0) {
    const examples = issues
      .filter((item) => extractStatus(item) === 'new')
      .slice(0, 5)
      .map((item) => extractIssue(item).message);

    failureReasons.push({
      type: 'new-issue',
      message: `${newIssues} new issue${newIssues > 1 ? 's' : ''} found`,
      count: newIssues,
      isBlocker: false,
      examples,
    });
  }

  // Determine pass/fail
  const hasFailures = failureReasons.length > 0;
  const passed = config.canFail ? !hasFailures : true;

  // Generate release gate summary for audit mode
  let releaseGateSummary: ReleaseGateSummary | undefined;
  if (mode === 'audit') {
    releaseGateSummary = generateReleaseGateSummary({
      blockers,
      criticalCount: bySeverity['critical'] || 0,
      highCount: bySeverity['high'] || 0,
      regressions,
      newIssues,
    });
  }

  return {
    mode,
    passed,
    canFail: config.canFail,
    failureReasons,
    summary: {
      total: issues.length,
      byStatus,
      bySeverity,
      blockers,
      regressions,
      newIssues,
    },
    releaseGateSummary,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * Generate release gate summary for audit mode.
 */
function generateReleaseGateSummary(counts: {
  blockers: number;
  criticalCount: number;
  highCount: number;
  regressions: number;
  newIssues: number;
}): ReleaseGateSummary {
  const { blockers, criticalCount, highCount, regressions, newIssues } = counts;

  const recommendations: string[] = [];
  let releaseRecommended = true;
  let message = '';

  // Evaluate release recommendation
  if (criticalCount > 0) {
    releaseRecommended = false;
    recommendations.push(
      `Fix ${criticalCount} critical issue${criticalCount > 1 ? 's' : ''} before release`
    );
  }

  if (regressions > 0) {
    releaseRecommended = false;
    recommendations.push(
      `Review and fix ${regressions} regression${regressions > 1 ? 's' : ''}`
    );
  }

  if (highCount > 3) {
    releaseRecommended = false;
    recommendations.push(
      `Address high-severity issues (${highCount} found, max 3 recommended)`
    );
  } else if (highCount > 0) {
    recommendations.push(
      `Consider addressing ${highCount} high-severity issue${highCount > 1 ? 's' : ''}`
    );
  }

  if (newIssues > 5) {
    recommendations.push(
      `Review ${newIssues} new issues introduced in this release`
    );
  }

  // Generate summary message
  if (releaseRecommended) {
    if (blockers === 0 && regressions === 0 && criticalCount === 0) {
      message = 'Release recommended: No blockers, regressions, or critical issues found.';
    } else {
      message =
        'Release recommended with caution: Minor issues found that should be monitored.';
    }
  } else {
    const reasons: string[] = [];
    if (criticalCount > 0) reasons.push(`${criticalCount} critical`);
    if (regressions > 0) reasons.push(`${regressions} regressions`);
    if (highCount > 3) reasons.push(`${highCount} high-severity`);
    message = `Release NOT recommended: ${reasons.join(', ')} found.`;
  }

  if (recommendations.length === 0) {
    recommendations.push('No immediate action required');
  }

  return {
    blockerCount: blockers,
    criticalCount,
    highCount,
    regressionCount: regressions,
    newIssueCount: newIssues,
    releaseRecommended,
    message,
    recommendations,
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if a single issue would fail the gate.
 */
export function wouldIssueFail(
  issue: GateIssueInput,
  mode: RunMode
): boolean {
  const config = getGateConfig(mode);
  const detectedIssue = extractIssue(issue);
  const status = extractStatus(issue);

  // Check severity
  const severityConfig = config.severityConfig[detectedIssue.severity];
  if (severityConfig?.failsGate) {
    return true;
  }

  // Check status
  if (config.statusConfig.regressionsFail && status === 'regression') {
    return true;
  }
  if (config.statusConfig.newIssuesFail && status === 'new') {
    return true;
  }

  return false;
}

/**
 * Get blocking issues from a set.
 */
export function getBlockingIssues(
  issues: GateIssueInput[],
  mode: RunMode
): GateIssueInput[] {
  const config = getGateConfig(mode);

  return issues.filter((item) => {
    const issue = extractIssue(item);
    const severityConfig = config.severityConfig[issue.severity];
    return severityConfig?.isBlocker;
  });
}

/**
 * Get issues that would cause gate failure.
 */
export function getGateFailingIssues(
  issues: GateIssueInput[],
  mode: RunMode
): GateIssueInput[] {
  return issues.filter((item) => wouldIssueFail(item, mode));
}

/**
 * Format gate result as a human-readable string.
 */
export function formatGateResult(result: GateResult): string {
  const lines: string[] = [];

  const status = result.passed ? '✅ PASSED' : '❌ FAILED';
  lines.push(`Quality Gate (${result.mode}): ${status}`);
  lines.push('');

  // Summary
  lines.push(`Total issues: ${result.summary.total}`);
  lines.push(`Blockers: ${result.summary.blockers}`);
  lines.push(`Regressions: ${result.summary.regressions}`);
  lines.push(`New issues: ${result.summary.newIssues}`);
  lines.push('');

  // By severity
  lines.push('By Severity:');
  for (const [severity, count] of Object.entries(result.summary.bySeverity)) {
    if (count > 0) {
      lines.push(`  ${severity}: ${count}`);
    }
  }
  lines.push('');

  // Failure reasons
  if (result.failureReasons.length > 0) {
    lines.push('Failure Reasons:');
    for (const reason of result.failureReasons) {
      const blockerTag = reason.isBlocker ? ' [BLOCKER]' : '';
      lines.push(`  - ${reason.message}${blockerTag}`);
      if (reason.examples.length > 0) {
        for (const example of reason.examples) {
          lines.push(`    • ${example}`);
        }
      }
    }
    lines.push('');
  }

  // Release gate summary
  if (result.releaseGateSummary) {
    lines.push('Release Gate Summary:');
    lines.push(`  ${result.releaseGateSummary.message}`);
    if (result.releaseGateSummary.recommendations.length > 0) {
      lines.push('  Recommendations:');
      for (const rec of result.releaseGateSummary.recommendations) {
        lines.push(`    • ${rec}`);
      }
    }
  }

  return lines.join('\n');
}

/**
 * Generate markdown-formatted gate result.
 */
export function formatGateResultMarkdown(result: GateResult): string {
  const lines: string[] = [];

  const status = result.passed ? '✅ PASSED' : '❌ FAILED';
  lines.push(`## Quality Gate (${result.mode}): ${status}`);
  lines.push('');

  // Summary table
  lines.push('### Summary');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('|--------|-------|');
  lines.push(`| Total issues | ${result.summary.total} |`);
  lines.push(`| Blockers | ${result.summary.blockers} |`);
  lines.push(`| Regressions | ${result.summary.regressions} |`);
  lines.push(`| New issues | ${result.summary.newIssues} |`);
  lines.push('');

  // By severity
  lines.push('### By Severity');
  lines.push('');
  lines.push('| Severity | Count |');
  lines.push('|----------|-------|');
  for (const [severity, count] of Object.entries(result.summary.bySeverity)) {
    if (count > 0) {
      lines.push(`| ${severity} | ${count} |`);
    }
  }
  lines.push('');

  // Failure reasons
  if (result.failureReasons.length > 0) {
    lines.push('### Failure Reasons');
    lines.push('');
    for (const reason of result.failureReasons) {
      const blockerTag = reason.isBlocker ? ' **[BLOCKER]**' : '';
      lines.push(`- **${reason.message}**${blockerTag}`);
      if (reason.examples.length > 0) {
        for (const example of reason.examples) {
          lines.push(`  - ${example}`);
        }
      }
    }
    lines.push('');
  }

  // Release gate summary
  if (result.releaseGateSummary) {
    lines.push('### Release Gate Summary');
    lines.push('');
    const recommendIcon = result.releaseGateSummary.releaseRecommended
      ? '✅'
      : '⚠️';
    lines.push(`${recommendIcon} ${result.releaseGateSummary.message}`);
    lines.push('');
    if (result.releaseGateSummary.recommendations.length > 0) {
      lines.push('**Recommendations:**');
      for (const rec of result.releaseGateSummary.recommendations) {
        lines.push(`- ${rec}`);
      }
    }
  }

  return lines.join('\n');
}
