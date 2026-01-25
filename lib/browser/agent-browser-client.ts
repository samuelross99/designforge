/**
 * DesignForge Agent-Browser Client
 *
 * Wrapper for the agent-browser CLI tool that provides a typed interface
 * for browser automation. Uses agent-browser's BrowserManager with
 * Playwright fallback for unsupported operations.
 *
 * @module designforge/lib/browser/agent-browser-client
 */

import type { Page } from 'playwright';
import type {
  BrowserClientConfig,
  BrowserEvent,
  BrowserEventHandler,
  NavigateOptions,
  NavigateResult,
  ScreenshotOptions,
  ScreenshotResult,
  PageSnapshot,
  ExtractedContent,
  ExtractedLink,
  ExtractedImage,
  ExtractedForm,
  ExtractedStyles,
  ExtractedMetadata,
  Breakpoint,
} from './types';
import { BREAKPOINT_CONFIGS } from './types';
import { AgentBrowserManager } from './agent-browser-manager';
import { stat, mkdir } from 'fs/promises';
import { dirname } from 'path';
import * as crypto from 'crypto';

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: Required<BrowserClientConfig> = {
  headless: true,
  timeout: 30000,
  profile: 'default',
  colorScheme: 'light',
  javascript: true,
  blockAds: false,
  userAgent: '',
  extraHeaders: {},
};

// =============================================================================
// Agent Browser Client
// =============================================================================

/**
 * Browser client that provides a high-level API for browser automation.
 * Uses agent-browser's BrowserManager with Playwright fallback.
 */
export class AgentBrowserClient {
  private config: Required<BrowserClientConfig>;
  private manager: AgentBrowserManager | null = null;
  private eventHandlers: BrowserEventHandler[] = [];
  private currentUrl = '';

  constructor(config: BrowserClientConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize the browser.
   */
  async launch(): Promise<void> {
    if (this.manager) {
      return; // Already launched
    }

    this.manager = new AgentBrowserManager({
      headless: this.config.headless,
      timeout: this.config.timeout,
      fallbackToPlaywright: true,
      colorScheme: this.config.colorScheme,
      userAgent: this.config.userAgent || undefined,
      profile: this.config.profile,
    });

    await this.manager.launch();

    // Set up event tracking if we have a Playwright page
    const page = this.manager.getPlaywrightPage();
    if (page) {
      this.setupEventListeners(page);
    }
  }

  /**
   * Set up event listeners on the Playwright page.
   */
  private setupEventListeners(page: Page): void {
    page.on('console', (msg) => {
      this.emit({
        type: 'console',
        timestamp: new Date().toISOString(),
        url: this.currentUrl,
        data: {
          level: msg.type(),
          text: msg.text(),
        },
      });
    });

    page.on('pageerror', (error) => {
      this.emit({
        type: 'error',
        timestamp: new Date().toISOString(),
        url: this.currentUrl,
        error: error.message,
      });
    });
  }

  /**
   * Close the browser.
   */
  async close(): Promise<void> {
    if (this.manager) {
      await this.manager.close();
      this.manager = null;
    }
  }

  /**
   * Navigate to a URL.
   */
  async navigate(url: string, options: NavigateOptions = {}): Promise<NavigateResult> {
    await this.ensureManager();

    const startTime = Date.now();

    const result = await this.manager!.navigate(url, {
      waitUntil: options.waitUntil ?? 'domcontentloaded',
    });

    this.currentUrl = result.url;
    const durationMs = Date.now() - startTime;

    this.emit({
      type: 'navigate',
      timestamp: new Date().toISOString(),
      url: this.currentUrl,
      data: { status: 200, durationMs },
    });

    return {
      url: this.currentUrl,
      status: 200, // agent-browser doesn't return status codes directly
      durationMs,
    };
  }

  /**
   * Set viewport size.
   */
  async setViewport(width: number, height: number): Promise<void> {
    await this.ensureManager();
    await this.manager!.setViewport(width, height);
  }

  /**
   * Set viewport for a specific breakpoint.
   */
  async setBreakpoint(breakpoint: Breakpoint): Promise<void> {
    const config = BREAKPOINT_CONFIGS[breakpoint];
    await this.setViewport(config.width, config.height);
  }

  /**
   * Take a screenshot.
   */
  async screenshot(options: ScreenshotOptions): Promise<ScreenshotResult> {
    await this.ensureManager();

    const startTime = Date.now();

    // Ensure output directory exists
    await mkdir(dirname(options.path), { recursive: true });

    const result = await this.manager!.screenshot({
      path: options.path,
      fullPage: options.fullPage ?? true,
      format: options.type ?? 'png',
      quality: options.quality,
      selector: options.element,
    });

    const durationMs = Date.now() - startTime;

    // Get file stats
    const stats = await stat(options.path);

    // Get dimensions from page
    const page = this.manager!.getPlaywrightPage();
    const viewport = page?.viewportSize();
    const width = options.clip?.width ?? viewport?.width ?? 1280;
    const height = options.fullPage
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ? (await this.manager!.evaluate(() => (globalThis as any).document.documentElement.scrollHeight))
      : (options.clip?.height ?? viewport?.height ?? 720);

    this.emit({
      type: 'screenshot',
      timestamp: new Date().toISOString(),
      url: this.currentUrl,
      data: { path: options.path, width, height, durationMs },
    });

    return {
      path: options.path,
      width,
      height,
      sizeBytes: stats.size,
      durationMs,
    };
  }

  /**
   * Get page accessibility snapshot (AI-friendly structure).
   */
  async snapshot(): Promise<PageSnapshot> {
    await this.ensureManager();

    const startTime = Date.now();

    // Use the underlying Playwright page for accessibility snapshot
    const page = this.manager!.getPlaywrightPage();
    if (!page) {
      throw new Error('No page available for snapshot');
    }

    // Try to get accessibility tree, but handle gracefully if not available
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let accessibilityTree: any = null;
    try {
      // Check if accessibility API is available (it may be deprecated in newer Playwright)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((page as any).accessibility && typeof (page as any).accessibility.snapshot === 'function') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        accessibilityTree = await (page as any).accessibility.snapshot({
          interestingOnly: false,
        });
      }
    } catch (error) {
      // Accessibility API may not be available, continue without it
      console.warn('[AgentBrowserClient] Accessibility snapshot not available:', error);
    }

    const viewport = page.viewportSize();

    const snapshot: PageSnapshot = {
      url: this.currentUrl,
      title: await this.manager!.title(),
      tree: this.convertAccessibilityNode(accessibilityTree),
      timestamp: new Date().toISOString(),
      viewport: {
        width: viewport?.width ?? 1280,
        height: viewport?.height ?? 720,
      },
    };

    this.emit({
      type: 'snapshot',
      timestamp: new Date().toISOString(),
      url: this.currentUrl,
      data: { durationMs: Date.now() - startTime },
    });

    return snapshot;
  }

  /**
   * Extract all content from the current page.
   */
  async extract(): Promise<ExtractedContent> {
    await this.ensureManager();

    const startTime = Date.now();

    // Get HTML and text
    const html = await this.html();
    const text = await this.text();

    // Get snapshot
    const snapshot = await this.snapshot();

    // Extract links
    const links = await this.extractLinks();

    // Extract images
    const images = await this.extractImages();

    // Extract forms
    const forms = await this.extractForms();

    // Extract styles
    const styles = await this.extractStyles();

    // Extract metadata
    const metadata = await this.extractMetadata();

    this.emit({
      type: 'extract',
      timestamp: new Date().toISOString(),
      url: this.currentUrl,
      data: {
        durationMs: Date.now() - startTime,
        linksCount: links.length,
        imagesCount: images.length,
        formsCount: forms.length,
      },
    });

    return {
      html,
      text,
      snapshot,
      links,
      images,
      forms,
      styles,
      metadata,
    };
  }

  /**
   * Get page HTML.
   */
  async html(): Promise<string> {
    await this.ensureManager();
    return this.manager!.content();
  }

  /**
   * Get page text content.
   */
  async text(): Promise<string> {
    await this.ensureManager();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => (globalThis as any).document.body.innerText);
  }

  /**
   * Execute JavaScript in the page context.
   */
  async evaluate<T>(fn: () => T | Promise<T>): Promise<T> {
    await this.ensureManager();
    return this.manager!.evaluate(fn);
  }

  /**
   * Wait for a condition.
   */
  async waitFor(options: {
    selector?: string;
    text?: string;
    timeout?: number;
    state?: 'visible' | 'hidden' | 'attached' | 'detached';
  }): Promise<void> {
    await this.ensureManager();

    const timeout = options.timeout ?? this.config.timeout;

    if (options.selector) {
      await this.manager!.waitForSelector(options.selector, {
        timeout,
        state: options.state ?? 'visible',
      });
    } else if (options.text) {
      // Use Playwright page directly for text-based waiting
      const page = this.manager!.getPlaywrightPage();
      if (page) {
        await page.waitForFunction(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (text: string) => (globalThis as any).document.body.innerText.includes(text),
          options.text,
          { timeout }
        );
      }
    }
  }

  /**
   * Wait for network to be idle.
   */
  async waitForNetworkIdle(options?: { timeout?: number }): Promise<void> {
    await this.ensureManager();
    await this.manager!.waitForNetworkIdle({
      timeout: options?.timeout ?? this.config.timeout,
    });
  }

  /**
   * Click on an element.
   */
  async click(selector: string): Promise<void> {
    await this.ensureManager();
    await this.manager!.click(selector);
  }

  /**
   * Type text into an element.
   */
  async type(selector: string, text: string): Promise<void> {
    await this.ensureManager();
    await this.manager!.fill(selector, text);
  }

  /**
   * Scroll to position or element.
   */
  async scroll(options: { x?: number; y?: number; selector?: string }): Promise<void> {
    await this.ensureManager();
    await this.manager!.scroll(options);
  }

  /**
   * Get current URL.
   */
  url(): string {
    return this.currentUrl;
  }

  /**
   * Get underlying Playwright page (for advanced use cases).
   */
  getPage(): Page | null {
    return this.manager?.getPlaywrightPage() ?? null;
  }

  /**
   * Add event handler.
   */
  on(handler: BrowserEventHandler): void {
    this.eventHandlers.push(handler);
  }

  /**
   * Remove event handler.
   */
  off(handler: BrowserEventHandler): void {
    this.eventHandlers = this.eventHandlers.filter((h) => h !== handler);
  }

  // ===========================================================================
  // Private methods
  // ===========================================================================

  private async ensureManager(): Promise<void> {
    if (!this.manager) {
      await this.launch();
    }
  }

  private emit(event: BrowserEvent): void {
    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[AgentBrowserClient] Event handler error:', error);
      }
    }
  }

  private convertAccessibilityNode(node: any): import('./types').ElementRef {
    if (!node) {
      return {
        ref: 'root',
        role: 'none',
        name: '',
      };
    }

    return {
      ref: this.generateRef(node),
      role: node.role || 'none',
      name: node.name || '',
      description: node.description,
      focused: node.focused,
      visible: !node.hidden,
      children: node.children?.map((child: any) => this.convertAccessibilityNode(child)),
    };
  }

  private generateRef(node: any): string {
    const data = `${node.role}:${node.name}:${Date.now()}`;
    return crypto.createHash('md5').update(data).digest('hex').substring(0, 8);
  }

  private async extractLinks(): Promise<ExtractedLink[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => {
      const g = globalThis as any;
      const w = g.window;
      const d = g.document;
      const baseOrigin = w.location.origin;
      const links: Array<{ href: string; text: string; internal: boolean }> = [];
      const seen = new Set<string>();

      d.querySelectorAll('a[href]').forEach((a: any) => {
        const href = a.getAttribute('href') || '';
        if (!href || seen.has(href)) return;
        seen.add(href);

        let absoluteUrl: string;
        let internal = false;

        try {
          const url = new URL(href, w.location.href);
          absoluteUrl = url.href;
          internal = url.origin === baseOrigin;
        } catch {
          absoluteUrl = href;
        }

        links.push({
          href: absoluteUrl,
          text: a.textContent?.trim().slice(0, 200) || '',
          internal,
        });
      });

      return links;
    });
  }

  private async extractImages(): Promise<ExtractedImage[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => {
      const d = (globalThis as any).document;
      const images: Array<{
        src: string;
        alt?: string;
        width?: number;
        height?: number;
        lazy?: boolean;
      }> = [];

      d.querySelectorAll('img').forEach((img: any) => {
        const src = img.src || img.dataset.src;
        if (!src) return;

        images.push({
          src,
          alt: img.alt || undefined,
          width: img.naturalWidth || img.width || undefined,
          height: img.naturalHeight || img.height || undefined,
          lazy: img.loading === 'lazy' || !!img.dataset.src,
        });
      });

      // Also check for background images in inline styles
      d.querySelectorAll('[style*="background-image"]').forEach((el: any) => {
        const style = el.style.backgroundImage;
        const match = style.match(/url\(['"]?([^'"]+)['"]?\)/);
        if (match && match[1]) {
          images.push({ src: match[1] });
        }
      });

      return images;
    });
  }

  private async extractForms(): Promise<ExtractedForm[]> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => {
      const d = (globalThis as any).document;
      const forms: Array<{
        action: string;
        method: string;
        fields: Array<{
          name: string;
          type: string;
          label?: string;
          placeholder?: string;
          required?: boolean;
          options?: string[];
        }>;
      }> = [];

      d.querySelectorAll('form').forEach((form: any) => {
        const fields: typeof forms[0]['fields'] = [];

        form.querySelectorAll('input, select, textarea').forEach((field: any) => {
          const input = field;
          const name = input.name || input.id || '';
          if (!name) return;

          // Find associated label
          let label: string | undefined;
          const labelEl = d.querySelector(`label[for="${input.id}"]`);
          if (labelEl) {
            label = labelEl.textContent?.trim();
          }

          const fieldData: typeof fields[0] = {
            name,
            type: input.tagName === 'SELECT'
              ? 'select'
              : input.tagName === 'TEXTAREA'
              ? 'textarea'
              : input.type || 'text',
            label,
            placeholder: input.placeholder || undefined,
            required: input.required,
          };

          // Get select options
          if (input.tagName === 'SELECT') {
            fieldData.options = Array.from(input.options).map(
              (opt: any) => opt.text
            );
          }

          fields.push(fieldData);
        });

        forms.push({
          action: form.action || '',
          method: form.method || 'get',
          fields,
        });
      });

      return forms;
    });
  }

  private async extractStyles(): Promise<ExtractedStyles> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => {
      const g = globalThis as any;
      const d = g.document;
      const w = g.window;
      const styles: {
        cssVariables: Record<string, string>;
        colors: string[];
        fonts: string[];
        breakpoints: string[];
      } = {
        cssVariables: {},
        colors: [],
        fonts: [],
        breakpoints: [],
      };

      // Extract CSS custom properties from :root
      for (const prop of Array.from(d.styleSheets) as any[]) {
        try {
          const sheet = prop;
          for (const rule of Array.from(sheet.cssRules || []) as any[]) {
            if (rule.type === 1 && rule.selectorText === ':root') { // CSSStyleRule.STYLE_RULE = 1
              for (const styleProp of Array.from(rule.style) as string[]) {
                if (styleProp.startsWith('--')) {
                  styles.cssVariables[styleProp] = rule.style.getPropertyValue(styleProp).trim();
                }
              }
            }
            // Extract media query breakpoints
            if (rule.type === 4) { // CSSMediaRule.MEDIA_RULE = 4
              const match = rule.conditionText?.match(/\((?:min|max)-width:\s*(\d+)px\)/);
              if (match && !styles.breakpoints.includes(match[1])) {
                styles.breakpoints.push(match[1]);
              }
            }
          }
        } catch {
          // CORS blocked stylesheets
        }
      }

      // Extract colors from elements
      const colorSet = new Set<string>();
      const fontSet = new Set<string>();

      d.querySelectorAll('*').forEach((el: any) => {
        const computed = w.getComputedStyle(el);

        // Colors
        const color = computed.color;
        const bgColor = computed.backgroundColor;
        if (color && color !== 'rgba(0, 0, 0, 0)') colorSet.add(color);
        if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)') colorSet.add(bgColor);

        // Fonts
        const font = computed.fontFamily;
        if (font) {
          font.split(',').forEach((f: string) => {
            const cleaned = f.trim().replace(/["']/g, '');
            if (cleaned) fontSet.add(cleaned);
          });
        }
      });

      styles.colors = Array.from(colorSet).slice(0, 50);
      styles.fonts = Array.from(fontSet).slice(0, 20);
      styles.breakpoints.sort((a, b) => parseInt(a) - parseInt(b));

      return styles;
    });
  }

  private async extractMetadata(): Promise<ExtractedMetadata> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return this.manager!.evaluate(() => {
      const d = (globalThis as any).document;
      const getMeta = (name: string): string | undefined => {
        const el =
          d.querySelector(`meta[name="${name}"]`) ||
          d.querySelector(`meta[property="${name}"]`);
        return el?.getAttribute('content') || undefined;
      };

      return {
        title: d.title,
        description: getMeta('description'),
        openGraph: {
          title: getMeta('og:title'),
          description: getMeta('og:description'),
          image: getMeta('og:image'),
          type: getMeta('og:type'),
        },
        twitter: {
          card: getMeta('twitter:card'),
          title: getMeta('twitter:title'),
          description: getMeta('twitter:description'),
          image: getMeta('twitter:image'),
        },
        favicon:
          d.querySelector('link[rel="icon"]')?.href ||
          d.querySelector('link[rel="shortcut icon"]')?.href,
        canonical: d.querySelector('link[rel="canonical"]')?.href,
        language: d.documentElement.lang || undefined,
      };
    });
  }
}

/**
 * Create a new browser client instance.
 */
export function createBrowserClient(config?: BrowserClientConfig): AgentBrowserClient {
  return new AgentBrowserClient(config);
}
