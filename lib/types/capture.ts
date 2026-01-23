/**
 * DesignForge Capture Types
 *
 * Zod schemas and TypeScript types for capture results, evidence packs,
 * and artifact metadata.
 *
 * @module designforge/lib/types/capture
 */

import { z } from 'zod';
import { BreakpointSchema, PageTypeSchema } from './config';

// =============================================================================
// Artifact Metadata
// =============================================================================

/**
 * File artifact metadata with hash and path.
 */
export const FileArtifactSchema = z.object({
  /** Relative path to the artifact file */
  path: z.string(),
  /** SHA-256 hash of the file contents (hex string) */
  hash: z.string(),
  /** File size in bytes */
  sizeBytes: z.number().int().nonnegative(),
  /** Creation timestamp (ISO 8601) */
  createdAt: z.string().datetime(),
});
export type FileArtifact = z.infer<typeof FileArtifactSchema>;

/**
 * Screenshot artifact with image dimensions.
 */
export const ScreenshotArtifactSchema = FileArtifactSchema.extend({
  /** Image width in pixels */
  width: z.number().int().positive(),
  /** Image height in pixels */
  height: z.number().int().positive(),
  /** Image format */
  format: z.enum(['png', 'jpeg', 'webp']).default('png'),
  /** Device pixel ratio used during capture */
  devicePixelRatio: z.number().positive().default(1),
});
export type ScreenshotArtifact = z.infer<typeof ScreenshotArtifactSchema>;

/**
 * DOM snapshot artifact.
 */
export const DOMArtifactSchema = FileArtifactSchema.extend({
  /** DOM format */
  format: z.enum(['html', 'json']).default('html'),
  /** Whether styles are inlined */
  stylesInlined: z.boolean().default(false),
});
export type DOMArtifact = z.infer<typeof DOMArtifactSchema>;

/**
 * Console log entry.
 */
export const ConsoleEntrySchema = z.object({
  /** Log level */
  level: z.enum(['log', 'info', 'warn', 'error', 'debug']),
  /** Message text */
  text: z.string(),
  /** Source URL if available */
  source: z.string().optional(),
  /** Line number if available */
  lineNumber: z.number().int().optional(),
  /** Timestamp (ISO 8601) */
  timestamp: z.string().datetime(),
});
export type ConsoleEntry = z.infer<typeof ConsoleEntrySchema>;

/**
 * Console artifact containing all captured logs.
 */
export const ConsoleArtifactSchema = z.object({
  /** All captured console entries */
  entries: z.array(ConsoleEntrySchema),
  /** Error count */
  errorCount: z.number().int().nonnegative(),
  /** Warning count */
  warningCount: z.number().int().nonnegative(),
});
export type ConsoleArtifact = z.infer<typeof ConsoleArtifactSchema>;

/**
 * Network request entry.
 */
export const NetworkRequestSchema = z.object({
  /** Request URL */
  url: z.string().url(),
  /** HTTP method */
  method: z.string(),
  /** Response status code */
  status: z.number().int(),
  /** Response content type */
  contentType: z.string().optional(),
  /** Response size in bytes */
  sizeBytes: z.number().int().nonnegative().optional(),
  /** Request duration in milliseconds */
  durationMs: z.number().nonnegative(),
  /** Whether the request failed */
  failed: z.boolean().default(false),
  /** Failure reason if applicable */
  failureReason: z.string().optional(),
});
export type NetworkRequest = z.infer<typeof NetworkRequestSchema>;

/**
 * Network artifact containing all captured requests.
 */
export const NetworkArtifactSchema = z.object({
  /** All captured network requests */
  requests: z.array(NetworkRequestSchema),
  /** Total request count */
  requestCount: z.number().int().nonnegative(),
  /** Failed request count */
  failedCount: z.number().int().nonnegative(),
  /** Total transfer size in bytes */
  totalSizeBytes: z.number().int().nonnegative(),
});
export type NetworkArtifact = z.infer<typeof NetworkArtifactSchema>;

/**
 * Bounding box for element positioning.
 */
export const BoundingBoxSchema = z.object({
  /** Left edge position in pixels */
  x: z.number(),
  /** Top edge position in pixels */
  y: z.number(),
  /** Width in pixels */
  width: z.number().nonnegative(),
  /** Height in pixels */
  height: z.number().nonnegative(),
});
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;

/**
 * Layout element with semantic and positioning info.
 */
export const LayoutElementSchema = z.object({
  /** CSS selector or xpath to identify element */
  selector: z.string(),
  /** Element tag name */
  tagName: z.string(),
  /** Element role or aria-role */
  role: z.string().optional(),
  /** Element ID if present */
  id: z.string().optional(),
  /** Visible text content (truncated) */
  text: z.string().optional(),
  /** Bounding box in viewport coordinates */
  bounds: BoundingBoxSchema,
  /** Whether element is visible */
  isVisible: z.boolean().optional().default(true),
  /** Computed styles relevant for layout */
  computedStyles: z.record(z.string(), z.string()).optional(),
});
export type LayoutElement = z.infer<typeof LayoutElementSchema>;

/**
 * Layout artifact containing semantic layout information.
 */
export const LayoutArtifactSchema = z.object({
  /** Viewport dimensions */
  viewport: z
    .object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .optional(),
  /** Document dimensions (scrollable area) */
  document: z
    .object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .optional(),
  /** Captured layout elements */
  elements: z.array(LayoutElementSchema),
  /** Total element count */
  elementCount: z.number().int().nonnegative(),
  /** Deterministic layout hash for comparison */
  layoutHash: z.string(),
});
export type LayoutArtifact = z.infer<typeof LayoutArtifactSchema>;

// =============================================================================
// Stability Metadata
// =============================================================================

/**
 * Metadata about stability controls applied during capture.
 */
export const StabilityMetadataSchema = z.object({
  /** Whether CSS animations were disabled */
  animationsDisabled: z.boolean().default(false),
  /** Whether CSS transitions were disabled */
  transitionsDisabled: z.boolean().default(false),
  /** Whether time was frozen (Date.now) */
  timeFrozen: z.boolean().default(false),
  /** Frozen timestamp value (if timeFrozen) */
  frozenTimestamp: z.number().optional(),
  /** Whether fonts were waited for */
  fontsLoaded: z.boolean().default(false),
  /** Whether images were waited for */
  imagesLoaded: z.boolean().default(false),
  /** Whether network idle was waited for */
  networkIdle: z.boolean().default(false),
  /** Total stabilization time in milliseconds */
  stabilizationTimeMs: z.number().nonnegative(),
});
export type StabilityMetadata = z.infer<typeof StabilityMetadataSchema>;

// =============================================================================
// Masks
// =============================================================================

/**
 * Mask approval status.
 */
export const MaskStatusSchema = z.enum(['proposed', 'approved', 'rejected']);
export type MaskStatus = z.infer<typeof MaskStatusSchema>;

/**
 * Mask for excluding dynamic regions from visual comparison.
 */
export const MaskSchema = z.object({
  /** Unique identifier for the mask */
  id: z.string(),
  /** CSS selector to match elements */
  selector: z.string().optional(),
  /** Fixed bounding box (alternative to selector) */
  bounds: BoundingBoxSchema.optional(),
  /** Human-readable description of why this mask exists */
  reason: z.string(),
  /** URL pattern this mask applies to (glob) */
  urlPattern: z.string().optional(),
  /** Breakpoint this mask applies to (or all if not specified) */
  breakpoint: BreakpointSchema.optional(),
  /** Approval status */
  status: MaskStatusSchema.default('proposed'),
  /** Who proposed this mask */
  proposedBy: z.enum(['human', 'ai']).default('human'),
  /** When the mask was created (ISO 8601) */
  createdAt: z.string().datetime(),
  /** When the mask was last updated (ISO 8601) */
  updatedAt: z.string().datetime(),
});
export type Mask = z.infer<typeof MaskSchema>;

// =============================================================================
// Capture Result
// =============================================================================

/**
 * Result of capturing a single page at a single breakpoint.
 */
export const CaptureResultSchema = z.object({
  /** Page URL that was captured */
  url: z.string().url(),
  /** Route path (e.g., '/', '/about') */
  path: z.string(),
  /** Page type classification */
  pageType: PageTypeSchema,
  /** Breakpoint used for capture */
  breakpoint: BreakpointSchema,
  /** Viewport width in pixels */
  viewportWidth: z.number().int().positive(),
  /** Screenshot artifact */
  screenshot: ScreenshotArtifactSchema,
  /** DOM snapshot artifact */
  dom: DOMArtifactSchema.optional(),
  /** Console artifact */
  console: ConsoleArtifactSchema.optional(),
  /** Network artifact */
  network: NetworkArtifactSchema.optional(),
  /** Layout artifact */
  layout: LayoutArtifactSchema.optional(),
  /** Stability metadata */
  stability: StabilityMetadataSchema,
  /** Capture timestamp (ISO 8601) */
  capturedAt: z.string().datetime(),
  /** Capture duration in milliseconds */
  durationMs: z.number().nonnegative(),
});
export type CaptureResult = z.infer<typeof CaptureResultSchema>;

// =============================================================================
// Evidence Pack
// =============================================================================

/**
 * Git reference information.
 */
export const GitRefSchema = z.object({
  /** Commit SHA */
  sha: z.string(),
  /** Branch name */
  branch: z.string().optional(),
  /** Whether working directory is dirty */
  dirty: z.boolean().default(false),
});
export type GitRef = z.infer<typeof GitRefSchema>;

/**
 * Complete evidence pack for a capture session.
 * Contains all artifacts needed to reproduce and compare captures.
 */
export const EvidencePackSchema = z.object({
  /** Unique identifier for this evidence pack */
  id: z.string(),
  /** Schema version for forward compatibility */
  schemaVersion: z.literal(1).default(1),
  /** Environment captured from */
  environment: z.enum(['local', 'staging', 'production']),
  /** Git reference at time of capture */
  gitRef: GitRefSchema.optional(),
  /** All capture results in this pack */
  captures: z.array(CaptureResultSchema),
  /** Applied masks */
  masks: z.array(MaskSchema).default([]),
  /** Total capture session duration in milliseconds */
  totalDurationMs: z.number().nonnegative(),
  /** Session start timestamp (ISO 8601) */
  startedAt: z.string().datetime(),
  /** Session end timestamp (ISO 8601) */
  completedAt: z.string().datetime(),
  /** Base directory for artifact paths */
  artifactBaseDir: z.string(),
});
export type EvidencePack = z.infer<typeof EvidencePackSchema>;
