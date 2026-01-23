/**
 * DesignForge Layout Extractor
 *
 * Extracts deterministic layout information (landmarks, bounding boxes)
 * for regression detection and visual comparison.
 *
 * @module designforge/lib/core/layout-extractor
 */

import type { Page } from 'playwright';
import { createHash } from 'crypto';
import type { BoundingBox, LayoutElement, LayoutArtifact } from '../types/capture';

/**
 * Options for layout extraction
 */
export interface LayoutExtractionOptions {
  /** Include landmark elements (header, nav, main, footer) */
  includeLandmarks?: boolean;
  /** Include headings (h1-h6) */
  includeHeadings?: boolean;
  /** Include forms */
  includeForms?: boolean;
  /** Include buttons and CTAs */
  includeCTAs?: boolean;
  /** Include images */
  includeImages?: boolean;
  /** Custom selectors to include */
  customSelectors?: string[];
  /** Round coordinates to this precision (default: 1) */
  coordinatePrecision?: number;
}

/**
 * Default extraction options
 */
const DEFAULT_OPTIONS: Required<LayoutExtractionOptions> = {
  includeLandmarks: true,
  includeHeadings: true,
  includeForms: true,
  includeCTAs: true,
  includeImages: true,
  customSelectors: [],
  coordinatePrecision: 1,
};

/**
 * Raw element data from page evaluation
 */
interface RawElementData {
  tagName: string;
  role: string | null;
  id: string | null;
  className: string;
  text: string;
  selector: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

/**
 * Extract layout information from a page.
 */
export async function extractLayout(
  page: Page,
  options: LayoutExtractionOptions = {}
): Promise<LayoutArtifact> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Build selector list based on options
  const selectors: string[] = [];

  if (opts.includeLandmarks) {
    selectors.push('header', 'nav', 'main', 'footer', 'aside', 'article', 'section');
    selectors.push('[role="banner"]', '[role="navigation"]', '[role="main"]', '[role="contentinfo"]');
  }

  if (opts.includeHeadings) {
    selectors.push('h1', 'h2', 'h3', 'h4', 'h5', 'h6');
  }

  if (opts.includeForms) {
    selectors.push('form', 'input[type="text"]', 'input[type="email"]', 'input[type="password"]');
    selectors.push('input[type="search"]', 'textarea', 'select');
  }

  if (opts.includeCTAs) {
    selectors.push('button', 'a[href]', '[role="button"]', 'input[type="submit"]');
  }

  if (opts.includeImages) {
    selectors.push('img', 'picture', 'svg', '[role="img"]');
  }

  if (opts.customSelectors.length > 0) {
    selectors.push(...opts.customSelectors);
  }

  // Extract elements from page
  const rawElements = await page.evaluate(
    ({ selectorList }) => {
      const uniqueSelector = (el: Element, index: number): string => {
        if (el.id) return `#${el.id}`;
        const tag = el.tagName.toLowerCase();
        const classes = Array.from(el.classList).slice(0, 2).join('.');
        if (classes) return `${tag}.${classes}`;
        return `${tag}:nth-of-type(${index + 1})`;
      };

      const getVisibleText = (el: Element): string => {
        const text = (el.textContent || '').trim();
        return text.substring(0, 100);
      };

      const elements: RawElementData[] = [];
      const seen = new Set<Element>();

      for (const selector of selectorList) {
        try {
          const nodes = document.querySelectorAll(selector);
          nodes.forEach((el, idx) => {
            if (seen.has(el)) return;
            seen.add(el);

            const rect = el.getBoundingClientRect();
            // Skip elements with no dimensions or off-screen
            if (rect.width === 0 || rect.height === 0) return;

            elements.push({
              tagName: el.tagName.toLowerCase(),
              role: el.getAttribute('role'),
              id: el.id || null,
              className: el.className || '',
              text: getVisibleText(el),
              selector: uniqueSelector(el, idx),
              bounds: {
                x: rect.x + window.scrollX,
                y: rect.y + window.scrollY,
                width: rect.width,
                height: rect.height,
              },
            });
          });
        } catch {
          // Invalid selector, skip
        }
      }

      return elements;
    },
    { selectorList: selectors }
  );

  // Convert to LayoutElements with rounded coordinates
  const elements: LayoutElement[] = rawElements.map((raw) => ({
    tagName: raw.tagName,
    role: raw.role || undefined,
    id: raw.id || undefined,
    selector: raw.selector,
    text: raw.text || undefined,
    bounds: roundBounds(raw.bounds, opts.coordinatePrecision),
    isVisible: true, // All extracted elements are visible (zero-dimension elements filtered out)
  }));

  // Sort elements deterministically
  const sortedElements = sortElements(elements);

  // Generate layout hash
  const layoutHash = generateLayoutHash(sortedElements);

  return {
    elements: sortedElements,
    elementCount: sortedElements.length,
    layoutHash,
  };
}

/**
 * Round bounding box coordinates to specified precision.
 */
function roundBounds(bounds: BoundingBox, precision: number): BoundingBox {
  const round = (n: number) => Math.round(n / precision) * precision;
  return {
    x: round(bounds.x),
    y: round(bounds.y),
    width: round(bounds.width),
    height: round(bounds.height),
  };
}

/**
 * Sort elements deterministically by position and then by selector.
 */
function sortElements(elements: LayoutElement[]): LayoutElement[] {
  return [...elements].sort((a, b) => {
    // Primary sort: top to bottom (y coordinate)
    if (a.bounds.y !== b.bounds.y) {
      return a.bounds.y - b.bounds.y;
    }
    // Secondary sort: left to right (x coordinate)
    if (a.bounds.x !== b.bounds.x) {
      return a.bounds.x - b.bounds.x;
    }
    // Tertiary sort: by selector for stability
    return a.selector.localeCompare(b.selector);
  });
}

/**
 * Generate a deterministic hash from sorted elements.
 */
function generateLayoutHash(elements: LayoutElement[]): string {
  // Create a stable string representation
  const representation = elements
    .map((el) => {
      const parts = [
        el.tagName,
        el.role || '',
        el.bounds.x,
        el.bounds.y,
        el.bounds.width,
        el.bounds.height,
      ];
      return parts.join(':');
    })
    .join('|');

  // Hash with SHA-256
  return createHash('sha256').update(representation).digest('hex').substring(0, 16);
}

/**
 * Compare two layout hashes and return whether they match.
 */
export function compareLayoutHashes(hash1: string, hash2: string): boolean {
  return hash1 === hash2;
}

/**
 * Calculate layout drift between two layout artifacts.
 * Returns a score from 0 (identical) to 1 (completely different).
 */
export function calculateLayoutDrift(
  baseline: LayoutArtifact,
  current: LayoutArtifact
): {
  driftScore: number;
  addedElements: number;
  removedElements: number;
  movedElements: number;
} {
  const baselineMap = new Map(baseline.elements.map((el) => [el.selector, el]));
  const currentMap = new Map(current.elements.map((el) => [el.selector, el]));

  let addedElements = 0;
  let removedElements = 0;
  let movedElements = 0;

  // Find removed elements
  for (const [selector] of baselineMap) {
    if (!currentMap.has(selector)) {
      removedElements++;
    }
  }

  // Find added elements
  for (const [selector] of currentMap) {
    if (!baselineMap.has(selector)) {
      addedElements++;
    }
  }

  // Find moved elements (exist in both but different position)
  for (const [selector, baseEl] of baselineMap) {
    const currEl = currentMap.get(selector);
    if (currEl) {
      const positionChanged =
        Math.abs(baseEl.bounds.x - currEl.bounds.x) > 5 ||
        Math.abs(baseEl.bounds.y - currEl.bounds.y) > 5 ||
        Math.abs(baseEl.bounds.width - currEl.bounds.width) > 5 ||
        Math.abs(baseEl.bounds.height - currEl.bounds.height) > 5;
      if (positionChanged) {
        movedElements++;
      }
    }
  }

  // Calculate drift score
  const totalElements = Math.max(baseline.elementCount, current.elementCount);
  const changes = addedElements + removedElements + movedElements;
  const driftScore = totalElements > 0 ? Math.min(1, changes / totalElements) : 0;

  return {
    driftScore,
    addedElements,
    removedElements,
    movedElements,
  };
}

/**
 * Create a LayoutExtractor with preset options.
 */
export function createLayoutExtractor(options: LayoutExtractionOptions = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  return {
    extract: (page: Page) => extractLayout(page, opts),
    options: opts,
  };
}

/**
 * Default layout extractor instance.
 */
export const defaultLayoutExtractor = createLayoutExtractor();
