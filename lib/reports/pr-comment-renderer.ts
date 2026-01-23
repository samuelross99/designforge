/**
 * DesignForge PR Comment Renderer
 *
 * Generates GitHub-safe markdown (<65k chars) for PR comments with
 * compact summary, top issues, and artifact links.
 *
 * @module designforge/lib/reports/pr-comment-renderer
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
 * Output directory for PR comments.
 */
export const PR_COMMENT_OUTPUT_DIR = 'designforge/qa';

/**
 * Default PR comment filename.
 */
export const PR_COMMENT_FILENAME = 'pr-comment.md';

/**
 * GitHub's comment size limit (65,535 chars).
 * We target 60k to leave buffer.
 */
export const GITHUB_COMMENT_LIMIT = 60000;

/**
 * Default number of top issues to show.
 */
export const DEFAULT_TOP_ISSUES = 10;

/**
 * Configuration for the PR comment renderer.
 */
export interface PRCommentConfig {
  /** Output directory for PR comment (default: designforge/qa) */
  outputDir?: string;
  /** Output filename (default: pr-comment.md) */
  filename?: string;
  /** Maximum number of top issues to include (default: 10) */
  maxTopIssues?: number;
  /** Maximum output size in characters (default: 60000) */
  maxSize?: number;
  /** Path to HTML report for linking */
  htmlReportUrl?: string;
  /** Path to JSON report for linking */
  jsonReportUrl?: string;
  /** Whether to include artifact summary (default: true) */
  includeArtifactSummary?: boolean;
  /** Custom footer text */
  footerText?: string;
}

/**
 * Result of rendering a PR comment.
 */
export interface PRCommentResult {
  /** Whether rendering succeeded */
  success: boolean;
  /** Path to the generated comment file */
  outputPath: string;
  /** The generated markdown content */
  content: string;
  /** Size in characters */
  sizeChars: number;
  /** Whether content was truncated to fit limit */
  wasTruncated: boolean;
  /** Any errors encountered */
  errors: string[];
}

// =============================================================================
// Severity Configuration
// =============================================================================

const SEVERITY_CONFIG: Record<string, { emoji: string; order: number }> = {
  critical: { emoji: '🔴', order: 5 },
  high: { emoji: '🟠', order: 4 },
  medium: { emoji: '🟡', order: 3 },
  low: { emoji: '🔵', order: 2 },
  info: { emoji: '⚪', order: 1 },
};

// =============================================================================
// PR Comment Renderer Class
// =============================================================================

/**
 * Renders PR comments with consistent, deterministic output.
 */
export class PRCommentRenderer {
  private config: Required<PRCommentConfig>;

  constructor(config: PRCommentConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? PR_COMMENT_OUTPUT_DIR,
      filename: config.filename ?? PR_COMMENT_FILENAME,
      maxTopIssues: config.maxTopIssues ?? DEFAULT_TOP_ISSUES,
      maxSize: config.maxSize ?? GITHUB_COMMENT_LIMIT,
      htmlReportUrl: config.htmlReportUrl ?? '',
      jsonReportUrl: config.jsonReportUrl ?? '',
      includeArtifactSummary: config.includeArtifactSummary ?? true,
      footerText: config.footerText ?? '',
    };
  }

  /**
   * Render a PR comment from a ReviewReport.
   * Output is deterministic - same input always produces same output.
   */
  render(report: ReviewReport): PRCommentResult {
    const errors: string[] = [];

    try {
      const sections: string[] = [];

      // Header with status
      sections.push(this.renderHeader(report.summary, report.metadata));

      // Quick stats
      sections.push(this.renderQuickStats(report.summary));

      // Severity breakdown (compact)
      sections.push(this.renderSeverityBar(report.summary));

      // Gate result
      sections.push(this.renderGateStatus(report.summary));

      // Top issues
      const topIssues = this.getTopIssues(report.issues);
      if (topIssues.length > 0) {
        sections.push(this.renderTopIssues(topIssues));
      }

      // Artifact summary
      if (this.config.includeArtifactSummary && report.artifacts) {
        sections.push(this.renderArtifactSummary(report.artifacts));
      }

      // Report links
      const links = this.renderReportLinks();
      if (links) {
        sections.push(links);
      }

      // Footer
      sections.push(this.renderFooter(report.metadata));

      // Join sections
      let content = sections.filter(Boolean).join('\n\n');
      let wasTruncated = false;

      // Truncate if needed
      if (content.length > this.config.maxSize) {
        content = this.truncateContent(content);
        wasTruncated = true;
      }

      // Write to file
      const outputPath = this.writeComment(content);

      return {
        success: true,
        outputPath,
        content,
        sizeChars: content.length,
        wasTruncated,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(`PR comment rendering failed: ${errorMessage}`);

      return {
        success: false,
        outputPath: '',
        content: '',
        sizeChars: 0,
        wasTruncated: false,
        errors,
      };
    }
  }

  /**
   * Render header with gate status.
   */
  private renderHeader(summary: ReportSummary, metadata: RunMetadata): string {
    const statusEmoji = summary.gatePassed ? '✅' : '❌';
    const statusText = summary.gatePassed ? 'Quality Gate Passed' : 'Quality Gate Failed';

    const lines = [`## ${statusEmoji} DesignForge: ${statusText}`];

    // Add context line
    const context: string[] = [];
    if (metadata.git?.branch) {
      context.push(`\`${metadata.git.branch}\``);
    }
    if (metadata.git?.commit) {
      context.push(`\`${metadata.git.commit.slice(0, 7)}\``);
    }
    if (context.length > 0) {
      lines.push(`Branch: ${context.join(' @ ')}`);
    }

    return lines.join('\n');
  }

  /**
   * Render compact statistics line.
   */
  private renderQuickStats(summary: ReportSummary): string {
    const stats = [
      `**${summary.totalIssues}** issues`,
      `**${summary.blockers}** blockers`,
      `**${summary.pagesAnalyzed}** pages`,
    ];

    if (summary.regressions > 0) {
      stats.push(`**${summary.regressions}** regressions`);
    }
    if (summary.resolvedIssues > 0) {
      stats.push(`**${summary.resolvedIssues}** resolved`);
    }

    return stats.join(' | ');
  }

  /**
   * Render severity breakdown as compact bar.
   */
  private renderSeverityBar(summary: ReportSummary): string {
    const { bySeverity } = summary;
    const parts: string[] = [];

    if (bySeverity.critical > 0) {
      parts.push(`🔴 ${bySeverity.critical}`);
    }
    if (bySeverity.high > 0) {
      parts.push(`🟠 ${bySeverity.high}`);
    }
    if (bySeverity.medium > 0) {
      parts.push(`🟡 ${bySeverity.medium}`);
    }
    if (bySeverity.low > 0) {
      parts.push(`🔵 ${bySeverity.low}`);
    }
    if (bySeverity.info > 0) {
      parts.push(`⚪ ${bySeverity.info}`);
    }

    if (parts.length === 0) {
      return '';
    }

    return parts.join(' ');
  }

  /**
   * Render gate status with message.
   */
  private renderGateStatus(summary: ReportSummary): string {
    if (!summary.gateMessage) {
      return '';
    }
    return `> ${summary.gateMessage}`;
  }

  /**
   * Get top issues sorted by priority (deterministic).
   */
  private getTopIssues(issues: IssueReportItem[]): IssueReportItem[] {
    // Deterministic sort: blockers first, then severity, then rule ID for stability
    const sorted = [...issues].sort((a, b) => {
      // Blockers first
      if (a.isBlocker && !b.isBlocker) return -1;
      if (!a.isBlocker && b.isBlocker) return 1;

      // Then by priority score (if available)
      if (a.priorityScore !== undefined && b.priorityScore !== undefined) {
        if (a.priorityScore !== b.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
      }

      // Then by severity
      const aSeverity = SEVERITY_CONFIG[a.severity]?.order ?? 0;
      const bSeverity = SEVERITY_CONFIG[b.severity]?.order ?? 0;
      if (aSeverity !== bSeverity) {
        return bSeverity - aSeverity;
      }

      // Finally by stableId for determinism
      return (a.stableId ?? '').localeCompare(b.stableId ?? '');
    });

    return sorted.slice(0, this.config.maxTopIssues);
  }

  /**
   * Render top issues section.
   */
  private renderTopIssues(issues: IssueReportItem[]): string {
    const lines = ['### Top Issues', ''];

    for (const issue of issues) {
      const emoji = SEVERITY_CONFIG[issue.severity]?.emoji ?? '⚪';
      const blocker = issue.isBlocker ? ' **[BLOCKER]**' : '';
      const rule = `\`${issue.ruleId}\``;

      // Compact format: emoji message [blocker] - rule
      lines.push(`- ${emoji} ${issue.message}${blocker} - ${rule}`);

      // Add help text if available (indented)
      if (issue.help) {
        lines.push(`  > ${issue.help}`);
      }
    }

    const remaining = issues.length > this.config.maxTopIssues
      ? issues.length - this.config.maxTopIssues
      : 0;

    if (remaining > 0) {
      lines.push('', `*...and ${remaining} more issues*`);
    }

    return lines.join('\n');
  }

  /**
   * Render artifact summary.
   */
  private renderArtifactSummary(artifacts: { artifacts: Array<{ type: string }>; totalSizeBytes?: number }): string {
    if (!artifacts.artifacts || artifacts.artifacts.length === 0) {
      return '';
    }

    const typeCount = artifacts.artifacts.reduce((acc, a) => {
      acc[a.type] = (acc[a.type] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const typeParts = Object.entries(typeCount)
      .sort((a, b) => a[0].localeCompare(b[0])) // Deterministic order
      .map(([type, count]) => `${count} ${type}`)
      .join(', ');

    const size = artifacts.totalSizeBytes
      ? ` (${this.formatBytes(artifacts.totalSizeBytes)})`
      : '';

    return `**Artifacts:** ${typeParts}${size}`;
  }

  /**
   * Render links to full reports.
   */
  private renderReportLinks(): string {
    const links: string[] = [];

    if (this.config.htmlReportUrl) {
      links.push(`[HTML Report](${this.config.htmlReportUrl})`);
    }
    if (this.config.jsonReportUrl) {
      links.push(`[JSON Report](${this.config.jsonReportUrl})`);
    }

    if (links.length === 0) {
      return '';
    }

    return `**Full Reports:** ${links.join(' | ')}`;
  }

  /**
   * Render footer.
   */
  private renderFooter(metadata: RunMetadata): string {
    const parts: string[] = ['---', ''];

    if (this.config.footerText) {
      parts.push(this.config.footerText);
    } else {
      const time = metadata.durationMs
        ? ` in ${Math.round(metadata.durationMs / 1000)}s`
        : '';
      parts.push(`*Generated by DesignForge${time}*`);
    }

    return parts.join('\n');
  }

  /**
   * Truncate content to fit within size limit.
   */
  private truncateContent(content: string): string {
    const truncationNote = '\n\n---\n*Truncated. See full HTML/JSON reports for details.*';
    const targetSize = this.config.maxSize - truncationNote.length;

    // Find last section break before limit
    let breakPoint = content.lastIndexOf('\n### ', targetSize);
    if (breakPoint === -1 || breakPoint < targetSize / 2) {
      breakPoint = content.lastIndexOf('\n\n', targetSize);
    }
    if (breakPoint === -1) {
      breakPoint = targetSize;
    }

    return content.slice(0, breakPoint) + truncationNote;
  }

  /**
   * Format bytes to human-readable string.
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  }

  /**
   * Write comment to file.
   */
  private writeComment(content: string): string {
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const outputPath = path.join(outputDir, this.config.filename);
    fs.writeFileSync(outputPath, content, 'utf-8');

    return path.relative(process.cwd(), outputPath);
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

  /**
   * Get the configured max size.
   */
  getMaxSize(): number {
    return this.config.maxSize;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a PR comment renderer with configuration.
 */
export function createPRCommentRenderer(config?: PRCommentConfig): PRCommentRenderer {
  return new PRCommentRenderer(config);
}

/**
 * Render a PR comment in one call.
 */
export function renderPRComment(
  report: ReviewReport,
  config?: PRCommentConfig
): PRCommentResult {
  const renderer = createPRCommentRenderer(config);
  return renderer.render(report);
}

/**
 * Check if content fits within GitHub comment limit.
 */
export function fitsInGitHubComment(content: string): boolean {
  return content.length <= GITHUB_COMMENT_LIMIT;
}

/**
 * Get remaining character budget for a given content.
 */
export function getRemainingBudget(content: string, limit: number = GITHUB_COMMENT_LIMIT): number {
  return Math.max(0, limit - content.length);
}
