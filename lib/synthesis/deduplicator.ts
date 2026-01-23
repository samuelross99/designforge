/**
 * DesignForge Issue Deduplicator
 *
 * Deduplicates issues across breakpoints and pages using tiered stable IDs.
 * Uses deterministic tie-breakers to select the best representative issue.
 *
 * @module designforge/lib/synthesis/deduplicator
 */

import { z } from 'zod';
import {
  DetectedIssueSchema,
  type DetectedIssue,
  type IssueEvidence,
} from '../types/checkers';
import { type Severity } from '../types/config';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Deduplication tier to use for grouping.
 */
export type DeduplicationTier = 'tier1' | 'tier2' | 'tier3';

/**
 * Configuration for deduplication behavior.
 */
export interface DeduplicationConfig {
  /** Which fingerprint tier to use for grouping (default: 'tier2') */
  tier: DeduplicationTier;
  /** Breakpoint preference order (first = highest priority) */
  breakpointPreference: string[];
  /** Whether to merge evidence from all instances (default: true) */
  mergeEvidence: boolean;
  /** Whether to track all affected breakpoints (default: true) */
  trackAffectedBreakpoints: boolean;
}

/**
 * Default deduplication configuration.
 */
export const DEFAULT_DEDUP_CONFIG: DeduplicationConfig = {
  tier: 'tier2',
  breakpointPreference: ['desktop', 'tablet', 'mobile'],
  mergeEvidence: true,
  trackAffectedBreakpoints: true,
};

// =============================================================================
// Aggregated Issue Schema
// =============================================================================

/**
 * An aggregated issue combining multiple instances across breakpoints/pages.
 */
export const AggregatedIssueSchema = z.object({
  /** Representative issue (the "best" instance) */
  representative: DetectedIssueSchema,
  /** Fingerprint used for grouping */
  groupFingerprint: z.string(),
  /** Tier used for grouping */
  groupTier: z.enum(['tier1', 'tier2', 'tier3']),
  /** Number of instances that were deduplicated */
  instanceCount: z.number().int().positive(),
  /** All affected breakpoints */
  affectedBreakpoints: z.array(z.string()),
  /** All affected URLs */
  affectedUrls: z.array(z.string()),
  /** Combined evidence from all instances */
  mergedEvidence: z.array(z.object({
    breakpoint: z.string().optional(),
    url: z.string(),
    evidence: z.unknown().optional(),
    bounds: z.object({
      x: z.number(),
      y: z.number(),
      width: z.number(),
      height: z.number(),
    }).optional(),
  })),
  /** First time any instance was detected */
  firstDetected: z.string().datetime(),
  /** Most recent detection time */
  lastDetected: z.string().datetime(),
});
export type AggregatedIssue = z.infer<typeof AggregatedIssueSchema>;

// =============================================================================
// Deduplication Result Schema
// =============================================================================

/**
 * Result of deduplication.
 */
export const DeduplicationResultSchema = z.object({
  /** Aggregated issues after deduplication */
  issues: z.array(AggregatedIssueSchema),
  /** Original issue count before deduplication */
  originalCount: z.number().int().nonnegative(),
  /** Final issue count after deduplication */
  finalCount: z.number().int().nonnegative(),
  /** Deduplication ratio (finalCount / originalCount) */
  deduplicationRatio: z.number().min(0).max(1),
  /** Summary by severity after deduplication */
  summary: z.object({
    critical: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
  }),
  /** Configuration used */
  config: z.object({
    tier: z.enum(['tier1', 'tier2', 'tier3']),
    breakpointPreference: z.array(z.string()),
  }),
  /** Deduplication timestamp */
  deduplicatedAt: z.string().datetime(),
});
export type DeduplicationResult = z.infer<typeof DeduplicationResultSchema>;

// =============================================================================
// Severity Utilities
// =============================================================================

/**
 * Severity priority (lower number = higher priority).
 */
const SEVERITY_PRIORITY: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

/**
 * Get severity priority (lower = more severe).
 */
function getSeverityPriority(severity: Severity): number {
  return SEVERITY_PRIORITY[severity] ?? 99;
}

/**
 * Compare two severities (-1 if a is more severe, 1 if b is more severe, 0 if equal).
 */
function compareSeverity(a: Severity, b: Severity): number {
  return getSeverityPriority(a) - getSeverityPriority(b);
}

// =============================================================================
// Breakpoint Utilities
// =============================================================================

/**
 * Get breakpoint priority based on preference order.
 */
function getBreakpointPriority(
  breakpoint: string | undefined,
  preference: string[]
): number {
  if (!breakpoint) return 999;
  const index = preference.indexOf(breakpoint.toLowerCase());
  return index >= 0 ? index : 998;
}

/**
 * Compare two breakpoints based on preference order.
 */
function compareBreakpoints(
  a: string | undefined,
  b: string | undefined,
  preference: string[]
): number {
  return (
    getBreakpointPriority(a, preference) - getBreakpointPriority(b, preference)
  );
}

// =============================================================================
// Issue Selection (Tie-Breakers)
// =============================================================================

/**
 * Select the best representative issue from a group using deterministic tie-breakers.
 *
 * Tie-breaker order:
 * 1. Higher severity wins
 * 2. Preferred breakpoint wins (desktop > tablet > mobile)
 * 3. More evidence wins
 * 4. Earlier detection wins
 * 5. Alphabetical URL (for absolute determinism)
 */
function selectRepresentative(
  issues: DetectedIssue[],
  config: DeduplicationConfig
): DetectedIssue {
  if (issues.length === 0) {
    throw new Error('Cannot select representative from empty issue list');
  }
  if (issues.length === 1) {
    return issues[0];
  }

  return issues.reduce((best, current) => {
    // 1. Higher severity wins
    const severityCompare = compareSeverity(current.severity, best.severity);
    if (severityCompare < 0) return current;
    if (severityCompare > 0) return best;

    // 2. Preferred breakpoint wins
    const breakpointCompare = compareBreakpoints(
      current.breakpoint,
      best.breakpoint,
      config.breakpointPreference
    );
    if (breakpointCompare < 0) return current;
    if (breakpointCompare > 0) return best;

    // 3. More evidence wins
    const currentEvidenceScore = getEvidenceScore(current.evidence);
    const bestEvidenceScore = getEvidenceScore(best.evidence);
    if (currentEvidenceScore > bestEvidenceScore) return current;
    if (currentEvidenceScore < bestEvidenceScore) return best;

    // 4. Earlier detection wins
    const currentFirst = current.firstDetectedAt || current.lastSeenAt;
    const bestFirst = best.firstDetectedAt || best.lastSeenAt;
    if (currentFirst < bestFirst) return current;
    if (currentFirst > bestFirst) return best;

    // 5. Alphabetical URL (for absolute determinism)
    return current.url.localeCompare(best.url) < 0 ? current : best;
  });
}

/**
 * Calculate an evidence score for tie-breaking.
 * Higher score = more complete evidence.
 */
function getEvidenceScore(evidence: IssueEvidence | undefined): number {
  if (!evidence) return 0;

  let score = 0;
  if (evidence.htmlSnippet) score += 3;
  if (evidence.screenshotPath) score += 3;
  if (evidence.screenshotBounds) score += 1;
  if (evidence.computedStyles && Object.keys(evidence.computedStyles).length > 0) score += 2;
  if (evidence.consoleMessage) score += 2;
  if (evidence.additionalData && Object.keys(evidence.additionalData).length > 0) score += 1;

  return score;
}

// =============================================================================
// Core Deduplication Logic
// =============================================================================

/**
 * Get the fingerprint for grouping based on tier.
 */
function getGroupFingerprint(issue: DetectedIssue, tier: DeduplicationTier): string {
  return issue.fingerprints[tier];
}

/**
 * Merge evidence from multiple issues.
 */
function mergeEvidenceFromIssues(
  issues: DetectedIssue[]
): AggregatedIssue['mergedEvidence'] {
  return issues.map((issue) => ({
    breakpoint: issue.breakpoint,
    url: issue.url,
    evidence: issue.evidence,
    bounds: issue.bounds,
  }));
}

/**
 * Get all unique breakpoints from issues.
 */
function getAffectedBreakpoints(issues: DetectedIssue[]): string[] {
  const breakpoints = new Set<string>();
  for (const issue of issues) {
    if (issue.breakpoint) {
      breakpoints.add(issue.breakpoint);
    }
  }
  return Array.from(breakpoints).sort();
}

/**
 * Get all unique URLs from issues.
 */
function getAffectedUrls(issues: DetectedIssue[]): string[] {
  const urls = new Set<string>();
  for (const issue of issues) {
    urls.add(issue.url);
  }
  return Array.from(urls).sort();
}

/**
 * Get the earliest detection time from issues.
 */
function getFirstDetected(issues: DetectedIssue[]): string {
  return issues.reduce((earliest, issue) => {
    const time = issue.firstDetectedAt || issue.lastSeenAt;
    return time < earliest ? time : earliest;
  }, issues[0].firstDetectedAt || issues[0].lastSeenAt);
}

/**
 * Get the most recent detection time from issues.
 */
function getLastDetected(issues: DetectedIssue[]): string {
  return issues.reduce((latest, issue) => {
    return issue.lastSeenAt > latest ? issue.lastSeenAt : latest;
  }, issues[0].lastSeenAt);
}

/**
 * Create an aggregated issue from a group of duplicate issues.
 */
function createAggregatedIssue(
  issues: DetectedIssue[],
  groupFingerprint: string,
  tier: DeduplicationTier,
  config: DeduplicationConfig
): AggregatedIssue {
  const representative = selectRepresentative(issues, config);

  return {
    representative,
    groupFingerprint,
    groupTier: tier,
    instanceCount: issues.length,
    affectedBreakpoints: config.trackAffectedBreakpoints
      ? getAffectedBreakpoints(issues)
      : representative.breakpoint
        ? [representative.breakpoint]
        : [],
    affectedUrls: getAffectedUrls(issues),
    mergedEvidence: config.mergeEvidence ? mergeEvidenceFromIssues(issues) : [],
    firstDetected: getFirstDetected(issues),
    lastDetected: getLastDetected(issues),
  };
}

// =============================================================================
// Main Deduplication Function
// =============================================================================

/**
 * Deduplicate issues across breakpoints and pages.
 *
 * Groups issues by the specified fingerprint tier and selects the best
 * representative for each group using deterministic tie-breakers.
 *
 * @param issues - Array of detected issues to deduplicate
 * @param config - Optional deduplication configuration
 * @returns Deduplication result with aggregated issues
 */
export function deduplicateIssues(
  issues: DetectedIssue[],
  config: Partial<DeduplicationConfig> = {}
): DeduplicationResult {
  const fullConfig: DeduplicationConfig = {
    ...DEFAULT_DEDUP_CONFIG,
    ...config,
  };

  if (issues.length === 0) {
    return {
      issues: [],
      originalCount: 0,
      finalCount: 0,
      deduplicationRatio: 1,
      summary: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
      config: {
        tier: fullConfig.tier,
        breakpointPreference: fullConfig.breakpointPreference,
      },
      deduplicatedAt: new Date().toISOString(),
    };
  }

  // Group issues by fingerprint
  const groups = new Map<string, DetectedIssue[]>();
  for (const issue of issues) {
    const fingerprint = getGroupFingerprint(issue, fullConfig.tier);
    const existing = groups.get(fingerprint);
    if (existing) {
      existing.push(issue);
    } else {
      groups.set(fingerprint, [issue]);
    }
  }

  // Create aggregated issues
  const aggregatedIssues: AggregatedIssue[] = [];
  for (const [fingerprint, groupIssues] of groups) {
    aggregatedIssues.push(
      createAggregatedIssue(groupIssues, fingerprint, fullConfig.tier, fullConfig)
    );
  }

  // Sort aggregated issues deterministically:
  // 1. By severity (critical first)
  // 2. By instance count (more instances = higher priority)
  // 3. By fingerprint (alphabetically, for determinism)
  aggregatedIssues.sort((a, b) => {
    const severityCompare = compareSeverity(
      a.representative.severity,
      b.representative.severity
    );
    if (severityCompare !== 0) return severityCompare;

    const countCompare = b.instanceCount - a.instanceCount;
    if (countCompare !== 0) return countCompare;

    return a.groupFingerprint.localeCompare(b.groupFingerprint);
  });

  // Calculate summary
  const summary = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const aggregated of aggregatedIssues) {
    const severity = aggregated.representative.severity;
    if (severity in summary) {
      summary[severity as keyof typeof summary]++;
    }
  }

  return {
    issues: aggregatedIssues,
    originalCount: issues.length,
    finalCount: aggregatedIssues.length,
    deduplicationRatio:
      issues.length > 0 ? aggregatedIssues.length / issues.length : 1,
    summary,
    config: {
      tier: fullConfig.tier,
      breakpointPreference: fullConfig.breakpointPreference,
    },
    deduplicatedAt: new Date().toISOString(),
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Check if two issues are the same at the specified tier.
 */
export function isSameIssue(
  a: DetectedIssue,
  b: DetectedIssue,
  tier: DeduplicationTier = 'tier2'
): boolean {
  return a.fingerprints[tier] === b.fingerprints[tier];
}

/**
 * Extract unique issues from multiple sources (e.g., multiple checker results).
 */
export function extractUniqueIssues(
  issueSets: DetectedIssue[][],
  tier: DeduplicationTier = 'tier2'
): DetectedIssue[] {
  const seen = new Set<string>();
  const unique: DetectedIssue[] = [];

  for (const issues of issueSets) {
    for (const issue of issues) {
      const fingerprint = issue.fingerprints[tier];
      if (!seen.has(fingerprint)) {
        seen.add(fingerprint);
        unique.push(issue);
      }
    }
  }

  return unique;
}

/**
 * Group issues by checker name for analysis.
 */
export function groupByChecker(
  issues: DetectedIssue[]
): Map<string, DetectedIssue[]> {
  const groups = new Map<string, DetectedIssue[]>();

  for (const issue of issues) {
    const existing = groups.get(issue.checkerName);
    if (existing) {
      existing.push(issue);
    } else {
      groups.set(issue.checkerName, [issue]);
    }
  }

  return groups;
}

/**
 * Group issues by severity for analysis.
 */
export function groupBySeverity(
  issues: DetectedIssue[]
): Map<Severity, DetectedIssue[]> {
  const groups = new Map<Severity, DetectedIssue[]>();

  for (const issue of issues) {
    const existing = groups.get(issue.severity);
    if (existing) {
      existing.push(issue);
    } else {
      groups.set(issue.severity, [issue]);
    }
  }

  return groups;
}

/**
 * Group issues by URL for analysis.
 */
export function groupByUrl(issues: DetectedIssue[]): Map<string, DetectedIssue[]> {
  const groups = new Map<string, DetectedIssue[]>();

  for (const issue of issues) {
    const existing = groups.get(issue.url);
    if (existing) {
      existing.push(issue);
    } else {
      groups.set(issue.url, [issue]);
    }
  }

  return groups;
}

/**
 * Group issues by breakpoint for analysis.
 */
export function groupByBreakpoint(
  issues: DetectedIssue[]
): Map<string, DetectedIssue[]> {
  const groups = new Map<string, DetectedIssue[]>();

  for (const issue of issues) {
    const bp = issue.breakpoint || 'unknown';
    const existing = groups.get(bp);
    if (existing) {
      existing.push(issue);
    } else {
      groups.set(bp, [issue]);
    }
  }

  return groups;
}
