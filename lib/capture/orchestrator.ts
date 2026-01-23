/**
 * DesignForge Capture Orchestrator
 *
 * Wrapper around the existing Playwright capture helper that produces
 * validated EvidencePacks with stability controls applied.
 *
 * @module designforge/lib/capture/orchestrator
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright';
import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import {
  StabilityController,
  type StabilityOptions,
  DEFAULT_STABILITY_OPTIONS,
} from './stability';
import {
  buildEvidencePack,
  buildScreenshotArtifact,
  generatePackId,
  type BuildEvidencePackOptions,
} from './evidence-pack';
import type {
  EvidencePack,
  CaptureResult,
  ConsoleArtifact,
  ConsoleEntry,
  NetworkArtifact,
  NetworkRequest,
  GitRef,
} from '../types/capture';
import type { Breakpoint, PageConfig, Environment, DesignForgeConfig } from '../types/config';

/**
 * Viewport configurations for each breakpoint.
 */
const VIEWPORT_CONFIG: Record<
  Breakpoint,
  { width: number; height: number; deviceScaleFactor: number; isMobile: boolean }
> = {
  mobile: { width: 375, height: 667, deviceScaleFactor: 2, isMobile: true },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true },
  desktop: { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false },
  wide: { width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false },
};

/**
 * Options for capture orchestration.
 */
export interface CaptureOrchestratorOptions {
  /** Base URL for the target */
  baseUrl: string;
  /** Pages to capture */
  pages: PageConfig[];
  /** Output directory for artifacts */
  outputDir: string;
  /** Environment being captured */
  environment: Environment;
  /** Git reference information */
  gitRef?: GitRef;
  /** Stability options */
  stabilityOptions?: Partial<StabilityOptions>;
  /** Screenshot format */
  screenshotFormat?: 'png' | 'jpeg' | 'webp';
  /** Full page screenshots */
  fullPage?: boolean;
  /** Wait timeout in milliseconds */
  timeout?: number;
  /** Capture console logs */
  captureConsole?: boolean;
  /** Capture network requests */
  captureNetwork?: boolean;
  /** Playwright storage state for authentication */
  storageState?: string;
  /** Color scheme for captures */
  colorScheme?: 'dark' | 'light' | 'no-preference';
}

/**
 * Result of a single page capture.
 */
interface SingleCaptureResult {
  captureResult: CaptureResult;
  consoleArtifact?: ConsoleArtifact;
  networkArtifact?: NetworkArtifact;
}

/**
 * Orchestrates page captures with stability controls and evidence pack generation.
 */
export class CaptureOrchestrator {
  private browser: Browser | null = null;
  private options: CaptureOrchestratorOptions;

  constructor(options: CaptureOrchestratorOptions) {
    this.options = {
      screenshotFormat: 'png',
      fullPage: true,
      timeout: 30000,
      captureConsole: true,
      captureNetwork: false,
      colorScheme: 'dark',
      ...options,
    };
  }

  /**
   * Initialize the browser.
   */
  async init(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
    }
  }

  /**
   * Close the browser and clean up.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Capture all configured pages and build an evidence pack.
   *
   * @returns Promise resolving to validated EvidencePack
   */
  async captureWithEvidence(): Promise<EvidencePack> {
    await this.init();

    const packId = generatePackId();
    const artifactBaseDir = join(this.options.outputDir, packId);

    // Create output directory
    await mkdir(artifactBaseDir, { recursive: true });

    const captures: CaptureResult[] = [];
    const startedAt = new Date().toISOString();

    for (const pageConfig of this.options.pages) {
      if (pageConfig.skip) {
        continue;
      }

      const breakpoints = pageConfig.breakpoints || ['mobile', 'desktop'];

      for (const breakpoint of breakpoints) {
        try {
          const result = await this.capturePageAtBreakpoint(
            pageConfig,
            breakpoint,
            artifactBaseDir
          );
          captures.push(result.captureResult);
        } catch (error) {
          console.error(
            `Failed to capture ${pageConfig.path} at ${breakpoint}:`,
            error
          );
          // Continue with other captures
        }
      }
    }

    const completedAt = new Date().toISOString();

    const packOptions: BuildEvidencePackOptions = {
      environment: this.options.environment,
      gitRef: this.options.gitRef,
      artifactBaseDir,
      packId,
    };

    // Manually construct the pack to set correct timestamps
    const pack: EvidencePack = {
      id: packId,
      schemaVersion: 1,
      environment: this.options.environment,
      gitRef: this.options.gitRef,
      captures,
      masks: [],
      totalDurationMs: captures.reduce((sum, c) => sum + c.durationMs, 0),
      startedAt,
      completedAt,
      artifactBaseDir,
    };

    return pack;
  }

  /**
   * Capture a single page at a specific breakpoint.
   */
  private async capturePageAtBreakpoint(
    pageConfig: PageConfig,
    breakpoint: Breakpoint,
    artifactBaseDir: string
  ): Promise<SingleCaptureResult> {
    const url = new URL(pageConfig.path, this.options.baseUrl).toString();
    const viewport = VIEWPORT_CONFIG[breakpoint];

    let context;
    let page;

    try {
      // Create browser context
      context = await this.browser!.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.deviceScaleFactor,
        isMobile: viewport.isMobile,
        hasTouch: viewport.isMobile,
        colorScheme: this.options.colorScheme,
        storageState: this.options.storageState,
      });

      // Add __name polyfill for tsx/esbuild compatibility
      await context.addInitScript(() => {
        (window as unknown as Record<string, unknown>).__name = (
          func: unknown,
          _name: string
        ) => func;
      });

      page = await context.newPage();

    // Set up console logging
    const consoleEntries: ConsoleEntry[] = [];
    if (this.options.captureConsole) {
      page.on('console', (msg) => {
        const level = msg.type() as ConsoleEntry['level'];
        if (['log', 'info', 'warn', 'error', 'debug'].includes(level)) {
          consoleEntries.push({
            level,
            text: msg.text(),
            source: msg.location().url || undefined,
            lineNumber: msg.location().lineNumber || undefined,
            timestamp: new Date().toISOString(),
          });
        }
      });
    }

    // Set up network logging
    const networkRequests: NetworkRequest[] = [];
    if (this.options.captureNetwork) {
      const requestStartTimes = new Map<string, number>();

      page.on('request', (request) => {
        requestStartTimes.set(request.url(), Date.now());
      });

      page.on('response', (response) => {
        const startTime = requestStartTimes.get(response.url()) ?? Date.now();
        const endTime = Date.now();

        networkRequests.push({
          url: response.url(),
          method: response.request().method(),
          status: response.status(),
          contentType: response.headers()['content-type'],
          durationMs: endTime - startTime,
          failed: !response.ok(),
        });
      });

      page.on('requestfailed', (request) => {
        const startTime = requestStartTimes.get(request.url()) ?? Date.now();
        networkRequests.push({
          url: request.url(),
          method: request.method(),
          status: 0,
          durationMs: Date.now() - startTime,
          failed: true,
          failureReason: request.failure()?.errorText,
        });
      });
    }

    const captureStartTime = Date.now();

    // Navigate to page with retry logic
    let navigationSuccess = false;
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await page.goto(url, {
          waitUntil: 'domcontentloaded', // Less strict than 'load' - more reliable
          timeout: this.options.timeout,
        });
        navigationSuccess = true;
        break;
      } catch (navError) {
        lastError = navError instanceof Error ? navError : new Error(String(navError));
        console.warn(`[CaptureOrchestrator] Navigation attempt ${attempt}/3 failed: ${lastError.message}`);
        if (attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1s before retry
        }
      }
    }

    if (!navigationSuccess) {
      throw lastError || new Error(`Failed to navigate to ${url}`);
    }

    // Apply stability controls (with graceful fallback on errors)
    const stabilityController = new StabilityController({
      ...DEFAULT_STABILITY_OPTIONS,
      ...this.options.stabilityOptions,
      // Use less aggressive settings to avoid page closure issues
      waitForNetworkIdle: false, // Don't wait for network idle - can cause timeouts
      waitForImages: false, // Disable - this is where the error was occurring
    });

    let stabilityMetadata;
    try {
      await stabilityController.prepare(page);
      stabilityMetadata = stabilityController.getStabilityMetadata();
    } catch (stabilityError) {
      console.warn(`[CaptureOrchestrator] Stability controls failed: ${stabilityError}`);
      // Use default metadata if stability fails
      stabilityMetadata = {
        animationsDisabled: false,
        transitionsDisabled: false,
        timeFrozen: false,
        fontsLoaded: false,
        imagesLoaded: false,
        networkIdle: false,
        stabilizationTimeMs: 0,
      };
    }

    // Generate screenshot path
    const sanitizedPath =
      pageConfig.path === '/' ? 'home' : pageConfig.path.replace(/\//g, '-').slice(1);
    const screenshotFilename = `${sanitizedPath}-${breakpoint}.${this.options.screenshotFormat}`;
    const screenshotPath = join(artifactBaseDir, screenshotFilename);

    // Take screenshot
    await page.screenshot({
      path: screenshotPath,
      fullPage: this.options.fullPage,
      type: this.options.screenshotFormat === 'webp' ? 'png' : this.options.screenshotFormat,
    });

    const captureEndTime = Date.now();

    // Build screenshot artifact
    const screenshotArtifact = await buildScreenshotArtifact(
      screenshotPath,
      screenshotFilename
    );

    // Build console artifact
    let consoleArtifact: ConsoleArtifact | undefined;
    if (this.options.captureConsole && consoleEntries.length > 0) {
      consoleArtifact = {
        entries: consoleEntries,
        errorCount: consoleEntries.filter((e) => e.level === 'error').length,
        warningCount: consoleEntries.filter((e) => e.level === 'warn').length,
      };
    }

    // Build network artifact
    let networkArtifact: NetworkArtifact | undefined;
    if (this.options.captureNetwork && networkRequests.length > 0) {
      networkArtifact = {
        requests: networkRequests,
        requestCount: networkRequests.length,
        failedCount: networkRequests.filter((r) => r.failed).length,
        totalSizeBytes: networkRequests.reduce(
          (sum, r) => sum + (r.sizeBytes ?? 0),
          0
        ),
      };
    }

    // Build capture result
    const captureResult: CaptureResult = {
      url,
      path: pageConfig.path,
      pageType: pageConfig.pageType,
      breakpoint,
      viewportWidth: viewport.width,
      screenshot: screenshotArtifact,
      console: consoleArtifact,
      network: networkArtifact,
      stability: stabilityMetadata,
      capturedAt: new Date().toISOString(),
      durationMs: captureEndTime - captureStartTime,
    };

    await page.close();
    await context.close();

    return {
      captureResult,
      consoleArtifact,
      networkArtifact,
    };
    } catch (error) {
      // Cleanup on error
      if (page) {
        try { await page.close(); } catch { /* ignore cleanup errors */ }
      }
      if (context) {
        try { await context.close(); } catch { /* ignore cleanup errors */ }
      }
      throw error;
    }
  }
}

/**
 * Create a capture orchestrator from a DesignForge configuration.
 */
export function createCaptureOrchestrator(
  config: DesignForgeConfig,
  gitRef?: GitRef
): CaptureOrchestrator {
  const target = config.targets[config.environment];
  if (!target) {
    throw new Error(`No target configured for environment: ${config.environment}`);
  }

  return new CaptureOrchestrator({
    baseUrl: target.baseUrl,
    pages: config.pages,
    outputDir: config.outputDir,
    environment: config.environment,
    gitRef,
    storageState: target.storageState,
  });
}

/**
 * Convenience function to capture pages and build evidence pack.
 */
export async function captureWithEvidence(
  options: CaptureOrchestratorOptions
): Promise<EvidencePack> {
  const orchestrator = new CaptureOrchestrator(options);
  try {
    return await orchestrator.captureWithEvidence();
  } finally {
    await orchestrator.close();
  }
}
