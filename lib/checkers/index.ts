/**
 * DesignForge Checkers Module
 *
 * Contains accessibility, SEO, and design quality checkers.
 *
 * @module designforge/lib/checkers
 */

export * from './base-checker';
export * from './axe-checker';
export * from './contrast-checker';
export * from './touch-target-checker';
export * from './heading-checker';
export * from './seo-checker';
export * from './console-checker';

import type { Page } from 'playwright';
import type { EvidencePack, CaptureResult } from '../types/capture';
import type { CaptureCheckResult, CheckerResult } from '../types/checkers';
import { BaseChecker, CheckContext, createCheckContext, combineCheckerResults } from './base-checker';
import { AxeChecker } from './axe-checker';
import { ContrastChecker } from './contrast-checker';
import { TouchTargetChecker } from './touch-target-checker';
import { HeadingChecker } from './heading-checker';
import { SEOChecker } from './seo-checker';
import { ConsoleChecker } from './console-checker';

/**
 * Available checker types.
 */
export type CheckerType = 'axe' | 'contrast' | 'touch-target' | 'heading' | 'seo' | 'console';

/**
 * Options for runAllCheckers.
 */
export interface RunAllCheckersOptions {
  /** List of checkers to run. If not specified, all checkers are enabled */
  enabledCheckers?: CheckerType[];
  /** Whether to fail fast on first checker error. Default: false */
  failFast?: boolean;
  /** Custom checker options by type */
  checkerOptions?: {
    axe?: ConstructorParameters<typeof AxeChecker>[0];
    contrast?: ConstructorParameters<typeof ContrastChecker>[0];
    touchTarget?: ConstructorParameters<typeof TouchTargetChecker>[0];
    heading?: ConstructorParameters<typeof HeadingChecker>[0];
    seo?: ConstructorParameters<typeof SEOChecker>[0];
    console?: ConstructorParameters<typeof ConsoleChecker>[0];
  };
}

/**
 * Default enabled checkers.
 */
const DEFAULT_CHECKERS: CheckerType[] = ['axe', 'contrast', 'touch-target', 'heading', 'seo', 'console'];

/**
 * Create a checker instance by type.
 */
function createChecker(
  type: CheckerType,
  options?: RunAllCheckersOptions['checkerOptions']
): BaseChecker {
  switch (type) {
    case 'axe':
      return new AxeChecker(options?.axe);
    case 'contrast':
      return new ContrastChecker(options?.contrast);
    case 'touch-target':
      return new TouchTargetChecker(options?.touchTarget);
    case 'heading':
      return new HeadingChecker(options?.heading);
    case 'seo':
      return new SEOChecker(options?.seo);
    case 'console':
      return new ConsoleChecker(options?.console);
    default:
      throw new Error(`Unknown checker type: ${type}`);
  }
}

/**
 * Run all enabled checkers against a page and return aggregated results.
 *
 * @param page - Playwright page to check
 * @param evidencePack - Evidence pack for the current capture
 * @param capture - Current capture result
 * @param options - Options controlling which checkers to run
 * @returns Aggregate results from all checkers
 */
export async function runAllCheckers(
  page: Page,
  evidencePack: EvidencePack,
  capture: CaptureResult,
  options: RunAllCheckersOptions = {}
): Promise<CaptureCheckResult> {
  const enabledCheckers = options.enabledCheckers ?? DEFAULT_CHECKERS;
  const failFast = options.failFast ?? false;

  const context = createCheckContext(page, evidencePack, capture);
  const checkerResults: CheckerResult[] = [];
  const startTime = Date.now();

  for (const checkerType of enabledCheckers) {
    try {
      const checker = createChecker(checkerType, options.checkerOptions);
      const result = await checker.check(context);
      checkerResults.push(result);

      // Fail fast if configured and checker encountered error
      if (failFast && !result.success) {
        break;
      }
    } catch (error) {
      // Create an error result for the checker
      const errorResult: CheckerResult = {
        checkerName: checkerType,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        issues: [],
        summary: {
          critical: 0,
          high: 0,
          medium: 0,
          low: 0,
          info: 0,
          total: 0,
        },
        execution: {
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: 0,
          url: capture.url,
          breakpoint: capture.breakpoint,
        },
      };
      checkerResults.push(errorResult);

      if (failFast) {
        break;
      }
    }
  }

  // Combine results
  const { totalSummary } = combineCheckerResults(checkerResults);

  // Generate a capture ID (URL + breakpoint hash)
  const captureId = `${capture.path}:${capture.breakpoint}:${Date.now()}`;

  return {
    captureId,
    url: capture.url,
    breakpoint: capture.breakpoint,
    checkerResults,
    totalSummary,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Run all enabled checkers using a check context.
 *
 * @param context - Check context with page and evidence pack
 * @param options - Options controlling which checkers to run
 * @returns Aggregate results from all checkers
 */
export async function runAllCheckersWithContext(
  context: CheckContext,
  options: RunAllCheckersOptions = {}
): Promise<CaptureCheckResult> {
  return runAllCheckers(
    context.page,
    context.evidencePack,
    context.capture,
    options
  );
}

/**
 * Get the list of all available checker types.
 */
export function getAvailableCheckers(): CheckerType[] {
  return [...DEFAULT_CHECKERS];
}
