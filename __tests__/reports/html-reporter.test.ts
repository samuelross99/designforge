/**
 * Tests for DesignForge HTML Report Generator
 *
 * @module designforge/__tests__/reports/html-reporter
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  HtmlReporter,
  createHtmlReporter,
  generateHtmlReport,
  createDiffArtifacts,
  HTML_OUTPUT_DIR,
  HTML_REPORT_FILENAME,
  type DiffArtifacts,
} from '../../lib/reports/html-reporter';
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
    readFileSync: vi.fn(),
    statSync: vi.fn(),
  };
});

describe('HtmlReporter', () => {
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
    url: 'https://example.com/page',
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
      aiGatingTriggered: false,
      gatePassed: false,
      gateMessage: 'Blockers detected',
    },
    issues: [mockIssue],
  };

  const mockTemplate = `<!DOCTYPE html>
<html>
<head><title>{{TITLE}}</title></head>
<body>
  <div class="status-badge {{STATUS_CLASS}}">{{STATUS_ICON}} {{STATUS_TEXT}}</div>
  <span>{{MODE}}</span>
  <span>{{ENVIRONMENT}}</span>
  <span>{{DURATION}}</span>
  <span>{{GENERATED_AT}}</span>
  <span>{{RUN_ID}}</span>
  {{GIT_INFO}}
  <div>Total: {{TOTAL_ISSUES}}</div>
  <div>Blockers: {{BLOCKERS}}</div>
  <div>Critical: {{CRITICAL}}</div>
  <div>High: {{HIGH}}</div>
  <div>Medium: {{MEDIUM}}</div>
  <div>Low: {{LOW}}</div>
  <select id="filter-severity"></select>
  <select id="filter-category">{{CATEGORY_OPTIONS}}</select>
  <div id="issues">{{ISSUES_HTML}}</div>
</body>
</html>`;

  beforeEach(() => {
    vi.clearAllMocks();
    (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(false);
    (fs.mkdirSync as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
    (fs.writeFileSync as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
    (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(mockTemplate);
    (fs.statSync as ReturnType<typeof vi.fn>).mockReturnValue({ size: 5000 });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ==========================================================================
  // Constructor and Configuration
  // ==========================================================================

  describe('constructor', () => {
    it('should use default configuration', () => {
      const reporter = new HtmlReporter();
      expect(reporter.getOutputDir()).toBe(HTML_OUTPUT_DIR);
      expect(reporter.getFilename()).toBe(HTML_REPORT_FILENAME);
    });

    it('should accept custom configuration', () => {
      const reporter = new HtmlReporter({
        outputDir: 'custom/output',
        filename: 'custom-report.html',
        maxIssues: 50,
      });
      expect(reporter.getOutputDir()).toBe('custom/output');
      expect(reporter.getFilename()).toBe('custom-report.html');
    });
  });

  // ==========================================================================
  // Report Generation
  // ==========================================================================

  describe('generate', () => {
    it('should generate a valid HTML report', () => {
      const reporter = new HtmlReporter();
      const result = reporter.generate(mockReport);

      expect(result.success).toBe(true);
      expect(result.errors).toHaveLength(0);
      expect(result.sizeBytes).toBeGreaterThan(0);
    });

    it('should include metadata in output', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('Review');
      expect(writtenHtml).toContain('staging');
      expect(writtenHtml).toContain('300s');
      expect(writtenHtml).toContain('run-123');
    });

    it('should include git info when available', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('feature/test');
      expect(writtenHtml).toContain('abc123d');
    });

    it('should show pass/fail status', () => {
      const reporter = new HtmlReporter();

      // Failing report
      reporter.generate(mockReport);
      let writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('failed');
      expect(writtenHtml).toContain('FAILED');

      // Passing report
      vi.clearAllMocks();
      (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(mockTemplate);
      (fs.statSync as ReturnType<typeof vi.fn>).mockReturnValue({ size: 5000 });

      const passingReport = {
        ...mockReport,
        summary: { ...mockReport.summary, gatePassed: true },
      };
      reporter.generate(passingReport);
      writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('passed');
      expect(writtenHtml).toContain('PASSED');
    });

    it('should include summary counts', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('Total: 5');
      expect(writtenHtml).toContain('Blockers: 1');
      expect(writtenHtml).toContain('Critical: 1');
      expect(writtenHtml).toContain('High: 2');
    });

    it('should include category filter options', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('<option value="accessibility">accessibility</option>');
    });

    it('should generate issue cards', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('issue-card');
      expect(writtenHtml).toContain('Low contrast detected');
      expect(writtenHtml).toContain('color-contrast');
      expect(writtenHtml).toContain('BLOCKER');
      expect(writtenHtml).toContain('regression');
    });

    it('should include issue details', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('h1.hero-title');
      expect(writtenHtml).toContain('mobile');
      expect(writtenHtml).toContain('85.5');
      expect(writtenHtml).toContain('4.5:1');
    });

    it('should create output directory if it does not exist', () => {
      const reporter = new HtmlReporter({ outputDir: 'new/output/dir' });
      reporter.generate(mockReport);

      expect(fs.existsSync).toHaveBeenCalled();
      expect(fs.mkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('new'),
        { recursive: true }
      );
    });

    it('should write HTML to file', () => {
      const reporter = new HtmlReporter();
      reporter.generate(mockReport);

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining(HTML_REPORT_FILENAME),
        expect.any(String),
        'utf-8'
      );
    });

    it('should limit issues when maxIssues is set', () => {
      const manyIssues = Array(50).fill(null).map((_, i) => ({
        ...mockIssue,
        stableId: `issue-${i}`,
        message: `Issue ${i}`,
      }));
      const report = { ...mockReport, issues: manyIssues };
      const reporter = new HtmlReporter({ maxIssues: 10 });
      reporter.generate(report);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      // Count issue-card occurrences
      const matches = writtenHtml.match(/issue-card/g) || [];
      expect(matches.length).toBeLessThanOrEqual(10);
    });
  });

  // ==========================================================================
  // Diff Viewer
  // ==========================================================================

  describe('diff viewer', () => {
    it('should include diff viewer when artifacts provided', () => {
      const reporter = new HtmlReporter();
      const artifacts = new Map<string, DiffArtifacts>([
        ['issue-123', {
          beforePath: 'before.png',
          afterPath: 'after.png',
          diffPath: 'diff.png',
        }],
      ]);
      reporter.generate(mockReport, artifacts);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('diff-viewer');
      expect(writtenHtml).toContain('diff-tabs');
      expect(writtenHtml).toContain('before.png');
      expect(writtenHtml).toContain('after.png');
      expect(writtenHtml).toContain('diff.png');
    });

    it('should include slider view when both before and after available', () => {
      const reporter = new HtmlReporter();
      const artifacts = new Map<string, DiffArtifacts>([
        ['issue-123', {
          beforePath: 'before.png',
          afterPath: 'after.png',
        }],
      ]);
      reporter.generate(mockReport, artifacts);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('diff-slider');
      expect(writtenHtml).toContain('Slider');
    });

    it('should support base64 embedded images', () => {
      const reporter = new HtmlReporter();
      const artifacts = new Map<string, DiffArtifacts>([
        ['issue-123', {
          beforeBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        }],
      ]);
      reporter.generate(mockReport, artifacts);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('data:image/png;base64,');
    });
  });

  // ==========================================================================
  // Edge Cases
  // ==========================================================================

  describe('edge cases', () => {
    it('should handle empty issues array', () => {
      const report = { ...mockReport, issues: [], summary: { ...mockReport.summary, totalIssues: 0 } };
      const reporter = new HtmlReporter();
      const result = reporter.generate(report);

      expect(result.success).toBe(true);
      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('No issues detected');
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
      const reporter = new HtmlReporter();
      const result = reporter.generate(report);

      expect(result.success).toBe(true);
    });

    it('should escape HTML in issue content', () => {
      const issueWithHtml: IssueReportItem = {
        ...mockIssue,
        message: '<script>alert("xss")</script>',
        selector: '<div class="test">',
      };
      const report = { ...mockReport, issues: [issueWithHtml] };
      const reporter = new HtmlReporter();
      reporter.generate(report);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('&lt;script&gt;');
      expect(writtenHtml).not.toContain('<script>alert');
    });

    it('should use fallback template when file not found', () => {
      (fs.readFileSync as ReturnType<typeof vi.fn>).mockImplementation((filePath: string) => {
        if (filePath.includes('html-report.html')) {
          throw new Error('File not found');
        }
        return '';
      });

      const reporter = new HtmlReporter();
      const result = reporter.generate(mockReport);

      expect(result.success).toBe(true);
      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];
      expect(writtenHtml).toContain('<!DOCTYPE html>');
    });
  });

  // ==========================================================================
  // Factory Functions
  // ==========================================================================

  describe('createHtmlReporter', () => {
    it('should create reporter with defaults', () => {
      const reporter = createHtmlReporter();
      expect(reporter.getOutputDir()).toBe(HTML_OUTPUT_DIR);
    });

    it('should create reporter with custom config', () => {
      const reporter = createHtmlReporter({ outputDir: 'custom' });
      expect(reporter.getOutputDir()).toBe('custom');
    });
  });

  describe('generateHtmlReport', () => {
    it('should generate report in one call', () => {
      const result = generateHtmlReport(mockReport);
      expect(result.success).toBe(true);
    });
  });

  describe('createDiffArtifacts', () => {
    it('should create artifacts from paths', () => {
      const artifacts = createDiffArtifacts({
        beforePath: 'before.png',
        afterPath: 'after.png',
        diffPath: 'diff.png',
      });

      expect(artifacts.beforePath).toBe('before.png');
      expect(artifacts.afterPath).toBe('after.png');
      expect(artifacts.diffPath).toBe('diff.png');
    });

    it('should embed images as base64 when requested', () => {
      (fs.existsSync as ReturnType<typeof vi.fn>).mockReturnValue(true);
      (fs.readFileSync as ReturnType<typeof vi.fn>).mockReturnValue(Buffer.from('test'));

      const artifacts = createDiffArtifacts(
        { beforePath: 'before.png' },
        true
      );

      expect(artifacts.beforeBase64).toBeDefined();
    });
  });

  // ==========================================================================
  // Acceptance Criteria
  // ==========================================================================

  describe('Acceptance: HTML shows summary + issues and displays diff images', () => {
    it('should produce self-contained HTML with summary, issues, and diff viewer', () => {
      const reporter = new HtmlReporter();
      const artifacts = new Map<string, DiffArtifacts>([
        ['issue-123', {
          beforePath: 'screenshots/before.png',
          afterPath: 'screenshots/after.png',
          diffPath: 'screenshots/diff.png',
        }],
      ]);
      const result = reporter.generate(mockReport, artifacts);

      expect(result.success).toBe(true);

      const writtenHtml = (fs.writeFileSync as ReturnType<typeof vi.fn>).mock.calls[0][1];

      // Has complete HTML structure
      expect(writtenHtml).toContain('<!DOCTYPE html>');
      expect(writtenHtml).toContain('</html>');

      // Has summary section
      expect(writtenHtml).toContain('Total: 5');
      expect(writtenHtml).toContain('Blockers: 1');

      // Has at least one issue
      expect(writtenHtml).toContain('issue-card');
      expect(writtenHtml).toContain('Low contrast detected');

      // Has diff viewer with images
      expect(writtenHtml).toContain('diff-viewer');
      expect(writtenHtml).toContain('before.png');
      expect(writtenHtml).toContain('after.png');
      expect(writtenHtml).toContain('diff.png');

      // Has filtering capability
      expect(writtenHtml).toContain('filter-severity');
      expect(writtenHtml).toContain('filter-category');

      // No external CDN references
      expect(writtenHtml).not.toContain('cdn.jsdelivr');
      expect(writtenHtml).not.toContain('unpkg.com');
      expect(writtenHtml).not.toContain('cdnjs.cloudflare');
    });
  });
});
