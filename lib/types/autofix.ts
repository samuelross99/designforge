/**
 * DesignForge Auto-Fix Types
 *
 * Type definitions for auto-fix safety policies and change validation.
 *
 * @module designforge/lib/types/autofix
 */

import { z } from 'zod';

/**
 * File change operation type
 */
export const FileOperationSchema = z.enum(['create', 'modify', 'delete', 'rename']);
export type FileOperation = z.infer<typeof FileOperationSchema>;

/**
 * Single file change in a change set
 */
export const FileChangeSchema = z.object({
  /** File path (relative to repo root) */
  path: z.string().min(1),
  /** Type of operation */
  operation: FileOperationSchema,
  /** Number of lines added (for modify operations) */
  linesAdded: z.number().int().min(0).optional(),
  /** Number of lines removed (for modify operations) */
  linesRemoved: z.number().int().min(0).optional(),
  /** New path (for rename operations) */
  newPath: z.string().min(1).optional(),
  /** Content preview (optional, for logging) */
  preview: z.string().optional(),
});
export type FileChange = z.infer<typeof FileChangeSchema>;

/**
 * Collection of file changes representing a task's modifications
 */
export const ChangeSetSchema = z.object({
  /** Unique identifier for this change set */
  id: z.string().min(1),
  /** Task ID this change set belongs to */
  taskId: z.string().min(1).optional(),
  /** Issue stable ID this change set addresses */
  issueStableId: z.string().optional(),
  /** Description of the change */
  description: z.string().optional(),
  /** List of file changes */
  changes: z.array(FileChangeSchema),
  /** Timestamp when change set was created */
  createdAt: z.string().datetime().optional(),
});
export type ChangeSet = z.infer<typeof ChangeSetSchema>;

/**
 * Path pattern for matching files
 * Supports glob patterns: *, **, ?
 */
export const PathPatternSchema = z.string().min(1);
export type PathPattern = z.infer<typeof PathPatternSchema>;

/**
 * Safety policy configuration for auto-fix operations
 */
export const SafetyPolicySchema = z.object({
  /** Allowed paths (glob patterns) - if empty, all non-blocked paths are allowed */
  allowedPaths: z.array(PathPatternSchema).default([]),

  /** Blocked paths (glob patterns) - takes precedence over allowed paths */
  blockedPaths: z.array(PathPatternSchema).default([]),

  /** Maximum number of files that can be modified per task */
  maxFilesPerTask: z.number().int().min(1).default(10),

  /** Maximum number of lines that can be changed per task */
  maxLinesPerTask: z.number().int().min(1).default(500),

  /** Maximum number of lines that can be changed per file */
  maxLinesPerFile: z.number().int().min(1).default(200),

  /** Require verification step after auto-fix */
  requireVerification: z.boolean().default(true),

  /** Require tests to pass before committing */
  requireTests: z.boolean().default(true),

  /** Require TypeScript compilation to pass */
  requireTypeCheck: z.boolean().default(true),

  /** Allow file creation operations */
  allowCreate: z.boolean().default(true),

  /** Allow file deletion operations */
  allowDelete: z.boolean().default(false),

  /** Allow file rename operations */
  allowRename: z.boolean().default(false),

  /** Custom validation function name (for advanced use) */
  customValidator: z.string().optional(),
});
export type SafetyPolicy = z.infer<typeof SafetyPolicySchema>;

/**
 * Single policy violation
 */
export const PolicyViolationSchema = z.object({
  /** Type of violation */
  type: z.enum([
    'blocked-path',
    'not-in-allowed-paths',
    'max-files-exceeded',
    'max-lines-exceeded',
    'max-lines-per-file-exceeded',
    'operation-not-allowed',
    'custom-validation-failed',
  ]),
  /** Human-readable message */
  message: z.string(),
  /** File path that caused the violation (if applicable) */
  path: z.string().optional(),
  /** Additional details */
  details: z.record(z.string(), z.unknown()).optional(),
});
export type PolicyViolation = z.infer<typeof PolicyViolationSchema>;

/**
 * Result of validating a change set against a policy
 */
export const PolicyValidationResultSchema = z.object({
  /** Whether the change set passes the policy */
  valid: z.boolean(),
  /** List of violations (empty if valid) */
  violations: z.array(PolicyViolationSchema),
  /** Summary statistics */
  summary: z.object({
    totalFiles: z.number().int().min(0),
    totalLinesChanged: z.number().int().min(0),
    blockedFilesCount: z.number().int().min(0),
    operationCounts: z.object({
      create: z.number().int().min(0),
      modify: z.number().int().min(0),
      delete: z.number().int().min(0),
      rename: z.number().int().min(0),
    }),
  }),
});
export type PolicyValidationResult = z.infer<typeof PolicyValidationResultSchema>;

/**
 * Auto-fix task status
 */
export const AutoFixStatusSchema = z.enum([
  'pending',
  'analyzing',
  'planning',
  'applying',
  'verifying',
  'committing',
  'completed',
  'failed',
  'rolled-back',
  'skipped',
]);
export type AutoFixStatus = z.infer<typeof AutoFixStatusSchema>;

/**
 * Auto-fix task representing a single fix operation
 */
export const AutoFixTaskSchema = z.object({
  /** Unique task identifier */
  id: z.string().min(1),
  /** Issue stable ID being fixed */
  issueStableId: z.string(),
  /** Current status */
  status: AutoFixStatusSchema,
  /** Proposed change set */
  changeSet: ChangeSetSchema.optional(),
  /** Policy validation result */
  policyValidation: PolicyValidationResultSchema.optional(),
  /** Verification result after fix */
  verificationPassed: z.boolean().optional(),
  /** Commit hash if committed */
  commitHash: z.string().optional(),
  /** Error message if failed */
  errorMessage: z.string().optional(),
  /** Timing information */
  timing: z.object({
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    durationMs: z.number().int().min(0).optional(),
  }).optional(),
});
export type AutoFixTask = z.infer<typeof AutoFixTaskSchema>;

/**
 * Auto-fix session containing multiple tasks
 */
export const AutoFixSessionSchema = z.object({
  /** Session identifier */
  id: z.string().min(1),
  /** Safety policy for this session */
  policy: SafetyPolicySchema,
  /** Tasks in this session */
  tasks: z.array(AutoFixTaskSchema),
  /** Session timing */
  timing: z.object({
    startedAt: z.string().datetime(),
    completedAt: z.string().datetime().optional(),
  }),
  /** Overall session status */
  status: z.enum(['running', 'completed', 'failed', 'cancelled']),
});
export type AutoFixSession = z.infer<typeof AutoFixSessionSchema>;

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a change set
 */
export function createChangeSet(
  id: string,
  options?: Partial<Omit<ChangeSet, 'id'>>
): ChangeSet {
  return ChangeSetSchema.parse({
    id,
    changes: options?.changes || [],
    createdAt: new Date().toISOString(),
    ...options,
  });
}

/**
 * Create a file change entry
 */
export function createFileChange(
  path: string,
  operation: FileOperation,
  options?: Partial<Omit<FileChange, 'path' | 'operation'>>
): FileChange {
  return FileChangeSchema.parse({
    path,
    operation,
    ...options,
  });
}

/**
 * Create an empty policy validation result
 */
export function createEmptyValidationResult(): PolicyValidationResult {
  return {
    valid: true,
    violations: [],
    summary: {
      totalFiles: 0,
      totalLinesChanged: 0,
      blockedFilesCount: 0,
      operationCounts: {
        create: 0,
        modify: 0,
        delete: 0,
        rename: 0,
      },
    },
  };
}

/**
 * Create an auto-fix task
 */
export function createAutoFixTask(
  id: string,
  issueStableId: string,
  options?: Partial<Omit<AutoFixTask, 'id' | 'issueStableId'>>
): AutoFixTask {
  return AutoFixTaskSchema.parse({
    id,
    issueStableId,
    status: 'pending',
    ...options,
  });
}
