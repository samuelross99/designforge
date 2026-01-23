/**
 * DesignForge Baseline Manager
 *
 * Manages baseline creation, storage, and retrieval.
 *
 * @module designforge/lib/baseline/baseline-manager
 */

import { promises as fs } from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import type { EvidencePack, CaptureResult, GitRef } from '../types/capture';
import type { Environment, Breakpoint, PageType } from '../types/config';
import {
  BaselineManifestSchema,
  BaselineComparisonSchema,
  type BaselineManifest,
  type BaselineEntry,
  type BaselineBreakpointCapture,
  type ArtifactReference,
  type BaselineSource,
  type CreateBaselineOptions,
  type BaselineComparison,
  type ComparedIssue,
  type ScreenshotDiff,
  type LayoutDiff,
  type PageComparison,
  type IssueComparisonStatus,
} from '../types/baseline';
import type { DetectedIssue, CaptureCheckResult, AcceptedIssue } from '../types/checkers';

/**
 * Options for creating a baseline.
 */
export interface CreateBaselineParams {
  /** Evidence packs to create baseline from */
  evidencePacks: EvidencePack[];
  /** Environment this baseline is for */
  environment?: Environment;
  /** Git reference (if available) */
  gitRef?: GitRef;
  /** Git branch name */
  gitBranch?: string;
  /** Base URL used during capture */
  baseUrl: string;
  /** Baseline version (default: '1.0.0') */
  version?: string;
  /** Baseline name */
  name?: string;
  /** Notes about the baseline */
  notes?: string;
}

/**
 * Result of baseline creation.
 */
export interface CreateBaselineResult {
  /** Path to the baseline directory */
  baselineDir: string;
  /** Path to the manifest file */
  manifestPath: string;
  /** The created manifest */
  manifest: BaselineManifest;
  /** Number of pages in the baseline */
  pageCount: number;
  /** Number of artifacts copied */
  artifactCount: number;
}

/**
 * Options for comparing to baseline.
 */
export interface CompareToBaselineParams {
  /** Current evidence packs to compare */
  currentEvidencePacks: EvidencePack[];
  /** Current checker results (optional - if not provided, only visual comparison is done) */
  currentCheckerResults?: CaptureCheckResult[];
  /** Baseline checker results (optional - loaded from history if available) */
  baselineIssues?: DetectedIssue[];
  /** Git ref for current run */
  currentGitRef?: GitRef;
  /** List of resolved issue fingerprints (for regression detection) */
  previouslyResolvedFingerprints?: string[];
}

/**
 * Sanitize a URL into a stable filename.
 * Removes protocol, replaces special chars, handles paths.
 */
export function sanitizeUrlToPath(url: string): string {
  try {
    const urlObj = new URL(url);
    // Use pathname, defaulting to 'home' for root
    let pathPart = urlObj.pathname;
    if (pathPart === '/' || pathPart === '') {
      pathPart = 'home';
    } else {
      // Remove leading/trailing slashes
      pathPart = pathPart.replace(/^\/+|\/+$/g, '');
      // Replace remaining slashes with dashes
      pathPart = pathPart.replace(/\//g, '-');
    }
    // Remove or replace invalid filename characters
    pathPart = pathPart.replace(/[<>:"|?*\\]/g, '-');
    // Remove any double dashes
    pathPart = pathPart.replace(/-+/g, '-');
    return pathPart;
  } catch (urlError) {
    // Fallback for invalid URLs - use sanitized string version
    console.debug(
      '[BaselineManager] URL parse failed, using fallback sanitization:',
      urlError instanceof Error ? urlError.message : String(urlError)
    );
    return url
      .replace(/^https?:\/\//, '')
      .replace(/[<>:"|?*\\/]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 100);
  }
}

/**
 * Generate a stable filename for a screenshot.
 */
export function generateScreenshotFilename(
  url: string,
  breakpoint: Breakpoint
): string {
  const sanitizedPath = sanitizeUrlToPath(url);
  return `${sanitizedPath}-${breakpoint}.png`;
}

/**
 * Calculate SHA-256 hash of a file.
 */
async function calculateFileHash(filePath: string): Promise<string> {
  const content = await fs.readFile(filePath);
  return createHash('sha256').update(content).digest('hex');
}

/**
 * Get file size in bytes.
 */
async function getFileSize(filePath: string): Promise<number> {
  const stats = await fs.stat(filePath);
  return stats.size;
}

/**
 * Copy a file and return artifact reference.
 */
async function copyArtifact(
  sourcePath: string,
  destPath: string
): Promise<ArtifactReference> {
  // Ensure destination directory exists
  await fs.mkdir(path.dirname(destPath), { recursive: true });

  // Copy the file
  await fs.copyFile(sourcePath, destPath);

  // Calculate hash and size
  const hash = await calculateFileHash(destPath);
  const sizeBytes = await getFileSize(destPath);

  return {
    path: destPath,
    hash,
    sizeBytes,
  };
}

/**
 * Manages baseline creation, storage, and retrieval.
 */
export class BaselineManager {
  private readonly baselineDir: string;

  constructor(baselineDir: string) {
    this.baselineDir = baselineDir;
  }

  /**
   * Get the baseline directory path.
   */
  getBaselineDir(): string {
    return this.baselineDir;
  }

  /**
   * Get the path to the manifest file.
   */
  getManifestPath(): string {
    return path.join(this.baselineDir, 'manifest.json');
  }

  /**
   * Create a new baseline from evidence packs.
   */
  async createBaseline(params: CreateBaselineParams): Promise<CreateBaselineResult> {
    const {
      evidencePacks,
      environment = 'local',
      gitRef,
      gitBranch,
      baseUrl,
      version = '1.0.0',
      name,
      notes,
    } = params;

    // Ensure baseline directory exists
    await fs.mkdir(this.baselineDir, { recursive: true });

    // Create screenshots directory
    const screenshotsDir = path.join(this.baselineDir, 'screenshots');
    await fs.mkdir(screenshotsDir, { recursive: true });

    // Build pages from evidence packs
    const pages: BaselineEntry[] = [];
    let artifactCount = 0;

    for (const pack of evidencePacks) {
      // Group captures by URL
      const capturesByUrl = new Map<string, CaptureResult[]>();

      for (const capture of pack.captures) {
        const existing = capturesByUrl.get(capture.url) || [];
        existing.push(capture);
        capturesByUrl.set(capture.url, existing);
      }

      // Create baseline entry for each URL
      for (const [url, captures] of capturesByUrl) {
        const breakpointCaptures: BaselineBreakpointCapture[] = [];

        for (const capture of captures) {
          // Copy screenshot
          const screenshotFilename = generateScreenshotFilename(
            url,
            capture.breakpoint
          );
          const screenshotDest = path.join(screenshotsDir, screenshotFilename);

          // Resolve source path (relative to artifact base dir)
          const screenshotSource = path.isAbsolute(capture.screenshot.path)
            ? capture.screenshot.path
            : path.join(pack.artifactBaseDir, capture.screenshot.path);

          let screenshotRef: ArtifactReference;

          try {
            screenshotRef = await copyArtifact(screenshotSource, screenshotDest);
            // Make path relative to baseline dir
            screenshotRef.path = path.relative(this.baselineDir, screenshotDest);
            artifactCount++;
          } catch (copyError) {
            // If source doesn't exist, create reference from capture data
            console.debug(
              `[BaselineManager] Screenshot copy failed for ${screenshotSource}, using capture metadata:`,
              copyError instanceof Error ? copyError.message : String(copyError)
            );
            screenshotRef = {
              path: path.relative(this.baselineDir, screenshotDest),
              hash: capture.screenshot.hash,
              sizeBytes: capture.screenshot.sizeBytes,
            };
          }

          const breakpointCapture: BaselineBreakpointCapture = {
            breakpoint: capture.breakpoint,
            viewportWidth: capture.viewportWidth,
            screenshot: screenshotRef,
            layoutHash: capture.layout?.layoutHash,
            capturedAt: capture.capturedAt,
          };

          breakpointCaptures.push(breakpointCapture);
        }

        // Sort captures by breakpoint for deterministic ordering
        breakpointCaptures.sort((a, b) => {
          const order = ['mobile', 'tablet', 'desktop', 'wide'];
          return order.indexOf(a.breakpoint) - order.indexOf(b.breakpoint);
        });

        const now = new Date().toISOString();
        const entry: BaselineEntry = {
          url,
          path: captures[0]?.path || '/',
          pageType: captures[0]?.pageType || 'landing',
          captures: breakpointCaptures,
          createdAt: now,
          updatedAt: now,
        };

        pages.push(entry);
      }
    }

    // Sort pages by path for deterministic ordering
    pages.sort((a, b) => a.path.localeCompare(b.path));

    // Build source metadata
    const source: BaselineSource = {
      baseUrl,
      environment,
      gitRef,
      gitBranch,
    };

    // Build manifest
    const now = new Date().toISOString();
    const manifest: BaselineManifest = {
      schemaVersion: 1,
      version,
      name,
      notes,
      source,
      pages,
      masks: [],
      acceptedIssues: [],
      createdAt: now,
      updatedAt: now,
    };

    // Validate manifest
    const validatedManifest = BaselineManifestSchema.parse(manifest);

    // Write manifest to file
    const manifestPath = this.getManifestPath();
    await fs.writeFile(
      manifestPath,
      JSON.stringify(validatedManifest, null, 2),
      'utf-8'
    );

    return {
      baselineDir: this.baselineDir,
      manifestPath,
      manifest: validatedManifest,
      pageCount: pages.length,
      artifactCount,
    };
  }

  /**
   * Check if a baseline exists.
   */
  async exists(): Promise<boolean> {
    try {
      await fs.access(this.getManifestPath());
      return true;
    } catch {
      // File doesn't exist or is inaccessible - this is expected behavior, not an error
      return false;
    }
  }

  /**
   * Load an existing baseline manifest.
   */
  async loadBaseline(): Promise<BaselineManifest> {
    const manifestPath = this.getManifestPath();

    try {
      const content = await fs.readFile(manifestPath, 'utf-8');
      const data = JSON.parse(content);
      return BaselineManifestSchema.parse(data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(
          `Baseline manifest not found at ${manifestPath}. Run createBaseline first.`
        );
      }
      throw new Error(
        `Failed to load baseline manifest: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  /**
   * Get a baseline entry for a specific URL and breakpoint.
   */
  async getEntry(url: string, breakpoint?: Breakpoint): Promise<BaselineEntry | undefined> {
    const manifest = await this.loadBaseline();

    const entry = manifest.pages.find((p) => p.url === url);
    if (!entry) return undefined;

    if (breakpoint) {
      // Check if the entry has this breakpoint
      const hasBreakpoint = entry.captures.some((c) => c.breakpoint === breakpoint);
      if (!hasBreakpoint) return undefined;
    }

    return entry;
  }

  /**
   * Get all available pages/routes in the baseline.
   */
  async listPages(): Promise<Array<{ url: string; path: string; pageType: PageType; breakpoints: Breakpoint[] }>> {
    const manifest = await this.loadBaseline();

    return manifest.pages.map((page) => ({
      url: page.url,
      path: page.path,
      pageType: page.pageType,
      breakpoints: page.captures.map((c) => c.breakpoint),
    }));
  }

  /**
   * Get the baseline screenshot path for a URL and breakpoint.
   */
  async getScreenshotPath(url: string, breakpoint: Breakpoint): Promise<string | undefined> {
    const entry = await this.getEntry(url, breakpoint);
    if (!entry) return undefined;

    const capture = entry.captures.find((c) => c.breakpoint === breakpoint);
    if (!capture) return undefined;

    return path.join(this.baselineDir, capture.screenshot.path);
  }

  /**
   * Get the baseline screenshot hash for a URL and breakpoint.
   */
  async getScreenshotHash(url: string, breakpoint: Breakpoint): Promise<string | undefined> {
    const entry = await this.getEntry(url, breakpoint);
    if (!entry) return undefined;

    const capture = entry.captures.find((c) => c.breakpoint === breakpoint);
    return capture?.screenshot.hash;
  }

  /**
   * Get the baseline layout hash for a URL and breakpoint.
   */
  async getLayoutHash(url: string, breakpoint: Breakpoint): Promise<string | undefined> {
    const entry = await this.getEntry(url, breakpoint);
    if (!entry) return undefined;

    const capture = entry.captures.find((c) => c.breakpoint === breakpoint);
    return capture?.layoutHash;
  }

  /**
   * Compare current evidence packs and checker results against the baseline.
   */
  async compareToBaseline(params: CompareToBaselineParams): Promise<BaselineComparison> {
    const {
      currentEvidencePacks,
      currentCheckerResults = [],
      baselineIssues = [],
      currentGitRef,
      previouslyResolvedFingerprints = [],
    } = params;

    const manifest = await this.loadBaseline();

    // Build map of current captures by URL + breakpoint
    const currentCaptureMap = new Map<string, CaptureResult>();
    for (const pack of currentEvidencePacks) {
      for (const capture of pack.captures) {
        const key = `${capture.url}::${capture.breakpoint}`;
        currentCaptureMap.set(key, capture);
      }
    }

    // Build page comparisons
    const pageComparisons: PageComparison[] = [];
    let screenshotChangesCount = 0;
    let layoutChangesCount = 0;

    for (const baselinePage of manifest.pages) {
      const screenshotDiffs: ScreenshotDiff[] = [];
      const layoutDiffs: LayoutDiff[] = [];

      for (const baselineCapture of baselinePage.captures) {
        const key = `${baselinePage.url}::${baselineCapture.breakpoint}`;
        const currentCapture = currentCaptureMap.get(key);

        // Screenshot comparison
        const currentScreenshotHash = currentCapture?.screenshot.hash || '';
        const screenshotMatches = baselineCapture.screenshot.hash === currentScreenshotHash;

        screenshotDiffs.push({
          url: baselinePage.url,
          breakpoint: baselineCapture.breakpoint,
          matches: screenshotMatches,
          baselineHash: baselineCapture.screenshot.hash,
          currentHash: currentScreenshotHash,
        });

        // Layout comparison (if both have layout hashes)
        if (baselineCapture.layoutHash) {
          const currentLayoutHash = currentCapture?.layout?.layoutHash || '';
          const layoutMatches = baselineCapture.layoutHash === currentLayoutHash;

          layoutDiffs.push({
            url: baselinePage.url,
            breakpoint: baselineCapture.breakpoint,
            matches: layoutMatches,
            baselineHash: baselineCapture.layoutHash,
            currentHash: currentLayoutHash,
          });
        }
      }

      const allScreenshotsMatch = screenshotDiffs.every((d) => d.matches);
      const allLayoutsMatch = layoutDiffs.length === 0 || layoutDiffs.every((d) => d.matches);

      if (!allScreenshotsMatch) screenshotChangesCount++;
      if (!allLayoutsMatch) layoutChangesCount++;

      pageComparisons.push({
        url: baselinePage.url,
        path: baselinePage.path,
        pageType: baselinePage.pageType,
        screenshotDiffs,
        layoutDiffs,
        allScreenshotsMatch,
        allLayoutsMatch,
      });
    }

    // Build issue comparisons
    const comparedIssues: ComparedIssue[] = [];
    const currentIssues: DetectedIssue[] = [];

    // Collect all current issues from checker results
    for (const result of currentCheckerResults) {
      for (const checkerResult of result.checkerResults) {
        currentIssues.push(...checkerResult.issues);
      }
    }

    // Build sets of fingerprints for comparison
    const baselineFingerprints = new Set(
      baselineIssues.map((i) => i.fingerprints.tier2)
    );
    const currentFingerprints = new Set(
      currentIssues.map((i) => i.fingerprints.tier2)
    );
    // Build accepted fingerprints set based on matchTier
    const acceptedFingerprints = new Set(
      manifest.acceptedIssues.map((a) => a.fingerprint)
    );
    const previouslyResolved = new Set(previouslyResolvedFingerprints);

    // Classify current issues
    for (const issue of currentIssues) {
      const fingerprint = issue.fingerprints.tier2;
      let status: IssueComparisonStatus;

      // Check if issue is accepted (check all tiers against accepted fingerprints)
      // Also check that the acceptance hasn't expired
      const now = new Date();
      const isAccepted = manifest.acceptedIssues.some((a) => {
        const issueFingerprint = issue.fingerprints[a.matchTier];
        if (issueFingerprint !== a.fingerprint) return false;

        // Check expiry
        if (a.expiresAt) {
          const expiresAt = new Date(a.expiresAt);
          if (expiresAt <= now) return false; // Expired
        }

        return true;
      });

      if (isAccepted) {
        status = 'accepted';
      } else if (previouslyResolved.has(fingerprint)) {
        status = 'regression';
      } else if (baselineFingerprints.has(fingerprint)) {
        status = 'unchanged';
      } else {
        status = 'new';
      }

      const baselineIssue = baselineIssues.find(
        (b) => b.fingerprints.tier2 === fingerprint
      );

      comparedIssues.push({
        issue,
        status,
        wasInBaseline: baselineFingerprints.has(fingerprint),
        isInCurrent: true,
        baselineFingerprints: baselineIssue?.fingerprints,
      });
    }

    // Find resolved issues (in baseline but not in current)
    for (const baselineIssue of baselineIssues) {
      const fingerprint = baselineIssue.fingerprints.tier2;
      if (!currentFingerprints.has(fingerprint)) {
        comparedIssues.push({
          issue: baselineIssue,
          status: 'resolved',
          wasInBaseline: true,
          isInCurrent: false,
          baselineFingerprints: baselineIssue.fingerprints,
        });
      }
    }

    // Calculate issue summary
    const issueSummary = {
      new: comparedIssues.filter((i) => i.status === 'new').length,
      resolved: comparedIssues.filter((i) => i.status === 'resolved').length,
      regressions: comparedIssues.filter((i) => i.status === 'regression').length,
      unchanged: comparedIssues.filter((i) => i.status === 'unchanged').length,
      accepted: comparedIssues.filter((i) => i.status === 'accepted').length,
      totalCurrent: currentIssues.length,
      totalBaseline: baselineIssues.length,
    };

    // Determine blockers
    const blockerReasons: string[] = [];
    const hasRegressions = issueSummary.regressions > 0;
    const hasNewCritical = comparedIssues.some(
      (i) => i.status === 'new' && i.issue.severity === 'critical'
    );

    if (hasRegressions) {
      blockerReasons.push(`${issueSummary.regressions} regression(s) detected`);
    }
    if (hasNewCritical) {
      const criticalCount = comparedIssues.filter(
        (i) => i.status === 'new' && i.issue.severity === 'critical'
      ).length;
      blockerReasons.push(`${criticalCount} new critical issue(s)`);
    }

    const comparison: BaselineComparison = {
      comparedAt: new Date().toISOString(),
      baselineVersion: manifest.version,
      currentGitRef,
      issues: comparedIssues,
      issueSummary,
      pageComparisons,
      visualSummary: {
        screenshotChanges: screenshotChangesCount,
        layoutChanges: layoutChangesCount,
        totalPages: pageComparisons.length,
        unchangedPages: pageComparisons.filter(
          (p) => p.allScreenshotsMatch && p.allLayoutsMatch
        ).length,
      },
      hasBlockers: hasRegressions || hasNewCritical,
      blockerReasons,
    };

    // Validate and return
    return BaselineComparisonSchema.parse(comparison);
  }

  /**
   * Accept an issue so it doesn't fail CI.
   * The acceptance is stored in the baseline manifest.
   */
  async acceptIssue(params: AcceptIssueParams): Promise<AcceptedIssue> {
    const {
      fingerprint,
      matchTier = 'tier2',
      reason,
      acceptedBy,
      expiresAt,
    } = params;

    const manifest = await this.loadBaseline();
    const now = new Date().toISOString();

    // Create acceptance record
    const acceptance: AcceptedIssue = {
      matchTier,
      fingerprint,
      reason,
      acceptedBy,
      acceptedAt: now,
      expiresAt,
    };

    // Check if already accepted (update if so)
    const existingIndex = manifest.acceptedIssues.findIndex(
      (a) => a.matchTier === matchTier && a.fingerprint === fingerprint
    );

    if (existingIndex >= 0) {
      manifest.acceptedIssues[existingIndex] = acceptance;
    } else {
      manifest.acceptedIssues.push(acceptance);
    }

    // Update manifest timestamp
    manifest.updatedAt = now;

    // Write updated manifest
    await fs.writeFile(
      this.getManifestPath(),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    return acceptance;
  }

  /**
   * Remove an accepted issue from the manifest.
   */
  async removeAcceptedIssue(fingerprint: string, matchTier: 'tier1' | 'tier2' | 'tier3' = 'tier2'): Promise<boolean> {
    const manifest = await this.loadBaseline();

    const initialLength = manifest.acceptedIssues.length;
    manifest.acceptedIssues = manifest.acceptedIssues.filter(
      (a) => !(a.matchTier === matchTier && a.fingerprint === fingerprint)
    );

    if (manifest.acceptedIssues.length === initialLength) {
      return false; // Not found
    }

    // Update manifest timestamp
    manifest.updatedAt = new Date().toISOString();

    // Write updated manifest
    await fs.writeFile(
      this.getManifestPath(),
      JSON.stringify(manifest, null, 2),
      'utf-8'
    );

    return true;
  }

  /**
   * List all accepted issues (optionally filtering out expired ones).
   */
  async listAcceptedIssues(options?: { includeExpired?: boolean }): Promise<AcceptedIssue[]> {
    const manifest = await this.loadBaseline();
    const { includeExpired = false } = options || {};

    if (includeExpired) {
      return manifest.acceptedIssues;
    }

    const now = new Date();
    return manifest.acceptedIssues.filter((a) => {
      if (!a.expiresAt) return true;
      return new Date(a.expiresAt) > now;
    });
  }
}

/**
 * Parameters for accepting an issue.
 */
export interface AcceptIssueParams {
  /** Fingerprint value to match */
  fingerprint: string;
  /** Fingerprint tier to match (defaults to tier2) */
  matchTier?: 'tier1' | 'tier2' | 'tier3';
  /** Reason for acceptance */
  reason: string;
  /** Who accepted this issue */
  acceptedBy: string;
  /** Optional expiration date */
  expiresAt?: string;
}

/**
 * Create a new BaselineManager instance.
 */
export function createBaselineManager(baselineDir: string): BaselineManager {
  return new BaselineManager(baselineDir);
}
