/**
 * DesignForge Copy Analysis Report Generator
 *
 * Generates comprehensive reports from the copy analysis track,
 * including executive summaries, page-by-page analysis, and
 * actionable recommendations.
 *
 * @module designforge/lib/reports/copy-reporter
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  PageCopyAnalysisOutput,
  SiteMessagingSynthesisOutput,
  PageCopyRecommendationsOutput,
  CopywritingProposalOutput,
} from '../types/copywriting';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Default output directory for copy analysis reports.
 */
export const COPY_REPORT_OUTPUT_DIR = 'designforge/qa';

/**
 * Default copy report filename.
 */
export const COPY_REPORT_FILENAME = 'copy-analysis-report.md';

/**
 * Configuration for the Copy Reporter.
 */
export interface CopyReporterConfig {
  /** Output directory for reports (default: designforge/qa) */
  outputDir?: string;
  /** Report filename (default: copy-analysis-report.md) */
  filename?: string;
  /** Include page-level details (default: true) */
  includePageDetails?: boolean;
  /** Include full recommendations (default: true) */
  includeRecommendations?: boolean;
  /** Maximum size in characters (default: 60000 for GitHub) */
  maxSize?: number;
  /** Brand name for personalization */
  brandName?: string;
  /** Sequence prefix to prepend to filename (e.g., "02. ") */
  sequencePrefix?: string;
}

/**
 * Input for copy analysis report generation.
 */
export interface CopyAnalysisReportInput {
  /** Base URL of the site */
  baseUrl: string;
  /** Timestamp of analysis */
  timestamp: string;
  /** Phase 1C: Page copy analyses */
  pageCopyAnalyses?: PageCopyAnalysisOutput[];
  /** Phase 2C: Site messaging synthesis */
  siteMessaging?: SiteMessagingSynthesisOutput;
  /** Phase 3C: Copy recommendations */
  copyRecommendations?: PageCopyRecommendationsOutput[];
  /** Phase 4C: Copywriting proposal */
  proposal?: CopywritingProposalOutput;
}

/**
 * Result of generating a copy analysis report.
 */
export interface CopyReportResult {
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
// Copy Reporter Class
// =============================================================================

/**
 * Copy analysis report generator.
 */
export class CopyReporter {
  private config: Required<CopyReporterConfig>;

  constructor(config: CopyReporterConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? COPY_REPORT_OUTPUT_DIR,
      filename: config.filename ?? COPY_REPORT_FILENAME,
      includePageDetails: config.includePageDetails ?? true,
      includeRecommendations: config.includeRecommendations ?? true,
      maxSize: config.maxSize ?? 60000,
      brandName: config.brandName ?? '',
      sequencePrefix: config.sequencePrefix ?? '',
    };
  }

  /**
   * Generate a comprehensive copy analysis report.
   */
  generate(input: CopyAnalysisReportInput): CopyReportResult {
    const errors: string[] = [];

    try {
      const sections: string[] = [];

      // Header
      sections.push(this.renderHeader(input));

      // Executive Summary (from proposal if available)
      if (input.proposal) {
        sections.push(this.renderExecutiveSummary(input.proposal));
      }

      // Overall Scores
      sections.push(this.renderScoresSummary(input));

      // Messaging Framework (from proposal)
      if (input.proposal?.messagingFramework) {
        sections.push(this.renderMessagingFramework(input.proposal.messagingFramework));
      }

      // Site Messaging Issues (from Phase 2C)
      if (input.siteMessaging) {
        sections.push(this.renderSiteMessagingIssues(input.siteMessaging));
      }

      // Page Summaries
      if (this.config.includePageDetails && input.pageCopyAnalyses?.length) {
        sections.push(this.renderPageSummaries(input));
      }

      // Top Recommendations (from Phase 3C)
      if (this.config.includeRecommendations && input.copyRecommendations?.length) {
        sections.push(this.renderTopRecommendations(input.copyRecommendations));
      }

      // Implementation Phases (from proposal)
      if (input.proposal?.implementationPhases?.length) {
        sections.push(this.renderImplementationPhases(input.proposal));
      }

      // Footer
      sections.push(this.renderFooter(input));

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
      errors.push(`Failed to generate copy analysis report: ${errorMessage}`);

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
  private renderHeader(input: CopyAnalysisReportInput): string {
    const brandLabel = this.config.brandName || new URL(input.baseUrl).hostname;
    const pageCount = input.pageCopyAnalyses?.length ?? 0;
    const avgScore = this.calculateAverageScore(input.pageCopyAnalyses);

    const statusEmoji = avgScore >= 70 ? '🟢' : avgScore >= 50 ? '🟡' : '🔴';

    const lines = [
      `# ${statusEmoji} Copy Analysis Report: ${brandLabel}`,
      '',
      `**Site:** ${input.baseUrl}`,
      `**Pages Analyzed:** ${pageCount}`,
      `**Average Copy Score:** ${avgScore}/100`,
      `**Generated:** ${input.timestamp}`,
    ];

    return lines.join('\n');
  }

  /**
   * Render executive summary from proposal.
   */
  private renderExecutiveSummary(proposal: CopywritingProposalOutput): string {
    const lines = [
      '## Executive Summary',
      '',
      proposal.executiveSummary,
    ];

    return lines.join('\n');
  }

  /**
   * Render scores summary.
   */
  private renderScoresSummary(input: CopyAnalysisReportInput): string {
    const currentScore = input.proposal?.currentState?.overallMessagingScore
      ?? this.calculateAverageScore(input.pageCopyAnalyses);
    const projectedScore = input.proposal?.projectedState?.overallMessagingScore ?? currentScore;

    const lines = [
      '## Scores Overview',
      '',
      '| Metric | Score |',
      '|--------|-------|',
      `| Current Average | **${currentScore}**/100 |`,
      `| Projected After Implementation | **${projectedScore}**/100 |`,
      `| Potential Improvement | **+${projectedScore - currentScore}** points |`,
    ];

    // Add page scores if available
    if (input.proposal?.currentState?.pageScores?.length) {
      lines.push('', '### Page Scores', '');
      lines.push('| Page | Current | Projected | Change |');
      lines.push('|------|---------|-----------|--------|');

      const projectedMap = new Map(
        (input.proposal.projectedState?.pageScores ?? []).map(p => [p.page, p.score])
      );

      for (const { page, score } of input.proposal.currentState.pageScores) {
        const projected = projectedMap.get(page) ?? score;
        const change = projected - score;
        const changeStr = change > 0 ? `+${change}` : `${change}`;
        lines.push(`| ${page} | ${score} | ${projected} | ${changeStr} |`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Render messaging framework.
   */
  private renderMessagingFramework(framework: CopywritingProposalOutput['messagingFramework']): string {
    const lines = [
      '## Messaging Framework',
      '',
      `### Tagline`,
      `> "${framework.tagline}"`,
      '',
      `### Value Proposition`,
      framework.valueProposition,
      '',
    ];

    if (framework.keyBenefits?.length) {
      lines.push('### Key Benefits');
      for (const benefit of framework.keyBenefits) {
        lines.push(`- ${benefit}`);
      }
      lines.push('');
    }

    if (framework.proofPoints?.length) {
      lines.push('### Proof Points');
      for (const proof of framework.proofPoints) {
        lines.push(`- ${proof}`);
      }
      lines.push('');
    }

    if (framework.brandVoice) {
      lines.push('### Brand Voice', '');
      lines.push(`**Tone:** ${framework.brandVoice.tone}`, '');

      if (framework.brandVoice.personality?.length) {
        lines.push(`**Personality Traits:** ${framework.brandVoice.personality.join(', ')}`, '');
      }

      if (framework.brandVoice.doSay?.length) {
        lines.push('**Do Say:**');
        for (const word of framework.brandVoice.doSay) {
          lines.push(`- "${word}"`);
        }
        lines.push('');
      }

      if (framework.brandVoice.dontSay?.length) {
        lines.push('**Don\'t Say:**');
        for (const word of framework.brandVoice.dontSay) {
          lines.push(`- ~~"${word}"~~`);
        }
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /**
   * Render site messaging issues from Phase 2C.
   */
  private renderSiteMessagingIssues(siteMessaging: SiteMessagingSynthesisOutput): string {
    const lines = [
      '## Site-Wide Messaging Issues',
      '',
    ];

    // Core message consistency
    if (siteMessaging.coreMessage) {
      lines.push(`### Core Message Consistency: ${siteMessaging.coreMessage.consistency}`);
      if (siteMessaging.coreMessage.coreMessage) {
        lines.push(`> "${siteMessaging.coreMessage.coreMessage}"`);
      }
      if (siteMessaging.coreMessage.issues?.length) {
        lines.push('', '**Issues:**');
        for (const issue of siteMessaging.coreMessage.issues) {
          lines.push(`- ${issue}`);
        }
      }
      lines.push('');
    }

    // Top gaps
    if (siteMessaging.topGaps?.length) {
      lines.push('### Strategic Gaps');
      for (const gap of siteMessaging.topGaps) {
        lines.push(`- **${gap.impact.toUpperCase()}**: ${gap.gap}`);
        if (gap.suggestion) {
          lines.push(`  - *Suggestion:* ${gap.suggestion}`);
        }
      }
      lines.push('');
    }

    // Consistency issues
    if (siteMessaging.consistency?.issues?.length) {
      lines.push('### Consistency Issues');
      for (const issue of siteMessaging.consistency.issues) {
        lines.push(`- ${issue}`);
      }
      lines.push('');
    }

    // Tone variations
    if (siteMessaging.consistency?.toneVariations?.length) {
      lines.push('### Tone Variations');
      for (const variation of siteMessaging.consistency.toneVariations) {
        lines.push(`- **Pages:** ${variation.pages.join(', ')}`);
        lines.push(`  - **Tones:** ${variation.tones.join(', ')}`);
        lines.push(`  - **Issue:** ${variation.issue}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Render page summaries table.
   */
  private renderPageSummaries(input: CopyAnalysisReportInput): string {
    if (!input.pageCopyAnalyses?.length) {
      return '';
    }

    const lines = [
      '## Page Analysis Summary',
      '',
      '| Page | Score | Headlines | CTAs | Issues |',
      '|------|-------|-----------|------|--------|',
    ];

    for (const page of input.pageCopyAnalyses) {
      const score = page.copyScore ?? 0;
      const headlines = (page.headlineAnalysis?.supporting?.length ?? 0) + (page.headlineAnalysis?.primary ? 1 : 0);
      const ctas = page.ctaAnalysis?.ctas?.length ?? 0;
      const issues = page.topIssues?.length ?? 0;

      const scoreEmoji = score >= 70 ? '🟢' : score >= 50 ? '🟡' : '🔴';

      lines.push(
        `| ${page.url} | ${scoreEmoji} ${score} | ${headlines} | ${ctas} | ${issues} |`
      );
    }

    return lines.join('\n');
  }

  /**
   * Render top recommendations.
   */
  private renderTopRecommendations(recommendations: PageCopyRecommendationsOutput[]): string {
    const lines = [
      '## Top Recommendations',
      '',
    ];

    // Collect all P0 prioritized tasks
    const p0Tasks: Array<{
      page: string;
      type: string;
      task: string;
      impact: string;
    }> = [];

    for (const pageRec of recommendations) {
      for (const task of pageRec.prioritizedTasks ?? []) {
        if (task.priority === 'P0') {
          p0Tasks.push({
            page: pageRec.url,
            type: task.type,
            task: task.task,
            impact: task.impact,
          });
        }
      }
    }

    if (p0Tasks.length === 0) {
      // Fall back to showing high-impact rewrites
      lines.push('### High-Impact Changes', '');
      lines.push('| Page | Type | Change | Impact |');
      lines.push('|------|------|--------|--------|');

      let count = 0;
      for (const pageRec of recommendations) {
        for (const headline of pageRec.headlineRewrites ?? []) {
          if (headline.impact === 'high' && count < 10) {
            const truncatedCurrent = headline.current.length > 30
              ? headline.current.slice(0, 27) + '...'
              : headline.current;
            lines.push(
              `| ${pageRec.url} | Headline | "${truncatedCurrent}" | ${headline.impact} |`
            );
            count++;
          }
        }
        for (const cta of pageRec.ctaRewrites ?? []) {
          if (cta.impact === 'high' && count < 10) {
            lines.push(
              `| ${pageRec.url} | CTA | "${cta.current}" -> "${cta.proposed}" | ${cta.impact} |`
            );
            count++;
          }
        }
      }

      if (count === 0) {
        lines.splice(2); // Remove table headers
        lines.push('No high-impact recommendations identified.');
      }

      return lines.join('\n');
    }

    lines.push('### Critical Changes (P0)', '');
    lines.push('| Page | Type | Task | Impact |');
    lines.push('|------|------|------|--------|');

    for (const task of p0Tasks.slice(0, 15)) {
      const truncatedTask = task.task.length > 50
        ? task.task.slice(0, 47) + '...'
        : task.task;

      lines.push(
        `| ${task.page} | ${task.type} | ${truncatedTask} | ${task.impact} |`
      );
    }

    if (p0Tasks.length > 15) {
      lines.push('', `*...and ${p0Tasks.length - 15} more P0 tasks*`);
    }

    return lines.join('\n');
  }

  /**
   * Render implementation phases.
   */
  private renderImplementationPhases(proposal: CopywritingProposalOutput): string {
    if (!proposal.implementationPhases?.length) {
      return '';
    }

    const lines = [
      '## Implementation Roadmap',
      '',
    ];

    for (const phase of proposal.implementationPhases) {
      lines.push(`### Phase ${phase.phase}: ${phase.name}`);
      lines.push(`**Duration:** ${phase.duration}`, '');

      if (phase.tasks?.length) {
        lines.push('| Task | Page | Effort | Impact |');
        lines.push('|------|------|--------|--------|');

        for (const task of phase.tasks.slice(0, 10)) {
          lines.push(
            `| ${task.task} | ${task.page} | ${task.effort} | ${task.impact} |`
          );
        }

        if (phase.tasks.length > 10) {
          lines.push(`| ... | | | |`);
          lines.push(`| *+${phase.tasks.length - 10} more tasks* | | | |`);
        }
      }

      if (phase.successMetrics?.length) {
        lines.push('', '**Success Metrics:**');
        for (const metric of phase.successMetrics) {
          lines.push(`- ${metric}`);
        }
      }

      lines.push('');
    }

    // Total effort summary
    if (proposal.totalEffort) {
      lines.push('### Total Effort');
      lines.push(`- **Days:** ${proposal.totalEffort.days}`);
      lines.push(`- **Phases:** ${proposal.totalEffort.phases}`);
      lines.push(`- **Tasks:** ${proposal.totalEffort.tasks}`);
    }

    return lines.join('\n');
  }

  /**
   * Render the report footer.
   */
  private renderFooter(input: CopyAnalysisReportInput): string {
    return [
      '---',
      '',
      `*Copy Analysis Report generated by DesignForge at ${input.timestamp}*`,
    ].join('\n');
  }

  /**
   * Calculate average copy score from page analyses.
   */
  private calculateAverageScore(analyses?: PageCopyAnalysisOutput[]): number {
    if (!analyses?.length) return 0;

    const scores = analyses
      .map(a => a.copyScore)
      .filter((s): s is number => s !== undefined && s !== null);

    if (scores.length === 0) return 0;

    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  /**
   * Truncate content to fit within size limit.
   */
  private truncateContent(content: string, maxSize: number): string {
    const truncationNote = '\n\n---\n\n*Report truncated due to size limits. See detailed phase reports for full information.*';
    const targetSize = maxSize - truncationNote.length;

    let breakPoint = content.lastIndexOf('\n## ', targetSize);
    if (breakPoint === -1 || breakPoint < targetSize / 2) {
      breakPoint = content.lastIndexOf('\n\n', targetSize);
    }
    if (breakPoint === -1) {
      breakPoint = targetSize;
    }

    return content.slice(0, breakPoint) + truncationNote;
  }

  /**
   * Write report to file.
   */
  private writeReport(content: string): string {
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const filename = this.config.sequencePrefix
      ? `${this.config.sequencePrefix}${this.config.filename}`
      : this.config.filename;

    const reportPath = path.join(outputDir, filename);
    fs.writeFileSync(reportPath, content, 'utf-8');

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
 * Create a Copy reporter with default configuration.
 */
export function createCopyReporter(config?: CopyReporterConfig): CopyReporter {
  return new CopyReporter(config);
}

/**
 * Generate a copy analysis report in one call.
 */
export function generateCopyAnalysisReport(
  input: CopyAnalysisReportInput,
  config?: CopyReporterConfig
): CopyReportResult {
  const reporter = createCopyReporter(config);
  return reporter.generate(input);
}

/**
 * Generate a concise PR comment for copy analysis (under 65k chars).
 */
export function generateCopyPRComment(
  input: CopyAnalysisReportInput,
  config?: Partial<CopyReporterConfig>
): CopyReportResult {
  const reporter = createCopyReporter({
    ...config,
    filename: 'copy-pr-comment.md',
    maxSize: 60000,
    includePageDetails: false,
    includeRecommendations: true,
  });
  return reporter.generate(input);
}

/**
 * Generate executive summary only (for quick review).
 */
export function generateCopyExecutiveSummary(
  input: CopyAnalysisReportInput,
  config?: Partial<CopyReporterConfig>
): CopyReportResult {
  const reporter = createCopyReporter({
    ...config,
    filename: 'copy-executive-summary.md',
    maxSize: 10000,
    includePageDetails: false,
    includeRecommendations: false,
  });
  return reporter.generate(input);
}
