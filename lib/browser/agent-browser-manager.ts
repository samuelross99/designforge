/**
 * DesignForge Agent-Browser Manager
 *
 * Wrapper around agent-browser's BrowserManager that provides
 * unified access to both agent-browser commands and underlying
 * Playwright functionality for fallback operations.
 *
 * @module designforge/lib/browser/agent-browser-manager
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import type {
  AgentBrowserManagerConfig,
  AgentBrowserSession,
  CLICommandResult,
} from './types';

// Dynamic import for agent-browser (it may not be installed in all environments)
type BrowserManager = import('agent-browser/dist/browser.js').BrowserManager;
type Command = import('agent-browser/dist/types.js').Command;
type Response = import('agent-browser/dist/types.js').Response;

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: Required<AgentBrowserManagerConfig> = {
  headless: true,
  timeout: 30000,
  useCLI: false,
  fallbackToPlaywright: true,
  viewport: { width: 1280, height: 720 },
  colorScheme: 'light',
  userAgent: '',
  profile: 'default',
};

// =============================================================================
// Agent Browser Manager
// =============================================================================

/**
 * Unified browser manager that wraps agent-browser's BrowserManager
 * while providing Playwright fallback for advanced operations.
 */
export class AgentBrowserManager {
  private config: Required<AgentBrowserManagerConfig>;
  private browserManager: BrowserManager | null = null;
  private playwrightFallback: {
    browser: Browser | null;
    context: BrowserContext | null;
    page: Page | null;
  } = { browser: null, context: null, page: null };
  private commandId = 0;
  private currentUrl = '';
  private sessionId: string;
  private helperInjected = false;

  constructor(config: AgentBrowserManagerConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.sessionId = `designforge-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  /**
   * Initialize the browser using agent-browser's BrowserManager.
   */
  async launch(): Promise<void> {
    if (this.browserManager) {
      return; // Already launched
    }

    try {
      // Dynamically import agent-browser
      const { BrowserManager } = await import('agent-browser/dist/browser.js');
      this.browserManager = new BrowserManager();

      // Launch browser via BrowserManager
      await this.browserManager.launch({
        id: this.nextCommandId(),
        action: 'launch',
        headless: this.config.headless,
        viewport: this.config.viewport,
        userAgent: this.config.userAgent || undefined,
      });

      // Add init script to define __name helper for esbuild compatibility
      // Use string to avoid esbuild adding __name to this script itself
      const page = this.browserManager.getPage();
      if (page) {
        await page.addInitScript(`
          if (typeof globalThis.__name === 'undefined') {
            globalThis.__name = function(fn) { return fn; };
          }
        `);
      }
    } catch (error) {
      // If agent-browser fails, fall back to direct Playwright
      if (this.config.fallbackToPlaywright) {
        console.warn('[AgentBrowserManager] agent-browser unavailable, using Playwright fallback');
        await this.launchPlaywrightFallback();
      } else {
        throw error;
      }
    }
  }

  /**
   * Launch Playwright directly as fallback.
   */
  private async launchPlaywrightFallback(): Promise<void> {
    const { chromium } = await import('playwright');

    this.playwrightFallback.browser = await chromium.launch({
      headless: this.config.headless,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    this.playwrightFallback.context = await this.playwrightFallback.browser.newContext({
      colorScheme: this.config.colorScheme,
      userAgent: this.config.userAgent || undefined,
      viewport: this.config.viewport,
    });

    this.playwrightFallback.page = await this.playwrightFallback.context.newPage();

    // Add init script to define __name helper (used by esbuild for function name preservation)
    // Without this, page.evaluate() fails with "__name is not defined"
    // Use string to avoid esbuild adding __name to this script itself
    await this.playwrightFallback.page.addInitScript(`
      if (typeof globalThis.__name === 'undefined') {
        globalThis.__name = function(fn) { return fn; };
      }
    `);
  }

  /**
   * Close the browser.
   */
  async close(): Promise<void> {
    if (this.browserManager) {
      try {
        await this.browserManager.close();
      } catch {
        // Ignore close errors
      }
      this.browserManager = null;
    }

    if (this.playwrightFallback.page) {
      try {
        await this.playwrightFallback.page.close();
      } catch {
        // Ignore
      }
      this.playwrightFallback.page = null;
    }

    if (this.playwrightFallback.context) {
      try {
        await this.playwrightFallback.context.close();
      } catch {
        // Ignore
      }
      this.playwrightFallback.context = null;
    }

    if (this.playwrightFallback.browser) {
      try {
        await this.playwrightFallback.browser.close();
      } catch {
        // Ignore
      }
      this.playwrightFallback.browser = null;
    }
  }

  /**
   * Get the underlying Playwright page for fallback operations.
   * This is needed for operations that agent-browser doesn't support well.
   */
  getPlaywrightPage(): Page | null {
    if (this.browserManager) {
      try {
        return this.browserManager.getPage();
      } catch {
        return null;
      }
    }
    return this.playwrightFallback.page;
  }

  /**
   * Check if we're using the Playwright fallback.
   */
  isUsingPlaywrightFallback(): boolean {
    return this.browserManager === null && this.playwrightFallback.page !== null;
  }

  /**
   * Navigate to a URL.
   */
  async navigate(
    url: string,
    options: { waitUntil?: 'load' | 'domcontentloaded' | 'networkidle' } = {}
  ): Promise<{ url: string; title: string }> {
    await this.ensureLaunched();

    // Reset helper flag since page context refreshes on navigation
    this.helperInjected = false;

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      const response = await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'navigate',
          url,
          waitUntil: options.waitUntil ?? 'domcontentloaded',
        },
        this.browserManager
      );

      if (!response.success) {
        throw new Error(response.error);
      }

      this.currentUrl = (response as any).data?.url ?? url;
      return (response as any).data;
    } else {
      const page = this.playwrightFallback.page!;
      await page.goto(url, { waitUntil: options.waitUntil ?? 'domcontentloaded' });
      this.currentUrl = page.url();
      return { url: this.currentUrl, title: await page.title() };
    }
  }

  /**
   * Set viewport size.
   */
  async setViewport(width: number, height: number): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'viewport',
          width,
          height,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.setViewportSize({ width, height });
    }
  }

  /**
   * Take a screenshot.
   */
  async screenshot(options: {
    path?: string;
    fullPage?: boolean;
    format?: 'png' | 'jpeg';
    quality?: number;
    selector?: string;
  }): Promise<{ path?: string; base64?: string }> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      const response = await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'screenshot',
          path: options.path,
          fullPage: options.fullPage ?? true,
          selector: options.selector,
          format: options.format ?? 'png',
          quality: options.quality,
        },
        this.browserManager
      );

      if (!response.success) {
        throw new Error(response.error);
      }

      return (response as any).data;
    } else {
      const page = this.playwrightFallback.page!;
      const buffer = await page.screenshot({
        path: options.path,
        fullPage: options.fullPage ?? true,
        type: options.format ?? 'png',
        quality: options.format === 'jpeg' ? options.quality : undefined,
      });

      return {
        path: options.path,
        base64: buffer.toString('base64'),
      };
    }
  }

  /**
   * Get page accessibility snapshot.
   */
  async snapshot(): Promise<string> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const snapshot = await this.browserManager.getSnapshot();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (snapshot as any).markdown ?? JSON.stringify(snapshot, null, 2);
    } else {
      // Fallback: use Playwright's accessibility snapshot
      const page = this.playwrightFallback.page!;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const snapshot = await (page as any).accessibility.snapshot();
      return JSON.stringify(snapshot, null, 2);
    }
  }

  /**
   * Add CSS styles to the page.
   * Agent-browser supports this via 'addstyle' command.
   */
  async addStyleTag(options: { content?: string; url?: string }): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'addstyle',
          content: options.content,
          url: options.url,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.addStyleTag(options);
    }
  }

  /**
   * Add init script to be run before page load.
   * Agent-browser supports this via 'addinitscript' command.
   */
  async addInitScript(script: string): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'addinitscript',
          script,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.addInitScript(script);
    }
  }

  /**
   * Set HTML content directly.
   * Agent-browser supports this via 'setcontent' command.
   */
  async setContent(html: string): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'setcontent',
          html,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.setContent(html);
    }
  }

  /**
   * Evaluate JavaScript in page context.
   * This always uses Playwright directly for complex return values.
   */
  async evaluate<T>(fn: () => T | Promise<T>): Promise<T>;
  async evaluate<T, A extends unknown[]>(
    fn: (...args: A) => T | Promise<T>,
    ...args: A
  ): Promise<T>;
  async evaluate<T>(fn: unknown, ...args: unknown[]): Promise<T> {
    await this.ensureLaunched();

    // For evaluate, always use the underlying Playwright page
    // as agent-browser's evaluate only supports string scripts
    const page = this.getPlaywrightPage();
    if (!page) {
      throw new Error('No page available for evaluate');
    }

    // Ensure __name helper is defined (esbuild adds this to serialized functions)
    // This must be done before the actual evaluate to avoid "__name is not defined" errors
    // Use string-based evaluation to avoid the helper being needed in this call itself
    if (!this.helperInjected) {
      await page.evaluate(`
        if (typeof globalThis.__name === 'undefined') {
          globalThis.__name = function(fn) { return fn; };
        }
      `);
      this.helperInjected = true;
    }

    return page.evaluate(fn as any, ...(args as any));
  }

  /**
   * Evaluate a string script in page context.
   * Agent-browser supports this directly.
   */
  async evaluateScript(script: string): Promise<unknown> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      const response = await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'evaluate',
          script,
        },
        this.browserManager
      );

      if (!response.success) {
        throw new Error(response.error);
      }

      return (response as any).data?.result;
    } else {
      return this.playwrightFallback.page!.evaluate(script);
    }
  }

  /**
   * Get page HTML content.
   */
  async content(selector?: string): Promise<string> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      const response = await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'content',
          selector,
        },
        this.browserManager
      );

      if (!response.success) {
        throw new Error(response.error);
      }

      return (response as any).data?.html ?? '';
    } else {
      return this.playwrightFallback.page!.content();
    }
  }

  /**
   * Wait for network to be idle.
   */
  async waitForNetworkIdle(options?: { timeout?: number }): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'waitforloadstate',
          state: 'networkidle',
          timeout: options?.timeout,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.waitForLoadState('networkidle', options);
    }
  }

  /**
   * Wait for a selector.
   */
  async waitForSelector(
    selector: string,
    options?: { timeout?: number; state?: 'attached' | 'detached' | 'visible' | 'hidden' }
  ): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'wait',
          selector,
          timeout: options?.timeout,
          state: options?.state,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
        this.browserManager
      );
    } else {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await this.playwrightFallback.page!.waitForSelector(selector, options as any);
    }
  }

  /**
   * Click on an element.
   */
  async click(selector: string): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'click',
          selector,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.click(selector);
    }
  }

  /**
   * Fill an input.
   */
  async fill(selector: string, value: string): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'fill',
          selector,
          value,
        },
        this.browserManager
      );
    } else {
      await this.playwrightFallback.page!.fill(selector, value);
    }
  }

  /**
   * Scroll the page.
   */
  async scroll(options: {
    x?: number;
    y?: number;
    selector?: string;
    direction?: 'up' | 'down' | 'left' | 'right';
    amount?: number;
  }): Promise<void> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'scroll',
          ...options,
        },
        this.browserManager
      );
    } else if (options.selector) {
      await this.playwrightFallback.page!.locator(options.selector).scrollIntoViewIfNeeded();
    } else {
      await this.playwrightFallback.page!.evaluate(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ({ x, y }) => (globalThis as any).window.scrollTo(x ?? 0, y ?? 0),
        { x: options.x, y: options.y }
      );
    }
  }

  /**
   * Get current URL.
   */
  url(): string {
    return this.currentUrl;
  }

  /**
   * Get page title.
   */
  async title(): Promise<string> {
    await this.ensureLaunched();

    if (this.browserManager) {
      const { executeCommand } = await import('agent-browser/dist/actions.js');
      const response = await executeCommand(
        {
          id: this.nextCommandId(),
          action: 'title',
        },
        this.browserManager
      );

      if (!response.success) {
        throw new Error(response.error);
      }

      return (response as any).data ?? '';
    } else {
      return this.playwrightFallback.page!.title();
    }
  }

  /**
   * Get console messages.
   * Agent-browser supports this via 'console' command.
   */
  async getConsoleMessages(): Promise<Array<{ type: string; text: string; timestamp: number }>> {
    await this.ensureLaunched();

    if (this.browserManager) {
      return this.browserManager.getConsoleMessages();
    }

    // Fallback doesn't track console messages by default
    return [];
  }

  /**
   * Get page errors.
   * Agent-browser supports this via 'errors' command.
   */
  async getPageErrors(): Promise<Array<{ message: string; timestamp: number }>> {
    await this.ensureLaunched();

    if (this.browserManager) {
      return this.browserManager.getPageErrors();
    }

    // Fallback doesn't track errors by default
    return [];
  }

  /**
   * Start console tracking (for fallback mode).
   */
  startConsoleTracking(): void {
    if (this.browserManager) {
      this.browserManager.startConsoleTracking();
    }
    // For Playwright fallback, we'd need to set up listeners
    // which is handled separately in the capture orchestrator
  }

  /**
   * Start error tracking (for fallback mode).
   */
  startErrorTracking(): void {
    if (this.browserManager) {
      this.browserManager.startErrorTracking();
    }
  }

  /**
   * Get the session info for this browser instance.
   */
  getSession(): AgentBrowserSession {
    return {
      sessionId: this.sessionId,
      isActive: this.browserManager !== null || this.playwrightFallback.page !== null,
      startedAt: new Date().toISOString(),
      currentUrl: this.currentUrl,
      usingFallback: this.isUsingPlaywrightFallback(),
    };
  }

  // ===========================================================================
  // Private methods
  // ===========================================================================

  private async ensureLaunched(): Promise<void> {
    if (!this.browserManager && !this.playwrightFallback.page) {
      await this.launch();
    }
  }

  private nextCommandId(): string {
    return `cmd-${++this.commandId}`;
  }
}

/**
 * Create a new agent browser manager instance.
 */
export function createAgentBrowserManager(
  config?: AgentBrowserManagerConfig
): AgentBrowserManager {
  return new AgentBrowserManager(config);
}
