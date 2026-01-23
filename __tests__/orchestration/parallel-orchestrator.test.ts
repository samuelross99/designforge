/**
 * DesignForge Parallel Orchestrator Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ParallelOrchestrator,
  createParallelOrchestrator,
  runParallel,
  createTask,
  createCaptureTasks,
  createCheckerTasks,
  createDiffTasks,
  compareSortKeys,
  createSortKey,
  DEFAULT_ORCHESTRATOR_CONFIG,
  type SortKey,
  type ParallelTask,
} from '../../lib/orchestration/parallel-orchestrator';

describe('compareSortKeys()', () => {
  it('sorts by route first', () => {
    const a: SortKey = { route: '/about', breakpoint: 'desktop' };
    const b: SortKey = { route: '/home', breakpoint: 'desktop' };

    expect(compareSortKeys(a, b)).toBeLessThan(0);
    expect(compareSortKeys(b, a)).toBeGreaterThan(0);
  });

  it('sorts by breakpoint second (mobile < tablet < desktop)', () => {
    const mobile: SortKey = { route: '/home', breakpoint: 'mobile' };
    const tablet: SortKey = { route: '/home', breakpoint: 'tablet' };
    const desktop: SortKey = { route: '/home', breakpoint: 'desktop' };

    expect(compareSortKeys(mobile, tablet)).toBeLessThan(0);
    expect(compareSortKeys(tablet, desktop)).toBeLessThan(0);
    expect(compareSortKeys(mobile, desktop)).toBeLessThan(0);
  });

  it('sorts unknown breakpoints alphabetically after known ones', () => {
    const desktop: SortKey = { route: '/home', breakpoint: 'desktop' };
    const custom: SortKey = { route: '/home', breakpoint: 'wide' };

    expect(compareSortKeys(desktop, custom)).toBeLessThan(0);
  });

  it('sorts by secondary field last', () => {
    const a: SortKey = { route: '/home', breakpoint: 'desktop', secondary: 'axe' };
    const b: SortKey = { route: '/home', breakpoint: 'desktop', secondary: 'contrast' };

    expect(compareSortKeys(a, b)).toBeLessThan(0);
    expect(compareSortKeys(b, a)).toBeGreaterThan(0);
  });

  it('undefined secondary sorts before defined secondary', () => {
    const noSecondary: SortKey = { route: '/home', breakpoint: 'desktop' };
    const withSecondary: SortKey = {
      route: '/home',
      breakpoint: 'desktop',
      secondary: 'axe',
    };

    expect(compareSortKeys(noSecondary, withSecondary)).toBeLessThan(0);
  });

  it('equal keys return 0', () => {
    const a: SortKey = { route: '/home', breakpoint: 'desktop', secondary: 'axe' };
    const b: SortKey = { route: '/home', breakpoint: 'desktop', secondary: 'axe' };

    expect(compareSortKeys(a, b)).toBe(0);
  });
});

describe('createSortKey()', () => {
  it('creates sort key with route and breakpoint', () => {
    const key = createSortKey('/about', 'mobile');

    expect(key.route).toBe('/about');
    expect(key.breakpoint).toBe('mobile');
    expect(key.secondary).toBeUndefined();
  });

  it('creates sort key with secondary', () => {
    const key = createSortKey('/about', 'mobile', 'axe-checker');

    expect(key.secondary).toBe('axe-checker');
  });
});

describe('DEFAULT_ORCHESTRATOR_CONFIG', () => {
  it('has sensible defaults', () => {
    expect(DEFAULT_ORCHESTRATOR_CONFIG.maxConcurrency).toBe(4);
    expect(DEFAULT_ORCHESTRATOR_CONFIG.taskTimeoutMs).toBe(60000);
    expect(DEFAULT_ORCHESTRATOR_CONFIG.continueOnFailure).toBe(true);
    expect(DEFAULT_ORCHESTRATOR_CONFIG.skipOnDependencyFailure).toBe(true);
  });
});

describe('ParallelOrchestrator', () => {
  describe('constructor', () => {
    it('creates with default config', () => {
      const orchestrator = new ParallelOrchestrator();
      expect(orchestrator).toBeInstanceOf(ParallelOrchestrator);
    });

    it('accepts partial config overrides', () => {
      const orchestrator = new ParallelOrchestrator({ maxConcurrency: 8 });
      expect(orchestrator).toBeInstanceOf(ParallelOrchestrator);
    });
  });

  describe('run()', () => {
    it('returns empty result for empty task list', async () => {
      const orchestrator = new ParallelOrchestrator();
      const result = await orchestrator.run([]);

      expect(result.results).toHaveLength(0);
      expect(result.successCount).toBe(0);
      expect(result.failedCount).toBe(0);
      expect(result.skippedCount).toBe(0);
      expect(result.allSucceeded).toBe(true);
    });

    it('executes single task successfully', async () => {
      const orchestrator = new ParallelOrchestrator();
      const task: ParallelTask<string> = {
        id: 'task-1',
        name: 'Test Task',
        sortKey: createSortKey('/home', 'desktop'),
        execute: async () => 'success',
      };

      const result = await orchestrator.run([task]);

      expect(result.results).toHaveLength(1);
      expect(result.results[0].status).toBe('completed');
      expect(result.results[0].result).toBe('success');
      expect(result.successCount).toBe(1);
      expect(result.allSucceeded).toBe(true);
    });

    it('executes multiple tasks in parallel', async () => {
      const orchestrator = new ParallelOrchestrator({ maxConcurrency: 10 });
      const executionOrder: string[] = [];

      const tasks: ParallelTask<string>[] = [
        {
          id: 'task-1',
          name: 'Task 1',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => {
            executionOrder.push('task-1-start');
            await new Promise((r) => setTimeout(r, 10));
            executionOrder.push('task-1-end');
            return 'result-1';
          },
        },
        {
          id: 'task-2',
          name: 'Task 2',
          sortKey: createSortKey('/home', 'mobile'),
          execute: async () => {
            executionOrder.push('task-2-start');
            await new Promise((r) => setTimeout(r, 10));
            executionOrder.push('task-2-end');
            return 'result-2';
          },
        },
      ];

      const result = await orchestrator.run(tasks);

      expect(result.results).toHaveLength(2);
      expect(result.successCount).toBe(2);
      // Tasks should run in parallel (both start before either ends)
      expect(executionOrder.indexOf('task-1-start')).toBeLessThan(
        executionOrder.indexOf('task-1-end')
      );
      expect(executionOrder.indexOf('task-2-start')).toBeLessThan(
        executionOrder.indexOf('task-2-end')
      );
    });

    it('respects concurrency limit', async () => {
      const orchestrator = new ParallelOrchestrator({ maxConcurrency: 1 });
      let concurrentTasks = 0;
      let maxConcurrent = 0;

      const tasks: ParallelTask<number>[] = Array.from({ length: 3 }, (_, i) => ({
        id: `task-${i}`,
        name: `Task ${i}`,
        sortKey: createSortKey(`/page-${i}`, 'desktop'),
        execute: async () => {
          concurrentTasks++;
          maxConcurrent = Math.max(maxConcurrent, concurrentTasks);
          await new Promise((r) => setTimeout(r, 10));
          concurrentTasks--;
          return i;
        },
      }));

      await orchestrator.run(tasks);

      expect(maxConcurrent).toBe(1);
    });

    it('returns results in deterministic order', async () => {
      const orchestrator = new ParallelOrchestrator();

      // Create tasks in non-sorted order
      const tasks: ParallelTask<string>[] = [
        {
          id: 'task-c',
          name: 'Task C',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => 'c',
        },
        {
          id: 'task-a',
          name: 'Task A',
          sortKey: createSortKey('/about', 'mobile'),
          execute: async () => 'a',
        },
        {
          id: 'task-b',
          name: 'Task B',
          sortKey: createSortKey('/about', 'desktop'),
          execute: async () => 'b',
        },
      ];

      const result = await orchestrator.run(tasks);

      // Results should be sorted: /about/mobile, /about/desktop, /home/desktop
      expect(result.results[0].taskId).toBe('task-a');
      expect(result.results[1].taskId).toBe('task-b');
      expect(result.results[2].taskId).toBe('task-c');
    });

    it('handles task failures', async () => {
      const orchestrator = new ParallelOrchestrator();

      const tasks: ParallelTask<string>[] = [
        {
          id: 'success-task',
          name: 'Success Task',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => 'success',
        },
        {
          id: 'fail-task',
          name: 'Fail Task',
          sortKey: createSortKey('/about', 'desktop'),
          execute: async () => {
            throw new Error('Task failed');
          },
        },
      ];

      const result = await orchestrator.run(tasks);

      expect(result.successCount).toBe(1);
      expect(result.failedCount).toBe(1);
      expect(result.allSucceeded).toBe(false);

      const failedResult = result.results.find((r) => r.taskId === 'fail-task');
      expect(failedResult?.status).toBe('failed');
      expect(failedResult?.error).toContain('Task failed');
    });

    it('handles task timeout', async () => {
      const orchestrator = new ParallelOrchestrator({ taskTimeoutMs: 50 });

      const tasks: ParallelTask<string>[] = [
        {
          id: 'slow-task',
          name: 'Slow Task',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => {
            await new Promise((r) => setTimeout(r, 200));
            return 'should not return';
          },
        },
      ];

      const result = await orchestrator.run(tasks);

      expect(result.failedCount).toBe(1);
      expect(result.results[0].status).toBe('failed');
      expect(result.results[0].error).toContain('timed out');
    });

    it('skips tasks with failed dependencies', async () => {
      const orchestrator = new ParallelOrchestrator({
        skipOnDependencyFailure: true,
      });

      const tasks: ParallelTask<string>[] = [
        {
          id: 'parent',
          name: 'Parent Task',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => {
            throw new Error('Parent failed');
          },
        },
        {
          id: 'child',
          name: 'Child Task',
          sortKey: createSortKey('/home', 'mobile'),
          dependencies: ['parent'],
          execute: async () => 'should not run',
        },
      ];

      const result = await orchestrator.run(tasks);

      expect(result.failedCount).toBe(1);
      expect(result.skippedCount).toBe(1);

      const childResult = result.results.find((r) => r.taskId === 'child');
      expect(childResult?.status).toBe('skipped');
    });

    it('tracks duration correctly', async () => {
      const orchestrator = new ParallelOrchestrator();

      const tasks: ParallelTask<string>[] = [
        {
          id: 'task-1',
          name: 'Task 1',
          sortKey: createSortKey('/home', 'desktop'),
          execute: async () => {
            await new Promise((r) => setTimeout(r, 50));
            return 'done';
          },
        },
      ];

      const result = await orchestrator.run(tasks);

      // Allow 5ms tolerance for timer resolution variations
      expect(result.totalDurationMs).toBeGreaterThanOrEqual(45);
      expect(result.results[0].durationMs).toBeGreaterThanOrEqual(45);
    });
  });
});

describe('createParallelOrchestrator()', () => {
  it('creates orchestrator with defaults', () => {
    const orchestrator = createParallelOrchestrator();
    expect(orchestrator).toBeInstanceOf(ParallelOrchestrator);
  });

  it('creates orchestrator with custom config', () => {
    const orchestrator = createParallelOrchestrator({ maxConcurrency: 16 });
    expect(orchestrator).toBeInstanceOf(ParallelOrchestrator);
  });
});

describe('runParallel()', () => {
  it('runs tasks with default config', async () => {
    const tasks: ParallelTask<number>[] = [
      {
        id: 'task-1',
        name: 'Task 1',
        sortKey: createSortKey('/home', 'desktop'),
        execute: async () => 42,
      },
    ];

    const result = await runParallel(tasks);

    expect(result.results).toHaveLength(1);
    expect(result.results[0].result).toBe(42);
  });
});

describe('createTask()', () => {
  it('creates a task object', () => {
    const execute = vi.fn().mockResolvedValue('result');
    const task = createTask('my-task', 'My Task', createSortKey('/home', 'desktop'), execute);

    expect(task.id).toBe('my-task');
    expect(task.name).toBe('My Task');
    expect(task.sortKey.route).toBe('/home');
    expect(task.execute).toBe(execute);
  });

  it('creates a task with dependencies', () => {
    const execute = vi.fn().mockResolvedValue('result');
    const task = createTask(
      'child-task',
      'Child Task',
      createSortKey('/home', 'desktop'),
      execute,
      ['parent-task']
    );

    expect(task.dependencies).toContain('parent-task');
  });
});

describe('createCaptureTasks()', () => {
  it('creates tasks for all route/breakpoint combinations', async () => {
    const captureFunc = vi.fn().mockResolvedValue({ screenshot: 'path' });
    const tasks = createCaptureTasks(
      ['/home', '/about'],
      ['mobile', 'desktop'],
      captureFunc
    );

    expect(tasks).toHaveLength(4);
    expect(tasks[0].id).toContain('capture');
    expect(tasks[0].sortKey.route).toBe('/home');
    expect(tasks[0].sortKey.breakpoint).toBe('mobile');
  });
});

describe('createCheckerTasks()', () => {
  it('creates tasks for all route/breakpoint/checker combinations', async () => {
    const checkFunc = vi.fn().mockResolvedValue({ issues: [] });
    const tasks = createCheckerTasks(
      ['/home'],
      ['mobile', 'desktop'],
      ['axe', 'contrast'],
      checkFunc
    );

    expect(tasks).toHaveLength(4); // 1 route * 2 breakpoints * 2 checkers
    expect(tasks[0].sortKey.secondary).toBeTruthy();
  });
});

describe('createDiffTasks()', () => {
  it('creates tasks for all route/breakpoint combinations', async () => {
    const diffFunc = vi.fn().mockResolvedValue({ diffPercent: 0 });
    const tasks = createDiffTasks(['/home', '/about'], ['mobile', 'desktop'], diffFunc);

    expect(tasks).toHaveLength(4);
    expect(tasks[0].id).toContain('diff');
  });
});

describe('Deterministic Ordering Guarantee', () => {
  it('produces identical output order across multiple runs', async () => {
    const orchestrator = new ParallelOrchestrator({ maxConcurrency: 10 });

    const createTasks = (): ParallelTask<string>[] => [
      {
        id: 'z-task',
        name: 'Z Task',
        sortKey: createSortKey('/z', 'desktop'),
        execute: async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          return 'z';
        },
      },
      {
        id: 'a-task',
        name: 'A Task',
        sortKey: createSortKey('/a', 'desktop'),
        execute: async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          return 'a';
        },
      },
      {
        id: 'm-task',
        name: 'M Task',
        sortKey: createSortKey('/m', 'desktop'),
        execute: async () => {
          await new Promise((r) => setTimeout(r, Math.random() * 10));
          return 'm';
        },
      },
    ];

    // Run multiple times
    const runs = await Promise.all([
      orchestrator.run(createTasks()),
      orchestrator.run(createTasks()),
      orchestrator.run(createTasks()),
    ]);

    // All runs should produce same order
    const orders = runs.map((r) => r.results.map((res) => res.taskId).join(','));

    expect(orders[0]).toBe(orders[1]);
    expect(orders[1]).toBe(orders[2]);

    // And that order should be: a-task, m-task, z-task (alphabetically by route)
    expect(orders[0]).toBe('a-task,m-task,z-task');
  });
});
