/**
 * DesignForge Touch Target Checker
 *
 * Validates interactive element sizes meet WCAG 2.2 AAA touch target requirements.
 * Checks for minimum 44x44px touch targets and detects overlapping targets.
 *
 * @module designforge/lib/checkers/touch-target-checker
 */

import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';
import type { Severity } from '../types/config';

/**
 * Bounding box of an element
 */
interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Touch target information
 */
interface TouchTarget {
  selector: string;
  tagName: string;
  role: string | null;
  bounds: BoundingBox;
  html: string;
  isVisible: boolean;
}

/**
 * Options for TouchTargetChecker
 */
export interface TouchTargetCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Minimum touch target size in pixels (default: 44) */
  minSize?: number;
  /** Whether to check for overlapping targets (default: true) */
  checkOverlap?: boolean;
  /** Minimum spacing between targets in pixels (default: 0) */
  minSpacing?: number;
  /** Maximum elements to check (default: 500) */
  maxElements?: number;
  /** Custom selector for interactive elements */
  selector?: string;
}

/**
 * Default interactive element selector
 */
const DEFAULT_INTERACTIVE_SELECTOR = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="switch"]',
  '[tabindex]:not([tabindex="-1"])',
  'summary',
  'details > summary',
].join(', ');

/**
 * Default options
 */
const DEFAULT_OPTIONS: Required<Omit<TouchTargetCheckerOptions, keyof BaseCheckerOptions>> = {
  minSize: 44,
  checkOverlap: true,
  minSpacing: 0,
  maxElements: 500,
  selector: DEFAULT_INTERACTIVE_SELECTOR,
};

/**
 * Check if two bounding boxes overlap
 */
function boxesOverlap(a: BoundingBox, b: BoundingBox, spacing: number = 0): boolean {
  return !(
    a.x + a.width + spacing <= b.x ||
    b.x + b.width + spacing <= a.x ||
    a.y + a.height + spacing <= b.y ||
    b.y + b.height + spacing <= a.y
  );
}

/**
 * Calculate the overlap area between two boxes
 */
function getOverlapArea(a: BoundingBox, b: BoundingBox): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  );
  return xOverlap * yOverlap;
}

/**
 * Determine severity based on how undersized the target is
 */
function getSizeIssueSeverity(width: number, height: number, minSize: number): Severity {
  const minDimension = Math.min(width, height);
  const deficit = minSize - minDimension;

  // Very small targets are high severity
  if (minDimension < minSize * 0.5) {
    return 'high';
  }
  // Moderately undersized
  if (deficit > 10) {
    return 'medium';
  }
  // Slightly undersized
  return 'low';
}

/**
 * Generate a unique CSS selector for an element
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

    if (current?.tagName === 'BODY') break;
    if (path.length >= 4) break;
  }

  return path.join(' > ');
}

/**
 * TouchTargetChecker - Validates touch target sizes for accessibility.
 */
export class TouchTargetChecker extends BaseChecker {
  private readonly options: typeof DEFAULT_OPTIONS;

  constructor(options: TouchTargetCheckerOptions = {}) {
    super({
      name: 'touch-target',
      version: '1.0.0',
      defaultCategory: 'accessibility',
      ...options,
    });
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Run touch target checks on interactive elements.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { page } = context;

    // Collect touch target data from the page
    const targets = await page.evaluate(
      ({ selector, maxElements }) => {
        const touchTargets: TouchTarget[] = [];
        const elements = document.querySelectorAll(selector);
        let count = 0;

        for (const el of elements) {
          if (count >= maxElements) break;

          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);

          // Skip hidden elements
          if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            style.opacity === '0' ||
            rect.width === 0 ||
            rect.height === 0
          ) {
            continue;
          }

          // Skip elements outside viewport
          if (
            rect.bottom < 0 ||
            rect.right < 0 ||
            rect.top > window.innerHeight ||
            rect.left > window.innerWidth
          ) {
            continue;
          }

          // Generate selector (inline since we can't call external function)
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

          touchTargets.push({
            selector: genSelector(el),
            tagName: el.tagName.toLowerCase(),
            role: el.getAttribute('role'),
            bounds: {
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            },
            html: (el as HTMLElement).outerHTML.substring(0, 150),
            isVisible: true,
          });

          count++;
        }

        return touchTargets;
      },
      {
        selector: this.options.selector,
        maxElements: this.options.maxElements,
      }
    );

    const issues: RawIssue[] = [];

    // Check for undersized targets
    for (const target of targets) {
      const { width, height } = target.bounds;

      if (width < this.options.minSize || height < this.options.minSize) {
        const severity = getSizeIssueSeverity(width, height, this.options.minSize);

        issues.push({
          ruleId: 'touch-target-size',
          severity,
          category: 'accessibility',
          selector: target.selector,
          bounds: target.bounds,
          message: `Touch target is too small: ${width}x${height}px (minimum: ${this.options.minSize}x${this.options.minSize}px)`,
          help: `Interactive elements should have a minimum touch target size of ${this.options.minSize}x${this.options.minSize}px to ensure they can be easily activated by users with motor impairments or those using touch devices.`,
          helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html',
          htmlSnippet: target.html,
          wcag: {
            criterion: '2.5.8',
            level: 'AA',
            principle: 'operable',
            tags: ['wcag22aa', 'wcag258'],
          },
          // Additional data
          actualWidth: width,
          actualHeight: height,
          requiredSize: this.options.minSize,
          tagName: target.tagName,
          role: target.role,
        });
      }
    }

    // Check for overlapping targets
    if (this.options.checkOverlap) {
      for (let i = 0; i < targets.length; i++) {
        for (let j = i + 1; j < targets.length; j++) {
          const a = targets[i];
          const b = targets[j];

          if (boxesOverlap(a.bounds, b.bounds, this.options.minSpacing)) {
            const overlapArea = getOverlapArea(a.bounds, b.bounds);
            const smallerArea = Math.min(
              a.bounds.width * a.bounds.height,
              b.bounds.width * b.bounds.height
            );

            // Only report significant overlaps (> 10% of smaller element)
            if (overlapArea > smallerArea * 0.1) {
              issues.push({
                ruleId: 'touch-target-overlap',
                severity: 'medium',
                category: 'accessibility',
                selector: a.selector,
                bounds: a.bounds,
                message: `Touch target overlaps with another interactive element: ${b.selector}`,
                help: 'Overlapping touch targets can cause users to accidentally activate the wrong element. Ensure interactive elements have adequate spacing between them.',
                helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html',
                htmlSnippet: a.html,
                wcag: {
                  criterion: '2.5.8',
                  level: 'AA',
                  principle: 'operable',
                  tags: ['wcag22aa', 'wcag258'],
                },
                // Additional data
                overlappingSelector: b.selector,
                overlappingBounds: b.bounds,
                overlapArea,
                overlapPercentage: Math.round((overlapArea / smallerArea) * 100),
              });
            }
          }
        }
      }
    }

    return issues;
  }
}

/**
 * Create a TouchTargetChecker instance.
 */
export function createTouchTargetChecker(options?: TouchTargetCheckerOptions): TouchTargetChecker {
  return new TouchTargetChecker(options);
}

/**
 * Default TouchTargetChecker instance.
 */
export const defaultTouchTargetChecker = createTouchTargetChecker();

// Export utilities for testing
export { boxesOverlap, getOverlapArea, DEFAULT_INTERACTIVE_SELECTOR };
