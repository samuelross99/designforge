import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Screenshot metadata per page
 */
interface PageScreenshots {
  pagePath: string;
  pageName: string;
  breakpoints: {
    mobile?: string;
    tablet?: string;
    desktop?: string;
    wide?: string;
  };
}

/**
 * Build a mapping from sanitized filename prefixes to original paths
 * by reading the review.json files in the pages directory.
 */
function buildPathMappingFromPages(
  pagesDir: string
): Map<string, { pagePath: string; displayName: string }> {
  const mapping = new Map<string, { pagePath: string; displayName: string }>();

  if (!fs.existsSync(pagesDir)) {
    return mapping;
  }

  const pageDirs = fs.readdirSync(pagesDir).filter((name) => {
    const fullPath = path.join(pagesDir, name);
    return fs.statSync(fullPath).isDirectory();
  });

  for (const pageDir of pageDirs) {
    const pageDirPath = path.join(pagesDir, pageDir);
    const jsonFiles = fs.readdirSync(pageDirPath).filter((f) => f.endsWith('.json'));

    if (jsonFiles.length === 0) continue;

    // Read the first JSON file to get the URL
    const firstJson = jsonFiles[0];
    const jsonPath = path.join(pageDirPath, firstJson);
    const content = fs.readFileSync(jsonPath, 'utf-8');
    const data = JSON.parse(content);

    if (data.url) {
      // Extract path from URL (e.g., "http://localhost:4000/brand-kits/bootstrap" -> "/brand-kits/bootstrap")
      const url = new URL(data.url);
      const pagePath = url.pathname;

      // Generate display name from path
      let displayName: string;
      if (pagePath === '/') {
        displayName = 'Homepage';
      } else {
        displayName = pagePath
          .split('/')
          .filter(Boolean)
          .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
          .join(' / ');
      }

      // The directory name is the sanitized filename prefix (e.g., "brand-kits-bootstrap")
      // This maps to the original path (e.g., "/brand-kits/bootstrap")
      mapping.set(pageDir, { pagePath, displayName });

      // Also handle "index" -> "/" mapping
      if (pageDir === 'index') {
        mapping.set('home', { pagePath: '/', displayName: 'Homepage' });
      }
    }
  }

  return mapping;
}

/**
 * GET /api/runs/[id]/screenshots - Get screenshots organized by page and breakpoint
 *
 * Returns screenshot URLs organized by page path and breakpoint for display in the sitemap.
 * Uses metadata from the pages directory to accurately map sanitized filenames back to
 * their original paths, avoiding ambiguity issues with dash-separated names.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const runId = resolvedParams.id;

    // Build path to the qa directory for this run
    const qaDir = path.resolve(process.cwd(), 'qa');
    const runDir = path.join(qaDir, runId);

    if (!fs.existsSync(runDir)) {
      return NextResponse.json(
        { success: false, error: 'Run not found' },
        { status: 404 }
      );
    }

    // Find evidence directory (contains screenshots)
    const evidenceDir = path.join(runDir, 'evidence');
    if (!fs.existsSync(evidenceDir)) {
      return NextResponse.json({
        success: true,
        screenshots: {},
        totalCount: 0,
        timestamp: new Date().toISOString(),
      });
    }

    // Build path mapping from pages metadata for accurate filename→path resolution
    const pagesDir = path.join(runDir, 'pages');
    const pathMapping = buildPathMappingFromPages(pagesDir);

    // Find pack directories within evidence
    const packDirs = fs.readdirSync(evidenceDir)
      .filter((name: string) => name.startsWith('pack-'))
      .map((name: string) => path.join(evidenceDir, name))
      .filter((p: string) => fs.statSync(p).isDirectory());

    // Collect all screenshots from pack directories
    const screenshotsByPage: Record<string, PageScreenshots> = {};
    const breakpoints = ['mobile', 'tablet', 'desktop', 'wide'] as const;

    /**
     * Process a screenshot file and add it to screenshotsByPage
     */
    function processScreenshotFile(
      file: string,
      urlPrefix: string
    ) {
      const baseName = file.replace(/\.(png|jpe?g)$/i, '');

      // Find which breakpoint this is
      let matchedBreakpoint: (typeof breakpoints)[number] | null = null;
      let sanitizedPageName = baseName;

      for (const bp of breakpoints) {
        if (baseName.endsWith(`-${bp}`)) {
          matchedBreakpoint = bp;
          sanitizedPageName = baseName.slice(0, -(bp.length + 1)); // Remove "-{breakpoint}"
          break;
        }
      }

      if (!matchedBreakpoint) {
        // Default to desktop if no breakpoint in filename
        matchedBreakpoint = 'desktop';
      }

      // Determine the page path using the mapping from pages metadata
      let pagePath: string;
      let displayName: string;

      // Handle special cases first
      if (sanitizedPageName === 'home' || sanitizedPageName === 'root' || sanitizedPageName === 'index') {
        pagePath = '/';
        displayName = 'Homepage';
      } else if (pathMapping.has(sanitizedPageName)) {
        // Use the accurate mapping from pages metadata
        const mappedData = pathMapping.get(sanitizedPageName)!;
        pagePath = mappedData.pagePath;
        displayName = mappedData.displayName;
      } else {
        // Fallback: try to infer path from filename
        // This handles cases where pages metadata isn't available
        // For unified-orchestrator format (underscores): _about -> /about
        // For simple cases (no dashes in segment names): settings-general -> /settings/general
        const cleanName = sanitizedPageName.startsWith('_')
          ? sanitizedPageName.slice(1)
          : sanitizedPageName;

        // Only convert underscores to slashes (safer than dashes due to ambiguity)
        // For dash-separated names, keep them as-is since we can't distinguish
        // between path separators and name dashes without metadata
        if (cleanName.includes('_')) {
          pagePath = '/' + cleanName.replace(/_/g, '/');
        } else {
          // Keep the sanitized name as a single segment path
          pagePath = '/' + cleanName;
        }

        displayName = cleanName
          .split(/[_-]/)
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }

      // Initialize page entry if needed
      if (!screenshotsByPage[pagePath]) {
        screenshotsByPage[pagePath] = {
          pagePath,
          pageName: displayName,
          breakpoints: {},
        };
      }

      // Build the screenshot URL
      const screenshotUrl = `${urlPrefix}/${file}`;
      screenshotsByPage[pagePath].breakpoints[matchedBreakpoint] = screenshotUrl;
    }

    // Process screenshots from pack directories
    for (const packDir of packDirs) {
      const packName = path.basename(packDir);
      const files = fs.readdirSync(packDir).filter(
        (f: string) => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg')
      );

      for (const file of files) {
        processScreenshotFile(file, `/api/screenshots/${runId}/evidence/${packName}`);
      }
    }

    // Also check root evidence directory for screenshots not in pack subdirs
    const rootFiles = fs.readdirSync(evidenceDir).filter(
      (f: string) => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg')
    );

    for (const file of rootFiles) {
      processScreenshotFile(file, `/api/screenshots/${runId}/evidence`);
    }

    // Count total screenshots
    const totalCount = Object.values(screenshotsByPage).reduce(
      (sum, page) => sum + Object.keys(page.breakpoints).length,
      0
    );

    return NextResponse.json({
      success: true,
      screenshots: screenshotsByPage,
      totalCount,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Screenshots API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get screenshots' },
      { status: 500 }
    );
  }
}
