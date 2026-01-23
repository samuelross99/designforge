/**
 * DesignForge JSON Report Generator
 *
 * Outputs a strict, versioned JSON report to the configured output directory.
 * Reports are schema-validated and include stable relative paths for CI artifacts.
 *
 * @module designforge/lib/reports/json-reporter
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import {
  REPORT_SCHEMA_VERSION,
  ReviewReportSchema,
  ReportSummarySchema,
  ArtifactManifestSchema,
  createRunMetadata,
  createEmptySeverityCounts,
  createEmptyStatusCounts,
  createArtifactManifest,
  type ReviewReport,
  type RunMetadata,
  type ReportSummary,
  type IssueReportItem,
  type PageAnalysis,
  type ArtifactFile,
  type ArtifactManifest,
  type SeverityCounts,
  type StatusCounts,
} from '../types/reports';
import { type RunMode, type Environment } from '../types/config';
import { type DetectedIssue } from '../types/checkers';
import { type ExtendedIssueStatus } from '../synthesis/regression-detector';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Default output directory for reports.
 */
export const DEFAULT_OUTPUT_DIR = 'designforge/qa';

/**
 * Default report filename.
 */
export const DEFAULT_REPORT_FILENAME = 'design-review-report.json';

/**
 * Configuration for the JSON reporter.
 */
export interface JsonReporterConfig {
  /** Output directory for reports (default: designforge/qa) */
  outputDir?: string;
  /** Report filename (default: design-review-report.json) */
  filename?: string;
  /** Pretty print JSON (default: true) */
  prettyPrint?: boolean;
  /** Indent spaces for pretty print (default: 2) */
  indentSpaces?: number;
  /** Include page-level analysis (default: true) */
  includePages?: boolean;
  /** Include artifact manifest (default: true) */
  includeArtifacts?: boolean;
  /** Maximum issues to include (default: unlimited) */
  maxIssues?: number;
}

/**
 * Input for generating a report.
 */
export interface JsonReportInput {
  /** Run mode (smoke, review, audit) */
  mode: RunMode;
  /** Target environment */
  environment: Environment;
  /** Git information */
  git?: {
    branch?: string;
    commit?: string;
    ref?: string;
    isDirty?: boolean;
    remoteUrl?: string;
  };
  /** CI information */
  ci?: {
    provider?: string;
    jobName?: string;
    runNumber?: string;
    prNumber?: number;
    prBranch?: string;
    runUrl?: string;
  };
  /** When the run started */
  startedAt: Date;
  /** When the run completed */
  completedAt: Date;
  /** All detected issues */
  issues: (DetectedIssue | IssueReportItem)[];
  /** Extended status for issues (by stableId) */
  issueStatuses?: Map<string, ExtendedIssueStatus>;
  /** Blocker stableIds */
  blockerIds?: Set<string>;
  /** Pages analyzed */
  pagesAnalyzed?: PageAnalysis[];
  /** Artifact files generated */
  artifacts?: ArtifactFile[];
  /** Breakpoints tested */
  breakpointsTested?: string[];
  /** Checkers executed */
  checkersExecuted?: string[];
  /** Whether AI gating was triggered */
  aiGatingTriggered?: boolean;
  /** Number of AI decisions made */
  aiDecisions?: number;
  /** Quality gate result */
  gatePassed: boolean;
  /** Gate status message */
  gateMessage?: string;
  /** Baseline version compared against */
  baselineVersion?: string;
  /** Notes for the report */
  notes?: string;
}

/**
 * Result of generating a report.
 */
export interface JsonReportResult {
  /** Whether generation succeeded */
  success: boolean;
  /** Path to the generated report */
  reportPath: string;
  /** The generated report object */
  report: ReviewReport;
  /** Any errors encountered */
  errors: string[];
}

// =============================================================================
// JSON Reporter Class
// =============================================================================

/**
 * JSON report generator.
 */
export class JsonReporter {
  private config: Required<JsonReporterConfig>;

  constructor(config: JsonReporterConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? DEFAULT_OUTPUT_DIR,
      filename: config.filename ?? DEFAULT_REPORT_FILENAME,
      prettyPrint: config.prettyPrint ?? true,
      indentSpaces: config.indentSpaces ?? 2,
      includePages: config.includePages ?? true,
      includeArtifacts: config.includeArtifacts ?? true,
      maxIssues: config.maxIssues ?? Infinity,
    };
  }

  /**
   * Generate a JSON report from input data.
   */
  generate(input: JsonReportInput): JsonReportResult {
    const errors: string[] = [];
    const runId = uuidv4();

    try {
      // Build metadata
      const metadata = this.buildMetadata(runId, input);

      // Process issues
      const processedIssues = this.processIssues(input);

      // Build summary
      const summary = this.buildSummary(input, processedIssues);

      // Limit issues if configured
      const limitedIssues = processedIssues.slice(0, this.config.maxIssues);

      // Build artifact manifest if enabled
      let artifacts: ArtifactManifest | undefined;
      if (this.config.includeArtifacts && input.artifacts && input.artifacts.length > 0) {
        artifacts = createArtifactManifest(runId, this.config.outputDir, input.artifacts);
      }

      // Build the report
      const report: ReviewReport = {
        schemaVersion: REPORT_SCHEMA_VERSION,
        metadata,
        summary,
        issues: limitedIssues,
        pages: this.config.includePages ? input.pagesAnalyzed : undefined,
        artifacts,
        baselineVersion: input.baselineVersion,
        notes: input.notes,
      };

      // Validate against schema
      const validated = ReviewReportSchema.parse(report);

      // Write to file
      const reportPath = this.writeReport(validated);

      return {
        success: true,
        reportPath,
        report: validated,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(`Failed to generate report: ${errorMessage}`);

      // Return a minimal report on error
      const minimalReport = this.createMinimalReport(runId, input);

      return {
        success: false,
        reportPath: '',
        report: minimalReport,
        errors,
      };
    }
  }

  /**
   * Build run metadata.
   */
  private buildMetadata(runId: string, input: JsonReportInput): RunMetadata {
    return createRunMetadata({
      runId,
      mode: input.mode,
      environment: input.environment,
      git: input.git,
      ci: input.ci,
      startedAt: input.startedAt.toISOString(),
      completedAt: input.completedAt.toISOString(),
      durationMs: input.completedAt.getTime() - input.startedAt.getTime(),
    });
  }

  /**
   * Process issues into report format.
   */
  private processIssues(input: JsonReportInput): IssueReportItem[] {
    return input.issues.map((issue) => {
      const stableId = issue.stableId;

      // Get extended status if available
      const extendedStatus = input.issueStatuses?.get(stableId);

      // Check if this is a blocker
      const isBlocker = input.blockerIds?.has(stableId) ?? false;

      // Get priority score if it's a scored issue
      const priorityScore = 'priorityScore' in issue ? issue.priorityScore : undefined;
      const priorityBreakdown = 'priorityBreakdown' in issue ? issue.priorityBreakdown : undefined;

      // Get instance count and affected breakpoints if available
      const instanceCount = 'instanceCount' in issue ? issue.instanceCount : 1;
      const affectedBreakpoints = 'affectedBreakpoints' in issue ? issue.affectedBreakpoints : undefined;
      const affectedPageTypes = 'affectedPageTypes' in issue ? issue.affectedPageTypes : undefined;

      return {
        ...issue,
        extendedStatus,
        priorityScore,
        priorityBreakdown,
        isBlocker,
        instanceCount,
        affectedBreakpoints,
        affectedPageTypes,
      } as IssueReportItem;
    });
  }

  /**
   * Build report summary.
   */
  private buildSummary(input: JsonReportInput, issues: IssueReportItem[]): ReportSummary {
    // Count by severity
    const bySeverity = createEmptySeverityCounts();
    for (const issue of issues) {
      const severity = issue.severity as keyof SeverityCounts;
      bySeverity[severity]++;
    }

    // Count by category
    const byCategory: Record<string, number> = {};
    for (const issue of issues) {
      byCategory[issue.category] = (byCategory[issue.category] ?? 0) + 1;
    }

    // Count by status
    const byStatus = createEmptyStatusCounts();
    for (const issue of issues) {
      if (issue.extendedStatus) {
        const status = issue.extendedStatus as keyof StatusCounts;
        byStatus[status]++;
      }
    }

    // Count blockers and regressions
    const blockers = issues.filter((i) => i.isBlocker).length;
    const regressions = issues.filter((i) => i.extendedStatus === 'regression').length;
    const newIssues = issues.filter((i) => i.extendedStatus === 'new').length;
    const resolvedIssues = issues.filter((i) => i.extendedStatus === 'resolved').length;

    // Get breakpoints and checkers
    const breakpointsTested = input.breakpointsTested ??
      [...new Set(issues.filter((i) => i.breakpoint).map((i) => i.breakpoint!))];
    const checkersExecuted = input.checkersExecuted ??
      [...new Set(issues.map((i) => i.checkerName))];

    return ReportSummarySchema.parse({
      totalIssues: issues.length,
      blockers,
      regressions,
      newIssues,
      resolvedIssues,
      bySeverity,
      byCategory,
      byStatus,
      pagesAnalyzed: input.pagesAnalyzed?.length ?? 0,
      breakpointsTested,
      checkersExecuted,
      aiGatingTriggered: input.aiGatingTriggered ?? false,
      aiDecisions: input.aiDecisions,
      gatePassed: input.gatePassed,
      gateMessage: input.gateMessage,
    });
  }

  /**
   * Write report to file.
   */
  private writeReport(report: ReviewReport): string {
    // Ensure output directory exists
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Build file path
    const reportPath = path.join(outputDir, this.config.filename);

    // Serialize to JSON
    const json = this.config.prettyPrint
      ? JSON.stringify(report, null, this.config.indentSpaces)
      : JSON.stringify(report);

    // Write file
    fs.writeFileSync(reportPath, json, 'utf-8');

    // Return relative path for CI stability
    return path.relative(process.cwd(), reportPath);
  }

  /**
   * Create a minimal report for error cases.
   */
  private createMinimalReport(runId: string, input: JsonReportInput): ReviewReport {
    return ReviewReportSchema.parse({
      schemaVersion: REPORT_SCHEMA_VERSION,
      metadata: this.buildMetadata(runId, input),
      summary: {
        totalIssues: 0,
        blockers: 0,
        regressions: 0,
        newIssues: 0,
        resolvedIssues: 0,
        bySeverity: createEmptySeverityCounts(),
        pagesAnalyzed: 0,
        breakpointsTested: [],
        checkersExecuted: [],
        gatePassed: false,
      },
      issues: [],
    });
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
 * Create a JSON reporter with default configuration.
 */
export function createJsonReporter(config?: JsonReporterConfig): JsonReporter {
  return new JsonReporter(config);
}

/**
 * Generate a JSON report in one call.
 */
export function generateJsonReport(
  input: JsonReportInput,
  config?: JsonReporterConfig
): JsonReportResult {
  const reporter = createJsonReporter(config);
  return reporter.generate(input);
}

/**
 * Load an existing JSON report from disk.
 */
export function loadJsonReport(reportPath: string): ReviewReport {
  const content = fs.readFileSync(reportPath, 'utf-8');
  const data = JSON.parse(content);
  return ReviewReportSchema.parse(data);
}

/**
 * Validate a JSON report against the schema.
 */
export function validateJsonReport(report: unknown): ReviewReport {
  return ReviewReportSchema.parse(report);
}
