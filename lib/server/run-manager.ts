/**
 * Run Manager for DesignForge Dashboard
 *
 * Manages design review runs, tracking state, and persisting results.
 * Coordinates with the event emitter for real-time updates.
 *
 * @module designforge/lib/server/run-manager
 */

import * as fs from 'fs';
import * as path from 'path';
import type {
  RunMetadata,
  RunConfig,
  RunStatus,
  PhaseProgress,
  PhaseDetail,
  IssueCount,
  ArtifactManifest,
  RunListItem,
  RunDetail,
  ImplementationPlan,
  GeneratedPrompt,
  DiscoveredLinkInfo,
  CrawlProgress,
  KnowledgeBaseContext,
  TaskType,
  ProposedSitemapWithEdits,
  SitemapUserModification,
  SitemapReviewStatus,
  Sitemap,
} from './types';
import type { PageDesignSpec, PageApproval, DesignVersion } from '../types/page-designer';
import type {
  RunInspirationState,
  InspirationSettings,
  DetectedPageType,
  DiscoveredInspiration,
  InspirationPhaseStatus,
} from '../types/inspiration-discovery';
import { DEFAULT_INSPIRATION_STATE } from '../types/inspiration-discovery';
import type {
  RunCompetitorState,
  CompetitorSettings,
  CompetitorSite,
  CompetitorKnowledgeBase,
  CompetitorPhaseStatus,
  IndustryBenchmark,
} from '../types/competitor-analysis';
import { DEFAULT_COMPETITOR_STATE } from '../types/competitor-analysis';
import { eventEmitter } from './event-emitter';

/**
 * Design snapshot for version history.
 */
interface DesignSnapshot {
  id: string;
  pageDesignId: string;
  version: number;
  snapshot: PageDesignSpec;
  createdAt: string;
}

interface RunState {
  metadata: RunMetadata;
  plan?: ImplementationPlan;
  prompts: GeneratedPrompt[];
  knowledgeBaseContext?: KnowledgeBaseContext;
  proposedSitemap?: ProposedSitemapWithEdits;
  pageDesigns?: PageDesignSpec[];
  pageApprovals?: PageApproval[];
  /** Design snapshots for version history */
  designSnapshots?: DesignSnapshot[];
  phaseOutputs?: {
    pageReviews?: any[];
    siteContext?: any;
    pageOptimizations?: any[];
    enhancedCritiques?: any[];
    pageCopyAnalyses?: any[];
    siteMessaging?: any;
    copyRecommendations?: any[];
    copywritingProposal?: any;
  };
}

/**
 * Manages design review runs and their state.
 */
class RunManager {
  private runs: Map<string, RunState> = new Map();
  private outputDir: string;
  private runsFilePath: string;

  constructor(outputDir: string = 'qa') {
    this.outputDir = outputDir;
    this.runsFilePath = path.join(outputDir, 'runs.json');
    this.loadRunsFromDisk();
  }

  /**
   * Load existing runs from disk on startup.
   */
  private loadRunsFromDisk(): void {
    try {
      if (fs.existsSync(this.runsFilePath)) {
        const data = JSON.parse(fs.readFileSync(this.runsFilePath, 'utf-8'));
        for (const run of data.runs || []) {
          this.runs.set(run.metadata.id, run);
        }
        console.log(`[RunManager] Loaded ${this.runs.size} runs from disk`);
      }
    } catch (error) {
      console.error('[RunManager] Failed to load runs:', error);
    }
  }

  /**
   * Persist runs to disk.
   */
  private saveRunsToDisk(): void {
    try {
      const dir = path.dirname(this.runsFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const data = {
        version: '1.0.0',
        updatedAt: new Date().toISOString(),
        runs: Array.from(this.runs.values()),
      };

      fs.writeFileSync(this.runsFilePath, JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('[RunManager] Failed to save runs:', error);
    }
  }

  /**
   * Create a new run.
   */
  createRun(config: RunConfig, knowledgeBaseContext?: KnowledgeBaseContext): string {
    const id = this.generateRunId();
    const now = new Date().toISOString();

    const metadata: RunMetadata = {
      id,
      config,
      status: 'pending',
      startedAt: now,
      phases: this.initializePhases(config.mode),
      issueCount: this.emptyIssueCount(),
      artifacts: this.emptyArtifactManifest(),
    };

    this.runs.set(id, {
      metadata,
      prompts: [],
      knowledgeBaseContext,
    });

    this.saveRunsToDisk();
    return id;
  }

  /**
   * Start a run.
   */
  startRun(runId: string): void {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run not found: ${runId}`);

    run.metadata.status = 'running';
    run.metadata.startedAt = new Date().toISOString();

    eventEmitter.emitRunStart(runId, run.metadata.config);
    this.saveRunsToDisk();
  }

  /**
   * Update run progress.
   */
  updateProgress(
    runId: string,
    progress: number,
    currentPhase: string,
    message: string
  ): void {
    const run = this.runs.get(runId);
    if (!run) return;

    eventEmitter.emitRunProgress(runId, progress, currentPhase, message);
  }

  /**
   * Start a phase.
   */
  startPhase(runId: string, phaseId: string): void {
    const run = this.runs.get(runId);
    if (!run) return;

    const phase = run.metadata.phases.find((p) => p.id === phaseId);
    if (phase) {
      phase.status = 'running';
      phase.startedAt = new Date().toISOString();

      eventEmitter.emitPhaseStart(runId, phaseId, phase.name);
      this.saveRunsToDisk();
    }
  }

  /**
   * Update phase progress.
   */
  updatePhaseProgress(
    runId: string,
    phaseId: string,
    progress: number,
    message: string,
    itemsComplete?: number,
    itemsTotal?: number
  ): void {
    const run = this.runs.get(runId);
    if (!run) return;

    const phase = run.metadata.phases.find((p) => p.id === phaseId);
    if (phase) {
      phase.progress = progress;
      phase.message = message;
      phase.itemsComplete = itemsComplete;
      phase.itemsTotal = itemsTotal;

      eventEmitter.emitPhaseProgress(
        runId,
        phaseId,
        progress,
        message,
        itemsComplete,
        itemsTotal
      );
    }
  }

  /**
   * Complete a phase.
   */
  completePhase(
    runId: string,
    phaseId: string,
    status: 'success' | 'failed' | 'skipped',
    details?: PhaseDetail[]
  ): void {
    const run = this.runs.get(runId);
    if (!run) return;

    const phase = run.metadata.phases.find((p) => p.id === phaseId);
    if (phase) {
      phase.status = status;
      phase.endedAt = new Date().toISOString();
      phase.durationMs = phase.startedAt
        ? new Date(phase.endedAt).getTime() - new Date(phase.startedAt).getTime()
        : 0;
      if (details) {
        phase.details = details;
      }

      eventEmitter.emitPhaseComplete(runId, phaseId, status, phase.durationMs);
      this.saveRunsToDisk();
    }
  }

  /**
   * Record an issue found.
   */
  recordIssue(
    runId: string,
    issue: {
      id: string;
      severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
      category: string;
      message: string;
      page: string;
    }
  ): void {
    const run = this.runs.get(runId);
    if (!run) return;

    // Update counts
    run.metadata.issueCount.total++;
    run.metadata.issueCount[issue.severity]++;

    eventEmitter.emitIssueFound(runId, issue);
    this.saveRunsToDisk();
  }

  /**
   * Record a screenshot captured.
   */
  recordScreenshot(
    runId: string,
    screenshotPath: string,
    page: string,
    breakpoint: string
  ): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.artifacts.screenshots.push(screenshotPath);
    eventEmitter.emitScreenshotCaptured(runId, screenshotPath, page, breakpoint);
    this.saveRunsToDisk();
  }

  /**
   * Complete a run.
   */
  completeRun(runId: string, status: 'success' | 'failed'): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.status = status;
    run.metadata.endedAt = new Date().toISOString();
    run.metadata.durationMs =
      new Date(run.metadata.endedAt).getTime() -
      new Date(run.metadata.startedAt).getTime();

    eventEmitter.emitRunComplete(
      runId,
      status,
      run.metadata.durationMs,
      run.metadata.issueCount
    );

    this.saveRunsToDisk();
  }

  /**
   * Pause a running run.
   * Can only pause runs that are currently 'running'.
   */
  pauseRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run) return false;

    if (run.metadata.status !== 'running') {
      return false;
    }

    // Find the current running phase
    const currentPhase = run.metadata.phases.find(p => p.status === 'running');

    run.metadata.status = 'paused';
    eventEmitter.emitRunPaused(runId, currentPhase?.id);
    this.saveRunsToDisk();
    return true;
  }

  /**
   * Resume a paused run.
   * Can only resume runs that are currently 'paused'.
   */
  resumeRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run) return false;

    if (run.metadata.status !== 'paused') {
      return false;
    }

    // Find the current phase (may be running or pending)
    const currentPhase = run.metadata.phases.find(p => p.status === 'running');

    run.metadata.status = 'running';
    eventEmitter.emitRunResumed(runId, currentPhase?.id);
    this.saveRunsToDisk();
    return true;
  }

  /**
   * Cancel a run.
   * Can cancel runs that are 'pending', 'running', or 'paused'.
   * @param runId - The run ID to cancel
   * @param reason - Optional reason for cancellation
   */
  cancelRun(runId: string, reason?: string): boolean {
    const run = this.runs.get(runId);
    if (!run) return false;

    // Can only cancel runs that are not already completed
    if (run.metadata.status === 'success' ||
        run.metadata.status === 'failed' ||
        run.metadata.status === 'cancelled') {
      return false;
    }

    // Find the current running phase
    const currentPhase = run.metadata.phases.find(p => p.status === 'running');

    // Mark all running phases as failed
    for (const phase of run.metadata.phases) {
      if (phase.status === 'running') {
        phase.status = 'failed';
        phase.endedAt = new Date().toISOString();
        if (phase.startedAt) {
          phase.durationMs = new Date(phase.endedAt).getTime() - new Date(phase.startedAt).getTime();
        }
      }
    }

    run.metadata.status = 'cancelled';
    run.metadata.endedAt = new Date().toISOString();
    run.metadata.durationMs =
      new Date(run.metadata.endedAt).getTime() -
      new Date(run.metadata.startedAt).getTime();
    if (reason) {
      run.metadata.error = reason;
    }

    eventEmitter.emitRunCancelled(runId, currentPhase?.id, reason);
    this.saveRunsToDisk();
    return true;
  }

  /**
   * Check if a run can be deleted.
   * Only completed runs (success, failed, cancelled) can be deleted.
   */
  canDeleteRun(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run) return false;

    return (
      run.metadata.status === 'success' ||
      run.metadata.status === 'failed' ||
      run.metadata.status === 'cancelled'
    );
  }

  /**
   * Record an error.
   */
  recordError(runId: string, error: string, phase?: string): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.error = error;
    eventEmitter.emitRunError(runId, error, phase);
    this.saveRunsToDisk();
  }

  /**
   * Set the implementation plan for a run.
   */
  setPlan(runId: string, plan: ImplementationPlan): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.plan = plan;
    this.saveRunsToDisk();
  }

  /**
   * Update plan with user decisions.
   */
  updatePlan(runId: string, updates: Partial<ImplementationPlan>): void {
    const run = this.runs.get(runId);
    if (!run || !run.plan) return;

    run.plan = { ...run.plan, ...updates, updatedAt: new Date().toISOString() };
    this.saveRunsToDisk();
  }

  /**
   * Add a generated prompt.
   */
  addPrompt(runId: string, prompt: GeneratedPrompt): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.prompts.push(prompt);
    this.saveRunsToDisk();
  }

  /**
   * Update crawl progress for a run.
   */
  updateCrawlProgress(runId: string, progress: CrawlProgress): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.crawlProgress = progress;
    // Don't save to disk on every crawl progress update - too frequent
  }

  /**
   * Add a discovered link to a run.
   */
  addDiscoveredLink(runId: string, link: DiscoveredLinkInfo): void {
    const run = this.runs.get(runId);
    if (!run) return;

    if (!run.metadata.discoveredLinks) {
      run.metadata.discoveredLinks = [];
    }

    // Check if link already exists
    const exists = run.metadata.discoveredLinks.some((l) => l.url === link.url);
    if (!exists) {
      run.metadata.discoveredLinks.push(link);
    }
    // Don't save to disk on every link - too frequent
  }

  /**
   * Update a discovered link status.
   */
  updateDiscoveredLink(
    runId: string,
    url: string,
    updates: Partial<DiscoveredLinkInfo>
  ): void {
    const run = this.runs.get(runId);
    if (!run || !run.metadata.discoveredLinks) return;

    const link = run.metadata.discoveredLinks.find((l) => l.url === url);
    if (link) {
      Object.assign(link, updates);
    }
  }

  /**
   * Save crawl results (call after crawl phase completes).
   */
  saveCrawlResults(runId: string): void {
    const run = this.runs.get(runId);
    if (!run) return;

    this.saveRunsToDisk();
  }

  // ==========================================================================
  // Task-level tracking (for granular real-time status)
  // ==========================================================================

  /**
   * Start a task within a phase.
   */
  startTask(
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
    eventEmitter.emitTaskStart(runId, taskId, taskType, phaseId, label, context);
  }

  /**
   * Update task progress.
   */
  updateTaskProgress(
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
    eventEmitter.emitTaskProgress(runId, taskId, taskType, phaseId, progress, message, context);
  }

  /**
   * Complete a task.
   */
  completeTask(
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
    eventEmitter.emitTaskComplete(runId, taskId, taskType, phaseId, status, durationMs, result);
  }

  /**
   * Get discovered links for a run.
   */
  getDiscoveredLinks(runId: string): DiscoveredLinkInfo[] {
    const run = this.runs.get(runId);
    return run?.metadata.discoveredLinks || [];
  }

  /**
   * Get crawl progress for a run.
   */
  getCrawlProgress(runId: string): CrawlProgress | undefined {
    const run = this.runs.get(runId);
    return run?.metadata.crawlProgress;
  }

  /**
   * Get a run by ID.
   */
  getRun(runId: string): RunDetail | null {
    const run = this.runs.get(runId);
    if (!run) return null;

    return {
      ...run.metadata,
      plan: run.plan,
      prompts: run.prompts,
      knowledgeBaseContext: run.knowledgeBaseContext,
    };
  }

  // ==========================================================================
  // Proposed Sitemap Management
  // ==========================================================================

  /**
   * Set the proposed sitemap for a run.
   */
  setProposedSitemap(runId: string, sitemap: Sitemap): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.proposedSitemap = {
      original: sitemap,
      current: { ...sitemap, pages: [...sitemap.pages] },
      userModifications: [],
      status: 'pending',
      generatedAt: new Date().toISOString(),
      requiresRegeneration: false,
    };

    this.saveRunsToDisk();
  }

  /**
   * Get the proposed sitemap for a run.
   */
  getProposedSitemap(runId: string): ProposedSitemapWithEdits | undefined {
    const run = this.runs.get(runId);
    return run?.proposedSitemap;
  }

  /**
   * Update the proposed sitemap with user modifications.
   */
  updateProposedSitemap(
    runId: string,
    modifications: SitemapUserModification[],
    status: SitemapReviewStatus,
    approve: boolean = false
  ): ProposedSitemapWithEdits | null {
    const run = this.runs.get(runId);
    if (!run || !run.proposedSitemap) return null;

    // Apply modifications to get current sitemap
    const currentSitemap = this.applyModificationsToSitemap(
      run.proposedSitemap.original,
      modifications
    );

    run.proposedSitemap = {
      ...run.proposedSitemap,
      current: currentSitemap,
      userModifications: modifications,
      status,
      lastModifiedAt: new Date().toISOString(),
      requiresRegeneration: modifications.length > 0,
    };

    if (approve) {
      run.proposedSitemap.approvedAt = new Date().toISOString();
      run.proposedSitemap.status = modifications.length > 0 ? 'modified' : 'approved';
    }

    this.saveRunsToDisk();
    return run.proposedSitemap;
  }

  /**
   * Approve the proposed sitemap (with or without modifications).
   */
  approveProposedSitemap(runId: string): ProposedSitemapWithEdits | null {
    const run = this.runs.get(runId);
    if (!run || !run.proposedSitemap) return null;

    const hasChanges = run.proposedSitemap.userModifications.length > 0;

    run.proposedSitemap.status = hasChanges ? 'modified' : 'approved';
    run.proposedSitemap.approvedAt = new Date().toISOString();

    this.saveRunsToDisk();
    return run.proposedSitemap;
  }

  /**
   * Apply modifications to a sitemap to get the current state.
   */
  private applyModificationsToSitemap(
    original: Sitemap,
    modifications: SitemapUserModification[]
  ): Sitemap {
    let pages = [...original.pages];

    for (const mod of modifications) {
      switch (mod.type) {
        case 'add':
          if (mod.newData) {
            const newPage = {
              path: mod.path,
              title: mod.newData.title || 'New Page',
              type: mod.newData.type || 'content',
              parentPath: mod.newData.parentPath ?? null,
              description: mod.newData.description,
              inMainNav: mod.newData.inMainNav ?? false,
              inFooter: mod.newData.inFooter ?? false,
              priority: mod.newData.priority ?? 0.5,
              order: mod.newData.order ?? pages.filter(p => p.parentPath === mod.newData?.parentPath).length,
              changeFrequency: mod.newData.changeFrequency,
            } as Sitemap['pages'][0];
            pages.push(newPage);
          }
          break;

        case 'remove':
          pages = pages.filter(p => p.path !== mod.path);
          // Also remove any children
          pages = pages.filter(p => p.parentPath !== mod.path);
          break;

        case 'edit':
          if (mod.newData) {
            pages = pages.map(p =>
              p.path === mod.path ? { ...p, ...mod.newData } : p
            );
          }
          break;

        case 'reorder':
          if (mod.newData) {
            pages = pages.map(p =>
              p.path === mod.path
                ? {
                    ...p,
                    order: mod.newData?.order ?? p.order,
                    parentPath: mod.newData?.parentPath !== undefined
                      ? mod.newData.parentPath
                      : p.parentPath,
                  }
                : p
            );
          }
          break;
      }
    }

    // Sort pages by order
    pages.sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.path.localeCompare(b.path);
    });

    return {
      ...original,
      type: 'proposed',
      pages,
      generatedAt: new Date().toISOString(),
    };
  }

  // ==========================================================================
  // Page Design Management
  // ==========================================================================

  /**
   * Get all page designs for a run.
   */
  getPageDesigns(runId: string): PageDesignSpec[] {
    const run = this.runs.get(runId);
    return run?.pageDesigns || [];
  }

  /**
   * Set page designs for a run.
   */
  setPageDesigns(runId: string, designs: PageDesignSpec[]): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.pageDesigns = designs;
    this.saveRunsToDisk();
  }

  /**
   * Get a single page design by ID.
   */
  getPageDesign(runId: string, pageId: string): PageDesignSpec | undefined {
    const run = this.runs.get(runId);
    return run?.pageDesigns?.find(p => p.id === pageId);
  }

  /**
   * Update a page design.
   */
  updatePageDesign(runId: string, pageId: string, design: PageDesignSpec): void {
    const run = this.runs.get(runId);
    if (!run || !run.pageDesigns) return;

    const index = run.pageDesigns.findIndex(p => p.id === pageId);
    if (index !== -1) {
      run.pageDesigns[index] = design;
    } else {
      run.pageDesigns.push(design);
    }

    this.saveRunsToDisk();
  }

  /**
   * Delete a page design.
   */
  deletePageDesign(runId: string, pageId: string): boolean {
    const run = this.runs.get(runId);
    if (!run || !run.pageDesigns) return false;

    const initialLength = run.pageDesigns.length;
    run.pageDesigns = run.pageDesigns.filter(p => p.id !== pageId);

    if (run.pageDesigns.length < initialLength) {
      this.saveRunsToDisk();
      return true;
    }
    return false;
  }

  /**
   * Record a page approval.
   */
  recordPageApproval(runId: string, pageId: string, approval: PageApproval): void {
    const run = this.runs.get(runId);
    if (!run) return;

    if (!run.pageApprovals) {
      run.pageApprovals = [];
    }

    // Update or add approval record
    const existingIndex = run.pageApprovals.findIndex(a => a.pageDesignId === pageId);
    if (existingIndex !== -1) {
      run.pageApprovals[existingIndex] = approval;
    } else {
      run.pageApprovals.push(approval);
    }

    this.saveRunsToDisk();
  }

  /**
   * Get page approvals for a run.
   */
  getPageApprovals(runId: string): PageApproval[] {
    const run = this.runs.get(runId);
    return run?.pageApprovals || [];
  }

  /**
   * Get page approval for a specific page.
   */
  getPageApproval(runId: string, pageId: string): PageApproval | undefined {
    const run = this.runs.get(runId);
    return run?.pageApprovals?.find(a => a.pageDesignId === pageId);
  }

  /**
   * Set phase outputs from analysis phases (for use by page designer).
   */
  setPhaseOutputs(runId: string, outputs: RunState['phaseOutputs']): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.phaseOutputs = outputs;
    this.saveRunsToDisk();
  }

  /**
   * Get phase outputs for a run.
   */
  getPhaseOutputs(runId: string): RunState['phaseOutputs'] | undefined {
    const run = this.runs.get(runId);
    return run?.phaseOutputs;
  }

  // ==========================================================================
  // Design Snapshot Management
  // ==========================================================================

  /**
   * Save a design snapshot for version history.
   * Creates a full copy of the design at a specific version.
   */
  saveDesignSnapshot(
    runId: string,
    pageId: string,
    design: PageDesignSpec,
    version: number
  ): string {
    const run = this.runs.get(runId);
    if (!run) throw new Error(`Run not found: ${runId}`);

    if (!run.designSnapshots) {
      run.designSnapshots = [];
    }

    const snapshotId = `snapshot-${pageId}-v${version}-${Date.now()}`;

    // Create a deep copy of the design to prevent reference issues
    const snapshot: DesignSnapshot = {
      id: snapshotId,
      pageDesignId: pageId,
      version,
      snapshot: JSON.parse(JSON.stringify(design)),
      createdAt: new Date().toISOString(),
    };

    run.designSnapshots.push(snapshot);
    this.saveRunsToDisk();

    return snapshotId;
  }

  /**
   * Get a design snapshot by ID.
   */
  getDesignSnapshot(runId: string, snapshotId: string): DesignSnapshot | undefined {
    const run = this.runs.get(runId);
    return run?.designSnapshots?.find(s => s.id === snapshotId);
  }

  /**
   * Get all snapshots for a specific page design.
   */
  getDesignSnapshots(runId: string, pageId: string): DesignSnapshot[] {
    const run = this.runs.get(runId);
    return (run?.designSnapshots || [])
      .filter(s => s.pageDesignId === pageId)
      .sort((a, b) => b.version - a.version);
  }

  /**
   * Get snapshot for a specific version of a page design.
   */
  getDesignSnapshotByVersion(
    runId: string,
    pageId: string,
    version: number
  ): DesignSnapshot | undefined {
    const run = this.runs.get(runId);
    return run?.designSnapshots?.find(
      s => s.pageDesignId === pageId && s.version === version
    );
  }

  /**
   * Delete a design snapshot.
   */
  deleteDesignSnapshot(runId: string, snapshotId: string): boolean {
    const run = this.runs.get(runId);
    if (!run?.designSnapshots) return false;

    const initialLength = run.designSnapshots.length;
    run.designSnapshots = run.designSnapshots.filter(s => s.id !== snapshotId);

    if (run.designSnapshots.length < initialLength) {
      this.saveRunsToDisk();
      return true;
    }
    return false;
  }

  /**
   * Delete all snapshots for a page design.
   */
  deletePageDesignSnapshots(runId: string, pageId: string): number {
    const run = this.runs.get(runId);
    if (!run?.designSnapshots) return 0;

    const initialLength = run.designSnapshots.length;
    run.designSnapshots = run.designSnapshots.filter(s => s.pageDesignId !== pageId);
    const deletedCount = initialLength - run.designSnapshots.length;

    if (deletedCount > 0) {
      this.saveRunsToDisk();
    }
    return deletedCount;
  }

  /**
   * Compare two design snapshots and return a summary of changes.
   */
  compareDesignSnapshots(
    runId: string,
    snapshotId1: string,
    snapshotId2: string
  ): {
    layoutChanges: number;
    uiChanges: number;
    uxChanges: number;
    animationChanges: number;
    contentChanges: number;
    details: string[];
  } | null {
    const snapshot1 = this.getDesignSnapshot(runId, snapshotId1);
    const snapshot2 = this.getDesignSnapshot(runId, snapshotId2);

    if (!snapshot1 || !snapshot2) return null;

    const design1 = snapshot1.snapshot;
    const design2 = snapshot2.snapshot;

    const details: string[] = [];
    let layoutChanges = 0;
    let uiChanges = 0;
    let uxChanges = 0;
    let animationChanges = 0;
    let contentChanges = 0;

    // Compare layout
    if (JSON.stringify(design1.layout) !== JSON.stringify(design2.layout)) {
      const sectionsDiff = (design2.layout.sections?.length || 0) - (design1.layout.sections?.length || 0);
      if (sectionsDiff !== 0) {
        details.push(`${sectionsDiff > 0 ? 'Added' : 'Removed'} ${Math.abs(sectionsDiff)} section(s)`);
      }
      layoutChanges = 1;
    }

    // Compare UI
    if (JSON.stringify(design1.ui) !== JSON.stringify(design2.ui)) {
      uiChanges = 1;
      details.push('UI styling updated');
    }

    // Compare UX
    if (JSON.stringify(design1.ux) !== JSON.stringify(design2.ux)) {
      uxChanges = 1;
      details.push('UX/interactions updated');
    }

    // Compare animations
    if (JSON.stringify(design1.animation) !== JSON.stringify(design2.animation)) {
      animationChanges = 1;
      details.push('Animations updated');
    }

    // Compare content
    if (JSON.stringify(design1.content) !== JSON.stringify(design2.content)) {
      const copyDiff = (design2.content.copy?.length || 0) - (design1.content.copy?.length || 0);
      const imagesDiff = (design2.content.images?.length || 0) - (design1.content.images?.length || 0);
      if (copyDiff !== 0) {
        details.push(`${copyDiff > 0 ? 'Added' : 'Removed'} ${Math.abs(copyDiff)} copy block(s)`);
      }
      if (imagesDiff !== 0) {
        details.push(`${imagesDiff > 0 ? 'Added' : 'Removed'} ${Math.abs(imagesDiff)} image(s)`);
      }
      contentChanges = 1;
    }

    return {
      layoutChanges,
      uiChanges,
      uxChanges,
      animationChanges,
      contentChanges,
      details,
    };
  }

  // ==========================================================================
  // Smart Inspiration State Management
  // ==========================================================================

  /**
   * Initialize inspiration state for a run with given settings.
   */
  initializeInspirationState(runId: string, settings?: Partial<InspirationSettings>): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.inspirationState = {
      ...DEFAULT_INSPIRATION_STATE,
      settings: {
        ...DEFAULT_INSPIRATION_STATE.settings,
        ...settings,
      },
    };
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Get the inspiration state for a run.
   */
  getInspirationState(runId: string): RunInspirationState | undefined {
    const run = this.runs.get(runId);
    return run?.metadata.inspirationState;
  }

  /**
   * Update inspiration settings for a run.
   */
  setInspirationSettings(runId: string, settings: Partial<InspirationSettings>): void {
    const run = this.runs.get(runId);
    if (!run) return;

    if (!run.metadata.inspirationState) {
      this.initializeInspirationState(runId, settings);
      return;
    }

    run.metadata.inspirationState.settings = {
      ...run.metadata.inspirationState.settings,
      ...settings,
    };
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Update inspiration phase status.
   */
  setInspirationStatus(runId: string, status: InspirationPhaseStatus, error?: string): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.status = status;
    if (error) {
      run.metadata.inspirationState.error = error;
    }
    if (status === 'ready' || status === 'skipped') {
      run.metadata.inspirationState.completedAt = new Date().toISOString();
    }
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Start the inspiration discovery phase.
   */
  startInspirationPhase(runId: string): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.status = 'detecting';
    run.metadata.inspirationState.startedAt = new Date().toISOString();
    run.metadata.inspirationState.error = undefined;
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Add detected page types from the classification phase.
   */
  setDetectedPageTypes(runId: string, pageTypes: DetectedPageType[]): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.pageTypes = pageTypes;
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Add a single detected page type.
   */
  addDetectedPageType(runId: string, pageType: DetectedPageType): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.pageTypes.push(pageType);
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Add discovered inspirations from the discovery phase.
   */
  setDiscoveredInspirations(runId: string, inspirations: DiscoveredInspiration[]): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.inspirations = inspirations;
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Add a single discovered inspiration.
   */
  addDiscoveredInspiration(runId: string, inspiration: DiscoveredInspiration): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.inspirations.push(inspiration);
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Update status of a discovered inspiration (approve/reject).
   */
  updateInspirationStatus(
    runId: string,
    inspirationId: string,
    status: 'approved' | 'rejected'
  ): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return false;

    const inspiration = run.metadata.inspirationState.inspirations.find(
      i => i.id === inspirationId
    );
    if (!inspiration) return false;

    inspiration.status = status;
    inspiration.updatedAt = new Date().toISOString();
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
    return true;
  }

  /**
   * Remove a discovered inspiration.
   */
  removeInspiration(runId: string, inspirationId: string): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return false;

    const initialLength = run.metadata.inspirationState.inspirations.length;
    run.metadata.inspirationState.inspirations = run.metadata.inspirationState.inspirations.filter(
      i => i.id !== inspirationId
    );

    if (run.metadata.inspirationState.inspirations.length < initialLength) {
      this.saveRunsToDisk();
      eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
      return true;
    }
    return false;
  }

  /**
   * Update inspiration discovery progress.
   */
  setInspirationProgress(
    runId: string,
    progress: NonNullable<RunInspirationState['progress']>
  ): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return;

    run.metadata.inspirationState.progress = progress;
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * Get approved inspirations for a run, optionally filtered by page type.
   */
  getApprovedInspirations(runId: string, pageType?: string): DiscoveredInspiration[] {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return [];

    let inspirations = run.metadata.inspirationState.inspirations.filter(
      i => i.status === 'approved'
    );

    if (pageType) {
      inspirations = inspirations.filter(i => i.pageType === pageType);
    }

    return inspirations;
  }

  /**
   * Check if all inspirations have been reviewed (none pending).
   */
  areAllInspirationsReviewed(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.inspirationState) return true;

    return run.metadata.inspirationState.inspirations.every(
      i => i.status !== 'pending'
    );
  }

  /**
   * Get screenshot paths for a specific page.
   */
  getScreenshotPaths(runId: string, pagePath: string): string[] {
    const run = this.runs.get(runId);
    if (!run) return [];

    // Filter screenshots that match the page path
    const screenshots = run.metadata.artifacts?.screenshots || [];
    return screenshots.filter(s => {
      // Extract page path from screenshot filename
      // Typical format: qa/screenshots/page-path_breakpoint.png
      const normalizedPath = pagePath.replace(/\//g, '-').replace(/^-/, '');
      return s.includes(normalizedPath);
    });
  }

  // ==========================================================================
  // Competitor Analysis State Management
  // ==========================================================================

  /**
   * Initialize competitor state for a run with given settings.
   */
  initializeCompetitorState(runId: string, settings?: Partial<CompetitorSettings>): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.competitorState = {
      ...DEFAULT_COMPETITOR_STATE,
      settings: {
        ...DEFAULT_COMPETITOR_STATE.settings,
        ...settings,
      },
    };
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Get the competitor state for a run.
   */
  getCompetitorState(runId: string): RunCompetitorState | undefined {
    const run = this.runs.get(runId);
    return run?.metadata.competitorState;
  }

  /**
   * Update competitor settings for a run.
   */
  setCompetitorSettings(runId: string, settings: Partial<CompetitorSettings>): void {
    const run = this.runs.get(runId);
    if (!run) return;

    if (!run.metadata.competitorState) {
      this.initializeCompetitorState(runId, settings);
      return;
    }

    run.metadata.competitorState.settings = {
      ...run.metadata.competitorState.settings,
      ...settings,
    };
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Update competitor phase status.
   */
  setCompetitorStatus(runId: string, status: CompetitorPhaseStatus, error?: string): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.status = status;
    if (error) {
      run.metadata.competitorState.error = error;
    }
    if (status === 'ready' || status === 'skipped') {
      run.metadata.competitorState.completedAt = new Date().toISOString();
    }
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Start the competitor analysis phase.
   */
  startCompetitorPhase(runId: string): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.status = 'discovering';
    run.metadata.competitorState.startedAt = new Date().toISOString();
    run.metadata.competitorState.error = undefined;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Add discovered competitors.
   */
  setDiscoveredCompetitors(runId: string, competitors: CompetitorSite[]): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.competitors = competitors;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Add a single competitor site.
   */
  addCompetitor(runId: string, competitor: CompetitorSite): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.competitors.push(competitor);
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Update status of a competitor site (approve/reject).
   */
  updateCompetitorSiteStatus(
    runId: string,
    siteId: string,
    status: 'approved' | 'rejected'
  ): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return false;

    const competitor = run.metadata.competitorState.competitors.find(
      c => c.id === siteId
    );
    if (!competitor) return false;

    competitor.status = status;
    competitor.updatedAt = new Date().toISOString();
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
    return true;
  }

  /**
   * Update competitor site processing status.
   */
  updateCompetitorProcessingStatus(
    runId: string,
    siteId: string,
    status: CompetitorSite['status'],
    error?: string
  ): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return false;

    const competitor = run.metadata.competitorState.competitors.find(
      c => c.id === siteId
    );
    if (!competitor) return false;

    competitor.status = status;
    competitor.updatedAt = new Date().toISOString();
    if (error) {
      competitor.error = error;
    }
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
    return true;
  }

  /**
   * Remove a competitor site.
   */
  removeCompetitor(runId: string, siteId: string): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return false;

    const initialLength = run.metadata.competitorState.competitors.length;
    run.metadata.competitorState.competitors = run.metadata.competitorState.competitors.filter(
      c => c.id !== siteId
    );

    // Also remove its knowledge base if exists
    if (run.metadata.competitorState.knowledgeBases[siteId]) {
      delete run.metadata.competitorState.knowledgeBases[siteId];
    }

    if (run.metadata.competitorState.competitors.length < initialLength) {
      this.saveRunsToDisk();
      eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
      return true;
    }
    return false;
  }

  /**
   * Set knowledge base for a competitor.
   */
  setCompetitorKnowledgeBase(
    runId: string,
    siteId: string,
    knowledgeBase: CompetitorKnowledgeBase
  ): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.knowledgeBases[siteId] = knowledgeBase;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Get knowledge base for a competitor.
   */
  getCompetitorKnowledgeBase(
    runId: string,
    siteId: string
  ): CompetitorKnowledgeBase | undefined {
    const run = this.runs.get(runId);
    return run?.metadata.competitorState?.knowledgeBases[siteId];
  }

  /**
   * Set industry benchmark.
   */
  setIndustryBenchmark(runId: string, benchmark: IndustryBenchmark): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.industryBenchmark = benchmark;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Get industry benchmark.
   */
  getIndustryBenchmark(runId: string): IndustryBenchmark | undefined {
    const run = this.runs.get(runId);
    return run?.metadata.competitorState?.industryBenchmark;
  }

  /**
   * Update competitor analysis progress.
   */
  setCompetitorProgress(
    runId: string,
    progress: NonNullable<RunCompetitorState['progress']>
  ): void {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return;

    run.metadata.competitorState.progress = progress;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Get approved competitors for a run.
   */
  getApprovedCompetitors(runId: string): CompetitorSite[] {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return [];

    return run.metadata.competitorState.competitors.filter(
      c => c.status === 'approved' || c.status === 'completed'
    );
  }

  /**
   * Check if all competitors have been reviewed (none pending).
   */
  areAllCompetitorsReviewed(runId: string): boolean {
    const run = this.runs.get(runId);
    if (!run?.metadata.competitorState) return true;

    return run.metadata.competitorState.competitors.every(
      c => c.status !== 'pending'
    );
  }

  /**
   * Set the entire competitor state for a run (used when loading saved analyses).
   */
  setCompetitorState(runId: string, state: RunCompetitorState): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.competitorState = state;
    this.saveRunsToDisk();
    eventEmitter.emitCompetitorUpdate(runId, run.metadata.competitorState);
  }

  /**
   * Set the entire inspiration state for a run (used when loading saved analyses).
   */
  setInspirationState(runId: string, state: RunInspirationState): void {
    const run = this.runs.get(runId);
    if (!run) return;

    run.metadata.inspirationState = state;
    this.saveRunsToDisk();
    eventEmitter.emitInspirationUpdate(runId, run.metadata.inspirationState);
  }

  /**
   * List all runs.
   */
  listRuns(options?: {
    status?: RunStatus;
    limit?: number;
    offset?: number;
  }): { runs: RunListItem[]; total: number } {
    let runs = Array.from(this.runs.values()).map((r) => ({
      id: r.metadata.id,
      status: r.metadata.status,
      mode: r.metadata.config.mode,
      targetUrl: r.metadata.config.targetUrl,
      codebasePath: r.metadata.config.codebasePath,
      projectName: r.metadata.config.projectName,
      startedAt: r.metadata.startedAt,
      endedAt: r.metadata.endedAt,
      durationMs: r.metadata.durationMs,
      issueCount: r.metadata.issueCount,
    }));

    // Filter by status
    if (options?.status) {
      runs = runs.filter((r) => r.status === options.status);
    }

    // Sort by start time descending
    runs.sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );

    const total = runs.length;

    // Paginate
    const offset = options?.offset || 0;
    const limit = options?.limit || 20;
    runs = runs.slice(offset, offset + limit);

    return { runs, total };
  }

  /**
   * Delete a run.
   */
  deleteRun(runId: string): boolean {
    const deleted = this.runs.delete(runId);
    if (deleted) {
      eventEmitter.clearHistory(runId);
      this.saveRunsToDisk();
    }
    return deleted;
  }

  // ==========================================================================
  // Private helpers
  // ==========================================================================

  private generateRunId(): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const random = Math.random().toString(36).substring(2, 8);
    return `run-${timestamp}-${random}`;
  }

  private initializePhases(mode: string): PhaseProgress[] {
    const phases: PhaseProgress[] = [
      { id: 'crawl', name: 'Link Discovery', type: 'crawl', status: 'pending' },
      { id: 'capture', name: 'Screenshot Capture', type: 'capture', status: 'pending' },
      { id: 'checkers', name: 'Quality Checks', type: 'checker', status: 'pending' },
    ];

    if (mode !== 'smoke') {
      phases.push(
        { id: 'phase1', name: 'Page Review', type: 'ai-analysis', status: 'pending' },
        { id: 'phase2', name: 'Site Context', type: 'ai-analysis', status: 'pending' },
        { id: 'phase3', name: 'Optimization', type: 'ai-analysis', status: 'pending' },
        { id: 'phase4', name: 'Enhanced Critique', type: 'ai-analysis', status: 'pending' },
        { id: 'phase1c', name: 'Copy Analysis', type: 'ai-analysis', status: 'pending' },
        { id: 'phase2c', name: 'Site Messaging', type: 'ai-analysis', status: 'pending' },
        { id: 'phase3c', name: 'Copy Recommendations', type: 'ai-analysis', status: 'pending' },
        { id: 'phase4c', name: 'Copywriting Proposal', type: 'ai-analysis', status: 'pending' }
      );
    }

    // Output phases
    phases.push(
      { id: 'synthesis', name: 'Issue Synthesis', type: 'synthesis', status: 'pending' },
      { id: 'report', name: 'Report Generation', type: 'report', status: 'pending' }
    );

    // Smart Inspiration phases (page type detection + reference discovery)
    phases.push(
      { id: 'inspiration-detect', name: 'Page Type Detection', type: 'inspiration', status: 'pending' },
      { id: 'inspiration-discover', name: 'Reference Discovery', type: 'inspiration', status: 'pending' },
      { id: 'inspiration-review', name: 'Inspiration Review', type: 'inspiration', status: 'pending' }
    );

    // Competitor Analysis phases
    phases.push(
      { id: 'competitor-discover', name: 'Competitor Discovery', type: 'competitor', status: 'pending' },
      { id: 'competitor-review', name: 'Competitor Review', type: 'competitor', status: 'pending' },
      { id: 'competitor-crawl', name: 'Competitor Crawling', type: 'competitor', status: 'pending' },
      { id: 'competitor-capture', name: 'Screenshot Capture', type: 'competitor', status: 'pending' },
      { id: 'competitor-analyze', name: 'Competitor Analysis', type: 'competitor', status: 'pending' },
      { id: 'competitor-benchmark', name: 'Industry Benchmark', type: 'competitor', status: 'pending' }
    );

    // Planning phases (for sitemap and implementation planning)
    phases.push(
      { id: 'sitemap', name: 'Sitemap Generation', type: 'planning', status: 'pending' },
      { id: 'plan', name: 'Implementation Plan', type: 'planning', status: 'pending' }
    );

    // Designer phases (for page design generation)
    phases.push(
      { id: 'page-design', name: 'Page Design', type: 'designer', status: 'pending' },
      { id: 'assets', name: 'Asset Generation', type: 'designer', status: 'pending' },
      { id: 'preview', name: 'Preview Generation', type: 'designer', status: 'pending' }
    );

    // Approval phases (for review and export)
    phases.push(
      { id: 'review', name: 'Design Review', type: 'approval', status: 'pending' },
      { id: 'export', name: 'Export', type: 'approval', status: 'pending' }
    );

    return phases;
  }

  private emptyIssueCount(): IssueCount {
    return {
      total: 0,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
      new: 0,
      regression: 0,
      resolved: 0,
    };
  }

  private emptyArtifactManifest(): ArtifactManifest {
    return {
      screenshots: [],
      reports: [],
      diffs: [],
      baselines: [],
    };
  }
}

// Singleton instance
export const runManager = new RunManager();

// Export type for external use
export type { RunManager };
