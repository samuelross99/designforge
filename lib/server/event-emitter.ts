/**
 * Event Emitter for DesignForge Dashboard
 *
 * Provides real-time event broadcasting for design review progress.
 * Supports both in-process listeners and SSE streaming.
 *
 * @module designforge/lib/server/event-emitter
 */

import type {
  DesignForgeEvent,
  EventType,
  RunConfig,
  IssueCount,
  PhaseProgress,
  CrawlProgress,
  DiscoveredLinkInfo,
  TaskType,
} from './types';
import type { RunInspirationState } from '../types/inspiration-discovery';
import type { RunCompetitorState } from '../types/competitor-analysis';

type EventListener = (event: DesignForgeEvent) => void;

interface ListenerEntry {
  id: string;
  runId?: string; // If set, only receive events for this run
  listener: EventListener;
}

/**
 * Global event emitter for DesignForge events.
 * Singleton pattern ensures all components share the same instance.
 */
class DesignForgeEventEmitter {
  private listeners: ListenerEntry[] = [];
  private eventHistory: Map<string, DesignForgeEvent[]> = new Map();
  private maxHistoryPerRun = 1000;

  /**
   * Subscribe to events.
   * @param listener - Callback for events
   * @param runId - Optional: only receive events for specific run
   * @returns Unsubscribe function
   */
  subscribe(listener: EventListener, runId?: string): () => void {
    const id = crypto.randomUUID();
    this.listeners.push({ id, runId, listener });

    // If subscribing to a specific run, send history
    if (runId) {
      const history = this.eventHistory.get(runId);
      if (history) {
        history.forEach((event) => listener(event));
      }
    }

    return () => {
      this.listeners = this.listeners.filter((l) => l.id !== id);
    };
  }

  /**
   * Emit an event to all subscribers.
   */
  emit(event: DesignForgeEvent): void {
    // Store in history
    const history = this.eventHistory.get(event.runId) || [];
    history.push(event);
    if (history.length > this.maxHistoryPerRun) {
      history.shift();
    }
    this.eventHistory.set(event.runId, history);

    // Notify listeners
    for (const entry of this.listeners) {
      if (!entry.runId || entry.runId === event.runId) {
        try {
          entry.listener(event);
        } catch (error) {
          console.error('[EventEmitter] Listener error:', error);
        }
      }
    }
  }

  /**
   * Get event history for a run.
   */
  getHistory(runId: string): DesignForgeEvent[] {
    return this.eventHistory.get(runId) || [];
  }

  /**
   * Clear history for a run.
   */
  clearHistory(runId: string): void {
    this.eventHistory.delete(runId);
  }

  /**
   * Get count of active listeners.
   */
  getListenerCount(): number {
    return this.listeners.length;
  }

  // ==========================================================================
  // Convenience methods for emitting typed events
  // ==========================================================================

  emitRunStart(runId: string, config: RunConfig): void {
    this.emit({
      type: 'run:start',
      runId,
      timestamp: new Date().toISOString(),
      config,
    });
  }

  emitRunProgress(
    runId: string,
    progress: number,
    currentPhase: string,
    message: string
  ): void {
    this.emit({
      type: 'run:progress',
      runId,
      timestamp: new Date().toISOString(),
      progress,
      currentPhase,
      message,
    });
  }

  emitRunComplete(
    runId: string,
    status: 'success' | 'failed',
    durationMs: number,
    issueCount: IssueCount
  ): void {
    this.emit({
      type: 'run:complete',
      runId,
      timestamp: new Date().toISOString(),
      status,
      durationMs,
      issueCount,
    });
  }

  emitRunError(runId: string, error: string, phase?: string): void {
    this.emit({
      type: 'run:error',
      runId,
      timestamp: new Date().toISOString(),
      error,
      phase,
    });
  }

  emitRunPaused(runId: string, currentPhase?: string): void {
    this.emit({
      type: 'run:paused',
      runId,
      timestamp: new Date().toISOString(),
      pausedAt: new Date().toISOString(),
      currentPhase,
    });
  }

  emitRunResumed(runId: string, currentPhase?: string): void {
    this.emit({
      type: 'run:resumed',
      runId,
      timestamp: new Date().toISOString(),
      resumedAt: new Date().toISOString(),
      currentPhase,
    });
  }

  emitRunCancelled(runId: string, currentPhase?: string, reason?: string): void {
    this.emit({
      type: 'run:cancelled',
      runId,
      timestamp: new Date().toISOString(),
      cancelledAt: new Date().toISOString(),
      currentPhase,
      reason,
    });
  }

  emitPhaseStart(runId: string, phaseId: string, phaseName: string): void {
    this.emit({
      type: 'phase:start',
      runId,
      timestamp: new Date().toISOString(),
      phaseId,
      phaseName,
    });
  }

  emitPhaseProgress(
    runId: string,
    phaseId: string,
    progress: number,
    message: string,
    itemsComplete?: number,
    itemsTotal?: number
  ): void {
    this.emit({
      type: 'phase:progress',
      runId,
      timestamp: new Date().toISOString(),
      phaseId,
      progress,
      message,
      itemsComplete,
      itemsTotal,
    });
  }

  emitPhaseComplete(
    runId: string,
    phaseId: string,
    status: 'success' | 'failed' | 'skipped',
    durationMs: number
  ): void {
    this.emit({
      type: 'phase:complete',
      runId,
      timestamp: new Date().toISOString(),
      phaseId,
      status,
      durationMs,
    });
  }

  emitIssueFound(
    runId: string,
    issue: {
      id: string;
      severity: string;
      category: string;
      message: string;
      page: string;
    }
  ): void {
    this.emit({
      type: 'issue:found',
      runId,
      timestamp: new Date().toISOString(),
      issue,
    });
  }

  emitScreenshotCaptured(
    runId: string,
    path: string,
    page: string,
    breakpoint: string
  ): void {
    this.emit({
      type: 'screenshot:captured',
      runId,
      timestamp: new Date().toISOString(),
      path,
      page,
      breakpoint,
    });
  }

  // ==========================================================================
  // Crawl event emitters
  // ==========================================================================

  emitCrawlStart(runId: string, baseUrl: string): void {
    this.emit({
      type: 'crawl:start',
      runId,
      timestamp: new Date().toISOString(),
      baseUrl,
    });
  }

  emitCrawlLinkFound(
    runId: string,
    link: DiscoveredLinkInfo,
    progress: CrawlProgress
  ): void {
    this.emit({
      type: 'crawl:link-found',
      runId,
      timestamp: new Date().toISOString(),
      link,
      progress,
    });
  }

  emitCrawlPageComplete(
    runId: string,
    url: string,
    linksFound: number,
    progress: CrawlProgress
  ): void {
    this.emit({
      type: 'crawl:page-complete',
      runId,
      timestamp: new Date().toISOString(),
      url,
      linksFound,
      progress,
    });
  }

  emitCrawlComplete(
    runId: string,
    progress: CrawlProgress,
    cancelled: boolean
  ): void {
    this.emit({
      type: 'crawl:complete',
      runId,
      timestamp: new Date().toISOString(),
      progress,
      cancelled,
    });
  }

  emitCrawlError(runId: string, url: string, error: string): void {
    this.emit({
      type: 'crawl:error',
      runId,
      timestamp: new Date().toISOString(),
      url,
      error,
    });
  }

  // ==========================================================================
  // Task event emitters (for detailed real-time status)
  // ==========================================================================

  emitTaskStart(
    runId: string,
    taskId: string,
    taskType: TaskType,
    phaseId: string,
    label: string,
    context?: {
      pageUrl?: string;
      pageName?: string;
      breakpoint?: string;
      itemIndex?: number;
      itemTotal?: number;
    }
  ): void {
    this.emit({
      type: 'task:start',
      runId,
      timestamp: new Date().toISOString(),
      taskId,
      taskType,
      phaseId,
      label,
      context,
    });
  }

  emitTaskProgress(
    runId: string,
    taskId: string,
    taskType: TaskType,
    phaseId: string,
    progress: number,
    message: string,
    context?: {
      currentItem?: string;
      processedCount?: number;
      totalCount?: number;
    }
  ): void {
    this.emit({
      type: 'task:progress',
      runId,
      timestamp: new Date().toISOString(),
      taskId,
      taskType,
      phaseId,
      progress,
      message,
      context,
    });
  }

  emitTaskComplete(
    runId: string,
    taskId: string,
    taskType: TaskType,
    phaseId: string,
    status: 'success' | 'failed' | 'skipped',
    durationMs: number,
    result?: {
      issuesFound?: number;
      itemsProcessed?: number;
      outputFile?: string;
    }
  ): void {
    this.emit({
      type: 'task:complete',
      runId,
      timestamp: new Date().toISOString(),
      taskId,
      taskType,
      phaseId,
      status,
      durationMs,
      result,
    });
  }

  // ==========================================================================
  // Smart Inspiration event emitters
  // ==========================================================================

  /**
   * Emit an inspiration state update event.
   * Used to notify UI of changes to inspiration discovery state.
   */
  emitInspirationUpdate(runId: string, inspirationState: RunInspirationState): void {
    this.emit({
      type: 'inspiration:update',
      runId,
      timestamp: new Date().toISOString(),
      inspirationState,
    } as DesignForgeEvent);
  }

  /**
   * Emit when page type detection completes for a page.
   */
  emitPageTypeDetected(
    runId: string,
    pageUrl: string,
    pageType: string,
    confidence: number
  ): void {
    this.emit({
      type: 'inspiration:page-detected',
      runId,
      timestamp: new Date().toISOString(),
      pageUrl,
      pageType,
      confidence,
    } as DesignForgeEvent);
  }

  /**
   * Emit when a new inspiration reference is discovered.
   */
  emitInspirationDiscovered(
    runId: string,
    inspirationId: string,
    sourceUrl: string,
    pageType: string,
    siteName: string
  ): void {
    this.emit({
      type: 'inspiration:discovered',
      runId,
      timestamp: new Date().toISOString(),
      inspirationId,
      sourceUrl,
      pageType,
      siteName,
    } as DesignForgeEvent);
  }

  // ==========================================================================
  // Competitor Analysis event emitters
  // ==========================================================================

  /**
   * Emit a competitor analysis state update event.
   * Used to notify UI of changes to competitor analysis state.
   */
  emitCompetitorUpdate(runId: string, competitorState: RunCompetitorState): void {
    this.emit({
      type: 'competitor:update',
      runId,
      timestamp: new Date().toISOString(),
      competitorState,
    } as DesignForgeEvent);
  }

  /**
   * Emit when a competitor site is discovered.
   */
  emitCompetitorDiscovered(
    runId: string,
    siteId: string,
    url: string,
    name: string,
    relevanceScore: number
  ): void {
    this.emit({
      type: 'competitor:discovered',
      runId,
      timestamp: new Date().toISOString(),
      siteId,
      url,
      name,
      relevanceScore,
    } as DesignForgeEvent);
  }

  /**
   * Emit when competitor site crawling starts/updates.
   */
  emitCompetitorCrawlProgress(
    runId: string,
    siteId: string,
    pagesDiscovered: number,
    pagesCrawled: number
  ): void {
    this.emit({
      type: 'competitor:crawl-progress',
      runId,
      timestamp: new Date().toISOString(),
      siteId,
      pagesDiscovered,
      pagesCrawled,
    } as DesignForgeEvent);
  }

  /**
   * Emit when competitor analysis is complete for a site.
   */
  emitCompetitorAnalyzed(
    runId: string,
    siteId: string,
    pagesAnalyzed: number
  ): void {
    this.emit({
      type: 'competitor:analyzed',
      runId,
      timestamp: new Date().toISOString(),
      siteId,
      pagesAnalyzed,
    } as DesignForgeEvent);
  }

  /**
   * Emit when industry benchmark is generated.
   */
  emitBenchmarkGenerated(
    runId: string,
    competitorsAnalyzed: number,
    pagesAnalyzed: number
  ): void {
    this.emit({
      type: 'competitor:benchmark-generated',
      runId,
      timestamp: new Date().toISOString(),
      competitorsAnalyzed,
      pagesAnalyzed,
    } as DesignForgeEvent);
  }
}

// Singleton instance
export const eventEmitter = new DesignForgeEventEmitter();

// Export type for external use
export type { DesignForgeEventEmitter };
