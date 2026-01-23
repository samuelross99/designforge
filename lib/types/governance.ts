/**
 * DesignForge Governance Types
 *
 * Zod schemas for waivers, known debt tracking,
 * and quality gate results.
 *
 * @module designforge/lib/types/governance
 */

import { z } from 'zod';

// =============================================================================
// Waiver Scope
// =============================================================================

/**
 * Scope for a waiver - can be global or scoped to specific routes/breakpoints.
 */
export const WaiverScopeSchema = z.object({
  /** Whether this waiver applies globally (all routes/breakpoints) */
  isGlobal: z.boolean().default(false),
  /** Specific routes this waiver applies to (if not global) */
  routes: z.array(z.string()).default([]),
  /** Specific breakpoints this waiver applies to (if not global) */
  breakpoints: z.array(z.string()).default([]),
  /** Specific page types this waiver applies to */
  pageTypes: z.array(z.string()).default([]),
  /** Specific checker names this waiver applies to */
  checkers: z.array(z.string()).default([]),
});
export type WaiverScope = z.infer<typeof WaiverScopeSchema>;

/**
 * Create a global waiver scope.
 */
export function createGlobalScope(): WaiverScope {
  return {
    isGlobal: true,
    routes: [],
    breakpoints: [],
    pageTypes: [],
    checkers: [],
  };
}

/**
 * Create a scoped waiver.
 */
export function createScopedWaiver(options: {
  routes?: string[];
  breakpoints?: string[];
  pageTypes?: string[];
  checkers?: string[];
}): WaiverScope {
  return {
    isGlobal: false,
    routes: options.routes || [],
    breakpoints: options.breakpoints || [],
    pageTypes: options.pageTypes || [],
    checkers: options.checkers || [],
  };
}

// =============================================================================
// Waiver
// =============================================================================

/**
 * Status of a waiver.
 */
export const WaiverStatusSchema = z.enum([
  'active',     // Currently active
  'expired',    // Past expiry date
  'revoked',    // Manually revoked
  'superseded', // Replaced by another waiver
]);
export type WaiverStatus = z.infer<typeof WaiverStatusSchema>;

/**
 * A waiver for a specific issue.
 * Allows known issues to not fail quality gates.
 */
export const WaiverSchema = z.object({
  /** Unique waiver ID (UUID) */
  id: z.string().uuid(),
  /** Stable ID of the waived issue (tier 1 fingerprint) */
  stableId: z.string(),
  /** Human-readable reason for the waiver */
  reason: z.string().min(10, 'Reason must be at least 10 characters'),
  /** Who created the waiver */
  createdBy: z.string(),
  /** Creation timestamp (ISO 8601) */
  createdAt: z.string().datetime(),
  /** Expiry date (ISO 8601) - undefined means no expiry */
  expiresAt: z.string().datetime().optional(),
  /** Current status */
  status: WaiverStatusSchema.default('active'),
  /** Scope of the waiver */
  scope: WaiverScopeSchema,
  /** Ticket/issue reference for tracking */
  ticketRef: z.string().optional(),
  /** Additional notes */
  notes: z.string().optional(),
  /** Last review date (ISO 8601) */
  lastReviewedAt: z.string().datetime().optional(),
  /** Who last reviewed the waiver */
  lastReviewedBy: z.string().optional(),
  /** Number of times this waiver has been applied */
  applicationCount: z.number().int().nonnegative().default(0),
});
export type Waiver = z.infer<typeof WaiverSchema>;

/**
 * Collection of waivers.
 */
export const WaiverCollectionSchema = z.object({
  /** Schema version for migrations */
  version: z.number().int().positive().default(1),
  /** Last updated timestamp */
  updatedAt: z.string().datetime(),
  /** All waivers */
  waivers: z.array(WaiverSchema).default([]),
});
export type WaiverCollection = z.infer<typeof WaiverCollectionSchema>;

// =============================================================================
// Known Debt
// =============================================================================

/**
 * Severity of known debt.
 */
export const DebtSeveritySchema = z.enum([
  'critical',
  'high',
  'medium',
  'low',
  'info',
]);
export type DebtSeverity = z.infer<typeof DebtSeveritySchema>;

/**
 * Category of known debt.
 */
export const DebtCategorySchema = z.enum([
  'accessibility',
  'contrast',
  'touch-target',
  'typography',
  'layout',
  'responsiveness',
  'performance',
  'seo',
  'console-errors',
  'visual-regression',
  'other',
]);
export type DebtCategory = z.infer<typeof DebtCategorySchema>;

/**
 * Priority for addressing debt.
 */
export const DebtPrioritySchema = z.enum([
  'p0', // Must fix immediately
  'p1', // Fix in current sprint
  'p2', // Fix in next sprint
  'p3', // Backlog
  'p4', // Nice to have
]);
export type DebtPriority = z.infer<typeof DebtPrioritySchema>;

/**
 * A known debt entry - an accepted issue that hasn't been fixed.
 */
export const KnownDebtSchema = z.object({
  /** Unique debt entry ID (UUID) */
  id: z.string().uuid(),
  /** Stable ID of the issue (tier 1 fingerprint) */
  stableId: z.string(),
  /** Human-readable title */
  title: z.string(),
  /** Detailed description */
  description: z.string().optional(),
  /** Severity of the debt */
  severity: DebtSeveritySchema,
  /** Category of the debt */
  category: DebtCategorySchema,
  /** Priority for fixing */
  priority: DebtPrioritySchema.default('p3'),
  /** Affected routes */
  affectedRoutes: z.array(z.string()).default([]),
  /** Affected breakpoints */
  affectedBreakpoints: z.array(z.string()).default([]),
  /** When the debt was first identified */
  identifiedAt: z.string().datetime(),
  /** Who identified the debt */
  identifiedBy: z.string().optional(),
  /** Target fix date (ISO 8601) */
  targetFixDate: z.string().datetime().optional(),
  /** Ticket/issue reference */
  ticketRef: z.string().optional(),
  /** Estimated effort (e.g., "1h", "2d", "1w") */
  estimatedEffort: z.string().optional(),
  /** Current status */
  status: z.enum(['open', 'in-progress', 'fixed', 'wont-fix']).default('open'),
  /** When status last changed */
  statusChangedAt: z.string().datetime().optional(),
  /** Notes history */
  notes: z.array(z.object({
    content: z.string(),
    author: z.string(),
    timestamp: z.string().datetime(),
  })).default([]),
  /** Number of runs where this debt was detected */
  detectionCount: z.number().int().nonnegative().default(1),
});
export type KnownDebt = z.infer<typeof KnownDebtSchema>;

/**
 * Summary of known debt by category and severity.
 */
export const DebtSummarySchema = z.object({
  /** Total debt items */
  total: z.number().int().nonnegative(),
  /** Count by severity */
  bySeverity: z.record(DebtSeveritySchema, z.number().int().nonnegative()),
  /** Count by category */
  byCategory: z.record(DebtCategorySchema, z.number().int().nonnegative()),
  /** Count by priority */
  byPriority: z.record(DebtPrioritySchema, z.number().int().nonnegative()),
  /** Count of overdue items (past target fix date) */
  overdueCount: z.number().int().nonnegative(),
});
export type DebtSummary = z.infer<typeof DebtSummarySchema>;

/**
 * Collection of known debt entries.
 */
export const KnownDebtCollectionSchema = z.object({
  /** Schema version for migrations */
  version: z.number().int().positive().default(1),
  /** Last updated timestamp */
  updatedAt: z.string().datetime(),
  /** All debt entries */
  entries: z.array(KnownDebtSchema).default([]),
  /** Summary (computed) */
  summary: DebtSummarySchema.optional(),
});
export type KnownDebtCollection = z.infer<typeof KnownDebtCollectionSchema>;

// =============================================================================
// Quality Gates
// =============================================================================

/**
 * Quality gate condition types.
 */
export const GateConditionTypeSchema = z.enum([
  'max-issues',           // Maximum total issues
  'max-severity',         // Maximum issues of a severity
  'max-category',         // Maximum issues of a category
  'no-regressions',       // No new issues vs baseline
  'axe-must-pass',        // No axe violations
  'contrast-must-pass',   // No contrast failures
  'wcag-level',           // WCAG compliance level (A, AA, AAA)
  'custom',               // Custom condition
]);
export type GateConditionType = z.infer<typeof GateConditionTypeSchema>;

/**
 * A single quality gate condition.
 */
export const GateConditionSchema = z.object({
  /** Condition type */
  type: GateConditionTypeSchema,
  /** Threshold value (interpretation depends on type) */
  threshold: z.union([z.number(), z.string()]),
  /** Severity filter (for max-severity conditions) */
  severity: DebtSeveritySchema.optional(),
  /** Category filter (for max-category conditions) */
  category: DebtCategorySchema.optional(),
  /** Whether to count waived issues */
  includeWaived: z.boolean().default(false),
  /** Whether to count known debt */
  includeKnownDebt: z.boolean().default(false),
  /** Human-readable description */
  description: z.string().optional(),
});
export type GateCondition = z.infer<typeof GateConditionSchema>;

/**
 * Result of evaluating a single gate condition.
 */
export const GateConditionResultSchema = z.object({
  /** The condition that was evaluated */
  condition: GateConditionSchema,
  /** Whether the condition passed */
  passed: z.boolean(),
  /** Actual value observed */
  actualValue: z.union([z.number(), z.string()]),
  /** Threshold value */
  thresholdValue: z.union([z.number(), z.string()]),
  /** Human-readable message */
  message: z.string(),
});
export type GateConditionResult = z.infer<typeof GateConditionResultSchema>;

/**
 * Quality gate configuration by run mode.
 */
export const QualityGateConfigSchema = z.object({
  /** Gate name */
  name: z.string(),
  /** Run modes this gate applies to */
  modes: z.array(z.enum(['smoke', 'review', 'audit'])),
  /** Conditions to evaluate */
  conditions: z.array(GateConditionSchema),
  /** Whether all conditions must pass (AND) or any condition (OR) */
  requireAll: z.boolean().default(true),
  /** Whether this gate can be bypassed with admin override */
  allowBypass: z.boolean().default(false),
});
export type QualityGateConfig = z.infer<typeof QualityGateConfigSchema>;

/**
 * Result of quality gate evaluation.
 */
export const QualityGateResultSchema = z.object({
  /** Gate configuration that was evaluated */
  gate: QualityGateConfigSchema,
  /** Whether the gate passed */
  passed: z.boolean(),
  /** Whether the gate was bypassed */
  bypassed: z.boolean().default(false),
  /** Who bypassed (if bypassed) */
  bypassedBy: z.string().optional(),
  /** Bypass reason (if bypassed) */
  bypassReason: z.string().optional(),
  /** Individual condition results */
  conditionResults: z.array(GateConditionResultSchema),
  /** Summary message */
  summary: z.string(),
  /** Evaluation timestamp */
  evaluatedAt: z.string().datetime(),
  /** Run ID this result is for */
  runId: z.string().uuid().optional(),
});
export type QualityGateResult = z.infer<typeof QualityGateResultSchema>;

/**
 * Collection of quality gate results for a run.
 */
export const QualityGateResultsSchema = z.object({
  /** Run ID */
  runId: z.string().uuid(),
  /** Run mode */
  mode: z.enum(['smoke', 'review', 'audit']),
  /** Overall pass/fail */
  overallPassed: z.boolean(),
  /** All gate results */
  gates: z.array(QualityGateResultSchema),
  /** Summary of failures */
  failureSummary: z.array(z.string()).default([]),
  /** Evaluation timestamp */
  evaluatedAt: z.string().datetime(),
});
export type QualityGateResults = z.infer<typeof QualityGateResultsSchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new waiver.
 */
export function createWaiver(
  stableId: string,
  reason: string,
  createdBy: string,
  scope: WaiverScope,
  options?: {
    expiresAt?: string;
    ticketRef?: string;
    notes?: string;
  }
): Waiver {
  return WaiverSchema.parse({
    id: crypto.randomUUID(),
    stableId,
    reason,
    createdBy,
    createdAt: new Date().toISOString(),
    expiresAt: options?.expiresAt,
    status: 'active',
    scope,
    ticketRef: options?.ticketRef,
    notes: options?.notes,
  });
}

/**
 * Create a new known debt entry.
 */
export function createKnownDebt(
  stableId: string,
  title: string,
  severity: DebtSeverity,
  category: DebtCategory,
  options?: {
    description?: string;
    priority?: DebtPriority;
    affectedRoutes?: string[];
    affectedBreakpoints?: string[];
    identifiedBy?: string;
    targetFixDate?: string;
    ticketRef?: string;
  }
): KnownDebt {
  return KnownDebtSchema.parse({
    id: crypto.randomUUID(),
    stableId,
    title,
    description: options?.description,
    severity,
    category,
    priority: options?.priority || 'p3',
    affectedRoutes: options?.affectedRoutes || [],
    affectedBreakpoints: options?.affectedBreakpoints || [],
    identifiedAt: new Date().toISOString(),
    identifiedBy: options?.identifiedBy,
    targetFixDate: options?.targetFixDate,
    ticketRef: options?.ticketRef,
    status: 'open',
  });
}

/**
 * Create a quality gate condition.
 */
export function createGateCondition(
  type: GateConditionType,
  threshold: number | string,
  options?: {
    severity?: DebtSeverity;
    category?: DebtCategory;
    includeWaived?: boolean;
    includeKnownDebt?: boolean;
    description?: string;
  }
): GateCondition {
  return GateConditionSchema.parse({
    type,
    threshold,
    severity: options?.severity,
    category: options?.category,
    includeWaived: options?.includeWaived ?? false,
    includeKnownDebt: options?.includeKnownDebt ?? false,
    description: options?.description,
  });
}

/**
 * Check if a waiver applies to a given context.
 */
export function waiverApplies(
  waiver: Waiver,
  context: {
    route?: string;
    breakpoint?: string;
    pageType?: string;
    checker?: string;
  }
): boolean {
  // Check if waiver is active
  if (waiver.status !== 'active') {
    return false;
  }

  // Check expiry
  if (waiver.expiresAt && new Date(waiver.expiresAt) < new Date()) {
    return false;
  }

  // Global waivers apply to everything
  if (waiver.scope.isGlobal) {
    return true;
  }

  // Check route scope
  if (waiver.scope.routes.length > 0 && context.route) {
    if (!waiver.scope.routes.some((r) => context.route!.includes(r))) {
      return false;
    }
  }

  // Check breakpoint scope
  if (waiver.scope.breakpoints.length > 0 && context.breakpoint) {
    if (!waiver.scope.breakpoints.includes(context.breakpoint)) {
      return false;
    }
  }

  // Check page type scope
  if (waiver.scope.pageTypes.length > 0 && context.pageType) {
    if (!waiver.scope.pageTypes.includes(context.pageType)) {
      return false;
    }
  }

  // Check checker scope
  if (waiver.scope.checkers.length > 0 && context.checker) {
    if (!waiver.scope.checkers.includes(context.checker)) {
      return false;
    }
  }

  return true;
}

/**
 * Calculate debt summary from collection.
 */
export function calculateDebtSummary(entries: KnownDebt[]): DebtSummary {
  const now = new Date();

  const bySeverity: Record<string, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  const byCategory: Record<string, number> = {};
  const byPriority: Record<string, number> = {
    p0: 0,
    p1: 0,
    p2: 0,
    p3: 0,
    p4: 0,
  };

  let overdueCount = 0;

  for (const entry of entries) {
    if (entry.status === 'fixed' || entry.status === 'wont-fix') {
      continue; // Skip resolved entries
    }

    bySeverity[entry.severity] = (bySeverity[entry.severity] || 0) + 1;
    byCategory[entry.category] = (byCategory[entry.category] || 0) + 1;
    byPriority[entry.priority] = (byPriority[entry.priority] || 0) + 1;

    if (entry.targetFixDate && new Date(entry.targetFixDate) < now) {
      overdueCount++;
    }
  }

  return {
    total: entries.filter((e) => e.status !== 'fixed' && e.status !== 'wont-fix')
      .length,
    bySeverity: bySeverity as Record<DebtSeverity, number>,
    byCategory: byCategory as Record<DebtCategory, number>,
    byPriority: byPriority as Record<DebtPriority, number>,
    overdueCount,
  };
}
