/**
 * DesignForge Configuration Types
 *
 * Zod schemas and TypeScript types for DesignForge configuration.
 * All config values are validated at runtime with sensible defaults.
 *
 * @module designforge/lib/types/config
 */

import { z } from 'zod';

// =============================================================================
// Enums and Basic Types
// =============================================================================

/**
 * Viewport breakpoints for responsive testing.
 * Each breakpoint defines a width in pixels.
 */
export const BreakpointSchema = z.enum(['mobile', 'tablet', 'desktop', 'wide']);
export type Breakpoint = z.infer<typeof BreakpointSchema>;

/**
 * Breakpoint dimensions in pixels.
 */
export const BreakpointDimensionsSchema = z.object({
  mobile: z.number().int().positive().default(375),
  tablet: z.number().int().positive().default(768),
  desktop: z.number().int().positive().default(1280),
  wide: z.number().int().positive().default(1920),
});
export type BreakpointDimensions = z.infer<typeof BreakpointDimensionsSchema>;

/**
 * Page types for categorizing routes.
 * Different page types may have different thresholds and priorities.
 */
export const PageTypeSchema = z.enum([
  'landing',    // High-traffic landing pages
  'product',    // Product detail pages
  'listing',    // List/catalog pages
  'checkout',   // Checkout/conversion pages
  'form',       // Form-heavy pages
  'content',    // Content/article pages
  'utility',    // Utility pages (login, settings, etc.)
  'other',      // Uncategorized pages
]);
export type PageType = z.infer<typeof PageTypeSchema>;

/**
 * Issue severity levels.
 * Consistent with accessibility tools (axe-core) and design review conventions.
 */
export const SeveritySchema = z.enum(['critical', 'high', 'medium', 'low', 'info']);
export type Severity = z.infer<typeof SeveritySchema>;

/**
 * Run modes determine which checks run and how failures are handled.
 */
export const RunModeSchema = z.enum([
  'smoke',   // Fast, deterministic checks only. No AI. CI default.
  'review',  // Full analysis including regressions. Fails on critical.
  'audit',   // Comprehensive audit. Never hard-fails.
]);
export type RunMode = z.infer<typeof RunModeSchema>;

/**
 * Target environments for capture.
 */
export const EnvironmentSchema = z.enum(['local', 'staging', 'production']);
export type Environment = z.infer<typeof EnvironmentSchema>;

// =============================================================================
// Budget and CI Configuration
// =============================================================================

/**
 * Budget configuration for AI-powered analysis.
 * Limits spending per run to prevent runaway costs.
 */
export const BudgetConfigSchema = z.object({
  /** Maximum budget per run in USD. 0 means unlimited. */
  maxBudgetUsd: z.number().nonnegative().default(0),
  /** Whether to warn when approaching budget limit. */
  warnAtPercentage: z.number().min(0).max(100).default(80),
});
export type BudgetConfig = z.infer<typeof BudgetConfigSchema>;

/**
 * CI behavior configuration.
 * Controls how DesignForge integrates with CI pipelines.
 */
export const CIBehaviorSchema = z.object({
  /** Whether to fail CI on critical issues. */
  failOnCritical: z.boolean().default(true),
  /** Whether to fail CI on high-severity issues. */
  failOnHigh: z.boolean().default(false),
  /** Whether to fail CI on visual regressions. */
  failOnRegression: z.boolean().default(true),
  /** Post PR comment with results. */
  postPrComment: z.boolean().default(true),
  /** Upload artifacts (screenshots, diffs, reports). */
  uploadArtifacts: z.boolean().default(true),
});
export type CIBehavior = z.infer<typeof CIBehaviorSchema>;

// =============================================================================
// Page Thresholds
// =============================================================================

/**
 * Per-page-type threshold configuration.
 * Allows different tolerance levels for different page types.
 */
export const PageThresholdsSchema = z.object({
  /** Visual diff threshold (0-1). 0 = exact match, 1 = any diff allowed. */
  visualDiffThreshold: z.number().min(0).max(1).default(0.01),
  /** Whether this page type is critical (affects CI failure). */
  isCritical: z.boolean().default(false),
  /** Maximum allowed console errors. */
  maxConsoleErrors: z.number().int().nonnegative().default(0),
  /** Minimum Lighthouse performance score (0-100). */
  minLighthousePerformance: z.number().min(0).max(100).optional(),
  /** Minimum Lighthouse accessibility score (0-100). */
  minLighthouseAccessibility: z.number().min(0).max(100).optional(),
});
export type PageThresholds = z.infer<typeof PageThresholdsSchema>;

/**
 * Thresholds by page type.
 */
export const ThresholdsByPageTypeSchema = z.record(PageTypeSchema, PageThresholdsSchema);
export type ThresholdsByPageType = z.infer<typeof ThresholdsByPageTypeSchema>;

// =============================================================================
// Target Configuration
// =============================================================================

/**
 * Target URL configuration for an environment.
 */
export const TargetSchema = z.object({
  /** Base URL for the target. */
  baseUrl: z.string().url(),
  /** Optional authentication state file path (Playwright storageState). */
  storageState: z.string().optional(),
  /** Optional headers to include in requests. */
  headers: z.record(z.string(), z.string()).optional(),
  /** Whether to wait for network idle before capture. */
  waitForNetworkIdle: z.boolean().default(true),
});
export type Target = z.infer<typeof TargetSchema>;

/**
 * Targets by environment.
 */
export const TargetsByEnvironmentSchema = z.object({
  local: TargetSchema.optional(),
  staging: TargetSchema.optional(),
  production: TargetSchema.optional(),
});
export type TargetsByEnvironment = z.infer<typeof TargetsByEnvironmentSchema>;

// =============================================================================
// Page Configuration
// =============================================================================

/**
 * Page route configuration.
 */
export const PageConfigSchema = z.object({
  /** Route path (e.g., '/', '/about', '/products/:id'). */
  path: z.string(),
  /** Page type for threshold selection. */
  pageType: PageTypeSchema.default('other'),
  /** Breakpoints to capture for this page. */
  breakpoints: z.array(BreakpointSchema).default(['mobile', 'desktop']),
  /** Whether to skip this page. */
  skip: z.boolean().default(false),
  /** Optional page-specific thresholds (override page type defaults). */
  thresholds: PageThresholdsSchema.partial().optional(),
});
export type PageConfig = z.infer<typeof PageConfigSchema>;

// =============================================================================
// Feature Flags
// =============================================================================

/**
 * Feature flags for optional DesignForge modules.
 */
export const FeatureFlagsSchema = z.object({
  /** Enable AI gating for diff analysis. */
  aiGatingEnabled: z.boolean().default(false),
  /** Enable code awareness (source correlation). */
  codeAwarenessEnabled: z.boolean().default(false),
  /** Enable auto-fix suggestions. */
  autoFixEnabled: z.boolean().default(false),
  /** Enable Lighthouse performance audits. */
  lighthouseEnabled: z.boolean().default(false),
});
export type FeatureFlags = z.infer<typeof FeatureFlagsSchema>;

// =============================================================================
// Checkers Configuration
// =============================================================================

/**
 * Configuration for which checkers to run.
 */
export const CheckersConfigSchema = z.object({
  /** Enable axe accessibility checker. */
  axe: z.boolean().default(true),
  /** Enable contrast checker. */
  contrast: z.boolean().default(true),
  /** Enable touch target checker. */
  touchTarget: z.boolean().default(true),
  /** Enable heading hierarchy checker. */
  heading: z.boolean().default(true),
  /** Enable SEO checker. */
  seo: z.boolean().default(true),
  /** Enable console error checker. */
  console: z.boolean().default(true),
});
export type CheckersConfig = z.infer<typeof CheckersConfigSchema>;

// =============================================================================
// Main Configuration Schema
// =============================================================================

/**
 * Complete DesignForge configuration.
 *
 * @example
 * ```typescript
 * import { DesignForgeConfigSchema, DesignForgeConfig } from 'designforge/lib/types';
 *
 * const config = DesignForgeConfigSchema.parse({
 *   targets: {
 *     local: { baseUrl: 'http://localhost:3000' },
 *   },
 *   pages: [
 *     { path: '/', pageType: 'landing' },
 *   ],
 * });
 * ```
 */
export const DesignForgeConfigSchema = z.object({
  /** Schema version for forward compatibility. */
  schemaVersion: z.literal(1).default(1),

  /** Default run mode. */
  mode: RunModeSchema.default('smoke'),

  /** Target environment (can be overridden at runtime). */
  environment: EnvironmentSchema.default('local'),

  /** Breakpoint dimensions. */
  breakpoints: BreakpointDimensionsSchema.default({
    mobile: 375,
    tablet: 768,
    desktop: 1280,
    wide: 1920,
  }),

  /** Target URLs by environment. */
  targets: TargetsByEnvironmentSchema.default({}),

  /** Pages to capture and analyze. */
  pages: z.array(PageConfigSchema).default([]),

  /** Budget configuration per run mode. */
  budgets: z.object({
    smoke: BudgetConfigSchema,
    review: BudgetConfigSchema,
    audit: BudgetConfigSchema,
  }).default({
    smoke: { maxBudgetUsd: 0, warnAtPercentage: 80 },
    review: { maxBudgetUsd: 5, warnAtPercentage: 80 },
    audit: { maxBudgetUsd: 20, warnAtPercentage: 80 },
  }),

  /** Default thresholds by page type. */
  thresholds: z.object({
    landing: PageThresholdsSchema,
    product: PageThresholdsSchema,
    listing: PageThresholdsSchema,
    checkout: PageThresholdsSchema,
    form: PageThresholdsSchema,
    content: PageThresholdsSchema,
    utility: PageThresholdsSchema,
    other: PageThresholdsSchema,
  }).default({
    landing: { visualDiffThreshold: 0.005, isCritical: true, maxConsoleErrors: 0 },
    product: { visualDiffThreshold: 0.01, isCritical: true, maxConsoleErrors: 0 },
    listing: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
    checkout: { visualDiffThreshold: 0.005, isCritical: true, maxConsoleErrors: 0 },
    form: { visualDiffThreshold: 0.01, isCritical: false, maxConsoleErrors: 0 },
    content: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
    utility: { visualDiffThreshold: 0.05, isCritical: false, maxConsoleErrors: 0 },
    other: { visualDiffThreshold: 0.02, isCritical: false, maxConsoleErrors: 0 },
  }),

  /** CI behavior configuration. */
  ci: CIBehaviorSchema.default({
    failOnCritical: true,
    failOnHigh: false,
    failOnRegression: true,
    postPrComment: true,
    uploadArtifacts: true,
  }),

  /** Feature flags. */
  features: FeatureFlagsSchema.default({
    aiGatingEnabled: false,
    codeAwarenessEnabled: false,
    autoFixEnabled: false,
    lighthouseEnabled: false,
  }),

  /** Checkers configuration. */
  checkers: CheckersConfigSchema.default({
    axe: true,
    contrast: true,
    touchTarget: true,
    heading: true,
    seo: true,
    console: true,
  }),

  /** Baseline directory (relative to designforge root). */
  baselineDir: z.string().default('artifacts/baseline'),

  /** Output directory for reports and artifacts. */
  outputDir: z.string().default('qa'),
});

export type DesignForgeConfig = z.infer<typeof DesignForgeConfigSchema>;
