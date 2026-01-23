/**
 * DesignForge Atomic Committer
 *
 * Implements atomic commits (one task = one commit) with templated commit messages.
 * Supports dry-run mode to preview git commands without mutating the repository.
 *
 * @module designforge/lib/autofix/atomic-committer
 */

import { z } from 'zod';
import {
  AutoFixTask,
  ChangeSet,
  FileChange,
} from '../types/autofix';

// ============================================================================
// Types and Schemas
// ============================================================================

/**
 * Issue category for commit message categorization
 */
export type IssueCategory =
  | 'accessibility'
  | 'performance'
  | 'security'
  | 'style'
  | 'layout'
  | 'responsive'
  | 'contrast'
  | 'typography'
  | 'spacing'
  | 'animation'
  | 'interaction'
  | 'semantic'
  | 'seo'
  | 'best-practices'
  | 'other';

/**
 * Commit message configuration
 */
export const CommitMessageConfigSchema = z.object({
  /** Issue category (e.g., accessibility, performance) */
  category: z.string(),
  /** Short title of the issue */
  title: z.string(),
  /** Stable ID of the issue */
  stableId: z.string(),
  /** Optional description */
  description: z.string().optional(),
  /** Files changed */
  files: z.array(z.string()).default([]),
  /** Co-author attribution */
  coAuthor: z.string().default('Claude <noreply@anthropic.com>'),
  /** Include file list in commit body */
  includeFileList: z.boolean().default(true),
  /** Maximum length for commit title */
  maxTitleLength: z.number().int().min(20).default(72),
});
export type CommitMessageConfig = z.infer<typeof CommitMessageConfigSchema>;

/**
 * Git command to execute
 */
export const GitCommandSchema = z.object({
  /** Command type */
  type: z.enum(['add', 'commit', 'reset', 'status', 'diff']),
  /** Full command string */
  command: z.string(),
  /** Arguments */
  args: z.array(z.string()),
  /** Human-readable description */
  description: z.string(),
});
export type GitCommand = z.infer<typeof GitCommandSchema>;

/**
 * Commit plan returned by atomic committer
 */
export const CommitPlanSchema = z.object({
  /** Task being committed */
  taskId: z.string(),
  /** Issue stable ID */
  issueStableId: z.string(),
  /** Generated commit message */
  commitMessage: z.string(),
  /** List of git commands to execute */
  commands: z.array(GitCommandSchema),
  /** Files to be staged */
  filesToStage: z.array(z.string()),
  /** Whether this is a dry run */
  dryRun: z.boolean(),
  /** Timestamp of plan creation */
  createdAt: z.string().datetime(),
});
export type CommitPlan = z.infer<typeof CommitPlanSchema>;

/**
 * Result of executing a commit
 */
export const CommitResultSchema = z.object({
  /** Whether commit was successful */
  success: z.boolean(),
  /** Commit hash if successful */
  commitHash: z.string().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Commands that were executed */
  executedCommands: z.array(GitCommandSchema),
  /** Was this a dry run */
  dryRun: z.boolean(),
  /** Timing */
  durationMs: z.number().int().min(0).optional(),
});
export type CommitResult = z.infer<typeof CommitResultSchema>;

/**
 * Options for AtomicCommitter
 */
export interface AtomicCommitterOptions {
  /** Dry run mode - don't actually execute git commands */
  dryRun?: boolean;
  /** Custom git command executor */
  gitExecutor?: (command: string, args: string[]) => Promise<{ stdout: string; stderr: string; exitCode: number }>;
  /** Logger function */
  logger?: (message: string) => void;
  /** Co-author for commit attribution */
  coAuthor?: string;
  /** Include file list in commit body */
  includeFileList?: boolean;
}

// ============================================================================
// Commit Message Generation
// ============================================================================

/**
 * Generate a commit message from config
 * Accepts a partial config and applies defaults via schema parsing
 */
export function generateCommitMessage(configInput: Partial<CommitMessageConfig> & { category: string; title: string; stableId: string }): string {
  // Parse through schema to apply defaults
  const config = CommitMessageConfigSchema.parse(configInput);
  const { category, title, stableId, description, files, coAuthor, includeFileList, maxTitleLength } = config;

  // Build subject line: category(stableId): title
  let subject = `fix(${category}): ${title}`;

  // Truncate if too long
  if (subject.length > maxTitleLength) {
    subject = subject.substring(0, maxTitleLength - 3) + '...';
  }

  // Build body
  const bodyParts: string[] = [];

  // Add description if provided
  if (description) {
    bodyParts.push(description);
  }

  // Add stable ID reference
  bodyParts.push(`Issue: ${stableId}`);

  // Add file list if enabled and files exist
  if (includeFileList && files.length > 0) {
    bodyParts.push('');
    bodyParts.push('Files changed:');
    files.forEach((file) => {
      bodyParts.push(`  - ${file}`);
    });
  }

  // Add co-author
  bodyParts.push('');
  bodyParts.push(`Co-Authored-By: ${coAuthor}`);

  // Combine subject and body
  return `${subject}\n\n${bodyParts.join('\n')}`;
}

/**
 * Generate commit message from a task
 */
export function generateCommitMessageFromTask(
  task: AutoFixTask,
  category: IssueCategory,
  title: string,
  options?: Partial<CommitMessageConfig>
): string {
  const files = task.changeSet?.changes.map((c) => c.path) || [];

  const config = CommitMessageConfigSchema.parse({
    category,
    title,
    stableId: task.issueStableId,
    files,
    ...options,
  });

  return generateCommitMessage(config);
}

// ============================================================================
// Git Command Generation
// ============================================================================

/**
 * Generate git add commands for files
 */
export function generateAddCommands(files: string[]): GitCommand[] {
  if (files.length === 0) {
    return [];
  }

  // Group files into batches to avoid command line length limits
  const batchSize = 50;
  const commands: GitCommand[] = [];

  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize);
    commands.push({
      type: 'add',
      command: `git add ${batch.map((f) => `"${f}"`).join(' ')}`,
      args: ['add', ...batch],
      description: `Stage ${batch.length} file(s)`,
    });
  }

  return commands;
}

/**
 * Generate git commit command
 */
export function generateCommitCommand(message: string): GitCommand {
  return {
    type: 'commit',
    command: `git commit -m "${message.split('\n')[0]}..."`,
    args: ['commit', '-m', message],
    description: 'Create commit with generated message',
  };
}

/**
 * Generate git reset command for staging area
 */
export function generateResetCommand(files?: string[]): GitCommand {
  if (files && files.length > 0) {
    return {
      type: 'reset',
      command: `git reset HEAD ${files.map((f) => `"${f}"`).join(' ')}`,
      args: ['reset', 'HEAD', ...files],
      description: `Unstage ${files.length} file(s)`,
    };
  }

  return {
    type: 'reset',
    command: 'git reset HEAD',
    args: ['reset', 'HEAD'],
    description: 'Unstage all files',
  };
}

/**
 * Generate git status command
 */
export function generateStatusCommand(): GitCommand {
  return {
    type: 'status',
    command: 'git status --short',
    args: ['status', '--short'],
    description: 'Check repository status',
  };
}

/**
 * Generate git diff command
 */
export function generateDiffCommand(staged: boolean = true): GitCommand {
  const args = staged ? ['diff', '--cached', '--stat'] : ['diff', '--stat'];
  return {
    type: 'diff',
    command: staged ? 'git diff --cached --stat' : 'git diff --stat',
    args,
    description: staged ? 'Show staged changes' : 'Show unstaged changes',
  };
}

// ============================================================================
// AtomicCommitter Class
// ============================================================================

/**
 * Default git executor (stub that returns simulated output)
 */
const defaultGitExecutor = async (
  _command: string,
  _args: string[]
): Promise<{ stdout: string; stderr: string; exitCode: number }> => {
  // In real implementation, this would execute git commands
  // For dry-run and testing, return simulated output
  return { stdout: '', stderr: '', exitCode: 0 };
};

/**
 * Default logger
 */
const defaultLogger = (message: string): void => {
  console.log(`[AtomicCommitter] ${message}`);
};

/**
 * AtomicCommitter class for managing atomic commits
 */
export class AtomicCommitter {
  private readonly dryRun: boolean;
  private readonly gitExecutor: (command: string, args: string[]) => Promise<{ stdout: string; stderr: string; exitCode: number }>;
  private readonly logger: (message: string) => void;
  private readonly coAuthor: string;
  private readonly includeFileList: boolean;

  constructor(options: AtomicCommitterOptions = {}) {
    this.dryRun = options.dryRun ?? true; // Default to dry-run for safety
    this.gitExecutor = options.gitExecutor ?? defaultGitExecutor;
    this.logger = options.logger ?? defaultLogger;
    this.coAuthor = options.coAuthor ?? 'Claude <noreply@anthropic.com>';
    this.includeFileList = options.includeFileList ?? true;
  }

  /**
   * Create a commit plan for a task
   */
  createPlan(
    task: AutoFixTask,
    category: IssueCategory,
    title: string,
    options?: Partial<CommitMessageConfig>
  ): CommitPlan {
    const files = task.changeSet?.changes.map((c) => c.path) || [];
    const commitMessage = generateCommitMessageFromTask(task, category, title, {
      coAuthor: this.coAuthor,
      includeFileList: this.includeFileList,
      ...options,
    });

    const commands: GitCommand[] = [
      generateStatusCommand(),
      ...generateAddCommands(files),
      generateDiffCommand(true),
      generateCommitCommand(commitMessage),
    ];

    return CommitPlanSchema.parse({
      taskId: task.id,
      issueStableId: task.issueStableId,
      commitMessage,
      commands,
      filesToStage: files,
      dryRun: this.dryRun,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Create a commit plan from a change set
   */
  createPlanFromChangeSet(
    changeSet: ChangeSet,
    category: IssueCategory,
    title: string,
    stableId: string,
    options?: Partial<CommitMessageConfig>
  ): CommitPlan {
    const files = changeSet.changes.map((c) => c.path);
    const commitMessage = generateCommitMessage({
      category,
      title,
      stableId,
      files,
      coAuthor: this.coAuthor,
      includeFileList: this.includeFileList,
      ...options,
    });

    const commands: GitCommand[] = [
      generateStatusCommand(),
      ...generateAddCommands(files),
      generateDiffCommand(true),
      generateCommitCommand(commitMessage),
    ];

    return CommitPlanSchema.parse({
      taskId: changeSet.id,
      issueStableId: stableId,
      commitMessage,
      commands,
      filesToStage: files,
      dryRun: this.dryRun,
      createdAt: new Date().toISOString(),
    });
  }

  /**
   * Print a commit plan (for dry-run mode)
   */
  printPlan(plan: CommitPlan): string {
    const lines: string[] = [
      '═══════════════════════════════════════════════════════════════════════════════',
      `COMMIT PLAN ${plan.dryRun ? '(DRY RUN)' : ''}`,
      '═══════════════════════════════════════════════════════════════════════════════',
      '',
      `Task ID: ${plan.taskId}`,
      `Issue:   ${plan.issueStableId}`,
      `Created: ${plan.createdAt}`,
      '',
      '───────────────────────────────────────────────────────────────────────────────',
      'FILES TO STAGE:',
      '───────────────────────────────────────────────────────────────────────────────',
    ];

    if (plan.filesToStage.length === 0) {
      lines.push('  (no files)');
    } else {
      plan.filesToStage.forEach((file) => {
        lines.push(`  - ${file}`);
      });
    }

    lines.push('');
    lines.push('───────────────────────────────────────────────────────────────────────────────');
    lines.push('GIT COMMANDS:');
    lines.push('───────────────────────────────────────────────────────────────────────────────');

    plan.commands.forEach((cmd, i) => {
      lines.push(`  ${i + 1}. [${cmd.type.toUpperCase()}] ${cmd.description}`);
      lines.push(`     $ ${cmd.command}`);
    });

    lines.push('');
    lines.push('───────────────────────────────────────────────────────────────────────────────');
    lines.push('COMMIT MESSAGE:');
    lines.push('───────────────────────────────────────────────────────────────────────────────');
    plan.commitMessage.split('\n').forEach((line) => {
      lines.push(`  ${line}`);
    });

    lines.push('');
    lines.push('═══════════════════════════════════════════════════════════════════════════════');

    return lines.join('\n');
  }

  /**
   * Execute a commit plan
   * In dry-run mode, prints the plan without executing
   */
  async execute(plan: CommitPlan): Promise<CommitResult> {
    const startTime = Date.now();
    const executedCommands: GitCommand[] = [];

    if (plan.dryRun || this.dryRun) {
      // Dry run - just print the plan
      const planOutput = this.printPlan(plan);
      this.logger(planOutput);

      return CommitResultSchema.parse({
        success: true,
        executedCommands: plan.commands,
        dryRun: true,
        durationMs: Date.now() - startTime,
      });
    }

    try {
      // Execute each command
      for (const cmd of plan.commands) {
        this.logger(`Executing: ${cmd.command}`);
        const result = await this.gitExecutor(cmd.args[0], cmd.args.slice(1));
        executedCommands.push(cmd);

        if (result.exitCode !== 0) {
          throw new Error(`Git command failed: ${cmd.command}\n${result.stderr}`);
        }

        // For commit command, extract commit hash from output
        if (cmd.type === 'commit') {
          const hashMatch = result.stdout.match(/\[[\w-]+\s+([a-f0-9]+)\]/);
          if (hashMatch) {
            return CommitResultSchema.parse({
              success: true,
              commitHash: hashMatch[1],
              executedCommands,
              dryRun: false,
              durationMs: Date.now() - startTime,
            });
          }
        }
      }

      return CommitResultSchema.parse({
        success: true,
        executedCommands,
        dryRun: false,
        durationMs: Date.now() - startTime,
      });
    } catch (error) {
      return CommitResultSchema.parse({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        executedCommands,
        dryRun: false,
        durationMs: Date.now() - startTime,
      });
    }
  }

  /**
   * Commit a task atomically
   */
  async commitTask(
    task: AutoFixTask,
    category: IssueCategory,
    title: string,
    options?: Partial<CommitMessageConfig>
  ): Promise<CommitResult> {
    const plan = this.createPlan(task, category, title, options);
    return this.execute(plan);
  }

  /**
   * Commit a change set atomically
   */
  async commitChangeSet(
    changeSet: ChangeSet,
    category: IssueCategory,
    title: string,
    stableId: string,
    options?: Partial<CommitMessageConfig>
  ): Promise<CommitResult> {
    const plan = this.createPlanFromChangeSet(changeSet, category, title, stableId, options);
    return this.execute(plan);
  }

  /**
   * Check if in dry-run mode
   */
  isDryRun(): boolean {
    return this.dryRun;
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Create an AtomicCommitter in dry-run mode
 */
export function createDryRunCommitter(options?: Omit<AtomicCommitterOptions, 'dryRun'>): AtomicCommitter {
  return new AtomicCommitter({ ...options, dryRun: true });
}

/**
 * Create an AtomicCommitter for actual commits
 */
export function createCommitter(options?: Omit<AtomicCommitterOptions, 'dryRun'>): AtomicCommitter {
  return new AtomicCommitter({ ...options, dryRun: false });
}

/**
 * Generate a commit message for an issue
 */
export function generateIssueCommitMessage(
  category: IssueCategory,
  title: string,
  stableId: string,
  files?: string[]
): string {
  return generateCommitMessage({
    category,
    title,
    stableId,
    files: files || [],
    coAuthor: 'Claude <noreply@anthropic.com>',
    includeFileList: true,
    maxTitleLength: 72,
  });
}
