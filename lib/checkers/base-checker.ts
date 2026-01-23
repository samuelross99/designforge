/**
 * DesignForge Base Checker Abstraction
 *
 * Abstract base class for all checkers. Provides common functionality
 * for issue normalization, stable ID generation, and result aggregation.
 *
 * @module designforge/lib/checkers/base-checker
 */

import type { Page } from 'playwright';
import type {
  DetectedIssue,
  CheckerResult,
  TieredFingerprint,
  IssueCategory,
  IssueEvidence,
  WCAGMetadata,
  FixMetadata,
} from '../types/checkers';
import type { Severity, Breakpoint, PageType } from '../types/config';
import type { EvidencePack, CaptureResult } from '../types/capture';
import {
  generateTieredFingerprints,
  generateStableId,
  type StableIdInput,
} from '../core/stable-id';

/**
 * Raw issue output from a checker before normalization.
 * Checkers can return additional fields which will be stored in additionalData.
 */
export interface RawIssue {
  /** Rule ID within the checker */
  ruleId: string;
  /** Issue severity */
  severity: Severity;
  /** Issue category */
  category: IssueCategory;
  /** CSS selector to the element */
  selector?: string;
  /** XPath to the element */
  xpath?: string;
  /** Bounding box of the element */
  bounds?: { x: number; y: number; width: number; height: number };
  /** Human-readable message describing the issue */
  message: string;
  /** Detailed help text */
  help?: string;
  /** URL to more information */
  helpUrl?: string;
  /** HTML snippet showing the problematic element */
  htmlSnippet?: string;
  /** WCAG metadata (for accessibility issues) */
  wcag?: WCAGMetadata;
  /** Fix metadata (if available) */
  fix?: FixMetadata;
  /** Any additional data from the checker */
  [key: string]: unknown;
}

/**
 * Context provided to checkers during execution.
 */
export interface CheckContext {
  /** The page being checked */
  page: Page;
  /** Evidence pack for the current capture */
  evidencePack: EvidencePack;
  /** Current capture result (page + breakpoint) */
  capture: CaptureResult;
  /** URL being checked */
  url: string;
  /** Breakpoint being checked */
  breakpoint: Breakpoint;
  /** Page type classification */
  pageType?: PageType;
}

/**
 * Options for the BaseChecker.
 */
export interface BaseCheckerOptions {
  /** Checker name */
  name: string;
  /** Checker version */
  version?: string;
  /** Default category for issues */
  defaultCategory?: IssueCategory;
}

/**
 * Abstract base class for checkers.
 *
 * Subclasses must implement the `runCheck` method to perform their specific checks.
 * The base class handles:
 * - Issue normalization and stable ID generation
 * - Result aggregation and summary calculation
 * - Error handling and timing
 */
export abstract class BaseChecker {
  protected readonly name: string;
  protected readonly version: string;
  protected readonly defaultCategory: IssueCategory;

  constructor(options: BaseCheckerOptions) {
    this.name = options.name;
    this.version = options.version ?? '1.0.0';
    this.defaultCategory = options.defaultCategory ?? 'other';
  }

  /**
   * Get the checker name.
   */
  getName(): string {
    return this.name;
  }

  /**
   * Get the checker version.
   */
  getVersion(): string {
    return this.version;
  }

  /**
   * Run the checker against a page and return normalized results.
   *
   * This is the main entry point for running checks. It handles:
   * - Timing and error handling
   * - Calling the abstract `runCheck` method
   * - Normalizing raw issues to DetectedIssue format
   * - Building the final CheckerResult
   *
   * @param context - Check context with page and evidence pack
   * @returns Checker result with normalized issues
   */
  async check(context: CheckContext): Promise<CheckerResult> {
    const startedAt = new Date().toISOString();
    const startTime = Date.now();

    try {
      // Run the checker-specific check
      const rawIssues = await this.runCheck(context);

      // Normalize all issues
      const normalizedIssues = rawIssues.map((raw) =>
        this.normalizeIssue(raw, context)
      );

      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - startTime;

      return this.buildResult({
        success: true,
        issues: normalizedIssues,
        startedAt,
        completedAt,
        durationMs,
        url: context.url,
        breakpoint: context.breakpoint,
      });
    } catch (error) {
      const completedAt = new Date().toISOString();
      const durationMs = Date.now() - startTime;

      return this.buildResult({
        success: false,
        error: error instanceof Error ? error.message : String(error),
        issues: [],
        startedAt,
        completedAt,
        durationMs,
        url: context.url,
        breakpoint: context.breakpoint,
      });
    }
  }

  /**
   * Abstract method that subclasses must implement to perform their specific checks.
   *
   * @param context - Check context with page and evidence pack
   * @returns Array of raw issues found by the checker
   */
  protected abstract runCheck(context: CheckContext): Promise<RawIssue[]>;

  /**
   * Normalize a raw issue to a DetectedIssue with stable IDs.
   *
   * @param rawIssue - Raw issue from the checker
   * @param context - Check context
   * @returns Normalized DetectedIssue
   */
  protected normalizeIssue(
    rawIssue: RawIssue,
    context: CheckContext
  ): DetectedIssue {
    // Build stable ID input
    const stableIdInput: StableIdInput = {
      checkerName: this.name,
      ruleId: rawIssue.ruleId,
      url: context.url,
      selector: rawIssue.selector,
      xpath: rawIssue.xpath,
      bounds: rawIssue.bounds,
      breakpoint: context.breakpoint,
    };

    // Generate fingerprints
    const fingerprints = generateTieredFingerprints(stableIdInput);
    const stableId = generateStableId(stableIdInput, 'tier2');

    // Build evidence
    const evidence: IssueEvidence = {};
    if (rawIssue.htmlSnippet) {
      evidence.htmlSnippet = rawIssue.htmlSnippet;
    }

    // Collect any additional data not part of the core fields
    const knownFields = new Set([
      'ruleId',
      'severity',
      'category',
      'selector',
      'xpath',
      'bounds',
      'message',
      'help',
      'helpUrl',
      'htmlSnippet',
      'wcag',
      'fix',
    ]);

    const additionalData: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawIssue)) {
      if (!knownFields.has(key) && value !== undefined) {
        additionalData[key] = value;
      }
    }

    if (Object.keys(additionalData).length > 0) {
      evidence.additionalData = additionalData;
    }

    const now = new Date().toISOString();

    return {
      stableId,
      fingerprints,
      checkerName: this.name,
      ruleId: rawIssue.ruleId,
      severity: rawIssue.severity,
      category: rawIssue.category || this.defaultCategory,
      selector: rawIssue.selector,
      xpath: rawIssue.xpath,
      bounds: rawIssue.bounds,
      url: context.url,
      breakpoint: context.breakpoint,
      pageType: context.pageType,
      message: rawIssue.message,
      help: rawIssue.help,
      helpUrl: rawIssue.helpUrl,
      evidence: Object.keys(evidence).length > 0 ? evidence : undefined,
      wcag: rawIssue.wcag,
      fix: rawIssue.fix,
      lastSeenAt: now,
      acknowledged: false,
    };
  }

  /**
   * Build a CheckerResult from the check output.
   */
  protected buildResult(params: {
    success: boolean;
    error?: string;
    issues: DetectedIssue[];
    startedAt: string;
    completedAt: string;
    durationMs: number;
    url: string;
    breakpoint?: Breakpoint;
    metadata?: Record<string, unknown>;
  }): CheckerResult {
    // Calculate summary
    const summary = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
      total: params.issues.length,
    };

    for (const issue of params.issues) {
      summary[issue.severity]++;
    }

    return {
      checkerName: this.name,
      checkerVersion: this.version,
      success: params.success,
      error: params.error,
      issues: params.issues,
      summary,
      execution: {
        startedAt: params.startedAt,
        completedAt: params.completedAt,
        durationMs: params.durationMs,
        url: params.url,
        breakpoint: params.breakpoint,
      },
      metadata: params.metadata,
    };
  }
}

/**
 * Create a check context from an evidence pack and capture.
 */
export function createCheckContext(
  page: Page,
  evidencePack: EvidencePack,
  capture: CaptureResult
): CheckContext {
  return {
    page,
    evidencePack,
    capture,
    url: capture.url,
    breakpoint: capture.breakpoint,
    pageType: capture.pageType,
  };
}

/**
 * Combine multiple checker results into aggregate summary.
 */
export function combineCheckerResults(results: CheckerResult[]): {
  totalSummary: CheckerResult['summary'];
  allIssues: DetectedIssue[];
} {
  const totalSummary = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
    total: 0,
  };

  const allIssues: DetectedIssue[] = [];

  for (const result of results) {
    totalSummary.critical += result.summary.critical;
    totalSummary.high += result.summary.high;
    totalSummary.medium += result.summary.medium;
    totalSummary.low += result.summary.low;
    totalSummary.info += result.summary.info;
    totalSummary.total += result.summary.total;
    allIssues.push(...result.issues);
  }

  return { totalSummary, allIssues };
}
