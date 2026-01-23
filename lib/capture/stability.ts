/**
 * DesignForge Stability Controller
 *
 * Hardens pages for deterministic capture by disabling animations,
 * freezing time, and ensuring resources are loaded.
 *
 * @module designforge/lib/capture/stability
 */

import type { Page } from 'playwright';
import { StabilityMetadataSchema, type StabilityMetadata } from '../types/capture';

/**
 * Options for stabilizing a page before capture.
 */
export interface StabilityOptions {
  /** Disable CSS animations */
  disableAnimations?: boolean;
  /** Disable CSS transitions */
  disableTransitions?: boolean;
  /** Freeze Date.now() to a specific timestamp */
  freezeTime?: boolean;
  /** Timestamp to freeze to (defaults to current time when prepare() is called) */
  frozenTimestamp?: number;
  /** Wait for all fonts to be loaded */
  waitForFonts?: boolean;
  /** Wait for all images to be loaded */
  waitForImages?: boolean;
  /** Wait for network to be idle */
  waitForNetworkIdle?: boolean;
  /** Scroll to top of page */
  scrollToTop?: boolean;
  /** Additional wait time after stabilization (ms) */
  additionalWaitMs?: number;
}

/**
 * Default stability options for deterministic captures.
 */
export const DEFAULT_STABILITY_OPTIONS: StabilityOptions = {
  disableAnimations: true,
  disableTransitions: true,
  freezeTime: false,
  waitForFonts: true,
  waitForImages: true,
  waitForNetworkIdle: true,
  scrollToTop: true,
  additionalWaitMs: 100,
};

/**
 * CSS injection to disable animations and transitions.
 */
const DISABLE_ANIMATIONS_CSS = `
  *,
  *::before,
  *::after {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
  }
`;

const DISABLE_TRANSITIONS_CSS = `
  *,
  *::before,
  *::after {
    transition-duration: 0s !important;
    transition-delay: 0s !important;
  }
`;

/**
 * Controller for stabilizing pages before capture.
 * Ensures deterministic screenshots by controlling dynamic elements.
 */
export class StabilityController {
  private options: StabilityOptions;
  private startTime: number = 0;
  private endTime: number = 0;
  private appliedControls: Partial<StabilityMetadata> = {};
  private prepared: boolean = false;

  constructor(options: StabilityOptions = {}) {
    this.options = { ...DEFAULT_STABILITY_OPTIONS, ...options };
  }

  /**
   * Prepare a page for deterministic capture.
   *
   * @param page - Playwright Page instance
   * @param options - Optional overrides for stability options
   * @returns Promise that resolves when page is stabilized
   */
  async prepare(page: Page, options?: Partial<StabilityOptions>): Promise<void> {
    const opts = { ...this.options, ...options };
    this.startTime = Date.now();
    this.appliedControls = {};

    // Inject CSS to disable animations
    if (opts.disableAnimations) {
      await page.addStyleTag({ content: DISABLE_ANIMATIONS_CSS });
      this.appliedControls.animationsDisabled = true;
    }

    // Inject CSS to disable transitions
    if (opts.disableTransitions) {
      await page.addStyleTag({ content: DISABLE_TRANSITIONS_CSS });
      this.appliedControls.transitionsDisabled = true;
    }

    // Freeze time if requested
    if (opts.freezeTime) {
      const timestamp = opts.frozenTimestamp ?? Date.now();
      await page.addInitScript(`{
        const __frozenTime = ${timestamp};
        Date.now = () => __frozenTime;
        const __originalDate = Date;
        Date = class extends __originalDate {
          constructor(...args) {
            if (args.length === 0) {
              super(__frozenTime);
            } else {
              super(...args);
            }
          }
          static now() {
            return __frozenTime;
          }
        };
      }`);
      this.appliedControls.timeFrozen = true;
      this.appliedControls.frozenTimestamp = timestamp;
    }

    // Wait for fonts to load
    if (opts.waitForFonts) {
      try {
        await page.evaluate(() => document.fonts.ready);
        this.appliedControls.fontsLoaded = true;
      } catch (fontsError) {
        // Fonts API might not be available in some browser contexts
        console.debug(
          '[StabilityController] Fonts API unavailable:',
          fontsError instanceof Error ? fontsError.message : String(fontsError)
        );
        this.appliedControls.fontsLoaded = false;
      }
    }

    // Wait for images to load
    if (opts.waitForImages) {
      try {
        await page.evaluate(() => {
          const images = Array.from(document.images);
          return Promise.all(
            images
              .filter((img) => !img.complete)
              .map(
                (img) =>
                  new Promise((resolve) => {
                    img.onload = resolve;
                    img.onerror = resolve;
                  })
              )
          );
        });
        this.appliedControls.imagesLoaded = true;
      } catch (imagesError) {
        console.debug(
          '[StabilityController] Image loading wait failed:',
          imagesError instanceof Error ? imagesError.message : String(imagesError)
        );
        this.appliedControls.imagesLoaded = false;
      }
    }

    // Wait for network idle
    if (opts.waitForNetworkIdle) {
      try {
        await page.waitForLoadState('networkidle', { timeout: 10000 });
        this.appliedControls.networkIdle = true;
      } catch (networkError) {
        // Network might not reach idle state within timeout (common with streaming/websocket pages)
        console.debug(
          '[StabilityController] Network did not reach idle state:',
          networkError instanceof Error ? networkError.message : String(networkError)
        );
        this.appliedControls.networkIdle = false;
      }
    }

    // Scroll to top
    if (opts.scrollToTop) {
      await page.evaluate(() => window.scrollTo(0, 0));
    }

    // Additional wait time for any remaining settling
    if (opts.additionalWaitMs && opts.additionalWaitMs > 0) {
      await page.waitForTimeout(opts.additionalWaitMs);
    }

    this.endTime = Date.now();
    this.prepared = true;
  }

  /**
   * Get metadata about the stabilization controls that were applied.
   *
   * @returns Stability metadata object
   * @throws Error if prepare() has not been called
   */
  getStabilityMetadata(): StabilityMetadata {
    if (!this.prepared) {
      throw new Error('StabilityController.prepare() must be called before getStabilityMetadata()');
    }

    const metadata = {
      animationsDisabled: this.appliedControls.animationsDisabled ?? false,
      transitionsDisabled: this.appliedControls.transitionsDisabled ?? false,
      timeFrozen: this.appliedControls.timeFrozen ?? false,
      frozenTimestamp: this.appliedControls.frozenTimestamp,
      fontsLoaded: this.appliedControls.fontsLoaded ?? false,
      imagesLoaded: this.appliedControls.imagesLoaded ?? false,
      networkIdle: this.appliedControls.networkIdle ?? false,
      stabilizationTimeMs: this.endTime - this.startTime,
    };

    return StabilityMetadataSchema.parse(metadata);
  }

  /**
   * Reset the controller state for reuse.
   */
  reset(): void {
    this.startTime = 0;
    this.endTime = 0;
    this.appliedControls = {};
    this.prepared = false;
  }
}

/**
 * Create a new StabilityController with default options.
 */
export function createStabilityController(options?: StabilityOptions): StabilityController {
  return new StabilityController(options);
}
