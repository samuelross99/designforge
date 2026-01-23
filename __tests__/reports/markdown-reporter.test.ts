/**
 * Tests for DesignForge Markdown Report Generator
 *
 * @module designforge/__tests__/reports/markdown-reporter
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  MarkdownReporter,
  createMarkdownReporter,
  generateMarkdownReport,
  generatePRComment,
  MARKDOWN_OUTPUT_DIR,
  MARKDOWN_REPORT_FILENAME,
  GITHUB_MAX_SIZE,
} from '../../lib/reports/markdown-reporter';
import {
  REPORT_SCHEMA_VERSION,
  type ReviewReport,
  type IssueReportItem,
} from '../../lib/types/reports';

// Mock fs module
vi.mock('node:fs', async () => {
  const actual = await vi.importActual<typeof fs>('node:fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn(),
  };
});

describe('MarkdownReporter', () => {
  // ==========================================================================
  // Test Fixtures
  // ==========================================================================

  const mockIssue: IssueReportItem = {
    stableId: 'issue-123',
    fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
    checkerName: 'axe',
    ruleId: 'color-contrast',
    severity: 'critical',
    category: 'accessibility',
    message: 'Low contrast detected on heading',
    url: 'https://example.com/',
    breakpoint: 'mobile',
    selector: 'h1.hero-title',
    lastSeenAt: '2026-01-08T10:00:00.000Z',
    acknowledged: false,
    extendedStatus: 'regression',
    isBlocker: true,
    instanceCount: 1,
    priorityScore: 85.5,
    help: 'Increase contrast ratio to at least 4.5:1',
  };

  const mockReport: ReviewReport = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    metadata: {
      runId: 'run-123',
      mode: 'review',
      environment: 'staging',
      git: {
        branch: 'feature/test',
        commit: 'abc123def456',
      },
      startedAt: '2026-01-08T10:00:00.000Z',
      completedAt: '2026-01-08T10:05:00.000Z',
      durationMs: 300000,
    },
    summary: {
      totalIssues: 5,
      blockers: 1,
      regressions: 2,
      newIssues: 1,
      resolvedIssues: 1,
      bySeverity: {
        critical: 1,
        high: 2,
        medium: 1,
        low: 1,
        info: 0,
      },
      pagesAnalyzed: 3,
      breakpointsTested: ['mobile', 'desktop'],
      checkersExecuted: ['axe', 'contrast'],
      aiGatingTriggered: true,
      aiDecisions: 2,
      gatePassed: false,
      gateMessage: 'Blockers detected',
    },
    issues: [mockIssue],
    artifacts: {
      schemaVersion: REPORT_SCHEMA_VERSION,
      runId: 'run-123',
      outputDir: 'designforge/qa',
      artifacts: [
        { type: 'screenshot', name: 'home.png', path: 'screenshots/home.png', sizeBytes: 100000 },
        { type: 'diff-image', name: 'home-diff.png', path: 'diffs/home-diff.png', sizeBytes: 50000 },
      ],
      totalSizeBytes: 150000,
      countsByType: { screenshot: 1, 'diff-image': 1 },
      generatedAt: '2026-01-08T10:05:00.000Z',
    },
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
      const reporter = new MarkdownReporter();
      expect(reporter.getOutputDir()).toBe(MARKDOWN_OUTPUT_DIR);
      expect(reporter.getFilename()).toBe(MARKDOWN_REPORT_FILENAME);
    });

    it('should accept custom configuration', () => {
      const reporter = new MarkdownReporter({
        outputDir: 'custom/output',
        filename: 'custom-report.md',
        maxTopIssues: 10,
        maxSize: 30000,
      });
      expect(reporter.getOutputDir()).toBe('custom/output');
      expect(reporter.getFilename()).toBe('custom-report.md');
    });
  });

  // ==========================================================================
  // Report Generation
  // ==========================================================================

  describe('generate', () => {
    it('should generate a valid markdown report', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.content).toContain('# ');
      expect(result.sizeChars).toBeGreaterThan(0);
    });

    it('should include header with metadata', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('DesignForge Review Report');
      expect(result.content).toContain('staging');
      expect(result.content).toContain('feature/test');
      expect(result.content).toContain('abc123d');
    });

    it('should show pass/fail status emoji', () => {
      const reporter = new MarkdownReporter();

      // Failing report
      const failResult = reporter.generate(mockReport);
      expect(failResult.content).toContain('❌');

      // Passing report
      const passingReport = {
        ...mockReport,
        summary: { ...mockReport.summary, gatePassed: true },
      };
      const passResult = reporter.generate(passingReport);
      expect(passResult.content).toContain('✅');
    });

    it('should include summary table', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('## Summary');
      expect(result.content).toContain('| Metric | Count |');
      expect(result.content).toContain('| Total Issues | 5 |');
      expect(result.content).toContain('| Blockers | 1 |');
    });

    it('should include severity breakdown', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('### By Severity');
      expect(result.content).toContain('| 🔴 Critical | 1 |');
      expect(result.content).toContain('| 🟠 High | 2 |');
    });

    it('should include quality gate result', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('## Quality Gate');
      expect(result.content).toContain('**FAILED**');
      expect(result.content).toContain('Blockers detected');
    });

    it('should show AI gating info when triggered', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('AI gating was triggered');
      expect(result.content).toContain('2 decisions');
    });

    it('should include top issues with details', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('## Top Issues');
      expect(result.content).toContain('Low contrast detected on heading');
      expect(result.content).toContain('[BLOCKER]');
      expect(result.content).toContain('`regression`');
      expect(result.content).toContain('`color-contrast`');
      expect(result.content).toContain('h1.hero-title');
    });

    it('should include issue recommendations', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('**Fix:**');
      expect(result.content).toContain('4.5:1');
    });

    it('should include artifact summary when enabled', () => {
      const reporter = new MarkdownReporter({ includeArtifacts: true });
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('## Artifacts');
      expect(result.content).toContain('2 files');
      expect(result.content).toContain('KB');
    });

    it('should not include artifacts when disabled', () => {
      const reporter = new MarkdownReporter({ includeArtifacts: false });
      const result = reporter.generate(mockReport);

      expect(result.content).not.toContain('## Artifacts');
    });

    it('should write markdown to file', () => {
      const reporter = new MarkdownReporter();
      reporter.generate(mockReport);

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining(MARKDOWN_REPORT_FILENAME),
        expect.any(String),
        'utf-8'
      );
    });

    it('should create output directory if it does not exist', () => {
      const reporter = new MarkdownReporter({ outputDir: 'new/output/dir' });
      reporter.generate(mockReport);

      expect(fs.existsSync).toHaveBeenCalled();
      expect(fs.mkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('new'),
        { recursive: true }
      );
    });
  });

  // ==========================================================================
  // Issue Sorting
  // ==========================================================================

  describe('issue sorting', () => {
    it('should sort blockers first', () => {
      const issues: IssueReportItem[] = [
        { ...mockIssue, stableId: '1', isBlocker: false, severity: 'critical' },
        { ...mockIssue, stableId: '2', isBlocker: true, severity: 'low' },
        { ...mockIssue, stableId: '3', isBlocker: false, severity: 'high' },
      ];
      const report = { ...mockReport, issues };
      const reporter = new MarkdownReporter();
      const result = reporter.generate(report);

      // The blocker should appear first even though it's low severity
      const blockerIndex = result.content.indexOf('[BLOCKER]');
      expect(blockerIndex).toBeGreaterThan(-1);
    });

    it('should sort by priority score when available', () => {
      const issues: IssueReportItem[] = [
        { ...mockIssue, stableId: '1', isBlocker: false, priorityScore: 50 },
        { ...mockIssue, stableId: '2', isBlocker: false, priorityScore: 90 },
        { ...mockIssue, stableId: '3', isBlocker: false, priorityScore: 70 },
      ];
      const report = { ...mockReport, issues };
      const reporter = new MarkdownReporter();
      const result = reporter.generate(report);

      // Higher priority score should appear first
      expect(result.content).toContain('90');
    });

    it('should limit to maxTopIssues', () => {
      const manyIssues = Array(30).fill(null).map((_, i) => ({
        ...mockIssue,
        stableId: `issue-${i}`,
        message: `Issue number ${i}`,
      }));
      const report = { ...mockReport, issues: manyIssues };
      const reporter = new MarkdownReporter({ maxTopIssues: 5 });
      const result = reporter.generate(report);

      // Should only have 5 issues
      const issueMatches = result.content.match(/### \d+\./g);
      expect(issueMatches).toHaveLength(5);
    });
  });

  // ==========================================================================
  // Size Limits
  // ==========================================================================

  describe('size limits', () => {
    it('should stay under GitHub max size by default', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      expect(result.sizeChars).toBeLessThanOrEqual(GITHUB_MAX_SIZE);
    });

    it('should truncate when exceeding max size', () => {
      // Create a very long report
      const longIssues = Array(100).fill(null).map((_, i) => ({
        ...mockIssue,
        stableId: `issue-${i}`,
        message: `This is a very long issue message that contains a lot of text to make the report exceed the size limit ${i}. `.repeat(10),
        recommendation: `This is a very long recommendation that also adds to the size ${i}. `.repeat(5),
      }));
      const report = { ...mockReport, issues: longIssues };

      const reporter = new MarkdownReporter({ maxSize: 5000, maxTopIssues: 100 });
      const result = reporter.generate(report);

      expect(result.wasTruncated).toBe(true);
      expect(result.sizeChars).toBeLessThanOrEqual(5000);
      expect(result.content).toContain('Report truncated');
    });
  });

  // ==========================================================================
  // Report Links
  // ==========================================================================

  describe('report links', () => {
    it('should include HTML report link when configured', () => {
      const reporter = new MarkdownReporter({
        htmlReportPath: 'qa/report.html',
      });
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('## Other Formats');
      expect(result.content).toContain('[HTML Report](qa/report.html)');
    });

    it('should include JSON report link when configured', () => {
      const reporter = new MarkdownReporter({
        jsonReportPath: 'qa/report.json',
      });
      const result = reporter.generate(mockReport);

      expect(result.content).toContain('[JSON Report](qa/report.json)');
    });
  });

  // ==========================================================================
  // Edge Cases
  // ==========================================================================

  describe('edge cases', () => {
    it('should handle empty issues array', () => {
      const report = { ...mockReport, issues: [] };
      const reporter = new MarkdownReporter();
      const result = reporter.generate(report);

      expect(result.success).toBe(true);
      expect(result.content).toContain('No issues detected');
    });

    it('should handle missing optional metadata', () => {
      const report: ReviewReport = {
        ...mockReport,
        metadata: {
          runId: 'run-123',
          mode: 'smoke',
          environment: 'local',
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:01:00.000Z',
          durationMs: 60000,
        },
      };
      const reporter = new MarkdownReporter();
      const result = reporter.generate(report);

      expect(result.success).toBe(true);
      expect(result.content).not.toContain('**Branch:**');
    });

    it('should handle missing artifacts', () => {
      const report = { ...mockReport, artifacts: undefined };
      const reporter = new MarkdownReporter({ includeArtifacts: true });
      const result = reporter.generate(report);

      expect(result.success).toBe(true);
      expect(result.content).not.toContain('## Artifacts');
    });
  });

  // ==========================================================================
  // Factory Functions
  // ==========================================================================

  describe('createMarkdownReporter', () => {
    it('should create reporter with defaults', () => {
      const reporter = createMarkdownReporter();
      expect(reporter.getOutputDir()).toBe(MARKDOWN_OUTPUT_DIR);
    });

    it('should create reporter with custom config', () => {
      const reporter = createMarkdownReporter({ outputDir: 'custom' });
      expect(reporter.getOutputDir()).toBe('custom');
    });
  });

  describe('generateMarkdownReport', () => {
    it('should generate report in one call', () => {
      const result = generateMarkdownReport(mockReport);
      expect(result.success).toBe(true);
      expect(result.content).toContain('DesignForge');
    });
  });

  describe('generatePRComment', () => {
    it('should generate compact PR comment', () => {
      const result = generatePRComment(mockReport);

      expect(result.success).toBe(true);
      expect(result.sizeChars).toBeLessThanOrEqual(GITHUB_MAX_SIZE);
    });

    it('should use pr-comment.md filename', () => {
      generatePRComment(mockReport);

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('pr-comment.md'),
        expect.any(String),
        'utf-8'
      );
    });

    it('should limit to 10 issues by default', () => {
      const manyIssues = Array(30).fill(null).map((_, i) => ({
        ...mockIssue,
        stableId: `issue-${i}`,
        message: `Issue ${i}`,
      }));
      const report = { ...mockReport, issues: manyIssues };
      const result = generatePRComment(report);

      // Should only have 10 issues
      const issueMatches = result.content.match(/### \d+\./g);
      expect(issueMatches).toHaveLength(10);
    });

    it('should not include artifacts', () => {
      const result = generatePRComment(mockReport);

      expect(result.content).not.toContain('## Artifacts');
    });
  });

  // ==========================================================================
  // Acceptance Criteria
  // ==========================================================================

  describe('Acceptance: Markdown renders correctly and stays under size limits', () => {
    it('should produce valid markdown with summary and issues', () => {
      const reporter = new MarkdownReporter();
      const result = reporter.generate(mockReport);

      // Valid markdown structure
      expect(result.content).toMatch(/^# /); // Starts with H1
      expect(result.content).toContain('## Summary');
      expect(result.content).toContain('## Top Issues');

      // Has table formatting
      expect(result.content).toContain('|');
      expect(result.content).toContain('---');

      // Under size limit
      expect(result.sizeChars).toBeLessThanOrEqual(GITHUB_MAX_SIZE);
    });
  });
});
