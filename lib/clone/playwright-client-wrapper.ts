/**
 * DesignForge Playwright Client Wrapper
 *
 * Lightweight wrapper around Playwright's Page that implements the same interface
 * extractors expect from AgentBrowserClient. This allows running extractors directly
 * on a Playwright page within the CloneCaptureOrchestrator's browser session.
 *
 * @module designforge/lib/clone/playwright-client-wrapper
 */

import type { Page, BrowserContext } from 'playwright';
import * as crypto from 'crypto';
import type {
  ExtractedContent,
  ExtractedLink,
  ExtractedImage,
  ExtractedForm,
  ExtractedStyles,
  ExtractedMetadata,
  PageSnapshot,
  ElementRef,
  NavigateOptions,
  NavigateResult,
  ScreenshotOptions,
  ScreenshotResult,
  Breakpoint,
} from '../browser/types';
import { BREAKPOINT_CONFIGS } from '../browser/types';
import { stat, mkdir } from 'fs/promises';
import { dirname } from 'path';

// =============================================================================
// Playwright Client Wrapper
// =============================================================================

/**
 * Wrapper around Playwright Page that provides the AgentBrowserClient interface.
 * Designed for use within CloneCaptureOrchestrator where we want to run extractors
 * on the same page without opening new browser sessions.
 */
export class PlaywrightClientWrapper {
  private page: Page;
  private context: BrowserContext | null;
  private currentUrl = '';

  constructor(page: Page, context?: BrowserContext) {
    this.page = page;
    this.context = context ?? null;
    this.currentUrl = page.url();
  }

  /**
   * Get the underlying Playwright page.
   */
  getPage(): Page {
    return this.page;
  }

  /**
   * Navigate to a URL.
   */
  async navigate(url: string, options: NavigateOptions = {}): Promise<NavigateResult> {
    const startTime = Date.now();

    await this.page.goto(url, {
      waitUntil: options.waitUntil ?? 'domcontentloaded',
      timeout: options.timeout ?? 30000,
    });

    this.currentUrl = this.page.url();
    const durationMs = Date.now() - startTime;

    return {
      url: this.currentUrl,
      status: 200,
      durationMs,
    };
  }

  /**
   * Set viewport size.
   */
  async setViewport(width: number, height: number): Promise<void> {
    await this.page.setViewportSize({ width, height });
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
    const startTime = Date.now();

    // Ensure output directory exists
    await mkdir(dirname(options.path), { recursive: true });

    await this.page.screenshot({
      path: options.path,
      fullPage: options.fullPage ?? true,
      type: options.type ?? 'png',
      quality: options.type === 'jpeg' ? options.quality : undefined,
    });

    const durationMs = Date.now() - startTime;

    // Get file stats
    const stats = await stat(options.path);

    const viewport = this.page.viewportSize();
    const width = options.clip?.width ?? viewport?.width ?? 1280;
    const height = options.fullPage
      ? await this.page.evaluate(() => document.documentElement.scrollHeight)
      : (options.clip?.height ?? viewport?.height ?? 720);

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
    try {
      // Check if page is valid
      if (!this.page || this.page.isClosed()) {
        return this.createEmptySnapshot();
      }

      let accessibilityTree = null;
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((this.page as any).accessibility?.snapshot) {
          accessibilityTree = await (this.page as any).accessibility.snapshot({
            interestingOnly: false,
          });
        }
      } catch (accessibilityError) {
        console.warn('[PlaywrightClientWrapper] Accessibility API unavailable:', accessibilityError);
      }

      const viewport = this.page.viewportSize();

      return {
        url: this.currentUrl,
        title: await this.page.title().catch(() => ''),
        tree: accessibilityTree ? this.convertAccessibilityNode(accessibilityTree) : this.createEmptyTree(),
        timestamp: new Date().toISOString(),
        viewport: {
          width: viewport?.width ?? 1280,
          height: viewport?.height ?? 720,
        },
      };
    } catch (error) {
      console.warn('[PlaywrightClientWrapper] snapshot() failed:', error);
      return this.createEmptySnapshot();
    }
  }

  /**
   * Create an empty snapshot for fallback.
   */
  private createEmptySnapshot(): PageSnapshot {
    return {
      url: this.currentUrl || '',
      title: '',
      tree: this.createEmptyTree(),
      timestamp: new Date().toISOString(),
      viewport: { width: 1280, height: 720 },
    };
  }

  /**
   * Create an empty accessibility tree for fallback.
   */
  private createEmptyTree(): ElementRef {
    return {
      ref: 'root',
      role: 'none',
      name: '',
    };
  }

  /**
   * Extract all content from the current page.
   * This is the primary method used by extractors.
   */
  async extract(): Promise<ExtractedContent> {
    const html = await this.html();
    const text = await this.text();
    const snapshot = await this.snapshot();
    const links = await this.extractLinks();
    const images = await this.extractImages();
    const forms = await this.extractForms();
    const styles = await this.extractStyles();
    const metadata = await this.extractMetadata();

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
    return this.page.content();
  }

  /**
   * Alias for html() - matches AgentBrowserManager interface.
   */
  async content(): Promise<string> {
    return this.html();
  }

  /**
   * Get page text content.
   */
  async text(): Promise<string> {
    return this.page.evaluate(() => document.body.innerText);
  }

  /**
   * Get page title.
   */
  async title(): Promise<string> {
    return this.page.title();
  }

  /**
   * Execute JavaScript in the page context.
   */
  async evaluate<T>(fn: () => T | Promise<T>): Promise<T> {
    return this.page.evaluate(fn);
  }

  /**
   * Wait for a selector to be visible.
   */
  async waitForSelector(
    selector: string,
    options?: { timeout?: number; state?: 'visible' | 'hidden' | 'attached' | 'detached' }
  ): Promise<void> {
    await this.page.waitForSelector(selector, {
      timeout: options?.timeout ?? 30000,
      state: options?.state ?? 'visible',
    });
  }

  /**
   * Wait for network to be idle.
   */
  async waitForNetworkIdle(options?: { timeout?: number }): Promise<void> {
    await this.page.waitForLoadState('networkidle', {
      timeout: options?.timeout ?? 30000,
    });
  }

  /**
   * Click on an element.
   */
  async click(selector: string): Promise<void> {
    await this.page.click(selector);
  }

  /**
   * Fill text into an element.
   */
  async fill(selector: string, text: string): Promise<void> {
    await this.page.fill(selector, text);
  }

  /**
   * Scroll to position or element.
   */
  async scroll(options: { x?: number; y?: number; selector?: string }): Promise<void> {
    if (options.selector) {
      await this.page.locator(options.selector).scrollIntoViewIfNeeded();
    } else {
      await this.page.evaluate(
        ({ x, y }) => window.scrollTo(x ?? 0, y ?? 0),
        { x: options.x, y: options.y }
      );
    }
  }

  /**
   * Add a style tag to the page.
   */
  async addStyleTag(options: { content: string }): Promise<void> {
    await this.page.addStyleTag({ content: options.content });
  }

  /**
   * Add an init script to the page context.
   */
  async addInitScript(script: string): Promise<void> {
    await this.page.addInitScript(script);
  }

  /**
   * Get current URL.
   */
  url(): string {
    return this.currentUrl || this.page.url();
  }

  /**
   * Close the page.
   */
  async close(): Promise<void> {
    await this.page.close();
  }

  // ===========================================================================
  // Private extraction methods
  // ===========================================================================

  private convertAccessibilityNode(node: any): ElementRef {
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
    return this.page.evaluate(() => {
      const baseOrigin = window.location.origin;
      const links: ExtractedLink[] = [];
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
    return this.page.evaluate(() => {
      const images: ExtractedImage[] = [];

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
    return this.page.evaluate(() => {
      const forms: ExtractedForm[] = [];

      document.querySelectorAll('form').forEach((form) => {
        const fields: ExtractedForm['fields'] = [];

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

          const fieldData: ExtractedForm['fields'][0] = {
            name,
            type:
              field.tagName === 'SELECT'
                ? 'select'
                : field.tagName === 'TEXTAREA'
                ? 'textarea'
                : (input as HTMLInputElement).type || 'text',
            label,
            placeholder: (input as HTMLInputElement).placeholder || undefined,
            required: input.required,
          };

          // Get select options
          if (field.tagName === 'SELECT') {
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
    return this.page.evaluate(() => {
      const styles: ExtractedStyles = {
        cssVariables: {},
        colors: [],
        fonts: [],
        breakpoints: [],
      };

      // Extract CSS custom properties from :root
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules || [])) {
            if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
              for (const prop of Array.from(rule.style)) {
                if (prop.startsWith('--')) {
                  styles.cssVariables[prop] = rule.style.getPropertyValue(prop).trim();
                }
              }
            }
            // Extract media query breakpoints
            if (rule instanceof CSSMediaRule) {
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

      // Extract colors and fonts from elements
      const colorSet = new Set<string>();
      const fontSet = new Set<string>();

      document.querySelectorAll('*').forEach((el) => {
        const computed = window.getComputedStyle(el);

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
    return this.page.evaluate(() => {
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
          document.querySelector('link[rel="icon"]')?.getAttribute('href') ||
          document.querySelector('link[rel="shortcut icon"]')?.getAttribute('href') ||
          undefined,
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') || undefined,
        language: document.documentElement.lang || undefined,
      };
    });
  }
}

/**
 * Create a PlaywrightClientWrapper from a Playwright page.
 */
export function createPlaywrightClientWrapper(
  page: Page,
  context?: BrowserContext
): PlaywrightClientWrapper {
  return new PlaywrightClientWrapper(page, context);
}
