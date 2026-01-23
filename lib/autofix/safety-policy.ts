/**
 * DesignForge Auto-Fix Safety Policy
 *
 * Validates change sets against safety policies to prevent dangerous auto-fix operations.
 *
 * @module designforge/lib/autofix/safety-policy
 */

import {
  SafetyPolicy,
  SafetyPolicySchema,
  ChangeSet,
  FileChange,
  PolicyValidationResult,
  PolicyViolation,
  createEmptyValidationResult,
} from '../types/autofix';

// ============================================================================
// Default Blocked Paths
// ============================================================================

/**
 * Paths that are blocked by default for safety
 */
export const DEFAULT_BLOCKED_PATHS: string[] = [
  // Package managers and lockfiles
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lockb',
  'composer.lock',
  'Gemfile.lock',
  'Cargo.lock',
  'poetry.lock',
  'Pipfile.lock',
  'go.sum',

  // Node modules and dependencies
  'node_modules/**',
  'vendor/**',
  '.pnpm/**',

  // Build outputs and generated files
  'dist/**',
  'build/**',
  'out/**',
  '.next/**',
  '.nuxt/**',
  '.output/**',
  '.vercel/**',
  '.netlify/**',
  'coverage/**',

  // Secrets and credentials
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '*.crt',
  '*.p12',
  '*.pfx',
  'credentials.json',
  'secrets.json',
  'secrets.yaml',
  'secrets.yml',
  '.secrets/**',
  '.credentials/**',

  // Git internals
  '.git/**',

  // IDE and editor configs (usually personalized)
  '.idea/**',
  '.vscode/**',
  '*.code-workspace',

  // OS files
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',

  // Generated assets
  '*.min.js',
  '*.min.css',
  '*.bundle.js',
  '*.chunk.js',
  'sourcemaps/**',
  '*.map',

  // Binary files
  '*.exe',
  '*.dll',
  '*.so',
  '*.dylib',
  '*.bin',

  // Database files
  '*.db',
  '*.sqlite',
  '*.sqlite3',

  // Archive files
  '*.zip',
  '*.tar',
  '*.tar.gz',
  '*.tgz',
  '*.rar',
  '*.7z',

  // Image assets (usually not code)
  'public/images/**',
  'public/assets/**',
  'static/images/**',
  'assets/images/**',
];

/**
 * Default safety policy with safe defaults
 */
export const DEFAULT_SAFETY_POLICY: SafetyPolicy = SafetyPolicySchema.parse({
  allowedPaths: [],
  blockedPaths: DEFAULT_BLOCKED_PATHS,
  maxFilesPerTask: 10,
  maxLinesPerTask: 500,
  maxLinesPerFile: 200,
  requireVerification: true,
  requireTests: true,
  requireTypeCheck: true,
  allowCreate: true,
  allowDelete: false,
  allowRename: false,
});

/**
 * Strict safety policy for production environments
 */
export const STRICT_SAFETY_POLICY: SafetyPolicy = SafetyPolicySchema.parse({
  allowedPaths: [],
  blockedPaths: DEFAULT_BLOCKED_PATHS,
  maxFilesPerTask: 3,
  maxLinesPerTask: 100,
  maxLinesPerFile: 50,
  requireVerification: true,
  requireTests: true,
  requireTypeCheck: true,
  allowCreate: false,
  allowDelete: false,
  allowRename: false,
});

/**
 * Permissive safety policy for development (use with caution)
 */
export const PERMISSIVE_SAFETY_POLICY: SafetyPolicy = SafetyPolicySchema.parse({
  allowedPaths: [],
  blockedPaths: [
    // Still block the most dangerous paths
    'node_modules/**',
    '.git/**',
    '.env',
    '.env.*',
    '*.pem',
    '*.key',
    'package-lock.json',
    'yarn.lock',
    'pnpm-lock.yaml',
  ],
  maxFilesPerTask: 25,
  maxLinesPerTask: 1000,
  maxLinesPerFile: 500,
  requireVerification: true,
  requireTests: false,
  requireTypeCheck: true,
  allowCreate: true,
  allowDelete: true,
  allowRename: true,
});

// ============================================================================
// Glob Pattern Matching
// ============================================================================

/**
 * Convert a glob pattern to a regular expression
 */
export function globToRegex(pattern: string): RegExp {
  // Escape regex special characters except glob chars
  const regexStr = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    // Convert ** to match any path (including slashes)
    .replace(/\*\*/g, '{{GLOBSTAR}}')
    // Convert * to match anything except slashes
    .replace(/\*/g, '[^/]*')
    // Convert ? to match single character except slash
    .replace(/\?/g, '[^/]')
    // Restore globstar
    .replace(/{{GLOBSTAR}}/g, '.*');

  // Anchor at start and end
  return new RegExp(`^${regexStr}$`);
}

/**
 * Check if a path matches a glob pattern
 */
export function matchesPattern(path: string, pattern: string): boolean {
  // Normalize path separators
  const normalizedPath = path.replace(/\\/g, '/');
  const normalizedPattern = pattern.replace(/\\/g, '/');

  const regex = globToRegex(normalizedPattern);
  return regex.test(normalizedPath);
}

/**
 * Check if a path matches any pattern in a list
 */
export function matchesAnyPattern(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) => matchesPattern(path, pattern));
}

// ============================================================================
// Policy Validation
// ============================================================================

/**
 * Validate a single file change against a policy
 */
export function validateFileChange(
  change: FileChange,
  policy: SafetyPolicy
): PolicyViolation[] {
  const violations: PolicyViolation[] = [];
  const normalizedPath = change.path.replace(/\\/g, '/');

  // Check blocked paths (highest priority)
  if (matchesAnyPattern(normalizedPath, policy.blockedPaths)) {
    violations.push({
      type: 'blocked-path',
      message: `Path "${normalizedPath}" is blocked by safety policy`,
      path: normalizedPath,
      details: {
        matchedPattern: policy.blockedPaths.find((p) =>
          matchesPattern(normalizedPath, p)
        ),
      },
    });
  }

  // Check allowed paths (if specified)
  if (
    policy.allowedPaths.length > 0 &&
    !matchesAnyPattern(normalizedPath, policy.allowedPaths)
  ) {
    violations.push({
      type: 'not-in-allowed-paths',
      message: `Path "${normalizedPath}" is not in the allowed paths list`,
      path: normalizedPath,
    });
  }

  // Check operation permissions
  if (change.operation === 'create' && !policy.allowCreate) {
    violations.push({
      type: 'operation-not-allowed',
      message: `Create operations are not allowed by safety policy`,
      path: normalizedPath,
      details: { operation: 'create' },
    });
  }

  if (change.operation === 'delete' && !policy.allowDelete) {
    violations.push({
      type: 'operation-not-allowed',
      message: `Delete operations are not allowed by safety policy`,
      path: normalizedPath,
      details: { operation: 'delete' },
    });
  }

  if (change.operation === 'rename' && !policy.allowRename) {
    violations.push({
      type: 'operation-not-allowed',
      message: `Rename operations are not allowed by safety policy`,
      path: normalizedPath,
      details: { operation: 'rename' },
    });
  }

  // Check per-file line limits
  const linesChanged = (change.linesAdded || 0) + (change.linesRemoved || 0);
  if (linesChanged > policy.maxLinesPerFile) {
    violations.push({
      type: 'max-lines-per-file-exceeded',
      message: `File "${normalizedPath}" has ${linesChanged} lines changed, exceeds limit of ${policy.maxLinesPerFile}`,
      path: normalizedPath,
      details: {
        linesChanged,
        limit: policy.maxLinesPerFile,
      },
    });
  }

  return violations;
}

/**
 * Validate a complete change set against a policy
 */
export function validateChangeSet(
  changeSet: ChangeSet,
  policy: SafetyPolicy
): PolicyValidationResult {
  const result = createEmptyValidationResult();
  const violations: PolicyViolation[] = [];

  // Calculate summary statistics
  let totalLinesChanged = 0;
  let blockedFilesCount = 0;
  const operationCounts = {
    create: 0,
    modify: 0,
    delete: 0,
    rename: 0,
  };

  for (const change of changeSet.changes) {
    // Count operations
    operationCounts[change.operation]++;

    // Count lines
    const linesChanged = (change.linesAdded || 0) + (change.linesRemoved || 0);
    totalLinesChanged += linesChanged;

    // Check if blocked
    const normalizedPath = change.path.replace(/\\/g, '/');
    if (matchesAnyPattern(normalizedPath, policy.blockedPaths)) {
      blockedFilesCount++;
    }

    // Validate individual file
    const fileViolations = validateFileChange(change, policy);
    violations.push(...fileViolations);
  }

  result.summary = {
    totalFiles: changeSet.changes.length,
    totalLinesChanged,
    blockedFilesCount,
    operationCounts,
  };

  // Check total files limit
  if (changeSet.changes.length > policy.maxFilesPerTask) {
    violations.push({
      type: 'max-files-exceeded',
      message: `Change set has ${changeSet.changes.length} files, exceeds limit of ${policy.maxFilesPerTask}`,
      details: {
        fileCount: changeSet.changes.length,
        limit: policy.maxFilesPerTask,
      },
    });
  }

  // Check total lines limit
  if (totalLinesChanged > policy.maxLinesPerTask) {
    violations.push({
      type: 'max-lines-exceeded',
      message: `Change set has ${totalLinesChanged} lines changed, exceeds limit of ${policy.maxLinesPerTask}`,
      details: {
        linesChanged: totalLinesChanged,
        limit: policy.maxLinesPerTask,
      },
    });
  }

  result.violations = violations;
  result.valid = violations.length === 0;

  return result;
}

// ============================================================================
// SafetyPolicyValidator Class
// ============================================================================

/**
 * Options for SafetyPolicyValidator
 */
export interface SafetyPolicyValidatorOptions {
  /** Base policy to use */
  policy?: SafetyPolicy;
  /** Additional blocked paths to merge with policy */
  additionalBlockedPaths?: string[];
  /** Additional allowed paths to merge with policy */
  additionalAllowedPaths?: string[];
  /** Custom validation function */
  customValidator?: (changeSet: ChangeSet) => PolicyViolation[];
}

/**
 * SafetyPolicyValidator class for validating change sets
 */
export class SafetyPolicyValidator {
  private readonly policy: SafetyPolicy;
  private readonly customValidator?: (changeSet: ChangeSet) => PolicyViolation[];

  constructor(options: SafetyPolicyValidatorOptions = {}) {
    // Start with provided policy or default
    const basePolicy = options.policy || DEFAULT_SAFETY_POLICY;

    // Merge additional paths
    const blockedPaths = [
      ...basePolicy.blockedPaths,
      ...(options.additionalBlockedPaths || []),
    ];
    const allowedPaths = [
      ...basePolicy.allowedPaths,
      ...(options.additionalAllowedPaths || []),
    ];

    this.policy = {
      ...basePolicy,
      blockedPaths,
      allowedPaths,
    };

    this.customValidator = options.customValidator;
  }

  /**
   * Get the current policy
   */
  getPolicy(): SafetyPolicy {
    return { ...this.policy };
  }

  /**
   * Validate a change set
   */
  validate(changeSet: ChangeSet): PolicyValidationResult {
    const result = validateChangeSet(changeSet, this.policy);

    // Run custom validator if provided
    if (this.customValidator) {
      try {
        const customViolations = this.customValidator(changeSet);
        result.violations.push(...customViolations);
        result.valid = result.violations.length === 0;
      } catch (error) {
        result.violations.push({
          type: 'custom-validation-failed',
          message: `Custom validation failed: ${error instanceof Error ? error.message : String(error)}`,
        });
        result.valid = false;
      }
    }

    return result;
  }

  /**
   * Check if a single path is allowed
   */
  isPathAllowed(path: string): boolean {
    const normalizedPath = path.replace(/\\/g, '/');

    // Check blocked paths first
    if (matchesAnyPattern(normalizedPath, this.policy.blockedPaths)) {
      return false;
    }

    // If allowed paths are specified, check if path matches
    if (this.policy.allowedPaths.length > 0) {
      return matchesAnyPattern(normalizedPath, this.policy.allowedPaths);
    }

    // No allowed paths specified, so all non-blocked paths are allowed
    return true;
  }

  /**
   * Check if an operation is allowed
   */
  isOperationAllowed(operation: 'create' | 'modify' | 'delete' | 'rename'): boolean {
    switch (operation) {
      case 'create':
        return this.policy.allowCreate;
      case 'modify':
        return true; // Modify is always allowed
      case 'delete':
        return this.policy.allowDelete;
      case 'rename':
        return this.policy.allowRename;
      default:
        return false;
    }
  }

  /**
   * Get blocked paths
   */
  getBlockedPaths(): string[] {
    return [...this.policy.blockedPaths];
  }

  /**
   * Get allowed paths
   */
  getAllowedPaths(): string[] {
    return [...this.policy.allowedPaths];
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create a SafetyPolicyValidator with default settings
 */
export function createSafetyPolicyValidator(
  options?: SafetyPolicyValidatorOptions
): SafetyPolicyValidator {
  return new SafetyPolicyValidator(options);
}

/**
 * Create a strict SafetyPolicyValidator
 */
export function createStrictValidator(
  additionalBlockedPaths?: string[]
): SafetyPolicyValidator {
  return new SafetyPolicyValidator({
    policy: STRICT_SAFETY_POLICY,
    additionalBlockedPaths,
  });
}

/**
 * Create a permissive SafetyPolicyValidator
 */
export function createPermissiveValidator(
  additionalBlockedPaths?: string[]
): SafetyPolicyValidator {
  return new SafetyPolicyValidator({
    policy: PERMISSIVE_SAFETY_POLICY,
    additionalBlockedPaths,
  });
}

/**
 * Quick validation of a change set against the default policy
 */
export function quickValidate(changeSet: ChangeSet): PolicyValidationResult {
  return validateChangeSet(changeSet, DEFAULT_SAFETY_POLICY);
}

/**
 * Check if a path would be blocked by the default policy
 */
export function isBlockedPath(path: string): boolean {
  return matchesAnyPattern(path.replace(/\\/g, '/'), DEFAULT_BLOCKED_PATHS);
}
