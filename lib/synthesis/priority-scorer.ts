/**
 * DesignForge Priority Scorer
 *
 * Ranks issues using a documented scoring formula combining:
 * - Severity (critical > high > medium > low > info)
 * - Category (accessibility issues are weighted higher)
 * - Page criticality (checkout > product > landing > other)
 * - Regression boost (regressions get higher scores)
 *
 * The formula produces deterministic scores and stable ordering.
 *
 * @module designforge/lib/synthesis/priority-scorer
 */

import { z } from 'zod';
import { type DetectedIssue, type IssueCategory } from '../types/checkers';
import { type Severity, type PageType } from '../types/config';
import { type ExtendedComparedIssue, type ExtendedIssueStatus } from './regression-detector';

// =============================================================================
// Scoring Configuration
// =============================================================================

/**
 * Weights for severity levels.
 * Higher number = higher priority.
 */
export const SEVERITY_WEIGHTS: Record<Severity, number> = {
  critical: 100,
  high: 75,
  medium: 50,
  low: 25,
  info: 10,
};

/**
 * Weights for issue categories.
 * Accessibility issues get the highest boost.
 */
export const CATEGORY_WEIGHTS: Record<IssueCategory, number> = {
  accessibility: 30,
  contrast: 25,
  interaction: 20,
  responsive: 18,
  visual: 15,
  typography: 15,
  spacing: 12,
  performance: 12,
  seo: 10,
  security: 30,
  'best-practice': 8,
  content: 5,
  console: 5,
  other: 0,
};

/**
 * Weights for page types.
 * Critical pages get higher weights.
 */
export const PAGE_TYPE_WEIGHTS: Record<PageType, number> = {
  checkout: 25,
  product: 20,
  landing: 15,
  listing: 12,
  form: 15,
  content: 10,
  utility: 8,
  other: 5,
};

/**
 * Boost for regression status.
 * Regressions get a significant boost to ensure they're addressed.
 */
export const REGRESSION_BOOST = 50;

/**
 * Boost for new issues (smaller than regression).
 */
export const NEW_ISSUE_BOOST = 25;

// =============================================================================
// Configuration Schema
// =============================================================================

/**
 * Configuration for priority scoring.
 */
export const PriorityScorerConfigSchema = z.object({
  /** Custom severity weights */
  severityWeights: z.record(z.string(), z.number()).optional(),
  /** Custom category weights */
  categoryWeights: z.record(z.string(), z.number()).optional(),
  /** Custom page type weights */
  pageTypeWeights: z.record(z.string(), z.number()).optional(),
  /** Regression boost value */
  regressionBoost: z.number().default(REGRESSION_BOOST),
  /** New issue boost value */
  newIssueBoost: z.number().default(NEW_ISSUE_BOOST),
  /** Whether to apply page type weighting */
  usePageTypeWeighting: z.boolean().default(true),
  /** Whether to apply regression/new issue boosting */
  useStatusBoosting: z.boolean().default(true),
});
export type PriorityScorerConfig = z.infer<typeof PriorityScorerConfigSchema>;

/**
 * Default configuration.
 */
export const DEFAULT_SCORER_CONFIG: PriorityScorerConfig = {
  regressionBoost: REGRESSION_BOOST,
  newIssueBoost: NEW_ISSUE_BOOST,
  usePageTypeWeighting: true,
  useStatusBoosting: true,
};

// =============================================================================
// Scored Issue Schema
// =============================================================================

/**
 * An issue with its computed priority score.
 */
export const ScoredIssueSchema = z.object({
  /** The original issue */
  issue: z.unknown(),
  /** Computed priority score (higher = more important) */
  score: z.number(),
  /** Score breakdown for transparency */
  breakdown: z.object({
    severityScore: z.number(),
    categoryScore: z.number(),
    pageTypeScore: z.number(),
    statusBoost: z.number(),
    totalScore: z.number(),
  }),
  /** Rank (1 = highest priority) */
  rank: z.number().int().positive(),
  /** Status from regression detection (if available) */
  status: z.string().optional(),
});
export type ScoredIssue = z.infer<typeof ScoredIssueSchema>;

/**
 * Result of priority scoring.
 */
export const PriorityScoringResultSchema = z.object({
  /** Issues sorted by priority (highest first) */
  issues: z.array(ScoredIssueSchema),
  /** Summary statistics */
  summary: z.object({
    total: z.number().int().nonnegative(),
    highPriority: z.number().int().nonnegative(), // score >= 150
    mediumPriority: z.number().int().nonnegative(), // 100 <= score < 150
    lowPriority: z.number().int().nonnegative(), // score < 100
    maxScore: z.number(),
    minScore: z.number(),
    avgScore: z.number(),
  }),
  /** Configuration used */
  config: PriorityScorerConfigSchema,
  /** Scoring timestamp */
  scoredAt: z.string().datetime(),
});
export type PriorityScoringResult = z.infer<typeof PriorityScoringResultSchema>;

// =============================================================================
// Scoring Functions
// =============================================================================

/**
 * Get severity score for an issue.
 */
export function getSeverityScore(
  severity: Severity,
  customWeights?: Record<string, number>
): number {
  const weights = customWeights || SEVERITY_WEIGHTS;
  return weights[severity] ?? SEVERITY_WEIGHTS.info;
}

/**
 * Get category score for an issue.
 */
export function getCategoryScore(
  category: IssueCategory,
  customWeights?: Record<string, number>
): number {
  const weights = customWeights || CATEGORY_WEIGHTS;
  return weights[category] ?? 0;
}

/**
 * Get page type score for an issue.
 */
export function getPageTypeScore(
  pageType: PageType | undefined,
  customWeights?: Record<string, number>
): number {
  if (!pageType) return PAGE_TYPE_WEIGHTS.other;
  const weights = customWeights || PAGE_TYPE_WEIGHTS;
  return weights[pageType] ?? PAGE_TYPE_WEIGHTS.other;
}

/**
 * Get status boost for an issue.
 */
export function getStatusBoost(
  status: ExtendedIssueStatus | undefined,
  config: PriorityScorerConfig
): number {
  if (!config.useStatusBoosting) return 0;

  switch (status) {
    case 'regression':
      return config.regressionBoost;
    case 'new':
      return config.newIssueBoost;
    default:
      return 0;
  }
}

/**
 * Calculate the total priority score for an issue.
 *
 * **Scoring Formula:**
 * ```
 * Total = Severity + Category + PageType + StatusBoost
 *
 * Where:
 *   Severity:    critical=100, high=75, medium=50, low=25, info=10
 *   Category:    accessibility=30, contrast=25, security=30, ... (see CATEGORY_WEIGHTS)
 *   PageType:    checkout=25, product=20, landing=15, ... (see PAGE_TYPE_WEIGHTS)
 *   StatusBoost: regression=+50, new=+25, others=0
 * ```
 *
 * Example scores:
 *   - Critical a11y regression on checkout: 100 + 30 + 25 + 50 = 205
 *   - Low cosmetic issue on landing: 25 + 0 + 15 + 0 = 40
 *   - Medium contrast issue (new) on product: 50 + 25 + 20 + 25 = 120
 *
 * @param issue - The detected issue
 * @param status - Status from regression detection (optional)
 * @param config - Scoring configuration
 * @returns Score breakdown
 */
export function calculateScore(
  issue: DetectedIssue,
  status: ExtendedIssueStatus | undefined,
  config: PriorityScorerConfig
): ScoredIssue['breakdown'] {
  const severityScore = getSeverityScore(issue.severity, config.severityWeights);
  const categoryScore = getCategoryScore(issue.category, config.categoryWeights);
  const pageTypeScore = config.usePageTypeWeighting
    ? getPageTypeScore(issue.pageType, config.pageTypeWeights)
    : 0;
  const statusBoost = getStatusBoost(status, config);

  return {
    severityScore,
    categoryScore,
    pageTypeScore,
    statusBoost,
    totalScore: severityScore + categoryScore + pageTypeScore + statusBoost,
  };
}

// =============================================================================
// Deterministic Tie-Breaking
// =============================================================================

/**
 * Compare two scored issues for deterministic ordering.
 *
 * Tie-breaking order:
 * 1. Higher score first
 * 2. Higher severity first
 * 3. Regressions before new issues before others
 * 4. Alphabetical by checker name
 * 5. Alphabetical by rule ID
 * 6. Alphabetical by URL
 * 7. Alphabetical by stable ID (for absolute determinism)
 */
function compareScoredIssues(a: ScoredIssue, b: ScoredIssue): number {
  // 1. Higher score first
  if (a.score !== b.score) {
    return b.score - a.score;
  }

  const issueA = a.issue as DetectedIssue;
  const issueB = b.issue as DetectedIssue;

  // 2. Higher severity first
  const severityOrder = ['critical', 'high', 'medium', 'low', 'info'];
  const severityDiff =
    severityOrder.indexOf(issueA.severity) -
    severityOrder.indexOf(issueB.severity);
  if (severityDiff !== 0) return severityDiff;

  // 3. Status priority (regression > new > others)
  const statusOrder = ['regression', 'new', 'known-debt', 'waived', 'accepted', 'unchanged', 'resolved'];
  const statusA = a.status || 'unchanged';
  const statusB = b.status || 'unchanged';
  const statusDiff = statusOrder.indexOf(statusA) - statusOrder.indexOf(statusB);
  if (statusDiff !== 0) return statusDiff;

  // 4. Alphabetical by checker name
  const checkerDiff = issueA.checkerName.localeCompare(issueB.checkerName);
  if (checkerDiff !== 0) return checkerDiff;

  // 5. Alphabetical by rule ID
  const ruleDiff = issueA.ruleId.localeCompare(issueB.ruleId);
  if (ruleDiff !== 0) return ruleDiff;

  // 6. Alphabetical by URL
  const urlDiff = issueA.url.localeCompare(issueB.url);
  if (urlDiff !== 0) return urlDiff;

  // 7. Alphabetical by stable ID (for absolute determinism)
  return issueA.stableId.localeCompare(issueB.stableId);
}

// =============================================================================
// Main Scoring Function
// =============================================================================

/**
 * Score and rank detected issues by priority.
 *
 * @param issues - Array of detected issues
 * @param statuses - Optional map of stableId -> status from regression detection
 * @param config - Optional configuration overrides
 * @returns Sorted and scored issues
 */
export function scoreIssues(
  issues: DetectedIssue[],
  statuses?: Map<string, ExtendedIssueStatus>,
  config: Partial<PriorityScorerConfig> = {}
): PriorityScoringResult {
  const fullConfig: PriorityScorerConfig = {
    ...DEFAULT_SCORER_CONFIG,
    ...config,
  };

  if (issues.length === 0) {
    return {
      issues: [],
      summary: {
        total: 0,
        highPriority: 0,
        mediumPriority: 0,
        lowPriority: 0,
        maxScore: 0,
        minScore: 0,
        avgScore: 0,
      },
      config: fullConfig,
      scoredAt: new Date().toISOString(),
    };
  }

  // Score each issue
  const scoredIssues: ScoredIssue[] = issues.map((issue) => {
    const status = statuses?.get(issue.stableId);
    const breakdown = calculateScore(issue, status, fullConfig);

    return {
      issue,
      score: breakdown.totalScore,
      breakdown,
      rank: 0, // Will be set after sorting
      status,
    };
  });

  // Sort by score (descending) with deterministic tie-breaking
  scoredIssues.sort(compareScoredIssues);

  // Assign ranks
  scoredIssues.forEach((item, index) => {
    item.rank = index + 1;
  });

  // Calculate summary
  const scores = scoredIssues.map((s) => s.score);
  const summary = {
    total: scoredIssues.length,
    highPriority: scores.filter((s) => s >= 150).length,
    mediumPriority: scores.filter((s) => s >= 100 && s < 150).length,
    lowPriority: scores.filter((s) => s < 100).length,
    maxScore: Math.max(...scores),
    minScore: Math.min(...scores),
    avgScore: scores.reduce((a, b) => a + b, 0) / scores.length,
  };

  return {
    issues: scoredIssues,
    summary,
    config: fullConfig,
    scoredAt: new Date().toISOString(),
  };
}

/**
 * Score and rank issues from regression detection result.
 *
 * Convenience function that extracts issues and statuses from regression result.
 */
export function scoreComparedIssues(
  comparedIssues: ExtendedComparedIssue[],
  config: Partial<PriorityScorerConfig> = {}
): PriorityScoringResult {
  // Extract issues and build status map
  const issues: DetectedIssue[] = [];
  const statuses = new Map<string, ExtendedIssueStatus>();

  for (const compared of comparedIssues) {
    // Only include current issues (not resolved)
    if (compared.isInCurrent) {
      issues.push(compared.issue);
      statuses.set(compared.issue.stableId, compared.status);
    }
  }

  return scoreIssues(issues, statuses, config);
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Get issues above a score threshold.
 */
export function getHighPriorityIssues(
  result: PriorityScoringResult,
  threshold = 150
): ScoredIssue[] {
  return result.issues.filter((issue) => issue.score >= threshold);
}

/**
 * Get top N issues by priority.
 */
export function getTopIssues(
  result: PriorityScoringResult,
  n: number
): ScoredIssue[] {
  return result.issues.slice(0, n);
}

/**
 * Filter scored issues by status.
 */
export function filterScoredByStatus(
  result: PriorityScoringResult,
  statuses: ExtendedIssueStatus[]
): ScoredIssue[] {
  return result.issues.filter(
    (issue) => issue.status && statuses.includes(issue.status as ExtendedIssueStatus)
  );
}

/**
 * Filter scored issues by severity.
 */
export function filterBySeverity(
  result: PriorityScoringResult,
  severities: Severity[]
): ScoredIssue[] {
  return result.issues.filter((issue) =>
    severities.includes((issue.issue as DetectedIssue).severity)
  );
}

/**
 * Group scored issues by category.
 */
export function groupByCategory(
  result: PriorityScoringResult
): Map<IssueCategory, ScoredIssue[]> {
  const groups = new Map<IssueCategory, ScoredIssue[]>();

  for (const scoredIssue of result.issues) {
    const category = (scoredIssue.issue as DetectedIssue).category;
    const existing = groups.get(category);
    if (existing) {
      existing.push(scoredIssue);
    } else {
      groups.set(category, [scoredIssue]);
    }
  }

  return groups;
}

/**
 * Get score explanation for a single issue.
 */
export function explainScore(scoredIssue: ScoredIssue): string {
  const { breakdown, status } = scoredIssue;
  const issue = scoredIssue.issue as DetectedIssue;

  const parts = [
    `Severity (${issue.severity}): ${breakdown.severityScore}`,
    `Category (${issue.category}): ${breakdown.categoryScore}`,
  ];

  if (breakdown.pageTypeScore > 0) {
    parts.push(`Page Type (${issue.pageType}): ${breakdown.pageTypeScore}`);
  }

  if (breakdown.statusBoost > 0) {
    parts.push(`Status Boost (${status}): +${breakdown.statusBoost}`);
  }

  parts.push(`Total: ${breakdown.totalScore}`);

  return parts.join(' | ');
}
