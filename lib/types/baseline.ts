/**
 * DesignForge Baseline Schemas
 *
 * Zod schemas and TypeScript types for baseline manifests, entries,
 * and comparison results.
 *
 * @module designforge/lib/types/baseline
 */

import { z } from 'zod';
import { BreakpointSchema, PageTypeSchema, EnvironmentSchema } from './config';
import { GitRefSchema, MaskSchema, ScreenshotArtifactSchema, LayoutArtifactSchema } from './capture';
import { DetectedIssueSchema, TieredFingerprintSchema, AcceptedIssueSchema } from './checkers';

// =============================================================================
// Baseline Entry
// =============================================================================

/**
 * Reference to a captured artifact in the baseline.
 */
export const ArtifactReferenceSchema = z.object({
  /** Relative path to the artifact file from baseline directory */
  path: z.string(),
  /** SHA-256 hash of the artifact contents */
  hash: z.string(),
  /** File size in bytes */
  sizeBytes: z.number().int().nonnegative(),
});
export type ArtifactReference = z.infer<typeof ArtifactReferenceSchema>;

/**
 * A single breakpoint capture within a baseline entry.
 */
export const BaselineBreakpointCaptureSchema = z.object({
  /** Breakpoint for this capture */
  breakpoint: BreakpointSchema,
  /** Viewport width used during capture */
  viewportWidth: z.number().int().positive(),
  /** Reference to the screenshot artifact */
  screenshot: ArtifactReferenceSchema,
  /** Reference to the DOM snapshot artifact (optional) */
  dom: ArtifactReferenceSchema.optional(),
  /** Layout hash for regression detection */
  layoutHash: z.string().optional(),
  /** Layout artifact reference (optional) */
  layout: ArtifactReferenceSchema.optional(),
  /** When this capture was taken */
  capturedAt: z.string().datetime(),
});
export type BaselineBreakpointCapture = z.infer<typeof BaselineBreakpointCaptureSchema>;

/**
 * A baseline entry for a single page/route.
 */
export const BaselineEntrySchema = z.object({
  /** URL that was captured */
  url: z.string().url(),
  /** Route path (e.g., '/', '/about', '/products/123') */
  path: z.string(),
  /** URL pattern for matching (e.g., '/products/*') */
  urlPattern: z.string().optional(),
  /** Page type classification */
  pageType: PageTypeSchema,
  /** Captures for each breakpoint */
  captures: z.array(BaselineBreakpointCaptureSchema),
  /** When this entry was created */
  createdAt: z.string().datetime(),
  /** When this entry was last updated */
  updatedAt: z.string().datetime(),
});
export type BaselineEntry = z.infer<typeof BaselineEntrySchema>;

// =============================================================================
// Source Metadata
// =============================================================================

/**
 * Source information for a baseline.
 */
export const BaselineSourceSchema = z.object({
  /** Base URL used during capture */
  baseUrl: z.string().url(),
  /** Environment the baseline was captured from */
  environment: EnvironmentSchema,
  /** Git reference at time of capture */
  gitRef: GitRefSchema.optional(),
  /** Git branch name */
  gitBranch: z.string().optional(),
  /** Commit message (if captured at a commit) */
  commitMessage: z.string().optional(),
});
export type BaselineSource = z.infer<typeof BaselineSourceSchema>;

// =============================================================================
// Baseline Manifest
// =============================================================================

/**
 * Complete baseline manifest containing all captured pages and metadata.
 */
export const BaselineManifestSchema = z.object({
  /** Schema version for forward compatibility */
  schemaVersion: z.literal(1).default(1),
  /** Semantic version of this baseline (e.g., '1.0.0') */
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** Human-readable name/description of this baseline */
  name: z.string().optional(),
  /** Notes about this baseline version */
  notes: z.string().optional(),

  // === Source ===
  /** Source metadata (URL, environment, git info) */
  source: BaselineSourceSchema,

  // === Pages ===
  /** All captured pages/routes in this baseline */
  pages: z.array(BaselineEntrySchema),

  // === Masks ===
  /** Approved masks for dynamic regions */
  masks: z.array(MaskSchema).default([]),

  // === Accepted Issues ===
  /** Issues that have been accepted/acknowledged */
  acceptedIssues: z.array(AcceptedIssueSchema).default([]),

  // === Timestamps ===
  /** When this baseline was created */
  createdAt: z.string().datetime(),
  /** When this baseline was last updated */
  updatedAt: z.string().datetime(),
  /** Who created/updated this baseline */
  updatedBy: z.string().optional(),

  // === Metadata ===
  /** Additional metadata */
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type BaselineManifest = z.infer<typeof BaselineManifestSchema>;

// =============================================================================
// Comparison Results
// =============================================================================

/**
 * Status of an issue in comparison.
 */
export const IssueComparisonStatusSchema = z.enum([
  'new',        // Issue is new in current run
  'resolved',   // Issue was in baseline but not in current
  'regression', // Issue was resolved but has reappeared
  'unchanged',  // Issue exists in both baseline and current
  'accepted',   // Issue is accepted/acknowledged
]);
export type IssueComparisonStatus = z.infer<typeof IssueComparisonStatusSchema>;

/**
 * An issue with comparison status.
 */
export const ComparedIssueSchema = z.object({
  /** The detected issue */
  issue: DetectedIssueSchema,
  /** Comparison status */
  status: IssueComparisonStatusSchema,
  /** Whether this issue was in the baseline */
  wasInBaseline: z.boolean(),
  /** Whether this issue is in the current run */
  isInCurrent: z.boolean(),
  /** Baseline issue fingerprints (if existed in baseline) */
  baselineFingerprints: TieredFingerprintSchema.optional(),
});
export type ComparedIssue = z.infer<typeof ComparedIssueSchema>;

/**
 * Screenshot comparison result.
 */
export const ScreenshotDiffSchema = z.object({
  /** URL of the page */
  url: z.string().url(),
  /** Breakpoint that was compared */
  breakpoint: BreakpointSchema,
  /** Whether screenshots match (hashes are identical) */
  matches: z.boolean(),
  /** Baseline screenshot hash */
  baselineHash: z.string(),
  /** Current screenshot hash */
  currentHash: z.string(),
  /** Diff score (0-1, where 0 = identical) */
  diffScore: z.number().min(0).max(1).optional(),
  /** Path to diff image (if generated) */
  diffImagePath: z.string().optional(),
});
export type ScreenshotDiff = z.infer<typeof ScreenshotDiffSchema>;

/**
 * Layout comparison result.
 */
export const LayoutDiffSchema = z.object({
  /** URL of the page */
  url: z.string().url(),
  /** Breakpoint that was compared */
  breakpoint: BreakpointSchema,
  /** Whether layouts match (hashes are identical) */
  matches: z.boolean(),
  /** Baseline layout hash */
  baselineHash: z.string(),
  /** Current layout hash */
  currentHash: z.string(),
  /** Layout drift score (0-1) */
  driftScore: z.number().min(0).max(1).optional(),
  /** Number of elements added */
  addedElements: z.number().int().nonnegative().optional(),
  /** Number of elements removed */
  removedElements: z.number().int().nonnegative().optional(),
  /** Number of elements that moved */
  movedElements: z.number().int().nonnegative().optional(),
});
export type LayoutDiff = z.infer<typeof LayoutDiffSchema>;

/**
 * Page comparison result (combines screenshot and layout diffs).
 */
export const PageComparisonSchema = z.object({
  /** URL that was compared */
  url: z.string().url(),
  /** Route path */
  path: z.string(),
  /** Page type */
  pageType: PageTypeSchema.optional(),
  /** Screenshot diffs by breakpoint */
  screenshotDiffs: z.array(ScreenshotDiffSchema),
  /** Layout diffs by breakpoint */
  layoutDiffs: z.array(LayoutDiffSchema),
  /** Whether all screenshots match */
  allScreenshotsMatch: z.boolean(),
  /** Whether all layouts match */
  allLayoutsMatch: z.boolean(),
});
export type PageComparison = z.infer<typeof PageComparisonSchema>;

/**
 * Complete baseline comparison result.
 */
export const BaselineComparisonSchema = z.object({
  /** When the comparison was performed */
  comparedAt: z.string().datetime(),
  /** Baseline manifest version used */
  baselineVersion: z.string(),
  /** Git ref of current run (if available) */
  currentGitRef: GitRefSchema.optional(),

  // === Issue Comparison ===
  /** All compared issues with status */
  issues: z.array(ComparedIssueSchema),
  /** Summary of issue changes */
  issueSummary: z.object({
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
    /** Total issues in current run */
    totalCurrent: z.number().int().nonnegative(),
    /** Total issues in baseline */
    totalBaseline: z.number().int().nonnegative(),
  }),

  // === Visual Comparison ===
  /** Page-level comparisons */
  pageComparisons: z.array(PageComparisonSchema),
  /** Summary of visual changes */
  visualSummary: z.object({
    /** Number of pages with screenshot changes */
    screenshotChanges: z.number().int().nonnegative(),
    /** Number of pages with layout changes */
    layoutChanges: z.number().int().nonnegative(),
    /** Total pages compared */
    totalPages: z.number().int().nonnegative(),
    /** Number of pages that are unchanged */
    unchangedPages: z.number().int().nonnegative(),
  }),

  // === Overall Status ===
  /** Whether the comparison found any regressions or new critical issues */
  hasBlockers: z.boolean(),
  /** List of reasons for blocking (if hasBlockers is true) */
  blockerReasons: z.array(z.string()).default([]),
});
export type BaselineComparison = z.infer<typeof BaselineComparisonSchema>;

// =============================================================================
// Helper Schemas
// =============================================================================

/**
 * Options for creating a baseline.
 */
export const CreateBaselineOptionsSchema = z.object({
  /** Initial version (default: '1.0.0') */
  version: z.string().default('1.0.0'),
  /** Baseline name */
  name: z.string().optional(),
  /** Notes about the baseline */
  notes: z.string().optional(),
  /** Base URL to capture from */
  baseUrl: z.string().url(),
  /** Environment */
  environment: EnvironmentSchema.default('local'),
  /** Git ref (if available) */
  gitRef: GitRefSchema.optional(),
  /** Git branch */
  gitBranch: z.string().optional(),
});
export type CreateBaselineOptions = z.infer<typeof CreateBaselineOptionsSchema>;

/**
 * Options for promoting a baseline (version bump).
 */
export const PromoteBaselineOptionsSchema = z.object({
  /** Type of version bump */
  bumpType: z.enum(['major', 'minor', 'patch']).default('patch'),
  /** Who is promoting */
  promotedBy: z.string().optional(),
  /** Commit message (if committing) */
  commitMessage: z.string().optional(),
  /** Whether to commit the baseline changes */
  commit: z.boolean().default(false),
});
export type PromoteBaselineOptions = z.infer<typeof PromoteBaselineOptionsSchema>;
