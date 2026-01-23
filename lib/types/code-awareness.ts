/**
 * DesignForge Code-Awareness Schemas
 *
 * Zod schemas and TypeScript types for code context, Tailwind class mapping,
 * and design drift detection.
 *
 * @module designforge/lib/types/code-awareness
 */

import { z } from 'zod';
import { BoundingBoxSchema } from './capture';

// =============================================================================
// Code Context
// =============================================================================

/**
 * Source location in the codebase.
 */
export const SourceLocationSchema = z.object({
  /** File path (relative to project root) */
  file: z.string(),
  /** Starting line number (1-indexed) */
  lineStart: z.number().int().positive(),
  /** Ending line number (1-indexed) */
  lineEnd: z.number().int().positive().optional(),
  /** Column number (1-indexed) */
  column: z.number().int().positive().optional(),
});
export type SourceLocation = z.infer<typeof SourceLocationSchema>;

/**
 * Computed CSS styles for an element.
 */
export const ComputedStylesSchema = z.record(z.string(), z.string());
export type ComputedStyles = z.infer<typeof ComputedStylesSchema>;

/**
 * Context linking a DOM element to source code.
 */
export const CodeContextSchema = z.object({
  /** Component name (from data-component attribute or inferred) */
  componentName: z.string().optional(),
  /** Source file location */
  source: SourceLocationSchema.optional(),
  /** Tailwind CSS classes applied to the element */
  tailwindClasses: z.array(z.string()).default([]),
  /** Custom CSS classes (non-Tailwind) */
  customClasses: z.array(z.string()).default([]),
  /** Computed styles for the element */
  computedStyles: ComputedStylesSchema.optional(),
  /** CSS selector for the element */
  selector: z.string().optional(),
  /** XPath for the element */
  xpath: z.string().optional(),
  /** Element bounding box */
  bounds: BoundingBoxSchema.optional(),
  /** Whether this element is from a third-party library */
  isThirdParty: z.boolean().default(false),
  /** Library/package name if third-party */
  libraryName: z.string().optional(),
});
export type CodeContext = z.infer<typeof CodeContextSchema>;

// =============================================================================
// Tailwind Class Mapping
// =============================================================================

/**
 * Token category enum values.
 */
export const TokenCategorySchema = z.enum([
  'color',
  'spacing',
  'typography',
  'border',
  'shadow',
  'radius',
  'opacity',
  'animation',
  'other',
]);
export type TokenCategory = z.infer<typeof TokenCategorySchema>;

/**
 * Design token match information.
 */
export const TokenMatchSchema = z.object({
  /** Token name (e.g., "primary", "sm", "2xl") */
  name: z.string(),
  /** Token category (color, spacing, typography, etc.) */
  category: TokenCategorySchema,
  /** Whether this is a custom token (from tailwind config) */
  isCustom: z.boolean().default(false),
  /** The config path where this token is defined */
  configPath: z.string().optional(),
});
export type TokenMatch = z.infer<typeof TokenMatchSchema>;

/**
 * Mapping from a Tailwind utility class to its computed CSS.
 */
export const TailwindClassMappingSchema = z.object({
  /** The Tailwind utility class (e.g., "p-4", "text-primary") */
  className: z.string(),
  /** CSS property this class affects */
  cssProperty: z.string(),
  /** Computed CSS value */
  computedValue: z.string(),
  /** Original value from Tailwind config (if available) */
  configValue: z.string().optional(),
  /** Token match information (if the class uses a design token) */
  tokenMatch: TokenMatchSchema.optional(),
  /** Whether this class is responsive (e.g., "md:p-4") */
  isResponsive: z.boolean().default(false),
  /** Breakpoint if responsive */
  breakpoint: z.string().optional(),
  /** Whether this class is a state variant (e.g., "hover:bg-blue") */
  isStateVariant: z.boolean().default(false),
  /** State if variant (hover, focus, active, etc.) */
  state: z.string().optional(),
  /** Whether this class is dark mode specific */
  isDarkMode: z.boolean().default(false),
});
export type TailwindClassMapping = z.infer<typeof TailwindClassMappingSchema>;

/**
 * Collection of Tailwind class mappings for an element.
 */
export const TailwindMappingsSchema = z.object({
  /** CSS selector for the element */
  selector: z.string(),
  /** All class mappings for this element */
  mappings: z.array(TailwindClassMappingSchema),
  /** Classes that couldn't be mapped (non-Tailwind or unknown) */
  unmappedClasses: z.array(z.string()).default([]),
});
export type TailwindMappings = z.infer<typeof TailwindMappingsSchema>;

// =============================================================================
// Design Drift Detection
// =============================================================================

/**
 * Severity of a design drift finding.
 */
export const DriftSeveritySchema = z.enum([
  'info', // Minor deviation, informational
  'warning', // Moderate deviation, should be reviewed
  'error', // Significant deviation, likely unintentional
]);
export type DriftSeverity = z.infer<typeof DriftSeveritySchema>;

/**
 * Category of design drift.
 */
export const DriftCategorySchema = z.enum([
  'color', // Non-token color values
  'spacing', // Arbitrary spacing values
  'typography', // Non-scale font sizes/weights
  'radius', // Arbitrary border radius
  'shadow', // Non-token shadows
  'opacity', // Arbitrary opacity values
  'sizing', // Arbitrary width/height values
  'z-index', // Z-index values outside convention
  'animation', // Custom animation values
  'other', // Other drift categories
]);
export type DriftCategory = z.infer<typeof DriftCategorySchema>;

/**
 * Token suggestion for fixing a drift finding.
 */
export const TokenSuggestionSchema = z.object({
  /** Suggested token/class to use */
  token: z.string(),
  /** The value the token resolves to */
  value: z.string(),
  /** How close this token is to the drift value (0-1) */
  similarity: z.number().min(0).max(1),
  /** Tailwind class that would apply this token */
  tailwindClass: z.string().optional(),
});
export type TokenSuggestion = z.infer<typeof TokenSuggestionSchema>;

/**
 * A design drift finding.
 */
export const DriftFindingSchema = z.object({
  /** Unique ID for this finding */
  id: z.string(),
  /** Category of drift */
  category: DriftCategorySchema,
  /** Severity of the drift */
  severity: DriftSeveritySchema,
  /** CSS property with the drifted value */
  cssProperty: z.string(),
  /** The actual computed value that drifted */
  actualValue: z.string(),
  /** Human-readable message describing the drift */
  message: z.string(),
  /** Suggested tokens/classes to use instead */
  suggestions: z.array(TokenSuggestionSchema).default([]),
  /** Code context for this element */
  codeContext: CodeContextSchema.optional(),
  /** CSS selector for the element */
  selector: z.string(),
  /** Element bounding box */
  bounds: BoundingBoxSchema.optional(),
  /** Whether this is in a third-party component */
  isThirdParty: z.boolean().default(false),
  /** Inline styles if the value came from inline CSS */
  isInlineStyle: z.boolean().default(false),
});
export type DriftFinding = z.infer<typeof DriftFindingSchema>;

/**
 * Summary of drift findings for a page.
 */
export const DriftSummarySchema = z.object({
  /** URL of the page analyzed */
  url: z.string().url(),
  /** Breakpoint analyzed */
  breakpoint: z.string(),
  /** Total number of drift findings */
  totalFindings: z.number().int().nonnegative(),
  /** Findings by severity */
  bySeverity: z.object({
    info: z.number().int().nonnegative(),
    warning: z.number().int().nonnegative(),
    error: z.number().int().nonnegative(),
  }),
  /** Findings by category (only categories with findings are included) */
  byCategory: z.record(z.string(), z.number().int().nonnegative()),
  /** All drift findings */
  findings: z.array(DriftFindingSchema),
  /** When the analysis was performed */
  analyzedAt: z.string().datetime(),
});
export type DriftSummary = z.infer<typeof DriftSummarySchema>;

// =============================================================================
// Code-Aware Issue Enhancement
// =============================================================================

/**
 * Code context extension for DetectedIssue.
 * Can be attached to issues for source correlation.
 */
export const IssueCodeContextSchema = z.object({
  /** Primary code context for the issue */
  primary: CodeContextSchema.optional(),
  /** Related code contexts (e.g., parent components) */
  related: z.array(CodeContextSchema).default([]),
  /** Tailwind mappings for the affected element */
  tailwindMappings: TailwindMappingsSchema.optional(),
  /** Design drift findings related to this issue */
  driftFindings: z.array(DriftFindingSchema).default([]),
});
export type IssueCodeContext = z.infer<typeof IssueCodeContextSchema>;
