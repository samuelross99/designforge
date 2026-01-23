/**
 * DesignForge HTML Report Generator
 *
 * Generates self-contained HTML reports with interactive diff viewers.
 * No external CDN dependencies - everything embedded for artifact viewing.
 *
 * @module designforge/lib/reports/html-reporter
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  type ReviewReport,
  type IssueReportItem,
  type ReportSummary,
  type RunMetadata,
} from '../types/reports';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Default output directory for HTML reports.
 */
export const HTML_OUTPUT_DIR = 'designforge/qa';

/**
 * Default HTML report filename.
 */
export const HTML_REPORT_FILENAME = 'design-review-report.html';

/**
 * Path to HTML template relative to this file.
 */
const TEMPLATE_PATH = path.join(__dirname, '../../templates/html-report.html');

/**
 * Configuration for the HTML reporter.
 */
export interface HtmlReporterConfig {
  /** Output directory for reports (default: designforge/qa) */
  outputDir?: string;
  /** Report filename (default: design-review-report.html) */
  filename?: string;
  /** Path to custom HTML template */
  templatePath?: string;
  /** Maximum issues to include (default: 100) */
  maxIssues?: number;
  /** Include diff images inline as base64 (default: false) */
  embedImages?: boolean;
  /** Base path for artifact links */
  artifactBasePath?: string;
}

/**
 * Result of generating an HTML report.
 */
export interface HtmlReportResult {
  /** Whether generation succeeded */
  success: boolean;
  /** Path to the generated report */
  reportPath: string;
  /** Size in bytes */
  sizeBytes: number;
  /** Any errors encountered */
  errors: string[];
}

/**
 * Artifact paths for a specific issue or page.
 */
export interface DiffArtifacts {
  /** Path to before screenshot */
  beforePath?: string;
  /** Path to after screenshot */
  afterPath?: string;
  /** Path to diff image */
  diffPath?: string;
  /** Base64 encoded before image */
  beforeBase64?: string;
  /** Base64 encoded after image */
  afterBase64?: string;
  /** Base64 encoded diff image */
  diffBase64?: string;
}

// =============================================================================
// HTML Reporter Class
// =============================================================================

/**
 * HTML report generator with interactive diff viewer.
 */
export class HtmlReporter {
  private config: Required<HtmlReporterConfig>;
  private template: string;

  constructor(config: HtmlReporterConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? HTML_OUTPUT_DIR,
      filename: config.filename ?? HTML_REPORT_FILENAME,
      templatePath: config.templatePath ?? TEMPLATE_PATH,
      maxIssues: config.maxIssues ?? 100,
      embedImages: config.embedImages ?? false,
      artifactBasePath: config.artifactBasePath ?? '',
    };
    this.template = this.loadTemplate();
  }

  /**
   * Load the HTML template.
   */
  private loadTemplate(): string {
    try {
      return fs.readFileSync(this.config.templatePath, 'utf-8');
    } catch {
      // Return a minimal fallback template
      return this.getMinimalTemplate();
    }
  }

  /**
   * Get a minimal fallback template.
   */
  private getMinimalTemplate(): string {
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>DesignForge Report</title>
  <style>
    body { font-family: sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; background: #111; color: #fff; }
    .issue { background: #222; border-radius: 8px; padding: 16px; margin-bottom: 16px; }
    .badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 12px; }
    .critical { background: rgba(220,38,38,0.2); color: #dc2626; }
    .high { background: rgba(234,88,12,0.2); color: #ea580c; }
  </style>
</head>
<body>
  <h1>DesignForge Report</h1>
  <p>Status: {{STATUS_TEXT}}</p>
  <p>Total Issues: {{TOTAL_ISSUES}}</p>
  <div id="issues">{{ISSUES_HTML}}</div>
</body>
</html>`;
  }

  /**
   * Generate an HTML report from a ReviewReport.
   */
  generate(report: ReviewReport, artifacts?: Map<string, DiffArtifacts>): HtmlReportResult {
    const errors: string[] = [];

    try {
      // Build HTML from template
      let html = this.template;

      // Replace metadata placeholders
      html = this.replaceMetadata(html, report.metadata, report.summary);

      // Replace summary placeholders
      html = this.replaceSummary(html, report.summary);

      // Generate issues HTML
      const limitedIssues = report.issues.slice(0, this.config.maxIssues);
      const issuesHtml = this.generateIssuesHtml(limitedIssues, artifacts);
      html = html.replace('{{ISSUES_HTML}}', issuesHtml);

      // Generate category filter options
      const categories = this.getUniqueCategories(report.issues);
      const categoryOptions = categories.map(c => `<option value="${c}">${c}</option>`).join('');
      html = html.replace('{{CATEGORY_OPTIONS}}', categoryOptions);

      // Write to file
      const reportPath = this.writeReport(html);
      const stats = fs.statSync(path.resolve(this.config.outputDir, this.config.filename));

      return {
        success: true,
        reportPath,
        sizeBytes: stats.size,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(`Failed to generate HTML report: ${errorMessage}`);

      return {
        success: false,
        reportPath: '',
        sizeBytes: 0,
        errors,
      };
    }
  }

  /**
   * Replace metadata placeholders in template.
   */
  private replaceMetadata(html: string, metadata: RunMetadata, summary: ReportSummary): string {
    const statusPassed = summary.gatePassed;
    const mode = metadata.mode.charAt(0).toUpperCase() + metadata.mode.slice(1);

    html = html.replace('{{TITLE}}', `${mode} - ${statusPassed ? 'Passed' : 'Failed'}`);
    html = html.replace('{{STATUS_CLASS}}', statusPassed ? 'passed' : 'failed');
    html = html.replace('{{STATUS_ICON}}', statusPassed ? '✓' : '✗');
    html = html.replace(/\{\{STATUS_TEXT\}\}/g, statusPassed ? 'PASSED' : 'FAILED');
    html = html.replace('{{MODE}}', mode);
    html = html.replace('{{ENVIRONMENT}}', metadata.environment);
    html = html.replace(/\{\{RUN_ID\}\}/g, metadata.runId);

    // Duration
    const durationSeconds = Math.round((metadata.durationMs ?? 0) / 1000);
    html = html.replace('{{DURATION}}', `${durationSeconds}s`);

    // Generated timestamp
    const generatedAt = metadata.completedAt;
    html = html.replace(/\{\{GENERATED_AT\}\}/g, generatedAt);

    // Git info
    let gitInfo = '';
    if (metadata.git?.branch) {
      gitInfo += `
        <div class="meta-item">
          <span class="meta-label">Branch</span>
          <span class="meta-value"><code>${this.escapeHtml(metadata.git.branch)}</code></span>
        </div>`;
    }
    if (metadata.git?.commit) {
      gitInfo += `
        <div class="meta-item">
          <span class="meta-label">Commit</span>
          <span class="meta-value"><code>${this.escapeHtml(metadata.git.commit.slice(0, 7))}</code></span>
        </div>`;
    }
    html = html.replace('{{GIT_INFO}}', gitInfo);

    return html;
  }

  /**
   * Replace summary placeholders in template.
   */
  private replaceSummary(html: string, summary: ReportSummary): string {
    html = html.replace(/\{\{TOTAL_ISSUES\}\}/g, String(summary.totalIssues));
    html = html.replace('{{BLOCKERS}}', String(summary.blockers));
    html = html.replace('{{CRITICAL}}', String(summary.bySeverity.critical));
    html = html.replace('{{HIGH}}', String(summary.bySeverity.high));
    html = html.replace('{{MEDIUM}}', String(summary.bySeverity.medium));
    html = html.replace('{{LOW}}', String(summary.bySeverity.low));
    return html;
  }

  /**
   * Generate HTML for all issues.
   */
  private generateIssuesHtml(issues: IssueReportItem[], artifacts?: Map<string, DiffArtifacts>): string {
    if (issues.length === 0) {
      return `
        <div class="no-issues">
          <div class="no-issues-icon">✓</div>
          <p>No issues detected!</p>
        </div>`;
    }

    return issues.map((issue, index) => this.generateIssueHtml(issue, index, artifacts?.get(issue.stableId))).join('\n');
  }

  /**
   * Generate HTML for a single issue.
   */
  private generateIssueHtml(issue: IssueReportItem, index: number, artifacts?: DiffArtifacts): string {
    const blockerClass = issue.isBlocker ? 'blocker' : '';
    const blockerBadge = issue.isBlocker ? '<span class="badge blocker">BLOCKER</span>' : '';
    const statusBadge = issue.extendedStatus ? `<span class="badge status">${issue.extendedStatus}</span>` : '';

    const detailsHtml = this.generateIssueDetails(issue);
    const diffViewerHtml = artifacts ? this.generateDiffViewer(artifacts) : '';

    return `
      <div class="issue-card ${blockerClass}"
           data-severity="${issue.severity}"
           data-category="${issue.category}"
           data-blocker="${issue.isBlocker}"
           data-status="${issue.extendedStatus || ''}">
        <div class="issue-header">
          <div class="issue-title">
            <div class="issue-message">${index + 1}. ${this.escapeHtml(issue.message)}</div>
            <div class="issue-meta">
              <span>${issue.ruleId} (${issue.checkerName})</span>
              <span>${issue.category}</span>
              ${issue.url ? `<span>${this.escapeHtml(new URL(issue.url).pathname)}</span>` : ''}
            </div>
          </div>
          <div class="issue-badges">
            <span class="badge severity-${issue.severity}">${issue.severity}</span>
            ${blockerBadge}
            ${statusBadge}
          </div>
        </div>
        <div class="issue-details">
          ${detailsHtml}
          ${diffViewerHtml}
        </div>
      </div>`;
  }

  /**
   * Generate detail grid for an issue.
   */
  private generateIssueDetails(issue: IssueReportItem): string {
    const details: string[] = [];

    if (issue.selector) {
      details.push(`
        <div class="detail-item">
          <div class="detail-label">Selector</div>
          <div class="detail-value"><code>${this.escapeHtml(issue.selector)}</code></div>
        </div>`);
    }

    if (issue.url) {
      details.push(`
        <div class="detail-item">
          <div class="detail-label">URL</div>
          <div class="detail-value">${this.escapeHtml(issue.url)}</div>
        </div>`);
    }

    if (issue.breakpoint) {
      details.push(`
        <div class="detail-item">
          <div class="detail-label">Breakpoint</div>
          <div class="detail-value">${issue.breakpoint}</div>
        </div>`);
    }

    if (issue.priorityScore !== undefined) {
      details.push(`
        <div class="detail-item">
          <div class="detail-label">Priority Score</div>
          <div class="detail-value">${issue.priorityScore.toFixed(1)}</div>
        </div>`);
    }

    if (issue.help) {
      details.push(`
        <div class="detail-item">
          <div class="detail-label">How to Fix</div>
          <div class="detail-value">${this.escapeHtml(issue.help)}</div>
        </div>`);
    }

    return `<div class="detail-grid">${details.join('')}</div>`;
  }

  /**
   * Generate diff viewer HTML for an issue with artifacts.
   */
  private generateDiffViewer(artifacts: DiffArtifacts): string {
    const tabs: string[] = [];
    const contents: string[] = [];

    // Helper to get image source
    const getImageSrc = (base64?: string, path?: string) => {
      if (base64) return `data:image/png;base64,${base64}`;
      if (path) return this.config.artifactBasePath + path;
      return '';
    };

    const beforeSrc = getImageSrc(artifacts.beforeBase64, artifacts.beforePath);
    const afterSrc = getImageSrc(artifacts.afterBase64, artifacts.afterPath);
    const diffSrc = getImageSrc(artifacts.diffBase64, artifacts.diffPath);

    // Only generate viewer if we have images
    if (!beforeSrc && !afterSrc && !diffSrc) {
      return '';
    }

    let isFirst = true;

    // Slider view (if both before and after available)
    if (beforeSrc && afterSrc) {
      tabs.push(`<button class="diff-tab ${isFirst ? 'active' : ''}" data-view="slider">Slider</button>`);
      contents.push(`
        <div class="diff-content diff-slider" data-view="slider" style="${isFirst ? '' : 'display:none'}">
          <img class="diff-image diff-slider-after" src="${afterSrc}" alt="After">
          <div class="diff-slider-before">
            <img class="diff-image" src="${beforeSrc}" alt="Before">
          </div>
          <div class="diff-slider-handle"></div>
        </div>`);
      isFirst = false;
    }

    // Diff image view
    if (diffSrc) {
      tabs.push(`<button class="diff-tab ${isFirst ? 'active' : ''}" data-view="diff">Diff</button>`);
      contents.push(`
        <div class="diff-content" data-view="diff" style="${isFirst ? '' : 'display:none'}">
          <img class="diff-image" src="${diffSrc}" alt="Diff">
        </div>`);
      isFirst = false;
    }

    // Before view
    if (beforeSrc) {
      tabs.push(`<button class="diff-tab ${isFirst ? 'active' : ''}" data-view="before">Before</button>`);
      contents.push(`
        <div class="diff-content" data-view="before" style="${isFirst ? '' : 'display:none'}">
          <img class="diff-image" src="${beforeSrc}" alt="Before">
        </div>`);
      isFirst = false;
    }

    // After view
    if (afterSrc) {
      tabs.push(`<button class="diff-tab ${isFirst ? 'active' : ''}" data-view="after">After</button>`);
      contents.push(`
        <div class="diff-content" data-view="after" style="${isFirst ? '' : 'display:none'}">
          <img class="diff-image" src="${afterSrc}" alt="After">
        </div>`);
    }

    return `
      <div class="diff-viewer">
        <div class="diff-tabs">${tabs.join('')}</div>
        ${contents.join('')}
      </div>`;
  }

  /**
   * Get unique categories from issues.
   */
  private getUniqueCategories(issues: IssueReportItem[]): string[] {
    const categories = new Set(issues.map(i => i.category));
    return [...categories].sort();
  }

  /**
   * Escape HTML special characters.
   */
  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Write report to file.
   */
  private writeReport(html: string): string {
    // Ensure output directory exists
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Build file path
    const reportPath = path.join(outputDir, this.config.filename);

    // Write file
    fs.writeFileSync(reportPath, html, 'utf-8');

    // Return relative path for CI stability
    return path.relative(process.cwd(), reportPath);
  }

  /**
   * Get the configured output directory.
   */
  getOutputDir(): string {
    return this.config.outputDir;
  }

  /**
   * Get the configured filename.
   */
  getFilename(): string {
    return this.config.filename;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create an HTML reporter with default configuration.
 */
export function createHtmlReporter(config?: HtmlReporterConfig): HtmlReporter {
  return new HtmlReporter(config);
}

/**
 * Generate an HTML report in one call.
 */
export function generateHtmlReport(
  report: ReviewReport,
  artifacts?: Map<string, DiffArtifacts>,
  config?: HtmlReporterConfig
): HtmlReportResult {
  const reporter = createHtmlReporter(config);
  return reporter.generate(report, artifacts);
}

/**
 * Read an image file and convert to base64.
 */
export function imageToBase64(imagePath: string): string {
  const buffer = fs.readFileSync(imagePath);
  return buffer.toString('base64');
}

/**
 * Create DiffArtifacts from file paths, optionally embedding as base64.
 */
export function createDiffArtifacts(
  paths: { beforePath?: string; afterPath?: string; diffPath?: string },
  embed: boolean = false
): DiffArtifacts {
  const artifacts: DiffArtifacts = { ...paths };

  if (embed) {
    if (paths.beforePath && fs.existsSync(paths.beforePath)) {
      artifacts.beforeBase64 = imageToBase64(paths.beforePath);
    }
    if (paths.afterPath && fs.existsSync(paths.afterPath)) {
      artifacts.afterBase64 = imageToBase64(paths.afterPath);
    }
    if (paths.diffPath && fs.existsSync(paths.diffPath)) {
      artifacts.diffBase64 = imageToBase64(paths.diffPath);
    }
  }

  return artifacts;
}
