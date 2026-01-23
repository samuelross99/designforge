/**
 * Screenshot Service
 *
 * Captures preview screenshots of page designs using Playwright.
 * Supports multiple viewports and high-quality rendering.
 *
 * @module designforge/lib/preview/screenshot-service
 */

import type { Browser, Page, BrowserContext } from 'playwright';

// =============================================================================
// Types
// =============================================================================

export interface ViewportConfig {
  name: 'mobile' | 'tablet' | 'desktop';
  width: number;
  height: number;
  deviceScaleFactor?: number;
  isMobile?: boolean;
  hasTouch?: boolean;
}

export interface ScreenshotOptions {
  viewports?: ViewportConfig[];
  fullPage?: boolean;
  quality?: number; // 0-100 for JPEG
  format?: 'png' | 'jpeg';
  waitForSelector?: string;
  waitForTimeout?: number; // ms to wait after load
  animations?: 'disabled' | 'allow';
}

export interface ScreenshotResult {
  viewport: string;
  width: number;
  height: number;
  data: Buffer;
  mimeType: string;
  capturedAt: string;
}

export interface ScreenshotServiceResult {
  success: boolean;
  screenshots: ScreenshotResult[];
  error?: string;
  totalDurationMs: number;
}

// =============================================================================
// Constants
// =============================================================================

export const DEFAULT_VIEWPORTS: ViewportConfig[] = [
  {
    name: 'desktop',
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    isMobile: false,
    hasTouch: false,
  },
  {
    name: 'tablet',
    width: 768,
    height: 1024,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  {
    name: 'mobile',
    width: 375,
    height: 812,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  },
];

const DEFAULT_OPTIONS: Required<ScreenshotOptions> = {
  viewports: DEFAULT_VIEWPORTS,
  fullPage: true,
  quality: 90,
  format: 'png',
  waitForSelector: 'main',
  waitForTimeout: 1000,
  animations: 'disabled',
};

// =============================================================================
// Screenshot Service Class
// =============================================================================

export class ScreenshotService {
  private browser: Browser | null = null;
  private isInitialized = false;

  /**
   * Initialize the browser instance
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Dynamic import to avoid bundling playwright in client code
      const { chromium } = await import('playwright');

      this.browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--disable-gpu',
          '--hide-scrollbars',
        ],
      });

      this.isInitialized = true;
    } catch (error) {
      console.error('[ScreenshotService] Failed to initialize browser:', error);
      throw new Error('Failed to initialize screenshot service. Is Playwright installed?');
    }
  }

  /**
   * Close the browser instance
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.isInitialized = false;
    }
  }

  /**
   * Capture screenshots of HTML content at multiple viewports
   */
  async captureFromHTML(
    html: string,
    options: Partial<ScreenshotOptions> = {}
  ): Promise<ScreenshotServiceResult> {
    const startTime = Date.now();
    const opts = { ...DEFAULT_OPTIONS, ...options };

    try {
      await this.initialize();

      if (!this.browser) {
        return {
          success: false,
          screenshots: [],
          error: 'Browser not initialized',
          totalDurationMs: Date.now() - startTime,
        };
      }

      const screenshots: ScreenshotResult[] = [];

      for (const viewport of opts.viewports) {
        const context = await this.browser.newContext({
          viewport: {
            width: viewport.width,
            height: viewport.height,
          },
          deviceScaleFactor: viewport.deviceScaleFactor || 1,
          isMobile: viewport.isMobile || false,
          hasTouch: viewport.hasTouch || false,
        });

        try {
          const page = await context.newPage();

          // Disable animations if requested
          if (opts.animations === 'disabled') {
            await page.addStyleTag({
              content: `
                *, *::before, *::after {
                  animation-duration: 0s !important;
                  animation-delay: 0s !important;
                  transition-duration: 0s !important;
                  transition-delay: 0s !important;
                }
              `,
            });
          }

          // Load the HTML content
          await page.setContent(html, {
            waitUntil: 'networkidle',
          });

          // Wait for selector if specified
          if (opts.waitForSelector) {
            try {
              await page.waitForSelector(opts.waitForSelector, {
                timeout: 5000,
              });
            } catch {
              // Selector not found, continue anyway
            }
          }

          // Additional wait for any async content
          if (opts.waitForTimeout > 0) {
            await page.waitForTimeout(opts.waitForTimeout);
          }

          // Capture screenshot
          const screenshotOptions: Parameters<Page['screenshot']>[0] = {
            fullPage: opts.fullPage,
            type: opts.format,
          };

          if (opts.format === 'jpeg') {
            screenshotOptions.quality = opts.quality;
          }

          const buffer = await page.screenshot(screenshotOptions);

          screenshots.push({
            viewport: viewport.name,
            width: viewport.width,
            height: viewport.height,
            data: buffer,
            mimeType: opts.format === 'jpeg' ? 'image/jpeg' : 'image/png',
            capturedAt: new Date().toISOString(),
          });
        } finally {
          await context.close();
        }
      }

      return {
        success: true,
        screenshots,
        totalDurationMs: Date.now() - startTime,
      };
    } catch (error) {
      console.error('[ScreenshotService] Capture error:', error);
      return {
        success: false,
        screenshots: [],
        error: error instanceof Error ? error.message : 'Unknown error',
        totalDurationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Capture screenshots from a URL
   */
  async captureFromURL(
    url: string,
    options: Partial<ScreenshotOptions> = {}
  ): Promise<ScreenshotServiceResult> {
    const startTime = Date.now();
    const opts = { ...DEFAULT_OPTIONS, ...options };

    try {
      await this.initialize();

      if (!this.browser) {
        return {
          success: false,
          screenshots: [],
          error: 'Browser not initialized',
          totalDurationMs: Date.now() - startTime,
        };
      }

      const screenshots: ScreenshotResult[] = [];

      for (const viewport of opts.viewports) {
        const context = await this.browser.newContext({
          viewport: {
            width: viewport.width,
            height: viewport.height,
          },
          deviceScaleFactor: viewport.deviceScaleFactor || 1,
          isMobile: viewport.isMobile || false,
          hasTouch: viewport.hasTouch || false,
        });

        try {
          const page = await context.newPage();

          // Disable animations if requested
          if (opts.animations === 'disabled') {
            await page.addStyleTag({
              content: `
                *, *::before, *::after {
                  animation-duration: 0s !important;
                  animation-delay: 0s !important;
                  transition-duration: 0s !important;
                  transition-delay: 0s !important;
                }
              `,
            });
          }

          // Navigate to URL
          await page.goto(url, {
            waitUntil: 'networkidle',
            timeout: 30000,
          });

          // Wait for selector if specified
          if (opts.waitForSelector) {
            try {
              await page.waitForSelector(opts.waitForSelector, {
                timeout: 5000,
              });
            } catch {
              // Selector not found, continue anyway
            }
          }

          // Additional wait for any async content
          if (opts.waitForTimeout > 0) {
            await page.waitForTimeout(opts.waitForTimeout);
          }

          // Capture screenshot
          const screenshotOptions: Parameters<Page['screenshot']>[0] = {
            fullPage: opts.fullPage,
            type: opts.format,
          };

          if (opts.format === 'jpeg') {
            screenshotOptions.quality = opts.quality;
          }

          const buffer = await page.screenshot(screenshotOptions);

          screenshots.push({
            viewport: viewport.name,
            width: viewport.width,
            height: viewport.height,
            data: buffer,
            mimeType: opts.format === 'jpeg' ? 'image/jpeg' : 'image/png',
            capturedAt: new Date().toISOString(),
          });
        } finally {
          await context.close();
        }
      }

      return {
        success: true,
        screenshots,
        totalDurationMs: Date.now() - startTime,
      };
    } catch (error) {
      console.error('[ScreenshotService] Capture error:', error);
      return {
        success: false,
        screenshots: [],
        error: error instanceof Error ? error.message : 'Unknown error',
        totalDurationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Capture a single viewport screenshot
   */
  async captureSingleViewport(
    html: string,
    viewport: ViewportConfig,
    options: Omit<ScreenshotOptions, 'viewports'> = {}
  ): Promise<ScreenshotResult | null> {
    const result = await this.captureFromHTML(html, {
      ...options,
      viewports: [viewport],
    });

    if (result.success && result.screenshots.length > 0) {
      return result.screenshots[0];
    }

    return null;
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

// Export a singleton instance for use across the application
let screenshotServiceInstance: ScreenshotService | null = null;

export function getScreenshotService(): ScreenshotService {
  if (!screenshotServiceInstance) {
    screenshotServiceInstance = new ScreenshotService();
  }
  return screenshotServiceInstance;
}

/**
 * Cleanup function to close the browser instance
 * Should be called on process exit
 */
export async function cleanupScreenshotService(): Promise<void> {
  if (screenshotServiceInstance) {
    await screenshotServiceInstance.close();
    screenshotServiceInstance = null;
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Convert viewport name to config
 */
export function getViewportConfig(name: 'mobile' | 'tablet' | 'desktop'): ViewportConfig {
  return DEFAULT_VIEWPORTS.find(v => v.name === name) || DEFAULT_VIEWPORTS[0];
}

/**
 * Convert screenshot buffer to data URL
 */
export function screenshotToDataURL(screenshot: ScreenshotResult): string {
  const base64 = screenshot.data.toString('base64');
  return `data:${screenshot.mimeType};base64,${base64}`;
}

/**
 * Get screenshot dimensions for a viewport with device scale factor
 */
export function getActualDimensions(viewport: ViewportConfig): { width: number; height: number } {
  const scaleFactor = viewport.deviceScaleFactor || 1;
  return {
    width: viewport.width * scaleFactor,
    height: viewport.height * scaleFactor,
  };
}
