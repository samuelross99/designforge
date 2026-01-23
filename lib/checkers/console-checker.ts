/**
 * DesignForge Console Checker
 *
 * Checks for console errors and warnings captured during page load.
 * Supports deduplication and allowlist filtering.
 *
 * @module designforge/lib/checkers/console-checker
 */

import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';
import type { Severity } from '../types/config';
import type { ConsoleEntry } from '../types/capture';

/**
 * Options for ConsoleChecker
 */
export interface ConsoleCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Report errors (default: true) */
  reportErrors?: boolean;
  /** Report warnings (default: true) */
  reportWarnings?: boolean;
  /** Report info/debug logs (default: false) */
  reportInfo?: boolean;
  /** Patterns to ignore (regex or string) */
  allowlist?: (string | RegExp)[];
  /** Maximum issues to report per level (default: 10) */
  maxIssuesPerLevel?: number;
  /** Deduplicate identical messages (default: true) */
  deduplicate?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: Required<Omit<ConsoleCheckerOptions, keyof BaseCheckerOptions>> = {
  reportErrors: true,
  reportWarnings: true,
  reportInfo: false,
  allowlist: [],
  maxIssuesPerLevel: 10,
  deduplicate: true,
};

/**
 * Grouped console entry with count
 */
interface GroupedEntry {
  entry: ConsoleEntry;
  count: number;
  sources: string[];
}

/**
 * ConsoleChecker - Checks for console errors and warnings.
 */
export class ConsoleChecker extends BaseChecker {
  private readonly options: typeof DEFAULT_OPTIONS;

  constructor(options: ConsoleCheckerOptions = {}) {
    super({
      name: 'console',
      version: '1.0.0',
      defaultCategory: 'console',
      ...options,
    });
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Run console checks on the evidence pack.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { capture } = context;
    const issues: RawIssue[] = [];

    // Get console entries from the capture
    const entries = capture.console?.entries || [];

    if (entries.length === 0) {
      return issues;
    }

    // Filter entries by level
    const filteredEntries = entries.filter((entry) => {
      if (entry.level === 'error' && this.options.reportErrors) return true;
      if (entry.level === 'warn' && this.options.reportWarnings) return true;
      if ((entry.level === 'info' || entry.level === 'debug' || entry.level === 'log') && this.options.reportInfo)
        return true;
      return false;
    });

    // Apply allowlist filtering
    const nonAllowlistedEntries = filteredEntries.filter((entry) => !this.isAllowlisted(entry.text));

    // Group/deduplicate if enabled
    const groupedEntries = this.options.deduplicate
      ? this.deduplicateEntries(nonAllowlistedEntries)
      : nonAllowlistedEntries.map((e) => ({ entry: e, count: 1, sources: [e.source || 'unknown'] }));

    // Process errors
    const errorEntries = groupedEntries.filter((g) => g.entry.level === 'error');
    this.processEntries(errorEntries, 'error', issues);

    // Process warnings
    const warnEntries = groupedEntries.filter((g) => g.entry.level === 'warn');
    this.processEntries(warnEntries, 'warn', issues);

    // Process info/debug (if enabled)
    if (this.options.reportInfo) {
      const infoEntries = groupedEntries.filter(
        (g) => g.entry.level === 'info' || g.entry.level === 'debug' || g.entry.level === 'log'
      );
      this.processEntries(infoEntries, 'info', issues);
    }

    return issues;
  }

  /**
   * Check if a message matches any allowlist pattern.
   */
  private isAllowlisted(message: string): boolean {
    return this.options.allowlist.some((pattern) => {
      if (typeof pattern === 'string') {
        return message.includes(pattern);
      }
      return pattern.test(message);
    });
  }

  /**
   * Deduplicate entries by message text.
   */
  private deduplicateEntries(entries: ConsoleEntry[]): GroupedEntry[] {
    const groups = new Map<string, GroupedEntry>();

    for (const entry of entries) {
      const key = `${entry.level}:${entry.text}`;
      const existing = groups.get(key);

      if (existing) {
        existing.count++;
        if (entry.source && !existing.sources.includes(entry.source)) {
          existing.sources.push(entry.source);
        }
      } else {
        groups.set(key, {
          entry,
          count: 1,
          sources: entry.source ? [entry.source] : [],
        });
      }
    }

    return Array.from(groups.values());
  }

  /**
   * Process grouped entries and create issues.
   */
  private processEntries(
    entries: GroupedEntry[],
    level: 'error' | 'warn' | 'info',
    issues: RawIssue[]
  ): void {
    const severity = this.getSeverityForLevel(level);
    const ruleId = this.getRuleIdForLevel(level);
    const maxIssues = this.options.maxIssuesPerLevel;

    // Sort by count (most frequent first)
    const sorted = [...entries].sort((a, b) => b.count - a.count);
    const limitedEntries = sorted.slice(0, maxIssues);
    const truncatedCount = Math.max(0, sorted.length - maxIssues);

    for (const grouped of limitedEntries) {
      const { entry, count, sources } = grouped;
      const truncatedMessage = this.truncateMessage(entry.text, 200);
      const countSuffix = count > 1 ? ` (${count} occurrences)` : '';

      issues.push({
        ruleId,
        severity,
        category: 'console',
        message: `Console ${level}: ${truncatedMessage}${countSuffix}`,
        help: this.getHelpForLevel(level),
        selector: sources.length > 0 ? sources[0] : undefined,
        consoleLevel: entry.level,
        consoleText: entry.text,
        occurrenceCount: count,
        sources,
        lineNumber: entry.lineNumber,
        timestamp: entry.timestamp,
      });
    }

    // Add summary issue if we truncated
    if (truncatedCount > 0) {
      issues.push({
        ruleId: `${ruleId}-truncated`,
        severity: 'low',
        category: 'console',
        message: `${truncatedCount} additional console ${level}s were detected but not reported (limit: ${maxIssues})`,
        help: `Increase maxIssuesPerLevel option to see more ${level}s`,
        truncatedCount,
        level,
      });
    }
  }

  /**
   * Get severity for console level.
   */
  private getSeverityForLevel(level: 'error' | 'warn' | 'info'): Severity {
    switch (level) {
      case 'error':
        return 'high';
      case 'warn':
        return 'medium';
      case 'info':
        return 'low';
    }
  }

  /**
   * Get rule ID for console level.
   */
  private getRuleIdForLevel(level: 'error' | 'warn' | 'info'): string {
    switch (level) {
      case 'error':
        return 'console-error';
      case 'warn':
        return 'console-warning';
      case 'info':
        return 'console-info';
    }
  }

  /**
   * Get help text for console level.
   */
  private getHelpForLevel(level: 'error' | 'warn' | 'info'): string {
    switch (level) {
      case 'error':
        return 'Console errors may indicate JavaScript bugs, failed network requests, or other runtime issues that could affect functionality.';
      case 'warn':
        return 'Console warnings may indicate deprecated API usage, potential performance issues, or other non-critical problems.';
      case 'info':
        return 'Console info/debug messages are typically for development purposes but may indicate unexpected state in production.';
    }
  }

  /**
   * Truncate message to max length.
   */
  private truncateMessage(message: string, maxLength: number): string {
    if (message.length <= maxLength) {
      return message;
    }
    return message.substring(0, maxLength - 3) + '...';
  }
}

/**
 * Create a ConsoleChecker instance.
 */
export function createConsoleChecker(options?: ConsoleCheckerOptions): ConsoleChecker {
  return new ConsoleChecker(options);
}

/**
 * Default ConsoleChecker instance.
 */
export const defaultConsoleChecker = createConsoleChecker();
