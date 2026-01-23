/**
 * DesignForge Checker Result and Issue Schemas
 *
 * Defines schemas for checker outputs, detected issues, and their metadata.
 * Supports tiered fingerprints for stable issue identification across runs.
 *
 * @module designforge/lib/types/checkers
 */

import { z } from 'zod';
import { SeveritySchema, BreakpointSchema, PageTypeSchema } from './config';
import { BoundingBoxSchema } from './capture';

// =============================================================================
// Issue Category
// =============================================================================

/**
 * Categories of design and accessibility issues.
 */
export const IssueCategorySchema = z.enum([
  'accessibility',
  'contrast',
  'typography',
  'spacing',
  'responsive',
  'performance',
  'seo',
  'security',
  'best-practice',
  'visual',
  'interaction',
  'content',
  'console',
  'other',
]);
export type IssueCategory = z.infer<typeof IssueCategorySchema>;

// =============================================================================
// WCAG Metadata
// =============================================================================

/**
 * WCAG conformance level.
 */
export const WCAGLevelSchema = z.enum(['A', 'AA', 'AAA']);
export type WCAGLevel = z.infer<typeof WCAGLevelSchema>;

/**
 * WCAG principle (POUR).
 */
export const WCAGPrincipleSchema = z.enum([
  'perceivable',
  'operable',
  'understandable',
  'robust',
]);
export type WCAGPrinciple = z.infer<typeof WCAGPrincipleSchema>;

/**
 * WCAG criterion metadata for accessibility issues.
 */
export const WCAGMetadataSchema = z.object({
  /** WCAG success criterion (e.g., '1.1.1', '2.4.1') */
  criterion: z.string(),
  /** WCAG conformance level */
  level: WCAGLevelSchema,
  /** WCAG principle */
  principle: WCAGPrincipleSchema,
  /** Human-readable name of the criterion */
  name: z.string().optional(),
  /** Tags from axe-core or similar tools (e.g., 'wcag2a', 'wcag2aa') */
  tags: z.array(z.string()).default([]),
});
export type WCAGMetadata = z.infer<typeof WCAGMetadataSchema>;

// =============================================================================
// Fix Metadata
// =============================================================================

/**
 * Estimated effort to fix an issue.
 */
export const FixEffortSchema = z.enum(['trivial', 'easy', 'moderate', 'hard', 'complex']);
export type FixEffort = z.infer<typeof FixEffortSchema>;

/**
 * Metadata about how to fix an issue.
 */
export const FixMetadataSchema = z.object({
  /** Suggested fix or guidance */
  suggestion: z.string(),
  /** Estimated effort to fix */
  effort: FixEffortSchema.optional(),
  /** Whether the fix can be automated */
  automated: z.boolean().default(false),
  /** Code snippet showing the fix (if applicable) */
  codeSnippet: z.string().optional(),
  /** Link to documentation or more info */
  documentationUrl: z.string().url().optional(),
});
export type FixMetadata = z.infer<typeof FixMetadataSchema>;

// =============================================================================
// Evidence
// =============================================================================

/**
 * Evidence supporting a detected issue.
 */
export const IssueEvidenceSchema = z.object({
  /** HTML snippet showing the problematic element */
  htmlSnippet: z.string().optional(),
  /** Path to screenshot highlighting the issue */
  screenshotPath: z.string().optional(),
  /** Coordinates within the screenshot (if applicable) */
  screenshotBounds: BoundingBoxSchema.optional(),
  /** Computed styles relevant to the issue */
  computedStyles: z.record(z.string(), z.string()).optional(),
  /** Console message or error (if applicable) */
  consoleMessage: z.string().optional(),
  /** Additional context data */
  additionalData: z.record(z.string(), z.unknown()).optional(),
});
export type IssueEvidence = z.infer<typeof IssueEvidenceSchema>;

// =============================================================================
// Tiered Fingerprints
// =============================================================================

/**
 * Tiered fingerprints for stable issue identification.
 *
 * Tier 1 (Coarsest): checker + ruleId + urlPattern
 * Tier 2 (Medium): Tier 1 + selector/xpath + breakpoint
 * Tier 3 (Finest): Tier 2 + specific bounds/content hash
 *
 * Higher tiers are more specific and can detect smaller changes.
 */
export const TieredFingerprintSchema = z.object({
  /** Tier 1: Coarse fingerprint (same issue type on same page pattern) */
  tier1: z.string(),
  /** Tier 2: Medium fingerprint (same element across breakpoints) */
  tier2: z.string(),
  /** Tier 3: Fine fingerprint (exact element at exact position) */
  tier3: z.string(),
});
export type TieredFingerprint = z.infer<typeof TieredFingerprintSchema>;

// =============================================================================
// Detected Issue
// =============================================================================

/**
 * A detected issue from a checker.
 */
export const DetectedIssueSchema = z.object({
  // === Identification ===
  /** Unique stable ID for this issue (typically Tier 2 fingerprint) */
  stableId: z.string(),
  /** Tiered fingerprints for different granularity matching */
  fingerprints: TieredFingerprintSchema,

  // === Source ===
  /** Name of the checker that detected this issue */
  checkerName: z.string(),
  /** Rule ID within the checker (e.g., 'color-contrast', 'missing-alt') */
  ruleId: z.string(),

  // === Classification ===
  /** Issue severity */
  severity: SeveritySchema,
  /** Issue category */
  category: IssueCategorySchema,

  // === Location ===
  /** CSS selector to the element */
  selector: z.string().optional(),
  /** XPath to the element */
  xpath: z.string().optional(),
  /** Bounding box of the element */
  bounds: BoundingBoxSchema.optional(),
  /** URL where the issue was found */
  url: z.string().url(),
  /** URL pattern for matching (e.g., '/products/*') */
  urlPattern: z.string().optional(),
  /** Breakpoint where issue was detected */
  breakpoint: BreakpointSchema.optional(),
  /** Page type classification */
  pageType: PageTypeSchema.optional(),

  // === Description ===
  /** Human-readable message describing the issue */
  message: z.string(),
  /** Detailed help text */
  help: z.string().optional(),
  /** URL to more information */
  helpUrl: z.string().url().optional(),

  // === Evidence ===
  /** Evidence supporting this issue */
  evidence: IssueEvidenceSchema.optional(),

  // === Optional Metadata ===
  /** WCAG metadata (for accessibility issues) */
  wcag: WCAGMetadataSchema.optional(),
  /** Fix metadata (if available) */
  fix: FixMetadataSchema.optional(),

  // === Timestamps ===
  /** When this issue was first detected */
  firstDetectedAt: z.string().datetime().optional(),
  /** When this issue was last seen */
  lastSeenAt: z.string().datetime(),

  // === Status (for tracking) ===
  /** Whether this issue has been acknowledged/accepted */
  acknowledged: z.boolean().default(false),
  /** Notes from the user about this issue */
  notes: z.string().optional(),
});
export type DetectedIssue = z.infer<typeof DetectedIssueSchema>;

// =============================================================================
// Checker Result
// =============================================================================

/**
 * Result from running a single checker.
 */
export const CheckerResultSchema = z.object({
  /** Name of the checker */
  checkerName: z.string(),
  /** Version of the checker (if applicable) */
  checkerVersion: z.string().optional(),
  /** Whether the checker ran successfully */
  success: z.boolean(),
  /** Error message if the checker failed */
  error: z.string().optional(),

  /** Detected issues */
  issues: z.array(DetectedIssueSchema).default([]),

  /** Summary counts by severity */
  summary: z.object({
    critical: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),

  /** Execution metadata */
  execution: z.object({
    /** When the checker started */
    startedAt: z.string().datetime(),
    /** When the checker completed */
    completedAt: z.string().datetime(),
    /** Duration in milliseconds */
    durationMs: z.number().int().nonnegative(),
    /** URL that was checked */
    url: z.string().url(),
    /** Breakpoint that was checked */
    breakpoint: BreakpointSchema.optional(),
  }),

  /** Additional metadata from the checker */
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type CheckerResult = z.infer<typeof CheckerResultSchema>;

// =============================================================================
// Aggregate Results
// =============================================================================

/**
 * Aggregate results from all checkers for a single capture.
 */
export const CaptureCheckResultSchema = z.object({
  /** Capture ID this result belongs to */
  captureId: z.string(),
  /** URL that was checked */
  url: z.string().url(),
  /** Breakpoint that was checked */
  breakpoint: BreakpointSchema,
  /** Results from individual checkers */
  checkerResults: z.array(CheckerResultSchema),
  /** Aggregate summary across all checkers */
  totalSummary: z.object({
    critical: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }),
  /** When the check was performed */
  checkedAt: z.string().datetime(),
});
export type CaptureCheckResult = z.infer<typeof CaptureCheckResultSchema>;

// =============================================================================
// Issue Acceptance (for tracking accepted/acknowledged issues)
// =============================================================================

/**
 * An accepted/acknowledged issue that should not fail CI.
 */
export const AcceptedIssueSchema = z.object({
  /** Fingerprint tier to match (1, 2, or 3) */
  matchTier: z.enum(['tier1', 'tier2', 'tier3']),
  /** Fingerprint value to match */
  fingerprint: z.string(),
  /** Reason for acceptance */
  reason: z.string(),
  /** Who accepted this issue */
  acceptedBy: z.string(),
  /** When the issue was accepted */
  acceptedAt: z.string().datetime(),
  /** Optional expiration date (after which the issue will fail again) */
  expiresAt: z.string().datetime().optional(),
});
export type AcceptedIssue = z.infer<typeof AcceptedIssueSchema>;

// =============================================================================
// Helper Types
// =============================================================================

/**
 * Input for generating a stable ID.
 */
export interface StableIdInput {
  checkerName: string;
  ruleId: string;
  url: string;
  selector?: string;
  xpath?: string;
  bounds?: { x: number; y: number; width: number; height: number };
  breakpoint?: string;
  contentHash?: string;
}

/**
 * Options for comparing issues.
 */
export interface IssueCompareOptions {
  /** Fingerprint tier to use for comparison */
  tier?: 'tier1' | 'tier2' | 'tier3';
  /** Whether to include acknowledged issues */
  includeAcknowledged?: boolean;
}
