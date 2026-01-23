/**
 * DesignForge AI Gating
 *
 * Implements gating logic to determine when AI analysis should be triggered
 * for visual diffs. This module does NOT invoke AI - it only decides whether
 * AI analysis would be beneficial.
 *
 * @module designforge/lib/diff/ai-gating
 */

import type { DiffResult, ChangedRegion, ChangeType } from '../types/diff';
import type { PageType } from '../types/config';

/**
 * Reason for triggering AI analysis.
 */
export interface GatingReason {
  /** Short code for the reason */
  code: string;
  /** Human-readable description */
  message: string;
  /** Data relevant to this reason */
  data?: Record<string, unknown>;
}

/**
 * Result of the AI gating decision.
 */
export interface GatingDecision {
  /** Whether AI analysis should be triggered */
  shouldTrigger: boolean;
  /** Reasons for the decision */
  reasons: GatingReason[];
  /** Priority level (higher = more important to analyze) */
  priority: 'low' | 'medium' | 'high' | 'critical';
  /** Summary of the decision */
  summary: string;
}

/**
 * Context for AI gating decisions.
 */
export interface GatingContext {
  /** Type of the page being analyzed */
  pageType?: PageType;
  /** Whether this is a critical page (e.g., checkout, login) */
  isCriticalPage?: boolean;
  /** Selectors that are considered critical for the page */
  criticalSelectors?: string[];
  /** Whether there are deterministic blockers present */
  hasDeterministicBlockers?: boolean;
  /** Specific blockers that were found */
  blockers?: string[];
  /** Whether the run mode is "audit" (comprehensive) */
  isAuditMode?: boolean;
}

/**
 * Configuration for AI gating.
 */
export interface GatingConfig {
  /** Threshold above which AI is triggered (default: 0.01) */
  diffScoreThreshold?: number;
  /** Additional threshold for critical pages (default: 0.005) */
  criticalPageThreshold?: number;
  /** Page types considered critical */
  criticalPageTypes?: PageType[];
  /** Minimum number of changed regions to trigger AI */
  minRegionsForAI?: number;
  /** Change types that always trigger AI */
  alwaysTriggerChangeTypes?: ChangeType[];
  /** Whether to skip AI for zero-diff results */
  skipForIdentical?: boolean;
}

// Default configuration
const DEFAULT_CONFIG: Required<GatingConfig> = {
  diffScoreThreshold: 0.01, // 1% difference
  criticalPageThreshold: 0.005, // 0.5% for critical pages
  criticalPageTypes: ['checkout', 'form', 'landing'], // Conversion-critical pages
  minRegionsForAI: 3,
  alwaysTriggerChangeTypes: ['removed', 'moved'],
  skipForIdentical: true,
};

/**
 * Check if diff score exceeds threshold.
 */
function checkDiffScoreThreshold(
  diffResult: DiffResult,
  context: GatingContext,
  config: Required<GatingConfig>
): GatingReason | null {
  const threshold = context.isCriticalPage
    ? config.criticalPageThreshold
    : config.diffScoreThreshold;

  if (diffResult.score > threshold) {
    return {
      code: 'SCORE_EXCEEDS_THRESHOLD',
      message: `Diff score (${(diffResult.score * 100).toFixed(2)}%) exceeds threshold (${(threshold * 100).toFixed(2)}%)`,
      data: {
        score: diffResult.score,
        threshold,
        isCriticalPage: context.isCriticalPage,
      },
    };
  }
  return null;
}

/**
 * Check if the page type is critical.
 */
function checkCriticalPageType(
  context: GatingContext,
  config: Required<GatingConfig>
): GatingReason | null {
  if (!context.pageType) return null;

  if (config.criticalPageTypes.includes(context.pageType)) {
    return {
      code: 'CRITICAL_PAGE_TYPE',
      message: `Page type "${context.pageType}" is marked as critical`,
      data: { pageType: context.pageType },
    };
  }
  return null;
}

/**
 * Check for deterministic blockers.
 */
function checkDeterministicBlockers(
  context: GatingContext
): GatingReason | null {
  if (context.hasDeterministicBlockers && context.blockers?.length) {
    return {
      code: 'DETERMINISTIC_BLOCKERS',
      message: `Found ${context.blockers.length} deterministic blocker(s)`,
      data: { blockers: context.blockers },
    };
  }
  return null;
}

/**
 * Check if critical selectors were affected.
 */
function checkCriticalSelectors(
  diffResult: DiffResult,
  context: GatingContext
): GatingReason | null {
  if (!context.criticalSelectors?.length) return null;

  const affectedSelectors = diffResult.changedRegions
    .filter((r) => r.selector && context.criticalSelectors?.includes(r.selector))
    .map((r) => r.selector!);

  if (affectedSelectors.length > 0) {
    return {
      code: 'CRITICAL_SELECTOR_CHANGED',
      message: `${affectedSelectors.length} critical selector(s) affected`,
      data: { selectors: affectedSelectors },
    };
  }
  return null;
}

/**
 * Check for significant change types.
 */
function checkSignificantChangeTypes(
  diffResult: DiffResult,
  config: Required<GatingConfig>
): GatingReason | null {
  const significantRegions = diffResult.changedRegions.filter((r) =>
    config.alwaysTriggerChangeTypes.includes(r.changeType)
  );

  if (significantRegions.length > 0) {
    const typeCounts: Record<string, number> = {};
    for (const region of significantRegions) {
      typeCounts[region.changeType] = (typeCounts[region.changeType] || 0) + 1;
    }

    return {
      code: 'SIGNIFICANT_CHANGE_TYPES',
      message: `Found regions with significant change types: ${Object.entries(typeCounts)
        .map(([type, count]) => `${count} ${type}`)
        .join(', ')}`,
      data: { typeCounts, totalRegions: significantRegions.length },
    };
  }
  return null;
}

/**
 * Check if there are many changed regions.
 */
function checkMultipleRegions(
  diffResult: DiffResult,
  config: Required<GatingConfig>
): GatingReason | null {
  if (diffResult.changedRegions.length >= config.minRegionsForAI) {
    return {
      code: 'MULTIPLE_REGIONS',
      message: `${diffResult.changedRegions.length} changed regions detected (threshold: ${config.minRegionsForAI})`,
      data: { regionCount: diffResult.changedRegions.length },
    };
  }
  return null;
}

/**
 * Check if dimensions mismatch.
 */
function checkDimensionMismatch(diffResult: DiffResult): GatingReason | null {
  if (!diffResult.dimensionsMatch) {
    return {
      code: 'DIMENSION_MISMATCH',
      message: `Image dimensions changed from ${diffResult.baselineDimensions.width}x${diffResult.baselineDimensions.height} to ${diffResult.currentDimensions.width}x${diffResult.currentDimensions.height}`,
      data: {
        baseline: diffResult.baselineDimensions,
        current: diffResult.currentDimensions,
      },
    };
  }
  return null;
}

/**
 * Determine the priority based on reasons.
 */
function determinePriority(reasons: GatingReason[]): GatingDecision['priority'] {
  const codes = new Set(reasons.map((r) => r.code));

  // Critical conditions
  if (codes.has('DETERMINISTIC_BLOCKERS')) return 'critical';
  if (codes.has('CRITICAL_SELECTOR_CHANGED') && codes.has('SCORE_EXCEEDS_THRESHOLD')) {
    return 'critical';
  }

  // High priority conditions
  if (codes.has('CRITICAL_PAGE_TYPE') && codes.has('SCORE_EXCEEDS_THRESHOLD')) {
    return 'high';
  }
  if (codes.has('SIGNIFICANT_CHANGE_TYPES')) return 'high';
  if (codes.has('DIMENSION_MISMATCH')) return 'high';

  // Medium priority
  if (codes.has('SCORE_EXCEEDS_THRESHOLD')) return 'medium';
  if (codes.has('CRITICAL_PAGE_TYPE')) return 'medium';
  if (codes.has('MULTIPLE_REGIONS')) return 'medium';

  return 'low';
}

/**
 * Generate a summary of the gating decision.
 */
function generateSummary(shouldTrigger: boolean, reasons: GatingReason[]): string {
  if (!shouldTrigger) {
    return 'AI analysis not triggered: no significant changes detected';
  }

  if (reasons.length === 0) {
    return 'AI analysis triggered';
  }

  if (reasons.length === 1) {
    return `AI analysis triggered: ${reasons[0].message}`;
  }

  return `AI analysis triggered for ${reasons.length} reasons: ${reasons
    .map((r) => r.code)
    .join(', ')}`;
}

/**
 * Determine whether AI analysis should be triggered for a diff.
 *
 * This function evaluates multiple criteria to decide if AI analysis
 * would be beneficial. It does NOT invoke any AI - it only makes the
 * gating decision.
 */
export function shouldTriggerAI(
  diffResult: DiffResult,
  context: GatingContext = {},
  config: GatingConfig = {}
): GatingDecision {
  const mergedConfig: Required<GatingConfig> = { ...DEFAULT_CONFIG, ...config };
  const reasons: GatingReason[] = [];

  // Skip for identical images if configured
  if (mergedConfig.skipForIdentical && diffResult.score === 0) {
    return {
      shouldTrigger: false,
      reasons: [],
      priority: 'low',
      summary: 'AI analysis not triggered: images are identical',
    };
  }

  // Run all gating checks
  const checks = [
    checkDiffScoreThreshold(diffResult, context, mergedConfig),
    checkCriticalPageType(context, mergedConfig),
    checkDeterministicBlockers(context),
    checkCriticalSelectors(diffResult, context),
    checkSignificantChangeTypes(diffResult, mergedConfig),
    checkMultipleRegions(diffResult, mergedConfig),
    checkDimensionMismatch(diffResult),
  ];

  // Collect non-null reasons
  for (const check of checks) {
    if (check) {
      reasons.push(check);
    }
  }

  // Determine if AI should be triggered
  // Need at least one reason to trigger
  const shouldTrigger = reasons.length > 0;

  // Special case: audit mode always triggers AI for non-zero diffs
  if (context.isAuditMode && diffResult.score > 0 && !shouldTrigger) {
    reasons.push({
      code: 'AUDIT_MODE',
      message: 'Audit mode triggers AI for all non-zero diffs',
      data: { score: diffResult.score },
    });
    return {
      shouldTrigger: true,
      reasons,
      priority: 'low',
      summary: 'AI analysis triggered: running in audit mode',
    };
  }

  return {
    shouldTrigger,
    reasons,
    priority: shouldTrigger ? determinePriority(reasons) : 'low',
    summary: generateSummary(shouldTrigger, reasons),
  };
}

/**
 * Batch check multiple diff results.
 */
export function evaluateGatingBatch(
  results: DiffResult[],
  context: GatingContext = {},
  config: GatingConfig = {}
): Map<string, GatingDecision> {
  const decisions = new Map<string, GatingDecision>();

  for (const result of results) {
    const key = `${result.url}:${result.breakpoint}`;
    decisions.set(key, shouldTriggerAI(result, context, config));
  }

  return decisions;
}

/**
 * Get summary statistics for gating decisions.
 */
export function getGatingSummary(decisions: Map<string, GatingDecision>): {
  total: number;
  triggered: number;
  skipped: number;
  byPriority: Record<GatingDecision['priority'], number>;
  topReasons: Array<{ code: string; count: number }>;
} {
  const byPriority: Record<GatingDecision['priority'], number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  const reasonCounts: Record<string, number> = {};
  let triggered = 0;

  for (const decision of decisions.values()) {
    if (decision.shouldTrigger) {
      triggered++;
      byPriority[decision.priority]++;

      for (const reason of decision.reasons) {
        reasonCounts[reason.code] = (reasonCounts[reason.code] || 0) + 1;
      }
    }
  }

  // Sort reasons by count
  const topReasons = Object.entries(reasonCounts)
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);

  return {
    total: decisions.size,
    triggered,
    skipped: decisions.size - triggered,
    byPriority,
    topReasons,
  };
}

/**
 * Create a gating evaluator with bound configuration.
 */
export function createGatingEvaluator(
  context: GatingContext = {},
  config: GatingConfig = {}
) {
  return {
    evaluate: (diffResult: DiffResult) =>
      shouldTriggerAI(diffResult, context, config),
    evaluateBatch: (results: DiffResult[]) =>
      evaluateGatingBatch(results, context, config),
    getContext: () => context,
    getConfig: () => config,
  };
}
