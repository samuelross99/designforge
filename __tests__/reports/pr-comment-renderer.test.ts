/**
 * Tests for PR Comment Renderer
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as fs from 'node:fs';
import {
  PRCommentRenderer,
  createPRCommentRenderer,
  renderPRComment,
  fitsInGitHubComment,
  getRemainingBudget,
  PR_COMMENT_OUTPUT_DIR,
  PR_COMMENT_FILENAME,
  GITHUB_COMMENT_LIMIT,
  DEFAULT_TOP_ISSUES,
  type PRCommentConfig,
} from '../../lib/reports/pr-comment-renderer';
import type { ReviewReport, IssueReportItem } from '../../lib/types/reports';

// =============================================================================
// Mock fs module
// =============================================================================

vi.mock('node:fs', () => ({
  existsSync: vi.fn().mockReturnValue(true),
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn(),
  readFileSync: vi.fn(),
}));

// =============================================================================
// Test Fixtures
// =============================================================================

function createMockIssue(overrides: Partial<IssueReportItem> = {}): IssueReportItem {
  return {
    stableId: 'issue-1',
    fingerprints: { tier1: 't1', tier2: 't2', tier3: 't3' },
    checkerName: 'axe',
    ruleId: 'color-contrast',
    severity: 'critical',
    category: 'accessibility',
    message: 'Color contrast insufficient',
    url: 'http://localhost:3000/page1',
    selector: '.btn-primary',
    isBlocker: true,
    lastSeenAt: '2024-01-01T00:00:00Z',
    acknowledged: false,
    instanceCount: 1,
    priorityScore: 95,
    help: 'Increase contrast ratio to at least 4.5:1',
    ...overrides,
  };
}

function createMockReport(overrides: Partial<ReviewReport> = {}): ReviewReport {
  return {
    schemaVersion: '1.0.0',
    metadata: {
      mode: 'ci',
      environment: 'test',
      startedAt: '2024-01-01T00:00:00Z',
      completedAt: '2024-01-01T00:01:00Z',
      durationMs: 60000,
      git: {
        branch: 'feature/test',
        commit: 'abc1234def5678',
        commitMessage: 'Test commit',
        author: 'test@example.com',
        isDirty: false,
      },
      ci: {
        isCI: true,
        provider: 'github',
        buildId: '12345',
        prNumber: 42,
      },
    },
    summary: {
      totalIssues: 5,
      blockers: 1,
      regressions: 1,
      newIssues: 2,
      resolvedIssues: 1,
      pagesAnalyzed: 3,
      bySeverity: {
        critical: 1,
        high: 2,
        medium: 1,
        low: 1,
        info: 0,
      },
      byCategory: {
        accessibility: 2,
        performance: 2,
        seo: 1,
      },
      gatePassed: false,
      gateMessage: 'Blockers detected: 1 critical issue',
      aiGatingTriggered: false,
    },
    issues: [
      createMockIssue({ stableId: 'issue-1', severity: 'critical', isBlocker: true, priorityScore: 95 }),
      createMockIssue({ stableId: 'issue-2', ruleId: 'image-alt', severity: 'high', message: 'Image missing alt text', isBlocker: false, priorityScore: 80 }),
      createMockIssue({ stableId: 'issue-3', ruleId: 'lcp', checkerName: 'lighthouse', severity: 'high', category: 'performance', message: 'LCP exceeds threshold', isBlocker: false, priorityScore: 75 }),
      createMockIssue({ stableId: 'issue-4', ruleId: 'cls', checkerName: 'lighthouse', severity: 'medium', category: 'performance', message: 'Cumulative Layout Shift too high', isBlocker: false, priorityScore: 60 }),
      createMockIssue({ stableId: 'issue-5', ruleId: 'meta-description', checkerName: 'seo', severity: 'low', category: 'seo', message: 'Meta description missing', isBlocker: false, priorityScore: 40 }),
    ],
    artifacts: {
      schemaVersion: '1.0.0',
      generatedAt: '2024-01-01T00:01:00Z',
      artifacts: [
        { type: 'screenshot', path: 'qa/screenshots/page1.png', hash: 'abc123', sizeBytes: 50000 },
        { type: 'screenshot', path: 'qa/screenshots/page2.png', hash: 'def456', sizeBytes: 45000 },
        { type: 'diff-image', path: 'qa/diffs/page1-diff.png', hash: 'ghi789', sizeBytes: 30000 },
      ],
      totalSizeBytes: 125000,
      countsByType: { screenshot: 2, 'diff-image': 1 },
    },
    ...overrides,
  } as ReviewReport;
}

// =============================================================================
// Tests
// =============================================================================

describe('PRCommentRenderer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor and defaults', () => {
    it('should use default configuration', () => {
      const renderer = new PRCommentRenderer();
      expect(renderer.getOutputDir()).toBe(PR_COMMENT_OUTPUT_DIR);
      expect(renderer.getFilename()).toBe(PR_COMMENT_FILENAME);
      expect(renderer.getMaxSize()).toBe(GITHUB_COMMENT_LIMIT);
    });

    it('should accept custom configuration', () => {
      const config: PRCommentConfig = {
        outputDir: 'custom/output',
        filename: 'custom-comment.md',
        maxSize: 50000,
        maxTopIssues: 5,
      };
      const renderer = new PRCommentRenderer(config);
      expect(renderer.getOutputDir()).toBe('custom/output');
      expect(renderer.getFilename()).toBe('custom-comment.md');
      expect(renderer.getMaxSize()).toBe(50000);
    });
  });

  describe('render()', () => {
    it('should generate PR comment with all sections', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.success).toBe(true);
      expect(result.content).toContain('DesignForge');
      expect(result.content).toContain('Quality Gate Failed');
      expect(result.sizeChars).toBeGreaterThan(0);
      expect(result.wasTruncated).toBe(false);
    });

    it('should include header with branch and commit', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('`feature/test`');
      expect(result.content).toContain('`abc1234`'); // First 7 chars of commit
    });

    it('should include quick stats', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('**5** issues');
      expect(result.content).toContain('**1** blockers');
      expect(result.content).toContain('**3** pages');
    });

    it('should include severity breakdown', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toMatch(/🔴\s*1/);
      expect(result.content).toMatch(/🟠\s*2/);
      expect(result.content).toMatch(/🟡\s*1/);
      expect(result.content).toMatch(/🔵\s*1/);
    });

    it('should include gate message', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Blockers detected');
    });

    it('should include top issues', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Top Issues');
      expect(result.content).toContain('Color contrast insufficient');
      expect(result.content).toContain('[BLOCKER]');
      expect(result.content).toContain('`color-contrast`');
    });

    it('should include help text for issues', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Increase contrast ratio');
    });

    it('should include artifact summary', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Artifacts');
      expect(result.content).toContain('screenshot');
    });

    it('should include report links when configured', () => {
      const renderer = new PRCommentRenderer({
        htmlReportUrl: '/artifacts/report.html',
        jsonReportUrl: '/artifacts/report.json',
      });
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('HTML Report');
      expect(result.content).toContain('JSON Report');
      expect(result.content).toContain('/artifacts/report.html');
    });

    it('should include footer with duration', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Generated by DesignForge');
      expect(result.content).toContain('60s');
    });

    it('should write file to correct path', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      renderer.render(report);

      expect(fs.writeFileSync).toHaveBeenCalled();
      const call = vi.mocked(fs.writeFileSync).mock.calls[0];
      expect(call[0]).toContain('pr-comment.md');
    });
  });

  describe('deterministic output', () => {
    it('should produce identical output for same input', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();

      const result1 = renderer.render(report);
      const result2 = renderer.render(report);

      expect(result1.content).toBe(result2.content);
    });

    it('should sort issues deterministically by stableId when scores match', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport({
        issues: [
          createMockIssue({ stableId: 'z-issue', ruleId: 'rule-z', message: 'Issue Z', priorityScore: 80, isBlocker: false }),
          createMockIssue({ stableId: 'a-issue', ruleId: 'rule-a', message: 'Issue A', priorityScore: 80, isBlocker: false }),
        ],
      });

      const result = renderer.render(report);

      // A should come before Z due to stableId sort
      const indexA = result.content.indexOf('Issue A');
      const indexZ = result.content.indexOf('Issue Z');
      expect(indexA).toBeLessThan(indexZ);
    });
  });

  describe('issue sorting', () => {
    it('should sort blockers first', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport({
        issues: [
          createMockIssue({ stableId: 'issue-1', severity: 'critical', message: 'Non-blocker issue', isBlocker: false }),
          createMockIssue({ stableId: 'issue-2', severity: 'low', message: 'Blocker issue', isBlocker: true }),
        ],
      });

      const result = renderer.render(report);
      const blockerIndex = result.content.indexOf('Blocker issue');
      const nonBlockerIndex = result.content.indexOf('Non-blocker issue');

      expect(blockerIndex).toBeLessThan(nonBlockerIndex);
    });

    it('should sort by priority score', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport({
        issues: [
          createMockIssue({ stableId: 'issue-1', severity: 'high', message: 'Low priority', priorityScore: 50, isBlocker: false }),
          createMockIssue({ stableId: 'issue-2', severity: 'high', message: 'High priority', priorityScore: 90, isBlocker: false }),
        ],
      });

      const result = renderer.render(report);
      const highIndex = result.content.indexOf('High priority');
      const lowIndex = result.content.indexOf('Low priority');

      expect(highIndex).toBeLessThan(lowIndex);
    });

    it('should limit to maxTopIssues', () => {
      const renderer = new PRCommentRenderer({ maxTopIssues: 2 });
      const report = createMockReport();
      const result = renderer.render(report);

      // Should only show 2 issues
      const issueMatches = result.content.match(/- [🔴🟠🟡🔵⚪]/g);
      expect(issueMatches?.length).toBe(2);
    });
  });

  describe('truncation', () => {
    it('should truncate content exceeding maxSize', () => {
      const renderer = new PRCommentRenderer({ maxSize: 500 });
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.wasTruncated).toBe(true);
      expect(result.sizeChars).toBeLessThanOrEqual(500);
      expect(result.content).toContain('Truncated');
    });

    it('should not truncate when under limit', () => {
      const renderer = new PRCommentRenderer({ maxSize: 100000 });
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.wasTruncated).toBe(false);
    });
  });

  describe('gate status rendering', () => {
    it('should show passed status with checkmark', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport({
        summary: {
          ...createMockReport().summary,
          gatePassed: true,
          gateMessage: 'All checks passed',
        },
      });
      const result = renderer.render(report);

      expect(result.content).toContain('✅');
      expect(result.content).toContain('Quality Gate Passed');
    });

    it('should show failed status with X', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('❌');
      expect(result.content).toContain('Quality Gate Failed');
    });
  });

  describe('edge cases', () => {
    it('should handle empty issues', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport({
        issues: [],
        summary: {
          ...createMockReport().summary,
          totalIssues: 0,
          blockers: 0,
          bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
        },
      });
      const result = renderer.render(report);

      expect(result.success).toBe(true);
      expect(result.content).not.toContain('Top Issues');
    });

    it('should handle missing git info', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      delete report.metadata.git;
      const result = renderer.render(report);

      expect(result.success).toBe(true);
      expect(result.content).not.toContain('Branch:');
    });

    it('should handle missing artifacts', () => {
      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      delete report.artifacts;
      const result = renderer.render(report);

      expect(result.success).toBe(true);
      expect(result.content).not.toContain('**Artifacts:**');
    });

    it('should handle custom footer text', () => {
      const renderer = new PRCommentRenderer({
        footerText: 'Custom footer message',
      });
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).toContain('Custom footer message');
    });

    it('should exclude artifact summary when disabled', () => {
      const renderer = new PRCommentRenderer({
        includeArtifactSummary: false,
      });
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.content).not.toContain('**Artifacts:**');
    });
  });

  describe('error handling', () => {
    it('should handle write errors gracefully', () => {
      vi.mocked(fs.writeFileSync).mockImplementationOnce(() => {
        throw new Error('Permission denied');
      });

      const renderer = new PRCommentRenderer();
      const report = createMockReport();
      const result = renderer.render(report);

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0]).toContain('Permission denied');
    });
  });
});

describe('Factory functions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createPRCommentRenderer', () => {
    it('should create renderer with defaults', () => {
      const renderer = createPRCommentRenderer();
      expect(renderer).toBeInstanceOf(PRCommentRenderer);
      expect(renderer.getOutputDir()).toBe(PR_COMMENT_OUTPUT_DIR);
    });

    it('should create renderer with config', () => {
      const renderer = createPRCommentRenderer({ maxTopIssues: 5 });
      expect(renderer).toBeInstanceOf(PRCommentRenderer);
    });
  });

  describe('renderPRComment', () => {
    it('should render in one call', () => {
      const report = createMockReport();
      const result = renderPRComment(report);

      expect(result.success).toBe(true);
      expect(result.content).toContain('DesignForge');
    });

    it('should accept config', () => {
      const report = createMockReport();
      const result = renderPRComment(report, { maxTopIssues: 3 });

      expect(result.success).toBe(true);
    });
  });
});

describe('Utility functions', () => {
  describe('fitsInGitHubComment', () => {
    it('should return true for content under limit', () => {
      expect(fitsInGitHubComment('short content')).toBe(true);
    });

    it('should return false for content over limit', () => {
      const longContent = 'x'.repeat(GITHUB_COMMENT_LIMIT + 1);
      expect(fitsInGitHubComment(longContent)).toBe(false);
    });

    it('should return true for content exactly at limit', () => {
      const exactContent = 'x'.repeat(GITHUB_COMMENT_LIMIT);
      expect(fitsInGitHubComment(exactContent)).toBe(true);
    });
  });

  describe('getRemainingBudget', () => {
    it('should calculate remaining budget', () => {
      expect(getRemainingBudget('hello', 100)).toBe(95);
    });

    it('should return 0 for content over limit', () => {
      expect(getRemainingBudget('hello world', 5)).toBe(0);
    });

    it('should use default limit', () => {
      expect(getRemainingBudget('test')).toBe(GITHUB_COMMENT_LIMIT - 4);
    });
  });
});

describe('Constants', () => {
  it('should export PR_COMMENT_OUTPUT_DIR', () => {
    expect(PR_COMMENT_OUTPUT_DIR).toBe('designforge/qa');
  });

  it('should export PR_COMMENT_FILENAME', () => {
    expect(PR_COMMENT_FILENAME).toBe('pr-comment.md');
  });

  it('should export GITHUB_COMMENT_LIMIT', () => {
    expect(GITHUB_COMMENT_LIMIT).toBe(60000);
  });

  it('should export DEFAULT_TOP_ISSUES', () => {
    expect(DEFAULT_TOP_ISSUES).toBe(10);
  });
});

describe('Acceptance criteria', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should produce deterministic output', () => {
    const report = createMockReport();

    // Render twice
    const result1 = renderPRComment(report);
    const result2 = renderPRComment(report);

    // Should be identical
    expect(result1.content).toBe(result2.content);
  });

  it('should stay under 65k chars for reasonable issue set', () => {
    // Create report with many issues
    const manyIssues: IssueReportItem[] = [];
    for (let i = 0; i < 100; i++) {
      manyIssues.push(createMockIssue({
        stableId: `issue-${i}`,
        ruleId: `rule-${i}`,
        severity: i % 5 === 0 ? 'critical' : i % 4 === 0 ? 'high' : 'medium',
        message: `Test issue number ${i} with a somewhat long description`,
        url: `http://localhost:3000/page${i}`,
        selector: `.selector-${i}`,
        isBlocker: i < 3,
        priorityScore: 100 - i,
        help: `Fix by doing something specific for issue ${i}`,
      }));
    }

    const report = createMockReport({ issues: manyIssues });
    const result = renderPRComment(report);

    expect(result.success).toBe(true);
    expect(result.sizeChars).toBeLessThan(65535); // GitHub's actual limit
    expect(result.sizeChars).toBeLessThanOrEqual(GITHUB_COMMENT_LIMIT);
  });

  it('should include compact summary', () => {
    const report = createMockReport();
    const result = renderPRComment(report);

    // Should have summary stats in compact format
    expect(result.content).toMatch(/\*\*\d+\*\* issues/);
    expect(result.content).toMatch(/\*\*\d+\*\* blockers/);
    expect(result.content).toMatch(/\*\*\d+\*\* pages/);
  });

  it('should include top N issues', () => {
    const report = createMockReport();
    const result = renderPRComment(report);

    expect(result.content).toContain('Top Issues');
    expect(result.content).toContain('Color contrast insufficient');
  });

  it('should include artifact links when configured', () => {
    const report = createMockReport();
    const result = renderPRComment(report, {
      htmlReportUrl: '/qa/report.html',
      jsonReportUrl: '/qa/report.json',
    });

    expect(result.content).toContain('[HTML Report]');
    expect(result.content).toContain('[JSON Report]');
    expect(result.content).toContain('/qa/report.html');
    expect(result.content).toContain('/qa/report.json');
  });

  it('should output to qa/pr-comment.md', () => {
    const report = createMockReport();
    const result = renderPRComment(report);

    expect(result.outputPath).toContain('pr-comment.md');
    expect(fs.writeFileSync).toHaveBeenCalled();
  });
});
