/**
 * DesignForge Contrast Checker
 *
 * Validates color contrast ratios for WCAG 2.1 AA compliance.
 * Checks text elements for 4.5:1 (normal text) and 3:1 (large text) minimums.
 *
 * @module designforge/lib/checkers/contrast-checker
 */

import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';
import type { Severity } from '../types/config';

/**
 * Contrast check result for a single element
 */
interface ContrastResult {
  selector: string;
  foregroundColor: string;
  backgroundColor: string;
  contrastRatio: number;
  fontSize: number;
  fontWeight: number;
  isLargeText: boolean;
  requiredRatio: number;
  passes: boolean;
  html: string;
}

/**
 * Options for ContrastChecker
 */
export interface ContrastCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Minimum contrast ratio for normal text (default: 4.5) */
  normalTextRatio?: number;
  /** Minimum contrast ratio for large text (default: 3) */
  largeTextRatio?: number;
  /** Font size threshold for large text in pixels (default: 18.66 = 14pt bold or 18pt regular) */
  largeTextSizePx?: number;
  /** Font weight threshold for large bold text (default: 700) */
  boldWeightThreshold?: number;
  /** Large bold text font size in pixels (default: 18.66 = 14pt) */
  largeBoldTextSizePx?: number;
  /** Maximum elements to check (default: 500) */
  maxElements?: number;
  /** Selector for elements to check (default: text-containing elements) */
  selector?: string;
}

/**
 * Default options for WCAG 2.1 AA
 */
const DEFAULT_OPTIONS: Required<Omit<ContrastCheckerOptions, keyof BaseCheckerOptions>> = {
  normalTextRatio: 4.5,
  largeTextRatio: 3,
  largeTextSizePx: 24, // 18pt
  boldWeightThreshold: 700,
  largeBoldTextSizePx: 18.66, // 14pt
  maxElements: 500,
  selector: 'body *',
};

/**
 * Parse a CSS color string to RGB values.
 * Handles rgb(), rgba(), hex colors.
 */
function parseColor(color: string): { r: number; g: number; b: number; a: number } | null {
  // Handle rgb/rgba
  const rgbMatch = color.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbMatch) {
    return {
      r: parseInt(rgbMatch[1], 10),
      g: parseInt(rgbMatch[2], 10),
      b: parseInt(rgbMatch[3], 10),
      a: rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1,
    };
  }

  // Handle hex
  const hexMatch = color.match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})?$/i);
  if (hexMatch) {
    return {
      r: parseInt(hexMatch[1], 16),
      g: parseInt(hexMatch[2], 16),
      b: parseInt(hexMatch[3], 16),
      a: hexMatch[4] !== undefined ? parseInt(hexMatch[4], 16) / 255 : 1,
    };
  }

  // Handle short hex
  const shortHexMatch = color.match(/^#?([a-f\d])([a-f\d])([a-f\d])$/i);
  if (shortHexMatch) {
    return {
      r: parseInt(shortHexMatch[1] + shortHexMatch[1], 16),
      g: parseInt(shortHexMatch[2] + shortHexMatch[2], 16),
      b: parseInt(shortHexMatch[3] + shortHexMatch[3], 16),
      a: 1,
    };
  }

  return null;
}

/**
 * Calculate relative luminance of a color.
 * Per WCAG 2.0 formula: https://www.w3.org/TR/WCAG20/#relativeluminancedef
 */
function getRelativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const sRGB = c / 255;
    return sRGB <= 0.03928 ? sRGB / 12.92 : Math.pow((sRGB + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/**
 * Calculate contrast ratio between two colors.
 * Per WCAG 2.0 formula: https://www.w3.org/TR/WCAG20/#contrast-ratiodef
 */
function getContrastRatio(fg: string, bg: string): number | null {
  const fgColor = parseColor(fg);
  const bgColor = parseColor(bg);

  if (!fgColor || !bgColor) {
    return null;
  }

  // Blend alpha with white background if needed
  let fgR = fgColor.r;
  let fgG = fgColor.g;
  let fgB = fgColor.b;

  if (fgColor.a < 1) {
    // Blend with background
    fgR = Math.round(fgColor.r * fgColor.a + bgColor.r * (1 - fgColor.a));
    fgG = Math.round(fgColor.g * fgColor.a + bgColor.g * (1 - fgColor.a));
    fgB = Math.round(fgColor.b * fgColor.a + bgColor.b * (1 - fgColor.a));
  }

  const l1 = getRelativeLuminance(fgR, fgG, fgB);
  const l2 = getRelativeLuminance(bgColor.r, bgColor.g, bgColor.b);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Determine if text is "large" per WCAG definition.
 * Large text: >= 18pt (24px) or >= 14pt (18.66px) bold
 */
function isLargeText(
  fontSize: number,
  fontWeight: number,
  options: typeof DEFAULT_OPTIONS
): boolean {
  if (fontSize >= options.largeTextSizePx) {
    return true;
  }
  if (fontSize >= options.largeBoldTextSizePx && fontWeight >= options.boldWeightThreshold) {
    return true;
  }
  return false;
}

/**
 * Map contrast ratio failure to severity.
 */
function getSeverity(ratio: number, required: number): Severity {
  // If very far from the requirement, it's high severity
  const deficit = required - ratio;
  if (deficit > 2) {
    return 'high';
  }
  if (deficit > 1) {
    return 'medium';
  }
  return 'low';
}

/**
 * Generate a unique CSS selector for an element.
 */
function generateSelector(element: Element): string {
  if (element.id) {
    return `#${element.id}`;
  }

  const path: string[] = [];
  let current: Element | null = element;

  while (current && current.nodeType === Node.ELEMENT_NODE) {
    let selector = current.tagName.toLowerCase();

    if (current.className && typeof current.className === 'string') {
      const classes = current.className.trim().split(/\s+/).filter(Boolean).slice(0, 2);
      if (classes.length > 0) {
        selector += '.' + classes.join('.');
      }
    }

    // Add nth-child if needed to disambiguate
    const parent = current.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (c) => c.tagName === current!.tagName
      );
      if (siblings.length > 1) {
        const index = siblings.indexOf(current) + 1;
        selector += `:nth-of-type(${index})`;
      }
    }

    path.unshift(selector);
    current = current.parentElement;

    // Stop at body
    if (current?.tagName === 'BODY') {
      break;
    }

    // Limit depth
    if (path.length >= 4) {
      break;
    }
  }

  return path.join(' > ');
}

/**
 * ContrastChecker - Validates color contrast for WCAG 2.1 AA.
 */
export class ContrastChecker extends BaseChecker {
  private readonly options: typeof DEFAULT_OPTIONS;

  constructor(options: ContrastCheckerOptions = {}) {
    super({
      name: 'contrast',
      version: '1.0.0',
      defaultCategory: 'contrast',
      ...options,
    });
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Run contrast checks on text elements.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { page } = context;

    // Collect contrast data from the page
    const results = await page.evaluate(
      ({ selector, maxElements, largeTextSizePx, boldWeightThreshold, largeBoldTextSizePx }) => {
        const contrastResults: ContrastResult[] = [];
        const elements = document.querySelectorAll(selector);
        let count = 0;

        for (const el of elements) {
          if (count >= maxElements) break;

          // Skip elements without text content
          const text = (el as HTMLElement).innerText?.trim();
          if (!text || text.length === 0) continue;

          // Skip hidden elements
          const style = window.getComputedStyle(el);
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            style.opacity === '0'
          ) {
            continue;
          }

          // Get foreground color
          const fgColor = style.color;
          if (!fgColor) continue;

          // Get background color (walk up tree to find non-transparent)
          let bgColor = style.backgroundColor;
          let parent: HTMLElement | null = el.parentElement;

          while (
            parent &&
            (bgColor === 'transparent' || bgColor === 'rgba(0, 0, 0, 0)')
          ) {
            const parentStyle = window.getComputedStyle(parent);
            bgColor = parentStyle.backgroundColor;
            parent = parent.parentElement;
          }

          // Default to white if still transparent
          if (bgColor === 'transparent' || bgColor === 'rgba(0, 0, 0, 0)') {
            bgColor = 'rgb(255, 255, 255)';
          }

          // Get font properties
          const fontSize = parseFloat(style.fontSize) || 16;
          const fontWeight = parseInt(style.fontWeight, 10) || 400;

          // Determine if large text
          const isLarge =
            fontSize >= largeTextSizePx ||
            (fontSize >= largeBoldTextSizePx && fontWeight >= boldWeightThreshold);

          // Generate unique selector
          const genSelector = (element: Element): string => {
            if (element.id) {
              return `#${element.id}`;
            }

            const path: string[] = [];
            let current: Element | null = element;

            while (current && current.nodeType === Node.ELEMENT_NODE) {
              let sel = current.tagName.toLowerCase();

              if (current.className && typeof current.className === 'string') {
                const classes = current.className
                  .trim()
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2);
                if (classes.length > 0) {
                  sel += '.' + classes.join('.');
                }
              }

              const pnt = current.parentElement;
              if (pnt) {
                const siblings = Array.from(pnt.children).filter(
                  (c) => c.tagName === current!.tagName
                );
                if (siblings.length > 1) {
                  const index = siblings.indexOf(current) + 1;
                  sel += `:nth-of-type(${index})`;
                }
              }

              path.unshift(sel);
              current = current.parentElement;

              if (current?.tagName === 'BODY') break;
              if (path.length >= 4) break;
            }

            return path.join(' > ');
          };

          // Get HTML snippet (truncated)
          const html = (el as HTMLElement).outerHTML.substring(0, 200);

          contrastResults.push({
            selector: genSelector(el),
            foregroundColor: fgColor,
            backgroundColor: bgColor,
            contrastRatio: 0, // Will calculate in Node.js
            fontSize,
            fontWeight,
            isLargeText: isLarge,
            requiredRatio: 0, // Will calculate in Node.js
            passes: false, // Will calculate in Node.js
            html,
          });

          count++;
        }

        return contrastResults;
      },
      {
        selector: this.options.selector,
        maxElements: this.options.maxElements,
        largeTextSizePx: this.options.largeTextSizePx,
        boldWeightThreshold: this.options.boldWeightThreshold,
        largeBoldTextSizePx: this.options.largeBoldTextSizePx,
      }
    );

    // Calculate contrast ratios and determine passes/fails
    const issues: RawIssue[] = [];

    for (const result of results) {
      const ratio = getContrastRatio(result.foregroundColor, result.backgroundColor);
      if (ratio === null) continue;

      result.contrastRatio = Math.round(ratio * 100) / 100;
      result.requiredRatio = result.isLargeText
        ? this.options.largeTextRatio
        : this.options.normalTextRatio;
      result.passes = result.contrastRatio >= result.requiredRatio;

      if (!result.passes) {
        const severity = getSeverity(result.contrastRatio, result.requiredRatio);

        issues.push({
          ruleId: 'color-contrast',
          severity,
          category: 'contrast',
          selector: result.selector,
          message: `Insufficient color contrast ratio: ${result.contrastRatio}:1 (required: ${result.requiredRatio}:1 for ${result.isLargeText ? 'large' : 'normal'} text)`,
          help: `Text elements must have sufficient color contrast. The foreground color ${result.foregroundColor} on background ${result.backgroundColor} has a contrast ratio of ${result.contrastRatio}:1, which is below the WCAG 2.1 AA requirement of ${result.requiredRatio}:1.`,
          helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html',
          htmlSnippet: result.html,
          wcag: {
            criterion: '1.4.3',
            level: 'AA',
            principle: 'perceivable',
            tags: ['wcag2aa', 'wcag143'],
          },
          // Additional contrast data
          foregroundColor: result.foregroundColor,
          backgroundColor: result.backgroundColor,
          contrastRatio: result.contrastRatio,
          requiredRatio: result.requiredRatio,
          isLargeText: result.isLargeText,
          fontSize: result.fontSize,
          fontWeight: result.fontWeight,
        });
      }
    }

    return issues;
  }
}

/**
 * Create a ContrastChecker instance.
 */
export function createContrastChecker(options?: ContrastCheckerOptions): ContrastChecker {
  return new ContrastChecker(options);
}

/**
 * Default ContrastChecker instance for WCAG 2.1 AA.
 */
export const defaultContrastChecker = createContrastChecker();

// Export utility functions for testing
export { getContrastRatio, getRelativeLuminance, parseColor, isLargeText };
