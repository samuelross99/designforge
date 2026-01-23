/**
 * DesignForge Source Correlator
 *
 * Maps DOM elements to source code using data attributes injected
 * by the build-time instrumentation plugin.
 *
 * @module designforge/lib/code-awareness/source-correlator
 */

import { Page, ElementHandle } from 'playwright';
import {
  CodeContext,
  SourceLocation,
} from '../types/code-awareness';

/**
 * Configuration for the source correlator.
 */
export interface SourceCorrelatorConfig {
  /** Attribute name for source location (default: 'data-source') */
  sourceAttribute?: string;
  /** Attribute name for component name (default: 'data-component') */
  componentAttribute?: string;
  /** Patterns to identify third-party libraries */
  thirdPartyPatterns?: RegExp[];
  /** Whether to extract computed styles (default: false) */
  extractComputedStyles?: boolean;
  /** CSS properties to extract when extracting styles */
  styleProperties?: string[];
  /** Whether to extract Tailwind classes from className (default: true) */
  extractTailwindClasses?: boolean;
}

/**
 * Default configuration.
 */
const DEFAULT_CONFIG: Required<SourceCorrelatorConfig> = {
  sourceAttribute: 'data-source',
  componentAttribute: 'data-component',
  thirdPartyPatterns: [
    /node_modules/,
    /@radix-ui/,
    /@headlessui/,
    /react-/,
    /next\//,
  ],
  extractComputedStyles: false,
  styleProperties: [
    'color',
    'background-color',
    'font-size',
    'font-weight',
    'padding',
    'margin',
    'border-radius',
    'width',
    'height',
  ],
  extractTailwindClasses: true,
};

/**
 * Element info extracted from the DOM.
 */
export interface DOMElementInfo {
  /** CSS selector for the element */
  selector: string;
  /** data-source attribute value */
  dataSource?: string;
  /** data-component attribute value */
  dataComponent?: string;
  /** Element classes */
  className?: string;
  /** Element tag name */
  tagName: string;
  /** Element bounding box */
  bounds?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Computed styles (if extracted) */
  computedStyles?: Record<string, string>;
}

/**
 * Parse a data-source attribute value into a SourceLocation.
 * Format: "path/to/file.tsx:lineStart" or "path/to/file.tsx:lineStart:column"
 */
export function parseDataSource(dataSource: string): SourceLocation | null {
  if (!dataSource) {
    return null;
  }

  // Handle Windows paths with drive letters (e.g., "C:\path\file.tsx:42:5")
  // Split from the end to handle paths with colons in them
  const parts = dataSource.split(':');

  if (parts.length < 2) {
    return null;
  }

  // Check for Windows drive letter (single letter followed by colon)
  let filePath: string;
  let lineInfo: string[];

  if (parts[0].length === 1 && /^[a-zA-Z]$/.test(parts[0])) {
    // Windows path like "C:\path\file.tsx:42:5"
    // parts = ['C', '\path\file.tsx', '42', '5']
    if (parts.length < 3) {
      return null;
    }
    filePath = `${parts[0]}:${parts[1]}`;
    lineInfo = parts.slice(2);
  } else {
    // Unix path like "src/file.tsx:42:5"
    filePath = parts[0];
    lineInfo = parts.slice(1);
  }

  const lineStart = parseInt(lineInfo[0], 10);
  if (isNaN(lineStart) || lineStart <= 0) {
    return null;
  }

  const result: SourceLocation = {
    file: filePath,
    lineStart,
  };

  // Parse optional column
  if (lineInfo.length > 1) {
    const column = parseInt(lineInfo[1], 10);
    if (!isNaN(column) && column > 0) {
      result.column = column;
    }
  }

  return result;
}

/**
 * Extract Tailwind classes from a className string.
 * Tailwind classes typically follow patterns like:
 * - p-4, mx-auto, text-lg (spacing, typography)
 * - bg-blue-500, text-white (colors)
 * - hover:bg-blue-600 (variants)
 * - sm:text-lg, md:flex (responsive)
 */
export function extractTailwindClasses(className: string): {
  tailwindClasses: string[];
  customClasses: string[];
} {
  if (!className) {
    return { tailwindClasses: [], customClasses: [] };
  }

  const classes = className.trim().split(/\s+/).filter(Boolean);
  const tailwindClasses: string[] = [];
  const customClasses: string[] = [];

  // Tailwind class patterns
  const tailwindPatterns = [
    // Spacing: p-X, m-X, gap-X, space-X
    /^-?(p|m|px|py|pt|pr|pb|pl|ps|pe|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-/,
    // Sizing: w-X, h-X, min-X, max-X
    /^(w|h|min-w|min-h|max-w|max-h|size)-/,
    // Typography: text-X, font-X, tracking-X, leading-X
    /^(text|font|tracking|leading|line-clamp)-/,
    // Layout: flex, grid, block, inline, hidden
    /^(flex|grid|block|inline|inline-block|inline-flex|inline-grid|hidden|contents)$/,
    /^(flex-|grid-|col-|row-|order-|justify-|items-|self-|place-|content-)/,
    // Colors: bg-X, text-X, border-X
    /^(bg|text|border|ring|outline|accent|caret|fill|stroke)-/,
    // Borders: rounded-X, border-X
    /^(rounded|border|divide)-/,
    // Effects: shadow-X, opacity-X, blur-X
    /^(shadow|opacity|mix-blend|bg-blend|blur|brightness|contrast|drop-shadow|grayscale|hue-rotate|invert|saturate|sepia)-/,
    // Transforms: scale-X, rotate-X, translate-X, skew-X
    /^(scale|rotate|translate|skew|origin|transform)-/,
    // Transitions: transition-X, duration-X, ease-X, delay-X
    /^(transition|duration|ease|delay|animate)-/,
    // Interactivity: cursor-X, select-X, resize-X
    /^(cursor|select|resize|scroll|snap|touch|pointer-events|will-change)-/,
    // Positioning: absolute, relative, fixed, sticky, top-X, right-X, bottom-X, left-X, z-X, inset-X
    /^(absolute|relative|fixed|sticky|static)$/,
    /^(top|right|bottom|left|inset|z)-/,
    // Display: overflow-X, visibility-X
    /^(overflow|overscroll|visibility|backface)-/,
    // Aspect ratio, object fit
    /^(aspect|object)-/,
    // Screen reader
    /^(sr-only|not-sr-only)$/,
    // Variants: hover:, focus:, active:, dark:, sm:, md:, lg:, xl:, 2xl:
    /^(hover|focus|focus-within|focus-visible|active|visited|target|first|last|only|odd|even|first-of-type|last-of-type|only-of-type|empty|disabled|enabled|checked|indeterminate|default|required|valid|invalid|in-range|out-of-range|placeholder-shown|autofill|read-only|dark|light|print|portrait|landscape|motion-safe|motion-reduce|contrast-more|contrast-less|sm|md|lg|xl|2xl):/,
    // Arbitrary values: [X]
    /\[.+\]/,
    // Container
    /^container$/,
    // Utilities: antialiased, truncate, etc.
    /^(antialiased|subpixel-antialiased|italic|not-italic|normal-nums|ordinal|slashed-zero|lining-nums|oldstyle-nums|proportional-nums|tabular-nums|diagonal-fractions|stacked-fractions|uppercase|lowercase|capitalize|normal-case|truncate|break-|whitespace-|hyphens-|list-|decoration-|underline|overline|line-through|no-underline|indent-)/,
    // SVG
    /^(stroke-|fill-)/,
    // Negative values
    /^-/,
  ];

  for (const cls of classes) {
    const isTailwind = tailwindPatterns.some(pattern => pattern.test(cls));
    if (isTailwind) {
      tailwindClasses.push(cls);
    } else {
      customClasses.push(cls);
    }
  }

  return { tailwindClasses, customClasses };
}

/**
 * Check if a file path appears to be from a third-party library.
 */
export function isThirdPartyPath(
  filePath: string,
  patterns: RegExp[] = DEFAULT_CONFIG.thirdPartyPatterns
): boolean {
  return patterns.some(pattern => pattern.test(filePath));
}

/**
 * Extract the library name from a third-party path.
 */
export function extractLibraryName(filePath: string): string | undefined {
  // Match node_modules/package-name or node_modules/@scope/package-name
  const match = filePath.match(/node_modules\/(@[^/]+\/[^/]+|[^/]+)/);
  return match ? match[1] : undefined;
}

/**
 * Generate a unique CSS selector for an element.
 */
export function generateSelector(element: DOMElementInfo): string {
  if (element.selector) {
    return element.selector;
  }

  let selector = element.tagName.toLowerCase();

  if (element.dataComponent) {
    selector += `[data-component="${element.dataComponent}"]`;
  }

  if (element.dataSource) {
    selector += `[data-source]`;
  }

  return selector;
}

/**
 * Source Correlator class for mapping DOM elements to source code.
 */
export class SourceCorrelator {
  private config: Required<SourceCorrelatorConfig>;

  constructor(config: SourceCorrelatorConfig = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Correlate a single element to its source code context.
   */
  correlateElement(elementInfo: DOMElementInfo): CodeContext {
    const context: CodeContext = {
      tailwindClasses: [],
      customClasses: [],
      isThirdParty: false,
    };

    // Parse data-source attribute
    if (elementInfo.dataSource) {
      const source = parseDataSource(elementInfo.dataSource);
      if (source) {
        context.source = source;

        // Check if third-party
        if (isThirdPartyPath(source.file, this.config.thirdPartyPatterns)) {
          context.isThirdParty = true;
          context.libraryName = extractLibraryName(source.file);
        }
      }
    }

    // Extract component name
    if (elementInfo.dataComponent) {
      context.componentName = elementInfo.dataComponent;
    }

    // Extract classes
    if (elementInfo.className && this.config.extractTailwindClasses) {
      const { tailwindClasses, customClasses } = extractTailwindClasses(
        elementInfo.className
      );
      context.tailwindClasses = tailwindClasses;
      context.customClasses = customClasses;
    }

    // Add selector
    context.selector = generateSelector(elementInfo);

    // Add bounds if available
    if (elementInfo.bounds) {
      context.bounds = elementInfo.bounds;
    }

    // Add computed styles if available
    if (elementInfo.computedStyles) {
      context.computedStyles = elementInfo.computedStyles;
    }

    return context;
  }

  /**
   * Query an element from a Playwright page and correlate it.
   */
  async correlateFromPage(
    page: Page,
    selector: string
  ): Promise<CodeContext | null> {
    const elementHandle = await page.$(selector);
    if (!elementHandle) {
      return null;
    }

    return this.correlateFromHandle(page, elementHandle, selector);
  }

  /**
   * Correlate from a Playwright element handle.
   */
  async correlateFromHandle(
    page: Page,
    elementHandle: ElementHandle,
    selector?: string
  ): Promise<CodeContext> {
    const elementInfo = await this.extractElementInfo(
      page,
      elementHandle,
      selector
    );
    return this.correlateElement(elementInfo);
  }

  /**
   * Correlate all elements matching a selector.
   */
  async correlateAll(page: Page, selector: string): Promise<CodeContext[]> {
    const elements = await page.$$(selector);
    const contexts: CodeContext[] = [];

    for (let i = 0; i < elements.length; i++) {
      const context = await this.correlateFromHandle(
        page,
        elements[i],
        `${selector}:nth-child(${i + 1})`
      );
      contexts.push(context);
    }

    return contexts;
  }

  /**
   * Find all elements with source attribution on the page.
   */
  async findInstrumentedElements(page: Page): Promise<CodeContext[]> {
    const selector = `[${this.config.sourceAttribute}]`;
    return this.correlateAll(page, selector);
  }

  /**
   * Extract element info from a Playwright element handle.
   */
  private async extractElementInfo(
    page: Page,
    elementHandle: ElementHandle,
    selector?: string
  ): Promise<DOMElementInfo> {
    const info = await page.evaluate(
      ([el, config]) => {
        const element = el as HTMLElement;
        const result: DOMElementInfo = {
          selector: '',
          tagName: element.tagName,
          dataSource: element.getAttribute(config.sourceAttribute) || undefined,
          dataComponent:
            element.getAttribute(config.componentAttribute) || undefined,
          className: element.className || undefined,
        };

        // Get bounding box
        const rect = element.getBoundingClientRect();
        result.bounds = {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
        };

        // Get computed styles if enabled
        if (config.extractComputedStyles) {
          const computed = window.getComputedStyle(element);
          result.computedStyles = {};
          for (const prop of config.styleProperties) {
            result.computedStyles[prop] = computed.getPropertyValue(prop);
          }
        }

        return result;
      },
      [elementHandle, this.config] as const
    );

    info.selector = selector || info.selector;
    return info;
  }
}

/**
 * Create a SourceCorrelator instance.
 */
export function createSourceCorrelator(
  config?: SourceCorrelatorConfig
): SourceCorrelator {
  return new SourceCorrelator(config);
}

/**
 * Default correlator instance.
 */
export const defaultCorrelator = new SourceCorrelator();

/**
 * Convenience function to correlate an element.
 */
export function correlateElement(elementInfo: DOMElementInfo): CodeContext {
  return defaultCorrelator.correlateElement(elementInfo);
}
