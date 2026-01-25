/**
 * DesignForge Clone Manager
 *
 * Manages clone state, orchestrates the cloning workflow, and provides
 * real-time progress events.
 *
 * @module designforge/lib/clone/clone-manager
 */

import { join } from 'path';
import { mkdir, writeFile, readFile, readdir, rm } from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'crypto';
import { spawn, type ChildProcess } from 'child_process';
import { createServer } from 'net';
import type {
  CloneConfig,
  CloneStatus,
  CloneProgress,
  CloneMetadata,
  CloneState,
  ExtractedPage,
  ExtractedBrand,
  AssetManifest,
  GeneratedProject,
  CloneEvent,
  CloneEventType,
  CloneSource,
  RepoSource,
} from '../types/clone';
import {
  isRepoSource,
  normalizeCloneSource,
  getEffectiveSourceUrl,
} from '../types/clone';
import {
  ExtractionOrchestrator,
  toExtractedPage,
  toExtractedBrand,
  type SiteExtractionResult,
} from './extractors';
import {
  CloneCaptureOrchestrator,
  type CloneCaptureConfig,
} from './clone-capture-orchestrator';
import {
  AssetManager,
  type AssetCollectionResult,
} from './assets';
import {
  NextJSGenerator,
  type NextJSGeneratorConfig,
} from './generators';
import {
  captureAndCompare,
  type ComparisonReport,
} from '../browser';
import {
  RepoExtractionOrchestrator,
} from './repo-extractors';
import {
  CloneVisualValidator,
  formatValidationReport,
  type CloneValidationResult,
} from './validation/clone-visual-validator';

// =============================================================================
// Types
// =============================================================================

export interface CloneManagerConfig {
  /** Base directory for all clones */
  baseDir: string;
}

/** Checkpoint data for crash recovery */
export interface CloneCheckpoint {
  /** Current phase when checkpoint was saved */
  phase: 'extracting' | 'downloading-assets' | 'generating' | 'verifying' | 'complete';
  /** Timestamp of checkpoint */
  timestamp: string;
  /** Clone status at checkpoint */
  status: CloneStatus;
  /** Progress percentage */
  progress: number;
  /** Number of pages extracted */
  extractedPages: number;
  /** Number of assets downloaded */
  downloadedAssets: number;
  /** Total assets to download */
  assetsTotal: number;
}

export type CloneEventHandler = (event: CloneEvent) => void;

// =============================================================================
// Clone Manager
// =============================================================================

export class CloneManager {
  private baseDir: string;
  private clonesDir: string;
  private clones: Map<string, CloneState> = new Map();
  private eventHandlers: Map<string, CloneEventHandler[]> = new Map();
  private globalEventHandlers: CloneEventHandler[] = [];

  /** Active operations for locking */
  private activeOperations: Map<string, Promise<void>> = new Map();

  /** Debounced metadata save timers */
  private metadataSaveTimers: Map<string, NodeJS.Timeout> = new Map();
  /** Pending metadata saves */
  private pendingMetadataSaves: Map<string, CloneMetadata> = new Map();
  /** Debounce delay for metadata saves in ms */
  private readonly METADATA_SAVE_DEBOUNCE_MS = 5000;

  /** Active generated site servers for verification */
  private generatedServers: Map<string, { process: ChildProcess; port: number }> = new Map();

  constructor(config: CloneManagerConfig) {
    this.baseDir = config.baseDir;
    this.clonesDir = join(config.baseDir, 'clones');
  }

  /**
   * Initialize the clone manager.
   */
  async initialize(): Promise<void> {
    await mkdir(this.clonesDir, { recursive: true });
    await this.loadExistingClones();
  }

  /**
   * Load existing clones from disk.
   */
  private async loadExistingClones(): Promise<void> {
    if (!existsSync(this.clonesDir)) return;

    const entries = await readdir(this.clonesDir, { withFileTypes: true });

    for (const entry of entries) {
      if (entry.isDirectory()) {
        const metadataPath = join(this.clonesDir, entry.name, 'metadata.json');
        if (existsSync(metadataPath)) {
          try {
            const data = await readFile(metadataPath, 'utf-8');
            const metadata = JSON.parse(data) as CloneMetadata;
            this.clones.set(metadata.id, { metadata, pages: [] });
          } catch (error) {
            console.error(`[CloneManager] Failed to load clone ${entry.name}:`, error);
          }
        }
      }
    }
  }

  /**
   * Subscribe to events for a specific clone.
   */
  subscribe(cloneId: string, handler: CloneEventHandler): () => void {
    const handlers = this.eventHandlers.get(cloneId) || [];
    handlers.push(handler);
    this.eventHandlers.set(cloneId, handlers);

    return () => {
      const current = this.eventHandlers.get(cloneId) || [];
      const index = current.indexOf(handler);
      if (index !== -1) {
        current.splice(index, 1);
      }
    };
  }

  /**
   * Subscribe to all clone events.
   */
  subscribeAll(handler: CloneEventHandler): () => void {
    this.globalEventHandlers.push(handler);
    return () => {
      const index = this.globalEventHandlers.indexOf(handler);
      if (index !== -1) {
        this.globalEventHandlers.splice(index, 1);
      }
    };
  }

  /**
   * Emit a clone event.
   */
  private emit(event: CloneEvent): void {
    // Clone-specific handlers
    const handlers = this.eventHandlers.get(event.cloneId) || [];
    for (const handler of handlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[CloneManager] Event handler error:', error);
      }
    }

    // Global handlers
    for (const handler of this.globalEventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[CloneManager] Global handler error:', error);
      }
    }
  }

  /**
   * Acquire a lock for a clone operation.
   * Waits for any existing operation to complete before proceeding.
   */
  private async acquireLock(cloneId: string): Promise<() => void> {
    // Wait for any existing operation to complete
    const existing = this.activeOperations.get(cloneId);
    if (existing) {
      try {
        await existing;
      } catch {
        // Ignore errors from previous operation
      }
    }

    // Create new lock
    let releaseLock: () => void;
    const lockPromise = new Promise<void>(resolve => {
      releaseLock = resolve;
    });

    this.activeOperations.set(cloneId, lockPromise);

    return () => {
      releaseLock!();
      this.activeOperations.delete(cloneId);
    };
  }

  /**
   * Check if a clone operation is currently in progress.
   */
  isOperationInProgress(cloneId: string): boolean {
    return this.activeOperations.has(cloneId);
  }

  /**
   * Create a new clone.
   */
  async createClone(config: CloneConfig): Promise<CloneMetadata> {
    const cloneId = randomUUID();
    const cloneDir = join(this.clonesDir, cloneId);

    // Normalize and extract source information
    const source = normalizeCloneSource(config);
    let sourceUrl: string;
    let domain: string;

    if (source.type === 'url') {
      sourceUrl = source.url;
      domain = new URL(source.url).hostname;
    } else {
      // For repo sources, use local path or git URL as identifier
      sourceUrl = source.localPath
        ? `file://${source.localPath}`
        : source.gitUrl!;
      domain = source.localPath
        ? 'local-repo'
        : new URL(source.gitUrl!).pathname.replace(/^\//, '').replace(/\.git$/, '');
    }

    const metadata: CloneMetadata = {
      id: cloneId,
      config,
      status: 'pending',
      progress: {
        status: 'pending',
        phase: 'Initializing',
        progress: 0,
        message: 'Clone created',
        pagesDiscovered: 0,
        pagesProcessed: 0,
        assetsDownloaded: 0,
        assetsTotal: 0,
      },
      sourceUrl,
      sourceDomain: domain,
      totalPages: 0,
      totalAssets: 0,
      totalSizeBytes: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const state: CloneState = {
      metadata,
      pages: [],
    };

    // Create directory and save metadata
    await mkdir(cloneDir, { recursive: true });
    await this.saveMetadata(metadata);

    this.clones.set(cloneId, state);

    this.emit({
      type: 'clone:created',
      cloneId,
      timestamp: new Date().toISOString(),
      data: { metadata },
    });

    return metadata;
  }

  /**
   * Start cloning process.
   */
  async startClone(cloneId: string): Promise<void> {
    const release = await this.acquireLock(cloneId);

    try {
      await this.executeClone(cloneId);
    } finally {
      release();
    }
  }

  /**
   * Internal clone execution (called with lock held).
   * Routes to URL or repo-based extraction based on source type.
   */
  private async executeClone(cloneId: string): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) {
      throw new Error(`Clone not found: ${cloneId}`);
    }

    const { metadata } = state;

    // Normalize source for routing
    const source = normalizeCloneSource(metadata.config);

    // Route to appropriate execution method
    if (source.type === 'repo') {
      // Type assertion needed because Zod's .refine() breaks discriminated union inference
      return this.executeRepoClone(cloneId, source as RepoSource);
    }

    return this.executeUrlClone(cloneId, source.url);
  }

  /**
   * Execute URL-based clone using CloneCaptureOrchestrator.
   *
   * This combines crawling, capture with stability controls, and extraction
   * into a single browser session for robust cloning.
   */
  private async executeUrlClone(cloneId: string, sourceUrl: string): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) {
      throw new Error(`Clone not found: ${cloneId}`);
    }

    const { metadata } = state;
    const cloneDir = join(this.clonesDir, cloneId);

    // Track all subscriptions for cleanup
    const subscriptions: Array<() => void> = [];

    try {
      // Update status
      await this.updateStatus(cloneId, 'crawling', 'Crawling website', 5);
      metadata.startedAt = new Date().toISOString();

      this.emit({
        type: 'clone:started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      // Phase 1: Capture and Extract using CloneCaptureOrchestrator
      // This combines crawling, stability controls, lazy loading, and extraction
      await this.updateStatus(cloneId, 'extracting', 'Discovering and extracting pages', 10);

      const captureConfig: CloneCaptureConfig = {
        cloneId,
        baseUrl: sourceUrl,
        outputDir: join(cloneDir, 'extracted'),
        cloneConfig: metadata.config,
        // Capture options
        breakpoints: ['desktop'],
        stabilityOptions: {
          disableAnimations: true,
          disableTransitions: true,
          waitForFonts: true,
          waitForImages: true,
        },
        // Crawl options
        maxPages: metadata.config.maxPages,
        maxDepth: metadata.config.maxDepth,
        resolveDynamicRoutes: true,
      };

      const captureOrchestrator = new CloneCaptureOrchestrator(captureConfig);

      // Subscribe to capture events
      const unsubscribeCapture = captureOrchestrator.on((event) => {
        if (event.type === 'capture:discovery-completed') {
          state.metadata.progress.pagesDiscovered = event.data?.pagesDiscovered ?? 0;
        }
        if (event.type === 'capture:page-completed') {
          state.metadata.progress.pagesProcessed = event.data?.pagesProcessed ?? 0;
          this.emit({
            type: 'clone:page-extracted',
            cloneId,
            timestamp: event.timestamp,
            data: {
              pageId: event.data?.pageId,
              url: event.data?.url,
              progress: event.data?.progress,
            },
          });
        }
      });
      subscriptions.push(unsubscribeCapture);

      // Execute capture + extraction
      const captureResult = await captureOrchestrator.execute();
      const siteExtraction = captureResult.extraction;

      // Convert to ExtractedPage format
      state.pages = siteExtraction.pages
        .filter(p => p.success)
        .map((p, i) => toExtractedPage(p, Math.min(i, metadata.config.maxDepth)));

      state.brand = siteExtraction.brand
        ? toExtractedBrand(siteExtraction.brand, siteExtraction.combinedCSS)
        : undefined;

      metadata.totalPages = state.pages.length;
      metadata.siteName = siteExtraction.siteName;

      await this.updateStatus(cloneId, 'extracting', 'Content extracted', 40);
      await this.saveCheckpoint(cloneId, 'extracting');

      // Phase 2: Download assets
      if (metadata.config.downloadAssets) {
        await this.updateStatus(cloneId, 'downloading-assets', 'Downloading assets', 45);

        const assetManager = new AssetManager({
          cloneId,
          baseUrl: sourceUrl,
          outputDir: join(cloneDir, 'extracted'),
          cloneConfig: metadata.config,
        });

        const unsubscribeAssets = assetManager.on((event) => {
          if (event.type === 'assets:download-progress' && event.data?.progress) {
            state.metadata.progress.assetsDownloaded = event.data.progress.completed;
            state.metadata.progress.assetsTotal = event.data.progress.total;

            this.emit({
              type: 'clone:asset-downloaded',
              cloneId,
              timestamp: event.timestamp,
              data: event.data,
            });
          }
        });
        subscriptions.push(unsubscribeAssets);

        await assetManager.initialize();

        const assetCollection = assetManager.collectAssets(siteExtraction.pages);
        state.metadata.progress.assetsTotal = assetCollection.urls.length;

        await assetManager.downloadAssets(assetCollection, {
          parallel: true,
          concurrency: metadata.config.assetDownloadConcurrency ?? 10,
        });
        state.assetManifest = await assetManager.generateManifest();

        metadata.totalAssets = state.assetManifest.totalAssets;
        metadata.totalSizeBytes = state.assetManifest.totalSizeBytes;

        await this.updateStatus(cloneId, 'downloading-assets', 'Assets downloaded', 60);
        await this.saveCheckpoint(cloneId, 'downloading-assets');
      }

      // Phase 3: Generate Next.js project
      await this.updateStatus(cloneId, 'generating', 'Generating Next.js project', 65);

      this.emit({
        type: 'clone:generation-started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      const generator = new NextJSGenerator({
        cloneId,
        outputDir: join(cloneDir, 'generated'),
        cloneConfig: metadata.config,
        siteExtraction,
        assetManifest: state.assetManifest,
        brand: siteExtraction.brand,
      });

      const unsubscribeGenerator = generator.on((event) => {
        if (event.type === 'generation:progress' && event.data?.progress) {
          const progress = 65 + Math.round(event.data.progress * 0.25);
          this.updateProgress(cloneId, progress, event.data.phase || 'Generating');
        }
      });
      subscriptions.push(unsubscribeGenerator);

      state.generatedProject = await generator.generate();

      this.emit({
        type: 'clone:generation-complete',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      await this.updateStatus(cloneId, 'generating', 'Project generated', 90);
      await this.saveCheckpoint(cloneId, 'generating');

      // Phase 4: Visual verification (optional)
      if (metadata.config.enableVerification) {
        await this.runVerification(cloneId, state);
        await this.saveCheckpoint(cloneId, 'verifying');
      }

      // Complete
      await this.updateStatus(cloneId, 'ready', 'Clone complete', 100);
      metadata.completedAt = new Date().toISOString();

      await this.saveState(state);
      await this.saveCheckpoint(cloneId, 'complete');

      this.emit({
        type: 'clone:complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { metadata },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await this.updateStatus(cloneId, 'failed', errorMessage, 0);
      metadata.error = errorMessage;

      await this.saveMetadata(metadata);

      this.emit({
        type: 'clone:failed',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { error: errorMessage },
      });

      throw error;
    } finally {
      // Clean up all subscriptions
      for (const unsubscribe of subscriptions) {
        try {
          unsubscribe();
        } catch (err) {
          console.error('[CloneManager] Error unsubscribing:', err);
        }
      }
    }
  }

  /**
   * Execute repo-based clone.
   */
  private async executeRepoClone(cloneId: string, source: RepoSource): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) {
      throw new Error(`Clone not found: ${cloneId}`);
    }

    const { metadata } = state;
    const cloneDir = join(this.clonesDir, cloneId);

    // Track all subscriptions for cleanup
    const subscriptions: Array<() => void> = [];
    let tempRepoDir: string | undefined;

    try {
      // Update status
      await this.updateStatus(cloneId, 'crawling', 'Preparing repository', 5);
      metadata.startedAt = new Date().toISOString();

      this.emit({
        type: 'clone:started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      // Phase 1: Prepare repo (clone if git URL)
      const repoPath = await this.prepareRepo(source, cloneId);
      if (source.gitUrl) {
        tempRepoDir = repoPath; // Track for cleanup
      }

      // Phase 2: Extract content from repository
      await this.updateStatus(cloneId, 'extracting', 'Analyzing repository', 10);

      const repoOrchestrator = new RepoExtractionOrchestrator({
        cloneId,
        repoPath,
        appDirectory: source.appDirectory,
        outputDir: join(cloneDir, 'extracted'),
      });

      // Subscribe to extraction events
      const unsubscribeExtraction = repoOrchestrator.on((event) => {
        if (event.type === 'repo:page-extracted') {
          state.metadata.progress.pagesProcessed++;
          this.emit({
            type: 'clone:page-extracted',
            cloneId,
            timestamp: event.timestamp,
            data: event.data,
          });
        }
      });
      subscriptions.push(unsubscribeExtraction);

      await repoOrchestrator.initialize();
      const siteExtraction = await repoOrchestrator.extract();
      await repoOrchestrator.close();

      // Convert to ExtractedPage format
      state.pages = siteExtraction.pages
        .filter(p => p.success)
        .map((p, i) => toExtractedPage(p, Math.min(i, metadata.config.maxDepth)));

      state.brand = siteExtraction.brand
        ? toExtractedBrand(siteExtraction.brand, siteExtraction.combinedCSS)
        : undefined;

      metadata.totalPages = state.pages.length;
      metadata.siteName = siteExtraction.siteName;
      state.metadata.progress.pagesDiscovered = siteExtraction.pages.length;

      await this.updateStatus(cloneId, 'extracting', 'Repository analyzed', 40);
      await this.saveCheckpoint(cloneId, 'extracting');

      // Phase 3: Copy assets from repo's public directory
      if (metadata.config.downloadAssets) {
        await this.updateStatus(cloneId, 'downloading-assets', 'Copying assets from repository', 45);

        const assetManager = new AssetManager({
          cloneId,
          baseUrl: `file://${repoPath}`,
          outputDir: join(cloneDir, 'extracted'),
          cloneConfig: metadata.config,
        });

        await assetManager.initialize();

        // Use repo-specific asset collection
        const assetCollection = await assetManager.collectAssetsFromRepo(repoPath);
        state.metadata.progress.assetsTotal = assetCollection.urls.length;

        // Copy assets from repo instead of downloading
        await assetManager.copyRepoAssets(repoPath, assetCollection);
        state.assetManifest = await assetManager.generateManifest();

        metadata.totalAssets = state.assetManifest.totalAssets;
        metadata.totalSizeBytes = state.assetManifest.totalSizeBytes;

        await this.updateStatus(cloneId, 'downloading-assets', 'Assets copied', 60);
        await this.saveCheckpoint(cloneId, 'downloading-assets');
      }

      // Phase 4: Generate Next.js project
      await this.updateStatus(cloneId, 'generating', 'Generating Next.js project', 65);

      this.emit({
        type: 'clone:generation-started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      const generator = new NextJSGenerator({
        cloneId,
        outputDir: join(cloneDir, 'generated'),
        cloneConfig: metadata.config,
        siteExtraction,
        assetManifest: state.assetManifest,
        brand: siteExtraction.brand,
      });

      const unsubscribeGenerator = generator.on((event) => {
        if (event.type === 'generation:progress' && event.data?.progress) {
          const progress = 65 + Math.round(event.data.progress * 0.25);
          this.updateProgress(cloneId, progress, event.data.phase || 'Generating');
        }
      });
      subscriptions.push(unsubscribeGenerator);

      state.generatedProject = await generator.generate();

      this.emit({
        type: 'clone:generation-complete',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      await this.updateStatus(cloneId, 'generating', 'Project generated', 90);
      await this.saveCheckpoint(cloneId, 'generating');

      // Phase 5: Visual verification (optional)
      // For repo sources, use verificationUrl if provided
      if (metadata.config.enableVerification && metadata.config.verificationUrl) {
        await this.runVerificationWithUrl(cloneId, state, metadata.config.verificationUrl);
        await this.saveCheckpoint(cloneId, 'verifying');
      }

      // Complete
      await this.updateStatus(cloneId, 'ready', 'Clone complete', 100);
      metadata.completedAt = new Date().toISOString();

      await this.saveState(state);
      await this.saveCheckpoint(cloneId, 'complete');

      this.emit({
        type: 'clone:complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { metadata },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await this.updateStatus(cloneId, 'failed', errorMessage, 0);
      metadata.error = errorMessage;

      await this.saveMetadata(metadata);

      this.emit({
        type: 'clone:failed',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { error: errorMessage },
      });

      throw error;
    } finally {
      // Clean up all subscriptions
      for (const unsubscribe of subscriptions) {
        try {
          unsubscribe();
        } catch (err) {
          console.error('[CloneManager] Error unsubscribing:', err);
        }
      }

      // Clean up temp git clone if applicable
      if (tempRepoDir && existsSync(tempRepoDir)) {
        try {
          await rm(tempRepoDir, { recursive: true, force: true });
        } catch (err) {
          console.error('[CloneManager] Failed to cleanup temp repo:', err);
        }
      }
    }
  }

  /**
   * Prepare repository for extraction.
   * Clones from git URL if needed, or validates local path.
   */
  private async prepareRepo(source: RepoSource, cloneId: string): Promise<string> {
    if (source.localPath) {
      // Validate local path exists
      if (!existsSync(source.localPath)) {
        throw new Error(`Repository path does not exist: ${source.localPath}`);
      }
      return source.localPath;
    }

    if (source.gitUrl) {
      // Clone to temp directory
      const tempDir = join(this.clonesDir, 'temp', cloneId);
      await mkdir(tempDir, { recursive: true });

      console.log(`[CloneManager] Cloning repository from ${source.gitUrl} to ${tempDir}`);

      return new Promise((resolve, reject) => {
        const args = ['clone', '--depth', '1', '--branch', source.branch, source.gitUrl!, tempDir];
        const gitProcess = spawn('git', args, {
          stdio: 'pipe',
        });

        let stderr = '';
        gitProcess.stderr?.on('data', (data) => {
          stderr += data.toString();
        });

        gitProcess.on('close', (code) => {
          if (code === 0) {
            resolve(tempDir);
          } else {
            reject(new Error(`Git clone failed with code ${code}: ${stderr}`));
          }
        });
        gitProcess.on('error', reject);
      });
    }

    throw new Error('No valid source path provided');
  }

  /**
   * Run verification comparing generated site to a specified URL.
   * Used for repo-based clones where the original URL is different from source.
   */
  private async runVerificationWithUrl(
    cloneId: string,
    state: CloneState,
    originalUrl: string
  ): Promise<void> {
    await this.updateStatus(cloneId, 'verifying', 'Running visual verification', 92);

    this.emit({
      type: 'clone:verification-started',
      cloneId,
      timestamp: new Date().toISOString(),
    });

    const generatedDir = state.generatedProject?.directory;
    let serverPort: number | undefined;

    try {
      if (!generatedDir) {
        console.warn('[CloneManager] No generated project to verify');
        state.metadata.verificationPassed = true;
        return;
      }

      const pages = state.pages.map(p => ({ path: p.path }));
      if (pages.length === 0) {
        state.metadata.verificationPassed = true;
        return;
      }

      // Check if npm dependencies are installed
      const nodeModulesPath = join(generatedDir, 'node_modules');
      if (!existsSync(nodeModulesPath)) {
        await this.updateStatus(cloneId, 'verifying', 'Installing dependencies', 93);
        console.log('[CloneManager] Installing dependencies for generated site...');
        await this.runNpmInstall(generatedDir);
      }

      // Build the generated site
      await this.updateStatus(cloneId, 'verifying', 'Building generated site', 94);
      console.log('[CloneManager] Building generated site...');
      await this.buildGeneratedSite(generatedDir);

      // Find an available port and start the server
      await this.updateStatus(cloneId, 'verifying', 'Starting generated site', 95);
      serverPort = await this.findAvailablePort();
      console.log(`[CloneManager] Starting generated site on port ${serverPort}...`);
      await this.startGeneratedSite(generatedDir, serverPort);

      // Run screenshot comparison against the provided URL
      await this.updateStatus(cloneId, 'verifying', 'Comparing screenshots', 96);
      console.log('[CloneManager] Capturing and comparing screenshots...');

      const threshold = state.metadata.config.verificationThreshold ?? 85;
      const cloneDir = join(this.clonesDir, cloneId);

      const comparison = await captureAndCompare({
        cloneId,
        baseDir: cloneDir,
        originalUrl, // Use the provided verification URL
        generatedUrl: `http://localhost:${serverPort}`,
        pages: pages.slice(0, 5),
        breakpoints: ['desktop'],
        threshold: threshold / 100,
      });

      // Evaluate results
      state.metadata.verificationPassed = comparison.comparison.passed;
      state.verificationReport = {
        passed: comparison.comparison.passed,
        averageSimilarity: comparison.comparison.averageSimilarity,
        results: comparison.comparison.results.map(r => ({
          pageId: r.pageId,
          breakpoint: r.breakpoint,
          similarity: r.similarityScore,
          passed: r.passed,
        })),
      };

      console.log(
        `[CloneManager] Verification ${comparison.comparison.passed ? 'PASSED' : 'FAILED'}: ` +
        `${comparison.comparison.averageSimilarity.toFixed(1)}% average similarity`
      );

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: comparison.comparison.passed,
          similarity: comparison.comparison.averageSimilarity,
        },
      });
    } catch (error) {
      console.error('[CloneManager] Verification error:', error);
      state.metadata.verificationPassed = false;
      state.verificationReport = {
        passed: false,
        averageSimilarity: 0,
        results: [],
        error: error instanceof Error ? error.message : String(error),
      };

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: false,
          error: error instanceof Error ? error.message : String(error),
        },
      });
    } finally {
      if (generatedDir && serverPort) {
        console.log('[CloneManager] Stopping generated site server...');
        await this.stopGeneratedSite(generatedDir);
      }
    }
  }

  /**
   * Discover pages to clone.
   */
  private async discoverPages(
    sourceUrl: string,
    config: CloneConfig
  ): Promise<string[]> {
    // Use the browser module to crawl pages
    const { crawlPageLinks } = await import('../browser');

    const links = await crawlPageLinks(sourceUrl, {
      maxDepth: config.maxDepth,
      maxPages: config.maxPages,
    });

    const urls = [sourceUrl];
    for (const link of links) {
      if (link.internal && !urls.includes(link.url)) {
        urls.push(link.url);
        if (urls.length >= config.maxPages) break;
      }
    }

    return urls;
  }

  /**
   * Update clone status.
   */
  private async updateStatus(
    cloneId: string,
    status: CloneStatus,
    message: string,
    progress: number
  ): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) return;

    state.metadata.status = status;
    state.metadata.progress.status = status;
    state.metadata.progress.phase = message;
    state.metadata.progress.progress = progress;
    state.metadata.progress.message = message;
    state.metadata.updatedAt = new Date().toISOString();

    // Use debounced save (force on terminal states)
    const force = ['ready', 'failed', 'pending'].includes(status);
    await this.debouncedSaveMetadata(state.metadata, force);

    this.emit({
      type: 'clone:progress',
      cloneId,
      timestamp: new Date().toISOString(),
      data: { progress: state.metadata.progress },
    });
  }

  /**
   * Update progress only.
   */
  private async updateProgress(
    cloneId: string,
    progress: number,
    message: string
  ): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) return;

    state.metadata.progress.progress = progress;
    state.metadata.progress.message = message;

    this.emit({
      type: 'clone:progress',
      cloneId,
      timestamp: new Date().toISOString(),
      data: { progress: state.metadata.progress },
    });
  }

  /**
   * Get a clone by ID.
   */
  getClone(cloneId: string): CloneState | undefined {
    return this.clones.get(cloneId);
  }

  /**
   * Get clone metadata by ID.
   */
  getCloneMetadata(cloneId: string): CloneMetadata | undefined {
    return this.clones.get(cloneId)?.metadata;
  }

  /**
   * List all clones.
   */
  listClones(): CloneMetadata[] {
    return Array.from(this.clones.values()).map(s => s.metadata);
  }

  /**
   * Regenerate a clone's Next.js project.
   *
   * Re-runs the code generation phase using existing extraction data.
   * The clone must be in 'ready' or 'failed' state.
   */
  async regenerateClone(cloneId: string): Promise<void> {
    const release = await this.acquireLock(cloneId);

    try {
      await this.executeRegeneration(cloneId);
    } finally {
      release();
    }
  }

  /**
   * Internal regeneration execution (called with lock held).
   */
  private async executeRegeneration(cloneId: string): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) {
      throw new Error(`Clone not found: ${cloneId}`);
    }

    // Validate state
    if (!['ready', 'failed'].includes(state.metadata.status)) {
      throw new Error('Clone must be in ready or failed state to regenerate');
    }

    // Load full state from disk if needed
    const fullState = await this.loadFullState(cloneId);
    if (!fullState) {
      throw new Error('Failed to load clone state for regeneration');
    }

    const cloneDir = join(this.clonesDir, cloneId);

    // Track subscriptions for cleanup
    const subscriptions: Array<() => void> = [];

    try {
      // Reset status to generating
      await this.updateStatus(cloneId, 'generating', 'Regenerating project', 60);
      fullState.metadata.error = undefined;

      this.emit({
        type: 'clone:generation-started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      // Re-run Phase 3: Code Generation
      const generator = new NextJSGenerator({
        cloneId,
        outputDir: join(cloneDir, 'generated'),
        cloneConfig: fullState.metadata.config,
        siteExtraction: await this.loadSiteExtraction(cloneId),
        assetManifest: fullState.assetManifest,
        brand: fullState.brand,
        enableSmartSelection: true,
      });

      const unsubscribeGenerator = generator.on((event) => {
        if (event.type === 'generation:progress' && event.data?.progress) {
          const progress = 60 + Math.round(event.data.progress * 0.30);
          this.updateProgress(cloneId, progress, event.data.phase || 'Regenerating');
        }
      });
      subscriptions.push(unsubscribeGenerator);

      fullState.generatedProject = await generator.generate();

      this.emit({
        type: 'clone:generation-complete',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      await this.updateStatus(cloneId, 'generating', 'Project regenerated', 90);

      // Run verification if enabled
      if (fullState.metadata.config.enableVerification) {
        await this.runVerification(cloneId, fullState);
      }

      // Complete
      await this.updateStatus(cloneId, 'ready', 'Regeneration complete', 100);
      fullState.metadata.updatedAt = new Date().toISOString();

      // Update in-memory state
      this.clones.set(cloneId, fullState);
      await this.saveState(fullState);

      this.emit({
        type: 'clone:complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { metadata: fullState.metadata },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await this.updateStatus(cloneId, 'failed', errorMessage, 0);
      fullState.metadata.error = errorMessage;

      await this.saveMetadata(fullState.metadata);

      this.emit({
        type: 'clone:failed',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { error: errorMessage },
      });

      throw error;
    } finally {
      // Clean up all subscriptions
      for (const unsubscribe of subscriptions) {
        try {
          unsubscribe();
        } catch (err) {
          console.error('[CloneManager] Error unsubscribing:', err);
        }
      }
    }
  }

  /**
   * Run visual verification comparing original and generated sites.
   */
  private async runVerification(
    cloneId: string,
    state: CloneState
  ): Promise<void> {
    // Check if enhanced verification is enabled
    if (state.metadata.config.useEnhancedVerification) {
      await this.runEnhancedVerification(cloneId, state);
      return;
    }

    await this.updateStatus(cloneId, 'verifying', 'Running visual verification', 92);

    this.emit({
      type: 'clone:verification-started',
      cloneId,
      timestamp: new Date().toISOString(),
    });

    const generatedDir = state.generatedProject?.directory;
    let serverPort: number | undefined;

    try {
      // Check if there's a generated project to verify
      if (!generatedDir) {
        console.warn('[CloneManager] No generated project to verify');
        state.metadata.verificationPassed = true;
        return;
      }

      const pages = state.pages.map(p => ({ path: p.path }));

      if (pages.length === 0) {
        state.metadata.verificationPassed = true;
        return;
      }

      // Check if npm dependencies are installed
      const nodeModulesPath = join(generatedDir, 'node_modules');
      if (!existsSync(nodeModulesPath)) {
        await this.updateStatus(cloneId, 'verifying', 'Installing dependencies', 93);
        console.log('[CloneManager] Installing dependencies for generated site...');
        await this.runNpmInstall(generatedDir);
      }

      // Build the generated site
      await this.updateStatus(cloneId, 'verifying', 'Building generated site', 94);
      console.log('[CloneManager] Building generated site...');
      await this.buildGeneratedSite(generatedDir);

      // Find an available port and start the server
      await this.updateStatus(cloneId, 'verifying', 'Starting generated site', 95);
      serverPort = await this.findAvailablePort();
      console.log(`[CloneManager] Starting generated site on port ${serverPort}...`);
      await this.startGeneratedSite(generatedDir, serverPort);

      // Run screenshot comparison
      await this.updateStatus(cloneId, 'verifying', 'Comparing screenshots', 96);
      console.log('[CloneManager] Capturing and comparing screenshots...');

      const threshold = state.metadata.config.verificationThreshold ?? 85;
      const cloneDir = join(this.clonesDir, cloneId);

      const comparison = await captureAndCompare({
        cloneId,
        baseDir: cloneDir,
        originalUrl: state.metadata.sourceUrl,
        generatedUrl: `http://localhost:${serverPort}`,
        pages: pages.slice(0, 5), // Limit to first 5 pages for speed
        breakpoints: ['desktop'], // Start with desktop only
        threshold: threshold / 100,
      });

      // Evaluate results
      state.metadata.verificationPassed = comparison.comparison.passed;
      state.verificationReport = {
        passed: comparison.comparison.passed,
        averageSimilarity: comparison.comparison.averageSimilarity,
        results: comparison.comparison.results.map(r => ({
          pageId: r.pageId,
          breakpoint: r.breakpoint,
          similarity: r.similarityScore,
          passed: r.passed,
        })),
      };

      console.log(
        `[CloneManager] Verification ${comparison.comparison.passed ? 'PASSED' : 'FAILED'}: ` +
        `${comparison.comparison.averageSimilarity.toFixed(1)}% average similarity`
      );

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: comparison.comparison.passed,
          similarity: comparison.comparison.averageSimilarity,
        },
      });
    } catch (error) {
      console.error('[CloneManager] Verification error:', error);
      // Don't fail the clone for verification errors
      state.metadata.verificationPassed = false;
      state.verificationReport = {
        passed: false,
        averageSimilarity: 0,
        results: [],
        error: error instanceof Error ? error.message : String(error),
      };

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: false,
          error: error instanceof Error ? error.message : String(error),
        },
      });
    } finally {
      // Always stop the server
      if (generatedDir && serverPort) {
        console.log('[CloneManager] Stopping generated site server...');
        await this.stopGeneratedSite(generatedDir);
      }
    }
  }

  /**
   * Run enhanced visual verification using CloneVisualValidator.
   * This provides more detailed comparison with saved screenshots and diff images.
   */
  private async runEnhancedVerification(
    cloneId: string,
    state: CloneState
  ): Promise<CloneValidationResult | undefined> {
    await this.updateStatus(cloneId, 'verifying', 'Running enhanced visual verification', 92);

    this.emit({
      type: 'clone:verification-started',
      cloneId,
      timestamp: new Date().toISOString(),
      data: { enhanced: true },
    });

    const generatedDir = state.generatedProject?.directory;
    let serverPort: number | undefined;
    let validator: CloneVisualValidator | undefined;

    try {
      if (!generatedDir) {
        console.warn('[CloneManager] No generated project to verify');
        state.metadata.verificationPassed = true;
        return undefined;
      }

      // Check if npm dependencies are installed
      const nodeModulesPath = join(generatedDir, 'node_modules');
      if (!existsSync(nodeModulesPath)) {
        await this.updateStatus(cloneId, 'verifying', 'Installing dependencies', 93);
        console.log('[CloneManager] Installing dependencies for generated site...');
        await this.runNpmInstall(generatedDir);
      }

      // Build the generated site
      await this.updateStatus(cloneId, 'verifying', 'Building generated site', 94);
      console.log('[CloneManager] Building generated site...');
      await this.buildGeneratedSite(generatedDir);

      // Find an available port and start the server
      await this.updateStatus(cloneId, 'verifying', 'Starting generated site', 95);
      serverPort = await this.findAvailablePort();
      console.log(`[CloneManager] Starting generated site on port ${serverPort}...`);
      await this.startGeneratedSite(generatedDir, serverPort);

      // Run visual validation using CloneVisualValidator
      await this.updateStatus(cloneId, 'verifying', 'Comparing screenshots', 96);
      console.log('[CloneManager] Running enhanced visual validation...');

      const cloneDir = join(this.clonesDir, cloneId);
      const threshold = state.metadata.config.verificationThreshold ?? 85;

      validator = new CloneVisualValidator();
      const result = await validator.validate(
        state.metadata.sourceUrl,
        `http://localhost:${serverPort}`,
        {
          breakpoints: ['desktop'],
          threshold: (100 - threshold) / 100, // Convert similarity threshold to diff threshold
          outputDir: join(cloneDir, 'verification'),
          saveScreenshots: true,
          waitAfterLoad: 3000,
        }
      );

      // Store results
      state.metadata.verificationPassed = result.passed;
      state.verificationReport = {
        passed: result.passed,
        averageSimilarity: result.overallScore,
        results: result.pages.map(p => ({
          pageId: p.url,
          breakpoint: p.breakpoint,
          similarity: p.similarityScore,
          passed: p.passed,
          originalScreenshot: p.originalScreenshot,
          cloneScreenshot: p.cloneScreenshot,
          diffScreenshot: p.diffScreenshot,
        })),
        error: result.errors?.join('; '),
      };

      // Log results
      console.log(`[CloneManager] Enhanced verification ${result.passed ? 'PASSED' : 'FAILED'}:`);
      console.log(formatValidationReport(result));

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: result.passed,
          similarity: result.overallScore,
          enhanced: true,
        },
      });

      return result;
    } catch (error) {
      console.error('[CloneManager] Enhanced verification error:', error);
      state.metadata.verificationPassed = false;
      state.verificationReport = {
        passed: false,
        averageSimilarity: 0,
        results: [],
        error: error instanceof Error ? error.message : String(error),
      };

      this.emit({
        type: 'clone:verification-complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: {
          passed: false,
          error: error instanceof Error ? error.message : String(error),
          enhanced: true,
        },
      });

      return undefined;
    } finally {
      // Clean up
      if (validator) {
        await validator.close();
      }
      if (generatedDir && serverPort) {
        console.log('[CloneManager] Stopping generated site server...');
        await this.stopGeneratedSite(generatedDir);
      }
    }
  }

  /**
   * Find an available port for the generated site server.
   */
  private async findAvailablePort(preferredPorts: number[] = [3001, 3002, 3003, 3004, 3005]): Promise<number> {
    for (const port of preferredPorts) {
      const available = await this.isPortAvailable(port);
      if (available) {
        return port;
      }
    }

    // Fall back to random port
    return new Promise((resolve, reject) => {
      const server = createServer();
      server.listen(0, () => {
        const address = server.address();
        if (address && typeof address === 'object') {
          const port = address.port;
          server.close(() => resolve(port));
        } else {
          server.close(() => reject(new Error('Failed to get port')));
        }
      });
      server.on('error', reject);
    });
  }

  /**
   * Check if a port is available.
   */
  private isPortAvailable(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const server = createServer();
      server.once('error', () => resolve(false));
      server.once('listening', () => {
        server.close(() => resolve(true));
      });
      server.listen(port);
    });
  }

  /**
   * Run npm install in a directory.
   */
  private async runNpmInstall(projectDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const process = spawn('npm', ['install'], {
        cwd: projectDir,
        shell: true,
        stdio: 'pipe',
      });

      let stderr = '';
      process.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`npm install failed with code ${code}: ${stderr}`));
        }
      });
      process.on('error', reject);
    });
  }

  /**
   * Build the generated Next.js site.
   */
  private async buildGeneratedSite(projectDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const process = spawn('npm', ['run', 'build'], {
        cwd: projectDir,
        shell: true,
        stdio: 'pipe',
      });

      let stderr = '';
      process.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Build failed with code ${code}: ${stderr}`));
        }
      });
      process.on('error', reject);
    });
  }

  /**
   * Start the generated site on a specified port.
   */
  private async startGeneratedSite(projectDir: string, port: number): Promise<ChildProcess> {
    const serverProcess = spawn('npm', ['run', 'start', '--', '-p', String(port)], {
      cwd: projectDir,
      shell: true,
      stdio: 'pipe',
      detached: true,
    });

    // Wait for server to be ready
    await this.waitForServer(`http://localhost:${port}`, 60000);

    this.generatedServers.set(projectDir, { process: serverProcess, port });
    return serverProcess;
  }

  /**
   * Wait for a server to be ready.
   */
  private async waitForServer(url: string, timeoutMs: number): Promise<void> {
    const start = Date.now();
    const checkInterval = 500;

    while (Date.now() - start < timeoutMs) {
      try {
        const response = await fetch(url, { method: 'HEAD' });
        if (response.ok || response.status === 404) {
          // 404 is fine - server is responding
          return;
        }
      } catch {
        // Server not ready yet, continue waiting
      }
      await new Promise((resolve) => setTimeout(resolve, checkInterval));
    }

    throw new Error(`Server at ${url} did not start within ${timeoutMs}ms`);
  }

  /**
   * Stop a generated site server.
   */
  private async stopGeneratedSite(projectDir: string): Promise<void> {
    const server = this.generatedServers.get(projectDir);
    if (!server) return;

    try {
      // Kill the process group on Unix-like systems
      if (server.process.pid) {
        try {
          // Negative PID kills the process group
          process.kill(-server.process.pid, 'SIGTERM');
        } catch {
          // If that fails, try killing just the process
          server.process.kill('SIGTERM');
        }
      }
    } catch (error) {
      console.error('[CloneManager] Error stopping server:', error);
    } finally {
      this.generatedServers.delete(projectDir);
    }
  }

  /**
   * Load full clone state from disk.
   */
  private async loadFullState(cloneId: string): Promise<CloneState | undefined> {
    const cloneDir = join(this.clonesDir, cloneId);

    if (!existsSync(cloneDir)) {
      return undefined;
    }

    try {
      // Load metadata
      const metadataPath = join(cloneDir, 'metadata.json');
      if (!existsSync(metadataPath)) return undefined;
      const metadata = JSON.parse(await readFile(metadataPath, 'utf-8')) as CloneMetadata;

      // Load pages
      let pages: ExtractedPage[] = [];
      const pagesPath = join(cloneDir, 'pages.json');
      if (existsSync(pagesPath)) {
        pages = JSON.parse(await readFile(pagesPath, 'utf-8'));
      }

      // Load brand
      let brand: ExtractedBrand | undefined;
      const brandPath = join(cloneDir, 'brand.json');
      if (existsSync(brandPath)) {
        brand = JSON.parse(await readFile(brandPath, 'utf-8'));
      }

      // Load asset manifest
      let assetManifest: AssetManifest | undefined;
      const manifestPath = join(cloneDir, 'extracted', 'assets', 'manifest.json');
      if (existsSync(manifestPath)) {
        assetManifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
      }

      // Load generated project info
      let generatedProject: GeneratedProject | undefined;
      const projectPath = join(cloneDir, 'generated', 'nextjs', 'generated-project.json');
      if (existsSync(projectPath)) {
        generatedProject = JSON.parse(await readFile(projectPath, 'utf-8'));
      }

      return {
        metadata,
        pages,
        brand,
        assetManifest,
        generatedProject,
      };
    } catch (error) {
      console.error(`[CloneManager] Failed to load full state for ${cloneId}:`, error);
      return undefined;
    }
  }

  /**
   * Load site extraction result for regeneration.
   */
  private async loadSiteExtraction(cloneId: string): Promise<SiteExtractionResult> {
    const cloneDir = join(this.clonesDir, cloneId);

    // Try to load cached extraction
    const extractionPath = join(cloneDir, 'extracted', 'extraction.json');
    if (existsSync(extractionPath)) {
      return JSON.parse(await readFile(extractionPath, 'utf-8'));
    }

    // Fallback: reconstruct from stored pages
    const state = this.clones.get(cloneId);
    const fullState = await this.loadFullState(cloneId);

    if (!state && !fullState) {
      throw new Error('Cannot load site extraction: no state found');
    }

    const metadata = state?.metadata || fullState!.metadata;
    const pages = fullState?.pages || state?.pages || [];
    const brand = fullState?.brand || state?.brand;

    // Reconstruct minimal extraction result
    return {
      cloneId,
      sourceDomain: metadata.sourceDomain,
      sourceUrl: metadata.sourceUrl,
      siteName: metadata.siteName || metadata.sourceDomain,
      discoveredUrls: pages.map(p => p.url),
      pages: pages.map(p => ({
        pageId: p.id,
        url: p.url,
        path: p.path,
        success: true,
        htmlContent: { data: { text: p.text || '', images: p.images || [] } },
        metadata: { data: { seo: p.metadata } },
      })) as import('./extractors').PageExtractionResult[],
      brand: brand ? {
        colors: brand.colors,
        typography: brand.typography,
        logo: {
          src: brand.logo?.src || '',
          alt: brand.logo?.alt,
          width: brand.logo?.width,
          height: brand.logo?.height,
          variants: brand.logo?.variants?.map(v => ({
            src: v.src || '',
            type: v.type || 'primary',
          })) || [],
        },
        cssVariables: brand.cssVariables || {},
      } : undefined,
      combinedCSS: {} as import('./extractors').CSSExtractionResult,
      stats: {
        totalPages: pages.length,
        successfulPages: pages.length,
        failedPages: 0,
        totalDurationMs: 0,
      },
    };
  }

  /**
   * Delete a clone.
   */
  async deleteClone(cloneId: string): Promise<boolean> {
    const state = this.clones.get(cloneId);
    if (!state) return false;

    const cloneDir = join(this.clonesDir, cloneId);

    // Clear any pending metadata saves
    const timer = this.metadataSaveTimers.get(cloneId);
    if (timer) {
      clearTimeout(timer);
      this.metadataSaveTimers.delete(cloneId);
    }
    this.pendingMetadataSaves.delete(cloneId);

    try {
      await rm(cloneDir, { recursive: true, force: true });
      this.clones.delete(cloneId);
      this.eventHandlers.delete(cloneId);
      return true;
    } catch (error) {
      console.error(`[CloneManager] Failed to delete clone ${cloneId}:`, error);
      return false;
    }
  }

  /**
   * Save clone metadata.
   */
  private async saveMetadata(metadata: CloneMetadata): Promise<void> {
    const metadataPath = join(this.clonesDir, metadata.id, 'metadata.json');
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2));
  }

  /**
   * Debounced save of clone metadata.
   * Reduces disk I/O by batching rapid updates.
   *
   * @param metadata - The metadata to save
   * @param force - Force immediate save (for terminal states)
   */
  private async debouncedSaveMetadata(
    metadata: CloneMetadata,
    force: boolean = false
  ): Promise<void> {
    const cloneId = metadata.id;

    // Store pending save
    this.pendingMetadataSaves.set(cloneId, metadata);

    // Clear existing timer
    const existingTimer = this.metadataSaveTimers.get(cloneId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.metadataSaveTimers.delete(cloneId);
    }

    // Force immediate save for critical status changes
    if (force || ['ready', 'failed', 'pending'].includes(metadata.status)) {
      const pending = this.pendingMetadataSaves.get(cloneId);
      if (pending) {
        await this.saveMetadata(pending);
        this.pendingMetadataSaves.delete(cloneId);
      }
      return;
    }

    // Schedule debounced save
    const timer = setTimeout(async () => {
      const pending = this.pendingMetadataSaves.get(cloneId);
      if (pending) {
        try {
          await this.saveMetadata(pending);
        } catch (error) {
          console.error(`[CloneManager] Failed to save debounced metadata for ${cloneId}:`, error);
        }
        this.pendingMetadataSaves.delete(cloneId);
      }
      this.metadataSaveTimers.delete(cloneId);
    }, this.METADATA_SAVE_DEBOUNCE_MS);

    this.metadataSaveTimers.set(cloneId, timer);
  }

  /**
   * Save full clone state.
   */
  private async saveState(state: CloneState): Promise<void> {
    const cloneDir = join(this.clonesDir, state.metadata.id);

    // Save metadata
    await this.saveMetadata(state.metadata);

    // Save pages
    if (state.pages.length > 0) {
      const pagesPath = join(cloneDir, 'pages.json');
      await writeFile(pagesPath, JSON.stringify(state.pages, null, 2));
    }

    // Save brand
    if (state.brand) {
      const brandPath = join(cloneDir, 'brand.json');
      await writeFile(brandPath, JSON.stringify(state.brand, null, 2));
    }
  }

  /**
   * Save a checkpoint for crash recovery.
   * Checkpoints are saved at phase boundaries to enable resumption.
   */
  private async saveCheckpoint(
    cloneId: string,
    phase: CloneCheckpoint['phase']
  ): Promise<void> {
    const state = this.clones.get(cloneId);
    if (!state) return;

    const cloneDir = join(this.clonesDir, cloneId);
    const checkpointPath = join(cloneDir, 'checkpoint.json');

    const checkpoint: CloneCheckpoint = {
      phase,
      timestamp: new Date().toISOString(),
      status: state.metadata.status,
      progress: state.metadata.progress.progress,
      extractedPages: state.pages?.length || 0,
      downloadedAssets: state.metadata.progress.assetsDownloaded || 0,
      assetsTotal: state.metadata.progress.assetsTotal || 0,
    };

    await writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2));
  }

  /**
   * Load a checkpoint for a clone.
   */
  private async loadCheckpoint(cloneId: string): Promise<CloneCheckpoint | null> {
    const checkpointPath = join(this.clonesDir, cloneId, 'checkpoint.json');

    if (!existsSync(checkpointPath)) {
      return null;
    }

    try {
      const data = await readFile(checkpointPath, 'utf-8');
      return JSON.parse(data) as CloneCheckpoint;
    } catch (error) {
      console.error(`[CloneManager] Failed to load checkpoint for ${cloneId}:`, error);
      return null;
    }
  }

  /**
   * Recover a clone from a checkpoint.
   * Returns the clone state if recovery is possible, null otherwise.
   */
  async recoverClone(cloneId: string): Promise<CloneState | null> {
    const cloneDir = join(this.clonesDir, cloneId);
    const metadataPath = join(cloneDir, 'metadata.json');

    if (!existsSync(metadataPath)) {
      return null;
    }

    const checkpoint = await this.loadCheckpoint(cloneId);
    if (!checkpoint) {
      return null;
    }

    // Load full state from disk
    const state = await this.loadFullState(cloneId);
    if (!state) {
      return null;
    }

    // Update in-memory cache
    this.clones.set(cloneId, state);

    console.log(
      `[CloneManager] Recovered clone ${cloneId} from checkpoint at phase: ${checkpoint.phase}`
    );

    return state;
  }

  /**
   * Resume a clone from its last checkpoint.
   * This will continue the cloning process from where it left off.
   */
  async resumeClone(cloneId: string): Promise<void> {
    const release = await this.acquireLock(cloneId);

    try {
      await this.executeResume(cloneId);
    } finally {
      release();
    }
  }

  /**
   * Internal resume execution (called with lock held).
   */
  private async executeResume(cloneId: string): Promise<void> {
    const checkpoint = await this.loadCheckpoint(cloneId);
    if (!checkpoint) {
      throw new Error(`No checkpoint found for clone: ${cloneId}`);
    }

    // Load or recover state
    let state = this.clones.get(cloneId);
    if (!state) {
      state = await this.loadFullState(cloneId);
      if (!state) {
        throw new Error(`Cannot load state for clone: ${cloneId}`);
      }
      this.clones.set(cloneId, state);
    }

    const cloneDir = join(this.clonesDir, cloneId);
    const { metadata } = state;

    this.emit({
      type: 'clone:started',
      cloneId,
      timestamp: new Date().toISOString(),
      data: { resumed: true, fromPhase: checkpoint.phase },
    });

    // Track subscriptions for cleanup
    const subscriptions: Array<() => void> = [];

    try {
      // Resume from the appropriate phase
      switch (checkpoint.phase) {
        case 'extracting':
          // Re-run extraction - cannot safely resume mid-extraction
          await this.executeClone(cloneId);
          return;

        case 'downloading-assets':
          // Resume asset downloads and continue
          await this.resumeFromAssetDownload(cloneId, state, cloneDir, subscriptions);
          break;

        case 'generating':
          // Resume code generation
          await this.resumeFromGeneration(cloneId, state, cloneDir, subscriptions);
          break;

        case 'verifying':
          // Resume verification
          if (metadata.config.enableVerification) {
            await this.runVerification(cloneId, state);
          }
          break;

        case 'complete':
          // Already complete, nothing to do
          console.log(`[CloneManager] Clone ${cloneId} already complete`);
          return;
      }

      // Complete
      await this.updateStatus(cloneId, 'ready', 'Clone complete', 100);
      metadata.completedAt = new Date().toISOString();

      await this.saveState(state);
      await this.saveCheckpoint(cloneId, 'complete');

      this.emit({
        type: 'clone:complete',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { metadata, resumed: true },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      await this.updateStatus(cloneId, 'failed', errorMessage, 0);
      metadata.error = errorMessage;

      await this.saveMetadata(metadata);

      this.emit({
        type: 'clone:failed',
        cloneId,
        timestamp: new Date().toISOString(),
        data: { error: errorMessage },
      });

      throw error;
    } finally {
      // Clean up all subscriptions
      for (const unsubscribe of subscriptions) {
        try {
          unsubscribe();
        } catch (err) {
          console.error('[CloneManager] Error unsubscribing:', err);
        }
      }
    }
  }

  /**
   * Resume from asset download phase.
   */
  private async resumeFromAssetDownload(
    cloneId: string,
    state: CloneState,
    cloneDir: string,
    subscriptions: Array<() => void>
  ): Promise<void> {
    const { metadata } = state;

    // Check if assets are already downloaded
    const manifestPath = join(cloneDir, 'extracted', 'assets', 'manifest.json');
    if (existsSync(manifestPath)) {
      state.assetManifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
      await this.updateStatus(cloneId, 'downloading-assets', 'Assets already downloaded', 60);
    } else if (metadata.config.downloadAssets) {
      // Need to re-download assets
      await this.updateStatus(cloneId, 'downloading-assets', 'Resuming asset download', 45);

      const assetManager = new AssetManager({
        cloneId,
        baseUrl: metadata.sourceUrl,
        outputDir: join(cloneDir, 'extracted'),
        cloneConfig: metadata.config,
      });

      const unsubscribeAssets = assetManager.on((event) => {
        if (event.type === 'assets:download-progress' && event.data?.progress) {
          state.metadata.progress.assetsDownloaded = event.data.progress.completed;
          state.metadata.progress.assetsTotal = event.data.progress.total;
        }
      });
      subscriptions.push(unsubscribeAssets);

      await assetManager.initialize();

      // Load extraction to get asset URLs
      const extraction = await this.loadSiteExtraction(cloneId);
      const assetCollection = assetManager.collectAssets(extraction.pages);

      await assetManager.downloadAssets(assetCollection, {
        parallel: true,
        concurrency: metadata.config.assetDownloadConcurrency ?? 10,
      });
      state.assetManifest = await assetManager.generateManifest();

      await this.updateStatus(cloneId, 'downloading-assets', 'Assets downloaded', 60);
    }

    await this.saveCheckpoint(cloneId, 'downloading-assets');

    // Continue to generation
    await this.resumeFromGeneration(cloneId, state, cloneDir, subscriptions);
  }

  /**
   * Resume from generation phase.
   */
  private async resumeFromGeneration(
    cloneId: string,
    state: CloneState,
    cloneDir: string,
    subscriptions: Array<() => void>
  ): Promise<void> {
    const { metadata } = state;

    await this.updateStatus(cloneId, 'generating', 'Resuming code generation', 65);

    this.emit({
      type: 'clone:generation-started',
      cloneId,
      timestamp: new Date().toISOString(),
    });

    const siteExtraction = await this.loadSiteExtraction(cloneId);

    const generator = new NextJSGenerator({
      cloneId,
      outputDir: join(cloneDir, 'generated'),
      cloneConfig: metadata.config,
      siteExtraction,
      assetManifest: state.assetManifest,
      brand: siteExtraction.brand,
    });

    const unsubscribeGenerator = generator.on((event) => {
      if (event.type === 'generation:progress' && event.data?.progress) {
        const progress = 65 + Math.round(event.data.progress * 0.25);
        this.updateProgress(cloneId, progress, event.data.phase || 'Generating');
      }
    });
    subscriptions.push(unsubscribeGenerator);

    state.generatedProject = await generator.generate();

    this.emit({
      type: 'clone:generation-complete',
      cloneId,
      timestamp: new Date().toISOString(),
    });

    await this.updateStatus(cloneId, 'generating', 'Project generated', 90);
    await this.saveCheckpoint(cloneId, 'generating');

    // Run verification if enabled
    if (metadata.config.enableVerification) {
      await this.updateStatus(cloneId, 'verifying', 'Running visual verification', 92);
      await this.runVerification(cloneId, state);
      await this.saveCheckpoint(cloneId, 'verifying');
    }
  }

  /**
   * List clones that can be recovered from checkpoints.
   */
  async listRecoverableClones(): Promise<Array<{
    cloneId: string;
    checkpoint: CloneCheckpoint;
    metadata: CloneMetadata;
  }>> {
    const recoverable: Array<{
      cloneId: string;
      checkpoint: CloneCheckpoint;
      metadata: CloneMetadata;
    }> = [];

    if (!existsSync(this.clonesDir)) return recoverable;

    const entries = await readdir(this.clonesDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const cloneId = entry.name;
      const checkpointPath = join(this.clonesDir, cloneId, 'checkpoint.json');
      const metadataPath = join(this.clonesDir, cloneId, 'metadata.json');

      if (!existsSync(checkpointPath) || !existsSync(metadataPath)) continue;

      try {
        const checkpoint = JSON.parse(
          await readFile(checkpointPath, 'utf-8')
        ) as CloneCheckpoint;
        const metadata = JSON.parse(
          await readFile(metadataPath, 'utf-8')
        ) as CloneMetadata;

        // Only include incomplete clones
        if (
          checkpoint.phase !== 'complete' &&
          metadata.status !== 'ready'
        ) {
          recoverable.push({ cloneId, checkpoint, metadata });
        }
      } catch (error) {
        console.error(`[CloneManager] Error checking clone ${cloneId}:`, error);
      }
    }

    return recoverable;
  }

  /**
   * Get clone directory.
   */
  getCloneDir(cloneId: string): string {
    return join(this.clonesDir, cloneId);
  }

  /**
   * Get generated project directory.
   */
  getGeneratedDir(cloneId: string): string {
    return join(this.clonesDir, cloneId, 'generated', 'nextjs');
  }
}

// =============================================================================
// Singleton
// =============================================================================

let globalCloneManager: CloneManager | null = null;

/**
 * Get the global clone manager instance.
 */
export async function getCloneManager(
  baseDir: string = 'qa'
): Promise<CloneManager> {
  if (!globalCloneManager) {
    globalCloneManager = new CloneManager({ baseDir });
    await globalCloneManager.initialize();
  }
  return globalCloneManager;
}

/**
 * Create a new clone manager instance.
 */
export function createCloneManager(baseDir: string): CloneManager {
  return new CloneManager({ baseDir });
}
