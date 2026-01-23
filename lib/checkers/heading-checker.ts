/**
 * DesignForge Heading Hierarchy Checker
 *
 * Validates heading structure for accessibility compliance.
 * Ensures single H1 per page and no skipped heading levels.
 *
 * @module designforge/lib/checkers/heading-checker
 */

import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';

/**
 * Heading information
 */
interface HeadingInfo {
  level: number;
  text: string;
  selector: string;
  html: string;
  index: number;
}

/**
 * Options for HeadingChecker
 */
export interface HeadingCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Whether to require exactly one H1 (default: true) */
  requireSingleH1?: boolean;
  /** Whether to allow skipped heading levels (default: false) */
  allowSkippedLevels?: boolean;
  /** Whether to check for empty headings (default: true) */
  checkEmptyHeadings?: boolean;
  /** Maximum heading level to check (default: 6) */
  maxLevel?: number;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: Required<Omit<HeadingCheckerOptions, keyof BaseCheckerOptions>> = {
  requireSingleH1: true,
  allowSkippedLevels: false,
  checkEmptyHeadings: true,
  maxLevel: 6,
};

/**
 * HeadingChecker - Validates heading hierarchy for accessibility.
 */
export class HeadingChecker extends BaseChecker {
  private readonly options: typeof DEFAULT_OPTIONS;

  constructor(options: HeadingCheckerOptions = {}) {
    super({
      name: 'heading-hierarchy',
      version: '1.0.0',
      defaultCategory: 'accessibility',
      ...options,
    });
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Run heading hierarchy checks.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { page } = context;

    // Collect heading data from the page
    const headings = await page.evaluate((maxLevel: number) => {
      const headingInfos: HeadingInfo[] = [];
      const selector = Array.from({ length: maxLevel }, (_, i) => `h${i + 1}`).join(', ');
      const elements = document.querySelectorAll(selector);

      // Generate selector for element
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

      elements.forEach((el, index) => {
        const tagName = el.tagName.toLowerCase();
        const level = parseInt(tagName.replace('h', ''), 10);
        const text = (el as HTMLElement).innerText?.trim() || '';

        // Skip hidden elements
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return;
        }

        headingInfos.push({
          level,
          text,
          selector: genSelector(el),
          html: (el as HTMLElement).outerHTML.substring(0, 150),
          index,
        });
      });

      return headingInfos;
    }, this.options.maxLevel);

    const issues: RawIssue[] = [];

    // Check for H1 count
    if (this.options.requireSingleH1) {
      const h1s = headings.filter((h) => h.level === 1);

      if (h1s.length === 0) {
        issues.push({
          ruleId: 'heading-missing-h1',
          severity: 'high',
          category: 'accessibility',
          message: 'Page is missing a main heading (H1)',
          help: 'Every page should have exactly one H1 element that describes the main content of the page. This helps screen reader users understand the page purpose.',
          helpUrl: 'https://www.w3.org/WAI/tutorials/page-structure/headings/',
          wcag: {
            criterion: '1.3.1',
            level: 'A',
            principle: 'perceivable',
            tags: ['wcag2a', 'wcag131'],
          },
          headingCount: headings.length,
          h1Count: 0,
        });
      } else if (h1s.length > 1) {
        // Report each duplicate H1 after the first
        for (let i = 1; i < h1s.length; i++) {
          const h1 = h1s[i];
          issues.push({
            ruleId: 'heading-multiple-h1',
            severity: 'medium',
            category: 'accessibility',
            selector: h1.selector,
            message: `Multiple H1 headings found: "${h1.text.substring(0, 50)}${h1.text.length > 50 ? '...' : ''}"`,
            help: 'A page should have only one H1 element that describes the main content. Multiple H1s can confuse screen reader users about the page structure.',
            helpUrl: 'https://www.w3.org/WAI/tutorials/page-structure/headings/',
            htmlSnippet: h1.html,
            wcag: {
              criterion: '1.3.1',
              level: 'A',
              principle: 'perceivable',
              tags: ['wcag2a', 'wcag131'],
            },
            headingText: h1.text,
            headingIndex: h1.index,
            h1Count: h1s.length,
          });
        }
      }
    }

    // Check for skipped levels
    if (!this.options.allowSkippedLevels && headings.length > 0) {
      let previousLevel = 0;

      for (const heading of headings) {
        // First heading can be any level (but ideally H1)
        if (previousLevel === 0) {
          previousLevel = heading.level;
          continue;
        }

        // Going to a deeper level should not skip
        if (heading.level > previousLevel + 1) {
          issues.push({
            ruleId: 'heading-skipped-level',
            severity: 'medium',
            category: 'accessibility',
            selector: heading.selector,
            message: `Heading level skipped: H${previousLevel} to H${heading.level}`,
            help: `Heading levels should not be skipped. Going from H${previousLevel} to H${heading.level} skips ${heading.level - previousLevel - 1} level(s). This can confuse screen reader users navigating by headings.`,
            helpUrl: 'https://www.w3.org/WAI/tutorials/page-structure/headings/',
            htmlSnippet: heading.html,
            wcag: {
              criterion: '1.3.1',
              level: 'A',
              principle: 'perceivable',
              tags: ['wcag2a', 'wcag131'],
            },
            headingText: heading.text,
            previousLevel,
            currentLevel: heading.level,
            skippedLevels: heading.level - previousLevel - 1,
          });
        }

        previousLevel = heading.level;
      }
    }

    // Check for empty headings
    if (this.options.checkEmptyHeadings) {
      for (const heading of headings) {
        if (!heading.text || heading.text.length === 0) {
          issues.push({
            ruleId: 'heading-empty',
            severity: 'high',
            category: 'accessibility',
            selector: heading.selector,
            message: `Empty H${heading.level} heading found`,
            help: 'Headings should contain text content that describes the section they introduce. Empty headings provide no information to screen reader users.',
            helpUrl: 'https://www.w3.org/WAI/tutorials/page-structure/headings/',
            htmlSnippet: heading.html,
            wcag: {
              criterion: '1.3.1',
              level: 'A',
              principle: 'perceivable',
              tags: ['wcag2a', 'wcag131'],
            },
            headingLevel: heading.level,
          });
        }
      }
    }

    return issues;
  }
}

/**
 * Create a HeadingChecker instance.
 */
export function createHeadingChecker(options?: HeadingCheckerOptions): HeadingChecker {
  return new HeadingChecker(options);
}

/**
 * Default HeadingChecker instance.
 */
export const defaultHeadingChecker = createHeadingChecker();
