/**
 * DesignForge Browser Module
 *
 * Provides a unified browser automation API for:
 * - Page crawling and link discovery
 * - Multi-breakpoint screenshot capture
 * - Accessibility tree snapshots
 * - Content extraction (HTML, CSS, images, forms)
 * - Visual comparison between original and generated sites
 * - Persistent browser profiles
 *
 * @module designforge/lib/browser
 */

// =============================================================================
// Types
// =============================================================================

export type {
  Breakpoint,
  ElementRef,
  PageSnapshot,
  ScreenshotOptions,
  ScreenshotResult,
  NavigateOptions,
  NavigateResult,
  ExtractedContent,
  ExtractedLink,
  ExtractedImage,
  ExtractedForm,
  ExtractedStyles,
  ExtractedMetadata,
  BrowserProfile,
  VisualComparisonOptions,
  VisualComparisonResult,
  DiffRegion,
  BrowserClientConfig,
  BrowserEvent,
  BrowserEventHandler,
  BrowserEventType,
} from './types';

export { BREAKPOINT_CONFIGS } from './types';

// =============================================================================
// Browser Client
// =============================================================================

export {
  AgentBrowserClient,
  createBrowserClient,
} from './agent-browser-client';

// =============================================================================
// Snapshot Manager
// =============================================================================

export {
  SnapshotManager,
  capturePages,
} from './snapshot-manager';

export type {
  PageCapture,
  PageCaptureSet,
  SnapshotManifest,
  CaptureOptions,
} from './snapshot-manager';

// =============================================================================
// Visual Comparator
// =============================================================================

export {
  VisualComparator,
  compareScreenshots,
} from './visual-comparator';

export type {
  ComparisonReport,
  ComparatorConfig,
} from './visual-comparator';

// =============================================================================
// Profile Manager
// =============================================================================

export {
  ProfileManager,
  createProfileManager,
  getProfileManager,
} from './profile-manager';

export type {
  StoredProfile,
  ProfileManagerConfig,
} from './profile-manager';

// =============================================================================
// Convenience Functions
// =============================================================================

import { AgentBrowserClient } from './agent-browser-client';
import { SnapshotManager, capturePages } from './snapshot-manager';
import { VisualComparator } from './visual-comparator';
import type { Breakpoint, ExtractedContent } from './types';
import { BREAKPOINT_CONFIGS } from './types';

/**
 * Quick function to capture a single page at all breakpoints.
 */
export async function capturePageScreenshots(options: {
  url: string;
  outputDir: string;
  breakpoints?: Breakpoint[];
  fullPage?: boolean;
}): Promise<{
  screenshots: Array<{ breakpoint: Breakpoint; path: string }>;
  content: ExtractedContent;
}> {
  const client = new AgentBrowserClient({ headless: true });
  const screenshots: Array<{ breakpoint: Breakpoint; path: string }> = [];
  let content: ExtractedContent | null = null;

  const breakpoints = options.breakpoints || ['mobile', 'tablet', 'desktop', 'wide'];

  try {
    await client.launch();

    for (const breakpoint of breakpoints) {
      const config = BREAKPOINT_CONFIGS[breakpoint];
      await client.setViewport(config.width, config.height);
      await client.navigate(options.url, { waitUntil: 'networkidle' });

      // Extract content on first breakpoint
      if (!content) {
        content = await client.extract();
      }

      const path = `${options.outputDir}/${breakpoint}.png`;
      await client.screenshot({
        path,
        fullPage: options.fullPage ?? true,
      });

      screenshots.push({ breakpoint, path });
    }
  } finally {
    await client.close();
  }

  return {
    screenshots,
    content: content!,
  };
}

/**
 * Quick function to extract content from a page.
 */
export async function extractPageContent(url: string): Promise<ExtractedContent> {
  const client = new AgentBrowserClient({ headless: true });

  try {
    await client.launch();
    await client.navigate(url, { waitUntil: 'networkidle' });
    return await client.extract();
  } finally {
    await client.close();
  }
}

/**
 * Quick function to crawl links from a page.
 */
export async function crawlPageLinks(
  url: string,
  options?: { maxDepth?: number; maxPages?: number }
): Promise<Array<{ url: string; text: string; internal: boolean }>> {
  const client = new AgentBrowserClient({ headless: true });
  const allLinks: Array<{ url: string; text: string; internal: boolean }> = [];
  const visited = new Set<string>();
  const queue: Array<{ url: string; depth: number }> = [{ url, depth: 0 }];

  const maxDepth = options?.maxDepth ?? 2;
  const maxPages = options?.maxPages ?? 50;
  const baseOrigin = new URL(url).origin;

  try {
    await client.launch();

    while (queue.length > 0 && visited.size < maxPages) {
      const item = queue.shift()!;

      if (visited.has(item.url) || item.depth > maxDepth) {
        continue;
      }

      visited.add(item.url);

      try {
        await client.navigate(item.url, { waitUntil: 'domcontentloaded' });
        const content = await client.extract();

        for (const link of content.links) {
          const existingIndex = allLinks.findIndex((l) => l.url === link.href);
          if (existingIndex === -1) {
            allLinks.push({
              url: link.href,
              text: link.text,
              internal: link.internal,
            });

            // Queue internal links for crawling
            if (link.internal && !visited.has(link.href)) {
              queue.push({ url: link.href, depth: item.depth + 1 });
            }
          }
        }
      } catch (error) {
        console.warn(`[crawlPageLinks] Failed to process ${item.url}:`, error);
      }
    }
  } finally {
    await client.close();
  }

  return allLinks;
}

/**
 * Capture and compare original vs generated site screenshots.
 */
export async function captureAndCompare(options: {
  cloneId: string;
  baseDir: string;
  originalUrl: string;
  generatedUrl: string;
  pages: Array<{ path: string }>;
  breakpoints?: Breakpoint[];
  threshold?: number;
}): Promise<{
  originalManifest: import('./snapshot-manager').SnapshotManifest;
  generatedManifest: import('./snapshot-manager').SnapshotManifest;
  comparison: import('./visual-comparator').ComparisonReport;
}> {
  const breakpoints = options.breakpoints || ['mobile', 'tablet', 'desktop', 'wide'];

  // Capture original site
  const originalUrls = options.pages.map((p) =>
    new URL(p.path, options.originalUrl).href
  );
  const originalResult = await capturePages({
    cloneId: options.cloneId,
    baseDir: options.baseDir,
    sourceType: 'original',
    sourceUrl: options.originalUrl,
    urls: originalUrls,
    captureOptions: { breakpoints },
  });

  // Capture generated site
  const generatedUrls = options.pages.map((p) =>
    new URL(p.path, options.generatedUrl).href
  );
  const generatedResult = await capturePages({
    cloneId: options.cloneId,
    baseDir: options.baseDir,
    sourceType: 'generated',
    sourceUrl: options.generatedUrl,
    urls: generatedUrls,
    captureOptions: { breakpoints },
  });

  // Compare screenshots
  const pageIds = originalResult.captures.map((c) => c.pageId);
  const comparator = new VisualComparator({
    cloneId: options.cloneId,
    baseDir: options.baseDir,
    threshold: options.threshold,
  });

  const comparison = await comparator.compareAll(pageIds, breakpoints);

  return {
    originalManifest: originalResult.manifest,
    generatedManifest: generatedResult.manifest,
    comparison,
  };
}
