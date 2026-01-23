/**
 * DesignForge Axe Accessibility Checker
 *
 * Uses axe-core to detect WCAG accessibility violations.
 * Maps axe violations to DetectedIssue schema with WCAG metadata.
 *
 * @module designforge/lib/checkers/axe-checker
 */

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';
import type { WCAGMetadata, WCAGLevel, WCAGPrinciple } from '../types/checkers';
import type { Severity } from '../types/config';

// Axe-core types (minimal for our needs)
interface AxeNode {
  html: string;
  target: string[];
  xpath?: string[];
  failureSummary?: string;
}

interface AxeViolation {
  id: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor' | null;
  description: string;
  help: string;
  helpUrl: string;
  tags: string[];
  nodes: AxeNode[];
}

interface AxeResults {
  violations: AxeViolation[];
  passes: unknown[];
  incomplete: unknown[];
  inapplicable: unknown[];
}

/**
 * Options for AxeChecker
 */
export interface AxeCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Axe rules to enable (default: all) */
  rules?: string[];
  /** Axe rules to disable */
  disabledRules?: string[];
  /** Run only these tags (e.g., ['wcag2a', 'wcag2aa']) */
  runOnly?: string[];
  /** Selector to scope the check (default: document) */
  selector?: string;
}

// Cache for axe-core source
let axeSource: string | null = null;

/**
 * Get the axe-core source code for injection.
 */
function getAxeSource(): string {
  if (axeSource) {
    return axeSource;
  }

  // Try to find axe-core in node_modules
  const possiblePaths = [
    // Direct dependency
    join(process.cwd(), 'node_modules', 'axe-core', 'axe.min.js'),
    // Hoisted
    join(dirname(require.resolve('axe-core')), 'axe.min.js'),
  ];

  for (const axePath of possiblePaths) {
    try {
      axeSource = readFileSync(axePath, 'utf-8');
      return axeSource;
    } catch {
      continue;
    }
  }

  throw new Error(
    'Could not find axe-core. Make sure axe-core is installed: npm install axe-core'
  );
}

/**
 * Map axe impact to DesignForge severity.
 *
 * Mapping:
 * - critical -> critical
 * - serious -> high
 * - moderate -> medium
 * - minor -> low
 * - null/unknown -> medium
 */
function mapImpactToSeverity(impact: AxeViolation['impact']): Severity {
  switch (impact) {
    case 'critical':
      return 'critical';
    case 'serious':
      return 'high';
    case 'moderate':
      return 'medium';
    case 'minor':
      return 'low';
    default:
      return 'medium';
  }
}

/**
 * Extract WCAG metadata from axe tags.
 *
 * Parses tags like 'wcag2a', 'wcag2aa', 'wcag111', 'wcag143' to extract
 * WCAG level and success criterion.
 */
function extractWcagMetadata(tags: string[]): WCAGMetadata | undefined {
  const wcagTags = tags.filter(
    (t) => t.startsWith('wcag') || t.startsWith('best-practice')
  );

  if (wcagTags.length === 0) {
    return undefined;
  }

  // Extract level (wcag2a, wcag2aa, wcag2aaa, wcag21a, wcag21aa, wcag22aa)
  let level: WCAGLevel = 'AA'; // Default
  const levelTag = wcagTags.find((t) => /^wcag2[012]?a{1,3}$/.test(t));
  if (levelTag) {
    const aCount = (levelTag.match(/a+$/)?.[0] || '').length;
    if (aCount === 1) level = 'A';
    else if (aCount === 2) level = 'AA';
    else if (aCount === 3) level = 'AAA';
  }

  // Extract criterion (wcag111 -> 1.1.1, wcag143 -> 1.4.3)
  let criterion: string | undefined;
  const criterionTag = wcagTags.find((t) => /^wcag\d{3,4}$/.test(t));
  if (criterionTag) {
    const digits = criterionTag.replace('wcag', '');
    if (digits.length === 3) {
      criterion = `${digits[0]}.${digits[1]}.${digits[2]}`;
    } else if (digits.length === 4) {
      criterion = `${digits[0]}.${digits[1]}.${digits.slice(2)}`;
    }
  }

  // Determine principle from criterion
  let principle: WCAGPrinciple | undefined;
  if (criterion) {
    const principleNum = criterion[0];
    switch (principleNum) {
      case '1':
        principle = 'perceivable';
        break;
      case '2':
        principle = 'operable';
        break;
      case '3':
        principle = 'understandable';
        break;
      case '4':
        principle = 'robust';
        break;
    }
  }

  // All required fields must be present
  if (!criterion || !principle) {
    return undefined;
  }

  return {
    criterion,
    level,
    principle,
    tags: wcagTags,
  };
}

/**
 * AxeChecker - Accessibility checker using axe-core.
 *
 * Injects axe-core into the page and runs accessibility checks,
 * producing DetectedIssue objects with WCAG metadata.
 */
export class AxeChecker extends BaseChecker {
  private readonly axeOptions: AxeCheckerOptions;

  constructor(options: AxeCheckerOptions = {}) {
    super({
      name: 'axe',
      version: '1.0.0',
      defaultCategory: 'accessibility',
      ...options,
    });
    this.axeOptions = options;
  }

  /**
   * Run axe-core checks on the page.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { page } = context;

    // Inject axe-core
    const source = getAxeSource();
    await page.evaluate(source);

    // Build axe configuration
    const axeConfig: Record<string, unknown> = {};

    if (this.axeOptions.runOnly && this.axeOptions.runOnly.length > 0) {
      axeConfig.runOnly = {
        type: 'tag',
        values: this.axeOptions.runOnly,
      };
    }

    if (this.axeOptions.rules && this.axeOptions.rules.length > 0) {
      axeConfig.rules = this.axeOptions.rules.map((id) => ({
        id,
        enabled: true,
      }));
    }

    if (this.axeOptions.disabledRules && this.axeOptions.disabledRules.length > 0) {
      const disabled = this.axeOptions.disabledRules.map((id) => ({
        id,
        enabled: false,
      }));
      axeConfig.rules = [...(axeConfig.rules as unknown[] || []), ...disabled];
    }

    // Run axe
    const selector = this.axeOptions.selector || 'document';
    const results = await page.evaluate(
      ({ selector, config }: { selector: string; config: Record<string, unknown> }) => {
        // @ts-expect-error axe is injected globally
        const axe = window.axe;
        const context = selector === 'document' ? document : document.querySelector(selector);
        return axe.run(context, config) as Promise<AxeResults>;
      },
      { selector, config: axeConfig }
    );

    // Map violations to RawIssue
    const issues: RawIssue[] = [];

    for (const violation of results.violations) {
      const wcag = extractWcagMetadata(violation.tags);
      const severity = mapImpactToSeverity(violation.impact);

      // Create an issue for each node that has the violation
      for (const node of violation.nodes) {
        const issue: RawIssue = {
          ruleId: violation.id,
          severity,
          category: 'accessibility',
          selector: node.target.join(' '),
          xpath: node.xpath?.[0],
          message: violation.help,
          help: violation.description,
          helpUrl: violation.helpUrl,
          htmlSnippet: node.html,
          wcag,
          // Store additional axe data
          axeImpact: violation.impact,
          axeTags: violation.tags,
          failureSummary: node.failureSummary,
        };

        issues.push(issue);
      }
    }

    return issues;
  }
}

/**
 * Create an AxeChecker instance with default options.
 */
export function createAxeChecker(options?: AxeCheckerOptions): AxeChecker {
  return new AxeChecker(options);
}

/**
 * Default AxeChecker instance for WCAG 2.1 AA compliance.
 */
export const defaultAxeChecker = createAxeChecker({
  runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
});
