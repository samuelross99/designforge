/**
 * DesignForge Design Review Command
 *
 * Runs the full design review pipeline WITHOUT auto-fix:
 * 1. Capture pages
 * 2. Run checkers
 * 3. Compare to baseline (if exists)
 * 4. Run inspiration comparison (compare against top-rated design galleries)
 * 5. Generate critique
 * 6. Synthesize recommendations (incorporating inspiration context)
 * 7. Create implementation plan
 * 8. STOP - no autofix
 *
 * The inspiration comparison searches curated design galleries (Dribbble, Awwwards, etc.),
 * ranks them by quality metrics (likes, views, awards + AI assessment), and compares
 * your site against the best practices found in top-rated designs.
 *
 * This command produces review artifacts for human decision-making.
 *
 * @module designforge/lib/commands/design-review
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { CaptureOrchestrator } from "../capture/orchestrator";
import { createBaselineManager } from "../baseline/baseline-manager";
import { loadConfig, getTargetConfig, getEnvironment } from "../core/config-loader";
import { getAvailableCheckers, type CheckerType } from "../checkers";
import { generateMarkdownReport, generatePRComment } from "../reports/markdown-reporter";
import {
  type ReviewReport,
  type RunMetadata,
  type ReportSummary,
  type IssueReportItem,
  createRunMetadata,
  createEmptyReportSummary,
  createReviewReport,
  createArtifactManifest,
  type ArtifactFile,
  REPORT_SCHEMA_VERSION,
} from "../types/reports";
import type { DesignForgeConfig, Environment, PageConfig, RunMode } from "../types/config";
import type { EvidencePack, GitRef, CaptureResult } from "../types/capture";
import type { CaptureCheckResult, DetectedIssue } from "../types/checkers";
import type { BaselineComparison, BaselineManifest } from "../types/baseline";
import type {
  SynthesisOutput,
  SynthesizedIssue,
  PlanningOutput,
  ImplementationTask,
  IssueCategory,
} from "../agents/types";

// Multi-phase review imports
import {
  createPageReviewAgent,
  createSiteContextAgent,
  createPageOptimizationAgent,
  createEnhancedCritiqueAgent,
  prepareEnhancedCritiqueInputs,
  extractBaseUrl,
  type PageReviewAgentResult,
  type SiteContextAgentResult,
  type PageOptimizationAgentResult,
  type EnhancedCritiqueAgentResult,
} from "../agents";
import type {
  MultiPhaseReviewResult,
  MultiPhaseReviewConfig,
  PageReviewOutput,
  SiteContextOutput,
  PageOptimizationOutput,
  EnhancedDesignCritiqueOutput,
} from "../types/multi-phase-review";

// Copy analysis track imports
import {
  runCopyAnalysisTrack,
  type CopyAnalysisTrackOptions,
  type CopyAnalysisTrackOutput,
} from "./copy-analysis-track";

// Run manager for saving plan to metadata
import { runManager } from "../server/run-manager";
import type {
  ImplementationPlan,
  PlanItem,
  PlanSummary,
  PlanCategory,
  EffortLevel,
} from "../server/types";

// Smart Inspiration types (lazy loaded to avoid circular dependencies)
type SmartInspirationResult = {
  brandStyleGuide?: {
    extractedBrand: {
      colors: Record<string, unknown>;
      typography: Record<string, unknown>;
    };
    constraints: {
      mustUse: string[];
      mustNotUse: string[];
      flexible: string[];
    };
  };
  pageTypeInspirations?: Array<{
    pageType: string;
    comparison?: {
      summary?: {
        overallGap: string;
        topPriorities: Array<{ aspect: string; recommendation: string }>;
        quickWins: string[];
      };
    };
    borrowableTechniques?: Array<{
      technique: string;
      fromReference: string;
      implementation: string;
    }>;
  }>;
  unifiedPlan?: {
    phases: Array<{
      name: string;
      tasks: Array<{ title: string; priority: string }>;
    }>;
    executiveSummary: string;
  };
  metadata?: {
    totalDuration: number;
  };
};

// =============================================================================
// Types and Schemas
// =============================================================================

/**
 * Options for running the design-review command.
 */
export const DesignReviewOptionsSchema = z.object({
  /** Explicit config file path (optional) */
  configPath: z.string().optional(),
  /** Target environment (overrides config) */
  environment: z.custom<Environment>().optional(),
  /** Output directory for review artifacts */
  outputDir: z.string().default("designforge/qa"),
  /** Baseline directory to compare against */
  baselineDir: z.string().default("designforge/baselines"),
  /** Git reference information */
  gitRef: z.custom<GitRef>().optional(),
  /** Git branch name */
  gitBranch: z.string().optional(),
  /** Pages to analyze (overrides config) */
  pages: z.array(z.custom<PageConfig>()).optional(),
  /** Checkers to run (default: all) */
  enabledCheckers: z.array(z.custom<CheckerType>()).optional(),
  /** Run mode (smoke = quick, review = full) */
  mode: z.custom<RunMode>().default("review"),
  /** Include implementation plan (default: true) */
  includePlan: z.boolean().default(true),
  /** Maximum tasks in implementation plan */
  maxPlanTasks: z.number().int().positive().default(20),
  /** Append timestamp to output directory */
  timestamp: z.boolean().default(true),

  // ===== INSPIRATION COMPARISON OPTIONS =====
  /** Enable inspiration comparison against curated design galleries (default: true) */
  inspiration: z.boolean().default(true),
  /** Industry for inspiration search (e.g., 'mining', 'technology', 'finance') */
  industry: z.string().default("technology"),
  /** Design tone for inspiration search (e.g., 'professional', 'playful', 'minimal') */
  tone: z.string().default("professional"),
  /** Number of brand references to find (default: 5) */
  brandReferences: z.number().int().positive().default(5),
  /** Minimum quality score (0-10) for gallery candidates (default: 6) */
  minQualityScore: z.number().min(0).max(10).default(6),
  /** Path to pre-loaded gallery candidates JSON (optional - if not provided, uses embedded data) */
  galleryCandidatesPath: z.string().optional(),

  // ===== MULTI-PHASE REVIEW OPTIONS =====
  /** Enable multi-phase iterative design review (default: true) */
  multiPhaseReview: z.boolean().default(true),
  /** Number of parallel page reviews (default: 3) */
  parallelPageReviews: z.number().int().positive().default(3),
  /** Phases to skip (optional) */
  skipPhases: z
    .array(z.enum(["page-review", "site-context", "optimization", "enhanced-critique"]))
    .optional(),
  /** Critique depth: quick (1 min), standard (2 min), comprehensive (3 min) */
  critiqueDepth: z.enum(["quick", "standard", "comprehensive"]).default("standard"),
  /** Include all recommendations without Top 5 limit (default: true) */
  unlimitedRecommendations: z.boolean().default(true),

  // ===== COPY ANALYSIS TRACK OPTIONS =====
  /** Enable copy analysis track (default: true) */
  copyAnalysis: z.boolean().default(true),
  /** Phases to skip in copy analysis */
  skipCopyPhases: z
    .array(z.enum(["page-copy", "site-messaging", "copy-recommendations", "copywriting-proposal"]))
    .optional(),
  /** Target audience for copy analysis */
  targetAudience: z.string().optional(),
  /** Business type for copy analysis (B2B, B2C, etc.) */
  businessType: z.string().optional(),
  /** Brand name for copy analysis */
  brandName: z.string().optional(),

  /** Verbose logging */
  verbose: z.boolean().default(false),
  /** Show help */
  help: z.boolean().default(false),

  // ===== KNOWLEDGE BASE OPTIONS =====
  /** Knowledge base context for brand guidelines and inspirations */
  knowledgeBaseContext: z
    .object({
      enabled: z.boolean(),
      brand: z
        .object({
          name: z.string(),
          colors: z.array(
            z.object({
              name: z.string(),
              hex: z.string(),
              usage: z.string(),
            })
          ),
          typography: z.array(
            z.object({
              role: z.string(),
              fontFamily: z.string(),
              weight: z.string(),
              size: z.string(),
            })
          ),
          tone: z.array(z.string()),
          constraints: z.array(z.string()),
          preferences: z.array(z.string()),
          hasLogo: z.boolean(),
          hasAssets: z.boolean(),
        })
        .optional(),
      inspirations: z.array(
        z.object({
          name: z.string(),
          sourceUrl: z.string().optional(),
          notes: z.string(),
          enabledAspects: z.array(
            z.object({
              aspect: z.string(),
              priority: z.enum(["high", "medium", "low"]),
              notes: z.string().optional(),
            })
          ),
        })
      ),
    })
    .optional(),
});
export type DesignReviewOptions = z.infer<typeof DesignReviewOptionsSchema>;

/**
 * Result of running the design-review command.
 */
export interface DesignReviewResult {
  /** Whether the command succeeded */
  success: boolean;
  /** Run mode (smoke, review) */
  mode: RunMode;
  /** Output directory */
  outputDir: string;
  /** Number of pages analyzed */
  pagesAnalyzed: number;
  /** Number of issues found */
  totalIssues: number;
  /** Number of blockers found */
  blockers: number;
  /** Number of regressions found */
  regressions: number;
  /** Whether quality gate passed */
  gatePassed: boolean;
  /** Path to critique report */
  critiqueReportPath?: string;
  /** Path to synthesis report */
  synthesisReportPath?: string;
  /** Path to implementation plan */
  implementationPlanPath?: string;
  /** Path to PR comment */
  prCommentPath?: string;
  /** Path to full markdown report */
  markdownReportPath?: string;

  // ===== INSPIRATION RESULTS =====
  /** Path to inspiration report (comparison against gallery references) */
  inspirationReportPath?: string;
  /** Number of gallery references compared against */
  inspirationReferencesCompared?: number;
  /** Top techniques borrowed from inspiration sources */
  topBorrowedTechniques?: string[];
  /** Overall design gap assessment from inspiration comparison */
  designGapAssessment?: "none" | "minor" | "moderate" | "significant";

  // ===== MULTI-PHASE REVIEW RESULTS =====
  /** Multi-phase review was executed */
  multiPhaseReviewEnabled?: boolean;
  /** Path to site context analysis */
  siteContextPath?: string;
  /** Paths to per-page review artifacts */
  pageReviewPaths?: string[];
  /** Paths to per-page optimization reports */
  pageOptimizationPaths?: string[];
  /** Paths to enhanced design critiques */
  enhancedCritiquePaths?: string[];
  /** Average design score from enhanced critiques */
  averageDesignScore?: number;
  /** Top priorities from multi-phase review */
  multiPhaseTopPriorities?: Array<{ rank: number; title: string; pageId: string }>;

  /** Total duration in ms */
  durationMs: number;
  /** Any errors encountered */
  errors: string[];
}

// =============================================================================
// Constants
// =============================================================================

const REVIEW_BANNER = `
╔═══════════════════════════════════════════════════════════════════════════╗
║                         DESIGN REVIEW (NO AUTO-FIX)                       ║
╠═══════════════════════════════════════════════════════════════════════════╣
║  This command analyzes your design and produces recommendations.          ║
║  No files will be modified. Review the output and decide what to fix.     ║
╚═══════════════════════════════════════════════════════════════════════════╝
`;

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Sleep for a given number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate a timestamp string for folder naming.
 * Format: YYYY-MM-DD_HH-MM-SS
 */
function generateTimestamp(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
}

/**
 * Map DetectedIssue category to IssueCategory.
 * The agent types have a limited set of categories, so we need to map.
 */
function mapToIssueCategory(category: string): IssueCategory {
  const categoryMap: Record<string, IssueCategory> = {
    // Direct mappings
    accessibility: "accessibility",
    visual: "visual",
    performance: "performance",
    seo: "seo",
    ux: "ux",
    "code-quality": "code-quality",
    security: "security",
    content: "content",
    other: "other",
    // Mapped categories
    contrast: "accessibility",
    console: "code-quality",
    typography: "visual",
    spacing: "visual",
    responsive: "visual",
    "best-practice": "code-quality",
    interaction: "ux",
  };
  return categoryMap[category] || "other";
}

/**
 * Get git info from environment or options.
 */
function getGitInfo(options: DesignReviewOptions): { branch?: string; commit?: string } {
  const branch = options.gitBranch || process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME;
  const commit = options.gitRef?.sha || process.env.GITHUB_SHA;
  return { branch, commit };
}

/**
 * Generate a unique run ID.
 */
function generateRunId(): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `review-${timestamp}-${random}`;
}

/**
 * Convert detected issues to report items.
 */
function issuesToReportItems(
  issues: DetectedIssue[],
  baselineComparison?: BaselineComparison
): IssueReportItem[] {
  // Build a map of baseline statuses from compared issues
  const statusMap = new Map<string, string>();
  if (baselineComparison?.issues) {
    for (const comparedIssue of baselineComparison.issues) {
      statusMap.set(comparedIssue.issue.stableId, comparedIssue.status);
    }
  }

  return issues.map((issue) => ({
    ...issue,
    extendedStatus: (statusMap.get(issue.stableId) as any) || "new",
    isBlocker: issue.severity === "critical",
    instanceCount: 1,
  }));
}

/**
 * Calculate summary from issues.
 */
function calculateSummary(
  issues: IssueReportItem[],
  pagesAnalyzed: number,
  checkersExecuted: string[],
  baselineComparison?: BaselineComparison
): ReportSummary {
  const bySeverity = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
    info: 0,
  };

  const byCategory: Record<string, number> = {};
  const byStatus = {
    new: 0,
    resolved: 0,
    regression: 0,
    unchanged: 0,
    accepted: 0,
    "known-debt": 0,
    waived: 0,
  };

  for (const issue of issues) {
    // By severity
    if (issue.severity in bySeverity) {
      bySeverity[issue.severity as keyof typeof bySeverity]++;
    }

    // By category
    byCategory[issue.category] = (byCategory[issue.category] || 0) + 1;

    // By status
    const status = issue.extendedStatus || "new";
    if (status in byStatus) {
      byStatus[status as keyof typeof byStatus]++;
    }
  }

  const blockers = issues.filter((i) => i.isBlocker).length;
  const regressions = byStatus.regression;
  const newIssues = byStatus.new;
  const resolvedIssues = baselineComparison?.issueSummary?.resolved ?? 0;

  // Gate passes if no critical issues and no regressions
  const gatePassed = bySeverity.critical === 0 && regressions === 0;
  const gateMessage = gatePassed
    ? "No critical issues or regressions detected"
    : bySeverity.critical > 0
      ? `${bySeverity.critical} critical issue(s) require attention`
      : `${regressions} regression(s) detected`;

  return {
    totalIssues: issues.length,
    blockers,
    regressions,
    newIssues,
    resolvedIssues,
    bySeverity,
    byCategory,
    byStatus,
    pagesAnalyzed,
    breakpointsTested: ["desktop"], // TODO: extract from captures
    checkersExecuted,
    aiGatingTriggered: false,
    gatePassed,
    gateMessage,
  };
}

/**
 * Generate critique markdown from checker results.
 */
function generateCritiqueMarkdown(checkResults: CaptureCheckResult[], outputDir: string): string {
  const lines: string[] = [
    "# Design Critique Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Overview",
    "",
    `Analyzed ${checkResults.length} capture(s) across automated checkers.`,
    "",
  ];

  // Summary table
  lines.push("## Issue Summary by Checker");
  lines.push("");
  lines.push("| Checker | Issues | Critical | High | Medium | Low |");
  lines.push("|---------|--------|----------|------|--------|-----|");

  for (const result of checkResults) {
    for (const checker of result.checkerResults) {
      const s = checker.summary;
      lines.push(
        `| ${checker.checkerName} | ${s.total} | ${s.critical} | ${s.high} | ${s.medium} | ${s.low} |`
      );
    }
  }

  lines.push("");
  lines.push("## Detailed Findings");
  lines.push("");

  // Group issues by category
  const allIssues: DetectedIssue[] = [];
  for (const result of checkResults) {
    for (const checker of result.checkerResults) {
      allIssues.push(...checker.issues);
    }
  }

  const byCategory = new Map<string, DetectedIssue[]>();
  for (const issue of allIssues) {
    const cat = issue.category || "other";
    if (!byCategory.has(cat)) {
      byCategory.set(cat, []);
    }
    byCategory.get(cat)!.push(issue);
  }

  for (const [category, issues] of byCategory) {
    lines.push(`### ${category.charAt(0).toUpperCase() + category.slice(1)}`);
    lines.push("");

    for (const issue of issues.slice(0, 10)) {
      const severityEmoji =
        issue.severity === "critical"
          ? "🔴"
          : issue.severity === "high"
            ? "🟠"
            : issue.severity === "medium"
              ? "🟡"
              : issue.severity === "low"
                ? "🔵"
                : "⚪";

      lines.push(`- ${severityEmoji} **${issue.message}**`);
      lines.push(`  - Rule: \`${issue.ruleId}\``);
      if (issue.selector) {
        lines.push(`  - Element: \`${issue.selector}\``);
      }
      if (issue.help) {
        lines.push(`  - Fix: ${issue.help}`);
      }
      lines.push("");
    }

    if (issues.length > 10) {
      lines.push(`_...and ${issues.length - 10} more ${category} issues_`);
      lines.push("");
    }
  }

  return lines.join("\n");
}

/**
 * Map multi-phase review categories to DetectedIssue categories.
 */
function mapToDetectedIssueCategory(
  category: string
):
  | "accessibility"
  | "contrast"
  | "typography"
  | "spacing"
  | "responsive"
  | "performance"
  | "seo"
  | "security"
  | "best-practice"
  | "visual"
  | "interaction"
  | "content"
  | "console"
  | "other" {
  const categoryMap: Record<
    string,
    | "accessibility"
    | "contrast"
    | "typography"
    | "spacing"
    | "responsive"
    | "performance"
    | "seo"
    | "security"
    | "best-practice"
    | "visual"
    | "interaction"
    | "content"
    | "console"
    | "other"
  > = {
    inconsistency: "visual",
    navigation: "interaction",
    branding: "visual",
    content: "content",
    accessibility: "accessibility",
    performance: "performance",
    design: "visual",
    "visual-hierarchy": "visual",
    typography: "typography",
    whitespace: "spacing",
    "card-density": "visual",
    credibility: "content",
    images: "visual",
    responsive: "responsive",
    ux: "interaction",
    contrast: "contrast",
    seo: "seo",
    security: "security",
    "best-practice": "best-practice",
    console: "console",
    spacing: "spacing",
  };
  return categoryMap[category.toLowerCase()] || "other";
}

/**
 * Minimal type for multi-phase review data needed by extractIssuesFromMultiPhaseReview.
 * This is a subset of MultiPhaseReviewResult or runMultiPhaseReview return type.
 */
type MultiPhaseReviewDataForSynthesis =
  | {
      siteContext?: SiteContextOutput | null;
      enhancedCritiques: EnhancedDesignCritiqueOutput[];
      pageOptimizations: PageOptimizationOutput[];
    }
  | null
  | undefined;

/**
 * Extract issues from multi-phase review data and convert to DetectedIssue format.
 * This bridges the gap between the rich per-page analysis and the synthesis pipeline.
 */
function extractIssuesFromMultiPhaseReview(
  multiPhaseResult: MultiPhaseReviewDataForSynthesis
): DetectedIssue[] {
  if (!multiPhaseResult) return [];

  const issues: DetectedIssue[] = [];
  const now = new Date().toISOString();

  // 1. Extract cross-page issues from site context
  if (multiPhaseResult.siteContext?.crossPageIssues) {
    const baseUrl = multiPhaseResult.siteContext.baseUrl || "";
    for (const crossPageIssue of multiPhaseResult.siteContext.crossPageIssues) {
      const stableId = `cross-page-${crossPageIssue.type}-${crossPageIssue.description.slice(0, 30).replace(/\W/g, "-")}`;
      // Construct full URL from base URL and path
      const pagePath = crossPageIssue.affectedPages[0] || "/";
      const fullUrl = baseUrl ? new URL(pagePath, baseUrl).href : pagePath;
      issues.push({
        stableId,
        fingerprints: {
          tier1: `site-context:${crossPageIssue.type}`,
          tier2: crossPageIssue.description.slice(0, 50),
          tier3: crossPageIssue.affectedPages.join(","),
        },
        checkerName: "site-context",
        ruleId: `cross-page-${crossPageIssue.type}`,
        severity: crossPageIssue.severity,
        category: mapToDetectedIssueCategory(crossPageIssue.type),
        message: crossPageIssue.description,
        help: crossPageIssue.suggestedFix,
        url: fullUrl,
        breakpoint: "desktop",
        lastSeenAt: now,
        acknowledged: false,
      });
    }
  }

  // 2. Extract top priorities from enhanced critiques
  for (const critique of multiPhaseResult.enhancedCritiques) {
    for (const priority of critique.topPriorities) {
      const stableId = `critique-${critique.pageId}-${priority.rank}-${priority.title.slice(0, 20).replace(/\W/g, "-")}`;
      const severityMap: Record<string, "critical" | "high" | "medium" | "low" | "info"> = {
        high: "high",
        medium: "medium",
        low: "low",
      };
      const severity = severityMap[priority.impact] || "medium";

      issues.push({
        stableId,
        fingerprints: {
          tier1: `critique:${priority.fromSection}`,
          tier2: priority.title.slice(0, 50),
          tier3: critique.pageId,
        },
        checkerName: "design-critique",
        ruleId: `critique-${priority.fromSection}`,
        severity,
        category: mapToDetectedIssueCategory(priority.fromSection),
        message: priority.title,
        help: priority.description,
        url: critique.url,
        breakpoint: critique.breakpoint,
        lastSeenAt: now,
        acknowledged: false,
      });
    }
  }

  // 3. Extract weaknesses from optimization reports
  for (const opt of multiPhaseResult.pageOptimizations) {
    for (const weakness of opt.weaknesses) {
      const stableId = `opt-weakness-${opt.pageId}-${weakness.title.slice(0, 20).replace(/\W/g, "-")}`;

      issues.push({
        stableId,
        fingerprints: {
          tier1: `optimization:weakness`,
          tier2: weakness.title.slice(0, 50),
          tier3: opt.pageId,
        },
        checkerName: "optimization",
        ruleId: "optimization-weakness",
        severity: "medium",
        category: "visual",
        message: weakness.title,
        help: weakness.description,
        url: opt.url,
        breakpoint: "desktop",
        lastSeenAt: now,
        acknowledged: false,
      });
    }
  }

  return issues;
}

/**
 * Generate synthesis markdown from checker results AND multi-phase review.
 */
function generateSynthesisMarkdown(
  checkResults: CaptureCheckResult[],
  baselineComparison: BaselineComparison | undefined,
  outputDir: string,
  multiPhaseResult?: MultiPhaseReviewDataForSynthesis
): { markdown: string; synthesis: SynthesisOutput } {
  // Aggregate all issues from checkers
  const allIssues: DetectedIssue[] = [];
  for (const result of checkResults) {
    for (const checker of result.checkerResults) {
      allIssues.push(...checker.issues);
    }
  }

  // Add issues from multi-phase review (site context, critiques, optimizations)
  const multiPhaseIssues = extractIssuesFromMultiPhaseReview(multiPhaseResult);
  allIssues.push(...multiPhaseIssues);

  // Deduplicate by stableId
  const dedupedMap = new Map<string, DetectedIssue>();
  for (const issue of allIssues) {
    if (!dedupedMap.has(issue.stableId)) {
      dedupedMap.set(issue.stableId, issue);
    }
  }
  const dedupedIssues = Array.from(dedupedMap.values());

  // Build status map from baseline comparison
  const statusMap = new Map<string, string>();
  if (baselineComparison?.issues) {
    for (const comparedIssue of baselineComparison.issues) {
      statusMap.set(comparedIssue.issue.stableId, comparedIssue.status);
    }
  }

  // Convert to synthesized issues
  const synthesizedIssues: SynthesizedIssue[] = dedupedIssues.map((issue, idx) => {
    const status = statusMap.get(issue.stableId) || "new";
    const priorityScore =
      (issue.severity === "critical"
        ? 100
        : issue.severity === "high"
          ? 75
          : issue.severity === "medium"
            ? 50
            : issue.severity === "low"
              ? 25
              : 10) + (status === "regression" ? 20 : status === "new" ? 10 : 0);

    const mappedCategory = mapToIssueCategory(issue.category);
    return {
      stableId: issue.stableId,
      title: issue.message,
      description: issue.help || issue.message,
      severity: issue.severity,
      category: mappedCategory,
      priorityScore,
      status: status as "new" | "regression" | "known" | "resolved",
      affectedUrls: issue.url ? [issue.url] : [],
      affectedBreakpoints: issue.breakpoint ? [issue.breakpoint] : [],
      remediation: issue.help,
      autoFixable: mappedCategory === "accessibility" || mappedCategory === "seo",
    };
  });

  // Sort by priority
  synthesizedIssues.sort((a, b) => b.priorityScore - a.priorityScore);

  // Build summary
  const bySeverity: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  let autoFixableCount = 0;
  let regressionCount = 0;

  for (const issue of synthesizedIssues) {
    bySeverity[issue.severity] = (bySeverity[issue.severity] || 0) + 1;
    byCategory[issue.category] = (byCategory[issue.category] || 0) + 1;
    byStatus[issue.status] = (byStatus[issue.status] || 0) + 1;
    if (issue.autoFixable) autoFixableCount++;
    if (issue.status === "regression") regressionCount++;
  }

  const synthesis: SynthesisOutput = {
    timestamp: new Date().toISOString(),
    issues: synthesizedIssues,
    summary: {
      totalIssues: synthesizedIssues.length,
      bySeverity,
      byCategory,
      byStatus,
      regressionCount,
      autoFixableCount,
    },
    executiveSummary: `Found ${synthesizedIssues.length} unique issues across ${allIssues.length} total findings. ${autoFixableCount} are potentially auto-fixable.`,
    topRecommendations: synthesizedIssues.slice(0, 5).map((i) => i.title),
  };

  // Generate markdown
  const lines: string[] = [
    "# Consolidated Recommendations",
    "",
    `Generated: ${synthesis.timestamp}`,
    "",
    "## Executive Summary",
    "",
    synthesis.executiveSummary,
    "",
    "## Priority Rankings",
    "",
    "| # | Issue | Severity | Category | Status | Score |",
    "|---|-------|----------|----------|--------|-------|",
  ];

  for (let i = 0; i < Math.min(synthesizedIssues.length, 20); i++) {
    const issue = synthesizedIssues[i];
    const severityEmoji =
      issue.severity === "critical"
        ? "🔴"
        : issue.severity === "high"
          ? "🟠"
          : issue.severity === "medium"
            ? "🟡"
            : "🔵";
    const statusBadge = issue.status === "regression" ? " ⚠️" : issue.status === "new" ? " ✨" : "";

    lines.push(
      `| ${i + 1} | ${issue.title.slice(0, 50)}${issue.title.length > 50 ? "..." : ""} | ${severityEmoji} ${issue.severity} | ${issue.category} | ${issue.status}${statusBadge} | ${issue.priorityScore} |`
    );
  }

  if (synthesizedIssues.length > 20) {
    lines.push(`| | _...and ${synthesizedIssues.length - 20} more issues_ | | | | |`);
  }

  lines.push("");
  lines.push("## Top Recommendations");
  lines.push("");

  for (let i = 0; i < Math.min(synthesizedIssues.length, 5); i++) {
    const issue = synthesizedIssues[i];
    lines.push(`${i + 1}. **${issue.title}** (${issue.severity})`);
    if (issue.remediation) {
      lines.push(`   - ${issue.remediation}`);
    }
    lines.push("");
  }

  lines.push("## Statistics");
  lines.push("");
  lines.push("### By Severity");
  lines.push("");
  for (const [sev, count] of Object.entries(bySeverity).sort((a, b) => b[1] - a[1])) {
    lines.push(`- ${sev}: ${count}`);
  }

  lines.push("");
  lines.push("### By Category");
  lines.push("");
  for (const [cat, count] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
    lines.push(`- ${cat}: ${count}`);
  }

  lines.push("");
  lines.push(`**Auto-fixable issues:** ${autoFixableCount}`);
  lines.push(`**Regressions:** ${regressionCount}`);

  return { markdown: lines.join("\n"), synthesis };
}

/**
 * Generate implementation plan markdown.
 */
function generateImplementationPlanMarkdown(
  synthesis: SynthesisOutput,
  maxTasks: number
): { markdown: string; plan: PlanningOutput } {
  const tasks: ImplementationTask[] = [];
  const issuesAddressed = new Set<string>();

  // Group issues by file/component pattern (simplified grouping)
  const issuesByCategory = new Map<string, SynthesizedIssue[]>();
  for (const issue of synthesis.issues) {
    if (!issuesByCategory.has(issue.category)) {
      issuesByCategory.set(issue.category, []);
    }
    issuesByCategory.get(issue.category)!.push(issue);
  }

  let taskId = 1;

  for (const [category, issues] of issuesByCategory) {
    if (taskId > maxTasks) break;

    // Create one task per category for now (simplified)
    const categoryIssues = issues.slice(0, 5); // Max 5 issues per task
    const effortLevel =
      categoryIssues.length > 3 ? "moderate" : categoryIssues.length > 1 ? "minor" : "trivial";
    const isAutoFixable = categoryIssues.every((i) => i.autoFixable);
    const avgPriority =
      categoryIssues.reduce((sum, i) => sum + i.priorityScore, 0) / categoryIssues.length;

    const task: ImplementationTask = {
      id: `task-${String(taskId).padStart(3, "0")}`,
      title: `Fix ${category} issues (${categoryIssues.length} items)`,
      description: `Address ${categoryIssues.length} ${category} issues identified during review.`,
      addressesIssues: categoryIssues.map((i) => i.stableId),
      priority: Math.round(avgPriority),
      effort: effortLevel as "trivial" | "minor" | "moderate" | "major",
      affectedFiles: [], // Would need code analysis to determine
      implementationSteps: [
        `1. Review the ${categoryIssues.length} ${category} issues below`,
        "2. Identify affected components/files",
        "3. Apply fixes for each issue",
        "4. Run verification tests",
      ],
      acceptanceCriteria: [
        `All ${category} checker tests pass`,
        `No new ${category} issues introduced`,
      ],
      verificationTests: [
        {
          type:
            category === "accessibility" ? "axe" : category === "visual" ? "visual-diff" : "custom",
          description: `Verify all ${category} issues are resolved`,
        },
      ],
      autoFixable: isAutoFixable,
    };

    tasks.push(task);
    categoryIssues.forEach((i) => issuesAddressed.add(i.stableId));
    taskId++;
  }

  // Build plan
  const plan: PlanningOutput = {
    timestamp: new Date().toISOString(),
    tasks,
    summary: {
      totalTasks: tasks.length,
      byEffort: tasks.reduce(
        (acc, t) => {
          acc[t.effort] = (acc[t.effort] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>
      ),
      autoFixableTasks: tasks.filter((t) => t.autoFixable).length,
      totalIssuesAddressed: issuesAddressed.size,
    },
    executionOrder: tasks.map((t) => t.id),
    unplannedIssues: synthesis.issues
      .filter((i) => !issuesAddressed.has(i.stableId))
      .slice(0, 10)
      .map((i) => ({
        stableId: i.stableId,
        reason: "Not included in task grouping (beyond max tasks)",
      })),
  };

  // Generate markdown
  const lines: string[] = [
    "# Implementation Plan",
    "",
    `Generated: ${plan.timestamp}`,
    "",
    "## Summary",
    "",
    `| Metric | Value |`,
    `|--------|-------|`,
    `| Total Tasks | ${plan.summary.totalTasks} |`,
    `| Auto-fixable | ${plan.summary.autoFixableTasks} |`,
    `| Issues Addressed | ${plan.summary.totalIssuesAddressed} |`,
    "",
    "### Effort Breakdown",
    "",
  ];

  for (const [effort, count] of Object.entries(plan.summary.byEffort)) {
    lines.push(`- ${effort}: ${count} task(s)`);
  }

  lines.push("");
  lines.push("## Tasks");
  lines.push("");

  for (const task of tasks) {
    const autoFixBadge = task.autoFixable ? " 🤖" : "";
    lines.push(`### ${task.id}: ${task.title}${autoFixBadge}`);
    lines.push("");
    lines.push(`**Priority:** ${task.priority} | **Effort:** ${task.effort}`);
    lines.push("");
    lines.push(task.description);
    lines.push("");
    lines.push("**Implementation Steps:**");
    for (const step of task.implementationSteps) {
      lines.push(step);
    }
    lines.push("");
    lines.push("**Acceptance Criteria:**");
    for (const criteria of task.acceptanceCriteria) {
      lines.push(`- [ ] ${criteria}`);
    }
    lines.push("");
    lines.push("**Addresses Issues:**");
    for (const issueId of task.addressesIssues.slice(0, 5)) {
      lines.push(`- \`${issueId}\``);
    }
    if (task.addressesIssues.length > 5) {
      lines.push(`- _...and ${task.addressesIssues.length - 5} more_`);
    }
    lines.push("");
    lines.push("---");
    lines.push("");
  }

  if (plan.unplannedIssues && plan.unplannedIssues.length > 0) {
    lines.push("## Unplanned Issues");
    lines.push("");
    lines.push("The following issues were not included in the plan:");
    lines.push("");
    for (const unplanned of plan.unplannedIssues) {
      lines.push(`- \`${unplanned.stableId}\`: ${unplanned.reason}`);
    }
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## Next Steps");
  lines.push("");
  lines.push("1. Review this plan and adjust priorities as needed");
  lines.push("2. For auto-fixable tasks, run: `npm run designforge:autofix --dry-run`");
  lines.push("3. For manual tasks, follow the implementation steps above");
  lines.push("4. Re-run `npm run designforge:review` to verify fixes");

  return { markdown: lines.join("\n"), plan };
}

/**
 * Convert PlanningOutput to ImplementationPlan for the dashboard.
 * This bridges the agent output format to the server/UI format.
 */
function convertToImplementationPlan(
  planningOutput: PlanningOutput,
  runId: string,
  synthesis: SynthesisOutput
): ImplementationPlan {
  const now = new Date().toISOString();

  // Map effort levels from agent output to server types
  // Agent uses: trivial, minor, moderate, major
  // Server uses: trivial, small, medium, large
  const effortMap: Record<string, EffortLevel> = {
    trivial: 'trivial',
    minor: 'small',
    moderate: 'medium',
    major: 'large',
  };

  // Convert tasks to plan items
  const items: PlanItem[] = planningOutput.tasks.map((task) => {
    // Find related issues from synthesis to get more context
    const relatedIssues = synthesis.issues.filter((issue) =>
      task.addressesIssues.includes(issue.stableId)
    );

    // Determine category from issue categories
    // Agent categories: accessibility, visual, content, ux, performance, responsive, code-quality, other
    // Server categories: visual, copy, accessibility, performance, seo, responsive
    let category: PlanCategory = 'visual';
    if (relatedIssues.length > 0) {
      const issueCategory = relatedIssues[0].category;
      const categoryMap: Record<string, PlanCategory> = {
        accessibility: 'accessibility',
        visual: 'visual',
        content: 'copy',
        ux: 'visual', // Map UX to visual
        performance: 'performance',
        responsive: 'responsive',
        'code-quality': 'seo', // Map code-quality to SEO
        other: 'visual',
      };
      category = categoryMap[issueCategory] || 'visual';
    }

    // Map priority (1-10 scale to priority levels)
    let priority: 'critical' | 'high' | 'medium' | 'low' = 'medium';
    if (task.priority >= 8) priority = 'critical';
    else if (task.priority >= 6) priority = 'high';
    else if (task.priority >= 4) priority = 'medium';
    else priority = 'low';

    // Get page URL from first related issue's affectedUrls
    const pageUrl = relatedIssues[0]?.affectedUrls?.[0] || '';

    return {
      id: task.id,
      category,
      title: task.title,
      description: task.description,
      priority,
      effort: effortMap[task.effort] || 'medium',
      status: 'pending',
      issueIds: task.addressesIssues,
      screenshotPaths: [],
      pageUrl,
      suggestedFix: {
        type: task.autoFixable ? 'code' : 'manual',
        description: task.implementationSteps.join('\n'),
        files: task.affectedFiles.map((path) => ({
          path,
          action: 'modify' as const,
          description: `Modify to address: ${task.title}`,
        })),
      },
      dependencies: task.dependsOn || [],
      dependents: [],
      tags: [task.effort, task.autoFixable ? 'auto-fixable' : 'manual'],
    };
  });

  // Build summary
  const summary: PlanSummary = {
    totalItems: items.length,
    acceptedCount: 0,
    rejectedCount: 0,
    pendingCount: items.length,
    modifiedCount: 0,
    byCategory: items.reduce(
      (acc, item) => {
        acc[item.category] = (acc[item.category] || 0) + 1;
        return acc;
      },
      {} as Record<PlanCategory, number>
    ),
    byEffort: items.reduce(
      (acc, item) => {
        acc[item.effort] = (acc[item.effort] || 0) + 1;
        return acc;
      },
      {} as Record<EffortLevel, number>
    ),
    byPriority: items.reduce(
      (acc, item) => {
        acc[item.priority] = (acc[item.priority] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    ),
    estimatedTotalMinutes: items.length * 30, // Rough estimate
    questionsAnswered: 0,
    questionsTotal: 0,
  };

  return {
    id: `plan-${runId}`,
    runId,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    items,
    questions: [],
    summary,
  };
}

/**
 * Run inspiration comparison using the smart-inspiration system.
 * This compares your site against top-rated designs from curated galleries.
 *
 * NOTE: This feature requires the SmartInspirationOrchestrator from lib/agents/gemini.
 * If not available, inspiration comparison is skipped.
 */
async function runInspirationComparison(
  siteUrl: string,
  screenshots: Array<{ url: string; path: string; title?: string }>,
  opts: {
    industry: string;
    tone: string;
    brandReferences: number;
    minQualityScore: number;
    galleryCandidatesPath?: string;
    verbose?: boolean;
  }
): Promise<SmartInspirationResult | null> {
  try {
    // Check if the smart-inspiration orchestrator module exists
    const agentsPath = path.resolve(
      process.cwd(),
      "lib/agents/gemini/smart-inspiration-orchestrator"
    );
    const modulePath = `${agentsPath}.ts`;
    const jsModulePath = `${agentsPath}.js`;

    if (!fs.existsSync(modulePath) && !fs.existsSync(jsModulePath)) {
      console.log("  ⚠️  Smart inspiration module not found");
      console.log(
        "     Inspiration comparison requires: lib/agents/gemini/smart-inspiration-orchestrator"
      );
      console.log("     Skipping gallery comparison for now.");
      return null;
    }

    // Try to dynamically import the orchestrator
    console.log(`  Searching for design inspiration in: ${opts.industry} / ${opts.tone}`);
    console.log(`  Target references: ${opts.brandReferences}`);
    console.log(`  Minimum quality score: ${opts.minQualityScore}/10`);

    try {
      // Dynamic import for the orchestrator
      // Use pathToFileURL for Windows compatibility with ESM dynamic imports
      const actualModulePath = fs.existsSync(modulePath) ? modulePath : jsModulePath;
      const moduleUrl = pathToFileURL(actualModulePath).href;
      const { SmartInspirationOrchestrator } = await import(moduleUrl);

      if (!SmartInspirationOrchestrator) {
        console.log("  ⚠️  SmartInspirationOrchestrator class not found in module");
        return null;
      }

      // Create orchestrator (no constructor args - it initializes agents internally)
      const orchestrator = new SmartInspirationOrchestrator();

      // Run the smart inspiration workflow
      // The run() method takes a SmartInspirationInput object
      const output = await orchestrator.run({
        siteUrl,
        screenshots: screenshots.map((s) => ({
          url: s.url,
          path: s.path,
          title: s.title,
        })),
        industry: opts.industry,
        tone: opts.tone,
        brandReferenceCount: opts.brandReferences,
      });

      if (!output.success || !output.result) {
        console.log(`  ⚠️  Inspiration comparison failed: ${output.error}`);
        return null;
      }

      return output.result as SmartInspirationResult;
    } catch (importError) {
      console.log(`  ⚠️  Failed to load SmartInspirationOrchestrator: ${importError}`);
      console.log("     Inspiration comparison is not yet fully integrated.");
      console.log("     Run `npm run design-inspiration` separately for gallery comparison.");
      return null;
    }
  } catch (error) {
    console.log(`  ⚠️  Inspiration comparison error: ${error}`);
    return null;
  }
}

/**
 * Generate inspiration report markdown from comparison results.
 */
function generateInspirationReportMarkdown(
  inspiration: SmartInspirationResult,
  opts: { industry: string; tone: string; siteUrl: string }
): string {
  const lines: string[] = [
    "# Design Inspiration Report",
    "",
    `Generated: ${new Date().toISOString()}`,
    "",
    "## Overview",
    "",
    `This report compares your site against top-rated designs from curated galleries (Dribbble, Awwwards, etc.) `,
    `filtered by industry (**${opts.industry}**) and tone (**${opts.tone}**).`,
    "",
    "Gallery candidates are ranked by:",
    "- **Programmatic metrics** (30%): likes, views, awards, featured status",
    "- **AI assessment** (70%): visual quality, brand clarity, consistency, uniqueness",
    "",
  ];

  // Executive Summary
  if (inspiration.unifiedPlan?.executiveSummary) {
    lines.push("## Executive Summary");
    lines.push("");
    lines.push(inspiration.unifiedPlan.executiveSummary);
    lines.push("");
  }

  // Brand Constraints
  if (inspiration.brandStyleGuide?.constraints) {
    lines.push("## Brand Constraints Identified");
    lines.push("");
    const c = inspiration.brandStyleGuide.constraints;

    if (c.mustUse.length > 0) {
      lines.push("### Must Use");
      for (const item of c.mustUse) {
        lines.push(`- ✅ ${item}`);
      }
      lines.push("");
    }

    if (c.mustNotUse.length > 0) {
      lines.push("### Must Not Use");
      for (const item of c.mustNotUse) {
        lines.push(`- ❌ ${item}`);
      }
      lines.push("");
    }

    if (c.flexible.length > 0) {
      lines.push("### Flexible");
      for (const item of c.flexible) {
        lines.push(`- 🔄 ${item}`);
      }
      lines.push("");
    }
  }

  // Page Type Analysis
  if (inspiration.pageTypeInspirations && inspiration.pageTypeInspirations.length > 0) {
    lines.push("## Page Type Analysis");
    lines.push("");

    for (const pageInsp of inspiration.pageTypeInspirations) {
      lines.push(`### ${pageInsp.pageType}`);
      lines.push("");

      if (pageInsp.comparison?.summary) {
        const summary = pageInsp.comparison.summary;

        // Gap assessment
        const gapEmoji =
          summary.overallGap === "none"
            ? "✅"
            : summary.overallGap === "minor"
              ? "🟡"
              : summary.overallGap === "moderate"
                ? "🟠"
                : "🔴";
        lines.push(`**Overall Gap:** ${gapEmoji} ${summary.overallGap}`);
        lines.push("");

        // Top priorities
        if (summary.topPriorities.length > 0) {
          lines.push("**Top Priorities:**");
          for (const priority of summary.topPriorities) {
            lines.push(`1. **${priority.aspect}**: ${priority.recommendation}`);
          }
          lines.push("");
        }

        // Quick wins
        if (summary.quickWins.length > 0) {
          lines.push("**Quick Wins:**");
          for (const win of summary.quickWins) {
            lines.push(`- ${win}`);
          }
          lines.push("");
        }
      }

      // Borrowable techniques
      if (pageInsp.borrowableTechniques && pageInsp.borrowableTechniques.length > 0) {
        lines.push("**Techniques to Borrow:**");
        lines.push("");
        lines.push("| Technique | Source | Implementation |");
        lines.push("|-----------|--------|----------------|");
        for (const tech of pageInsp.borrowableTechniques) {
          lines.push(`| ${tech.technique} | ${tech.fromReference} | ${tech.implementation} |`);
        }
        lines.push("");
      }

      lines.push("---");
      lines.push("");
    }
  }

  // Implementation Phases
  if (inspiration.unifiedPlan?.phases && inspiration.unifiedPlan.phases.length > 0) {
    lines.push("## Implementation Roadmap");
    lines.push("");
    lines.push("Based on the inspiration comparison, here is a phased implementation plan:");
    lines.push("");

    for (let i = 0; i < inspiration.unifiedPlan.phases.length; i++) {
      const phase = inspiration.unifiedPlan.phases[i];
      lines.push(`### Phase ${i + 1}: ${phase.name}`);
      lines.push("");
      for (const task of phase.tasks) {
        const priorityEmoji =
          task.priority === "high" ? "🔴" : task.priority === "medium" ? "🟠" : "🟢";
        lines.push(`- [ ] ${priorityEmoji} ${task.title}`);
      }
      lines.push("");
    }
  }

  // Quality Ranking Explanation
  lines.push("## How References Are Ranked");
  lines.push("");
  lines.push("Gallery candidates are scored using a combined metric:");
  lines.push("");
  lines.push("```");
  lines.push("combinedScore = (programmaticScore × 0.3) + (aiScore × 0.7)");
  lines.push("```");
  lines.push("");
  lines.push("**Programmatic Score (0-10)**:");
  lines.push("- Likes: +0-3 points (scaled by 3,333 likes)");
  lines.push("- Views: +0-2 points (scaled by 50,000 views)");
  lines.push("- Featured: +2 points bonus");
  lines.push("- Awarded: +2 points bonus");
  lines.push("");
  lines.push("**AI Assessment Score (0-10)**:");
  lines.push("- Visual Quality: Aesthetic appeal and polish");
  lines.push("- Brand Clarity: Distinctness of brand identity");
  lines.push("- Consistency: Design language coherence");
  lines.push("- Uniqueness: Memorability and distinctiveness");
  lines.push("");
  lines.push(
    "The AI assessment receives 70% weight to prevent popularity bias and surface genuinely well-designed references."
  );

  return lines.join("\n");
}

/**
 * File sequencer to track the order in which files are generated.
 * Files are numbered sequentially (01, 02, 03, etc.) to show generation order.
 */
class FileSequencer {
  private counter: number = 0;

  /**
   * Get the next sequence number and increment the counter.
   */
  next(): number {
    return ++this.counter;
  }

  /**
   * Get the current count (without incrementing).
   */
  current(): number {
    return this.counter;
  }

  /**
   * Format a sequence number with zero-padding (e.g., "01", "02").
   */
  format(num: number): string {
    return num.toString().padStart(2, "0");
  }

  /**
   * Add sequence prefix to a filename.
   * e.g., "review.json" -> "01. review.json"
   */
  prefixFilename(filename: string): string {
    const seq = this.next();
    return `${this.format(seq)}. ${filename}`;
  }

  /**
   * Get the next sequence prefix (without filename).
   * e.g., "01. "
   */
  nextPrefix(): string {
    const seq = this.next();
    return `${this.format(seq)}. `;
  }
}

/**
 * Write content to a file, creating directories as needed.
 * Optionally adds a sequence number prefix to the filename.
 */
function writeFile(filePath: string, content: string, sequencer?: FileSequencer): void {
  let finalPath = filePath;

  if (sequencer) {
    const dir = path.dirname(filePath);
    const filename = path.basename(filePath);
    const numberedFilename = sequencer.prefixFilename(filename);
    finalPath = path.join(dir, numberedFilename);
  }

  const dir = path.dirname(finalPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(finalPath, content, "utf-8");
}

// =============================================================================
// Multi-Phase Review Integration
// =============================================================================

/**
 * Run the multi-phase iterative design review pipeline.
 *
 * Executes 4 phases in sequence:
 * 1. Per-page design review (parallel)
 * 2. Site-wide context synthesis
 * 3. Per-page optimization reports (parallel)
 * 4. Enhanced design critique with A-Q sections (parallel)
 *
 * @param evidencePack - Captured screenshots and evidence
 * @param outputDir - Output directory for artifacts
 * @param opts - Multi-phase review options
 * @returns Multi-phase review result with all artifacts
 */
async function runMultiPhaseReview(
  evidencePack: EvidencePack,
  outputDir: string,
  opts: {
    parallelPageReviews: number;
    skipPhases: Array<"page-review" | "site-context" | "optimization" | "enhanced-critique">;
    critiqueDepth: "quick" | "standard" | "comprehensive";
    verbose: boolean;
    fileSequencer: FileSequencer;
  }
): Promise<{
  pageReviews: PageReviewOutput[];
  siteContext: SiteContextOutput | null;
  pageOptimizations: PageOptimizationOutput[];
  enhancedCritiques: EnhancedDesignCritiqueOutput[];
  paths: {
    pageReviews: string[];
    siteContext: string | null;
    pageOptimizations: string[];
    enhancedCritiques: string[];
  };
  averageScore: number;
  topPriorities: Array<{ rank: number; title: string; pageId: string }>;
}> {
  const result = {
    pageReviews: [] as PageReviewOutput[],
    siteContext: null as SiteContextOutput | null,
    pageOptimizations: [] as PageOptimizationOutput[],
    enhancedCritiques: [] as EnhancedDesignCritiqueOutput[],
    paths: {
      pageReviews: [] as string[],
      siteContext: null as string | null,
      pageOptimizations: [] as string[],
      enhancedCritiques: [] as string[],
    },
    averageScore: 0,
    topPriorities: [] as Array<{ rank: number; title: string; pageId: string }>,
  };

  const skipPhases = opts.skipPhases || [];

  // Create pages directory structure
  const pagesDir = path.join(outputDir, "pages");
  if (!fs.existsSync(pagesDir)) {
    fs.mkdirSync(pagesDir, { recursive: true });
  }

  // Helper to create page slug from URL
  const getPageSlug = (url: string): string => {
    try {
      const urlObj = new URL(url);
      const pathname = urlObj.pathname.replace(/^\//, "") || "index";
      return pathname.replace(/\//g, "-").replace(/[^a-zA-Z0-9-]/g, "_");
    } catch {
      return "unknown";
    }
  };

  // =========================================================================
  // Phase 1: Per-Page Design Review
  // =========================================================================
  if (!skipPhases.includes("page-review")) {
    console.log("\n🔍 Phase 1: Per-page design review...");

    const pageReviewAgent = createPageReviewAgent({
      verbose: opts.verbose,
    });

    // Process pages in parallel batches
    // Note: runBatch expects CaptureResult[] with baseDir for resolving relative paths
    const pageReviewResults = await pageReviewAgent.runBatch(evidencePack.captures, {
      concurrency: opts.parallelPageReviews,
      baseDir: evidencePack.artifactBaseDir,
    });

    for (let i = 0; i < pageReviewResults.length; i++) {
      const reviewResult = pageReviewResults[i];
      const capture = evidencePack.captures[i];

      if (reviewResult.success && reviewResult.output) {
        result.pageReviews.push(reviewResult.output);

        // Save per-page review
        const pageSlug = getPageSlug(capture.url);
        const pageDir = path.join(pagesDir, pageSlug);
        if (!fs.existsSync(pageDir)) {
          fs.mkdirSync(pageDir, { recursive: true });
        }

        const reviewPath = path.join(pageDir, "review.json");
        writeFile(reviewPath, JSON.stringify(reviewResult.output, null, 2), opts.fileSequencer);
        result.paths.pageReviews.push(reviewPath);

        // Also save markdown version
        const mdPath = path.join(pageDir, "review.md");
        writeFile(mdPath, generatePageReviewMarkdown(reviewResult.output), opts.fileSequencer);

        if (opts.verbose) {
          console.log(
            `  ✓ ${capture.url}: ${reviewResult.output.quality.strengths.length} strengths, ${reviewResult.output.quality.concerns.length} concerns`
          );
        }
      } else {
        console.log(`  ⚠️  Failed to review ${capture.url}: ${reviewResult.error}`);
      }
    }

    console.log(
      `✓ Completed page reviews: ${result.pageReviews.length}/${evidencePack.captures.length}`
    );
  }

  // =========================================================================
  // Phase 2: Site-Wide Context Synthesis
  // =========================================================================
  if (!skipPhases.includes("site-context") && result.pageReviews.length > 0) {
    console.log("\n🌐 Phase 2: Site-wide context synthesis...");
    const siteContextAgent = createSiteContextAgent({
      verbose: opts.verbose,
    });

    const siteContextResult = await siteContextAgent.run({
      baseUrl: extractBaseUrl(result.pageReviews),
      pageReviews: result.pageReviews,
    });

    if (siteContextResult.success && siteContextResult.output) {
      result.siteContext = siteContextResult.output;

      // Save site context
      const siteContextPath = path.join(outputDir, "site-context.json");
      writeFile(
        siteContextPath,
        JSON.stringify(siteContextResult.output, null, 2),
        opts.fileSequencer
      );
      result.paths.siteContext = siteContextPath;

      // Also save markdown version
      const mdPath = path.join(outputDir, "site-context.md");
      writeFile(mdPath, generateSiteContextMarkdown(siteContextResult.output), opts.fileSequencer);

      console.log(
        `✓ Site context synthesized: ${result.siteContext.crossPageIssues.length} cross-page issues identified`
      );
    } else {
      console.log(`  ⚠️  Site context synthesis failed: ${siteContextResult.error}`);
    }
  }

  // =========================================================================
  // Phase 3: Per-Page Optimization Reports
  // =========================================================================
  if (!skipPhases.includes("optimization") && result.pageReviews.length > 0 && result.siteContext) {
    console.log("\n📈 Phase 3: Per-page optimization reports...");
    const optimizationAgent = createPageOptimizationAgent({
      verbose: opts.verbose,
    });

    const optimizationResults = await optimizationAgent.runBatch(
      result.pageReviews,
      result.siteContext,
      { concurrency: opts.parallelPageReviews }
    );

    for (let i = 0; i < optimizationResults.length; i++) {
      const optResult = optimizationResults[i];

      if (optResult.success && optResult.output) {
        result.pageOptimizations.push(optResult.output);

        // Save per-page optimization
        const pageSlug = getPageSlug(optResult.output.url);
        const pageDir = path.join(pagesDir, pageSlug);

        const optPath = path.join(pageDir, "optimization.json");
        writeFile(optPath, JSON.stringify(optResult.output, null, 2), opts.fileSequencer);
        result.paths.pageOptimizations.push(optPath);

        // Also save markdown version
        const mdPath = path.join(pageDir, "optimization.md");
        writeFile(mdPath, generateOptimizationMarkdown(optResult.output), opts.fileSequencer);

        if (opts.verbose) {
          console.log(
            `  ✓ ${optResult.output.url}: priority score ${optResult.output.priorityScore}`
          );
        }
      } else {
        console.log(`  ⚠️  Optimization failed: ${optResult.error}`);
      }
    }

    console.log(`✓ Generated optimization reports: ${result.pageOptimizations.length}`);
  }

  // =========================================================================
  // Phase 4: Enhanced Design Critique (A-Q Sections)
  // =========================================================================
  if (
    !skipPhases.includes("enhanced-critique") &&
    result.pageReviews.length > 0 &&
    result.siteContext &&
    result.pageOptimizations.length > 0
  ) {
    console.log("\n🎨 Phase 4: Enhanced design critique (A-Q sections)...");
    const critiqueAgent = createEnhancedCritiqueAgent({
      critiqueDepth: opts.critiqueDepth,
      verbose: opts.verbose,
    });

    // Prepare inputs for enhanced critique
    const critiqueInputs = prepareEnhancedCritiqueInputs(
      result.pageReviews,
      result.siteContext,
      result.pageOptimizations
    );

    const critiqueResults = await critiqueAgent.runBatch(critiqueInputs, {
      concurrency: opts.parallelPageReviews,
    });

    for (const critiqueResult of critiqueResults) {
      if (critiqueResult.success && critiqueResult.output) {
        result.enhancedCritiques.push(critiqueResult.output);

        // Save per-page critique
        const pageSlug = getPageSlug(critiqueResult.output.url);
        const pageDir = path.join(pagesDir, pageSlug);

        const critiquePath = path.join(pageDir, "design-critique.json");
        writeFile(critiquePath, JSON.stringify(critiqueResult.output, null, 2), opts.fileSequencer);
        result.paths.enhancedCritiques.push(critiquePath);

        // Also save markdown version
        const mdPath = path.join(pageDir, "design-critique.md");
        writeFile(
          mdPath,
          generateEnhancedCritiqueMarkdown(critiqueResult.output),
          opts.fileSequencer
        );

        if (opts.verbose) {
          console.log(
            `  ✓ ${critiqueResult.output.url}: score ${critiqueResult.output.overallScore}/100`
          );
        }
      } else {
        console.log(`  ⚠️  Critique failed: ${critiqueResult.error}`);
      }
    }

    // Calculate average score and collect top priorities
    if (result.enhancedCritiques.length > 0) {
      const totalScore = result.enhancedCritiques.reduce((sum, c) => sum + c.overallScore, 0);
      result.averageScore = Math.round(totalScore / result.enhancedCritiques.length);

      // Collect all top priorities across pages
      const allPriorities: Array<{ rank: number; title: string; pageId: string; impact: string }> =
        [];
      for (const critique of result.enhancedCritiques) {
        for (const priority of critique.topPriorities) {
          allPriorities.push({
            rank: priority.rank,
            title: priority.title,
            pageId: critique.pageId,
            impact: priority.impact,
          });
        }
      }

      // Sort by impact then rank, take top 10
      allPriorities.sort((a, b) => {
        const impactOrder = { high: 0, medium: 1, low: 2 };
        const impactDiff =
          (impactOrder[a.impact as keyof typeof impactOrder] || 2) -
          (impactOrder[b.impact as keyof typeof impactOrder] || 2);
        return impactDiff !== 0 ? impactDiff : a.rank - b.rank;
      });

      result.topPriorities = allPriorities.slice(0, 10).map((p, i) => ({
        rank: i + 1,
        title: p.title,
        pageId: p.pageId,
      }));

      console.log(`✓ Design scores: average ${result.averageScore}/100`);
    }

    console.log(`✓ Generated enhanced critiques: ${result.enhancedCritiques.length}`);
  }

  return result;
}

/**
 * Generate markdown from page review output.
 */
function generatePageReviewMarkdown(review: PageReviewOutput): string {
  const lines: string[] = [
    `# Page Review: ${review.url}`,
    "",
    `**Breakpoint:** ${review.breakpoint}`,
    `**Page ID:** ${review.pageId}`,
    `**Timestamp:** ${review.timestamp}`,
    "",
    "## Content Inventory",
    "",
    "### Headings",
    ...review.content.headings.map((h) => `- H${h.level}: ${h.text}`),
    "",
    `**Paragraph Count:** ${review.content.paragraphCount}`,
    `**Estimated Word Count:** ${review.content.estimatedWordCount}`,
    "",
    "### Images",
    ...review.content.images.map(
      (img) => `- [${img.purpose}] ${img.alt || img.src}${img.quality ? ` (${img.quality})` : ""}`
    ),
    "",
    "### Links",
    ...review.content.links
      .slice(0, 10)
      .map((link) => `- [${link.purpose}] ${link.text || link.href}`),
    review.content.links.length > 10 ? `- ... and ${review.content.links.length - 10} more` : "",
    "",
    "## UI/UX Observations",
    "",
    `**Layout:** ${review.ui.layoutType}`,
    `**Visual Hierarchy:** ${review.ui.visualHierarchy}`,
    `**Spacing:** ${review.ui.spacing}`,
    "",
    "### Colors",
    ...review.ui.colorUsage.map((c) => `- ${c}`),
    "",
    "## Quality Assessment",
    "",
    "### Strengths",
    ...review.quality.strengths.map((s) => `- ✅ ${s}`),
    "",
    "### Concerns",
    ...review.quality.concerns.map((c) => `- ⚠️ ${c}`),
    "",
    "### Opportunities",
    ...review.quality.opportunities.map((o) => `- 💡 ${o}`),
  ];

  return lines.filter((l) => l !== "").join("\n");
}

/**
 * Generate markdown from site context output.
 */
function generateSiteContextMarkdown(context: SiteContextOutput): string {
  const lines: string[] = [
    `# Site Context Synthesis`,
    "",
    `**Base URL:** ${context.baseUrl}`,
    `**Pages Analyzed:** ${context.pagesAnalyzed}`,
    `**Timestamp:** ${context.timestamp}`,
    "",
    "## Site Structure",
    "",
    "### Information Architecture",
    context.siteStructure.informationArchitecture,
    "",
    "### Navigation",
    `**Primary Nav Items:** ${context.siteStructure.navigation.primaryNav.length}`,
    "",
    "### User Journeys",
    ...context.siteStructure.userJourneys.map(
      (j) =>
        `- **${j.name}**: ${j.steps.length} steps${j.frictionPoints && j.frictionPoints.length > 0 ? ` (${j.frictionPoints.length} friction points)` : ""}`
    ),
    "",
    "## Brand Consistency",
    "",
    `**Visual Language:** ${context.brandConsistency.visualLanguage}`,
    `**Tone:** ${context.brandConsistency.tone}`,
    `**Typography System:** ${context.brandConsistency.typographySystem}`,
    "",
    "### Color Palette",
    ...context.brandConsistency.colorPalette.map((c) => `- ${c}`),
    "",
    "## Content Strategy",
    "",
    "### Messaging Themes",
    ...context.contentStrategy.messagingThemes.map((t) => `- ${t}`),
    "",
    "### CTA Patterns",
    ...context.contentStrategy.ctaPatterns.map((p) => `- ${p}`),
    "",
    "## Cross-Page Issues",
    "",
    ...context.crossPageIssues.map(
      (issue) =>
        `- **[${issue.type}]** (${issue.severity}): ${issue.description}\n  Affected: ${issue.affectedPages.join(", ")}`
    ),
    "",
    "## Overall Assessment",
    "",
    context.overallAssessment,
  ];

  return lines.join("\n");
}

/**
 * Generate markdown from page optimization output.
 */
function generateOptimizationMarkdown(opt: PageOptimizationOutput): string {
  const lines: string[] = [
    `# Page Optimization: ${opt.url}`,
    "",
    `**Page ID:** ${opt.pageId}`,
    `**Breakpoint:** ${opt.breakpoint}`,
    `**Priority Score:** ${opt.priorityScore}/100`,
    `**Timestamp:** ${opt.timestamp}`,
    "",
    "## Page Purpose",
    "",
    `**Purpose:** ${opt.purpose}`,
    `**Target Audience:** ${opt.targetAudience}`,
    "",
    "### Conversion Goals",
    ...opt.conversionGoals.map((g) => `- ${g}`),
    "",
    "## Strengths",
    "",
    ...opt.strengths
      .map((s) => [
        `### ${s.title}`,
        s.description,
        `**Evidence:** ${s.evidence.join("; ")}`,
        s.businessImpact ? `**Business Impact:** ${s.businessImpact}` : "",
        "",
      ])
      .flat(),
    "",
    "## Weaknesses",
    "",
    ...opt.weaknesses
      .map((w) => [
        `### ${w.title}`,
        w.description,
        `**Evidence:** ${w.evidence.join("; ")}`,
        w.businessImpact ? `**Business Impact:** ${w.businessImpact}` : "",
        w.siteContextRelevance ? `**Site Context:** ${w.siteContextRelevance}` : "",
        "",
      ])
      .flat(),
    "",
    "## Optimization Opportunities",
    "",
    ...opt.optimizationOpportunities
      .map((o) => [
        `### ${o.title}`,
        o.description,
        `**Expected Impact:** ${o.expectedImpact}`,
        `**Effort:** ${o.effort}`,
        "**Recommendations:**",
        ...o.recommendations.map((r) => `- ${r}`),
        "",
      ])
      .flat(),
    "",
    "## Quick Wins",
    "",
    ...opt.quickWins.map((w) => `- ${w}`),
  ];

  return lines.filter((l) => l !== "").join("\n");
}

/**
 * Generate markdown from enhanced design critique output.
 */
function generateEnhancedCritiqueMarkdown(critique: EnhancedDesignCritiqueOutput): string {
  const lines: string[] = [
    `# Enhanced Design Critique: ${critique.url}`,
    "",
    `**Page ID:** ${critique.pageId}`,
    `**Breakpoint:** ${critique.breakpoint}`,
    `**Overall Score:** ${critique.overallScore}/100`,
    `**Timestamp:** ${critique.timestamp}`,
    "",
    "## Top Priorities",
    "",
    ...critique.topPriorities.map(
      (p) =>
        `${p.rank}. **${p.title}** (${p.impact} impact, ${p.effort})\n   ${p.description}\n   _From: ${p.fromSection}_`
    ),
    "",
    "## Quick Wins",
    "",
    ...critique.quickWins.map((w) => `- ${w}`),
    "",
    "---",
    "",
  ];

  // Add section summaries
  const sections = critique.sections;

  if (sections.A_pageSummary) {
    lines.push("## A. Page Summary");
    lines.push("");
    lines.push(`**Purpose Clarity:** ${sections.A_pageSummary.purposeClarity}`);
    lines.push(`**Primary Action:** ${sections.A_pageSummary.primaryAction}`);
    lines.push(`**Target Audience:** ${sections.A_pageSummary.targetAudience}`);
    lines.push("");
  }

  if (sections.B_visualHierarchy) {
    lines.push("## B. Visual Hierarchy");
    lines.push("");
    lines.push(`**Eye Flow:** ${sections.B_visualHierarchy.eyeFlowPath}`);
    lines.push(`**Rating:** ${sections.B_visualHierarchy.rating}`);
    lines.push("");
  }

  if (sections.Q_accessibility) {
    lines.push("## Q. Accessibility");
    lines.push("");
    lines.push(`**Overall Estimate:** ${sections.Q_accessibility.overallEstimate}`);
    if (sections.Q_accessibility.colorContrastIssues.length > 0) {
      lines.push("**Contrast Issues:**");
      lines.push(...sections.Q_accessibility.colorContrastIssues.map((i) => `- ${i}`));
    }
    lines.push("");
  }

  return lines.join("\n");
}

// =============================================================================
// Main Command Function
// =============================================================================

/**
 * Run the design-review command.
 *
 * @param options - Command options
 * @returns Promise resolving to DesignReviewResult
 */
export async function runDesignReview(
  options: Partial<DesignReviewOptions> = {}
): Promise<DesignReviewResult> {
  const startTime = Date.now();
  const errors: string[] = [];

  // Parse and validate options
  const opts = DesignReviewOptionsSchema.parse(options);
  const runId = generateRunId();
  const gitInfo = getGitInfo(opts);

  console.log(REVIEW_BANNER);
  console.log(`Run ID: ${runId}`);
  console.log(`Mode: ${opts.mode}`);
  console.log("");

  try {
    // 1. Load config
    const config = await loadConfig({ configPath: opts.configPath });
    const environment = opts.environment || getEnvironment();
    const target = getTargetConfig(config, environment);

    if (!target || !target.baseUrl) {
      throw new Error(`No target URL configured for environment: ${environment}`);
    }

    console.log(`Target: ${target.baseUrl}`);
    console.log(`Environment: ${environment}`);
    console.log("");

    // 2. Get pages to analyze
    // Use explicit pages if provided, otherwise config, otherwise default to homepage
    const configuredPages = opts.pages?.length
      ? opts.pages
      : config.pages?.length
        ? config.pages
        : null;
    const pages = configuredPages || [
      { path: "/", pageType: "landing" as const, breakpoints: ["desktop" as const], skip: false },
    ];

    console.log(`Pages to analyze: ${pages.length}`);

    // 3. Ensure output directory exists (append timestamp if requested)
    let outputDir = path.resolve(opts.outputDir);
    if (opts.timestamp) {
      const timestampSuffix = generateTimestamp();
      outputDir = path.join(outputDir, timestampSuffix);
      console.log(`Output directory (timestamped): ${outputDir}`);
    }
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // 4. Initialize capture orchestrator
    console.log("\n📸 Capturing pages...");
    const orchestrator = new CaptureOrchestrator({
      baseUrl: target.baseUrl,
      pages,
      outputDir: path.join(outputDir, "evidence"),
      environment,
      gitRef: opts.gitRef,
      stabilityOptions: {
        disableAnimations: true,
        disableTransitions: true,
        waitForFonts: true,
      },
    });

    // 5. Capture pages
    let evidencePack: EvidencePack;
    try {
      evidencePack = await orchestrator.captureWithEvidence();
    } finally {
      await orchestrator.close();
    }

    console.log(`✓ Captured ${evidencePack.captures.length} screenshot(s)`);

    // 5.5 Run multi-phase review (if enabled)
    // Create file sequencer to number output files in generation order
    const fileSequencer = new FileSequencer();
    let multiPhaseResult: Awaited<ReturnType<typeof runMultiPhaseReview>> | null = null;

    if (opts.multiPhaseReview && evidencePack.captures.length > 0) {
      console.log("\n🔬 Running multi-phase design review...");
      multiPhaseResult = await runMultiPhaseReview(evidencePack, outputDir, {
        parallelPageReviews: opts.parallelPageReviews,
        skipPhases: opts.skipPhases || [],
        critiqueDepth: opts.critiqueDepth,
        verbose: opts.verbose,
        fileSequencer,
      });
      console.log(
        `✓ Multi-phase review complete: ${multiPhaseResult.enhancedCritiques.length} critiques, avg score ${multiPhaseResult.averageScore}/100`
      );
    } else if (!opts.multiPhaseReview) {
      console.log("\n⏭️  Multi-phase review disabled (use --multi-phase to enable)");
    }

    // 5b. Run copy analysis track (parallel to visual review)
    let copyAnalysisResult: CopyAnalysisTrackOutput | null = null;

    if (opts.copyAnalysis && evidencePack.captures.length > 0) {
      console.log("\n📝 Running copy analysis track...");
      copyAnalysisResult = await runCopyAnalysisTrack(evidencePack, outputDir, {
        parallelPageAnalyses: opts.parallelPageReviews,
        skipPhases: opts.skipCopyPhases || [],
        analysisDepth: opts.critiqueDepth,
        targetAudience: opts.targetAudience,
        industry: opts.industry,
        businessType: opts.businessType,
        brandName: opts.brandName,
        verbose: opts.verbose,
        writeFile: (filePath: string, content: string) => writeFile(filePath, content, fileSequencer),
      });
      console.log(
        `✓ Copy analysis complete: ${copyAnalysisResult.pageCopyAnalyses.length} pages, avg score ${copyAnalysisResult.averageCopyScore}/100 → ${copyAnalysisResult.averageProjectedScore}/100`
      );
    } else if (!opts.copyAnalysis) {
      console.log("\n⏭️  Copy analysis disabled (use --copy-analysis to enable)");
    }

    // 6. Run checkers
    console.log("\n🔍 Running checkers...");
    const enabledCheckers = opts.enabledCheckers || getAvailableCheckers();
    const checkResults: CaptureCheckResult[] = [];

    console.log(`  Enabled checkers: ${enabledCheckers.join(", ")}`);

    if (evidencePack.captures.length === 0) {
      console.log("  ⚠️  No captures available - skipping checkers");
      console.log("     This may indicate a screenshot capture failure.");
      console.log("     Check that your target URL is accessible.");
    } else {
      // NOTE: Page-based checkers (axe, contrast, touch-target) require a live browser session.
      // For this version, we create placeholder results and report console/network issues from captures.
      // TODO: In production, integrate checkers with CaptureOrchestrator to run during capture phase.
      console.log("  ⚠️  Page-based checkers require live browser - using capture metadata only");

      for (const capture of evidencePack.captures) {
        console.log(`  Processing ${capture.path} at ${capture.breakpoint}...`);

        // Extract issues from console logs if available
        const consoleIssues: DetectedIssue[] = [];
        const now = new Date().toISOString();
        if (capture.console?.entries) {
          for (const entry of capture.console.entries) {
            if (entry.level === "error") {
              consoleIssues.push({
                stableId: `console-error-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                fingerprints: {
                  tier1: `console:error`,
                  tier2: entry.text.slice(0, 50),
                  tier3: entry.source || "unknown",
                },
                checkerName: "console",
                ruleId: "console-error",
                severity: "medium" as const,
                category: "console", // Console error issues
                message: entry.text.slice(0, 200),
                url: capture.url,
                breakpoint: capture.breakpoint,
                lastSeenAt: now,
                acknowledged: false,
              });
            }
          }
        }

        const totalSummary = {
          critical: 0,
          high: 0,
          medium: consoleIssues.length,
          low: 0,
          info: 0,
          total: consoleIssues.length,
        };

        checkResults.push({
          captureId: `${capture.path}:${capture.breakpoint}`,
          url: capture.url,
          breakpoint: capture.breakpoint,
          checkerResults:
            consoleIssues.length > 0
              ? [
                  {
                    checkerName: "console",
                    success: true,
                    issues: consoleIssues,
                    summary: totalSummary,
                    execution: {
                      startedAt: new Date().toISOString(),
                      completedAt: new Date().toISOString(),
                      durationMs: 0,
                      url: capture.url,
                      breakpoint: capture.breakpoint,
                    },
                  },
                ]
              : [],
          totalSummary,
          checkedAt: new Date().toISOString(),
        });
      }
    }

    const totalIssuesFound = checkResults.reduce((sum, r) => sum + r.totalSummary.total, 0);
    console.log(
      `✓ Processed ${evidencePack.captures.length} capture(s), found ${totalIssuesFound} issue(s) from metadata`
    );

    // 7. Load and compare to baseline (if exists)
    console.log("\n📊 Comparing to baseline...");
    let baselineComparison: BaselineComparison | undefined;
    let baselineManifest: BaselineManifest | undefined;

    const baselineDir = path.resolve(opts.baselineDir);
    if (fs.existsSync(baselineDir)) {
      try {
        const baselineManager = createBaselineManager(baselineDir);
        baselineManifest = await baselineManager.loadBaseline();
        if (baselineManifest) {
          // Compare evidence packs
          baselineComparison = await baselineManager.compareToBaseline({
            currentEvidencePacks: [evidencePack],
            currentCheckerResults: checkResults,
          });
          console.log(`✓ Compared to baseline v${baselineManifest.version}`);
        }
      } catch (err) {
        console.log(`  No baseline found or comparison failed: ${err}`);
      }
    } else {
      console.log("  No baseline directory found - skipping comparison");
    }

    // 8. Run inspiration comparison (compare against curated gallery designs)
    let inspirationResult: SmartInspirationResult | null = null;
    let inspirationReportPath: string | undefined;

    if (opts.inspiration) {
      console.log("\n✨ Running inspiration comparison...");
      console.log("  Comparing against top-rated designs from curated galleries");

      // Build screenshot list for inspiration comparison
      // Note: screenshot.path is relative to artifactBaseDir, so we need to resolve the full path
      const screenshotsForInspiration = evidencePack.captures.map((capture) => ({
        url: capture.url,
        path: path.resolve(evidencePack.artifactBaseDir, capture.screenshot.path),
        title: pages.find((p) => capture.url.includes(p.path))?.pageType,
      }));

      inspirationResult = await runInspirationComparison(
        target.baseUrl,
        screenshotsForInspiration,
        {
          industry: opts.industry,
          tone: opts.tone,
          brandReferences: opts.brandReferences,
          minQualityScore: opts.minQualityScore,
          galleryCandidatesPath: opts.galleryCandidatesPath,
          verbose: opts.verbose,
        }
      );

      if (inspirationResult) {
        // Generate inspiration report
        const inspirationMarkdown = generateInspirationReportMarkdown(inspirationResult, {
          industry: opts.industry,
          tone: opts.tone,
          siteUrl: target.baseUrl,
        });
        inspirationReportPath = path.join(outputDir, "inspiration.md");
        writeFile(inspirationReportPath, inspirationMarkdown, fileSequencer);
        console.log(`✓ Wrote ${inspirationReportPath}`);
      }
    } else {
      console.log("\n✨ Skipping inspiration comparison (use --inspiration to enable)");
    }

    // 9. Generate critique report
    console.log("\n📝 Generating critique...");
    const critiqueMarkdown = generateCritiqueMarkdown(checkResults, outputDir);
    const critiqueReportPath = path.join(outputDir, "critique.md");
    writeFile(critiqueReportPath, critiqueMarkdown, fileSequencer);
    console.log(`✓ Wrote ${critiqueReportPath}`);

    // 10. Generate synthesis report
    console.log("\n🔬 Synthesizing recommendations...");
    const { markdown: synthesisMarkdown, synthesis } = generateSynthesisMarkdown(
      checkResults,
      baselineComparison,
      outputDir,
      multiPhaseResult
    );
    const synthesisReportPath = path.join(outputDir, "synthesis.md");
    writeFile(synthesisReportPath, synthesisMarkdown, fileSequencer);
    console.log(`✓ Wrote ${synthesisReportPath}`);

    // 11. Generate implementation plan (if requested)
    let implementationPlanPath: string | undefined;
    let plan: PlanningOutput | undefined;

    if (opts.includePlan) {
      console.log("\n📋 Creating implementation plan...");
      const { markdown: planMarkdown, plan: generatedPlan } = generateImplementationPlanMarkdown(
        synthesis,
        opts.maxPlanTasks
      );
      implementationPlanPath = path.join(outputDir, "implementation-plan.md");
      writeFile(implementationPlanPath, planMarkdown, fileSequencer);
      plan = generatedPlan;
      console.log(`✓ Wrote ${implementationPlanPath}`);

      // Save plan to run metadata for dashboard display
      try {
        const implementationPlan = convertToImplementationPlan(generatedPlan, runId, synthesis);
        runManager.setPlan(runId, implementationPlan);
        console.log(`✓ Saved implementation plan to run metadata (${implementationPlan.items.length} items)`);
      } catch (planSaveError) {
        console.warn(`⚠️ Failed to save plan to run metadata:`, planSaveError);
      }
    }

    // 12. Aggregate all issues for the report
    const allIssues: DetectedIssue[] = [];
    for (const result of checkResults) {
      for (const checker of result.checkerResults) {
        allIssues.push(...checker.issues);
      }
    }

    // Add issues from multi-phase review (site context, critiques, optimizations)
    // This ensures the report summary includes all identified issues
    const multiPhaseIssuesForReport = extractIssuesFromMultiPhaseReview(multiPhaseResult);
    allIssues.push(...multiPhaseIssuesForReport);

    const reportItems = issuesToReportItems(allIssues, baselineComparison);
    const summary = calculateSummary(
      reportItems,
      pages.length,
      enabledCheckers,
      baselineComparison
    );

    // 13. Create run metadata
    const endTime = Date.now();
    const metadata = createRunMetadata({
      runId,
      mode: opts.mode,
      environment,
      startedAt: new Date(startTime).toISOString(),
      completedAt: new Date(endTime).toISOString(),
      durationMs: endTime - startTime,
      git: {
        branch: gitInfo.branch,
        commit: gitInfo.commit,
      },
    });

    // 14. Create artifacts manifest
    const artifacts: ArtifactFile[] = [
      {
        type: "markdown-report",
        name: "Design Critique",
        path: "critique.md",
      },
      {
        type: "markdown-report",
        name: "Synthesis Report",
        path: "synthesis.md",
      },
    ];

    if (inspirationReportPath) {
      artifacts.push({
        type: "markdown-report",
        name: "Design Inspiration",
        path: "inspiration.md",
      });
    }

    if (implementationPlanPath) {
      artifacts.push({
        type: "markdown-report",
        name: "Implementation Plan",
        path: "implementation-plan.md",
      });
    }

    const artifactManifest = createArtifactManifest(runId, outputDir, artifacts);

    // 15. Create and write full report
    const report = createReviewReport(metadata, summary, reportItems);
    report.artifacts = artifactManifest;
    report.baselineVersion = baselineManifest?.version;

    // Generate markdown report
    console.log("\n📄 Generating reports...");
    const mdResult = generateMarkdownReport(report, {
      outputDir,
      filename: "design-review-report.md",
      sequencePrefix: fileSequencer.nextPrefix(),
    });

    // Generate PR comment
    const prResult = generatePRComment(report, {
      outputDir,
      sequencePrefix: fileSequencer.nextPrefix(),
    });

    console.log(`✓ Wrote ${mdResult.reportPath}`);
    console.log(`✓ Wrote ${prResult.reportPath}`);

    // 16. Print summary
    console.log("\n");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("                     DESIGN REVIEW COMPLETE                     ");
    console.log("═══════════════════════════════════════════════════════════════");
    console.log("");
    console.log(`  Pages analyzed: ${pages.length}`);
    console.log(`  Total issues: ${summary.totalIssues}`);
    console.log(`  Critical: ${summary.bySeverity.critical}`);
    console.log(`  High: ${summary.bySeverity.high}`);
    console.log(`  Regressions: ${summary.regressions}`);

    // Show inspiration summary if available
    if (inspirationResult) {
      console.log("");
      console.log("  Inspiration Comparison:");
      console.log(`    Industry: ${opts.industry}`);
      console.log(`    Tone: ${opts.tone}`);
      console.log(`    References compared: ${opts.brandReferences}`);
      if (
        inspirationResult.pageTypeInspirations &&
        inspirationResult.pageTypeInspirations.length > 0
      ) {
        const firstInsp = inspirationResult.pageTypeInspirations[0];
        const gap = firstInsp.comparison?.summary?.overallGap || "unknown";
        console.log(`    Design gap: ${gap}`);
      }
    }

    console.log("");
    console.log(`  Gate: ${summary.gatePassed ? "✅ PASSED" : "❌ FAILED"}`);
    if (summary.gateMessage) {
      console.log(`  ${summary.gateMessage}`);
    }
    console.log("");
    console.log("  Output files:");
    console.log(`    - ${critiqueReportPath}`);
    console.log(`    - ${synthesisReportPath}`);
    if (inspirationReportPath) {
      console.log(`    - ${inspirationReportPath}`);
    }
    if (implementationPlanPath) {
      console.log(`    - ${implementationPlanPath}`);
    }
    console.log(`    - ${mdResult.reportPath}`);
    console.log(`    - ${prResult.reportPath}`);
    console.log("");
    console.log(`  Duration: ${Math.round((endTime - startTime) / 1000)}s`);
    console.log("");
    console.log("  Next steps:");
    if (inspirationReportPath) {
      console.log("    1. Review the inspiration report for design improvement ideas");
      console.log("    2. Review the implementation plan for issue fixes");
      console.log("    3. For auto-fixable issues: npm run designforge:autofix --dry-run");
      console.log("    4. For manual fixes: follow implementation-plan.md");
    } else {
      console.log("    1. Review the implementation plan");
      console.log("    2. For auto-fixable issues: npm run designforge:autofix --dry-run");
      console.log("    3. For manual fixes: follow implementation-plan.md");
    }
    console.log("═══════════════════════════════════════════════════════════════");

    // Calculate inspiration metrics for result
    let designGapAssessment: "none" | "minor" | "moderate" | "significant" | undefined;
    let topBorrowedTechniques: string[] | undefined;

    if (inspirationResult) {
      // Extract design gap from first page type inspiration
      if (
        inspirationResult.pageTypeInspirations &&
        inspirationResult.pageTypeInspirations.length > 0
      ) {
        const gap = inspirationResult.pageTypeInspirations[0].comparison?.summary?.overallGap;
        if (gap === "none" || gap === "minor" || gap === "moderate" || gap === "significant") {
          designGapAssessment = gap;
        }
      }

      // Collect top borrowed techniques
      topBorrowedTechniques = [];
      for (const pageInsp of inspirationResult.pageTypeInspirations || []) {
        for (const tech of pageInsp.borrowableTechniques || []) {
          if (topBorrowedTechniques.length < 5) {
            topBorrowedTechniques.push(tech.technique);
          }
        }
      }
    }

    return {
      success: true,
      mode: opts.mode,
      outputDir,
      pagesAnalyzed: pages.length,
      totalIssues: summary.totalIssues,
      blockers: summary.blockers,
      regressions: summary.regressions,
      gatePassed: summary.gatePassed,
      critiqueReportPath,
      synthesisReportPath,
      implementationPlanPath,
      prCommentPath: prResult.reportPath,
      markdownReportPath: mdResult.reportPath,

      // Inspiration results
      inspirationReportPath,
      inspirationReferencesCompared: inspirationResult ? opts.brandReferences : undefined,
      topBorrowedTechniques,
      designGapAssessment,

      // Multi-phase review results
      multiPhaseReviewEnabled: opts.multiPhaseReview,
      siteContextPath: multiPhaseResult?.paths.siteContext ?? undefined,
      pageReviewPaths: multiPhaseResult?.paths.pageReviews,
      pageOptimizationPaths: multiPhaseResult?.paths.pageOptimizations,
      enhancedCritiquePaths: multiPhaseResult?.paths.enhancedCritiques,
      averageDesignScore: multiPhaseResult?.averageScore,
      multiPhaseTopPriorities: multiPhaseResult?.topPriorities,

      durationMs: endTime - startTime,
      errors,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    errors.push(errorMessage);
    console.error(`\n❌ Error: ${errorMessage}`);

    return {
      success: false,
      mode: opts.mode,
      outputDir: opts.outputDir,
      pagesAnalyzed: 0,
      totalIssues: 0,
      blockers: 0,
      regressions: 0,
      gatePassed: false,
      durationMs: Date.now() - startTime,
      errors,
    };
  }
}

// =============================================================================
// CLI Entry Point
// =============================================================================

/**
 * CLI entry point for design-review command.
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  // Parse simple CLI arguments
  const options: Partial<DesignReviewOptions> = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case "--config":
      case "-c":
        options.configPath = nextArg;
        i++;
        break;
      case "--env":
      case "-e":
        options.environment = nextArg as Environment;
        i++;
        break;
      case "--output":
      case "-o":
        options.outputDir = nextArg;
        i++;
        break;
      case "--baseline":
      case "-b":
        options.baselineDir = nextArg;
        i++;
        break;
      case "--mode":
      case "-m":
        options.mode = nextArg as RunMode;
        i++;
        break;
      case "--no-plan":
        options.includePlan = false;
        break;
      case "--max-tasks":
        options.maxPlanTasks = parseInt(nextArg, 10);
        i++;
        break;
      case "--timestamp":
      case "-t":
        options.timestamp = true;
        break;
      case "--verbose":
      case "-v":
        options.verbose = true;
        break;

      // Inspiration options
      case "--inspiration":
        options.inspiration = true;
        break;
      case "--no-inspiration":
        options.inspiration = false;
        break;
      case "--industry":
        options.industry = nextArg;
        i++;
        break;
      case "--tone":
        options.tone = nextArg;
        i++;
        break;
      case "--brand-references":
        options.brandReferences = parseInt(nextArg, 10);
        i++;
        break;
      case "--min-quality":
        options.minQualityScore = parseFloat(nextArg);
        i++;
        break;
      case "--gallery-candidates":
        options.galleryCandidatesPath = nextArg;
        i++;
        break;

      // Multi-phase review options
      case "--multi-phase":
        options.multiPhaseReview = true;
        break;
      case "--no-multi-phase":
        options.multiPhaseReview = false;
        break;
      case "--parallel-reviews":
        options.parallelPageReviews = parseInt(nextArg, 10);
        i++;
        break;
      case "--skip-phase":
        options.skipPhases = options.skipPhases || [];
        options.skipPhases.push(
          nextArg as "page-review" | "site-context" | "optimization" | "enhanced-critique"
        );
        i++;
        break;
      case "--critique-depth":
        options.critiqueDepth = nextArg as "quick" | "standard" | "comprehensive";
        i++;
        break;
      case "--unlimited-recommendations":
        options.unlimitedRecommendations = true;
        break;
      case "--no-unlimited-recommendations":
        options.unlimitedRecommendations = false;
        break;

      case "--help":
      case "-h":
        console.log(`
Design Review Command

Runs enhanced design review pipeline WITHOUT auto-fix:
  1. Capture pages
  2. [NEW] Multi-phase iterative review (4 phases)
     - Phase 1: Per-page design review (parallel)
     - Phase 2: Site-wide context synthesis
     - Phase 3: Per-page optimization reports (parallel)
     - Phase 4: Enhanced design critique with A-Q sections (parallel)
  3. Run checkers
  4. Compare to baseline
  5. Compare against top-rated designs from curated galleries
  6. Generate critique
  7. Synthesize recommendations (with inspiration context)
  8. Create implementation plan
  9. STOP - no changes made

Usage: npm run designforge:review [options]

Options:
  -c, --config <path>     Path to config file
  -e, --env <env>         Target environment (local, staging, production)
  -o, --output <dir>      Output directory for review artifacts (default: designforge/qa)
  -b, --baseline <dir>    Baseline directory to compare against
  -m, --mode <mode>       Run mode: smoke (quick) or review (full)
  --no-plan               Skip implementation plan generation
  --max-tasks <n>         Maximum tasks in implementation plan (default: 20)
  -t, --timestamp         Append timestamp to output directory
  -v, --verbose           Verbose logging
  -h, --help              Show this help message

Multi-Phase Review Options:
  --multi-phase           Enable multi-phase iterative review (default: enabled)
  --no-multi-phase        Disable multi-phase review
  --parallel-reviews <n>  Number of parallel page reviews (default: 3)
  --skip-phase <phase>    Skip a phase (can be used multiple times)
                          Phases: page-review, site-context, optimization, enhanced-critique
  --critique-depth <d>    Critique depth: quick (1min), standard (2min), comprehensive (3min)
  --unlimited-recommendations  Include all recommendations (default: enabled)

Inspiration Options:
  --inspiration           Enable inspiration comparison (default: enabled)
  --no-inspiration        Disable inspiration comparison
  --industry <name>       Industry for gallery search (default: technology)
                          Examples: mining, finance, healthcare, ecommerce
  --tone <name>           Design tone to match (default: professional)
                          Examples: playful, minimal, bold, elegant
  --brand-references <n>  Number of top designs to compare (default: 5)
  --min-quality <score>   Minimum quality score 0-10 (default: 6)
  --gallery-candidates    Path to pre-loaded gallery JSON file

Output Files:
  designforge/qa/                     # Without --timestamp
  designforge/qa/YYYY-MM-DD_HH-MM-SS/ # With --timestamp
  ├── pages/                  # Per-page artifacts (NEW)
  │   ├── <page-slug>/
  │   │   ├── review.json     # Phase 1: Page review
  │   │   ├── review.md
  │   │   ├── optimization.json    # Phase 3: Optimization
  │   │   ├── optimization.md
  │   │   ├── design-critique.json # Phase 4: Enhanced critique
  │   │   └── design-critique.md
  │   └── ...
  ├── site-context.json       # Phase 2: Site-wide context (NEW)
  ├── site-context.md
  ├── critique.md             # Detailed findings from checkers
  ├── synthesis.md            # Consolidated recommendations
  ├── inspiration.md          # Comparison against gallery references
  ├── implementation-plan.md  # Actionable tasks with acceptance criteria
  ├── design-review-report.md # Full report
  └── pr-comment.md           # Summary for PR comments
`);
        return;
    }
  }

  const result = await runDesignReview(options);

  if (!result.success) {
    process.exit(1);
  }
}
