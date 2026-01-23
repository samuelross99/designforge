/**
 * DesignForge Console Clean Verification Runner
 *
 * Asserts that pages have no console.error messages and limited console.warn messages.
 * Captures all console output in evidence for debugging.
 *
 * @module designforge/lib/verification/runners/console-runner
 */

import type { Page, ConsoleMessage } from 'playwright';
import type { AcceptanceTest } from '../../types/verification';
import type { TestRunner, TestRunnerOptions, TestRunnerResult } from '../verification-runner';
import { registerRunner } from '../verification-runner';

// =============================================================================
// Types
// =============================================================================

/**
 * Console runner configuration options.
 */
export interface ConsoleRunnerConfig {
  /** Maximum allowed error messages (default: 0) */
  maxErrors?: number;
  /** Maximum allowed warning messages (default: 5) */
  maxWarnings?: number;
  /** Allow these exact error messages */
  allowedErrors?: string[];
  /** Allow these exact warning messages */
  allowedWarnings?: string[];
  /** Allow messages matching these patterns (RegExp strings) */
  allowedPatterns?: string[];
  /** Include info/debug/log messages in report (default: false) */
  includeAllLevels?: boolean;
  /** Reload page to capture fresh console output (default: true) */
  reloadPage?: boolean;
  /** Wait time after load in ms (default: 1000) */
  waitAfterLoad?: number;
}

/**
 * Captured console message.
 */
export interface CapturedConsoleMessage {
  type: 'error' | 'warning' | 'info' | 'log' | 'debug' | 'other';
  text: string;
  timestamp: number;
  location?: {
    url?: string;
    lineNumber?: number;
    columnNumber?: number;
  };
}

// =============================================================================
// Constants
// =============================================================================

/**
 * Default console runner configuration.
 */
export const CONSOLE_DEFAULTS = {
  /** Default max errors allowed */
  MAX_ERRORS: 0,
  /** Default max warnings allowed */
  MAX_WARNINGS: 5,
  /** Default wait time after load */
  WAIT_AFTER_LOAD_MS: 1000,
} as const;

// =============================================================================
// Console Runner Implementation
// =============================================================================

/**
 * Map Playwright console type to our type.
 */
function mapConsoleType(type: string): CapturedConsoleMessage['type'] {
  switch (type) {
    case 'error':
      return 'error';
    case 'warning':
      return 'warning';
    case 'info':
      return 'info';
    case 'log':
      return 'log';
    case 'debug':
      return 'debug';
    default:
      return 'other';
  }
}

/**
 * Check if a message matches any allowed patterns.
 */
function matchesAllowedPattern(message: string, patterns: string[]): boolean {
  return patterns.some((pattern) => {
    try {
      const regex = new RegExp(pattern);
      return regex.test(message);
    } catch {
      // Invalid regex, treat as literal string
      return message.includes(pattern);
    }
  });
}

/**
 * Check if a message is in the allowed list.
 */
function isMessageAllowed(
  message: CapturedConsoleMessage,
  config: ConsoleRunnerConfig
): boolean {
  const text = message.text;

  // Check exact matches
  if (message.type === 'error' && config.allowedErrors?.includes(text)) {
    return true;
  }
  if (message.type === 'warning' && config.allowedWarnings?.includes(text)) {
    return true;
  }

  // Check patterns
  if (config.allowedPatterns && matchesAllowedPattern(text, config.allowedPatterns)) {
    return true;
  }

  return false;
}

/**
 * Run console clean verification test.
 */
export const consoleRunner: TestRunner = async (
  test: AcceptanceTest,
  page: Page,
  options?: TestRunnerOptions
): Promise<TestRunnerResult> => {
  try {
    const config = (options?.runnerOptions || test.config || {}) as ConsoleRunnerConfig;
    const maxErrors = config.maxErrors ?? CONSOLE_DEFAULTS.MAX_ERRORS;
    const maxWarnings = config.maxWarnings ?? CONSOLE_DEFAULTS.MAX_WARNINGS;
    const reloadPage = config.reloadPage ?? true;
    const waitAfterLoad = config.waitAfterLoad ?? CONSOLE_DEFAULTS.WAIT_AFTER_LOAD_MS;

    // Collect console messages
    const messages: CapturedConsoleMessage[] = [];

    const consoleHandler = (msg: ConsoleMessage) => {
      const location = msg.location();
      messages.push({
        type: mapConsoleType(msg.type()),
        text: msg.text(),
        timestamp: Date.now(),
        location: {
          url: location.url,
          lineNumber: location.lineNumber,
          columnNumber: location.columnNumber,
        },
      });
    };

    // Start listening for console events
    page.on('console', consoleHandler);

    try {
      // Reload page if configured to capture fresh console output
      if (reloadPage) {
        await page.reload({ waitUntil: 'networkidle' });
      }

      // Wait for any async operations to complete
      if (waitAfterLoad > 0) {
        await page.waitForTimeout(waitAfterLoad);
      }
    } finally {
      // Remove listener to avoid memory leaks
      page.off('console', consoleHandler);
    }

    // Filter out allowed messages
    const filteredMessages = messages.filter((msg) => !isMessageAllowed(msg, config));

    // Count by type
    const errorMessages = filteredMessages.filter((m) => m.type === 'error');
    const warningMessages = filteredMessages.filter((m) => m.type === 'warning');
    const infoMessages = filteredMessages.filter((m) => m.type === 'info');
    const logMessages = filteredMessages.filter((m) => m.type === 'log');
    const debugMessages = filteredMessages.filter((m) => m.type === 'debug');

    // Determine pass/fail
    const errorCountExceeded = errorMessages.length > maxErrors;
    const warningCountExceeded = warningMessages.length > maxWarnings;
    const passed = !errorCountExceeded && !warningCountExceeded;

    // Build evidence
    const evidence: TestRunnerResult['evidence'] = {
      measurements: {
        totalMessages: messages.length,
        filteredMessages: filteredMessages.length,
        errorCount: errorMessages.length,
        warningCount: warningMessages.length,
        infoCount: infoMessages.length,
        logCount: logMessages.length,
        debugCount: debugMessages.length,
        maxErrors,
        maxWarnings,
      },
      data: {
        errors: errorMessages,
        warnings: warningMessages,
        ...(config.includeAllLevels && {
          info: infoMessages,
          logs: logMessages,
          debug: debugMessages,
        }),
      },
    };

    // Build failure message if failed
    let failureMessage: string | undefined;
    if (!passed) {
      const parts: string[] = [];

      if (errorCountExceeded) {
        parts.push(`Found ${errorMessages.length} console error(s) (max allowed: ${maxErrors}):`);
        errorMessages.slice(0, 5).forEach((msg) => {
          parts.push(`  - ${msg.text.substring(0, 200)}${msg.text.length > 200 ? '...' : ''}`);
        });
        if (errorMessages.length > 5) {
          parts.push(`  ... and ${errorMessages.length - 5} more`);
        }
      }

      if (warningCountExceeded) {
        parts.push(`Found ${warningMessages.length} console warning(s) (max allowed: ${maxWarnings}):`);
        warningMessages.slice(0, 5).forEach((msg) => {
          parts.push(`  - ${msg.text.substring(0, 200)}${msg.text.length > 200 ? '...' : ''}`);
        });
        if (warningMessages.length > 5) {
          parts.push(`  ... and ${warningMessages.length - 5} more`);
        }
      }

      failureMessage = parts.join('\n');

      // Capture screenshot if configured
      if (options?.screenshotOnFailure && options.artifactsDir) {
        try {
          const fs = await import('fs');
          const path = await import('path');
          const screenshotDir = path.join(options.artifactsDir, 'screenshots');
          if (!fs.existsSync(screenshotDir)) {
            fs.mkdirSync(screenshotDir, { recursive: true });
          }
          const screenshotPath = path.join(screenshotDir, `${test.id}-console-failure.png`);
          await page.screenshot({ path: screenshotPath, fullPage: true });
          evidence.screenshotPath = screenshotPath;
        } catch {
          // Ignore screenshot errors
        }
      }
    }

    return {
      passed,
      failureMessage,
      evidence,
    };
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
 * Register the console runner.
 */
export function registerConsoleRunner(): void {
  registerRunner('console-clean', consoleRunner);
}

// Auto-register on import
registerConsoleRunner();

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Create a console test configuration.
 */
export function createConsoleTestConfig(
  options: Partial<ConsoleRunnerConfig> = {}
): ConsoleRunnerConfig {
  return {
    maxErrors: options.maxErrors ?? CONSOLE_DEFAULTS.MAX_ERRORS,
    maxWarnings: options.maxWarnings ?? CONSOLE_DEFAULTS.MAX_WARNINGS,
    allowedErrors: options.allowedErrors || [],
    allowedWarnings: options.allowedWarnings || [],
    allowedPatterns: options.allowedPatterns || [],
    includeAllLevels: options.includeAllLevels ?? false,
    reloadPage: options.reloadPage ?? true,
    waitAfterLoad: options.waitAfterLoad ?? CONSOLE_DEFAULTS.WAIT_AFTER_LOAD_MS,
  };
}

/**
 * Check if an error message indicates a critical issue.
 */
export function isCriticalConsoleError(message: string): boolean {
  const criticalPatterns = [
    /Uncaught\s+(Type|Reference|Syntax|Range)Error/i,
    /Cannot read propert(y|ies).*of (null|undefined)/i,
    /is not a function/i,
    /is not defined/i,
    /FATAL/i,
    /Critical error/i,
    /ChunkLoadError/i,
    /Loading chunk.*failed/i,
  ];
  return criticalPatterns.some((pattern) => pattern.test(message));
}

/**
 * Categorize console errors by type.
 */
export function categorizeConsoleErrors(messages: CapturedConsoleMessage[]): {
  critical: CapturedConsoleMessage[];
  network: CapturedConsoleMessage[];
  react: CapturedConsoleMessage[];
  deprecation: CapturedConsoleMessage[];
  other: CapturedConsoleMessage[];
} {
  const result = {
    critical: [] as CapturedConsoleMessage[],
    network: [] as CapturedConsoleMessage[],
    react: [] as CapturedConsoleMessage[],
    deprecation: [] as CapturedConsoleMessage[],
    other: [] as CapturedConsoleMessage[],
  };

  for (const msg of messages) {
    const text = msg.text;

    if (isCriticalConsoleError(text)) {
      result.critical.push(msg);
    } else if (/Failed to load resource|net::|NetworkError|CORS/i.test(text)) {
      result.network.push(msg);
    } else if (/Warning:.*React|React does not recognize|Invalid prop|Each child in a list/i.test(text)) {
      result.react.push(msg);
    } else if (/deprecated|will be removed|no longer supported/i.test(text)) {
      result.deprecation.push(msg);
    } else {
      result.other.push(msg);
    }
  }

  return result;
}
