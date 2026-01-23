/**
 * DesignForge Parallel Orchestrator
 *
 * Runs independent tasks in parallel with concurrency limits
 * and deterministic ordering of outputs.
 *
 * @module designforge/lib/orchestration/parallel-orchestrator
 */

import { z } from 'zod';

// =============================================================================
// Types
// =============================================================================

/**
 * Task status during execution.
 */
export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

/**
 * A sortable key for deterministic ordering.
 */
export interface SortKey {
  /** Route/URL path */
  route: string;
  /** Breakpoint name (e.g., 'mobile', 'tablet', 'desktop') */
  breakpoint: string;
  /** Optional secondary sort (e.g., checker name) */
  secondary?: string;
}

/**
 * A parallel task to execute.
 */
export interface ParallelTask<T = unknown> {
  /** Unique task ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Sort key for deterministic ordering */
  sortKey: SortKey;
  /** The async function to execute */
  execute: () => Promise<T>;
  /** Dependencies (task IDs that must complete first) */
  dependencies?: string[];
}

/**
 * Result of a single task execution.
 */
export interface TaskResult<T = unknown> {
  /** Task ID */
  taskId: string;
  /** Task name */
  taskName: string;
  /** Sort key (for ordering) */
  sortKey: SortKey;
  /** Execution status */
  status: TaskStatus;
  /** Result data (if completed) */
  result?: T;
  /** Error message (if failed) */
  error?: string;
  /** Execution duration in milliseconds */
  durationMs: number;
  /** Start timestamp (ISO 8601) */
  startedAt: string;
  /** End timestamp (ISO 8601) */
  endedAt: string;
}

/**
 * Configuration for the parallel orchestrator.
 */
export interface ParallelOrchestratorConfig {
  /** Maximum concurrent tasks (default: 4) */
  maxConcurrency: number;
  /** Timeout per task in milliseconds (default: 60000) */
  taskTimeoutMs: number;
  /** Whether to continue on task failure (default: true) */
  continueOnFailure: boolean;
  /** Whether to skip tasks with failed dependencies (default: true) */
  skipOnDependencyFailure: boolean;
}

/**
 * Default orchestrator configuration.
 */
export const DEFAULT_ORCHESTRATOR_CONFIG: ParallelOrchestratorConfig = {
  maxConcurrency: 4,
  taskTimeoutMs: 60000,
  continueOnFailure: true,
  skipOnDependencyFailure: true,
};

/**
 * Result of a parallel orchestration run.
 */
export interface OrchestratorResult<T = unknown> {
  /** All task results */
  results: TaskResult<T>[];
  /** Total duration in milliseconds */
  totalDurationMs: number;
  /** Number of successful tasks */
  successCount: number;
  /** Number of failed tasks */
  failedCount: number;
  /** Number of skipped tasks */
  skippedCount: number;
  /** Whether all tasks succeeded */
  allSucceeded: boolean;
}

// =============================================================================
// Sort Key Utilities
// =============================================================================

/**
 * Compare two sort keys for deterministic ordering.
 * Sorts by: route → breakpoint → secondary
 */
export function compareSortKeys(a: SortKey, b: SortKey): number {
  // Primary: route (alphabetical)
  const routeCompare = a.route.localeCompare(b.route);
  if (routeCompare !== 0) return routeCompare;

  // Secondary: breakpoint (mobile < tablet < desktop < others alphabetically)
  const breakpointOrder: Record<string, number> = {
    mobile: 0,
    tablet: 1,
    desktop: 2,
  };
  const aBreakpointOrder = breakpointOrder[a.breakpoint.toLowerCase()] ?? 99;
  const bBreakpointOrder = breakpointOrder[b.breakpoint.toLowerCase()] ?? 99;
  if (aBreakpointOrder !== bBreakpointOrder) {
    return aBreakpointOrder - bBreakpointOrder;
  }
  // Fall back to alphabetical for unknown breakpoints
  const breakpointCompare = a.breakpoint.localeCompare(b.breakpoint);
  if (breakpointCompare !== 0) return breakpointCompare;

  // Tertiary: secondary (alphabetical, undefined comes first)
  if (!a.secondary && b.secondary) return -1;
  if (a.secondary && !b.secondary) return 1;
  if (a.secondary && b.secondary) {
    return a.secondary.localeCompare(b.secondary);
  }

  return 0;
}

/**
 * Create a sort key from route and breakpoint.
 */
export function createSortKey(
  route: string,
  breakpoint: string,
  secondary?: string
): SortKey {
  return { route, breakpoint, secondary };
}

// =============================================================================
// Semaphore (Concurrency Limiter)
// =============================================================================

/**
 * A simple semaphore for limiting concurrent operations.
 */
class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }

    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release(): void {
    const next = this.waiting.shift();
    if (next) {
      next();
    } else {
      this.permits++;
    }
  }
}

// =============================================================================
// Task Execution with Timeout
// =============================================================================

/**
 * Execute a task with timeout.
 */
async function executeWithTimeout<T>(
  task: ParallelTask<T>,
  timeoutMs: number
): Promise<{ result?: T; error?: string }> {
  return new Promise((resolve) => {
    let completed = false;

    // Timeout handler
    const timeoutId = setTimeout(() => {
      if (!completed) {
        completed = true;
        resolve({ error: `Task timed out after ${timeoutMs}ms` });
      }
    }, timeoutMs);

    // Execute task
    task
      .execute()
      .then((result) => {
        if (!completed) {
          completed = true;
          clearTimeout(timeoutId);
          resolve({ result });
        }
      })
      .catch((err) => {
        if (!completed) {
          completed = true;
          clearTimeout(timeoutId);
          resolve({ error: err instanceof Error ? err.message : String(err) });
        }
      });
  });
}

// =============================================================================
// Parallel Orchestrator
// =============================================================================

/**
 * Parallel orchestrator for running independent tasks with concurrency limits.
 */
export class ParallelOrchestrator {
  private config: ParallelOrchestratorConfig;

  constructor(config: Partial<ParallelOrchestratorConfig> = {}) {
    this.config = { ...DEFAULT_ORCHESTRATOR_CONFIG, ...config };
  }

  /**
   * Run tasks in parallel with concurrency limits.
   * Results are returned in deterministic order (sorted by sortKey).
   */
  async run<T>(tasks: ParallelTask<T>[]): Promise<OrchestratorResult<T>> {
    const startTime = Date.now();

    if (tasks.length === 0) {
      return {
        results: [],
        totalDurationMs: 0,
        successCount: 0,
        failedCount: 0,
        skippedCount: 0,
        allSucceeded: true,
      };
    }

    const semaphore = new Semaphore(this.config.maxConcurrency);
    const results: Map<string, TaskResult<T>> = new Map();
    const completedTasks: Set<string> = new Set();
    const failedTasks: Set<string> = new Set();

    // Build dependency graph
    const dependencyMap = new Map<string, Set<string>>();
    for (const task of tasks) {
      dependencyMap.set(task.id, new Set(task.dependencies || []));
    }

    // Promise resolvers for dependency waiting
    const taskCompletionResolvers = new Map<string, () => void>();
    const taskCompletionPromises = new Map<string, Promise<void>>();
    for (const task of tasks) {
      let resolver: () => void = () => {};
      const promise = new Promise<void>((resolve) => {
        resolver = resolve;
      });
      taskCompletionResolvers.set(task.id, resolver);
      taskCompletionPromises.set(task.id, promise);
    }

    // Execute a single task
    const executeTask = async (task: ParallelTask<T>): Promise<void> => {
      const taskStart = new Date();

      // Wait for dependencies to complete first
      const deps = dependencyMap.get(task.id) || new Set();
      if (deps.size > 0) {
        const depPromises = Array.from(deps)
          .map((depId) => taskCompletionPromises.get(depId))
          .filter((p): p is Promise<void> => p !== undefined);
        await Promise.all(depPromises);
      }

      // Check dependencies after they complete
      if (this.config.skipOnDependencyFailure) {
        for (const depId of deps) {
          if (failedTasks.has(depId)) {
            // Skip this task due to dependency failure
            const result: TaskResult<T> = {
              taskId: task.id,
              taskName: task.name,
              sortKey: task.sortKey,
              status: 'skipped',
              error: `Skipped due to failed dependency: ${depId}`,
              durationMs: 0,
              startedAt: taskStart.toISOString(),
              endedAt: taskStart.toISOString(),
            };
            results.set(task.id, result);
            // Signal completion
            const resolver = taskCompletionResolvers.get(task.id);
            if (resolver) resolver();
            return;
          }
        }
      }

      await semaphore.acquire();

      try {
        const { result, error } = await executeWithTimeout(
          task,
          this.config.taskTimeoutMs
        );

        const taskEnd = new Date();
        const taskResult: TaskResult<T> = {
          taskId: task.id,
          taskName: task.name,
          sortKey: task.sortKey,
          status: error ? 'failed' : 'completed',
          result: error ? undefined : result,
          error,
          durationMs: taskEnd.getTime() - taskStart.getTime(),
          startedAt: taskStart.toISOString(),
          endedAt: taskEnd.toISOString(),
        };

        results.set(task.id, taskResult);

        if (error) {
          failedTasks.add(task.id);
        } else {
          completedTasks.add(task.id);
        }
      } finally {
        semaphore.release();
        // Signal completion for dependency waiting
        const resolver = taskCompletionResolvers.get(task.id);
        if (resolver) resolver();
      }
    };

    // Run all tasks in parallel (semaphore limits actual concurrency)
    const promises = tasks.map((task) => executeTask(task));

    if (this.config.continueOnFailure) {
      // Wait for all tasks, ignoring individual failures
      await Promise.allSettled(promises);
    } else {
      // Stop on first failure
      await Promise.all(promises);
    }

    // Sort results deterministically by sortKey
    const sortedResults = Array.from(results.values()).sort((a, b) =>
      compareSortKeys(a.sortKey, b.sortKey)
    );

    const totalDurationMs = Date.now() - startTime;
    const successCount = sortedResults.filter(
      (r) => r.status === 'completed'
    ).length;
    const failedCount = sortedResults.filter((r) => r.status === 'failed').length;
    const skippedCount = sortedResults.filter(
      (r) => r.status === 'skipped'
    ).length;

    return {
      results: sortedResults,
      totalDurationMs,
      successCount,
      failedCount,
      skippedCount,
      allSucceeded: failedCount === 0 && skippedCount === 0,
    };
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new parallel orchestrator with configuration.
 */
export function createParallelOrchestrator(
  config?: Partial<ParallelOrchestratorConfig>
): ParallelOrchestrator {
  return new ParallelOrchestrator(config);
}

/**
 * Run tasks in parallel with default configuration.
 */
export async function runParallel<T>(
  tasks: ParallelTask<T>[],
  config?: Partial<ParallelOrchestratorConfig>
): Promise<OrchestratorResult<T>> {
  const orchestrator = createParallelOrchestrator(config);
  return orchestrator.run(tasks);
}

/**
 * Create a task for parallel execution.
 */
export function createTask<T>(
  id: string,
  name: string,
  sortKey: SortKey,
  execute: () => Promise<T>,
  dependencies?: string[]
): ParallelTask<T> {
  return { id, name, sortKey, execute, dependencies };
}

// =============================================================================
// Specialized Task Builders
// =============================================================================

/**
 * Create capture tasks for multiple routes/breakpoints.
 */
export function createCaptureTasks<T>(
  routes: string[],
  breakpoints: string[],
  captureFunction: (route: string, breakpoint: string) => Promise<T>
): ParallelTask<T>[] {
  const tasks: ParallelTask<T>[] = [];

  for (const route of routes) {
    for (const breakpoint of breakpoints) {
      const id = `capture-${route}-${breakpoint}`;
      tasks.push({
        id,
        name: `Capture ${route} @ ${breakpoint}`,
        sortKey: createSortKey(route, breakpoint),
        execute: () => captureFunction(route, breakpoint),
      });
    }
  }

  return tasks;
}

/**
 * Create checker tasks for multiple routes/breakpoints/checkers.
 */
export function createCheckerTasks<T>(
  routes: string[],
  breakpoints: string[],
  checkerNames: string[],
  checkFunction: (
    route: string,
    breakpoint: string,
    checkerName: string
  ) => Promise<T>
): ParallelTask<T>[] {
  const tasks: ParallelTask<T>[] = [];

  for (const route of routes) {
    for (const breakpoint of breakpoints) {
      for (const checkerName of checkerNames) {
        const id = `check-${checkerName}-${route}-${breakpoint}`;
        tasks.push({
          id,
          name: `${checkerName} on ${route} @ ${breakpoint}`,
          sortKey: createSortKey(route, breakpoint, checkerName),
          execute: () => checkFunction(route, breakpoint, checkerName),
        });
      }
    }
  }

  return tasks;
}

/**
 * Create diff tasks for multiple routes/breakpoints.
 */
export function createDiffTasks<T>(
  routes: string[],
  breakpoints: string[],
  diffFunction: (route: string, breakpoint: string) => Promise<T>
): ParallelTask<T>[] {
  const tasks: ParallelTask<T>[] = [];

  for (const route of routes) {
    for (const breakpoint of breakpoints) {
      const id = `diff-${route}-${breakpoint}`;
      tasks.push({
        id,
        name: `Diff ${route} @ ${breakpoint}`,
        sortKey: createSortKey(route, breakpoint, 'diff'),
        execute: () => diffFunction(route, breakpoint),
      });
    }
  }

  return tasks;
}
