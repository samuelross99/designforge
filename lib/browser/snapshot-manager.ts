/**
 * DesignForge Snapshot Manager
 *
 * Manages multi-breakpoint screenshot capture and accessibility tree snapshots.
 * Provides structured storage for original vs generated site screenshots.
 *
 * @module designforge/lib/browser/snapshot-manager
 */

import { join } from 'path';
import { mkdir, writeFile, readFile, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import type {
  Breakpoint,
  ScreenshotResult,
  PageSnapshot,
  ExtractedContent,
} from './types';
import { BREAKPOINT_CONFIGS } from './types';
import { AgentBrowserClient } from './agent-browser-client';

// =============================================================================
// Types
// =============================================================================

export interface PageCapture {
  /** Page URL */
  url: string;
  /** Page path */
  path: string;
  /** Breakpoint */
  breakpoint: Breakpoint;
  /** Screenshot result */
  screenshot: ScreenshotResult;
  /** Accessibility snapshot */
  snapshot: PageSnapshot;
  /** Extracted content */
  content?: ExtractedContent;
  /** Capture timestamp */
  capturedAt: string;
}

export interface PageCaptureSet {
  /** Page ID */
  pageId: string;
  /** Page URL */
  url: string;
  /** Page path */
  path: string;
  /** Captures for each breakpoint */
  captures: Record<Breakpoint, PageCapture>;
  /** Whether all breakpoints are captured */
  complete: boolean;
}

export interface SnapshotManifest {
  /** Clone ID */
  cloneId: string;
  /** Source type (original or generated) */
  sourceType: 'original' | 'generated';
  /** Source URL */
  sourceUrl: string;
  /** Captured pages */
  pages: Array<{
    pageId: string;
    url: string;
    path: string;
    breakpoints: Breakpoint[];
  }>;
  /** Capture start time */
  startedAt: string;
  /** Capture end time */
  completedAt?: string;
  /** Total screenshots */
  totalScreenshots: number;
}

export interface CaptureOptions {
  /** Breakpoints to capture */
  breakpoints?: Breakpoint[];
  /** Whether to extract full content */
  extractContent?: boolean;
  /** Wait for network idle before capture */
  waitForNetworkIdle?: boolean;
  /** Additional wait time after load (ms) */
  additionalWaitMs?: number;
  /** Apply stability controls (disable animations) */
  applyStability?: boolean;
  /** Full page screenshots */
  fullPage?: boolean;
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_BREAKPOINTS: Breakpoint[] = ['mobile', 'tablet', 'desktop', 'wide'];

const DEFAULT_OPTIONS: Required<CaptureOptions> = {
  breakpoints: DEFAULT_BREAKPOINTS,
  extractContent: true,
  waitForNetworkIdle: true,
  additionalWaitMs: 500,
  applyStability: true,
  fullPage: true,
};

// =============================================================================
// Snapshot Manager
// =============================================================================

export class SnapshotManager {
  private client: AgentBrowserClient;
  private baseDir: string;
  private cloneId: string;
  private manifest: SnapshotManifest;
  private pageCaptureCache: Map<string, PageCaptureSet> = new Map();

  constructor(options: {
    cloneId: string;
    baseDir: string;
    sourceType: 'original' | 'generated';
    sourceUrl: string;
    client?: AgentBrowserClient;
  }) {
    this.cloneId = options.cloneId;
    this.baseDir = join(options.baseDir, options.sourceType);
    this.client = options.client || new AgentBrowserClient({ headless: true });
    this.manifest = {
      cloneId: options.cloneId,
      sourceType: options.sourceType,
      sourceUrl: options.sourceUrl,
      pages: [],
      startedAt: new Date().toISOString(),
      totalScreenshots: 0,
    };
  }

  /**
   * Initialize the snapshot manager.
   */
  async initialize(): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    await this.client.launch();
  }

  /**
   * Close the snapshot manager.
   */
  async close(): Promise<void> {
    this.manifest.completedAt = new Date().toISOString();
    await this.saveManifest();
    await this.client.close();
  }

  /**
   * Capture a page at all breakpoints.
   */
  async capturePage(
    url: string,
    options: CaptureOptions = {}
  ): Promise<PageCaptureSet> {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const path = new URL(url).pathname;
    const pageId = this.generatePageId(path);

    const captureSet: PageCaptureSet = {
      pageId,
      url,
      path,
      captures: {} as Record<Breakpoint, PageCapture>,
      complete: false,
    };

    // Ensure page directory exists
    const pageDir = join(this.baseDir, 'pages', pageId);
    await mkdir(pageDir, { recursive: true });

    for (const breakpoint of opts.breakpoints) {
      try {
        const capture = await this.captureAtBreakpoint(
          url,
          breakpoint,
          pageDir,
          opts
        );
        captureSet.captures[breakpoint] = capture;
        this.manifest.totalScreenshots++;
      } catch (error) {
        console.error(
          `[SnapshotManager] Failed to capture ${url} at ${breakpoint}:`,
          error
        );
      }
    }

    captureSet.complete =
      Object.keys(captureSet.captures).length === opts.breakpoints.length;

    // Update manifest
    this.manifest.pages.push({
      pageId,
      url,
      path,
      breakpoints: Object.keys(captureSet.captures) as Breakpoint[],
    });

    // Cache
    this.pageCaptureCache.set(pageId, captureSet);

    // Save capture data
    await this.saveCaptureSet(captureSet, pageDir);

    return captureSet;
  }

  /**
   * Capture a page at a specific breakpoint.
   */
  private async captureAtBreakpoint(
    url: string,
    breakpoint: Breakpoint,
    pageDir: string,
    options: Required<CaptureOptions>
  ): Promise<PageCapture> {
    const config = BREAKPOINT_CONFIGS[breakpoint];

    // Set viewport
    await this.client.setViewport(config.width, config.height);

    // Navigate
    await this.client.navigate(url, {
      waitUntil: options.waitForNetworkIdle ? 'networkidle' : 'domcontentloaded',
    });

    // Apply stability controls
    if (options.applyStability) {
      await this.applyStabilityControls();
    }

    // Additional wait
    if (options.additionalWaitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, options.additionalWaitMs));
    }

    // Take screenshot
    const screenshotPath = join(pageDir, `${breakpoint}.png`);
    const screenshot = await this.client.screenshot({
      path: screenshotPath,
      fullPage: options.fullPage,
      type: 'png',
    });

    // Get snapshot
    const snapshot = await this.client.snapshot();

    // Extract content (only for first breakpoint to save time)
    let content: ExtractedContent | undefined;
    if (options.extractContent && breakpoint === options.breakpoints[0]) {
      content = await this.client.extract();
    }

    return {
      url,
      path: new URL(url).pathname,
      breakpoint,
      screenshot,
      snapshot,
      content,
      capturedAt: new Date().toISOString(),
    };
  }

  /**
   * Apply stability controls to prevent animations and dynamic content.
   */
  private async applyStabilityControls(): Promise<void> {
    await this.client.evaluate(() => {
      // Disable CSS animations and transitions
      const style = document.createElement('style');
      style.id = 'designforge-stability';
      style.textContent = `
        *, *::before, *::after {
          animation-duration: 0s !important;
          animation-delay: 0s !important;
          transition-duration: 0s !important;
          transition-delay: 0s !important;
        }
      `;
      document.head.appendChild(style);

      // Scroll to top
      window.scrollTo(0, 0);
    });
  }

  /**
   * Get a captured page by ID.
   */
  getCaptureSet(pageId: string): PageCaptureSet | undefined {
    return this.pageCaptureCache.get(pageId);
  }

  /**
   * Get all captured pages.
   */
  getAllCaptureSets(): PageCaptureSet[] {
    return Array.from(this.pageCaptureCache.values());
  }

  /**
   * Get the manifest.
   */
  getManifest(): SnapshotManifest {
    return this.manifest;
  }

  /**
   * Save capture set to disk.
   */
  private async saveCaptureSet(
    captureSet: PageCaptureSet,
    pageDir: string
  ): Promise<void> {
    // Save metadata
    const metadataPath = join(pageDir, 'metadata.json');
    await writeFile(metadataPath, JSON.stringify(captureSet, null, 2));

    // Save extracted content if available
    for (const capture of Object.values(captureSet.captures)) {
      if (capture.content) {
        const contentPath = join(
          pageDir,
          `content-${capture.breakpoint}.json`
        );
        await writeFile(contentPath, JSON.stringify(capture.content, null, 2));
      }

      // Save snapshot
      const snapshotPath = join(
        pageDir,
        `snapshot-${capture.breakpoint}.json`
      );
      await writeFile(snapshotPath, JSON.stringify(capture.snapshot, null, 2));
    }
  }

  /**
   * Save manifest to disk.
   */
  private async saveManifest(): Promise<void> {
    const manifestPath = join(this.baseDir, 'manifest.json');
    await writeFile(manifestPath, JSON.stringify(this.manifest, null, 2));
  }

  /**
   * Load manifest from disk.
   */
  static async loadManifest(baseDir: string): Promise<SnapshotManifest | null> {
    const manifestPath = join(baseDir, 'manifest.json');
    if (!existsSync(manifestPath)) {
      return null;
    }
    const data = await readFile(manifestPath, 'utf-8');
    return JSON.parse(data);
  }

  /**
   * Load a capture set from disk.
   */
  static async loadCaptureSet(
    baseDir: string,
    pageId: string
  ): Promise<PageCaptureSet | null> {
    const metadataPath = join(baseDir, 'pages', pageId, 'metadata.json');
    if (!existsSync(metadataPath)) {
      return null;
    }
    const data = await readFile(metadataPath, 'utf-8');
    return JSON.parse(data);
  }

  /**
   * Generate a page ID from a path.
   */
  private generatePageId(path: string): string {
    // Convert path to a safe filename
    // "/" -> "root", "/about" -> "about", "/blog/post" -> "blog-post"
    if (path === '/') return 'root';
    return path
      .replace(/^\//, '')
      .replace(/\//g, '-')
      .replace(/[^a-zA-Z0-9-]/g, '_');
  }
}

/**
 * Capture screenshots of multiple pages.
 */
export async function capturePages(options: {
  cloneId: string;
  baseDir: string;
  sourceType: 'original' | 'generated';
  sourceUrl: string;
  urls: string[];
  captureOptions?: CaptureOptions;
}): Promise<{
  manifest: SnapshotManifest;
  captures: PageCaptureSet[];
}> {
  const manager = new SnapshotManager({
    cloneId: options.cloneId,
    baseDir: options.baseDir,
    sourceType: options.sourceType,
    sourceUrl: options.sourceUrl,
  });

  const captures: PageCaptureSet[] = [];

  try {
    await manager.initialize();

    for (const url of options.urls) {
      const capture = await manager.capturePage(url, options.captureOptions);
      captures.push(capture);
    }
  } finally {
    await manager.close();
  }

  return {
    manifest: manager.getManifest(),
    captures,
  };
}
