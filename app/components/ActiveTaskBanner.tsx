'use client';

import { useState, useEffect } from 'react';

interface ActiveTask {
  taskId: string;
  taskType: string;
  phaseId: string;
  label: string;
  progress?: number;
  message?: string;
  startedAt: string;
  context?: {
    pageUrl?: string;
    pageName?: string;
    breakpoint?: string;
    itemIndex?: number;
    itemTotal?: number;
    currentItem?: string;
    processedCount?: number;
    totalCount?: number;
  };
}

interface ActiveTaskBannerProps {
  runId: string;
  isRunning: boolean;
}

const TASK_ICONS: Record<string, string> = {
  'page-review': '🔍',
  'site-context': '🌐',
  'optimization': '⚡',
  'critique': '🎨',
  'copy-analysis': '📝',
  'site-messaging': '💬',
  'copy-recommendation': '✏️',
  'copy-proposal': '📄',
  'synthesis': '🔗',
  'report-generation': '📊',
};

const TASK_LABELS: Record<string, string> = {
  'page-review': 'Page Review',
  'site-context': 'Site Context Analysis',
  'optimization': 'Optimization Analysis',
  'critique': 'Design Critique',
  'copy-analysis': 'Copy Analysis',
  'site-messaging': 'Site Messaging Review',
  'copy-recommendation': 'Copy Recommendations',
  'copy-proposal': 'Copywriting Proposal',
  'synthesis': 'Issue Synthesis',
  'report-generation': 'Report Generation',
};

export function ActiveTaskBanner({ runId, isRunning }: ActiveTaskBannerProps) {
  const [activeTasks, setActiveTasks] = useState<Map<string, ActiveTask>>(new Map());
  const [elapsedTimes, setElapsedTimes] = useState<Map<string, number>>(new Map());

  // Connect to SSE for task updates
  useEffect(() => {
    if (!isRunning) {
      setActiveTasks(new Map());
      return;
    }

    const eventSource = new EventSource(`/api/runs/${runId}/stream`);

    eventSource.addEventListener('task:start', (e) => {
      const data = JSON.parse(e.data);
      setActiveTasks((prev) => {
        const next = new Map(prev);
        next.set(data.taskId, {
          taskId: data.taskId,
          taskType: data.taskType,
          phaseId: data.phaseId,
          label: data.label,
          startedAt: data.timestamp,
          context: data.context,
        });
        return next;
      });
    });

    eventSource.addEventListener('task:progress', (e) => {
      const data = JSON.parse(e.data);
      setActiveTasks((prev) => {
        const next = new Map(prev);
        const existing = next.get(data.taskId);
        if (existing) {
          next.set(data.taskId, {
            ...existing,
            progress: data.progress,
            message: data.message,
            context: { ...existing.context, ...data.context },
          });
        }
        return next;
      });
    });

    eventSource.addEventListener('task:complete', (e) => {
      const data = JSON.parse(e.data);
      setActiveTasks((prev) => {
        const next = new Map(prev);
        next.delete(data.taskId);
        return next;
      });
    });

    eventSource.addEventListener('run:complete', () => {
      setActiveTasks(new Map());
    });

    return () => eventSource.close();
  }, [runId, isRunning]);

  // Update elapsed times every second
  useEffect(() => {
    if (activeTasks.size === 0) return;

    const interval = setInterval(() => {
      setElapsedTimes((prev) => {
        const next = new Map(prev);
        activeTasks.forEach((task) => {
          const elapsed = Math.floor(
            (Date.now() - new Date(task.startedAt).getTime()) / 1000
          );
          next.set(task.taskId, elapsed);
        });
        return next;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [activeTasks]);

  if (!isRunning || activeTasks.size === 0) {
    return null;
  }

  const tasks = Array.from(activeTasks.values());

  return (
    <div className="bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent border border-violet-500/30 rounded-xl p-4 mb-6">
      <div className="flex items-center gap-2 mb-3">
        <div className="relative">
          <div className="w-2 h-2 bg-violet-500 rounded-full"></div>
          <div className="absolute inset-0 w-2 h-2 bg-violet-500 rounded-full animate-ping"></div>
        </div>
        <span className="text-sm font-medium text-violet-400">
          {tasks.length} Active Task{tasks.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="space-y-3">
        {tasks.map((task) => (
          <TaskCard
            key={task.taskId}
            task={task}
            elapsed={elapsedTimes.get(task.taskId) || 0}
          />
        ))}
      </div>
    </div>
  );
}

function TaskCard({ task, elapsed }: { task: ActiveTask; elapsed: number }) {
  const icon = TASK_ICONS[task.taskType] || '⚙️';
  const typeLabel = TASK_LABELS[task.taskType] || task.taskType;

  const formatElapsed = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700/50">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <span className="text-xl">{icon}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-medium text-white text-sm">{typeLabel}</span>
              <span className="text-xs text-gray-500">•</span>
              <span className="text-xs text-gray-400">{formatElapsed(elapsed)}</span>
            </div>

            {/* Task Label / Current Item */}
            <div className="text-sm text-gray-300 truncate">
              {task.label}
            </div>

            {/* Context Details */}
            {task.context && (
              <div className="flex flex-wrap gap-2 mt-2">
                {task.context.pageName && (
                  <span className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300">
                    📄 {task.context.pageName}
                  </span>
                )}
                {task.context.pageUrl && !task.context.pageName && (
                  <span className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300 truncate max-w-[200px]">
                    🔗 {new URL(task.context.pageUrl).pathname || '/'}
                  </span>
                )}
                {task.context.breakpoint && (
                  <span className="px-2 py-0.5 bg-blue-500/20 rounded text-xs text-blue-400">
                    📱 {task.context.breakpoint}
                  </span>
                )}
                {task.context.itemIndex !== undefined && task.context.itemTotal !== undefined && (
                  <span className="px-2 py-0.5 bg-violet-500/20 rounded text-xs text-violet-400">
                    {task.context.itemIndex + 1} / {task.context.itemTotal}
                  </span>
                )}
                {task.context.processedCount !== undefined && task.context.totalCount !== undefined && (
                  <span className="px-2 py-0.5 bg-emerald-500/20 rounded text-xs text-emerald-400">
                    {task.context.processedCount} / {task.context.totalCount} processed
                  </span>
                )}
              </div>
            )}

            {/* Progress Message */}
            {task.message && (
              <div className="text-xs text-gray-400 mt-2 italic">
                {task.message}
              </div>
            )}
          </div>
        </div>

        {/* Progress Indicator */}
        {task.progress !== undefined && (
          <div className="flex-shrink-0 w-16 text-right">
            <div className="text-lg font-bold text-violet-400">
              {Math.round(task.progress)}%
            </div>
          </div>
        )}
      </div>

      {/* Progress Bar */}
      {task.progress !== undefined && (
        <div className="mt-3 h-1 bg-gray-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-violet-400 transition-all duration-300"
            style={{ width: `${task.progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
