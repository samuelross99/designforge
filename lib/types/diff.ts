/**
 * DesignForge Diff Schemas
 *
 * Zod schemas and TypeScript types for visual diff results,
 * changed regions, and AI gating decisions.
 *
 * @module designforge/lib/types/diff
 */

import { z } from 'zod';
import { BreakpointSchema } from './config';
import { BoundingBoxSchema, type BoundingBox } from './capture';

// Re-export for convenience
export { BoundingBoxSchema, type BoundingBox };

// =============================================================================
// Changed Region
// =============================================================================

/**
 * Type of change detected in a region.
 */
export const ChangeTypeSchema = z.enum([
  'added', // New element/content appeared
  'removed', // Element/content was removed
  'modified', // Existing content was changed
  'moved', // Element repositioned
  'resized', // Element dimensions changed
  'style', // Visual style changed (color, font, etc.)
  'unknown', // Change detected but type not classified
]);
export type ChangeType = z.infer<typeof ChangeTypeSchema>;

/**
 * A region of the image that has changed.
 */
export const ChangedRegionSchema = z.object({
  /** Bounding box of the changed region */
  bounds: BoundingBoxSchema,
  /** Type of change detected */
  changeType: ChangeTypeSchema,
  /** Confidence score for the change detection (0-1) */
  confidence: z.number().min(0).max(1).optional(),
  /** Pixel count of the change within the region */
  changedPixels: z.number().int().nonnegative().optional(),
  /** Area percentage of the region that changed */
  changePercent: z.number().min(0).max(100).optional(),
  /** CSS selector of the element if identifiable */
  selector: z.string().optional(),
  /** Human-readable description of the change */
  description: z.string().optional(),
});
export type ChangedRegion = z.infer<typeof ChangedRegionSchema>;

// =============================================================================
// Diff Result
// =============================================================================

/**
 * Result from comparing two images.
 */
export const DiffResultSchema = z.object({
  // === Identification ===
  /** ID linking to baseline entry */
  baselineEntryId: z.string().optional(),
  /** ID linking to current capture */
  currentCaptureId: z.string().optional(),
  /** URL that was compared */
  url: z.string().url(),
  /** Breakpoint used for comparison */
  breakpoint: BreakpointSchema,

  // === Paths ===
  /** Path to the baseline image */
  baselinePath: z.string(),
  /** Path to the current image */
  currentPath: z.string(),
  /** Path to the generated diff image (if any) */
  diffImagePath: z.string().optional(),

  // === Scores ===
  /** Normalized diff score (0 = identical, 1 = completely different) */
  score: z.number().min(0).max(1),
  /** Configured threshold for this comparison */
  threshold: z.number().min(0).max(1),
  /** Whether the diff score exceeds the threshold */
  exceedsThreshold: z.boolean(),
  /** Raw pixel diff count */
  diffPixelCount: z.number().int().nonnegative(),
  /** Total pixel count in the images */
  totalPixelCount: z.number().int().positive(),

  // === Dimensions ===
  /** Whether the images have the same dimensions */
  dimensionsMatch: z.boolean(),
  /** Baseline image dimensions */
  baselineDimensions: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  /** Current image dimensions */
  currentDimensions: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),

  // === Changed Regions ===
  /** List of identified changed regions */
  changedRegions: z.array(ChangedRegionSchema).default([]),

  // === AI Gating ===
  /** Whether this diff triggered AI review */
  aiTriggered: z.boolean().default(false),
  /** AI gating decision (if AI was triggered) */
  aiDecision: z.lazy(() => AiGatingDecisionSchema).optional(),

  // === Masks Applied ===
  /** Number of masks applied during comparison */
  masksApplied: z.number().int().nonnegative().default(0),
  /** IDs of masks that were applied */
  maskIds: z.array(z.string()).default([]),

  // === Metadata ===
  /** When the diff was computed */
  computedAt: z.string().datetime(),
  /** Duration of the diff computation in milliseconds */
  durationMs: z.number().int().nonnegative(),
});
export type DiffResult = z.infer<typeof DiffResultSchema>;

// =============================================================================
// AI Gating Decision
// =============================================================================

/**
 * Verdict from AI analysis of a diff.
 */
export const AiVerdictSchema = z.enum([
  'acceptable', // Change is acceptable, proceed
  'review_required', // Human review needed
  'reject', // Change should be rejected
  'inconclusive', // AI could not determine
]);
export type AiVerdict = z.infer<typeof AiVerdictSchema>;

/**
 * Category of change as classified by AI.
 */
export const AiChangeCategorySchema = z.enum([
  'content', // Text or content changes
  'layout', // Layout/positioning changes
  'style', // Visual styling changes
  'animation', // Animation/transition changes
  'responsive', // Responsive behavior changes
  'data', // Dynamic data changes
  'rendering', // Rendering differences
  'intentional', // Intentional design change
  'regression', // Visual regression
  'flaky', // Non-deterministic change (animations, timestamps, etc.)
  'unknown', // Unable to categorize
]);
export type AiChangeCategory = z.infer<typeof AiChangeCategorySchema>;

/**
 * AI analysis and decision for a visual diff.
 */
export const AiGatingDecisionSchema = z.object({
  /** Overall verdict */
  verdict: AiVerdictSchema,
  /** Confidence in the verdict (0-1) */
  confidence: z.number().min(0).max(1),
  /** Category of the detected change */
  category: AiChangeCategorySchema,
  /** Human-readable reasoning for the decision */
  reasoning: z.string(),
  /** Whether the change appears to be intentional */
  isIntentional: z.boolean().optional(),
  /** Whether the change is likely a visual regression */
  isRegression: z.boolean().optional(),
  /** Whether the change appears to be flaky/non-deterministic */
  isFlaky: z.boolean().optional(),
  /** Suggested action for the developer */
  suggestedAction: z.string().optional(),
  /** Related issues or tickets if identifiable */
  relatedIssues: z.array(z.string()).optional(),
  /** Model used for the analysis */
  model: z.string().optional(),
  /** When the AI analysis was performed */
  analyzedAt: z.string().datetime(),
  /** Duration of the AI analysis in milliseconds */
  durationMs: z.number().int().nonnegative(),
});
export type AiGatingDecision = z.infer<typeof AiGatingDecisionSchema>;

// =============================================================================
// Diff Summary
// =============================================================================

/**
 * Summary of diff results across multiple pages/breakpoints.
 */
export const DiffSummarySchema = z.object({
  /** Total number of comparisons performed */
  totalComparisons: z.number().int().nonnegative(),
  /** Number of comparisons that passed (below threshold) */
  passed: z.number().int().nonnegative(),
  /** Number of comparisons that failed (exceeded threshold) */
  failed: z.number().int().nonnegative(),
  /** Number of comparisons that triggered AI review */
  aiTriggered: z.number().int().nonnegative(),
  /** Number of AI verdicts by type */
  aiVerdicts: z.object({
    acceptable: z.number().int().nonnegative(),
    reviewRequired: z.number().int().nonnegative(),
    reject: z.number().int().nonnegative(),
    inconclusive: z.number().int().nonnegative(),
  }),
  /** Average diff score across all comparisons */
  averageScore: z.number().min(0).max(1),
  /** Maximum diff score */
  maxScore: z.number().min(0).max(1),
  /** URLs with the highest diff scores */
  worstOffenders: z.array(
    z.object({
      url: z.string().url(),
      breakpoint: BreakpointSchema,
      score: z.number().min(0).max(1),
    })
  ).default([]),
});
export type DiffSummary = z.infer<typeof DiffSummarySchema>;

// =============================================================================
// Diff Configuration
// =============================================================================

/**
 * Configuration for diff comparison.
 */
export const DiffConfigSchema = z.object({
  /** Default threshold for visual diff (0-1) */
  threshold: z.number().min(0).max(1).default(0.01),
  /** Threshold at which to trigger AI analysis */
  aiTriggerThreshold: z.number().min(0).max(1).default(0.005),
  /** Whether to generate diff images */
  generateDiffImage: z.boolean().default(true),
  /** Color for highlighting differences in diff image */
  diffColor: z.tuple([z.number(), z.number(), z.number()]).default([255, 0, 255]),
  /** Alpha threshold for pixel comparison (0-1) */
  alphaThreshold: z.number().min(0).max(1).default(0.1),
  /** Whether to include anti-aliased pixels in diff */
  includeAntiAlias: z.boolean().default(false),
  /** Whether to detect and report changed regions */
  detectRegions: z.boolean().default(true),
  /** Minimum region size in pixels to report */
  minRegionSize: z.number().int().positive().default(100),
});
export type DiffConfig = z.infer<typeof DiffConfigSchema>;
