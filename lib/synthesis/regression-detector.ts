/**
 * DesignForge Regression Detector
 *
 * Compares current run issues to baseline manifest and prior known-debt/accepted issues.
 * Classifies issues as new/resolved/regression/known-debt/unchanged.
 *
 * @module designforge/lib/synthesis/regression-detector
 */

import { z } from 'zod';
import {
  type DetectedIssue,
  type AcceptedIssue,
  DetectedIssueSchema,
} from '../types/checkers';
import {
  type BaselineManifest,
  type ComparedIssue,
  type IssueComparisonStatus,
  ComparedIssueSchema,
  IssueComparisonStatusSchema,
} from '../types/baseline';
import {
  type Waiver,
  type KnownDebt,
  waiverApplies,
} from '../types/governance';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Configuration for regression detection.
 */
export interface RegressionDetectorConfig {
  /** Which fingerprint tier to use for matching (default: 'tier2') */
  matchingTier: 'tier1' | 'tier2' | 'tier3';
  /** Whether to check waiver expiry (default: true) */
  checkWaiverExpiry: boolean;
  /** Whether to include resolved issues in output (default: true) */
  includeResolved: boolean;
  /** Timestamp to use for expiry checks (default: now) */
  now?: Date;
}

/**
 * Default configuration.
 */
export const DEFAULT_REGRESSION_CONFIG: RegressionDetectorConfig = {
  matchingTier: 'tier2',
  checkWaiverExpiry: true,
  includeResolved: true,
};

// =============================================================================
// Extended Status for Internal Use
// =============================================================================

/**
 * Extended status that includes known-debt and waived.
 */
export const ExtendedIssueStatusSchema = z.enum([
  'new',
  'resolved',
  'regression',
  'unchanged',
  'accepted',
  'known-debt',
  'waived',
]);
export type ExtendedIssueStatus = z.infer<typeof ExtendedIssueStatusSchema>;

/**
 * Extended compared issue with additional status types.
 */
export const ExtendedComparedIssueSchema = z.object({
  /** The detected issue */
  issue: DetectedIssueSchema,
  /** Comparison status (extended) */
  status: ExtendedIssueStatusSchema,
  /** Whether this issue was in the baseline */
  wasInBaseline: z.boolean(),
  /** Whether this issue is in the current run */
  isInCurrent: z.boolean(),
  /** Baseline issue fingerprints (if existed in baseline) */
  baselineFingerprints: z.object({
    tier1: z.string(),
    tier2: z.string(),
    tier3: z.string(),
  }).optional(),
  /** Associated waiver (if waived) */
  waiver: z.unknown().optional(),
  /** Associated known debt entry (if known-debt) */
  knownDebt: z.unknown().optional(),
  /** Reason for status classification */
  reason: z.string().optional(),
});
export type ExtendedComparedIssue = z.infer<typeof ExtendedComparedIssueSchema>;

// =============================================================================
// Regression Detection Result
// =============================================================================

/**
 * Result of regression detection.
 */
export const RegressionDetectionResultSchema = z.object({
  /** All compared issues with status */
  issues: z.array(ExtendedComparedIssueSchema),
  /** Summary of issue changes */
  summary: z.object({
    /** Number of new issues */
    new: z.number().int().nonnegative(),
    /** Number of resolved issues */
    resolved: z.number().int().nonnegative(),
    /** Number of regressions */
    regressions: z.number().int().nonnegative(),
    /** Number of unchanged issues */
    unchanged: z.number().int().nonnegative(),
    /** Number of accepted issues */
    accepted: z.number().int().nonnegative(),
    /** Number of known-debt issues */
    knownDebt: z.number().int().nonnegative(),
    /** Number of waived issues */
    waived: z.number().int().nonnegative(),
    /** Total issues in current run */
    totalCurrent: z.number().int().nonnegative(),
    /** Total issues in baseline */
    totalBaseline: z.number().int().nonnegative(),
  }),
  /** Warnings about expired waivers */
  expiredWaiverWarnings: z.array(z.object({
    waiverId: z.string(),
    stableId: z.string(),
    expiredAt: z.string(),
  })),
  /** Configuration used */
  config: z.object({
    matchingTier: z.enum(['tier1', 'tier2', 'tier3']),
    checkWaiverExpiry: z.boolean(),
  }),
  /** Detection timestamp */
  detectedAt: z.string().datetime(),
});
export type RegressionDetectionResult = z.infer<typeof RegressionDetectionResultSchema>;

// =============================================================================
// Historical Run Tracking
// =============================================================================

/**
 * An issue from a historical run.
 */
export interface HistoricalIssue {
  /** The stable ID (fingerprint) */
  stableId: string;
  /** When this issue was first detected */
  firstDetectedAt: string;
  /** When this issue was last seen */
  lastSeenAt: string;
  /** Run IDs where this issue appeared */
  runIds: string[];
  /** Whether this issue was ever resolved */
  wasResolved: boolean;
  /** When it was resolved (if applicable) */
  resolvedAt?: string;
}

/**
 * Track historical issues for regression detection.
 */
export const HistoricalIssueTrackingSchema = z.object({
  /** Schema version */
  version: z.number().int().positive().default(1),
  /** All tracked issues by stable ID */
  issues: z.record(z.string(), z.object({
    stableId: z.string(),
    firstDetectedAt: z.string().datetime(),
    lastSeenAt: z.string().datetime(),
    runIds: z.array(z.string()),
    wasResolved: z.boolean(),
    resolvedAt: z.string().datetime().optional(),
  })),
  /** Last updated timestamp */
  updatedAt: z.string().datetime(),
});
export type HistoricalIssueTracking = z.infer<typeof HistoricalIssueTrackingSchema>;

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Get the fingerprint for a given tier.
 */
function getFingerprint(
  issue: DetectedIssue,
  tier: 'tier1' | 'tier2' | 'tier3'
): string {
  return issue.fingerprints[tier];
}

/**
 * Build a lookup map of fingerprints to issues.
 */
function buildFingerprintMap(
  issues: DetectedIssue[],
  tier: 'tier1' | 'tier2' | 'tier3'
): Map<string, DetectedIssue> {
  const map = new Map<string, DetectedIssue>();
  for (const issue of issues) {
    const fp = getFingerprint(issue, tier);
    if (!map.has(fp)) {
      map.set(fp, issue);
    }
  }
  return map;
}

/**
 * Build a lookup map from accepted issues.
 * Uses fingerprint as the key since AcceptedIssue uses fingerprint field.
 */
function buildAcceptedMap(
  acceptedIssues: AcceptedIssue[]
): Map<string, AcceptedIssue> {
  const map = new Map<string, AcceptedIssue>();
  for (const accepted of acceptedIssues) {
    map.set(accepted.fingerprint, accepted);
  }
  return map;
}

/**
 * Build a lookup map from waivers.
 */
function buildWaiverMap(waivers: Waiver[]): Map<string, Waiver> {
  const map = new Map<string, Waiver>();
  for (const waiver of waivers) {
    map.set(waiver.stableId, waiver);
  }
  return map;
}

/**
 * Build a lookup map from known debt.
 */
function buildKnownDebtMap(knownDebt: KnownDebt[]): Map<string, KnownDebt> {
  const map = new Map<string, KnownDebt>();
  for (const debt of knownDebt) {
    // Only include open debt
    if (debt.status === 'open' || debt.status === 'in-progress') {
      map.set(debt.stableId, debt);
    }
  }
  return map;
}

/**
 * Check if a waiver is expired.
 */
function isWaiverExpired(waiver: Waiver, now: Date): boolean {
  if (!waiver.expiresAt) return false;
  return new Date(waiver.expiresAt) < now;
}

/**
 * Build a map of historically resolved issues from tracking data.
 */
function buildResolvedMap(
  tracking: HistoricalIssueTracking | undefined
): Map<string, HistoricalIssue> {
  const map = new Map<string, HistoricalIssue>();
  if (!tracking) return map;

  for (const [stableId, issue] of Object.entries(tracking.issues)) {
    if (issue.wasResolved) {
      map.set(stableId, issue);
    }
  }
  return map;
}

// =============================================================================
// Main Detection Function
// =============================================================================

/**
 * Detect regressions by comparing current issues to baseline and historical data.
 *
 * Classification logic:
 * 1. If issue has an active waiver → 'waived'
 * 2. If issue is in known debt → 'known-debt'
 * 3. If issue is accepted in baseline → 'accepted'
 * 4. If issue was previously resolved but reappeared → 'regression'
 * 5. If issue is new (not in baseline) → 'new'
 * 6. If issue is in both baseline and current → 'unchanged'
 * 7. If issue is in baseline but not current → 'resolved'
 *
 * @param currentIssues - Issues from the current run
 * @param baseline - Baseline manifest (optional)
 * @param waivers - Active waivers (optional)
 * @param knownDebt - Known debt entries (optional)
 * @param historicalTracking - Historical issue tracking (optional)
 * @param config - Configuration options
 */
export function detectRegressions(
  currentIssues: DetectedIssue[],
  baseline?: BaselineManifest,
  waivers: Waiver[] = [],
  knownDebt: KnownDebt[] = [],
  historicalTracking?: HistoricalIssueTracking,
  config: Partial<RegressionDetectorConfig> = {}
): RegressionDetectionResult {
  const fullConfig: RegressionDetectorConfig = {
    ...DEFAULT_REGRESSION_CONFIG,
    ...config,
  };
  const now = fullConfig.now || new Date();
  const tier = fullConfig.matchingTier;

  // Build lookup maps
  const currentMap = buildFingerprintMap(currentIssues, tier);
  const baselineAcceptedMap = baseline
    ? buildAcceptedMap(baseline.acceptedIssues)
    : new Map();
  const waiverMap = buildWaiverMap(waivers);
  const debtMap = buildKnownDebtMap(knownDebt);
  const resolvedMap = buildResolvedMap(historicalTracking);

  // Extract baseline issues from accepted issues (fingerprint is the ID)
  const baselineIssueIds = new Set<string>();
  if (baseline) {
    for (const accepted of baseline.acceptedIssues) {
      baselineIssueIds.add(accepted.fingerprint);
    }
  }

  const comparedIssues: ExtendedComparedIssue[] = [];
  const expiredWaiverWarnings: RegressionDetectionResult['expiredWaiverWarnings'] = [];
  const seenFingerprints = new Set<string>();

  // Classify current issues
  for (const issue of currentIssues) {
    const fp = getFingerprint(issue, tier);
    const tier1 = issue.fingerprints.tier1;
    seenFingerprints.add(fp);

    // Check for waiver (using tier1 as stableId)
    const waiver = waiverMap.get(tier1);
    if (waiver) {
      if (fullConfig.checkWaiverExpiry && isWaiverExpired(waiver, now)) {
        // Expired waiver - add warning
        expiredWaiverWarnings.push({
          waiverId: waiver.id,
          stableId: tier1,
          expiredAt: waiver.expiresAt!,
        });
        // Fall through to other classification
      } else if (
        waiverApplies(waiver, {
          route: issue.url,
          breakpoint: issue.breakpoint,
          checker: issue.checkerName,
        })
      ) {
        // Active waiver applies
        comparedIssues.push({
          issue,
          status: 'waived',
          wasInBaseline: baselineIssueIds.has(tier1),
          isInCurrent: true,
          waiver,
          reason: `Waived: ${waiver.reason}`,
        });
        continue;
      }
    }

    // Check for known debt
    const debt = debtMap.get(tier1);
    if (debt) {
      comparedIssues.push({
        issue,
        status: 'known-debt',
        wasInBaseline: baselineIssueIds.has(tier1),
        isInCurrent: true,
        knownDebt: debt,
        reason: `Known debt: ${debt.title}`,
      });
      continue;
    }

    // Check if accepted in baseline
    const accepted = baselineAcceptedMap.get(tier1);
    if (accepted) {
      comparedIssues.push({
        issue,
        status: 'accepted',
        wasInBaseline: true,
        isInCurrent: true,
        reason: `Accepted: ${accepted.reason}`,
      });
      continue;
    }

    // Check if this is a regression (was resolved but reappeared)
    const historical = resolvedMap.get(tier1);
    if (historical && historical.wasResolved) {
      comparedIssues.push({
        issue,
        status: 'regression',
        wasInBaseline: true,
        isInCurrent: true,
        reason: `Previously resolved at ${historical.resolvedAt}, now reappeared`,
      });
      continue;
    }

    // Check if in baseline (unchanged) or new
    if (baselineIssueIds.has(tier1)) {
      comparedIssues.push({
        issue,
        status: 'unchanged',
        wasInBaseline: true,
        isInCurrent: true,
      });
    } else {
      comparedIssues.push({
        issue,
        status: 'new',
        wasInBaseline: false,
        isInCurrent: true,
        reason: 'Not found in baseline',
      });
    }
  }

  // Find resolved issues (in baseline but not in current)
  if (fullConfig.includeResolved && baseline) {
    for (const accepted of baseline.acceptedIssues) {
      const fp = accepted.fingerprint;
      // Check if any current issue matches this fingerprint
      const stillExists = currentIssues.some(
        (issue) => issue.fingerprints[accepted.matchTier] === fp
      );

      if (!stillExists) {
        // Create a minimal issue representation for resolved issues
        // Since AcceptedIssue doesn't store the original issue, we create a placeholder
        comparedIssues.push({
          issue: {
            stableId: `resolved-${fp}`,
            fingerprints: {
              tier1: fp,
              tier2: fp,
              tier3: fp,
            },
            checkerName: 'unknown',
            ruleId: 'unknown',
            severity: 'medium',
            category: 'other',
            message: 'Issue was resolved',
            url: 'unknown',
            lastSeenAt: accepted.acceptedAt,
            acknowledged: false,
          } as DetectedIssue,
          status: 'resolved',
          wasInBaseline: true,
          isInCurrent: false,
          baselineFingerprints: {
            tier1: fp,
            tier2: fp,
            tier3: fp,
          },
          reason: 'No longer detected in current run',
        });
      }
    }
  }

  // Calculate summary
  const summary = {
    new: 0,
    resolved: 0,
    regressions: 0,
    unchanged: 0,
    accepted: 0,
    knownDebt: 0,
    waived: 0,
    totalCurrent: currentIssues.length,
    totalBaseline: baseline?.acceptedIssues.length || 0,
  };

  for (const compared of comparedIssues) {
    switch (compared.status) {
      case 'new':
        summary.new++;
        break;
      case 'resolved':
        summary.resolved++;
        break;
      case 'regression':
        summary.regressions++;
        break;
      case 'unchanged':
        summary.unchanged++;
        break;
      case 'accepted':
        summary.accepted++;
        break;
      case 'known-debt':
        summary.knownDebt++;
        break;
      case 'waived':
        summary.waived++;
        break;
    }
  }

  return {
    issues: comparedIssues,
    summary,
    expiredWaiverWarnings,
    config: {
      matchingTier: fullConfig.matchingTier,
      checkWaiverExpiry: fullConfig.checkWaiverExpiry,
    },
    detectedAt: now.toISOString(),
  };
}

// =============================================================================
// Convenience Functions
// =============================================================================

/**
 * Filter compared issues by status.
 */
export function filterByStatus(
  result: RegressionDetectionResult,
  statuses: ExtendedIssueStatus[]
): ExtendedComparedIssue[] {
  return result.issues.filter((issue) =>
    statuses.includes(issue.status as ExtendedIssueStatus)
  );
}

/**
 * Get only new issues.
 */
export function getNewIssues(
  result: RegressionDetectionResult
): ExtendedComparedIssue[] {
  return filterByStatus(result, ['new']);
}

/**
 * Get only regressions.
 */
export function getRegressions(
  result: RegressionDetectionResult
): ExtendedComparedIssue[] {
  return filterByStatus(result, ['regression']);
}

/**
 * Get issues that should fail quality gates (new + regressions).
 */
export function getBlockingIssues(
  result: RegressionDetectionResult
): ExtendedComparedIssue[] {
  return filterByStatus(result, ['new', 'regression']);
}

/**
 * Get suppressed issues (waived + known-debt + accepted).
 */
export function getSuppressedIssues(
  result: RegressionDetectionResult
): ExtendedComparedIssue[] {
  return filterByStatus(result, ['waived', 'known-debt', 'accepted']);
}

/**
 * Check if a run has any regressions.
 */
export function hasRegressions(result: RegressionDetectionResult): boolean {
  return result.summary.regressions > 0;
}

/**
 * Check if a run has any new issues.
 */
export function hasNewIssues(result: RegressionDetectionResult): boolean {
  return result.summary.new > 0;
}

/**
 * Check if a run has any blocking issues.
 */
export function hasBlockingIssues(result: RegressionDetectionResult): boolean {
  return result.summary.new > 0 || result.summary.regressions > 0;
}

/**
 * Convert extended status to standard comparison status.
 * Maps 'known-debt' and 'waived' to 'accepted' for compatibility.
 */
export function toStandardStatus(
  status: ExtendedIssueStatus
): IssueComparisonStatus {
  if (status === 'known-debt' || status === 'waived') {
    return 'accepted';
  }
  return status as IssueComparisonStatus;
}

/**
 * Convert extended compared issue to standard compared issue.
 */
export function toStandardComparedIssue(
  extended: ExtendedComparedIssue
): ComparedIssue {
  return {
    issue: extended.issue,
    status: toStandardStatus(extended.status),
    wasInBaseline: extended.wasInBaseline,
    isInCurrent: extended.isInCurrent,
    baselineFingerprints: extended.baselineFingerprints,
  };
}

// =============================================================================
// Historical Tracking Updates
// =============================================================================

/**
 * Update historical tracking with results from a new run.
 */
export function updateHistoricalTracking(
  tracking: HistoricalIssueTracking | undefined,
  result: RegressionDetectionResult,
  runId: string
): HistoricalIssueTracking {
  const now = new Date().toISOString();
  const issues: Record<string, HistoricalIssue> = tracking?.issues || {};

  // Update existing issues and add new ones
  for (const compared of result.issues) {
    if (!compared.isInCurrent) continue;

    const stableId = compared.issue.fingerprints.tier1;
    const existing = issues[stableId];

    if (existing) {
      // Update existing entry
      issues[stableId] = {
        ...existing,
        lastSeenAt: now,
        runIds: [...existing.runIds, runId],
        wasResolved: false,
        resolvedAt: undefined,
      };
    } else {
      // New entry
      issues[stableId] = {
        stableId,
        firstDetectedAt: now,
        lastSeenAt: now,
        runIds: [runId],
        wasResolved: false,
      };
    }
  }

  // Mark resolved issues
  for (const compared of result.issues) {
    if (compared.status === 'resolved') {
      const stableId = compared.issue.fingerprints.tier1;
      const existing = issues[stableId];
      if (existing && !existing.wasResolved) {
        issues[stableId] = {
          ...existing,
          wasResolved: true,
          resolvedAt: now,
        };
      }
    }
  }

  return {
    version: 1,
    issues,
    updatedAt: now,
  };
}

/**
 * Create empty historical tracking.
 */
export function createEmptyTracking(): HistoricalIssueTracking {
  return {
    version: 1,
    issues: {},
    updatedAt: new Date().toISOString(),
  };
}
