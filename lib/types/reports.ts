/**
 * DesignForge Report Schemas
 *
 * Zod schemas for JSON reports, PR comment summaries, and artifact manifests.
 * Used by report generators to output structured, versioned reports.
 *
 * @module designforge/lib/types/reports
 */

import { z } from 'zod';
import { SeveritySchema, BreakpointSchema, PageTypeSchema, EnvironmentSchema, RunModeSchema } from './config';
import { IssueCategorySchema, DetectedIssueSchema } from './checkers';
import { ExtendedIssueStatusSchema } from '../synthesis/regression-detector';

// =============================================================================
// Report Schema Version
// =============================================================================

/**
 * Schema version for report compatibility tracking.
 * Follows semver: major = breaking, minor = additive, patch = fixes.
 */
export const REPORT_SCHEMA_VERSION = '1.0.0';

export const ReportSchemaVersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/);
export type ReportSchemaVersion = z.infer<typeof ReportSchemaVersionSchema>;

// =============================================================================
// Run Metadata
// =============================================================================

/**
 * Git reference information for the run.
 */
export const RunGitInfoSchema = z.object({
  /** Current branch name */
  branch: z.string().optional(),
  /** Current commit SHA (full or short) */
  commit: z.string().optional(),
  /** Git ref (tag, branch, or commit) */
  ref: z.string().optional(),
  /** Whether the working directory is dirty */
  isDirty: z.boolean().optional(),
  /** Remote repository URL */
  remoteUrl: z.string().optional(),
});
export type RunGitInfo = z.infer<typeof RunGitInfoSchema>;

/**
 * CI/CD environment information.
 */
export const RunCIInfoSchema = z.object({
  /** CI provider name (github, gitlab, jenkins, etc.) */
  provider: z.string().optional(),
  /** CI job/workflow name */
  jobName: z.string().optional(),
  /** CI run/build number */
  runNumber: z.string().optional(),
  /** PR number if triggered by pull request */
  prNumber: z.number().int().positive().optional(),
  /** PR branch if triggered by pull request */
  prBranch: z.string().optional(),
  /** CI run URL for linking */
  runUrl: z.string().url().optional(),
});
export type RunCIInfo = z.infer<typeof RunCIInfoSchema>;

/**
 * Complete run metadata for report context.
 */
export const RunMetadataSchema = z.object({
  /** Unique run identifier */
  runId: z.string(),
  /** Run mode (smoke, review, audit) */
  mode: RunModeSchema,
  /** Target environment */
  environment: EnvironmentSchema,
  /** Git information */
  git: RunGitInfoSchema.optional(),
  /** CI/CD information */
  ci: RunCIInfoSchema.optional(),
  /** When the run started */
  startedAt: z.string().datetime(),
  /** When the run completed */
  completedAt: z.string().datetime(),
  /** Total duration in milliseconds */
  durationMs: z.number().int().nonnegative(),
  /** DesignForge version */
  designForgeVersion: z.string().optional(),
  /** Node.js version */
  nodeVersion: z.string().optional(),
  /** Machine/runner identifier */
  machineId: z.string().optional(),
});
export type RunMetadata = z.infer<typeof RunMetadataSchema>;

// =============================================================================
// Issue Report Item
// =============================================================================

/**
 * Priority score breakdown for transparency.
 */
export const PriorityBreakdownSchema = z.object({
  /** Total priority score */
  total: z.number(),
  /** Score contribution from severity */
  severityScore: z.number(),
  /** Score contribution from category */
  categoryScore: z.number(),
  /** Score contribution from page type */
  pageTypeScore: z.number(),
  /** Score contribution from status (regression/new boost) */
  statusBoost: z.number(),
});
export type PriorityBreakdown = z.infer<typeof PriorityBreakdownSchema>;

/**
 * Issue with additional report context.
 */
export const IssueReportItemSchema = DetectedIssueSchema.extend({
  /** Extended status (new, resolved, regression, etc.) */
  extendedStatus: ExtendedIssueStatusSchema.optional(),
  /** Priority score for sorting */
  priorityScore: z.number().optional(),
  /** Priority breakdown for transparency */
  priorityBreakdown: PriorityBreakdownSchema.optional(),
  /** Whether this issue is a blocker */
  isBlocker: z.boolean().default(false),
  /** Instance count if deduplicated */
  instanceCount: z.number().int().positive().default(1),
  /** Breakpoints affected if deduplicated */
  affectedBreakpoints: z.array(BreakpointSchema).optional(),
  /** Page types affected if deduplicated */
  affectedPageTypes: z.array(PageTypeSchema).optional(),
});
export type IssueReportItem = z.infer<typeof IssueReportItemSchema>;

// =============================================================================
// Summary Statistics
// =============================================================================

/**
 * Issue counts by severity level.
 */
export const SeverityCountsSchema = z.object({
  critical: z.number().int().nonnegative().default(0),
  high: z.number().int().nonnegative().default(0),
  medium: z.number().int().nonnegative().default(0),
  low: z.number().int().nonnegative().default(0),
  info: z.number().int().nonnegative().default(0),
});
export type SeverityCounts = z.infer<typeof SeverityCountsSchema>;

/**
 * Issue counts by category.
 * Partial - only categories with issues need to be included.
 */
export const CategoryCountsSchema = z.record(z.string(), z.number().int().nonnegative());
export type CategoryCounts = z.infer<typeof CategoryCountsSchema>;

/**
 * Issue counts by status.
 */
export const StatusCountsSchema = z.object({
  new: z.number().int().nonnegative().default(0),
  resolved: z.number().int().nonnegative().default(0),
  regression: z.number().int().nonnegative().default(0),
  unchanged: z.number().int().nonnegative().default(0),
  accepted: z.number().int().nonnegative().default(0),
  'known-debt': z.number().int().nonnegative().default(0),
  waived: z.number().int().nonnegative().default(0),
});
export type StatusCounts = z.infer<typeof StatusCountsSchema>;

/**
 * Comprehensive report summary statistics.
 */
export const ReportSummarySchema = z.object({
  /** Total issue count */
  totalIssues: z.number().int().nonnegative(),
  /** Blocker issue count */
  blockers: z.number().int().nonnegative(),
  /** Regression count */
  regressions: z.number().int().nonnegative(),
  /** New issue count */
  newIssues: z.number().int().nonnegative(),
  /** Resolved issue count */
  resolvedIssues: z.number().int().nonnegative(),
  /** Issues by severity */
  bySeverity: SeverityCountsSchema,
  /** Issues by category */
  byCategory: CategoryCountsSchema.optional(),
  /** Issues by status */
  byStatus: StatusCountsSchema.optional(),
  /** Pages analyzed count */
  pagesAnalyzed: z.number().int().nonnegative(),
  /** Breakpoints tested */
  breakpointsTested: z.array(BreakpointSchema),
  /** Checkers executed */
  checkersExecuted: z.array(z.string()),
  /** Whether AI gating was triggered */
  aiGatingTriggered: z.boolean().default(false),
  /** AI gating decisions count */
  aiDecisions: z.number().int().nonnegative().optional(),
  /** Quality gate passed */
  gatePassed: z.boolean(),
  /** Quality gate status message */
  gateMessage: z.string().optional(),
});
export type ReportSummary = z.infer<typeof ReportSummarySchema>;

// =============================================================================
// Page Analysis Result
// =============================================================================

/**
 * Analysis result for a single page.
 */
export const PageAnalysisSchema = z.object({
  /** Page URL */
  url: z.string().url(),
  /** Page path */
  path: z.string(),
  /** Page type */
  pageType: PageTypeSchema,
  /** Breakpoints analyzed */
  breakpoints: z.array(BreakpointSchema),
  /** Issue count for this page */
  issueCount: z.number().int().nonnegative(),
  /** Issues specific to this page */
  issues: z.array(IssueReportItemSchema),
  /** Whether this page has blockers */
  hasBlockers: z.boolean(),
  /** Visual diff detected */
  hasVisualChanges: z.boolean().optional(),
  /** Layout drift detected */
  hasLayoutDrift: z.boolean().optional(),
  /** Duration to analyze this page in ms */
  durationMs: z.number().int().nonnegative().optional(),
});
export type PageAnalysis = z.infer<typeof PageAnalysisSchema>;

// =============================================================================
// Artifact Manifest
// =============================================================================

/**
 * Reference to a generated artifact file.
 */
export const ArtifactFileSchema = z.object({
  /** Artifact type */
  type: z.enum([
    'screenshot',
    'diff-image',
    'dom-snapshot',
    'layout-artifact',
    'evidence-pack',
    'json-report',
    'markdown-report',
    'console-log',
    'network-log',
    'other',
  ]),
  /** Display name */
  name: z.string(),
  /** Relative path from report output directory */
  path: z.string(),
  /** File size in bytes */
  sizeBytes: z.number().int().nonnegative().optional(),
  /** MIME type */
  mimeType: z.string().optional(),
  /** SHA-256 hash for integrity */
  hash: z.string().optional(),
  /** Associated URL if page-specific */
  url: z.string().optional(),
  /** Associated breakpoint if capture-specific */
  breakpoint: BreakpointSchema.optional(),
  /** Creation timestamp */
  createdAt: z.string().datetime().optional(),
});
export type ArtifactFile = z.infer<typeof ArtifactFileSchema>;

/**
 * Manifest of all artifacts generated during a run.
 */
export const ArtifactManifestSchema = z.object({
  /** Schema version for compatibility */
  schemaVersion: ReportSchemaVersionSchema,
  /** Run identifier */
  runId: z.string(),
  /** Base output directory */
  outputDir: z.string(),
  /** List of all artifacts */
  artifacts: z.array(ArtifactFileSchema),
  /** Total size of all artifacts in bytes */
  totalSizeBytes: z.number().int().nonnegative(),
  /** Artifact counts by type */
  countsByType: z.record(z.string(), z.number().int().nonnegative()),
  /** When manifest was generated */
  generatedAt: z.string().datetime(),
});
export type ArtifactManifest = z.infer<typeof ArtifactManifestSchema>;

// =============================================================================
// Review Report (Main Report Schema)
// =============================================================================

/**
 * Complete design review report.
 */
export const ReviewReportSchema = z.object({
  /** Schema version for compatibility */
  schemaVersion: ReportSchemaVersionSchema,
  /** Run metadata (git ref, env, timing) */
  metadata: RunMetadataSchema,
  /** Summary statistics */
  summary: ReportSummarySchema,
  /** All issues (sorted by priority) */
  issues: z.array(IssueReportItemSchema),
  /** Per-page analysis (optional) */
  pages: z.array(PageAnalysisSchema).optional(),
  /** Artifact manifest */
  artifacts: ArtifactManifestSchema.optional(),
  /** Baseline version compared against */
  baselineVersion: z.string().optional(),
  /** Notes or comments for the report */
  notes: z.string().optional(),
});
export type ReviewReport = z.infer<typeof ReviewReportSchema>;

// =============================================================================
// PR Comment Summary
// =============================================================================

/**
 * Condensed summary for PR comments.
 * Designed to be concise and fit within GitHub comment limits.
 */
export const PRCommentSummarySchema = z.object({
  /** Pass/fail status */
  passed: z.boolean(),
  /** Status badge text */
  statusText: z.string(),
  /** Total issues */
  totalIssues: z.number().int().nonnegative(),
  /** Blocker count */
  blockers: z.number().int().nonnegative(),
  /** Critical count */
  critical: z.number().int().nonnegative(),
  /** High count */
  high: z.number().int().nonnegative(),
  /** New issues */
  newIssues: z.number().int().nonnegative(),
  /** Regressions */
  regressions: z.number().int().nonnegative(),
  /** Pages analyzed */
  pagesAnalyzed: z.number().int().nonnegative(),
  /** Run mode */
  mode: RunModeSchema,
  /** Duration in seconds */
  durationSec: z.number().nonnegative(),
  /** Top issues (limited list for comment) */
  topIssues: z.array(
    z.object({
      severity: SeveritySchema,
      category: IssueCategorySchema,
      message: z.string(),
      url: z.string().optional(),
      isBlocker: z.boolean().default(false),
    })
  ).max(10),
  /** Link to full report */
  reportUrl: z.string().url().optional(),
  /** Link to artifacts */
  artifactsUrl: z.string().url().optional(),
  /** Commit SHA for reference */
  commitSha: z.string().optional(),
  /** AI gating triggered */
  aiGatingTriggered: z.boolean().default(false),
});
export type PRCommentSummary = z.infer<typeof PRCommentSummarySchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create empty severity counts.
 */
export function createEmptySeverityCounts(): SeverityCounts {
  return {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };
}

/**
 * Create empty status counts.
 */
export function createEmptyStatusCounts(): StatusCounts {
  return {
    new: 0,
    resolved: 0,
    regression: 0,
    unchanged: 0,
    accepted: 0,
    'known-debt': 0,
    waived: 0,
  };
}

/**
 * Create run metadata with defaults.
 */
export function createRunMetadata(
  partial: Partial<RunMetadata> & Pick<RunMetadata, 'runId' | 'mode' | 'environment'>
): RunMetadata {
  const now = new Date().toISOString();
  return RunMetadataSchema.parse({
    startedAt: now,
    completedAt: now,
    durationMs: 0,
    ...partial,
  });
}

/**
 * Create an empty report summary.
 */
export function createEmptyReportSummary(
  partial?: Partial<ReportSummary>
): ReportSummary {
  return ReportSummarySchema.parse({
    totalIssues: 0,
    blockers: 0,
    regressions: 0,
    newIssues: 0,
    resolvedIssues: 0,
    bySeverity: createEmptySeverityCounts(),
    byStatus: createEmptyStatusCounts(),
    pagesAnalyzed: 0,
    breakpointsTested: [],
    checkersExecuted: [],
    aiGatingTriggered: false,
    gatePassed: true,
    ...partial,
  });
}

/**
 * Create an artifact manifest.
 */
export function createArtifactManifest(
  runId: string,
  outputDir: string,
  artifacts: ArtifactFile[] = []
): ArtifactManifest {
  const totalSizeBytes = artifacts.reduce((sum, a) => sum + (a.sizeBytes ?? 0), 0);
  const countsByType: Record<string, number> = {};
  for (const artifact of artifacts) {
    countsByType[artifact.type] = (countsByType[artifact.type] ?? 0) + 1;
  }

  return ArtifactManifestSchema.parse({
    schemaVersion: REPORT_SCHEMA_VERSION,
    runId,
    outputDir,
    artifacts,
    totalSizeBytes,
    countsByType,
    generatedAt: new Date().toISOString(),
  });
}

/**
 * Create a minimal review report.
 */
export function createReviewReport(
  metadata: RunMetadata,
  summary: ReportSummary,
  issues: IssueReportItem[] = []
): ReviewReport {
  return ReviewReportSchema.parse({
    schemaVersion: REPORT_SCHEMA_VERSION,
    metadata,
    summary,
    issues,
  });
}

/**
 * Create a PR comment summary from a full report.
 */
export function createPRCommentSummary(
  report: ReviewReport,
  options?: {
    reportUrl?: string;
    artifactsUrl?: string;
    topIssueCount?: number;
  }
): PRCommentSummary {
  const { reportUrl, artifactsUrl, topIssueCount = 5 } = options ?? {};
  const { summary, metadata, issues } = report;

  const topIssues = issues
    .slice(0, topIssueCount)
    .map((issue) => ({
      severity: issue.severity,
      category: issue.category,
      message: issue.message,
      url: issue.url,
      isBlocker: issue.isBlocker,
    }));

  return PRCommentSummarySchema.parse({
    passed: summary.gatePassed,
    statusText: summary.gatePassed ? 'Passed' : 'Failed',
    totalIssues: summary.totalIssues,
    blockers: summary.blockers,
    critical: summary.bySeverity.critical,
    high: summary.bySeverity.high,
    newIssues: summary.newIssues,
    regressions: summary.regressions,
    pagesAnalyzed: summary.pagesAnalyzed,
    mode: metadata.mode,
    durationSec: Math.round(metadata.durationMs / 1000),
    topIssues,
    reportUrl,
    artifactsUrl,
    commitSha: metadata.git?.commit,
    aiGatingTriggered: summary.aiGatingTriggered,
  });
}
