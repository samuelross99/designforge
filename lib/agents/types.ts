/**
 * DesignForge Agent Types
 *
 * Defines structured input/output contracts for each agent step.
 * These schemas ensure consistent data flow between agents and
 * validate that agent outputs conform to expected structures.
 *
 * @module designforge/lib/agents/types
 */

import { z } from 'zod';

// =============================================================================
// Common Types
// =============================================================================

/**
 * Severity levels for detected issues.
 */
export const SeveritySchema = z.enum(['critical', 'high', 'medium', 'low', 'info']);
export type Severity = z.infer<typeof SeveritySchema>;

/**
 * Issue categories.
 */
export const IssueCategorySchema = z.enum([
  'accessibility',
  'visual',
  'performance',
  'seo',
  'ux',
  'code-quality',
  'security',
  'content',
  'other',
]);
export type IssueCategory = z.infer<typeof IssueCategorySchema>;

/**
 * Bounding box for element locations.
 */
export const BoundingBoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;

/**
 * Evidence reference (screenshot, snippet, etc).
 */
export const EvidenceRefSchema = z.object({
  type: z.enum(['screenshot', 'dom-snippet', 'code-snippet', 'console-log', 'network-request']),
  path: z.string().optional(),
  content: z.string().optional(),
  description: z.string().optional(),
});
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

// =============================================================================
// Vision Critique Agent Types
// =============================================================================

/**
 * Input for VisionCritique agent.
 */
export const VisionCritiqueInputSchema = z.object({
  /** URL of the page being analyzed */
  url: z.string().url(),
  /** Breakpoint being analyzed */
  breakpoint: z.enum(['mobile', 'tablet', 'desktop']),
  /** Path to the screenshot */
  screenshotPath: z.string(),
  /** Path to DOM snapshot (optional) */
  domSnapshotPath: z.string().optional(),
  /** Page type classification */
  pageType: z.string().optional(),
  /** Previous analysis to compare against (for regression detection) */
  previousAnalysis: z.unknown().optional(),
  /** Focus areas for analysis */
  focusAreas: z.array(z.string()).optional(),
});
export type VisionCritiqueInput = z.infer<typeof VisionCritiqueInputSchema>;

/**
 * Single issue detected by VisionCritique agent.
 */
export const VisionCritiqueIssueSchema = z.object({
  /** Unique identifier for this issue type */
  ruleId: z.string(),
  /** Human-readable title */
  title: z.string(),
  /** Detailed description of the issue */
  description: z.string(),
  /** Severity level */
  severity: SeveritySchema,
  /** Issue category */
  category: IssueCategorySchema,
  /** Affected element selector (if applicable) */
  selector: z.string().optional(),
  /** Bounding box of affected area */
  bounds: BoundingBoxSchema.optional(),
  /** WCAG criterion (for accessibility issues) */
  wcagCriterion: z.string().optional(),
  /** Suggested fix */
  suggestion: z.string().optional(),
  /** Evidence supporting this finding */
  evidence: z.array(EvidenceRefSchema).optional(),
  /** Confidence score (0-1) */
  confidence: z.number().min(0).max(1).optional(),
});
export type VisionCritiqueIssue = z.infer<typeof VisionCritiqueIssueSchema>;

/**
 * Output from VisionCritique agent.
 */
export const VisionCritiqueOutputSchema = z.object({
  /** URL analyzed */
  url: z.string(),
  /** Breakpoint analyzed */
  breakpoint: z.string(),
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),
  /** Detected issues */
  issues: z.array(VisionCritiqueIssueSchema),
  /** Overall assessment summary */
  summary: z.string(),
  /** Quality score (0-100) */
  qualityScore: z.number().min(0).max(100).optional(),
  /** Positive observations */
  strengths: z.array(z.string()).optional(),
  /** Processing metadata */
  metadata: z
    .object({
      processingTimeMs: z.number().optional(),
      modelUsed: z.string().optional(),
      screenshotHash: z.string().optional(),
    })
    .optional(),
});
export type VisionCritiqueOutput = z.infer<typeof VisionCritiqueOutputSchema>;

// =============================================================================
// Synthesis Agent Types
// =============================================================================

/**
 * Input for Synthesis agent.
 */
export const SynthesisInputSchema = z.object({
  /** All vision critique results to synthesize */
  visionCritiqueResults: z.array(VisionCritiqueOutputSchema),
  /** Deterministic checker results */
  checkerResults: z.array(z.unknown()).optional(),
  /** Baseline comparison results */
  baselineComparison: z.unknown().optional(),
  /** Code awareness findings */
  codeAwarenessFindings: z.array(z.unknown()).optional(),
  /** Existing accepted issues to filter out */
  acceptedIssues: z.array(z.string()).optional(),
  /** Active waivers */
  waivers: z.array(z.unknown()).optional(),
});
export type SynthesisInput = z.infer<typeof SynthesisInputSchema>;

/**
 * Synthesized issue with deduplication and prioritization.
 */
export const SynthesizedIssueSchema = z.object({
  /** Stable ID for tracking across runs */
  stableId: z.string(),
  /** Issue title */
  title: z.string(),
  /** Consolidated description */
  description: z.string(),
  /** Final severity after synthesis */
  severity: SeveritySchema,
  /** Issue category */
  category: IssueCategorySchema,
  /** Priority score (higher = more urgent) */
  priorityScore: z.number(),
  /** Status classification */
  status: z.enum(['new', 'regression', 'known', 'resolved']),
  /** All affected URLs */
  affectedUrls: z.array(z.string()),
  /** All affected breakpoints */
  affectedBreakpoints: z.array(z.string()),
  /** Original source issues that were deduplicated */
  sourceIssues: z
    .array(
      z.object({
        source: z.enum(['vision-critique', 'checker', 'baseline', 'code-awareness']),
        id: z.string(),
      })
    )
    .optional(),
  /** Code context if available */
  codeContext: z
    .object({
      file: z.string(),
      line: z.number().optional(),
      component: z.string().optional(),
    })
    .optional(),
  /** Suggested remediation */
  remediation: z.string().optional(),
  /** Estimated fix effort */
  fixEffort: z.enum(['trivial', 'minor', 'moderate', 'major']).optional(),
  /** Can be auto-fixed */
  autoFixable: z.boolean().optional(),
});
export type SynthesizedIssue = z.infer<typeof SynthesizedIssueSchema>;

/**
 * Output from Synthesis agent.
 */
export const SynthesisOutputSchema = z.object({
  /** Timestamp of synthesis */
  timestamp: z.string().datetime(),
  /** All synthesized issues, sorted by priority */
  issues: z.array(SynthesizedIssueSchema),
  /** Summary statistics */
  summary: z.object({
    totalIssues: z.number(),
    bySeverity: z.record(z.string(), z.number()),
    byCategory: z.record(z.string(), z.number()),
    byStatus: z.record(z.string(), z.number()),
    regressionCount: z.number(),
    autoFixableCount: z.number(),
  }),
  /** Executive summary for reports */
  executiveSummary: z.string(),
  /** Recommendations prioritized list */
  topRecommendations: z.array(z.string()).optional(),
  /** Processing metadata */
  metadata: z
    .object({
      processingTimeMs: z.number().optional(),
      inputSourceCount: z.number().optional(),
      deduplicationRate: z.number().optional(),
    })
    .optional(),
});
export type SynthesisOutput = z.infer<typeof SynthesisOutputSchema>;

// =============================================================================
// Planning Agent Types
// =============================================================================

/**
 * Input for Planning agent.
 */
export const PlanningInputSchema = z.object({
  /** Synthesized issues to plan fixes for */
  synthesisOutput: SynthesisOutputSchema,
  /** Project context */
  projectContext: z
    .object({
      /** Project root path */
      rootPath: z.string(),
      /** Framework (e.g., 'nextjs', 'react', 'vue') */
      framework: z.string().optional(),
      /** Styling approach (e.g., 'tailwind', 'css-modules', 'styled-components') */
      styling: z.string().optional(),
      /** Component library in use */
      componentLibrary: z.string().optional(),
    })
    .optional(),
  /** Maximum number of tasks to plan */
  maxTasks: z.number().optional(),
  /** Focus on specific issue categories */
  focusCategories: z.array(IssueCategorySchema).optional(),
  /** Only plan auto-fixable issues */
  autoFixOnly: z.boolean().optional(),
});
export type PlanningInput = z.infer<typeof PlanningInputSchema>;

/**
 * Single implementation task.
 */
export const ImplementationTaskSchema = z.object({
  /** Task ID */
  id: z.string(),
  /** Human-readable title */
  title: z.string(),
  /** Detailed description of what to do */
  description: z.string(),
  /** Issue stableIds this task addresses */
  addressesIssues: z.array(z.string()),
  /** Task priority */
  priority: z.number(),
  /** Estimated effort */
  effort: z.enum(['trivial', 'minor', 'moderate', 'major']),
  /** Files likely to be modified */
  affectedFiles: z.array(z.string()),
  /** Step-by-step implementation guide */
  implementationSteps: z.array(z.string()),
  /** Acceptance criteria */
  acceptanceCriteria: z.array(z.string()),
  /** Verification tests to run */
  verificationTests: z.array(
    z.object({
      type: z.enum(['axe', 'contrast', 'touch-target', 'visual-diff', 'console-clean', 'custom']),
      selector: z.string().optional(),
      threshold: z.number().optional(),
      description: z.string(),
    })
  ),
  /** Whether this can be auto-fixed */
  autoFixable: z.boolean(),
  /** Dependencies on other tasks */
  dependsOn: z.array(z.string()).optional(),
});
export type ImplementationTask = z.infer<typeof ImplementationTaskSchema>;

/**
 * Output from Planning agent.
 */
export const PlanningOutputSchema = z.object({
  /** Timestamp of plan generation */
  timestamp: z.string().datetime(),
  /** All implementation tasks */
  tasks: z.array(ImplementationTaskSchema),
  /** Summary of the plan */
  summary: z.object({
    totalTasks: z.number(),
    byEffort: z.record(z.string(), z.number()),
    autoFixableTasks: z.number(),
    totalIssuesAddressed: z.number(),
  }),
  /** Recommended execution order */
  executionOrder: z.array(z.string()),
  /** Issues that could not be planned */
  unplannedIssues: z
    .array(
      z.object({
        stableId: z.string(),
        reason: z.string(),
      })
    )
    .optional(),
  /** Processing metadata */
  metadata: z
    .object({
      processingTimeMs: z.number().optional(),
      inputIssueCount: z.number().optional(),
    })
    .optional(),
});
export type PlanningOutput = z.infer<typeof PlanningOutputSchema>;

// =============================================================================
// AutoFix Agent Types
// =============================================================================

/**
 * Input for AutoFix agent.
 */
export const AutoFixInputSchema = z.object({
  /** Task to execute */
  task: ImplementationTaskSchema,
  /** Project root path */
  projectRoot: z.string(),
  /** Whether to actually apply changes (false = dry run) */
  applyChanges: z.boolean(),
  /** Safety policy constraints */
  safetyPolicy: z
    .object({
      allowedPaths: z.array(z.string()).optional(),
      blockedPaths: z.array(z.string()).optional(),
      maxFilesPerTask: z.number().optional(),
      maxLinesPerTask: z.number().optional(),
      requireVerification: z.boolean().optional(),
    })
    .optional(),
});
export type AutoFixInput = z.infer<typeof AutoFixInputSchema>;

/**
 * Single file change made by AutoFix.
 */
export const FileChangeSchema = z.object({
  /** File path (relative to project root) */
  path: z.string(),
  /** Type of change */
  changeType: z.enum(['create', 'modify', 'delete']),
  /** Original content (for modify/delete) */
  originalContent: z.string().optional(),
  /** New content (for create/modify) */
  newContent: z.string().optional(),
  /** Line-level diff summary */
  diffSummary: z
    .object({
      linesAdded: z.number(),
      linesRemoved: z.number(),
      linesChanged: z.number(),
    })
    .optional(),
});
export type FileChange = z.infer<typeof FileChangeSchema>;

/**
 * Output from AutoFix agent.
 */
export const AutoFixOutputSchema = z.object({
  /** Task ID that was executed */
  taskId: z.string(),
  /** Timestamp of execution */
  timestamp: z.string().datetime(),
  /** Whether changes were applied */
  changesApplied: z.boolean(),
  /** Result status */
  status: z.enum(['success', 'partial', 'failed', 'skipped', 'dry-run']),
  /** Files that were changed */
  changes: z.array(FileChangeSchema),
  /** Verification results */
  verificationResults: z
    .array(
      z.object({
        testType: z.string(),
        passed: z.boolean(),
        details: z.string().optional(),
      })
    )
    .optional(),
  /** Commit hash if changes were committed */
  commitHash: z.string().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Warnings encountered */
  warnings: z.array(z.string()).optional(),
  /** Processing metadata */
  metadata: z
    .object({
      processingTimeMs: z.number().optional(),
      filesExamined: z.number().optional(),
      checkpointId: z.string().optional(),
    })
    .optional(),
});
export type AutoFixOutput = z.infer<typeof AutoFixOutputSchema>;

// =============================================================================
// Prompt Template Types
// =============================================================================

/**
 * Template variable for prompt substitution.
 */
export const TemplateVariableSchema = z.object({
  /** Variable name (e.g., {{url}}) */
  name: z.string(),
  /** Description of what this variable represents */
  description: z.string(),
  /** Whether this variable is required */
  required: z.boolean(),
  /** Default value if not provided */
  defaultValue: z.string().optional(),
});
export type TemplateVariable = z.infer<typeof TemplateVariableSchema>;

/**
 * Prompt template metadata.
 */
export const PromptTemplateMetadataSchema = z.object({
  /** Template identifier */
  id: z.string(),
  /** Agent role this template is for */
  role: z.string(),
  /** Template version */
  version: z.string(),
  /** Description of the template's purpose */
  description: z.string(),
  /** Variables used in the template */
  variables: z.array(TemplateVariableSchema),
  /** Expected output schema name */
  outputSchema: z.string(),
});
export type PromptTemplateMetadata = z.infer<typeof PromptTemplateMetadataSchema>;

// =============================================================================
// Validation Helpers
// =============================================================================

/**
 * Validate VisionCritique input.
 */
export function validateVisionCritiqueInput(input: unknown): VisionCritiqueInput {
  return VisionCritiqueInputSchema.parse(input);
}

/**
 * Validate VisionCritique output.
 */
export function validateVisionCritiqueOutput(output: unknown): VisionCritiqueOutput {
  return VisionCritiqueOutputSchema.parse(output);
}

/**
 * Validate Synthesis input.
 */
export function validateSynthesisInput(input: unknown): SynthesisInput {
  return SynthesisInputSchema.parse(input);
}

/**
 * Validate Synthesis output.
 */
export function validateSynthesisOutput(output: unknown): SynthesisOutput {
  return SynthesisOutputSchema.parse(output);
}

/**
 * Validate Planning input.
 */
export function validatePlanningInput(input: unknown): PlanningInput {
  return PlanningInputSchema.parse(input);
}

/**
 * Validate Planning output.
 */
export function validatePlanningOutput(output: unknown): PlanningOutput {
  return PlanningOutputSchema.parse(output);
}

/**
 * Validate AutoFix input.
 */
export function validateAutoFixInput(input: unknown): AutoFixInput {
  return AutoFixInputSchema.parse(input);
}

/**
 * Validate AutoFix output.
 */
export function validateAutoFixOutput(output: unknown): AutoFixOutput {
  return AutoFixOutputSchema.parse(output);
}
