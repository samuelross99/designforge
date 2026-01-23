/**
 * DesignForge Baseline Schema Tests
 */

import { describe, it, expect } from 'vitest';
import {
  BaselineManifestSchema,
  BaselineEntrySchema,
  BaselineComparisonSchema,
  BaselineSourceSchema,
  ArtifactReferenceSchema,
  BaselineBreakpointCaptureSchema,
  ScreenshotDiffSchema,
  LayoutDiffSchema,
  PageComparisonSchema,
  ComparedIssueSchema,
  CreateBaselineOptionsSchema,
  PromoteBaselineOptionsSchema,
  type BaselineManifest,
  type BaselineEntry,
  type BaselineComparison,
} from '../../lib/types/baseline';

describe('Baseline Schemas', () => {
  describe('ArtifactReferenceSchema', () => {
    it('validates a valid artifact reference', () => {
      const reference = {
        path: 'screenshots/home-desktop.png',
        hash: 'abc123def456',
        sizeBytes: 12345,
      };

      const result = ArtifactReferenceSchema.parse(reference);
      expect(result.path).toBe('screenshots/home-desktop.png');
      expect(result.hash).toBe('abc123def456');
      expect(result.sizeBytes).toBe(12345);
    });

    it('rejects negative size', () => {
      expect(() =>
        ArtifactReferenceSchema.parse({
          path: 'test.png',
          hash: 'abc',
          sizeBytes: -1,
        })
      ).toThrow();
    });
  });

  describe('BaselineBreakpointCaptureSchema', () => {
    it('validates a valid breakpoint capture', () => {
      const capture = {
        breakpoint: 'desktop',
        viewportWidth: 1280,
        screenshot: {
          path: 'screenshots/home-desktop.png',
          hash: 'abc123',
          sizeBytes: 50000,
        },
        layoutHash: 'layout123',
        capturedAt: new Date().toISOString(),
      };

      const result = BaselineBreakpointCaptureSchema.parse(capture);
      expect(result.breakpoint).toBe('desktop');
      expect(result.viewportWidth).toBe(1280);
      expect(result.layoutHash).toBe('layout123');
    });

    it('allows optional dom and layout references', () => {
      const capture = {
        breakpoint: 'mobile',
        viewportWidth: 375,
        screenshot: {
          path: 'screenshots/home-mobile.png',
          hash: 'def456',
          sizeBytes: 30000,
        },
        capturedAt: new Date().toISOString(),
      };

      const result = BaselineBreakpointCaptureSchema.parse(capture);
      expect(result.dom).toBeUndefined();
      expect(result.layout).toBeUndefined();
    });
  });

  describe('BaselineEntrySchema', () => {
    it('validates a complete baseline entry', () => {
      const entry = {
        url: 'http://localhost:3000/',
        path: '/',
        pageType: 'landing',
        captures: [
          {
            breakpoint: 'desktop',
            viewportWidth: 1280,
            screenshot: {
              path: 'screenshots/home-desktop.png',
              hash: 'abc123',
              sizeBytes: 50000,
            },
            capturedAt: new Date().toISOString(),
          },
          {
            breakpoint: 'mobile',
            viewportWidth: 375,
            screenshot: {
              path: 'screenshots/home-mobile.png',
              hash: 'def456',
              sizeBytes: 30000,
            },
            capturedAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const result = BaselineEntrySchema.parse(entry);
      expect(result.url).toBe('http://localhost:3000/');
      expect(result.path).toBe('/');
      expect(result.captures.length).toBe(2);
    });
  });

  describe('BaselineSourceSchema', () => {
    it('validates source with git info', () => {
      const source = {
        baseUrl: 'http://localhost:3000',
        environment: 'local',
        gitRef: {
          sha: 'abc123def456',
          branch: 'main',
          dirty: false,
        },
        gitBranch: 'main',
      };

      const result = BaselineSourceSchema.parse(source);
      expect(result.environment).toBe('local');
      expect(result.gitRef?.sha).toBe('abc123def456');
    });

    it('validates source without git info', () => {
      const source = {
        baseUrl: 'http://localhost:3000',
        environment: 'staging',
      };

      const result = BaselineSourceSchema.parse(source);
      expect(result.gitRef).toBeUndefined();
    });
  });

  describe('BaselineManifestSchema', () => {
    const createValidManifest = (): unknown => ({
      schemaVersion: 1,
      version: '1.0.0',
      name: 'Test Baseline',
      source: {
        baseUrl: 'http://localhost:3000',
        environment: 'local',
      },
      pages: [
        {
          url: 'http://localhost:3000/',
          path: '/',
          pageType: 'landing',
          captures: [
            {
              breakpoint: 'desktop',
              viewportWidth: 1280,
              screenshot: {
                path: 'screenshots/home-desktop.png',
                hash: 'abc123',
                sizeBytes: 50000,
              },
              capturedAt: new Date().toISOString(),
            },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      masks: [],
      acceptedIssues: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    it('validates a complete manifest', () => {
      const manifest = createValidManifest();
      const result = BaselineManifestSchema.parse(manifest);

      expect(result.schemaVersion).toBe(1);
      expect(result.version).toBe('1.0.0');
      expect(result.name).toBe('Test Baseline');
      expect(result.pages.length).toBe(1);
    });

    it('validates version format (semver)', () => {
      const manifest = createValidManifest() as Record<string, unknown>;
      manifest.version = '2.1.3';

      const result = BaselineManifestSchema.parse(manifest);
      expect(result.version).toBe('2.1.3');
    });

    it('rejects invalid version format', () => {
      const manifest = createValidManifest() as Record<string, unknown>;
      manifest.version = 'invalid';

      expect(() => BaselineManifestSchema.parse(manifest)).toThrow();
    });

    it('includes masks and acceptedIssues with defaults', () => {
      const manifest = createValidManifest() as Record<string, unknown>;
      delete manifest.masks;
      delete manifest.acceptedIssues;

      const result = BaselineManifestSchema.parse(manifest);
      expect(result.masks).toEqual([]);
      expect(result.acceptedIssues).toEqual([]);
    });

    it('validates accepted issues', () => {
      const manifest = createValidManifest() as Record<string, unknown>;
      manifest.acceptedIssues = [
        {
          matchTier: 'tier2',
          fingerprint: 'abc123',
          reason: 'Known issue, will fix in next sprint',
          acceptedBy: 'developer@example.com',
          acceptedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ];

      const result = BaselineManifestSchema.parse(manifest);
      expect(result.acceptedIssues.length).toBe(1);
      expect(result.acceptedIssues[0].matchTier).toBe('tier2');
    });
  });

  describe('ScreenshotDiffSchema', () => {
    it('validates matching screenshots', () => {
      const diff = {
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
        matches: true,
        baselineHash: 'abc123',
        currentHash: 'abc123',
      };

      const result = ScreenshotDiffSchema.parse(diff);
      expect(result.matches).toBe(true);
      expect(result.diffScore).toBeUndefined();
    });

    it('validates non-matching screenshots with diff score', () => {
      const diff = {
        url: 'http://localhost:3000/',
        breakpoint: 'mobile',
        matches: false,
        baselineHash: 'abc123',
        currentHash: 'def456',
        diffScore: 0.15,
        diffImagePath: 'diffs/home-mobile-diff.png',
      };

      const result = ScreenshotDiffSchema.parse(diff);
      expect(result.matches).toBe(false);
      expect(result.diffScore).toBe(0.15);
    });

    it('rejects diff score outside 0-1 range', () => {
      expect(() =>
        ScreenshotDiffSchema.parse({
          url: 'http://localhost:3000/',
          breakpoint: 'desktop',
          matches: false,
          baselineHash: 'abc',
          currentHash: 'def',
          diffScore: 1.5,
        })
      ).toThrow();
    });
  });

  describe('LayoutDiffSchema', () => {
    it('validates layout diff with element counts', () => {
      const diff = {
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
        matches: false,
        baselineHash: 'layout123',
        currentHash: 'layout456',
        driftScore: 0.25,
        addedElements: 3,
        removedElements: 1,
        movedElements: 2,
      };

      const result = LayoutDiffSchema.parse(diff);
      expect(result.driftScore).toBe(0.25);
      expect(result.addedElements).toBe(3);
    });
  });

  describe('ComparedIssueSchema', () => {
    it('validates a new issue', () => {
      const compared = {
        issue: {
          stableId: 'issue123',
          fingerprints: {
            tier1: 'fp1',
            tier2: 'fp2',
            tier3: 'fp3',
          },
          checkerName: 'axe',
          ruleId: 'color-contrast',
          severity: 'high',
          category: 'accessibility',
          url: 'http://localhost:3000/',
          message: 'Element has insufficient color contrast',
          lastSeenAt: new Date().toISOString(),
          acknowledged: false,
        },
        status: 'new',
        wasInBaseline: false,
        isInCurrent: true,
      };

      const result = ComparedIssueSchema.parse(compared);
      expect(result.status).toBe('new');
      expect(result.wasInBaseline).toBe(false);
    });

    it('validates a resolved issue', () => {
      const compared = {
        issue: {
          stableId: 'issue456',
          fingerprints: {
            tier1: 'fp1',
            tier2: 'fp2',
            tier3: 'fp3',
          },
          checkerName: 'seo',
          ruleId: 'missing-description',
          severity: 'medium',
          category: 'seo',
          url: 'http://localhost:3000/',
          message: 'Missing meta description',
          lastSeenAt: new Date().toISOString(),
          acknowledged: false,
        },
        status: 'resolved',
        wasInBaseline: true,
        isInCurrent: false,
        baselineFingerprints: {
          tier1: 'fp1',
          tier2: 'fp2',
          tier3: 'fp3',
        },
      };

      const result = ComparedIssueSchema.parse(compared);
      expect(result.status).toBe('resolved');
      expect(result.wasInBaseline).toBe(true);
      expect(result.baselineFingerprints).toBeDefined();
    });
  });

  describe('BaselineComparisonSchema', () => {
    const createValidComparison = (): unknown => ({
      comparedAt: new Date().toISOString(),
      baselineVersion: '1.0.0',
      issues: [],
      issueSummary: {
        new: 2,
        resolved: 1,
        regressions: 0,
        unchanged: 5,
        accepted: 1,
        totalCurrent: 7,
        totalBaseline: 6,
      },
      pageComparisons: [
        {
          url: 'http://localhost:3000/',
          path: '/',
          screenshotDiffs: [
            {
              url: 'http://localhost:3000/',
              breakpoint: 'desktop',
              matches: true,
              baselineHash: 'abc',
              currentHash: 'abc',
            },
          ],
          layoutDiffs: [
            {
              url: 'http://localhost:3000/',
              breakpoint: 'desktop',
              matches: true,
              baselineHash: 'layout1',
              currentHash: 'layout1',
            },
          ],
          allScreenshotsMatch: true,
          allLayoutsMatch: true,
        },
      ],
      visualSummary: {
        screenshotChanges: 0,
        layoutChanges: 0,
        totalPages: 1,
        unchangedPages: 1,
      },
      hasBlockers: false,
      blockerReasons: [],
    });

    it('validates a complete comparison result', () => {
      const comparison = createValidComparison();
      const result = BaselineComparisonSchema.parse(comparison);

      expect(result.baselineVersion).toBe('1.0.0');
      expect(result.issueSummary.new).toBe(2);
      expect(result.visualSummary.totalPages).toBe(1);
      expect(result.hasBlockers).toBe(false);
    });

    it('validates comparison with blockers', () => {
      const comparison = createValidComparison() as Record<string, unknown>;
      comparison.hasBlockers = true;
      comparison.blockerReasons = [
        '3 new critical accessibility issues',
        '1 regression detected',
      ];

      const result = BaselineComparisonSchema.parse(comparison);
      expect(result.hasBlockers).toBe(true);
      expect(result.blockerReasons.length).toBe(2);
    });
  });

  describe('CreateBaselineOptionsSchema', () => {
    it('applies defaults', () => {
      const options = {
        baseUrl: 'http://localhost:3000',
      };

      const result = CreateBaselineOptionsSchema.parse(options);
      expect(result.version).toBe('1.0.0');
      expect(result.environment).toBe('local');
    });
  });

  describe('PromoteBaselineOptionsSchema', () => {
    it('applies defaults', () => {
      const options = {};

      const result = PromoteBaselineOptionsSchema.parse(options);
      expect(result.bumpType).toBe('patch');
      expect(result.commit).toBe(false);
    });

    it('accepts bump type options', () => {
      const options = {
        bumpType: 'major',
        promotedBy: 'developer@example.com',
        commit: true,
        commitMessage: 'Promote baseline to v2.0.0',
      };

      const result = PromoteBaselineOptionsSchema.parse(options);
      expect(result.bumpType).toBe('major');
      expect(result.commit).toBe(true);
    });
  });
});
