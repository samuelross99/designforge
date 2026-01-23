/**
 * DesignForge Design Auto-Fix Command
 *
 * CLI entry point for running auto-fix operations on detected issues.
 * Defaults to dry-run mode for safety. Requires explicit --enable flag for live edits.
 *
 * @module designforge/lib/commands/design-autofix
 */

import { z } from 'zod';
import {
  FixExecutor,
  FixExecutorOptions,
  FixExecutionResult,
  createFixExecutor,
  createDryRunFixExecutor,
  createLiveFixExecutor,
} from '../autofix/fix-executor';
import {
  createFixVerifier,
  createVerifierFunction,
  TaskCategory,
} from '../autofix/fix-verifier';
import { DEFAULT_SAFETY_POLICY, SafetyPolicyValidator } from '../autofix/safety-policy';
import { createAutoFixTask, AutoFixTask, SafetyPolicy, ChangeSet } from '../types/autofix';
import type { IssueCategory } from '../autofix/atomic-committer';

// ============================================================================
// Types and Schemas
// ============================================================================

/**
 * Options for running the design-autofix command.
 */
export const DesignAutofixOptionsSchema = z.object({
  /** Enable live mode (actually apply changes). Default: false (dry-run) */
  enable: z.boolean().default(false),
  /** Maximum number of tasks to process */
  maxTasks: z.number().int().positive().default(5),
  /** Task category filter */
  category: z.custom<TaskCategory>().optional(),
  /** Issue stable IDs to fix (if not provided, reads from input) */
  issueIds: z.array(z.string()).optional(),
  /** Input file path containing tasks/issues to fix */
  inputPath: z.string().optional(),
  /** Output directory for results */
  outputDir: z.string().default('designforge/qa'),
  /** Skip verification step (dangerous!) */
  skipVerification: z.boolean().default(false),
  /** Custom safety policy */
  policy: z.custom<SafetyPolicy>().optional(),
  /** Verbose logging */
  verbose: z.boolean().default(false),
  /** Show help */
  help: z.boolean().default(false),
});
export type DesignAutofixOptions = z.infer<typeof DesignAutofixOptionsSchema>;

/**
 * Result of running the design-autofix command.
 */
export const DesignAutofixResultSchema = z.object({
  /** Whether the command succeeded */
  success: z.boolean(),
  /** Whether this was a dry run */
  dryRun: z.boolean(),
  /** Number of tasks processed */
  tasksProcessed: z.number().int().min(0),
  /** Number of tasks that succeeded */
  tasksSucceeded: z.number().int().min(0),
  /** Number of tasks that failed */
  tasksFailed: z.number().int().min(0),
  /** Number of tasks skipped */
  tasksSkipped: z.number().int().min(0),
  /** Individual execution results */
  results: z.array(z.custom<FixExecutionResult>()),
  /** Total duration in ms */
  durationMs: z.number().int().min(0),
  /** Any errors encountered */
  errors: z.array(z.string()),
  /** Plan summary (for dry-run) */
  planSummary: z.string().optional(),
});
export type DesignAutofixResult = z.infer<typeof DesignAutofixResultSchema>;

// ============================================================================
// Constants
// ============================================================================

const LIVE_MODE_WARNING = `
╔═══════════════════════════════════════════════════════════════════════════╗
║                           ⚠️  LIVE MODE ENABLED ⚠️                          ║
╠═══════════════════════════════════════════════════════════════════════════╣
║  Auto-fix will MODIFY FILES and CREATE COMMITS in your repository.       ║
║                                                                           ║
║  Changes are verified before commit, but please ensure:                   ║
║  1. You have a clean working tree (no uncommitted changes)                ║
║  2. You are on the correct branch                                         ║
║  3. You have reviewed the plan output from a dry-run first                ║
║                                                                           ║
║  Press Ctrl+C within 5 seconds to abort...                                ║
╚═══════════════════════════════════════════════════════════════════════════╝
`;

const DRY_RUN_NOTICE = `
╔═══════════════════════════════════════════════════════════════════════════╗
║                          DRY-RUN MODE (DEFAULT)                           ║
╠═══════════════════════════════════════════════════════════════════════════╣
║  No files will be modified. This is a simulation only.                    ║
║  Use --enable flag to apply changes for real.                             ║
╚═══════════════════════════════════════════════════════════════════════════╝
`;

// ============================================================================
// Main Command Function
// ============================================================================

/**
 * Run the design-autofix command.
 *
 * @param tasks - Tasks to process
 * @param options - Command options
 * @returns Promise resolving to DesignAutofixResult
 */
export async function runDesignAutofix(
  tasks: AutoFixTask[],
  options: Partial<DesignAutofixOptions> = {}
): Promise<DesignAutofixResult> {
  const startTime = Date.now();
  const errors: string[] = [];
  const results: FixExecutionResult[] = [];

  // Parse and validate options
  const opts = DesignAutofixOptionsSchema.parse(options);
  const dryRun = !opts.enable;

  // Log mode
  const logger = opts.verbose
    ? (msg: string) => console.log(`[AutoFix] ${msg}`)
    : () => {};

  if (dryRun) {
    console.log(DRY_RUN_NOTICE);
  } else {
    console.log(LIVE_MODE_WARNING);
    // Give user time to abort
    await sleep(5000);
  }

  try {
    // Apply task limit
    const tasksToProcess = tasks.slice(0, opts.maxTasks);
    logger(`Processing ${tasksToProcess.length} tasks (max: ${opts.maxTasks})`);

    // Filter by category if specified
    const filteredTasks = opts.category
      ? tasksToProcess.filter((t) => inferCategory(t) === opts.category)
      : tasksToProcess;

    if (filteredTasks.length === 0) {
      console.log('\nNo tasks to process.');
      return {
        success: true,
        dryRun,
        tasksProcessed: 0,
        tasksSucceeded: 0,
        tasksFailed: 0,
        tasksSkipped: tasks.length,
        results: [],
        durationMs: Date.now() - startTime,
        errors,
        planSummary: generatePlanSummary([], dryRun),
      };
    }

    // Create executor
    const executorOptions: FixExecutorOptions = {
      policy: opts.policy || DEFAULT_SAFETY_POLICY,
      logger,
      dryRun,
      skipVerification: opts.skipVerification,
    };

    // Add verifier if not skipping verification
    if (!opts.skipVerification) {
      executorOptions.verifier = createVerifierFunction({ dryRun, logger });
    }

    const executor = dryRun
      ? createDryRunFixExecutor(executorOptions)
      : createLiveFixExecutor(executorOptions);

    // Generate and display plan
    const planSummary = generatePlanSummary(filteredTasks, dryRun);
    console.log('\n' + planSummary);

    if (dryRun) {
      // In dry-run mode, simulate execution but don't actually run
      for (const task of filteredTasks) {
        const category = inferCategory(task);
        const title = `Auto-fix for ${task.issueStableId}`;

        console.log(`\n[DRY RUN] Would execute: ${title}`);
        console.log(`  Category: ${category}`);
        console.log(`  Files: ${task.changeSet?.changes.length || 0}`);

        // Validate policy
        if (task.changeSet) {
          const validator = new SafetyPolicyValidator({
            policy: opts.policy || DEFAULT_SAFETY_POLICY,
          });
          const validation = validator.validate(task.changeSet);

          if (!validation.valid) {
            console.log(`  ⚠️  Policy violations: ${validation.violations.length}`);
            validation.violations.forEach((v) => console.log(`    - ${v.message}`));
          } else {
            console.log(`  ✓ Policy validation passed`);
          }
        }
      }

      return {
        success: true,
        dryRun: true,
        tasksProcessed: filteredTasks.length,
        tasksSucceeded: 0,
        tasksFailed: 0,
        tasksSkipped: tasks.length - filteredTasks.length,
        results: [],
        durationMs: Date.now() - startTime,
        errors,
        planSummary,
      };
    }

    // Live mode - execute tasks
    console.log('\nExecuting auto-fix tasks...');

    for (const task of filteredTasks) {
      const category = inferCategory(task);
      const title = `Auto-fix for ${task.issueStableId}`;

      try {
        const result = await executor.execute(
          task,
          mapCategoryToIssueCategory(category),
          title
        );
        results.push(result);

        if (result.success) {
          console.log(`✓ ${title} - completed`);
        } else {
          console.log(`✗ ${title} - failed: ${result.error}`);
        }

        // Stop on first failure
        if (!result.success) {
          logger('Stopping execution due to failure');
          break;
        }
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        errors.push(`Task ${task.id}: ${errorMsg}`);
        console.error(`✗ ${title} - error: ${errorMsg}`);
        break;
      }
    }

    // Calculate stats
    const succeeded = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    return {
      success: failed === 0,
      dryRun: false,
      tasksProcessed: results.length,
      tasksSucceeded: succeeded,
      tasksFailed: failed,
      tasksSkipped: tasks.length - results.length,
      results,
      durationMs: Date.now() - startTime,
      errors,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    errors.push(errorMsg);

    return {
      success: false,
      dryRun,
      tasksProcessed: 0,
      tasksSucceeded: 0,
      tasksFailed: 0,
      tasksSkipped: tasks.length,
      results,
      durationMs: Date.now() - startTime,
      errors,
    };
  }
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Infer task category from task properties.
 */
function inferCategory(task: AutoFixTask): TaskCategory {
  const stableId = task.issueStableId.toLowerCase();

  if (stableId.includes('a11y') || stableId.includes('accessibility')) return 'accessibility';
  if (stableId.includes('contrast')) return 'contrast';
  if (stableId.includes('touch') || stableId.includes('target')) return 'touch-target';
  if (stableId.includes('heading')) return 'heading-hierarchy';
  if (stableId.includes('seo') || stableId.includes('meta')) return 'seo';
  if (stableId.includes('console') || stableId.includes('error')) return 'console-error';
  if (stableId.includes('visual') || stableId.includes('style')) return 'visual';
  if (stableId.includes('layout')) return 'layout';
  if (stableId.includes('perf') || stableId.includes('lighthouse')) return 'performance';

  return 'general';
}

/**
 * Map task category to issue category for commits.
 */
function mapCategoryToIssueCategory(category: TaskCategory): IssueCategory {
  switch (category) {
    case 'accessibility':
    case 'contrast':
    case 'touch-target':
    case 'heading-hierarchy':
      return 'accessibility';
    case 'seo':
    case 'visual':
      return 'style';
    case 'layout':
      return 'layout';
    case 'performance':
    case 'code-quality':
      return 'performance';
    case 'console-error':
    case 'general':
    default:
      return 'security'; // Fallback - security is closest to "general fix"
  }
}

/**
 * Generate a plan summary for display.
 */
function generatePlanSummary(tasks: AutoFixTask[], dryRun: boolean): string {
  const lines: string[] = [];
  const mode = dryRun ? 'DRY-RUN' : 'LIVE';

  lines.push(`\n══════════════════════════════════════════════════════════════`);
  lines.push(`                    AUTO-FIX PLAN (${mode})                    `);
  lines.push(`══════════════════════════════════════════════════════════════`);

  if (tasks.length === 0) {
    lines.push(`\n  No tasks to process.\n`);
  } else {
    lines.push(`\n  Tasks to process: ${tasks.length}\n`);

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i];
      const category = inferCategory(task);
      const fileCount = task.changeSet?.changes.length || 0;

      lines.push(`  ${i + 1}. [${category.toUpperCase()}] ${task.issueStableId}`);
      lines.push(`     Files: ${fileCount}`);

      if (task.changeSet?.changes) {
        task.changeSet.changes.slice(0, 3).forEach((c) => {
          lines.push(`       - ${c.operation}: ${c.path}`);
        });
        if (task.changeSet.changes.length > 3) {
          lines.push(`       ... and ${task.changeSet.changes.length - 3} more`);
        }
      }
      lines.push('');
    }
  }

  lines.push(`══════════════════════════════════════════════════════════════\n`);

  return lines.join('\n');
}

// ============================================================================
// CLI Entry Point
// ============================================================================

/**
 * Parse CLI arguments into options.
 */
function parseCliArgs(args: string[]): Partial<DesignAutofixOptions> {
  const options: Partial<DesignAutofixOptions> = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--enable':
        options.enable = true;
        break;
      case '--max-tasks':
      case '-m':
        options.maxTasks = parseInt(nextArg, 10);
        i++;
        break;
      case '--category':
      case '-c':
        options.category = nextArg as TaskCategory;
        i++;
        break;
      case '--input':
      case '-i':
        options.inputPath = nextArg;
        i++;
        break;
      case '--output':
      case '-o':
        options.outputDir = nextArg;
        i++;
        break;
      case '--skip-verification':
        options.skipVerification = true;
        break;
      case '--verbose':
      case '-v':
        options.verbose = true;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
    }
  }

  return options;
}

/**
 * Show help message.
 */
function showHelp(): void {
  console.log(`
Design Auto-Fix Command

Automatically applies fixes for detected design/accessibility issues.
DEFAULTS TO DRY-RUN MODE for safety.

Usage: npm run designforge:autofix [options]

Options:
  --enable               Enable live mode (actually modify files and commit)
                         WITHOUT THIS FLAG, NO CHANGES ARE MADE
  -m, --max-tasks <n>    Maximum number of tasks to process (default: 5)
  -c, --category <cat>   Filter tasks by category:
                         accessibility, contrast, touch-target, heading-hierarchy,
                         seo, console-error, visual, layout, performance, general
  -i, --input <path>     Path to JSON file containing tasks to fix
  -o, --output <dir>     Output directory for results (default: designforge/qa)
  --skip-verification    Skip verification step (DANGEROUS!)
  -v, --verbose          Enable verbose logging
  -h, --help             Show this help message

Examples:
  # Dry run - see what would be changed (RECOMMENDED FIRST)
  npm run designforge:autofix

  # Live mode - actually apply fixes
  npm run designforge:autofix -- --enable

  # Fix only accessibility issues
  npm run designforge:autofix -- --enable --category accessibility

  # Process up to 10 tasks
  npm run designforge:autofix -- --enable --max-tasks 10

Safety:
  - By default, NO changes are made (dry-run mode)
  - The --enable flag is REQUIRED to make actual changes
  - Changes are validated against safety policy before applying
  - Verification tests run before committing
  - Rollback occurs automatically on verification failure
`);
}

/**
 * CLI main function.
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const options = parseCliArgs(args);

  if (options.help) {
    showHelp();
    return;
  }

  console.log('DesignForge Auto-Fix');
  console.log('====================');

  // For now, create sample tasks (in real usage, these would come from input file or detection)
  // This is a placeholder for demonstration
  const tasks: AutoFixTask[] = [];

  // If input path provided, load tasks from file
  if (options.inputPath) {
    try {
      const fs = await import('fs');
      const content = fs.readFileSync(options.inputPath, 'utf-8');
      const data = JSON.parse(content);
      if (Array.isArray(data)) {
        tasks.push(...data);
      } else if (data.tasks && Array.isArray(data.tasks)) {
        tasks.push(...data.tasks);
      }
    } catch (error) {
      console.error(`Failed to load tasks from ${options.inputPath}:`, error);
      process.exit(1);
    }
  }

  if (tasks.length === 0 && !options.inputPath) {
    console.log('\nNo tasks provided. Use --input <path> to specify a tasks file.');
    console.log('Or run design-review first to detect issues.\n');
    showHelp();
    return;
  }

  const result = await runDesignAutofix(tasks, options);

  // Print summary
  console.log('\n════════════════════════════════════════════════════════════');
  console.log('                      EXECUTION SUMMARY                      ');
  console.log('════════════════════════════════════════════════════════════');
  console.log(`  Mode: ${result.dryRun ? 'DRY-RUN' : 'LIVE'}`);
  console.log(`  Tasks processed: ${result.tasksProcessed}`);
  console.log(`  Succeeded: ${result.tasksSucceeded}`);
  console.log(`  Failed: ${result.tasksFailed}`);
  console.log(`  Skipped: ${result.tasksSkipped}`);
  console.log(`  Duration: ${result.durationMs}ms`);

  if (result.errors.length > 0) {
    console.log('\nErrors:');
    result.errors.forEach((err) => console.log(`  - ${err}`));
  }

  console.log('════════════════════════════════════════════════════════════\n');

  if (!result.success) {
    process.exit(1);
  }
}

// ============================================================================
// Additional Exports (for testing)
// ============================================================================

export {
  LIVE_MODE_WARNING,
  DRY_RUN_NOTICE,
  parseCliArgs,
  showHelp,
  generatePlanSummary,
  inferCategory,
  mapCategoryToIssueCategory,
};
