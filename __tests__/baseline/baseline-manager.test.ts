/**
 * DesignForge Baseline Manager Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'path';
import {
  BaselineManager,
  createBaselineManager,
  sanitizeUrlToPath,
  generateScreenshotFilename,
  CreateBaselineParams,
} from '../../lib/baseline/baseline-manager';
import type { EvidencePack, CaptureResult, StabilityMetadata, ScreenshotArtifact } from '../../lib/types/capture';
import type { Breakpoint } from '../../lib/types/config';
import type { AcceptedIssue } from '../../lib/types/checkers';

// Create hoisted mocks that can be used in both the mock and the test
const mockFsPromises = vi.hoisted(() => ({
  mkdir: vi.fn().mockResolvedValue(undefined),
  copyFile: vi.fn().mockResolvedValue(undefined),
  readFile: vi.fn().mockResolvedValue('{}'),
  writeFile: vi.fn().mockResolvedValue(undefined),
  access: vi.fn().mockResolvedValue(undefined),
  stat: vi.fn().mockResolvedValue({ size: 1000 }),
}));

// Mock the fs module
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>();
  return {
    ...actual,
    default: {
      ...actual,
      promises: mockFsPromises,
    },
    promises: mockFsPromises,
  };
});

describe('BaselineManager', () => {
  const testBaselineDir = '/tmp/test-baseline';
  let manager: BaselineManager;

  const createMockScreenshot = (): ScreenshotArtifact => ({
    path: 'screenshots/test.png',
    hash: 'abc123def456',
    sizeBytes: 1024,
    createdAt: new Date().toISOString(),
    width: 1280,
    height: 720,
    format: 'png',
    devicePixelRatio: 1,
  });

  const createMockStability = (): StabilityMetadata => ({
    animationsDisabled: true,
    transitionsDisabled: true,
    timeFrozen: false,
    fontsLoaded: true,
    imagesLoaded: true,
    networkIdle: true,
    stabilizationTimeMs: 100,
  });

  const createMockCapture = (overrides?: Partial<CaptureResult>): CaptureResult => ({
    url: 'http://localhost:3000/',
    path: '/',
    pageType: 'landing',
    breakpoint: 'desktop' as Breakpoint,
    viewportWidth: 1280,
    screenshot: createMockScreenshot(),
    stability: createMockStability(),
    capturedAt: new Date().toISOString(),
    durationMs: 500,
    ...overrides,
  });

  const createMockEvidencePack = (captures: CaptureResult[]): EvidencePack => ({
    id: 'test-pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures,
    masks: [],
    totalDurationMs: 1000,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: '/tmp/captures/',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    manager = new BaselineManager(testBaselineDir);
  });

  describe('sanitizeUrlToPath()', () => {
    it('handles root URL', () => {
      expect(sanitizeUrlToPath('http://localhost:3000/')).toBe('home');
      expect(sanitizeUrlToPath('http://localhost:3000')).toBe('home');
    });

    it('handles simple paths', () => {
      expect(sanitizeUrlToPath('http://localhost:3000/about')).toBe('about');
      expect(sanitizeUrlToPath('http://localhost:3000/contact')).toBe('contact');
    });

    it('handles nested paths', () => {
      expect(sanitizeUrlToPath('http://localhost:3000/products/123')).toBe(
        'products-123'
      );
      expect(sanitizeUrlToPath('http://localhost:3000/blog/2024/post')).toBe(
        'blog-2024-post'
      );
    });

    it('handles trailing slashes', () => {
      expect(sanitizeUrlToPath('http://localhost:3000/about/')).toBe('about');
    });

    it('removes invalid filename characters', () => {
      expect(sanitizeUrlToPath('http://localhost:3000/path?query=1')).toBe(
        'path'
      );
    });

    it('handles production URLs', () => {
      expect(sanitizeUrlToPath('https://example.com/products')).toBe('products');
    });
  });

  describe('generateScreenshotFilename()', () => {
    it('generates filename with breakpoint', () => {
      expect(
        generateScreenshotFilename('http://localhost:3000/', 'desktop')
      ).toBe('home-desktop.png');

      expect(
        generateScreenshotFilename('http://localhost:3000/about', 'mobile')
      ).toBe('about-mobile.png');
    });

    it('generates filename for nested paths', () => {
      expect(
        generateScreenshotFilename('http://localhost:3000/products/123', 'tablet')
      ).toBe('products-123-tablet.png');
    });
  });

  describe('constructor', () => {
    it('stores baseline directory', () => {
      expect(manager.getBaselineDir()).toBe(testBaselineDir);
    });
  });

  describe('getManifestPath()', () => {
    it('returns path to manifest.json', () => {
      expect(manager.getManifestPath()).toBe(
        path.join(testBaselineDir, 'manifest.json')
      );
    });
  });

  describe('createBaseline()', () => {
    it('creates baseline directory structure', async () => {
      const captures = [createMockCapture()];
      const evidencePack = createMockEvidencePack(captures);

      await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
      });

      expect(mockFsPromises.mkdir).toHaveBeenCalledWith(testBaselineDir, {
        recursive: true,
      });
    });

    it('writes manifest file', async () => {
      const captures = [createMockCapture()];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
        version: '1.0.0',
        name: 'Test Baseline',
      });

      expect(mockFsPromises.writeFile).toHaveBeenCalled();
      expect(result.manifest.version).toBe('1.0.0');
      expect(result.manifest.name).toBe('Test Baseline');
    });

    it('groups captures by URL', async () => {
      const captures = [
        createMockCapture({
          url: 'http://localhost:3000/',
          path: '/',
          breakpoint: 'desktop',
        }),
        createMockCapture({
          url: 'http://localhost:3000/',
          path: '/',
          breakpoint: 'mobile',
        }),
        createMockCapture({
          url: 'http://localhost:3000/about',
          path: '/about',
          breakpoint: 'desktop',
        }),
      ];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
      });

      // Should have 2 pages (/ and /about)
      expect(result.pageCount).toBe(2);

      // Home page should have 2 breakpoints
      const homePage = result.manifest.pages.find((p) => p.path === '/');
      expect(homePage?.captures.length).toBe(2);

      // About page should have 1 breakpoint
      const aboutPage = result.manifest.pages.find((p) => p.path === '/about');
      expect(aboutPage?.captures.length).toBe(1);
    });

    it('includes source metadata', async () => {
      const captures = [createMockCapture()];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
        environment: 'staging',
        gitRef: {
          sha: 'abc123',
          branch: 'main',
          dirty: false,
        },
        gitBranch: 'main',
      });

      expect(result.manifest.source.baseUrl).toBe('http://localhost:3000');
      expect(result.manifest.source.environment).toBe('staging');
      expect(result.manifest.source.gitRef?.sha).toBe('abc123');
      expect(result.manifest.source.gitBranch).toBe('main');
    });

    it('returns creation result', async () => {
      const captures = [createMockCapture()];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
      });

      expect(result.baselineDir).toBe(testBaselineDir);
      expect(result.manifestPath).toContain('manifest.json');
      expect(result.pageCount).toBeGreaterThan(0);
    });

    it('sorts pages by path', async () => {
      const captures = [
        createMockCapture({
          url: 'http://localhost:3000/z-page',
          path: '/z-page',
        }),
        createMockCapture({
          url: 'http://localhost:3000/a-page',
          path: '/a-page',
        }),
        createMockCapture({
          url: 'http://localhost:3000/',
          path: '/',
        }),
      ];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
      });

      expect(result.manifest.pages[0].path).toBe('/');
      expect(result.manifest.pages[1].path).toBe('/a-page');
      expect(result.manifest.pages[2].path).toBe('/z-page');
    });

    it('sorts breakpoints within pages', async () => {
      const captures = [
        createMockCapture({
          url: 'http://localhost:3000/',
          breakpoint: 'wide',
        }),
        createMockCapture({
          url: 'http://localhost:3000/',
          breakpoint: 'mobile',
        }),
        createMockCapture({
          url: 'http://localhost:3000/',
          breakpoint: 'desktop',
        }),
      ];
      const evidencePack = createMockEvidencePack(captures);

      const result = await manager.createBaseline({
        evidencePacks: [evidencePack],
        baseUrl: 'http://localhost:3000',
      });

      const page = result.manifest.pages[0];
      expect(page.captures[0].breakpoint).toBe('mobile');
      expect(page.captures[1].breakpoint).toBe('desktop');
      expect(page.captures[2].breakpoint).toBe('wide');
    });
  });

  describe('exists()', () => {
    it('returns true when manifest exists', async () => {
      mockFsPromises.access.mockResolvedValue(undefined);

      const result = await manager.exists();
      expect(result).toBe(true);
    });

    it('returns false when manifest does not exist', async () => {
      mockFsPromises.access.mockRejectedValue(new Error('ENOENT'));

      const result = await manager.exists();
      expect(result).toBe(false);
    });
  });

  describe('loadBaseline()', () => {
    it('loads and parses manifest', async () => {
      const mockManifest = {
        schemaVersion: 1,
        version: '1.0.0',
        source: {
          baseUrl: 'http://localhost:3000',
          environment: 'local',
        },
        pages: [],
        masks: [],
        acceptedIssues: [] as AcceptedIssue[],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.loadBaseline();

      expect(result.version).toBe('1.0.0');
      expect(result.source.environment).toBe('local');
    });

    it('throws error when manifest not found', async () => {
      const error = new Error('ENOENT') as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      mockFsPromises.readFile.mockRejectedValue(error);

      await expect(manager.loadBaseline()).rejects.toThrow(
        'Baseline manifest not found'
      );
    });

    it('throws error on invalid manifest', async () => {
      mockFsPromises.readFile.mockResolvedValue('not json');

      await expect(manager.loadBaseline()).rejects.toThrow(
        'Failed to load baseline manifest'
      );
    });
  });

  describe('compareToBaseline()', () => {
    const createMockManifest = () => ({
      schemaVersion: 1,
      version: '1.0.0',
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
                hash: 'baseline-hash-123',
                sizeBytes: 1024,
              },
              layoutHash: 'layout-hash-baseline',
              capturedAt: new Date().toISOString(),
            },
          ],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
      masks: [],
      acceptedIssues: [] as AcceptedIssue[],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    it('detects screenshot hash changes', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture({
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
      });
      // Change the hash
      currentCapture.screenshot.hash = 'new-hash-456';

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
      });

      expect(result.pageComparisons[0].allScreenshotsMatch).toBe(false);
      expect(result.pageComparisons[0].screenshotDiffs[0].matches).toBe(false);
      expect(result.visualSummary.screenshotChanges).toBe(1);
    });

    it('detects layout hash changes', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture({
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
      });
      // Add layout with different hash
      (currentCapture as unknown as { layout: { layoutHash: string } }).layout = {
        layoutHash: 'new-layout-hash',
      };
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
      });

      expect(result.pageComparisons[0].allLayoutsMatch).toBe(false);
      expect(result.pageComparisons[0].layoutDiffs[0].matches).toBe(false);
      expect(result.visualSummary.layoutChanges).toBe(1);
    });

    it('marks unchanged pages when hashes match', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture({
        url: 'http://localhost:3000/',
        breakpoint: 'desktop',
      });
      // Add layout with matching hash
      (currentCapture as unknown as { layout: { layoutHash: string } }).layout = {
        layoutHash: 'layout-hash-baseline',
      };
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
      });

      expect(result.pageComparisons[0].allScreenshotsMatch).toBe(true);
      expect(result.pageComparisons[0].allLayoutsMatch).toBe(true);
      expect(result.visualSummary.unchangedPages).toBe(1);
    });

    it('classifies new issues correctly', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture();
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const now = new Date().toISOString();
      const mockCheckerResult = {
        captureId: 'capture-1',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        checkerResults: [
          {
            checkerName: 'axe',
            success: true,
            issues: [
              {
                stableId: 'issue-1',
                checkerName: 'axe',
                ruleId: 'color-contrast',
                severity: 'high' as const,
                category: 'contrast' as const,
                message: 'Low contrast',
                url: 'http://localhost:3000/',
                lastSeenAt: now,
                acknowledged: false,
                fingerprints: {
                  tier1: 'tier1-fp',
                  tier2: 'tier2-fp-new',
                  tier3: 'tier3-fp',
                },
              },
            ],
            summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
            execution: {
              startedAt: now,
              completedAt: now,
              durationMs: 100,
              url: 'http://localhost:3000/',
              breakpoint: 'desktop' as const,
            },
            metadata: {},
          },
        ],
        totalSummary: { total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0 },
        checkedAt: now,
      };

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
        currentCheckerResults: [mockCheckerResult],
        baselineIssues: [],
      });

      expect(result.issueSummary.new).toBe(1);
      expect(result.issues[0].status).toBe('new');
    });

    it('classifies regressions correctly', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture();
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const now = new Date().toISOString();
      const mockCheckerResult = {
        captureId: 'capture-1',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        checkerResults: [
          {
            checkerName: 'axe',
            success: true,
            issues: [
              {
                stableId: 'issue-1',
                checkerName: 'axe',
                ruleId: 'color-contrast',
                severity: 'high' as const,
                category: 'contrast' as const,
                message: 'Low contrast',
                url: 'http://localhost:3000/',
                lastSeenAt: now,
                acknowledged: false,
                fingerprints: {
                  tier1: 'tier1-fp',
                  tier2: 'previously-resolved-fp',
                  tier3: 'tier3-fp',
                },
              },
            ],
            summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
            execution: {
              startedAt: now,
              completedAt: now,
              durationMs: 100,
              url: 'http://localhost:3000/',
              breakpoint: 'desktop' as const,
            },
            metadata: {},
          },
        ],
        totalSummary: { total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0 },
        checkedAt: now,
      };

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
        currentCheckerResults: [mockCheckerResult],
        baselineIssues: [],
        previouslyResolvedFingerprints: ['previously-resolved-fp'],
      });

      expect(result.issueSummary.regressions).toBe(1);
      expect(result.issues[0].status).toBe('regression');
      expect(result.hasBlockers).toBe(true);
    });

    it('detects blockers for new critical issues', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture();
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const now = new Date().toISOString();
      const mockCheckerResult = {
        captureId: 'capture-1',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        checkerResults: [
          {
            checkerName: 'axe',
            success: true,
            issues: [
              {
                stableId: 'issue-1',
                checkerName: 'axe',
                ruleId: 'critical-rule',
                severity: 'critical' as const,
                category: 'accessibility' as const,
                message: 'Critical issue',
                url: 'http://localhost:3000/',
                lastSeenAt: now,
                acknowledged: false,
                fingerprints: {
                  tier1: 'tier1-fp',
                  tier2: 'tier2-fp-critical',
                  tier3: 'tier3-fp',
                },
              },
            ],
            summary: { critical: 1, high: 0, medium: 0, low: 0, info: 0, total: 1 },
            execution: {
              startedAt: now,
              completedAt: now,
              durationMs: 100,
              url: 'http://localhost:3000/',
              breakpoint: 'desktop' as const,
            },
            metadata: {},
          },
        ],
        totalSummary: { total: 1, critical: 1, high: 0, medium: 0, low: 0, info: 0 },
        checkedAt: now,
      };

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
        currentCheckerResults: [mockCheckerResult],
        baselineIssues: [],
      });

      expect(result.hasBlockers).toBe(true);
      expect(result.blockerReasons).toContain('1 new critical issue(s)');
    });
  });

  describe('acceptIssue()', () => {
    const createMockManifest = () => ({
      schemaVersion: 1,
      version: '1.0.0',
      source: {
        baseUrl: 'http://localhost:3000',
        environment: 'local',
      },
      pages: [],
      masks: [],
      acceptedIssues: [] as AcceptedIssue[],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    it('adds a new accepted issue to the manifest', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.acceptIssue({
        fingerprint: 'test-fingerprint',
        matchTier: 'tier2',
        reason: 'Known issue',
        acceptedBy: 'user@test.com',
      });

      expect(result.fingerprint).toBe('test-fingerprint');
      expect(result.matchTier).toBe('tier2');
      expect(result.reason).toBe('Known issue');
      expect(result.acceptedBy).toBe('user@test.com');
      expect(result.acceptedAt).toBeDefined();
      expect(mockFsPromises.writeFile).toHaveBeenCalled();
    });

    it('updates existing acceptance if fingerprint matches', async () => {
      const mockManifest = createMockManifest();
      mockManifest.acceptedIssues = [{
        fingerprint: 'test-fingerprint',
        matchTier: 'tier2' as const,
        reason: 'Old reason',
        acceptedBy: 'old@test.com',
        acceptedAt: new Date().toISOString(),
      }];
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.acceptIssue({
        fingerprint: 'test-fingerprint',
        matchTier: 'tier2',
        reason: 'New reason',
        acceptedBy: 'new@test.com',
      });

      expect(result.reason).toBe('New reason');
      expect(result.acceptedBy).toBe('new@test.com');
    });

    it('supports expiry date', async () => {
      const mockManifest = createMockManifest();
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const result = await manager.acceptIssue({
        fingerprint: 'test-fingerprint',
        reason: 'Temporary acceptance',
        acceptedBy: 'user@test.com',
        expiresAt: futureDate,
      });

      expect(result.expiresAt).toBe(futureDate);
    });
  });

  describe('acceptance expiry in compareToBaseline()', () => {
    const createMockManifest = () => ({
      schemaVersion: 1,
      version: '1.0.0',
      source: {
        baseUrl: 'http://localhost:3000',
        environment: 'local',
      },
      pages: [{
        url: 'http://localhost:3000/',
        path: '/',
        pageType: 'landing',
        captures: [{
          breakpoint: 'desktop',
          viewportWidth: 1280,
          screenshot: {
            path: 'screenshots/home-desktop.png',
            hash: 'baseline-hash-123',
            sizeBytes: 1024,
          },
          capturedAt: new Date().toISOString(),
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }],
      masks: [],
      acceptedIssues: [] as AcceptedIssue[],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    it('filters out accepted issues that have not expired', async () => {
      const mockManifest = createMockManifest();
      const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      mockManifest.acceptedIssues = [{
        fingerprint: 'accepted-fp',
        matchTier: 'tier2' as const,
        reason: 'Known issue',
        acceptedBy: 'user@test.com',
        acceptedAt: new Date().toISOString(),
        expiresAt: futureDate,
      }];
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture();
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const now = new Date().toISOString();
      const mockCheckerResult = {
        captureId: 'capture-1',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        checkerResults: [{
          checkerName: 'axe',
          success: true,
          issues: [{
            stableId: 'issue-1',
            checkerName: 'axe',
            ruleId: 'color-contrast',
            severity: 'high' as const,
            category: 'contrast' as const,
            message: 'Low contrast',
            url: 'http://localhost:3000/',
            lastSeenAt: now,
            acknowledged: false,
            fingerprints: {
              tier1: 'tier1-fp',
              tier2: 'accepted-fp',
              tier3: 'tier3-fp',
            },
          }],
          summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
          execution: {
            startedAt: now,
            completedAt: now,
            durationMs: 100,
            url: 'http://localhost:3000/',
            breakpoint: 'desktop' as const,
          },
          metadata: {},
        }],
        totalSummary: { total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0 },
        checkedAt: now,
      };

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
        currentCheckerResults: [mockCheckerResult],
        baselineIssues: [],
      });

      expect(result.issueSummary.accepted).toBe(1);
      expect(result.issues[0].status).toBe('accepted');
    });

    it('treats expired acceptances as new issues', async () => {
      const mockManifest = createMockManifest();
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); // 1 day ago
      mockManifest.acceptedIssues = [{
        fingerprint: 'expired-fp',
        matchTier: 'tier2' as const,
        reason: 'Expired acceptance',
        acceptedBy: 'user@test.com',
        acceptedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        expiresAt: pastDate,
      }];
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const currentCapture = createMockCapture();
      currentCapture.screenshot.hash = 'baseline-hash-123';

      const now = new Date().toISOString();
      const mockCheckerResult = {
        captureId: 'capture-1',
        url: 'http://localhost:3000/',
        breakpoint: 'desktop' as const,
        checkerResults: [{
          checkerName: 'axe',
          success: true,
          issues: [{
            stableId: 'issue-1',
            checkerName: 'axe',
            ruleId: 'color-contrast',
            severity: 'high' as const,
            category: 'contrast' as const,
            message: 'Low contrast',
            url: 'http://localhost:3000/',
            lastSeenAt: now,
            acknowledged: false,
            fingerprints: {
              tier1: 'tier1-fp',
              tier2: 'expired-fp',
              tier3: 'tier3-fp',
            },
          }],
          summary: { critical: 0, high: 1, medium: 0, low: 0, info: 0, total: 1 },
          execution: {
            startedAt: now,
            completedAt: now,
            durationMs: 100,
            url: 'http://localhost:3000/',
            breakpoint: 'desktop' as const,
          },
          metadata: {},
        }],
        totalSummary: { total: 1, critical: 0, high: 1, medium: 0, low: 0, info: 0 },
        checkedAt: now,
      };

      const result = await manager.compareToBaseline({
        currentEvidencePacks: [createMockEvidencePack([currentCapture])],
        currentCheckerResults: [mockCheckerResult],
        baselineIssues: [],
      });

      expect(result.issueSummary.new).toBe(1);
      expect(result.issues[0].status).toBe('new');
    });
  });

  describe('removeAcceptedIssue()', () => {
    it('removes an accepted issue from the manifest', async () => {
      const mockManifest = {
        schemaVersion: 1,
        version: '1.0.0',
        source: {
          baseUrl: 'http://localhost:3000',
          environment: 'local',
        },
        pages: [],
        masks: [],
        acceptedIssues: [{
          fingerprint: 'test-fingerprint',
          matchTier: 'tier2',
          reason: 'Known issue',
          acceptedBy: 'user@test.com',
          acceptedAt: new Date().toISOString(),
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.removeAcceptedIssue('test-fingerprint', 'tier2');

      expect(result).toBe(true);
      expect(mockFsPromises.writeFile).toHaveBeenCalled();
    });

    it('returns false if acceptance not found', async () => {
      const mockManifest = {
        schemaVersion: 1,
        version: '1.0.0',
        source: {
          baseUrl: 'http://localhost:3000',
          environment: 'local',
        },
        pages: [],
        masks: [],
        acceptedIssues: [] as AcceptedIssue[],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.removeAcceptedIssue('nonexistent');

      expect(result).toBe(false);
    });
  });

  describe('listAcceptedIssues()', () => {
    it('returns all non-expired acceptances by default', async () => {
      const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const mockManifest = {
        schemaVersion: 1,
        version: '1.0.0',
        source: {
          baseUrl: 'http://localhost:3000',
          environment: 'local',
        },
        pages: [],
        masks: [],
        acceptedIssues: [
          {
            fingerprint: 'valid-fp',
            matchTier: 'tier2',
            reason: 'Valid',
            acceptedBy: 'user@test.com',
            acceptedAt: new Date().toISOString(),
            expiresAt: futureDate,
          },
          {
            fingerprint: 'expired-fp',
            matchTier: 'tier2',
            reason: 'Expired',
            acceptedBy: 'user@test.com',
            acceptedAt: new Date().toISOString(),
            expiresAt: pastDate,
          },
          {
            fingerprint: 'permanent-fp',
            matchTier: 'tier2',
            reason: 'Permanent',
            acceptedBy: 'user@test.com',
            acceptedAt: new Date().toISOString(),
          },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.listAcceptedIssues();

      expect(result.length).toBe(2);
      expect(result.map(a => a.fingerprint)).toContain('valid-fp');
      expect(result.map(a => a.fingerprint)).toContain('permanent-fp');
      expect(result.map(a => a.fingerprint)).not.toContain('expired-fp');
    });

    it('includes expired when option is set', async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const mockManifest = {
        schemaVersion: 1,
        version: '1.0.0',
        source: {
          baseUrl: 'http://localhost:3000',
          environment: 'local',
        },
        pages: [],
        masks: [],
        acceptedIssues: [{
          fingerprint: 'expired-fp',
          matchTier: 'tier2',
          reason: 'Expired',
          acceptedBy: 'user@test.com',
          acceptedAt: new Date().toISOString(),
          expiresAt: pastDate,
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockFsPromises.readFile.mockResolvedValue(JSON.stringify(mockManifest));

      const result = await manager.listAcceptedIssues({ includeExpired: true });

      expect(result.length).toBe(1);
      expect(result[0].fingerprint).toBe('expired-fp');
    });
  });

  describe('createBaselineManager()', () => {
    it('creates a new BaselineManager instance', () => {
      const manager = createBaselineManager('/custom/path');
      expect(manager.getBaselineDir()).toBe('/custom/path');
    });
  });
});
