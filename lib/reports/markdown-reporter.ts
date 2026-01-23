/**
 * DesignForge Markdown Report Generator
 *
 * Outputs human-readable markdown reports optimized for GitHub rendering.
 * Includes summary tables, top issues sorted by priority, and artifact links.
 *
 * @module designforge/lib/reports/markdown-reporter
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  type ReviewReport,
  type IssueReportItem,
  type ReportSummary,
  type RunMetadata,
  type ArtifactManifest,
} from '../types/reports';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Default output directory for markdown reports.
 */
export const MARKDOWN_OUTPUT_DIR = 'designforge/qa';

/**
 * Default markdown report filename.
 */
export const MARKDOWN_REPORT_FILENAME = 'design-review-report.md';

/**
 * GitHub's recommended maximum comment size (just under 65k).
 */
export const GITHUB_MAX_SIZE = 60000;

/**
 * Configuration for the Markdown reporter.
 */
export interface MarkdownReporterConfig {
  /** Output directory for reports (default: designforge/qa) */
  outputDir?: string;
  /** Report filename (default: design-review-report.md) */
  filename?: string;
  /** Maximum number of top issues to show (default: 20) */
  maxTopIssues?: number;
  /** Include artifact links (default: true) */
  includeArtifacts?: boolean;
  /** Include page-level analysis (default: true) */
  includePages?: boolean;
  /** Maximum size in characters (default: 60000 for GitHub) */
  maxSize?: number;
  /** Link to HTML report if available */
  htmlReportPath?: string;
  /** Link to JSON report if available */
  jsonReportPath?: string;
  /** Sequence prefix to prepend to filename (e.g., "01. ") */
  sequencePrefix?: string;
}

/**
 * Result of generating a markdown report.
 */
export interface MarkdownReportResult {
  /** Whether generation succeeded */
  success: boolean;
  /** Path to the generated report */
  reportPath: string;
  /** The generated markdown content */
  content: string;
  /** Size in characters */
  sizeChars: number;
  /** Whether content was truncated */
  wasTruncated: boolean;
  /** Any errors encountered */
  errors: string[];
}

// =============================================================================
// Markdown Reporter Class
// =============================================================================

/**
 * Markdown report generator.
 */
export class MarkdownReporter {
  private config: Required<MarkdownReporterConfig>;

  constructor(config: MarkdownReporterConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? MARKDOWN_OUTPUT_DIR,
      filename: config.filename ?? MARKDOWN_REPORT_FILENAME,
      maxTopIssues: config.maxTopIssues ?? 20,
      includeArtifacts: config.includeArtifacts ?? true,
      includePages: config.includePages ?? true,
      maxSize: config.maxSize ?? GITHUB_MAX_SIZE,
      htmlReportPath: config.htmlReportPath ?? '',
      jsonReportPath: config.jsonReportPath ?? '',
      sequencePrefix: config.sequencePrefix ?? '',
    };
  }

  /**
   * Generate a markdown report from a ReviewReport.
   */
  generate(report: ReviewReport): MarkdownReportResult {
    const errors: string[] = [];

    try {
      const sections: string[] = [];

      // Header
      sections.push(this.renderHeader(report.metadata, report.summary));

      // Summary table
      sections.push(this.renderSummaryTable(report.summary));

      // Severity breakdown
      sections.push(this.renderSeverityBreakdown(report.summary));

      // Gate result
      sections.push(this.renderGateResult(report.summary));

      // Top issues
      const topIssues = this.getTopIssues(report.issues);
      sections.push(this.renderTopIssues(topIssues));

      // Artifact links
      if (this.config.includeArtifacts && report.artifacts) {
        sections.push(this.renderArtifacts(report.artifacts));
      }

      // Report links
      sections.push(this.renderReportLinks());

      // Footer
      sections.push(this.renderFooter(report.metadata));

      // Join and check size
      let content = sections.filter(Boolean).join('\n\n');
      let wasTruncated = false;

      if (content.length > this.config.maxSize) {
        content = this.truncateContent(content, this.config.maxSize);
        wasTruncated = true;
      }

      // Write to file
      const reportPath = this.writeReport(content);

      return {
        success: true,
        reportPath,
        content,
        sizeChars: content.length,
        wasTruncated,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(`Failed to generate markdown report: ${errorMessage}`);

      return {
        success: false,
        reportPath: '',
        content: '',
        sizeChars: 0,
        wasTruncated: false,
        errors,
      };
    }
  }

  /**
   * Render the report header.
   */
  private renderHeader(metadata: RunMetadata, summary: ReportSummary): string {
    const statusEmoji = summary.gatePassed ? '✅' : '❌';
    const modeLabel = metadata.mode.charAt(0).toUpperCase() + metadata.mode.slice(1);

    const lines = [
      `# ${statusEmoji} DesignForge ${modeLabel} Report`,
      '',
      `**Environment:** ${metadata.environment}`,
    ];

    if (metadata.git?.branch) {
      lines.push(`**Branch:** \`${metadata.git.branch}\``);
    }
    if (metadata.git?.commit) {
      lines.push(`**Commit:** \`${metadata.git.commit.slice(0, 7)}\``);
    }
    if (metadata.durationMs) {
      const seconds = Math.round(metadata.durationMs / 1000);
      lines.push(`**Duration:** ${seconds}s`);
    }

    return lines.join('\n');
  }

  /**
   * Render the summary statistics table.
   */
  private renderSummaryTable(summary: ReportSummary): string {
    const lines = [
      '## Summary',
      '',
      '| Metric | Count |',
      '|--------|-------|',
      `| Total Issues | ${summary.totalIssues} |`,
      `| Blockers | ${summary.blockers} |`,
      `| Regressions | ${summary.regressions} |`,
      `| New Issues | ${summary.newIssues} |`,
      `| Resolved | ${summary.resolvedIssues} |`,
      `| Pages Analyzed | ${summary.pagesAnalyzed} |`,
    ];

    return lines.join('\n');
  }

  /**
   * Render the severity breakdown.
   */
  private renderSeverityBreakdown(summary: ReportSummary): string {
    const { bySeverity } = summary;

    const lines = [
      '### By Severity',
      '',
      '| Severity | Count |',
      '|----------|-------|',
      `| 🔴 Critical | ${bySeverity.critical} |`,
      `| 🟠 High | ${bySeverity.high} |`,
      `| 🟡 Medium | ${bySeverity.medium} |`,
      `| 🔵 Low | ${bySeverity.low} |`,
      `| ⚪ Info | ${bySeverity.info} |`,
    ];

    return lines.join('\n');
  }

  /**
   * Render the quality gate result.
   */
  private renderGateResult(summary: ReportSummary): string {
    const emoji = summary.gatePassed ? '✅' : '❌';
    const status = summary.gatePassed ? 'PASSED' : 'FAILED';

    const lines = [
      '## Quality Gate',
      '',
      `${emoji} **${status}**`,
    ];

    if (summary.gateMessage) {
      lines.push('', `> ${summary.gateMessage}`);
    }

    if (summary.aiGatingTriggered) {
      lines.push('', `*AI gating was triggered (${summary.aiDecisions ?? 0} decisions)*`);
    }

    return lines.join('\n');
  }

  /**
   * Get top issues sorted by priority.
   */
  private getTopIssues(issues: IssueReportItem[]): IssueReportItem[] {
    // Sort by priority score (descending) or severity if no score
    const severityOrder: Record<string, number> = {
      critical: 5,
      high: 4,
      medium: 3,
      low: 2,
      info: 1,
    };

    const sorted = [...issues].sort((a, b) => {
      // Blockers first
      if (a.isBlocker && !b.isBlocker) return -1;
      if (!a.isBlocker && b.isBlocker) return 1;

      // Then by priority score
      if (a.priorityScore !== undefined && b.priorityScore !== undefined) {
        return b.priorityScore - a.priorityScore;
      }

      // Fall back to severity
      const aSeverity = severityOrder[a.severity] ?? 0;
      const bSeverity = severityOrder[b.severity] ?? 0;
      return bSeverity - aSeverity;
    });

    return sorted.slice(0, this.config.maxTopIssues);
  }

  /**
   * Render the top issues section.
   */
  private renderTopIssues(issues: IssueReportItem[]): string {
    if (issues.length === 0) {
      return '## Top Issues\n\nNo issues detected.';
    }

    const lines = [
      '## Top Issues',
      '',
    ];

    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      const severityEmoji = this.getSeverityEmoji(issue.severity);
      const blockerBadge = issue.isBlocker ? ' **[BLOCKER]**' : '';
      const statusBadge = issue.extendedStatus ? ` \`${issue.extendedStatus}\`` : '';

      lines.push(`### ${i + 1}. ${severityEmoji} ${issue.message}${blockerBadge}${statusBadge}`);
      lines.push('');
      lines.push(`- **Rule:** \`${issue.ruleId}\` (${issue.checkerName})`);
      lines.push(`- **Category:** ${issue.category}`);

      if (issue.url) {
        lines.push(`- **URL:** ${issue.url}`);
      }
      if (issue.breakpoint) {
        lines.push(`- **Breakpoint:** ${issue.breakpoint}`);
      }
      if (issue.selector) {
        lines.push(`- **Selector:** \`${issue.selector}\``);
      }
      if (issue.priorityScore !== undefined) {
        lines.push(`- **Priority Score:** ${issue.priorityScore.toFixed(1)}`);
      }
      if (issue.help) {
        lines.push(`- **Fix:** ${issue.help}`);
      }

      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Get emoji for severity level.
   */
  private getSeverityEmoji(severity: string): string {
    const emojis: Record<string, string> = {
      critical: '🔴',
      high: '🟠',
      medium: '🟡',
      low: '🔵',
      info: '⚪',
    };
    return emojis[severity] ?? '⚪';
  }

  /**
   * Render artifact links section.
   */
  private renderArtifacts(artifacts: ArtifactManifest): string {
    const lines = [
      '## Artifacts',
      '',
      `**Total:** ${artifacts.artifacts.length} files (${this.formatBytes(artifacts.totalSizeBytes ?? 0)})`,
      '',
    ];

    // Group by type
    const byType = artifacts.countsByType ?? {};
    if (Object.keys(byType).length > 0) {
      lines.push('| Type | Count |');
      lines.push('|------|-------|');
      for (const [type, count] of Object.entries(byType)) {
        lines.push(`| ${type} | ${count} |`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Render links to other report formats.
   */
  private renderReportLinks(): string {
    const links: string[] = [];

    if (this.config.htmlReportPath) {
      links.push(`- [HTML Report](${this.config.htmlReportPath})`);
    }
    if (this.config.jsonReportPath) {
      links.push(`- [JSON Report](${this.config.jsonReportPath})`);
    }

    if (links.length === 0) {
      return '';
    }

    return ['## Other Formats', '', ...links].join('\n');
  }

  /**
   * Render the report footer.
   */
  private renderFooter(metadata: RunMetadata): string {
    const timestamp = metadata.completedAt;
    return [
      '---',
      '',
      `*Generated by DesignForge v${metadata.mode} at ${timestamp}*`,
    ].join('\n');
  }

  /**
   * Truncate content to fit within size limit.
   */
  private truncateContent(content: string, maxSize: number): string {
    const truncationNote = '\n\n---\n\n*Report truncated due to size limits. See HTML/JSON reports for full details.*';
    const targetSize = maxSize - truncationNote.length;

    // Find a good break point (end of a section)
    let breakPoint = content.lastIndexOf('\n## ', targetSize);
    if (breakPoint === -1 || breakPoint < targetSize / 2) {
      // Fall back to paragraph break
      breakPoint = content.lastIndexOf('\n\n', targetSize);
    }
    if (breakPoint === -1) {
      breakPoint = targetSize;
    }

    return content.slice(0, breakPoint) + truncationNote;
  }

  /**
   * Format bytes to human readable.
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  }

  /**
   * Write report to file.
   */
  private writeReport(content: string): string {
    // Ensure output directory exists
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Apply sequence prefix to filename if provided
    const filename = this.config.sequencePrefix
      ? `${this.config.sequencePrefix}${this.config.filename}`
      : this.config.filename;

    // Build file path
    const reportPath = path.join(outputDir, filename);

    // Write file
    fs.writeFileSync(reportPath, content, 'utf-8');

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
 * Create a Markdown reporter with default configuration.
 */
export function createMarkdownReporter(config?: MarkdownReporterConfig): MarkdownReporter {
  return new MarkdownReporter(config);
}

/**
 * Generate a Markdown report in one call.
 */
export function generateMarkdownReport(
  report: ReviewReport,
  config?: MarkdownReporterConfig
): MarkdownReportResult {
  const reporter = createMarkdownReporter(config);
  return reporter.generate(report);
}

/**
 * Generate a concise PR comment summary (under 65k chars).
 */
export function generatePRComment(
  report: ReviewReport,
  config?: Partial<MarkdownReporterConfig>
): MarkdownReportResult {
  const reporter = createMarkdownReporter({
    ...config,
    filename: 'pr-comment.md',
    maxTopIssues: 10,
    maxSize: GITHUB_MAX_SIZE,
    includeArtifacts: false,
    includePages: false,
  });
  return reporter.generate(report);
}
