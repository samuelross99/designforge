/**
 * DesignForge Console Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  ConsoleChecker,
  createConsoleChecker,
  type ConsoleCheckerOptions,
} from '../../lib/checkers/console-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata, ConsoleEntry } from '../../lib/types/capture';

describe('ConsoleChecker', () => {
  // Mock stability metadata
  const mockStability: StabilityMetadata = {
    animationsDisabled: true,
    transitionsDisabled: true,
    timeFrozen: false,
    fontsLoaded: true,
    imagesLoaded: true,
    networkIdle: true,
    stabilizationTimeMs: 500,
  };

  // Helper to create mock capture with console entries
  const createMockCapture = (entries: ConsoleEntry[]): CaptureResult => ({
    url: 'https://example.com/',
    path: '/',
    pageType: 'landing',
    breakpoint: 'desktop',
    viewportWidth: 1280,
    screenshot: {
      path: 'screenshots/home-desktop.png',
      hash: 'abc123',
      sizeBytes: 50000,
      createdAt: new Date().toISOString(),
      width: 1280,
      height: 2400,
      format: 'png',
      devicePixelRatio: 1,
    },
    stability: mockStability,
    capturedAt: new Date().toISOString(),
    durationMs: 2500,
    console: {
      entries,
      errorCount: entries.filter((e) => e.level === 'error').length,
      warningCount: entries.filter((e) => e.level === 'warn').length,
    },
  });

  // Mock evidence pack
  const createMockEvidencePack = (capture: CaptureResult): EvidencePack => ({
    id: 'pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures: [capture],
    masks: [],
    totalDurationMs: 2500,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: 'artifacts/test',
  });

  let mockPage: Page;

  beforeEach(() => {
    mockPage = {
      evaluate: vi.fn().mockResolvedValue(null),
    } as unknown as Page;
  });

  describe('constructor', () => {
    it('creates checker with default options', () => {
      const checker = new ConsoleChecker();
      expect(checker.getName()).toBe('console');
      expect(checker.getVersion()).toBe('1.0.0');
    });

    it('accepts custom options', () => {
      const checker = new ConsoleChecker({
        reportWarnings: false,
        maxIssuesPerLevel: 5,
      });
      expect(checker.getName()).toBe('console');
    });
  });

  describe('createConsoleChecker()', () => {
    it('creates checker instance', () => {
      const checker = createConsoleChecker();
      expect(checker).toBeInstanceOf(ConsoleChecker);
    });
  });

  describe('check()', () => {
    it('returns no issues when no console entries', async () => {
      const capture = createMockCapture([]);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('detects console errors', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Uncaught TypeError: Cannot read property of undefined',
          source: 'https://example.com/app.js',
          lineNumber: 42,
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].ruleId).toBe('console-error');
      expect(result.issues[0].severity).toBe('high');
      expect(result.issues[0].message).toContain('Console error');
      expect(result.issues[0].message).toContain('TypeError');
    });

    it('detects console warnings', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'warn',
          text: 'Deprecated API usage detected',
          source: 'https://example.com/lib.js',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].ruleId).toBe('console-warning');
      expect(result.issues[0].severity).toBe('medium');
    });

    it('ignores info/debug logs by default', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'info',
          text: 'App initialized',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'debug',
          text: 'Debug state',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'log',
          text: 'Regular log',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(0);
    });

    it('reports info/debug when enabled', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'info',
          text: 'App initialized',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({ reportInfo: true });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].ruleId).toBe('console-info');
      expect(result.issues[0].severity).toBe('low');
    });

    it('respects reportErrors option', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Some error',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({ reportErrors: false });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(0);
    });

    it('respects reportWarnings option', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'warn',
          text: 'Some warning',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({ reportWarnings: false });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(0);
    });

    it('filters messages matching string allowlist', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Third-party script error from analytics.js',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'error',
          text: 'Real application error',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({
        allowlist: ['analytics.js'],
      });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].message).toContain('Real application error');
    });

    it('filters messages matching regex allowlist', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'warn',
          text: '[HMR] Waiting for update signal',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'warn',
          text: '[HMR] Connected',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'warn',
          text: 'Actual warning',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({
        allowlist: [/^\[HMR\]/],
      });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].message).toContain('Actual warning');
    });

    it('deduplicates identical messages', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Repeated error',
          source: 'file1.js',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'error',
          text: 'Repeated error',
          source: 'file1.js',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'error',
          text: 'Repeated error',
          source: 'file2.js',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(1);
      expect(result.issues[0].message).toContain('(3 occurrences)');
    });

    it('respects deduplicate option', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Same error',
          timestamp: new Date().toISOString(),
        },
        {
          level: 'error',
          text: 'Same error',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({ deduplicate: false });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues).toHaveLength(2);
    });

    it('limits issues per level', async () => {
      const entries: ConsoleEntry[] = Array.from({ length: 15 }, (_, i) => ({
        level: 'error' as const,
        text: `Error ${i + 1}`,
        timestamp: new Date().toISOString(),
      }));
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker({ maxIssuesPerLevel: 5 });
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      // 5 error issues + 1 truncation notice
      const errorIssues = result.issues.filter((i) => i.ruleId === 'console-error');
      const truncatedIssue = result.issues.find((i) => i.ruleId === 'console-error-truncated');

      expect(errorIssues).toHaveLength(5);
      expect(truncatedIssue).toBeDefined();
      expect(truncatedIssue?.message).toContain('10 additional');
    });

    it('includes source in evidence', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Error with source',
          source: 'https://example.com/app.js',
          lineNumber: 123,
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues[0].evidence?.additionalData?.sources).toContain('https://example.com/app.js');
      expect(result.issues[0].evidence?.additionalData?.lineNumber).toBe(123);
    });

    it('truncates long messages', async () => {
      const longMessage = 'A'.repeat(500);
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: longMessage,
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues[0].message.length).toBeLessThan(longMessage.length);
      expect(result.issues[0].message).toContain('...');
      // Full message preserved in evidence
      expect(result.issues[0].evidence?.additionalData?.consoleText).toBe(longMessage);
    });

    it('sorts by occurrence count (most frequent first)', async () => {
      const entries: ConsoleEntry[] = [
        { level: 'error', text: 'Rare error', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Common error', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Common error', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Common error', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Medium error', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Medium error', timestamp: new Date().toISOString() },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      // Should be sorted: Common (3), Medium (2), Rare (1)
      expect(result.issues[0].message).toContain('Common error');
      expect(result.issues[0].message).toContain('(3 occurrences)');
      expect(result.issues[1].message).toContain('Medium error');
      expect(result.issues[2].message).toContain('Rare error');
    });

    it('handles mixed errors and warnings', async () => {
      const entries: ConsoleEntry[] = [
        { level: 'error', text: 'Error 1', timestamp: new Date().toISOString() },
        { level: 'warn', text: 'Warning 1', timestamp: new Date().toISOString() },
        { level: 'error', text: 'Error 2', timestamp: new Date().toISOString() },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      const errors = result.issues.filter((i) => i.ruleId === 'console-error');
      const warnings = result.issues.filter((i) => i.ruleId === 'console-warning');

      expect(errors).toHaveLength(2);
      expect(warnings).toHaveLength(1);
    });

    it('generates stable IDs', async () => {
      const entries: ConsoleEntry[] = [
        {
          level: 'error',
          text: 'Test error',
          timestamp: new Date().toISOString(),
        },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.issues[0].stableId).toMatch(/^t2-[a-f0-9]{16}$/);
    });

    it('handles errors gracefully when no console in capture', async () => {
      const capture: CaptureResult = {
        url: 'https://example.com/',
        path: '/',
        pageType: 'landing',
        breakpoint: 'desktop',
        viewportWidth: 1280,
        screenshot: {
          path: 'screenshots/home-desktop.png',
          hash: 'abc123',
          sizeBytes: 50000,
          createdAt: new Date().toISOString(),
          width: 1280,
          height: 2400,
          format: 'png',
          devicePixelRatio: 1,
        },
        stability: mockStability,
        capturedAt: new Date().toISOString(),
        durationMs: 2500,
        // No console property
      };
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('includes help text in issues', async () => {
      const entries: ConsoleEntry[] = [
        { level: 'error', text: 'Error', timestamp: new Date().toISOString() },
        { level: 'warn', text: 'Warning', timestamp: new Date().toISOString() },
      ];
      const capture = createMockCapture(entries);
      const evidencePack = createMockEvidencePack(capture);
      const checker = new ConsoleChecker();
      const context = createCheckContext(mockPage, evidencePack, capture);

      const result = await checker.check(context);

      const errorIssue = result.issues.find((i) => i.ruleId === 'console-error');
      const warnIssue = result.issues.find((i) => i.ruleId === 'console-warning');

      expect(errorIssue?.help).toContain('JavaScript bugs');
      expect(warnIssue?.help).toContain('deprecated');
    });
  });
});
