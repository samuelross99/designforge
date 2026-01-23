/**
 * DesignForge Agent-Browser Client
 *
 * Wrapper for the agent-browser CLI tool that provides a typed interface
 * for browser automation. Uses Playwright under the hood but provides
 * a simpler, AI-friendly interface.
 *
 * For the website cloning feature, we use Playwright directly but structure
 * the API similar to agent-browser for future migration potential.
 *
 * @module designforge/lib/browser/agent-browser-client
 */

import type { Browser, BrowserContext, Page } from 'playwright';
import { chromium } from 'playwright';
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
  BREAKPOINT_CONFIGS,
} from './types';
import { writeFile, stat } from 'fs/promises';
import { dirname } from 'path';
import { mkdir } from 'fs/promises';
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
 * Designed to be compatible with agent-browser's interface while using
 * Playwright for actual browser control.
 */
export class AgentBrowserClient {
  private config: Required<BrowserClientConfig>;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private eventHandlers: BrowserEventHandler[] = [];
  private currentUrl: string = '';

  constructor(config: BrowserClientConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize the browser.
   */
  async launch(): Promise<void> {
    if (this.browser) {
      return; // Already launched
    }

    this.browser = await chromium.launch({
      headless: this.config.headless,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    this.context = await this.browser.newContext({
      colorScheme: this.config.colorScheme,
      userAgent: this.config.userAgent || undefined,
      extraHTTPHeaders: Object.keys(this.config.extraHeaders).length > 0
        ? this.config.extraHeaders
        : undefined,
      javaScriptEnabled: this.config.javascript,
    });

    this.page = await this.context.newPage();

    // Setup event listeners
    this.page.on('console', (msg) => {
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

    this.page.on('pageerror', (error) => {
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
    if (this.page) {
      await this.page.close();
      this.page = null;
    }
    if (this.context) {
      await this.context.close();
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Navigate to a URL.
   */
  async navigate(url: string, options: NavigateOptions = {}): Promise<NavigateResult> {
    await this.ensurePage();

    const startTime = Date.now();
    const timeout = options.timeout ?? this.config.timeout;

    const response = await this.page!.goto(url, {
      timeout,
      waitUntil: options.waitUntil ?? 'domcontentloaded',
    });

    this.currentUrl = this.page!.url();
    const durationMs = Date.now() - startTime;

    this.emit({
      type: 'navigate',
      timestamp: new Date().toISOString(),
      url: this.currentUrl,
      data: { status: response?.status() ?? 0, durationMs },
    });

    return {
      url: this.currentUrl,
      status: response?.status() ?? 0,
      durationMs,
    };
  }

  /**
   * Set viewport size.
   */
  async setViewport(width: number, height: number): Promise<void> {
    await this.ensurePage();
    await this.page!.setViewportSize({ width, height });
  }

  /**
   * Set viewport for a specific breakpoint.
   */
  async setBreakpoint(breakpoint: Breakpoint): Promise<void> {
    const config = (await import('./types')).BREAKPOINT_CONFIGS[breakpoint];
    await this.setViewport(config.width, config.height);
  }

  /**
   * Take a screenshot.
   */
  async screenshot(options: ScreenshotOptions): Promise<ScreenshotResult> {
    await this.ensurePage();

    const startTime = Date.now();

    // Ensure output directory exists
    await mkdir(dirname(options.path), { recursive: true });

    const screenshotOptions: Parameters<Page['screenshot']>[0] = {
      path: options.path,
      fullPage: options.fullPage ?? true,
      type: options.type ?? 'png',
    };

    if (options.quality && options.type === 'jpeg') {
      screenshotOptions.quality = options.quality;
    }

    if (options.clip) {
      screenshotOptions.clip = options.clip;
      screenshotOptions.fullPage = false;
    }

    await this.page!.screenshot(screenshotOptions);

    const durationMs = Date.now() - startTime;

    // Get file stats
    const stats = await stat(options.path);

    // Get image dimensions (approximate from viewport if fullPage)
    const viewport = this.page!.viewportSize();
    const width = options.clip?.width ?? viewport?.width ?? 1280;
    const height = options.fullPage
      ? await this.page!.evaluate(() => document.documentElement.scrollHeight)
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
    await this.ensurePage();

    const startTime = Date.now();

    // Get accessibility tree
    const accessibilityTree = await this.page!.accessibility.snapshot({
      interestingOnly: false,
    });

    const viewport = this.page!.viewportSize();

    const snapshot: PageSnapshot = {
      url: this.currentUrl,
      title: await this.page!.title(),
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
    await this.ensurePage();

    const startTime = Date.now();

    // Get HTML and text
    const html = await this.page!.content();
    const text = await this.page!.evaluate(() => document.body.innerText);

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
    await this.ensurePage();
    return this.page!.content();
  }

  /**
   * Get page text content.
   */
  async text(): Promise<string> {
    await this.ensurePage();
    return this.page!.evaluate(() => document.body.innerText);
  }

  /**
   * Execute JavaScript in the page context.
   */
  async evaluate<T>(fn: () => T | Promise<T>): Promise<T> {
    await this.ensurePage();
    return this.page!.evaluate(fn);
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
    await this.ensurePage();

    const timeout = options.timeout ?? this.config.timeout;

    if (options.selector) {
      await this.page!.waitForSelector(options.selector, {
        timeout,
        state: options.state ?? 'visible',
      });
    } else if (options.text) {
      await this.page!.waitForFunction(
        (text) => document.body.innerText.includes(text),
        options.text,
        { timeout }
      );
    }
  }

  /**
   * Wait for network to be idle.
   */
  async waitForNetworkIdle(options?: { timeout?: number }): Promise<void> {
    await this.ensurePage();
    await this.page!.waitForLoadState('networkidle', {
      timeout: options?.timeout ?? this.config.timeout,
    });
  }

  /**
   * Click on an element.
   */
  async click(selector: string): Promise<void> {
    await this.ensurePage();
    await this.page!.click(selector);
  }

  /**
   * Type text into an element.
   */
  async type(selector: string, text: string): Promise<void> {
    await this.ensurePage();
    await this.page!.fill(selector, text);
  }

  /**
   * Scroll to position or element.
   */
  async scroll(options: { x?: number; y?: number; selector?: string }): Promise<void> {
    await this.ensurePage();

    if (options.selector) {
      await this.page!.locator(options.selector).scrollIntoViewIfNeeded();
    } else {
      await this.page!.evaluate(({ x, y }) => {
        window.scrollTo(x ?? 0, y ?? 0);
      }, { x: options.x, y: options.y });
    }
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
    return this.page;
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

  private async ensurePage(): Promise<void> {
    if (!this.page) {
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
    return this.page!.evaluate(() => {
      const baseOrigin = window.location.origin;
      const links: Array<{ href: string; text: string; internal: boolean }> = [];
      const seen = new Set<string>();

      document.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        if (!href || seen.has(href)) return;
        seen.add(href);

        let absoluteUrl: string;
        let internal = false;

        try {
          const url = new URL(href, window.location.href);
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
    return this.page!.evaluate(() => {
      const images: Array<{
        src: string;
        alt?: string;
        width?: number;
        height?: number;
        lazy?: boolean;
      }> = [];

      document.querySelectorAll('img').forEach((img) => {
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
      document.querySelectorAll('[style*="background-image"]').forEach((el) => {
        const style = (el as HTMLElement).style.backgroundImage;
        const match = style.match(/url\(['"]?([^'"]+)['"]?\)/);
        if (match && match[1]) {
          images.push({ src: match[1] });
        }
      });

      return images;
    });
  }

  private async extractForms(): Promise<ExtractedForm[]> {
    return this.page!.evaluate(() => {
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

      document.querySelectorAll('form').forEach((form) => {
        const fields: typeof forms[0]['fields'] = [];

        form.querySelectorAll('input, select, textarea').forEach((field) => {
          const input = field as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          const name = input.name || input.id || '';
          if (!name) return;

          // Find associated label
          let label: string | undefined;
          const labelEl = document.querySelector(`label[for="${input.id}"]`);
          if (labelEl) {
            label = labelEl.textContent?.trim();
          }

          const fieldData: typeof fields[0] = {
            name,
            type: input.tagName === 'SELECT'
              ? 'select'
              : input.tagName === 'TEXTAREA'
              ? 'textarea'
              : (input as HTMLInputElement).type || 'text',
            label,
            placeholder: (input as HTMLInputElement).placeholder || undefined,
            required: input.required,
          };

          // Get select options
          if (input.tagName === 'SELECT') {
            fieldData.options = Array.from((input as HTMLSelectElement).options).map(
              (opt) => opt.text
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
    return this.page!.evaluate(() => {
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
      const rootStyles = getComputedStyle(document.documentElement);
      for (const prop of Array.from(document.styleSheets)) {
        try {
          const sheet = prop as CSSStyleSheet;
          for (const rule of Array.from(sheet.cssRules || [])) {
            if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
              for (const styleProp of Array.from(rule.style)) {
                if (styleProp.startsWith('--')) {
                  styles.cssVariables[styleProp] = rule.style.getPropertyValue(styleProp).trim();
                }
              }
            }
            // Extract media query breakpoints
            if (rule instanceof CSSMediaRule) {
              const match = rule.conditionText.match(/\((?:min|max)-width:\s*(\d+)px\)/);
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

      document.querySelectorAll('*').forEach((el) => {
        const computed = getComputedStyle(el);

        // Colors
        const color = computed.color;
        const bgColor = computed.backgroundColor;
        if (color && color !== 'rgba(0, 0, 0, 0)') colorSet.add(color);
        if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)') colorSet.add(bgColor);

        // Fonts
        const font = computed.fontFamily;
        if (font) {
          font.split(',').forEach((f) => {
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
    return this.page!.evaluate(() => {
      const getMeta = (name: string): string | undefined => {
        const el =
          document.querySelector(`meta[name="${name}"]`) ||
          document.querySelector(`meta[property="${name}"]`);
        return el?.getAttribute('content') || undefined;
      };

      return {
        title: document.title,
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
          document.querySelector<HTMLLinkElement>('link[rel="icon"]')?.href ||
          document.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]')?.href,
        canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href,
        language: document.documentElement.lang || undefined,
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
