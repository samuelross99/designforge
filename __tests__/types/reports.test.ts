/**
 * Tests for DesignForge Report Schemas
 *
 * @module designforge/__tests__/types/reports
 */

import { describe, it, expect } from 'vitest';
import {
  REPORT_SCHEMA_VERSION,
  ReportSchemaVersionSchema,
  RunGitInfoSchema,
  RunCIInfoSchema,
  RunMetadataSchema,
  PriorityBreakdownSchema,
  IssueReportItemSchema,
  SeverityCountsSchema,
  CategoryCountsSchema,
  StatusCountsSchema,
  ReportSummarySchema,
  PageAnalysisSchema,
  ArtifactFileSchema,
  ArtifactManifestSchema,
  ReviewReportSchema,
  PRCommentSummarySchema,
  createEmptySeverityCounts,
  createEmptyStatusCounts,
  createRunMetadata,
  createEmptyReportSummary,
  createArtifactManifest,
  createReviewReport,
  createPRCommentSummary,
  type RunMetadata,
  type ReportSummary,
  type IssueReportItem,
  type ReviewReport,
} from '../../lib/types/reports';

describe('Report Schemas', () => {
  // ==========================================================================
  // Schema Version
  // ==========================================================================

  describe('REPORT_SCHEMA_VERSION', () => {
    it('should be a valid semver string', () => {
      expect(REPORT_SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it('should parse valid semver versions', () => {
      expect(ReportSchemaVersionSchema.parse('1.0.0')).toBe('1.0.0');
      expect(ReportSchemaVersionSchema.parse('2.10.3')).toBe('2.10.3');
    });

    it('should reject invalid versions', () => {
      expect(() => ReportSchemaVersionSchema.parse('1.0')).toThrow();
      expect(() => ReportSchemaVersionSchema.parse('v1.0.0')).toThrow();
      expect(() => ReportSchemaVersionSchema.parse('1.0.0-beta')).toThrow();
    });
  });

  // ==========================================================================
  // Run Metadata
  // ==========================================================================

  describe('RunGitInfoSchema', () => {
    it('should parse git info', () => {
      const gitInfo = RunGitInfoSchema.parse({
        branch: 'main',
        commit: 'abc123',
        ref: 'refs/heads/main',
        isDirty: false,
        remoteUrl: 'https://github.com/org/repo.git',
      });

      expect(gitInfo.branch).toBe('main');
      expect(gitInfo.commit).toBe('abc123');
      expect(gitInfo.isDirty).toBe(false);
    });

    it('should allow empty git info', () => {
      const gitInfo = RunGitInfoSchema.parse({});
      expect(gitInfo).toEqual({});
    });
  });

  describe('RunCIInfoSchema', () => {
    it('should parse CI info', () => {
      const ciInfo = RunCIInfoSchema.parse({
        provider: 'github',
        jobName: 'design-review',
        runNumber: '123',
        prNumber: 456,
        prBranch: 'feature/test',
        runUrl: 'https://github.com/org/repo/actions/runs/123',
      });

      expect(ciInfo.provider).toBe('github');
      expect(ciInfo.prNumber).toBe(456);
    });
  });

  describe('RunMetadataSchema', () => {
    it('should parse complete run metadata', () => {
      const metadata = RunMetadataSchema.parse({
        runId: 'run-123',
        mode: 'review',
        environment: 'staging',
        git: { branch: 'main', commit: 'abc123' },
        ci: { provider: 'github', prNumber: 42 },
        startedAt: '2026-01-08T10:00:00.000Z',
        completedAt: '2026-01-08T10:05:00.000Z',
        durationMs: 300000,
        designForgeVersion: '1.0.0',
        nodeVersion: 'v20.10.0',
      });

      expect(metadata.runId).toBe('run-123');
      expect(metadata.mode).toBe('review');
      expect(metadata.durationMs).toBe(300000);
    });

    it('should parse minimal run metadata', () => {
      const metadata = RunMetadataSchema.parse({
        runId: 'run-456',
        mode: 'smoke',
        environment: 'local',
        startedAt: '2026-01-08T10:00:00.000Z',
        completedAt: '2026-01-08T10:00:30.000Z',
        durationMs: 30000,
      });

      expect(metadata.runId).toBe('run-456');
      expect(metadata.git).toBeUndefined();
      expect(metadata.ci).toBeUndefined();
    });
  });

  // ==========================================================================
  // Issue Report Item
  // ==========================================================================

  describe('PriorityBreakdownSchema', () => {
    it('should parse priority breakdown', () => {
      const breakdown = PriorityBreakdownSchema.parse({
        total: 205,
        severityScore: 100,
        categoryScore: 30,
        pageTypeScore: 25,
        statusBoost: 50,
      });

      expect(breakdown.total).toBe(205);
      expect(breakdown.severityScore).toBe(100);
    });
  });

  describe('IssueReportItemSchema', () => {
    it('should parse issue report item with extended fields', () => {
      const issue = IssueReportItemSchema.parse({
        // Base DetectedIssue fields
        stableId: 'issue-123',
        fingerprints: {
          tier1: 'tier1-hash',
          tier2: 'tier2-hash',
          tier3: 'tier3-hash',
        },
        checkerName: 'axe',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
        ruleId: 'color-contrast',
        severity: 'critical',
        category: 'accessibility',
        message: 'Low contrast detected',
        url: 'https://example.com/',
        breakpoint: 'desktop',
        // Extended report fields
        extendedStatus: 'regression',
        priorityScore: 205,
        isBlocker: true,
        instanceCount: 3,
        affectedBreakpoints: ['mobile', 'tablet', 'desktop'],
      });

      expect(issue.stableId).toBe('issue-123');
      expect(issue.extendedStatus).toBe('regression');
      expect(issue.isBlocker).toBe(true);
      expect(issue.instanceCount).toBe(3);
    });

    it('should default instanceCount to 1', () => {
      const issue = IssueReportItemSchema.parse({
        stableId: 'issue-456',
        fingerprints: {
          tier1: 'tier1-hash',
          tier2: 'tier2-hash',
          tier3: 'tier3-hash',
        },
        checkerName: 'contrast',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
        ruleId: 'contrast-ratio',
        severity: 'high',
        category: 'contrast',
        message: 'Contrast ratio too low',
        url: 'https://example.com/about',
        breakpoint: 'mobile',
      });

      expect(issue.instanceCount).toBe(1);
      expect(issue.isBlocker).toBe(false);
    });
  });

  // ==========================================================================
  // Summary Statistics
  // ==========================================================================

  describe('SeverityCountsSchema', () => {
    it('should parse severity counts', () => {
      const counts = SeverityCountsSchema.parse({
        critical: 2,
        high: 5,
        medium: 10,
        low: 15,
        info: 3,
      });

      expect(counts.critical).toBe(2);
      expect(counts.high).toBe(5);
    });

    it('should default missing counts to 0', () => {
      const counts = SeverityCountsSchema.parse({});
      expect(counts.critical).toBe(0);
      expect(counts.high).toBe(0);
    });
  });

  describe('CategoryCountsSchema', () => {
    it('should parse category counts', () => {
      const counts = CategoryCountsSchema.parse({
        accessibility: 5,
        contrast: 3,
        typography: 2,
      });

      expect(counts.accessibility).toBe(5);
      expect(counts.contrast).toBe(3);
    });
  });

  describe('StatusCountsSchema', () => {
    it('should parse status counts with defaults', () => {
      const counts = StatusCountsSchema.parse({
        new: 5,
        regression: 2,
      });

      expect(counts.new).toBe(5);
      expect(counts.regression).toBe(2);
      expect(counts.resolved).toBe(0);
      expect(counts['known-debt']).toBe(0);
    });
  });

  describe('ReportSummarySchema', () => {
    it('should parse complete report summary', () => {
      const summary = ReportSummarySchema.parse({
        totalIssues: 35,
        blockers: 2,
        regressions: 3,
        newIssues: 10,
        resolvedIssues: 5,
        bySeverity: { critical: 2, high: 8, medium: 15, low: 10, info: 0 },
        byCategory: { accessibility: 10, contrast: 5, typography: 20 },
        byStatus: { new: 10, resolved: 5, regression: 3, unchanged: 17, accepted: 0, 'known-debt': 0, waived: 0 },
        pagesAnalyzed: 10,
        breakpointsTested: ['mobile', 'tablet', 'desktop'],
        checkersExecuted: ['axe', 'contrast', 'heading'],
        aiGatingTriggered: true,
        aiDecisions: 3,
        gatePassed: false,
        gateMessage: 'Blockers detected',
      });

      expect(summary.totalIssues).toBe(35);
      expect(summary.blockers).toBe(2);
      expect(summary.aiGatingTriggered).toBe(true);
      expect(summary.gatePassed).toBe(false);
    });
  });

  // ==========================================================================
  // Page Analysis
  // ==========================================================================

  describe('PageAnalysisSchema', () => {
    it('should parse page analysis', () => {
      const page = PageAnalysisSchema.parse({
        url: 'https://example.com/products',
        path: '/products',
        pageType: 'product',
        breakpoints: ['mobile', 'desktop'],
        issueCount: 3,
        issues: [
          {
            stableId: 'issue-1',
            fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
            checkerName: 'axe',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
            ruleId: 'aria-required',
            severity: 'high',
            category: 'accessibility',
            message: 'Missing aria label',
            url: 'https://example.com/products',
            breakpoint: 'mobile',
          },
        ],
        hasBlockers: false,
        hasVisualChanges: true,
        hasLayoutDrift: false,
        durationMs: 5000,
      });

      expect(page.pageType).toBe('product');
      expect(page.issueCount).toBe(3);
      expect(page.hasVisualChanges).toBe(true);
    });
  });

  // ==========================================================================
  // Artifact Manifest
  // ==========================================================================

  describe('ArtifactFileSchema', () => {
    it('should parse artifact file reference', () => {
      const artifact = ArtifactFileSchema.parse({
        type: 'screenshot',
        name: 'homepage-desktop.png',
        path: 'screenshots/homepage-desktop.png',
        sizeBytes: 150000,
        mimeType: 'image/png',
        hash: 'sha256-abc123',
        url: 'https://example.com/',
        breakpoint: 'desktop',
        createdAt: '2026-01-08T10:00:00.000Z',
      });

      expect(artifact.type).toBe('screenshot');
      expect(artifact.path).toBe('screenshots/homepage-desktop.png');
      expect(artifact.breakpoint).toBe('desktop');
    });

    it('should parse minimal artifact file', () => {
      const artifact = ArtifactFileSchema.parse({
        type: 'json-report',
        name: 'report.json',
        path: 'report.json',
      });

      expect(artifact.type).toBe('json-report');
      expect(artifact.sizeBytes).toBeUndefined();
    });
  });

  describe('ArtifactManifestSchema', () => {
    it('should parse artifact manifest', () => {
      const manifest = ArtifactManifestSchema.parse({
        schemaVersion: '1.0.0',
        runId: 'run-123',
        outputDir: './designforge/qa',
        artifacts: [
          { type: 'screenshot', name: 'home.png', path: 'screenshots/home.png', sizeBytes: 100000 },
          { type: 'screenshot', name: 'about.png', path: 'screenshots/about.png', sizeBytes: 120000 },
          { type: 'diff-image', name: 'home-diff.png', path: 'diffs/home-diff.png', sizeBytes: 50000 },
          { type: 'json-report', name: 'report.json', path: 'report.json', sizeBytes: 25000 },
        ],
        totalSizeBytes: 295000,
        countsByType: { screenshot: 2, 'diff-image': 1, 'json-report': 1 },
        generatedAt: '2026-01-08T10:05:00.000Z',
      });

      expect(manifest.artifacts.length).toBe(4);
      expect(manifest.totalSizeBytes).toBe(295000);
      expect(manifest.countsByType['screenshot']).toBe(2);
    });
  });

  // ==========================================================================
  // Review Report
  // ==========================================================================

  describe('ReviewReportSchema', () => {
    it('should parse complete review report', () => {
      const report = ReviewReportSchema.parse({
        schemaVersion: '1.0.0',
        metadata: {
          runId: 'run-789',
          mode: 'review',
          environment: 'staging',
          git: { branch: 'feature/test', commit: 'def456' },
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:05:00.000Z',
          durationMs: 300000,
        },
        summary: {
          totalIssues: 10,
          blockers: 1,
          regressions: 2,
          newIssues: 3,
          resolvedIssues: 1,
          bySeverity: { critical: 1, high: 3, medium: 4, low: 2, info: 0 },
          pagesAnalyzed: 5,
          breakpointsTested: ['mobile', 'desktop'],
          checkersExecuted: ['axe', 'contrast'],
          gatePassed: false,
        },
        issues: [
          {
            stableId: 'issue-1',
            fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
            checkerName: 'axe',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
            ruleId: 'color-contrast',
            severity: 'critical',
            category: 'accessibility',
            message: 'Critical contrast issue',
            url: 'https://example.com/',
            breakpoint: 'mobile',
            isBlocker: true,
          },
        ],
        baselineVersion: '1.2.0',
        notes: 'Regression detected on homepage',
      });

      expect(report.schemaVersion).toBe('1.0.0');
      expect(report.summary.totalIssues).toBe(10);
      expect(report.issues.length).toBe(1);
      expect(report.issues[0].isBlocker).toBe(true);
      expect(report.baselineVersion).toBe('1.2.0');
    });

    it('should parse minimal review report', () => {
      const report = ReviewReportSchema.parse({
        schemaVersion: '1.0.0',
        metadata: {
          runId: 'run-000',
          mode: 'smoke',
          environment: 'local',
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:00:10.000Z',
          durationMs: 10000,
        },
        summary: {
          totalIssues: 0,
          blockers: 0,
          regressions: 0,
          newIssues: 0,
          resolvedIssues: 0,
          bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
          pagesAnalyzed: 1,
          breakpointsTested: ['desktop'],
          checkersExecuted: ['axe'],
          gatePassed: true,
        },
        issues: [],
      });

      expect(report.issues.length).toBe(0);
      expect(report.summary.gatePassed).toBe(true);
    });
  });

  // ==========================================================================
  // PR Comment Summary
  // ==========================================================================

  describe('PRCommentSummarySchema', () => {
    it('should parse PR comment summary', () => {
      const summary = PRCommentSummarySchema.parse({
        passed: false,
        statusText: 'Failed',
        totalIssues: 15,
        blockers: 2,
        critical: 2,
        high: 5,
        newIssues: 8,
        regressions: 3,
        pagesAnalyzed: 10,
        mode: 'review',
        durationSec: 120,
        topIssues: [
          { severity: 'critical', category: 'accessibility', message: 'Critical issue', isBlocker: true },
          { severity: 'high', category: 'contrast', message: 'High contrast issue', url: 'https://example.com/' },
        ],
        reportUrl: 'https://github.com/org/repo/actions/runs/123/artifacts',
        commitSha: 'abc123',
        aiGatingTriggered: true,
      });

      expect(summary.passed).toBe(false);
      expect(summary.blockers).toBe(2);
      expect(summary.topIssues.length).toBe(2);
      expect(summary.topIssues[0].isBlocker).toBe(true);
    });

    it('should limit topIssues to 10', () => {
      const tooManyIssues = Array(15).fill(null).map((_, i) => ({
        severity: 'medium' as const,
        category: 'other' as const,
        message: `Issue ${i}`,
      }));

      expect(() => PRCommentSummarySchema.parse({
        passed: true,
        statusText: 'Passed',
        totalIssues: 15,
        blockers: 0,
        critical: 0,
        high: 0,
        newIssues: 15,
        regressions: 0,
        pagesAnalyzed: 5,
        mode: 'smoke',
        durationSec: 60,
        topIssues: tooManyIssues,
      })).toThrow();
    });
  });

  // ==========================================================================
  // Factory Functions
  // ==========================================================================

  describe('createEmptySeverityCounts', () => {
    it('should create empty severity counts', () => {
      const counts = createEmptySeverityCounts();
      expect(counts.critical).toBe(0);
      expect(counts.high).toBe(0);
      expect(counts.medium).toBe(0);
      expect(counts.low).toBe(0);
      expect(counts.info).toBe(0);
    });
  });

  describe('createEmptyStatusCounts', () => {
    it('should create empty status counts', () => {
      const counts = createEmptyStatusCounts();
      expect(counts.new).toBe(0);
      expect(counts.resolved).toBe(0);
      expect(counts.regression).toBe(0);
      expect(counts.unchanged).toBe(0);
      expect(counts.accepted).toBe(0);
      expect(counts['known-debt']).toBe(0);
      expect(counts.waived).toBe(0);
    });
  });

  describe('createRunMetadata', () => {
    it('should create run metadata with defaults', () => {
      const metadata = createRunMetadata({
        runId: 'test-run',
        mode: 'review',
        environment: 'staging',
      });

      expect(metadata.runId).toBe('test-run');
      expect(metadata.mode).toBe('review');
      expect(metadata.durationMs).toBe(0);
      expect(metadata.startedAt).toBeDefined();
      expect(metadata.completedAt).toBeDefined();
    });

    it('should override defaults with provided values', () => {
      const metadata = createRunMetadata({
        runId: 'test-run-2',
        mode: 'audit',
        environment: 'production',
        durationMs: 5000,
        designForgeVersion: '2.0.0',
      });

      expect(metadata.durationMs).toBe(5000);
      expect(metadata.designForgeVersion).toBe('2.0.0');
    });
  });

  describe('createEmptyReportSummary', () => {
    it('should create empty report summary', () => {
      const summary = createEmptyReportSummary();

      expect(summary.totalIssues).toBe(0);
      expect(summary.blockers).toBe(0);
      expect(summary.gatePassed).toBe(true);
      expect(summary.bySeverity.critical).toBe(0);
    });

    it('should allow partial overrides', () => {
      const summary = createEmptyReportSummary({
        totalIssues: 5,
        gatePassed: false,
      });

      expect(summary.totalIssues).toBe(5);
      expect(summary.gatePassed).toBe(false);
    });
  });

  describe('createArtifactManifest', () => {
    it('should create artifact manifest', () => {
      const manifest = createArtifactManifest('run-123', './output', [
        { type: 'screenshot', name: 'home.png', path: 'screenshots/home.png', sizeBytes: 100000 },
        { type: 'screenshot', name: 'about.png', path: 'screenshots/about.png', sizeBytes: 50000 },
        { type: 'json-report', name: 'report.json', path: 'report.json', sizeBytes: 10000 },
      ]);

      expect(manifest.runId).toBe('run-123');
      expect(manifest.outputDir).toBe('./output');
      expect(manifest.artifacts.length).toBe(3);
      expect(manifest.totalSizeBytes).toBe(160000);
      expect(manifest.countsByType['screenshot']).toBe(2);
      expect(manifest.countsByType['json-report']).toBe(1);
    });

    it('should create empty manifest', () => {
      const manifest = createArtifactManifest('run-empty', './output');

      expect(manifest.artifacts.length).toBe(0);
      expect(manifest.totalSizeBytes).toBe(0);
    });
  });

  describe('createReviewReport', () => {
    it('should create review report', () => {
      const metadata = createRunMetadata({
        runId: 'test-report',
        mode: 'review',
        environment: 'staging',
      });
      const summary = createEmptyReportSummary({ totalIssues: 1, gatePassed: false });
      const issues: IssueReportItem[] = [{
        stableId: 'issue-1',
        fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
        checkerName: 'axe',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
        ruleId: 'test-rule',
        severity: 'high',
        category: 'accessibility',
        message: 'Test issue',
        url: 'https://example.com/',
        breakpoint: 'desktop',
        isBlocker: false,
        instanceCount: 1,
        acknowledged: false,
      }];

      const report = createReviewReport(metadata, summary, issues);

      expect(report.schemaVersion).toBe(REPORT_SCHEMA_VERSION);
      expect(report.metadata.runId).toBe('test-report');
      expect(report.summary.totalIssues).toBe(1);
      expect(report.issues.length).toBe(1);
    });
  });

  describe('createPRCommentSummary', () => {
    it('should create PR comment summary from report', () => {
      const metadata = createRunMetadata({
        runId: 'pr-test',
        mode: 'review',
        environment: 'staging',
        git: { commit: 'abc123', branch: 'feature/test' },
      });
      const summary: ReportSummary = {
        totalIssues: 5,
        blockers: 1,
        regressions: 1,
        newIssues: 2,
        resolvedIssues: 1,
        bySeverity: { critical: 1, high: 2, medium: 1, low: 1, info: 0 },
        pagesAnalyzed: 3,
        breakpointsTested: ['mobile', 'desktop'],
        checkersExecuted: ['axe'],
        aiGatingTriggered: true,
        gatePassed: false,
      };
      const issues: IssueReportItem[] = [
        {
          stableId: 'i1',
          fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
          checkerName: 'axe',
          lastSeenAt: '2026-01-08T10:00:00.000Z',
          ruleId: 'contrast',
          severity: 'critical',
          category: 'accessibility',
          message: 'Critical issue',
          url: 'https://example.com/',
          breakpoint: 'mobile',
          isBlocker: true,
          instanceCount: 1,
          acknowledged: false,
        },
        {
          stableId: 'i2',
          fingerprints: { tier1: 't1b', tier2: 't2b', tier3: 't3b' },
          checkerName: 'axe',
          lastSeenAt: '2026-01-08T10:00:00.000Z',
          ruleId: 'aria',
          severity: 'high',
          category: 'accessibility',
          message: 'High issue',
          url: 'https://example.com/about',
          breakpoint: 'desktop',
          isBlocker: false,
          instanceCount: 1,
          acknowledged: false,
        },
      ];

      const report: ReviewReport = {
        schemaVersion: REPORT_SCHEMA_VERSION,
        metadata,
        summary,
        issues,
      };

      const prSummary = createPRCommentSummary(report, {
        reportUrl: 'https://example.com/report',
        topIssueCount: 2,
      });

      expect(prSummary.passed).toBe(false);
      expect(prSummary.blockers).toBe(1);
      expect(prSummary.critical).toBe(1);
      expect(prSummary.topIssues.length).toBe(2);
      expect(prSummary.topIssues[0].isBlocker).toBe(true);
      expect(prSummary.reportUrl).toBe('https://example.com/report');
      expect(prSummary.commitSha).toBe('abc123');
      expect(prSummary.aiGatingTriggered).toBe(true);
    });
  });

  // ==========================================================================
  // Acceptance Criteria: Full Run Representation
  // ==========================================================================

  describe('Acceptance: Schemas can represent a full run with links to screenshots/diffs and evidence packs', () => {
    it('should represent a complete design review run', () => {
      // This test validates the acceptance criteria by creating a realistic full report
      const fullReport = ReviewReportSchema.parse({
        schemaVersion: '1.0.0',
        metadata: {
          runId: 'full-run-test-123',
          mode: 'review',
          environment: 'staging',
          git: {
            branch: 'feature/new-homepage',
            commit: 'abc123def456',
            ref: 'refs/pull/42/head',
            isDirty: false,
            remoteUrl: 'https://github.com/acme/website.git',
          },
          ci: {
            provider: 'github',
            jobName: 'design-review',
            runNumber: '789',
            prNumber: 42,
            prBranch: 'feature/new-homepage',
            runUrl: 'https://github.com/acme/website/actions/runs/789',
          },
          startedAt: '2026-01-08T10:00:00.000Z',
          completedAt: '2026-01-08T10:10:00.000Z',
          durationMs: 600000,
          designForgeVersion: '1.0.0',
          nodeVersion: 'v20.10.0',
          machineId: 'github-runner-1',
        },
        summary: {
          totalIssues: 15,
          blockers: 2,
          regressions: 3,
          newIssues: 8,
          resolvedIssues: 4,
          bySeverity: { critical: 2, high: 5, medium: 6, low: 2, info: 0 },
          byCategory: { accessibility: 8, contrast: 4, typography: 3 },
          byStatus: { new: 8, resolved: 4, regression: 3, unchanged: 0, accepted: 0, 'known-debt': 0, waived: 0 },
          pagesAnalyzed: 10,
          breakpointsTested: ['mobile', 'tablet', 'desktop'],
          checkersExecuted: ['axe', 'contrast', 'heading', 'touch-target', 'seo'],
          aiGatingTriggered: true,
          aiDecisions: 5,
          gatePassed: false,
          gateMessage: '2 blockers detected, AI gating triggered on 5 regions',
        },
        issues: [
          {
            stableId: 'issue-critical-1',
            fingerprints: { tier1: 'critical-t1', tier2: 'critical-t2', tier3: 'critical-t3' },
            checkerName: 'axe',
        lastSeenAt: '2026-01-08T10:00:00.000Z',
            ruleId: 'color-contrast',
            severity: 'critical',
            category: 'accessibility',
            message: 'Elements must have sufficient color contrast',
            url: 'https://staging.example.com/',
            breakpoint: 'mobile',
            pageType: 'landing',
            extendedStatus: 'regression',
            priorityScore: 205,
            priorityBreakdown: {
              total: 205,
              severityScore: 100,
              categoryScore: 30,
              pageTypeScore: 25,
              statusBoost: 50,
            },
            isBlocker: true,
            instanceCount: 3,
            affectedBreakpoints: ['mobile', 'tablet', 'desktop'],
            evidence: {
              htmlSnippet: '<button class="cta">Sign Up</button>',
              computedStyles: { color: '#777777', backgroundColor: '#ffffff' },
            },
            fix: {
              suggestion: 'Change text color to #595959 or darker',
              effort: 'trivial',
              automated: true,
            },
          },
        ],
        pages: [
          {
            url: 'https://staging.example.com/',
            path: '/',
            pageType: 'landing',
            breakpoints: ['mobile', 'tablet', 'desktop'],
            issueCount: 5,
            issues: [],
            hasBlockers: true,
            hasVisualChanges: true,
            hasLayoutDrift: false,
            durationMs: 45000,
          },
          {
            url: 'https://staging.example.com/products',
            path: '/products',
            pageType: 'product',
            breakpoints: ['mobile', 'tablet', 'desktop'],
            issueCount: 3,
            issues: [],
            hasBlockers: false,
            hasVisualChanges: true,
            hasLayoutDrift: true,
            durationMs: 52000,
          },
        ],
        artifacts: {
          schemaVersion: '1.0.0',
          runId: 'full-run-test-123',
          outputDir: './designforge/qa/runs/full-run-test-123',
          artifacts: [
            // Screenshots
            { type: 'screenshot', name: 'home-mobile.png', path: 'screenshots/home-mobile.png', sizeBytes: 150000, url: 'https://staging.example.com/', breakpoint: 'mobile' },
            { type: 'screenshot', name: 'home-desktop.png', path: 'screenshots/home-desktop.png', sizeBytes: 250000, url: 'https://staging.example.com/', breakpoint: 'desktop' },
            { type: 'screenshot', name: 'products-mobile.png', path: 'screenshots/products-mobile.png', sizeBytes: 180000, url: 'https://staging.example.com/products', breakpoint: 'mobile' },
            // Diff images
            { type: 'diff-image', name: 'home-mobile-diff.png', path: 'diffs/home-mobile-diff.png', sizeBytes: 50000, url: 'https://staging.example.com/', breakpoint: 'mobile' },
            { type: 'diff-image', name: 'home-desktop-diff.png', path: 'diffs/home-desktop-diff.png', sizeBytes: 75000, url: 'https://staging.example.com/', breakpoint: 'desktop' },
            // Evidence pack
            { type: 'evidence-pack', name: 'evidence-pack.json', path: 'evidence/evidence-pack.json', sizeBytes: 125000 },
            // Reports
            { type: 'json-report', name: 'report.json', path: 'report.json', sizeBytes: 35000 },
            { type: 'markdown-report', name: 'report.md', path: 'report.md', sizeBytes: 15000 },
          ],
          totalSizeBytes: 880000,
          countsByType: {
            screenshot: 3,
            'diff-image': 2,
            'evidence-pack': 1,
            'json-report': 1,
            'markdown-report': 1,
          },
          generatedAt: '2026-01-08T10:10:00.000Z',
        },
        baselineVersion: '1.5.0',
        notes: 'PR #42 introduces new homepage design with hero section changes',
      });

      // Verify the complete report structure
      expect(fullReport.schemaVersion).toBe('1.0.0');
      expect(fullReport.metadata.runId).toBe('full-run-test-123');
      expect(fullReport.metadata.git?.commit).toBe('abc123def456');
      expect(fullReport.metadata.ci?.prNumber).toBe(42);
      expect(fullReport.summary.totalIssues).toBe(15);
      expect(fullReport.summary.blockers).toBe(2);
      expect(fullReport.summary.aiGatingTriggered).toBe(true);
      expect(fullReport.issues.length).toBe(1);
      expect(fullReport.issues[0].isBlocker).toBe(true);
      expect(fullReport.pages?.length).toBe(2);
      expect(fullReport.artifacts?.artifacts.length).toBe(8);
      expect(fullReport.artifacts?.countsByType['screenshot']).toBe(3);
      expect(fullReport.artifacts?.countsByType['diff-image']).toBe(2);
      expect(fullReport.artifacts?.countsByType['evidence-pack']).toBe(1);
      expect(fullReport.baselineVersion).toBe('1.5.0');
    });
  });
});
