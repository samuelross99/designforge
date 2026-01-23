/**
 * Tests for Console Clean Verification Runner
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page, ConsoleMessage } from 'playwright';
import type { AcceptanceTest } from '../../../lib/types/verification';
import {
  consoleRunner,
  registerConsoleRunner,
  createConsoleTestConfig,
  isCriticalConsoleError,
  categorizeConsoleErrors,
  CONSOLE_DEFAULTS,
  type CapturedConsoleMessage,
} from '../../../lib/verification/runners/console-runner';
import { getRunner, hasRunner } from '../../../lib/verification/verification-runner';

// =============================================================================
// Test Helpers
// =============================================================================

type ConsoleHandler = (msg: ConsoleMessage) => void;

function createMockPage(messages: Array<{ type: string; text: string }>): Page {
  let consoleHandler: ConsoleHandler | null = null;

  const page = {
    on: vi.fn((event: string, handler: ConsoleHandler) => {
      if (event === 'console') {
        consoleHandler = handler;
      }
    }),
    off: vi.fn((event: string, _handler: ConsoleHandler) => {
      if (event === 'console') {
        consoleHandler = null;
      }
    }),
    reload: vi.fn().mockImplementation(async () => {
      // Emit console messages after reload
      if (consoleHandler) {
        for (const msg of messages) {
          consoleHandler({
            type: () => msg.type,
            text: () => msg.text,
            location: () => ({
              url: 'http://localhost:3000/test',
              lineNumber: 10,
              columnNumber: 5,
            }),
          } as ConsoleMessage);
        }
      }
    }),
    waitForTimeout: vi.fn().mockResolvedValue(undefined),
    screenshot: vi.fn().mockResolvedValue(Buffer.from('fake-screenshot')),
  } as unknown as Page;

  return page;
}

function createTestAcceptanceTest(
  overrides: Partial<AcceptanceTest> = {}
): AcceptanceTest {
  return {
    id: 'test-console-1',
    name: 'Console Clean Test',
    type: 'console-clean',
    url: 'http://localhost:3000',
    failSeverity: 'high',
    retries: 0,
    timeoutMs: 30000,
    skip: false,
    ...overrides,
  };
}

// =============================================================================
// Tests
// =============================================================================

describe('Console Clean Runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('consoleRunner', () => {
    it('should pass when there are no console errors or warnings', async () => {
      const page = createMockPage([
        { type: 'log', text: 'Normal log message' },
        { type: 'info', text: 'Info message' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.failureMessage).toBeUndefined();
      expect(result.evidence?.measurements?.errorCount).toBe(0);
      expect(result.evidence?.measurements?.warningCount).toBe(0);
    });

    it('should fail when console errors are present', async () => {
      const page = createMockPage([
        { type: 'error', text: 'Uncaught TypeError: Cannot read property' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('console error');
      expect(result.evidence?.measurements?.errorCount).toBe(1);
    });

    it('should fail when warnings exceed maxWarnings', async () => {
      const page = createMockPage([
        { type: 'warning', text: 'Warning 1' },
        { type: 'warning', text: 'Warning 2' },
        { type: 'warning', text: 'Warning 3' },
        { type: 'warning', text: 'Warning 4' },
        { type: 'warning', text: 'Warning 5' },
        { type: 'warning', text: 'Warning 6' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('console warning');
      expect(result.evidence?.measurements?.warningCount).toBe(6);
    });

    it('should pass when warnings are within maxWarnings limit', async () => {
      const page = createMockPage([
        { type: 'warning', text: 'Warning 1' },
        { type: 'warning', text: 'Warning 2' },
        { type: 'warning', text: 'Warning 3' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.warningCount).toBe(3);
    });

    it('should respect custom maxErrors setting', async () => {
      const page = createMockPage([
        { type: 'error', text: 'Error 1' },
        { type: 'error', text: 'Error 2' },
      ]);
      const test = createTestAcceptanceTest({
        config: { maxErrors: 2 },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.errorCount).toBe(2);
    });

    it('should respect custom maxWarnings setting', async () => {
      const page = createMockPage([
        { type: 'warning', text: 'Warning 1' },
        { type: 'warning', text: 'Warning 2' },
      ]);
      const test = createTestAcceptanceTest({
        config: { maxWarnings: 1 },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.evidence?.measurements?.warningCount).toBe(2);
    });

    it('should filter out allowed error messages', async () => {
      const page = createMockPage([
        { type: 'error', text: 'Known harmless error' },
        { type: 'error', text: 'Real error that matters' },
      ]);
      const test = createTestAcceptanceTest({
        config: {
          allowedErrors: ['Known harmless error'],
        },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.evidence?.measurements?.errorCount).toBe(1);
    });

    it('should filter out allowed warning messages', async () => {
      const page = createMockPage([
        { type: 'warning', text: 'Expected deprecation warning' },
        { type: 'warning', text: 'Warning 2' },
        { type: 'warning', text: 'Warning 3' },
        { type: 'warning', text: 'Warning 4' },
        { type: 'warning', text: 'Warning 5' },
        { type: 'warning', text: 'Warning 6' },
      ]);
      const test = createTestAcceptanceTest({
        config: {
          allowedWarnings: ['Expected deprecation warning'],
        },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.warningCount).toBe(5);
    });

    it('should filter out messages matching allowed patterns', async () => {
      const page = createMockPage([
        { type: 'error', text: '[HMR] Something updated' },
        { type: 'warning', text: 'React DevTools is installed' },
      ]);
      const test = createTestAcceptanceTest({
        config: {
          allowedPatterns: ['\\[HMR\\]', 'React DevTools'],
        },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      expect(result.evidence?.measurements?.errorCount).toBe(0);
      expect(result.evidence?.measurements?.warningCount).toBe(0);
    });

    it('should include captured messages in evidence when failing', async () => {
      const page = createMockPage([
        { type: 'error', text: 'Uncaught Error: Something broke' },
        { type: 'warning', text: 'Deprecation warning' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      const data = result.evidence?.data as {
        errors: CapturedConsoleMessage[];
        warnings: CapturedConsoleMessage[];
      };
      expect(data.errors).toHaveLength(1);
      expect(data.errors[0].text).toBe('Uncaught Error: Something broke');
      expect(data.warnings).toHaveLength(1);
      expect(data.warnings[0].text).toBe('Deprecation warning');
    });

    it('should include all message types when includeAllLevels is true', async () => {
      const page = createMockPage([
        { type: 'log', text: 'Log message' },
        { type: 'info', text: 'Info message' },
        { type: 'debug', text: 'Debug message' },
      ]);
      const test = createTestAcceptanceTest({
        config: { includeAllLevels: true },
      });

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(true);
      const data = result.evidence?.data as {
        logs: CapturedConsoleMessage[];
        info: CapturedConsoleMessage[];
        debug: CapturedConsoleMessage[];
      };
      expect(data.logs).toHaveLength(1);
      expect(data.info).toHaveLength(1);
      expect(data.debug).toHaveLength(1);
    });

    it('should skip page reload when reloadPage is false', async () => {
      const page = createMockPage([]);
      const test = createTestAcceptanceTest({
        config: { reloadPage: false },
      });

      await consoleRunner(test, page);

      expect(page.reload).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      const page = {
        on: vi.fn(),
        off: vi.fn(),
        reload: vi.fn().mockRejectedValue(new Error('Page crashed')),
        waitForTimeout: vi.fn(),
      } as unknown as Page;
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.errorMessage).toBe('Page crashed');
    });

    it('should truncate long error messages in failure message', async () => {
      const longMessage = 'A'.repeat(300);
      const page = createMockPage([{ type: 'error', text: longMessage }]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('...');
      expect(result.failureMessage!.length).toBeLessThan(longMessage.length + 100);
    });

    it('should show count of additional errors when more than 5', async () => {
      const page = createMockPage([
        { type: 'error', text: 'Error 1' },
        { type: 'error', text: 'Error 2' },
        { type: 'error', text: 'Error 3' },
        { type: 'error', text: 'Error 4' },
        { type: 'error', text: 'Error 5' },
        { type: 'error', text: 'Error 6' },
        { type: 'error', text: 'Error 7' },
      ]);
      const test = createTestAcceptanceTest();

      const result = await consoleRunner(test, page);

      expect(result.passed).toBe(false);
      expect(result.failureMessage).toContain('and 2 more');
    });
  });

  describe('registerConsoleRunner', () => {
    it('should register the console runner', () => {
      // Runner is auto-registered on import
      expect(hasRunner('console-clean')).toBe(true);
      expect(getRunner('console-clean')).toBe(consoleRunner);
    });
  });

  describe('createConsoleTestConfig', () => {
    it('should create config with defaults', () => {
      const config = createConsoleTestConfig();

      expect(config.maxErrors).toBe(0);
      expect(config.maxWarnings).toBe(5);
      expect(config.allowedErrors).toEqual([]);
      expect(config.allowedWarnings).toEqual([]);
      expect(config.allowedPatterns).toEqual([]);
      expect(config.includeAllLevels).toBe(false);
      expect(config.reloadPage).toBe(true);
      expect(config.waitAfterLoad).toBe(1000);
    });

    it('should create config with custom options', () => {
      const config = createConsoleTestConfig({
        maxErrors: 2,
        maxWarnings: 10,
        allowedErrors: ['Known error'],
        allowedWarnings: ['Known warning'],
        allowedPatterns: ['\\[HMR\\]'],
        includeAllLevels: true,
        reloadPage: false,
        waitAfterLoad: 2000,
      });

      expect(config.maxErrors).toBe(2);
      expect(config.maxWarnings).toBe(10);
      expect(config.allowedErrors).toEqual(['Known error']);
      expect(config.allowedWarnings).toEqual(['Known warning']);
      expect(config.allowedPatterns).toEqual(['\\[HMR\\]']);
      expect(config.includeAllLevels).toBe(true);
      expect(config.reloadPage).toBe(false);
      expect(config.waitAfterLoad).toBe(2000);
    });
  });

  describe('isCriticalConsoleError', () => {
    it('should identify TypeError as critical', () => {
      expect(isCriticalConsoleError('Uncaught TypeError: foo is not a function')).toBe(true);
    });

    it('should identify ReferenceError as critical', () => {
      expect(isCriticalConsoleError('Uncaught ReferenceError: bar is not defined')).toBe(true);
    });

    it('should identify SyntaxError as critical', () => {
      expect(isCriticalConsoleError('Uncaught SyntaxError: Unexpected token')).toBe(true);
    });

    it('should identify null/undefined property access as critical', () => {
      expect(isCriticalConsoleError("Cannot read properties of null (reading 'foo')")).toBe(true);
      expect(isCriticalConsoleError("Cannot read property 'bar' of undefined")).toBe(true);
    });

    it('should identify ChunkLoadError as critical', () => {
      expect(isCriticalConsoleError('ChunkLoadError: Loading chunk 5 failed')).toBe(true);
      expect(isCriticalConsoleError('Loading chunk main failed')).toBe(true);
    });

    it('should identify FATAL errors as critical', () => {
      expect(isCriticalConsoleError('FATAL: Database connection lost')).toBe(true);
    });

    it('should not identify normal warnings as critical', () => {
      expect(isCriticalConsoleError('Warning: React does not recognize the prop')).toBe(false);
      expect(isCriticalConsoleError('Deprecation warning: use newMethod instead')).toBe(false);
    });
  });

  describe('categorizeConsoleErrors', () => {
    it('should categorize messages correctly', () => {
      const messages: CapturedConsoleMessage[] = [
        { type: 'error', text: 'Uncaught TypeError: foo', timestamp: Date.now() },
        { type: 'error', text: 'Failed to load resource: net::ERR_404', timestamp: Date.now() },
        { type: 'warning', text: 'Warning: React does not recognize the prop', timestamp: Date.now() },
        { type: 'warning', text: 'This API is deprecated', timestamp: Date.now() },
        { type: 'error', text: 'Some random error', timestamp: Date.now() },
      ];

      const categories = categorizeConsoleErrors(messages);

      expect(categories.critical).toHaveLength(1);
      expect(categories.critical[0].text).toContain('TypeError');

      expect(categories.network).toHaveLength(1);
      expect(categories.network[0].text).toContain('net::');

      expect(categories.react).toHaveLength(1);
      expect(categories.react[0].text).toContain('React does not recognize');

      expect(categories.deprecation).toHaveLength(1);
      expect(categories.deprecation[0].text).toContain('deprecated');

      expect(categories.other).toHaveLength(1);
      expect(categories.other[0].text).toBe('Some random error');
    });

    it('should handle empty messages array', () => {
      const categories = categorizeConsoleErrors([]);

      expect(categories.critical).toHaveLength(0);
      expect(categories.network).toHaveLength(0);
      expect(categories.react).toHaveLength(0);
      expect(categories.deprecation).toHaveLength(0);
      expect(categories.other).toHaveLength(0);
    });

    it('should detect CORS errors as network issues', () => {
      const messages: CapturedConsoleMessage[] = [
        { type: 'error', text: 'CORS policy: No Access-Control-Allow-Origin', timestamp: Date.now() },
      ];

      const categories = categorizeConsoleErrors(messages);

      expect(categories.network).toHaveLength(1);
    });
  });

  describe('CONSOLE_DEFAULTS', () => {
    it('should have correct default values', () => {
      expect(CONSOLE_DEFAULTS.MAX_ERRORS).toBe(0);
      expect(CONSOLE_DEFAULTS.MAX_WARNINGS).toBe(5);
      expect(CONSOLE_DEFAULTS.WAIT_AFTER_LOAD_MS).toBe(1000);
    });
  });
});
