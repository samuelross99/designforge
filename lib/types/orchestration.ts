/**
 * DesignForge Orchestration Types
 *
 * Zod schemas for tracking agent runs, tool allowlists,
 * schema validation/repair results, and budget usage.
 *
 * Enhanced for the 9-phase workflow architecture:
 * - Phase 0: Setup
 * - Phase 1: Discovery
 * - Phase 2: Quality
 * - Phase 3: Analysis
 * - Phase 4: Preliminary Recommendations
 * - Phase 5: Research
 * - Phase 6: Enhanced Recommendations
 * - Phase 7: Designer
 * - Phase 8: Wrap-up
 *
 * @module designforge/lib/types/orchestration
 */

import { z } from 'zod';
import type {
  WorkflowPhase,
  SubPhase,
  ApprovalGate,
  PhaseExecutionStatus,
} from './workflow-phases.js';

// =============================================================================
// Agent Run Status
// =============================================================================

/**
 * Status of an agent run or step.
 */
export const AgentRunStatusSchema = z.enum([
  'pending',           // Not yet started
  'running',           // Currently executing
  'success',           // Completed successfully
  'failed',            // Failed with error
  'skipped',           // Skipped (e.g., due to dependency failure)
  'timeout',           // Timed out
  'cancelled',         // Cancelled by user or system
  'awaiting-approval', // Waiting for user approval at gate
  'awaiting-input',    // Waiting for user input (e.g., research mode)
]);
export type AgentRunStatus = z.infer<typeof AgentRunStatusSchema>;

// =============================================================================
// Agent Step Types
// =============================================================================

/**
 * Types of steps in a DesignForge run.
 * Extended to support the 9-phase workflow architecture.
 */
export const AgentStepTypeSchema = z.enum([
  // Original step types
  'capture',            // Screenshot/DOM capture
  'checker',            // Run accessibility/design checkers
  'diff',               // Visual diff comparison
  'ai-analysis',        // AI-powered analysis
  'report',             // Generate report
  'baseline',           // Baseline management
  'autofix',            // Auto-fix suggestions
  'custom',             // Custom step

  // Phase 0: Setup
  'setup-config',       // Project configuration
  'setup-brand',        // Brand guidelines setup
  'setup-goals',        // Goals & audience setup
  'setup-inspirations', // Existing inspirations setup

  // Phase 1: Discovery
  'crawl',              // Link discovery
  'screenshot',         // Screenshot capture

  // Phase 2: Quality
  'quality-functional', // Functional checks
  'quality-a11y',       // Accessibility checks
  'quality-performance', // Performance checks
  'quality-responsive', // Mobile/responsive checks

  // Phase 3: Analysis
  'analysis-design',    // Design critique
  'analysis-copy',      // Copy analysis
  'analysis-ux-flow',   // UX flow analysis
  'analysis-context',   // Site context synthesis
  'analysis-synthesis', // Overall synthesis

  // Phase 4: Preliminary Recommendations
  'prelim-issues',      // Issue identification
  'prelim-global',      // Global recommendations

  // Phase 5: Research
  'research-inspiration', // Smart inspiration discovery
  'research-competitor',  // Competitor analysis

  // Phase 6: Enhanced Recommendations
  'enhanced-sitemap',   // Sitemap recommendations
  'enhanced-design',    // Design recommendations
  'enhanced-copy',      // Copy recommendations
  'enhanced-ux',        // UX recommendations
  'enhanced-other',     // Other recommendations

  // Phase 7: Designer
  'designer-sitemap',   // Sitemap design iteration
  'designer-global',    // Global design iteration
  'designer-page',      // Per-page design iteration
  'designer-review',    // Design review iteration

  // Phase 8: Wrap-up
  'wrapup-report',      // Report generation
  'wrapup-export',      // Export package
  'wrapup-ai-prompt',   // AI implementation prompt

  // Approval gates
  'approval-gate',      // User approval checkpoint
]);
export type AgentStepType = z.infer<typeof AgentStepTypeSchema>;

// =============================================================================
// Agent Step
// =============================================================================

/**
 * A single step in an agent run.
 */
export const AgentStepSchema = z.object({
  /** Unique step ID */
  id: z.string(),
  /** Step type */
  type: AgentStepTypeSchema,
  /** Human-readable step name */
  name: z.string(),
  /** Step description */
  description: z.string().optional(),
  /** Step status */
  status: AgentRunStatusSchema,
  /** Start timestamp (ISO 8601) */
  startedAt: z.string().datetime().optional(),
  /** End timestamp (ISO 8601) */
  endedAt: z.string().datetime().optional(),
  /** Duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Step output/result (arbitrary JSON) */
  output: z.unknown().optional(),
  /** Number of retries attempted */
  retryCount: z.number().int().nonnegative().default(0),
  /** Dependencies (step IDs that must complete first) */
  dependencies: z.array(z.string()).default([]),
});
export type AgentStep = z.infer<typeof AgentStepSchema>;

// =============================================================================
// Agent Run
// =============================================================================

/**
 * A complete agent run tracking multiple steps.
 */
export const AgentRunSchema = z.object({
  /** Unique run ID (UUID) */
  id: z.string().uuid(),
  /** Run name/label */
  name: z.string(),
  /** Run mode (smoke, review, audit) */
  mode: z.enum(['smoke', 'review', 'audit']),
  /** Overall status */
  status: AgentRunStatusSchema,
  /** Start timestamp (ISO 8601) */
  startedAt: z.string().datetime(),
  /** End timestamp (ISO 8601) */
  endedAt: z.string().datetime().optional(),
  /** Total duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Steps in this run */
  steps: z.array(AgentStepSchema),
  /** Target URLs being analyzed */
  targets: z.array(z.string().url()),
  /** Environment (local, staging, production) */
  environment: z.enum(['local', 'staging', 'production']).default('local'),
  /** Configuration snapshot at run start */
  config: z.record(z.string(), z.unknown()).optional(),
  /** Budget usage for this run */
  budget: z.lazy(() => UsageBudgetSchema).optional(),
  /** Metadata (arbitrary key-value pairs) */
  metadata: z.record(z.string(), z.string()).optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

// =============================================================================
// Tool Allowlist
// =============================================================================

/**
 * Permission level for a tool.
 */
export const ToolPermissionSchema = z.enum([
  'allow',       // Tool is allowed
  'deny',        // Tool is explicitly denied
  'prompt',      // Prompt user before using
  'auto-accept', // Auto-accept tool usage (for autofix)
]);
export type ToolPermission = z.infer<typeof ToolPermissionSchema>;

/**
 * Configuration for a single tool.
 */
export const ToolConfigSchema = z.object({
  /** Tool name/identifier */
  name: z.string(),
  /** Permission level */
  permission: ToolPermissionSchema,
  /** Maximum invocations allowed (0 = unlimited) */
  maxInvocations: z.number().int().nonnegative().default(0),
  /** Current invocation count */
  invocationCount: z.number().int().nonnegative().default(0),
  /** Timeout per invocation in milliseconds */
  timeoutMs: z.number().int().positive().default(30000),
  /** Arguments/patterns that are allowed */
  allowedPatterns: z.array(z.string()).optional(),
  /** Arguments/patterns that are denied */
  deniedPatterns: z.array(z.string()).optional(),
});
export type ToolConfig = z.infer<typeof ToolConfigSchema>;

/**
 * Tool allowlist defining what tools an agent can use.
 */
export const ToolAllowlistSchema = z.object({
  /** Default permission for unlisted tools */
  defaultPermission: ToolPermissionSchema.default('prompt'),
  /** Tool-specific configurations */
  tools: z.array(ToolConfigSchema).default([]),
  /** File paths that can be read */
  readPaths: z.array(z.string()).default([]),
  /** File paths that can be written */
  writePaths: z.array(z.string()).default([]),
  /** Commands that can be executed */
  allowedCommands: z.array(z.string()).default([]),
  /** Commands that are denied */
  deniedCommands: z.array(z.string()).default([]),
  /** Whether to allow network requests */
  allowNetwork: z.boolean().default(false),
  /** Allowed network hosts (if allowNetwork is true) */
  allowedHosts: z.array(z.string()).default([]),
});
export type ToolAllowlist = z.infer<typeof ToolAllowlistSchema>;

// =============================================================================
// Schema Repair Result
// =============================================================================

/**
 * Type of schema repair attempted.
 */
export const RepairTypeSchema = z.enum([
  'missing-field',     // Added missing required field
  'type-coercion',     // Coerced value to correct type
  'default-value',     // Applied default value
  'truncation',        // Truncated oversized value
  'sanitization',      // Sanitized invalid characters
  'structure-fix',     // Fixed structural issues (arrays, objects)
  'removal',           // Removed invalid field
  'custom',            // Custom repair logic
]);
export type RepairType = z.infer<typeof RepairTypeSchema>;

/**
 * A single repair action taken.
 */
export const RepairActionSchema = z.object({
  /** Type of repair */
  type: RepairTypeSchema,
  /** JSON path to the repaired field */
  path: z.string(),
  /** Original value (may be undefined) */
  originalValue: z.unknown().optional(),
  /** Repaired value */
  repairedValue: z.unknown(),
  /** Description of the repair */
  description: z.string(),
});
export type RepairAction = z.infer<typeof RepairActionSchema>;

/**
 * Result of schema validation and repair attempt.
 */
export const SchemaRepairResultSchema = z.object({
  /** Whether validation succeeded (with or without repairs) */
  success: z.boolean(),
  /** Whether any repairs were made */
  wasRepaired: z.boolean(),
  /** Original input data */
  originalData: z.unknown(),
  /** Repaired data (if success is true) */
  repairedData: z.unknown().optional(),
  /** List of repairs made */
  repairs: z.array(RepairActionSchema).default([]),
  /** Validation errors (if success is false) */
  errors: z.array(z.object({
    path: z.string(),
    message: z.string(),
    code: z.string().optional(),
  })).default([]),
  /** Number of repair attempts made */
  attemptCount: z.number().int().nonnegative().default(1),
  /** Maximum repair attempts allowed */
  maxAttempts: z.number().int().positive().default(3),
  /** Schema name/identifier */
  schemaName: z.string().optional(),
  /** Timestamp of validation */
  timestamp: z.string().datetime(),
});
export type SchemaRepairResult = z.infer<typeof SchemaRepairResultSchema>;

// =============================================================================
// Usage Budget
// =============================================================================

/**
 * Cost entry for a specific operation.
 */
export const CostEntrySchema = z.object({
  /** Operation type */
  operation: z.string(),
  /** Description */
  description: z.string().optional(),
  /** Cost in USD */
  costUsd: z.number().nonnegative(),
  /** Token count (for LLM operations) */
  tokens: z.object({
    input: z.number().int().nonnegative(),
    output: z.number().int().nonnegative(),
  }).optional(),
  /** Timestamp */
  timestamp: z.string().datetime(),
});
export type CostEntry = z.infer<typeof CostEntrySchema>;

/**
 * Budget usage and cost tracking.
 */
export const UsageBudgetSchema = z.object({
  /** Maximum budget in USD (0 = unlimited/local mode) */
  maxBudgetUsd: z.number().nonnegative().default(0),
  /** Amount spent in USD */
  spentUsd: z.number().nonnegative().default(0),
  /** Remaining budget in USD */
  remainingUsd: z.number().nonnegative().optional(),
  /** Whether budget is unlimited (local Claude Code mode) */
  isUnlimited: z.boolean().default(true),
  /** Individual cost entries */
  entries: z.array(CostEntrySchema).default([]),
  /** Total input tokens used */
  totalInputTokens: z.number().int().nonnegative().default(0),
  /** Total output tokens used */
  totalOutputTokens: z.number().int().nonnegative().default(0),
  /** Warning threshold (percentage of budget) */
  warningThreshold: z.number().min(0).max(1).default(0.8),
  /** Whether warning threshold has been reached */
  warningReached: z.boolean().default(false),
  /** Budget period start */
  periodStart: z.string().datetime().optional(),
  /** Budget period end */
  periodEnd: z.string().datetime().optional(),
});
export type UsageBudget = z.infer<typeof UsageBudgetSchema>;

// =============================================================================
// Orchestration Run Summary
// =============================================================================

/**
 * Summary of a complete orchestration run.
 * Combines agent run with final results.
 */
export const OrchestrationSummarySchema = z.object({
  /** The agent run details */
  run: AgentRunSchema,
  /** Number of issues found */
  issueCount: z.object({
    total: z.number().int().nonnegative(),
    critical: z.number().int().nonnegative(),
    high: z.number().int().nonnegative(),
    medium: z.number().int().nonnegative(),
    low: z.number().int().nonnegative(),
    info: z.number().int().nonnegative(),
  }),
  /** Number of pages analyzed */
  pagesAnalyzed: z.number().int().nonnegative(),
  /** Number of breakpoints tested */
  breakpointsTested: z.number().int().nonnegative(),
  /** Whether the run passed quality gates */
  passedGates: z.boolean(),
  /** Gate failures (if any) */
  gateFailures: z.array(z.string()).default([]),
  /** Report file paths */
  reportPaths: z.object({
    html: z.string().optional(),
    json: z.string().optional(),
    markdown: z.string().optional(),
  }).optional(),
});
export type OrchestrationSummary = z.infer<typeof OrchestrationSummarySchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new agent run with defaults.
 */
export function createAgentRun(
  options: Pick<AgentRun, 'name' | 'mode' | 'targets'> & Partial<AgentRun>
): AgentRun {
  return AgentRunSchema.parse({
    id: crypto.randomUUID(),
    status: 'pending',
    startedAt: new Date().toISOString(),
    steps: [],
    environment: 'local',
    ...options,
  });
}

/**
 * Create a new agent step with defaults.
 */
export function createAgentStep(
  options: Pick<AgentStep, 'type' | 'name'> & Partial<AgentStep>
): AgentStep {
  return AgentStepSchema.parse({
    id: crypto.randomUUID(),
    status: 'pending',
    ...options,
  });
}

/**
 * Create a default tool allowlist.
 */
export function createToolAllowlist(
  overrides?: Partial<ToolAllowlist>
): ToolAllowlist {
  return ToolAllowlistSchema.parse({
    defaultPermission: 'prompt',
    tools: [],
    readPaths: [],
    writePaths: [],
    allowedCommands: [],
    deniedCommands: [],
    allowNetwork: false,
    allowedHosts: [],
    ...overrides,
  });
}

/**
 * Create a schema repair result for successful validation.
 */
export function createSuccessResult(
  data: unknown,
  schemaName?: string
): SchemaRepairResult {
  return SchemaRepairResultSchema.parse({
    success: true,
    wasRepaired: false,
    originalData: data,
    repairedData: data,
    repairs: [],
    errors: [],
    timestamp: new Date().toISOString(),
    schemaName,
  });
}

/**
 * Create a schema repair result for failed validation.
 */
export function createFailureResult(
  data: unknown,
  errors: Array<{ path: string; message: string; code?: string }>,
  schemaName?: string
): SchemaRepairResult {
  return SchemaRepairResultSchema.parse({
    success: false,
    wasRepaired: false,
    originalData: data,
    errors,
    timestamp: new Date().toISOString(),
    schemaName,
  });
}

/**
 * Create a usage budget with defaults.
 */
export function createUsageBudget(
  maxBudgetUsd: number = 0
): UsageBudget {
  return UsageBudgetSchema.parse({
    maxBudgetUsd,
    spentUsd: 0,
    remainingUsd: maxBudgetUsd,
    isUnlimited: maxBudgetUsd === 0,
    entries: [],
    periodStart: new Date().toISOString(),
  });
}

// =============================================================================
// Workflow Phase Tracking (9-Phase Architecture)
// =============================================================================

/**
 * Workflow phase schema (mirrors WorkflowPhase from workflow-phases.ts).
 */
export const WorkflowPhaseIdSchema = z.enum([
  'setup',
  'discovery',
  'quality',
  'analysis',
  'preliminary-recommendations',
  'research',
  'enhanced-recommendations',
  'designer',
  'wrap-up',
]);
export type WorkflowPhaseId = z.infer<typeof WorkflowPhaseIdSchema>;

/**
 * Phase execution status tracking.
 */
export const PhaseExecutionStatusSchema = z.enum([
  'not-started',
  'in-progress',
  'completed',
  'failed',
  'skipped',
  'awaiting-approval',
  'awaiting-input',
  'paused',
]);
export type PhaseExecutionStatusType = z.infer<typeof PhaseExecutionStatusSchema>;

/**
 * Approval gate types in the workflow.
 */
export const ApprovalGateIdSchema = z.enum([
  'after-enhanced-recommendations',
  'after-sitemap',
  'after-designer',
]);
export type ApprovalGateId = z.infer<typeof ApprovalGateIdSchema>;

/**
 * Status of an approval gate.
 */
export const ApprovalGateStatusSchema = z.object({
  /** Gate identifier */
  gateId: ApprovalGateIdSchema,
  /** Whether approval is required */
  required: z.boolean(),
  /** Current status */
  status: z.enum(['pending', 'approved', 'rejected', 'skipped']),
  /** Who approved (if applicable) */
  approvedBy: z.string().optional(),
  /** When it was approved */
  approvedAt: z.string().datetime().optional(),
  /** User feedback/notes */
  feedback: z.string().optional(),
  /** Items that were modified by user before approval */
  modifiedItems: z.array(z.string()).optional(),
});
export type ApprovalGateStatus = z.infer<typeof ApprovalGateStatusSchema>;

/**
 * Phase progress tracking with sub-phases.
 */
export const PhaseProgressTrackingSchema = z.object({
  /** Phase identifier */
  phaseId: WorkflowPhaseIdSchema,
  /** Phase number (0-8) */
  phaseNumber: z.number().int().min(0).max(8),
  /** Human-readable name */
  name: z.string(),
  /** Current status */
  status: PhaseExecutionStatusSchema,
  /** Start timestamp */
  startedAt: z.string().datetime().optional(),
  /** End timestamp */
  endedAt: z.string().datetime().optional(),
  /** Duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Progress percentage (0-100) */
  progress: z.number().min(0).max(100).default(0),
  /** Current status message */
  message: z.string().optional(),
  /** Sub-phase progress */
  subPhases: z.array(z.object({
    id: z.string(),
    name: z.string(),
    status: PhaseExecutionStatusSchema,
    progress: z.number().min(0).max(100).default(0),
    startedAt: z.string().datetime().optional(),
    endedAt: z.string().datetime().optional(),
    durationMs: z.number().int().nonnegative().optional(),
    error: z.string().optional(),
  })).default([]),
  /** Error message if failed */
  error: z.string().optional(),
  /** Whether this phase can run in parallel with others */
  canRunParallel: z.boolean().default(false),
  /** Phases that this depends on */
  dependsOn: z.array(WorkflowPhaseIdSchema).default([]),
  /** Approval gate at end of this phase (if any) */
  approvalGate: ApprovalGateStatusSchema.optional(),
});
export type PhaseProgressTracking = z.infer<typeof PhaseProgressTrackingSchema>;

/**
 * Designer iteration tracking for the iterative design loop.
 */
export const DesignerIterationSchema = z.object({
  /** Iteration number (1-based) */
  iterationNumber: z.number().int().positive(),
  /** Which designer sub-phase this is for */
  subPhase: z.enum(['sitemap', 'global', 'page', 'review']),
  /** Page ID (for page-level iterations) */
  pageId: z.string().optional(),
  /** Status of this iteration */
  status: z.enum(['pending', 'generating', 'reviewing', 'approved', 'needs-revision', 'failed']),
  /** Start timestamp */
  startedAt: z.string().datetime().optional(),
  /** End timestamp */
  endedAt: z.string().datetime().optional(),
  /** Duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Generated design output (reference to artifact) */
  outputArtifact: z.string().optional(),
  /** User feedback for this iteration */
  userFeedback: z.string().optional(),
  /** What the user approved/liked */
  approvedAspects: z.array(z.string()).default([]),
  /** What needs revision */
  revisionNeeded: z.array(z.string()).default([]),
  /** Specific changes requested */
  requestedChanges: z.array(z.string()).default([]),
  /** Learning from this iteration (used for next iteration) */
  learnings: z.object({
    /** What worked well */
    positives: z.array(z.string()).default([]),
    /** What to avoid */
    negatives: z.array(z.string()).default([]),
    /** Specific preferences discovered */
    preferences: z.record(z.string(), z.unknown()).default({}),
  }).optional(),
});
export type DesignerIteration = z.infer<typeof DesignerIterationSchema>;

/**
 * Designer learning context accumulated across iterations.
 */
export const DesignerLearningContextSchema = z.object({
  /** All iterations so far */
  iterations: z.array(DesignerIterationSchema).default([]),
  /** Accumulated preferences from user feedback */
  preferences: z.object({
    /** Preferred styles */
    styles: z.array(z.string()).default([]),
    /** Preferred layouts */
    layouts: z.array(z.string()).default([]),
    /** Preferred colors */
    colors: z.array(z.string()).default([]),
    /** Preferred typography */
    typography: z.array(z.string()).default([]),
    /** Things to avoid */
    avoid: z.array(z.string()).default([]),
    /** General tone/mood */
    tone: z.array(z.string()).default([]),
  }).default({}),
  /** Total iterations across all sub-phases */
  totalIterations: z.number().int().nonnegative().default(0),
  /** Maximum iterations allowed before forcing completion */
  maxIterations: z.number().int().positive().default(10),
  /** Last updated timestamp */
  lastUpdated: z.string().datetime().optional(),
});
export type DesignerLearningContext = z.infer<typeof DesignerLearningContextSchema>;

/**
 * Research phase user input configuration.
 */
export const ResearchInputModeSchema = z.enum([
  'automatic',  // Automatically discover inspirations/competitors
  'manual',     // Wait for user to provide input
  'hybrid',     // Start automatic, allow user refinement
]);
export type ResearchInputMode = z.infer<typeof ResearchInputModeSchema>;

/**
 * Research configuration for Phase 5.
 */
export const ResearchConfigSchema = z.object({
  /** Input mode for inspiration discovery */
  inspirationMode: ResearchInputModeSchema.default('manual'),
  /** Input mode for competitor analysis */
  competitorMode: ResearchInputModeSchema.default('manual'),
  /** User-provided inspiration URLs (for manual/hybrid mode) */
  providedInspirations: z.array(z.string().url()).default([]),
  /** User-provided competitor URLs (for manual/hybrid mode) */
  providedCompetitors: z.array(z.string().url()).default([]),
  /** Maximum inspirations to discover (for automatic mode) */
  maxInspirations: z.number().int().positive().default(5),
  /** Maximum competitors to analyze (for automatic mode) */
  maxCompetitors: z.number().int().positive().default(5),
  /** Industry/niche for competitor discovery */
  industry: z.string().optional(),
  /** Keywords for inspiration search */
  inspirationKeywords: z.array(z.string()).default([]),
});
export type ResearchConfig = z.infer<typeof ResearchConfigSchema>;

/**
 * Complete workflow state tracking.
 */
export const WorkflowStateSchema = z.object({
  /** Current active phase */
  currentPhase: WorkflowPhaseIdSchema,
  /** Current sub-phase (if applicable) */
  currentSubPhase: z.string().optional(),
  /** All phase progress */
  phases: z.array(PhaseProgressTrackingSchema),
  /** Approval gate statuses */
  approvalGates: z.array(ApprovalGateStatusSchema).default([]),
  /** Designer learning context */
  designerContext: DesignerLearningContextSchema.optional(),
  /** Research configuration */
  researchConfig: ResearchConfigSchema.optional(),
  /** Overall workflow status */
  overallStatus: AgentRunStatusSchema,
  /** Overall progress percentage */
  overallProgress: z.number().min(0).max(100).default(0),
  /** Whether parallel execution is enabled */
  parallelExecutionEnabled: z.boolean().default(true),
  /** Phases currently running in parallel */
  parallelPhases: z.array(WorkflowPhaseIdSchema).default([]),
  /** Workflow started timestamp */
  startedAt: z.string().datetime(),
  /** Workflow ended timestamp */
  endedAt: z.string().datetime().optional(),
  /** Total duration */
  totalDurationMs: z.number().int().nonnegative().optional(),
});
export type WorkflowState = z.infer<typeof WorkflowStateSchema>;

// =============================================================================
// Workflow Factory Functions
// =============================================================================

/**
 * Create initial phase progress tracking for all 9 phases.
 */
export function createInitialPhaseProgress(): PhaseProgressTracking[] {
  const phases: Array<{
    id: WorkflowPhaseId;
    number: number;
    name: string;
    dependsOn: WorkflowPhaseId[];
    canRunParallel: boolean;
  }> = [
    { id: 'setup', number: 0, name: 'Setup', dependsOn: [], canRunParallel: false },
    { id: 'discovery', number: 1, name: 'Discovery', dependsOn: ['setup'], canRunParallel: false },
    { id: 'quality', number: 2, name: 'Quality', dependsOn: ['discovery'], canRunParallel: true },
    { id: 'analysis', number: 3, name: 'Analysis', dependsOn: ['discovery'], canRunParallel: true },
    { id: 'preliminary-recommendations', number: 4, name: 'Preliminary Recommendations', dependsOn: ['quality', 'analysis'], canRunParallel: false },
    { id: 'research', number: 5, name: 'Research', dependsOn: ['discovery'], canRunParallel: true },
    { id: 'enhanced-recommendations', number: 6, name: 'Enhanced Recommendations', dependsOn: ['preliminary-recommendations', 'research'], canRunParallel: false },
    { id: 'designer', number: 7, name: 'Designer', dependsOn: ['enhanced-recommendations'], canRunParallel: false },
    { id: 'wrap-up', number: 8, name: 'Wrap-up', dependsOn: ['designer'], canRunParallel: false },
  ];

  return phases.map((phase) => PhaseProgressTrackingSchema.parse({
    phaseId: phase.id,
    phaseNumber: phase.number,
    name: phase.name,
    status: 'not-started',
    progress: 0,
    subPhases: [],
    canRunParallel: phase.canRunParallel,
    dependsOn: phase.dependsOn,
  }));
}

/**
 * Create initial workflow state.
 */
export function createInitialWorkflowState(): WorkflowState {
  return WorkflowStateSchema.parse({
    currentPhase: 'setup',
    phases: createInitialPhaseProgress(),
    approvalGates: [
      { gateId: 'after-enhanced-recommendations', required: true, status: 'pending' },
      { gateId: 'after-sitemap', required: true, status: 'pending' },
      { gateId: 'after-designer', required: true, status: 'pending' },
    ],
    overallStatus: 'pending',
    overallProgress: 0,
    parallelExecutionEnabled: true,
    parallelPhases: [],
    startedAt: new Date().toISOString(),
  });
}

/**
 * Create default research configuration.
 */
export function createDefaultResearchConfig(): ResearchConfig {
  return ResearchConfigSchema.parse({
    inspirationMode: 'manual',
    competitorMode: 'manual',
    providedInspirations: [],
    providedCompetitors: [],
    maxInspirations: 5,
    maxCompetitors: 5,
    inspirationKeywords: [],
  });
}

/**
 * Create initial designer learning context.
 */
export function createInitialDesignerContext(): DesignerLearningContext {
  return DesignerLearningContextSchema.parse({
    iterations: [],
    preferences: {
      styles: [],
      layouts: [],
      colors: [],
      typography: [],
      avoid: [],
      tone: [],
    },
    totalIterations: 0,
    maxIterations: 10,
  });
}
