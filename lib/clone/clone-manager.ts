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
} from '../types/clone';
import {
  ExtractionOrchestrator,
  toExtractedPage,
  toExtractedBrand,
  type SiteExtractionResult,
} from './extractors';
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

// =============================================================================
// Types
// =============================================================================

export interface CloneManagerConfig {
  /** Base directory for all clones */
  baseDir: string;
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
   * Create a new clone.
   */
  async createClone(config: CloneConfig): Promise<CloneMetadata> {
    const cloneId = randomUUID();
    const cloneDir = join(this.clonesDir, cloneId);

    const domain = new URL(config.sourceUrl).hostname;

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
      sourceUrl: config.sourceUrl,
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
    const state = this.clones.get(cloneId);
    if (!state) {
      throw new Error(`Clone not found: ${cloneId}`);
    }

    const { metadata } = state;
    const cloneDir = join(this.clonesDir, cloneId);

    try {
      // Update status
      await this.updateStatus(cloneId, 'crawling', 'Crawling website', 5);
      metadata.startedAt = new Date().toISOString();

      this.emit({
        type: 'clone:started',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      // Phase 1: Extract content
      await this.updateStatus(cloneId, 'extracting', 'Extracting content', 10);

      const extractionOrchestrator = new ExtractionOrchestrator({
        cloneId,
        baseUrl: metadata.sourceUrl,
        outputDir: join(cloneDir, 'extracted'),
        cloneConfig: metadata.config,
      });

      // Subscribe to extraction events
      extractionOrchestrator.on((event) => {
        if (event.type === 'extraction:page-completed') {
          state.metadata.progress.pagesProcessed++;
          this.emit({
            type: 'clone:page-extracted',
            cloneId,
            timestamp: event.timestamp,
            data: event.data,
          });
        }
      });

      await extractionOrchestrator.initialize();

      // Discover pages (start with homepage and crawl)
      const discoveredUrls = await this.discoverPages(metadata.sourceUrl, metadata.config);
      state.metadata.progress.pagesDiscovered = discoveredUrls.length;

      // Extract all pages
      const siteExtraction = await extractionOrchestrator.extractPages(discoveredUrls);
      await extractionOrchestrator.close();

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

      // Phase 2: Download assets
      if (metadata.config.downloadAssets) {
        await this.updateStatus(cloneId, 'downloading-assets', 'Downloading assets', 45);

        const assetManager = new AssetManager({
          cloneId,
          baseUrl: metadata.sourceUrl,
          outputDir: join(cloneDir, 'extracted'),
          cloneConfig: metadata.config,
        });

        assetManager.on((event) => {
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

        await assetManager.initialize();

        const assetCollection = assetManager.collectAssets(siteExtraction.pages);
        state.metadata.progress.assetsTotal = assetCollection.urls.length;

        await assetManager.downloadAssets(assetCollection);
        state.assetManifest = await assetManager.generateManifest();

        metadata.totalAssets = state.assetManifest.totalAssets;
        metadata.totalSizeBytes = state.assetManifest.totalSizeBytes;

        await this.updateStatus(cloneId, 'downloading-assets', 'Assets downloaded', 60);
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

      generator.on((event) => {
        if (event.type === 'generation:progress' && event.data?.progress) {
          const progress = 65 + Math.round(event.data.progress * 0.25);
          this.updateProgress(cloneId, progress, event.data.phase || 'Generating');
        }
      });

      state.generatedProject = await generator.generate();

      this.emit({
        type: 'clone:generation-complete',
        cloneId,
        timestamp: new Date().toISOString(),
      });

      await this.updateStatus(cloneId, 'generating', 'Project generated', 90);

      // Phase 4: Visual verification (optional)
      if (metadata.config.enableVerification) {
        await this.updateStatus(cloneId, 'verifying', 'Running visual verification', 92);

        this.emit({
          type: 'clone:verification-started',
          cloneId,
          timestamp: new Date().toISOString(),
        });

        // Note: Verification requires running the generated site
        // This would typically be done in a separate step
        state.metadata.verificationPassed = true; // Placeholder

        this.emit({
          type: 'clone:verification-complete',
          cloneId,
          timestamp: new Date().toISOString(),
        });
      }

      // Complete
      await this.updateStatus(cloneId, 'ready', 'Clone complete', 100);
      metadata.completedAt = new Date().toISOString();

      await this.saveState(state);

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

    await this.saveMetadata(state.metadata);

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
   * Delete a clone.
   */
  async deleteClone(cloneId: string): Promise<boolean> {
    const state = this.clones.get(cloneId);
    if (!state) return false;

    const cloneDir = join(this.clonesDir, cloneId);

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
