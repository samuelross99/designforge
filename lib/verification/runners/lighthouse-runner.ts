/**
 * DesignForge Lighthouse Verification Runner
 *
 * Runs Lighthouse audits for performance, accessibility, and other metrics.
 * Configured for CI-friendly deterministic throttling.
 *
 * @module designforge/lib/verification/runners/lighthouse-runner
 */

import type { Page } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';

// =============================================================================
// Types
// =============================================================================

/**
 * Lighthouse category scores.
 */
export interface LighthouseScores {
  performance?: number;
  accessibility?: number;
  bestPractices?: number;
  seo?: number;
  pwa?: number;
}

/**
 * Lighthouse runner configuration options.
 */
export interface LighthouseRunnerConfig {
  /** Minimum required scores (0-100) per category */
  thresholds?: LighthouseScores;
  /** Categories to audit (default: all except PWA) */
  categories?: Array<keyof LighthouseScores>;
  /** Use mobile emulation (default: false for desktop) */
  mobile?: boolean;
  /** CPU throttling multiplier (default: 1 = no throttling, 4 = 4x slowdown) */
  cpuThrottle?: number;
  /** Network throttling preset (default: none) */
  networkThrottle?: 'none' | 'slow-4g' | 'fast-3g' | 'slow-3g';
  /** Wait time before running Lighthouse (default: 0) */
  waitBeforeMs?: number;
  /** Generate and save HTML report (default: false) */
  saveReport?: boolean;
  /** Skip audit categories that are not in thresholds (default: true) */
  skipUnthresholdedCategories?: boolean;
}

/**
 * Network throttling presets for Lighthouse.
 */
export const NETWORK_THROTTLE_PRESETS = {
  none: undefined,
  'slow-4g': {
    rttMs: 150,
    throughputKbps: 1.6 * 1024,
  },
  'fast-3g': {
    rttMs: 150,
    throughputKbps: 1.5 * 1024,
  },
  'slow-3g': {
    rttMs: 400,
    throughputKbps: 0.5 * 1024,
  },
} as const;

// =============================================================================
// Constants
// =============================================================================

/**
 * Default Lighthouse runner configuration.
 */
export const LIGHTHOUSE_DEFAULTS = {
  /** Default performance threshold */
  PERFORMANCE_THRESHOLD: 50,
  /** Default accessibility threshold */
  ACCESSIBILITY_THRESHOLD: 90,
  /** Default best practices threshold */
  BEST_PRACTICES_THRESHOLD: 80,
  /** Default SEO threshold */
  SEO_THRESHOLD: 80,
  /** Default CPU throttle multiplier */
  CPU_THROTTLE: 1,
} as const;

/**
 * Category name mapping for Lighthouse.
 */
const CATEGORY_MAP: Record<keyof LighthouseScores, string> = {
  performance: 'performance',
  accessibility: 'accessibility',
  bestPractices: 'best-practices',
  seo: 'seo',
  pwa: 'pwa',
};

// =============================================================================
// Lighthouse Runner Implementation
// =============================================================================

/**
 * Run Lighthouse verification test.
 */
export const lighthouseRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as LighthouseRunnerConfig;

    // Get thresholds with defaults
    const thresholds: LighthouseScores = {
      performance: config.thresholds?.performance ?? LIGHTHOUSE_DEFAULTS.PERFORMANCE_THRESHOLD,
      accessibility: config.thresholds?.accessibility ?? LIGHTHOUSE_DEFAULTS.ACCESSIBILITY_THRESHOLD,
      bestPractices: config.thresholds?.bestPractices ?? LIGHTHOUSE_DEFAULTS.BEST_PRACTICES_THRESHOLD,
      seo: config.thresholds?.seo ?? LIGHTHOUSE_DEFAULTS.SEO_THRESHOLD,
      ...(config.thresholds || {}),
    };

    // Determine which categories to audit
    const defaultCategories: Array<keyof LighthouseScores> = [
      'performance',
      'accessibility',
      'bestPractices',
      'seo',
    ];
    const categories = config.categories || defaultCategories;

    // Wait before running if configured
    if (config.waitBeforeMs && config.waitBeforeMs > 0) {
      await page.waitForTimeout(config.waitBeforeMs);
    }

    // Get the page URL
    const url = page.url();

    // Dynamically import lighthouse (it's an ES module)
    const lighthouse = await import('lighthouse');
    const chromeLauncher = await import('chrome-launcher');

    // Launch Chrome for Lighthouse
    const chrome = await chromeLauncher.launch({
      chromeFlags: [
        '--headless',
        '--disable-gpu',
        '--no-sandbox',
        '--disable-dev-shm-usage',
      ],
    });

    try {
      // Build Lighthouse flags
      const flags: Record<string, unknown> = {
        port: chrome.port,
        output: config.saveReport ? ['json', 'html'] : ['json'],
        onlyCategories: categories.map((c) => CATEGORY_MAP[c]),
        throttling: {
          cpuSlowdownMultiplier: config.cpuThrottle ?? LIGHTHOUSE_DEFAULTS.CPU_THROTTLE,
        },
      };

      // Apply network throttling if configured
      const networkPreset = config.networkThrottle
        ? NETWORK_THROTTLE_PRESETS[config.networkThrottle]
        : undefined;
      if (networkPreset) {
        (flags.throttling as Record<string, unknown>).rttMs = networkPreset.rttMs;
        (flags.throttling as Record<string, unknown>).throughputKbps = networkPreset.throughputKbps;
      }

      // Configure for mobile or desktop
      if (!config.mobile) {
        flags.formFactor = 'desktop';
        flags.screenEmulation = {
          mobile: false,
          width: 1350,
          height: 940,
          deviceScaleFactor: 1,
          disabled: false,
        };
      }

      // Run Lighthouse
      const runnerResult = await lighthouse.default(url, flags as never);

      if (!runnerResult || !runnerResult.lhr) {
        return {
          passed: false,
          errorMessage: 'Lighthouse failed to produce results',
          evidence: {
            errors: ['Lighthouse returned no results'],
          },
        };
      }

      const lhr = runnerResult.lhr;

      // Extract scores
      const scores: LighthouseScores = {};
      for (const category of categories) {
        const lhrCategory = lhr.categories[CATEGORY_MAP[category]];
        if (lhrCategory && typeof lhrCategory.score === 'number') {
          scores[category] = Math.round(lhrCategory.score * 100);
        }
      }

      // Check against thresholds
      const failures: string[] = [];
      for (const category of categories) {
        const score = scores[category];
        const threshold = thresholds[category];
        if (score !== undefined && threshold !== undefined && score < threshold) {
          failures.push(`${category}: ${score} (threshold: ${threshold})`);
        }
      }

      const passed = failures.length === 0;

      // Save report if configured
      let reportPath: string | undefined;
      if (config.saveReport && options?.artifactsDir && runnerResult.report) {
        try {
          const fs = await import('fs');
          const path = await import('path');
          const reportsDir = path.join(options.artifactsDir, 'lighthouse');
          if (!fs.existsSync(reportsDir)) {
            fs.mkdirSync(reportsDir, { recursive: true });
          }

          // Save HTML report
          const htmlReport = Array.isArray(runnerResult.report)
            ? runnerResult.report[1]
            : runnerResult.report;
          reportPath = path.join(reportsDir, `${test.id}-lighthouse.html`);
          fs.writeFileSync(reportPath, htmlReport);

          // Save JSON report
          const jsonReport = Array.isArray(runnerResult.report)
            ? runnerResult.report[0]
            : JSON.stringify(lhr);
          const jsonPath = path.join(reportsDir, `${test.id}-lighthouse.json`);
          fs.writeFileSync(jsonPath, jsonReport);
        } catch {
          // Ignore report save errors
        }
      }

      // Build evidence - only include defined scores
      const measurements: Record<string, string | number | boolean> = {
        audits: Object.keys(lhr.audits).length,
      };
      if (scores.performance !== undefined) measurements.performance = scores.performance;
      if (scores.accessibility !== undefined) measurements.accessibility = scores.accessibility;
      if (scores.bestPractices !== undefined) measurements.bestPractices = scores.bestPractices;
      if (scores.seo !== undefined) measurements.seo = scores.seo;
      if (scores.pwa !== undefined) measurements.pwa = scores.pwa;

      const evidence: TestRunnerResult['evidence'] = {
        measurements,
        data: {
          scores,
          thresholds,
          fetchTime: lhr.fetchTime,
          finalUrl: lhr.finalDisplayedUrl,
          url,
          reportPath,
        },
      };

      if (reportPath && evidence) {
        evidence.screenshotPath = reportPath;
      }

      // Build failure message
      let failureMessage: string | undefined;
      if (!passed) {
        failureMessage = `Lighthouse scores below thresholds:\n${failures.map((f) => `  - ${f}`).join('\n')}`;
      }

      return {
        passed,
        failureMessage,
        evidence,
      };
    } finally {
      await chrome.kill();
    }
  } catch (error) {
    return {
      passed: false,
      errorMessage: error instanceof Error ? error.message : String(error),
      evidence: {
        errors: [error instanceof Error ? error.message : String(error)],
      },
    };
  }
};

// =============================================================================
// Registration
// =============================================================================

/**
 * Register the Lighthouse runner.
 */
export function registerLighthouseRunner(): void {
  registerRunner('lighthouse-score', lighthouseRunner);
}

// Auto-register on import
registerLighthouseRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a Lighthouse test configuration.
 */
export function createLighthouseTestConfig(
  options: Partial<LighthouseRunnerConfig> = {}
): LighthouseRunnerConfig {
  return {
    thresholds: {
      performance: options.thresholds?.performance ?? LIGHTHOUSE_DEFAULTS.PERFORMANCE_THRESHOLD,
      accessibility: options.thresholds?.accessibility ?? LIGHTHOUSE_DEFAULTS.ACCESSIBILITY_THRESHOLD,
      bestPractices: options.thresholds?.bestPractices ?? LIGHTHOUSE_DEFAULTS.BEST_PRACTICES_THRESHOLD,
      seo: options.thresholds?.seo ?? LIGHTHOUSE_DEFAULTS.SEO_THRESHOLD,
    },
    categories: options.categories || ['performance', 'accessibility', 'bestPractices', 'seo'],
    mobile: options.mobile ?? false,
    cpuThrottle: options.cpuThrottle ?? LIGHTHOUSE_DEFAULTS.CPU_THROTTLE,
    networkThrottle: options.networkThrottle ?? 'none',
    waitBeforeMs: options.waitBeforeMs ?? 0,
    saveReport: options.saveReport ?? false,
    skipUnthresholdedCategories: options.skipUnthresholdedCategories ?? true,
  };
}

/**
 * Check if scores meet all thresholds.
 */
export function scoresPassThresholds(
  scores: LighthouseScores,
  thresholds: LighthouseScores
): boolean {
  for (const category of Object.keys(thresholds) as Array<keyof LighthouseScores>) {
    const score = scores[category];
    const threshold = thresholds[category];
    if (score !== undefined && threshold !== undefined && score < threshold) {
      return false;
    }
  }
  return true;
}

/**
 * Get failing categories from scores.
 */
export function getFailingCategories(
  scores: LighthouseScores,
  thresholds: LighthouseScores
): Array<{ category: keyof LighthouseScores; score: number; threshold: number }> {
  const failing: Array<{ category: keyof LighthouseScores; score: number; threshold: number }> = [];

  for (const category of Object.keys(thresholds) as Array<keyof LighthouseScores>) {
    const score = scores[category];
    const threshold = thresholds[category];
    if (score !== undefined && threshold !== undefined && score < threshold) {
      failing.push({ category, score, threshold });
    }
  }

  return failing;
}

/**
 * Format scores for display.
 */
export function formatScores(scores: LighthouseScores): string {
  const parts: string[] = [];
  if (scores.performance !== undefined) parts.push(`Performance: ${scores.performance}`);
  if (scores.accessibility !== undefined) parts.push(`Accessibility: ${scores.accessibility}`);
  if (scores.bestPractices !== undefined) parts.push(`Best Practices: ${scores.bestPractices}`);
  if (scores.seo !== undefined) parts.push(`SEO: ${scores.seo}`);
  if (scores.pwa !== undefined) parts.push(`PWA: ${scores.pwa}`);
  return parts.join(', ');
}
