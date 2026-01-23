/**
 * Tests for DesignForge JSON Report Generator
 *
 * @module designforge/__tests__/reports/json-reporter
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  JsonReporter,
  createJsonReporter,
  generateJsonReport,
  loadJsonReport,
  validateJsonReport,
  DEFAULT_OUTPUT_DIR,
  DEFAULT_REPORT_FILENAME,
  type JsonReportInput,
} from '../../lib/reports/json-reporter';
import {
  REPORT_SCHEMA_VERSION,
  ReviewReportSchema,
} from '../../lib/types/reports';
import { type DetectedIssue } from '../../lib/types/checkers';

// Mock fs module
vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof fs>('node:fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
    readFileSync: vi.fn(),
  };
});

describe('JsonReporter', () => {
  // ==========================================================================
  // Test Fixtures
  // ==========================================================================

  const mockIssue: DetectedIssue = {
    stableId: 'issue-123',
    fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
    checkerName: 'axe',
    ruleId: 'color-contrast',
    severity: 'critical',
    category: 'accessibility',
    message: 'Low contrast detected',
    url: 'https://example.com/',
    breakpoint: 'mobile',
    lastSeenAt: '2026-01-08T10:00:00.000Z',
    acknowledged: false,
  };

  const mockInput: JsonReportInput = {
    mode: 'review',
    environment: 'staging',
    git: {
      branch: 'main',
      commit: 'abc123',
    },
    startedAt: new Date('2026-01-08T10:00:00.000Z'),
    completedAt: new Date('2026-01-08T10:05:00.000Z'),
    issues: [mockIssue],
    issueStatuses: new Map([['issue-123', 'regression']]),
    blockerIds: new Set(['issue-123']),
    breakpointsTested: ['mobile', 'desktop'],
    checkersExecuted: ['axe', 'contrast'],
    aiGatingTriggered: true,
    aiDecisions: 2,
    gatePassed: false,
    gateMessage: 'Blockers detected',
    baselineVersion: '1.2.0',
    notes: 'Test run',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(false);
    (fs.mkdirSync as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
    (fs.writeFileSync as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ==========================================================================
  // Constructor and Configuration
  // ==========================================================================

  describe('constructor', () => {
    it('should use default configuration', () => {
      const reporter = new JsonReporter();
      expect(reporter.getOutputDir()).toBe(DEFAULT_OUTPUT_DIR);
      expect(reporter.getFilename()).toBe(DEFAULT_REPORT_FILENAME);
    });

    it('should accept custom configuration', () => {
      const reporter = new JsonReporter({
        outputDir: 'custom/output',
        filename: 'custom-report.json',
        prettyPrint: false,
        indentSpaces: 4,
        maxIssues: 100,
      });
      expect(reporter.getOutputDir()).toBe('custom/output');
      expect(reporter.getFilename()).toBe('custom-report.json');
    });
  });

  // ==========================================================================
  // Report Generation
  // ==========================================================================

  describe('generate', () => {
    it('should generate a valid report', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.report.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
    });

    it('should include run metadata', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      expect(result.report.metadata.mode).toBe('review');
      expect(result.report.metadata.environment).toBe('staging');
      expect(result.report.metadata.git?.branch).toBe('main');
      expect(result.report.metadata.git?.commit).toBe('abc123');
      expect(result.report.metadata.durationMs).toBe(300000);
    });

    it('should process issues with extended status', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      expect(result.report.issues.length).toBe(1);
      expect(result.report.issues[0].stableId).toBe('issue-123');
      expect(result.report.issues[0].extendedStatus).toBe('regression');
      expect(result.report.issues[0].isBlocker).toBe(true);
    });

    it('should calculate summary statistics', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      expect(result.report.summary.totalIssues).toBe(1);
      expect(result.report.summary.blockers).toBe(1);
      expect(result.report.summary.regressions).toBe(1);
      expect(result.report.summary.bySeverity.critical).toBe(1);
      expect(result.report.summary.gatePassed).toBe(false);
      expect(result.report.summary.aiGatingTriggered).toBe(true);
    });

    it('should include baseline version and notes', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      expect(result.report.baselineVersion).toBe('1.2.0');
      expect(result.report.notes).toBe('Test run');
    });

    it('should create output directory if it does not exist', () => {
      const reporter = new JsonReporter({ outputDir: 'new/output/dir' });
      reporter.generate(mockInput);

      expect(fs.existsSync).toHaveBeenCalled();
      expect(fs.mkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('new'),
        { recursive: true }
      );
    });

    it('should write JSON to file', () => {
      const reporter = new JsonReporter();
      reporter.generate(mockInput);

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining(DEFAULT_REPORT_FILENAME),
        expect.any(String),
        'utf-8'
      );
    });

    it('should pretty print by default', () => {
      const reporter = new JsonReporter();
      reporter.generate(mockInput);

      const writtenContent = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      // Pretty printed JSON has newlines
      expect(writtenContent).toContain('\n');
    });

    it('should not pretty print when disabled', () => {
      const reporter = new JsonReporter({ prettyPrint: false });
      reporter.generate(mockInput);

      const writtenContent = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      // Non-pretty JSON is a single line
      expect(writtenContent).not.toContain('\n');
    });

    it('should limit issues when maxIssues is set', () => {
      const manyIssues = Array(50).fill(null).map((_, i) => ({
        ...mockIssue,
        stableId: `issue-${i}`,
      }));
      const reporter = new JsonReporter({ maxIssues: 10 });
      const result = reporter.generate({
        ...mockInput,
        issues: manyIssues,
      });

      expect(result.report.issues.length).toBe(10);
    });

    it('should return relative path for CI stability', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      // Should be relative path, not absolute
      expect(result.reportPath).not.toContain(process.cwd().replace(/\\/g, '/'));
      expect(result.reportPath).toContain(DEFAULT_REPORT_FILENAME);
    });
  });

  // ==========================================================================
  // Multiple Issues
  // ==========================================================================

  describe('multiple issues', () => {
    it('should count issues by severity correctly', () => {
      const issues: DetectedIssue[] = [
        { ...mockIssue, stableId: '1', severity: 'critical' },
        { ...mockIssue, stableId: '2', severity: 'high' },
        { ...mockIssue, stableId: '3', severity: 'high' },
        { ...mockIssue, stableId: '4', severity: 'medium' },
        { ...mockIssue, stableId: '5', severity: 'low' },
      ];
      const reporter = new JsonReporter();
      const result = reporter.generate({ ...mockInput, issues, issueStatuses: undefined, blockerIds: undefined });

      expect(result.report.summary.bySeverity.critical).toBe(1);
      expect(result.report.summary.bySeverity.high).toBe(2);
      expect(result.report.summary.bySeverity.medium).toBe(1);
      expect(result.report.summary.bySeverity.low).toBe(1);
      expect(result.report.summary.bySeverity.info).toBe(0);
    });

    it('should count issues by category correctly', () => {
      const issues: DetectedIssue[] = [
        { ...mockIssue, stableId: '1', category: 'accessibility' },
        { ...mockIssue, stableId: '2', category: 'accessibility' },
        { ...mockIssue, stableId: '3', category: 'contrast' },
        { ...mockIssue, stableId: '4', category: 'typography' },
      ];
      const reporter = new JsonReporter();
      const result = reporter.generate({ ...mockInput, issues, issueStatuses: undefined, blockerIds: undefined });

      expect(result.report.summary.byCategory?.accessibility).toBe(2);
      expect(result.report.summary.byCategory?.contrast).toBe(1);
      expect(result.report.summary.byCategory?.typography).toBe(1);
    });

    it('should detect unique breakpoints from issues', () => {
      const issues: DetectedIssue[] = [
        { ...mockIssue, stableId: '1', breakpoint: 'mobile' },
        { ...mockIssue, stableId: '2', breakpoint: 'desktop' },
        { ...mockIssue, stableId: '3', breakpoint: 'mobile' },
      ];
      const reporter = new JsonReporter();
      const result = reporter.generate({
        ...mockInput,
        issues,
        breakpointsTested: undefined,
        issueStatuses: undefined,
        blockerIds: undefined,
      });

      expect(result.report.summary.breakpointsTested).toContain('mobile');
      expect(result.report.summary.breakpointsTested).toContain('desktop');
      expect(result.report.summary.breakpointsTested.length).toBe(2);
    });
  });

  // ==========================================================================
  // Artifacts
  // ==========================================================================

  describe('artifacts', () => {
    it('should include artifact manifest when provided', () => {
      const artifacts = [
        { type: 'screenshot' as const, name: 'home.png', path: 'screenshots/home.png', sizeBytes: 100000 },
        { type: 'diff-image' as const, name: 'home-diff.png', path: 'diffs/home-diff.png', sizeBytes: 50000 },
      ];
      const reporter = new JsonReporter();
      const result = reporter.generate({ ...mockInput, artifacts });

      expect(result.report.artifacts).toBeDefined();
      expect(result.report.artifacts?.artifacts.length).toBe(2);
      expect(result.report.artifacts?.totalSizeBytes).toBe(150000);
      expect(result.report.artifacts?.countsByType['screenshot']).toBe(1);
      expect(result.report.artifacts?.countsByType['diff-image']).toBe(1);
    });

    it('should not include artifacts when disabled', () => {
      const artifacts = [
        { type: 'screenshot' as const, name: 'home.png', path: 'screenshots/home.png' },
      ];
      const reporter = new JsonReporter({ includeArtifacts: false });
      const result = reporter.generate({ ...mockInput, artifacts });

      expect(result.report.artifacts).toBeUndefined();
    });
  });

  // ==========================================================================
  // Error Handling
  // ==========================================================================

  describe('error handling', () => {
    it('should handle missing required fields gracefully', () => {
      // Create input with valid mode but invalid issue that will cause processing issues
      const inputWithBadIssue = {
        ...mockInput,
        issues: [{
          // Missing most required fields - will cause validation issues
          stableId: 'bad-issue',
        } as any],
      };

      const reporter = new JsonReporter();
      // The reporter should handle this gracefully
      const result = reporter.generate(inputWithBadIssue);

      // Even with bad data, we should get some result
      expect(result).toBeDefined();
      expect(result.report).toBeDefined();
    });
  });

  // ==========================================================================
  // Factory Functions
  // ==========================================================================

  describe('createJsonReporter', () => {
    it('should create reporter with defaults', () => {
      const reporter = createJsonReporter();
      expect(reporter.getOutputDir()).toBe(DEFAULT_OUTPUT_DIR);
    });

    it('should create reporter with custom config', () => {
      const reporter = createJsonReporter({ outputDir: 'custom' });
      expect(reporter.getOutputDir()).toBe('custom');
    });
  });

  describe('generateJsonReport', () => {
    it('should generate report in one call', () => {
      const result = generateJsonReport(mockInput);
      expect(result.success).toBe(true);
      expect(result.report.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
    });
  });

  describe('loadJsonReport', () => {
    it('should load and validate report from file', () => {
      const mockReport = {
        schemaVersion: REPORT_SCHEMA_VERSION,
        metadata: {
          runId: 'test-run',
          mode: 'smoke',
          environment: 'local',
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:01:00.000Z',
          durationMs: 60000,
        },
        summary: {
          totalIssues: 0,
          blockers: 0,
          regressions: 0,
          newIssues: 0,
          resolvedIssues: 0,
          bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
          pagesAnalyzed: 0,
          breakpointsTested: [],
          checkersExecuted: [],
          gatePassed: true,
        },
        issues: [],
      };

      (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(JSON.stringify(mockReport));

      const loaded = loadJsonReport('/path/to/report.json');
      expect(loaded.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
      expect(loaded.metadata.runId).toBe('test-run');
    });
  });

  describe('validateJsonReport', () => {
    it('should validate valid report', () => {
      const validReport = {
        schemaVersion: REPORT_SCHEMA_VERSION,
        metadata: {
          runId: 'test',
          mode: 'audit',
          environment: 'production',
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:00:00.000Z',
          durationMs: 0,
        },
        summary: {
          totalIssues: 0,
          blockers: 0,
          regressions: 0,
          newIssues: 0,
          resolvedIssues: 0,
          bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
          pagesAnalyzed: 0,
          breakpointsTested: [],
          checkersExecuted: [],
          gatePassed: true,
        },
        issues: [],
      };

      const validated = validateJsonReport(validReport);
      expect(validated.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
    });

    it('should throw on invalid report', () => {
      expect(() => validateJsonReport({})).toThrow();
    });
  });

  // ==========================================================================
  // Acceptance Criteria
  // ==========================================================================

  describe('Acceptance: Report validates against schema and includes issue + summary counts', () => {
    it('should produce a schema-valid report with issues and summary', () => {
      const reporter = new JsonReporter();
      const result = reporter.generate(mockInput);

      // Report validates against schema
      expect(() => ReviewReportSchema.parse(result.report)).not.toThrow();

      // Has at least one issue
      expect(result.report.issues.length).toBeGreaterThanOrEqual(1);

      // Has summary counts
      expect(result.report.summary.totalIssues).toBe(1);
      expect(result.report.summary.bySeverity.critical).toBe(1);
      expect(result.report.summary.blockers).toBe(1);
    });
  });
});
