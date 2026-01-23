import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { PageDesignSpec, ImageAsset, VideoAsset, FeedbackThread } from '../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/export - Export all approved page designs
 *
 * Returns a comprehensive export package with all approved designs and their assets.
 *
 * Query params:
 * - format: 'json' | 'zip' (default: 'json')
 * - includeAll: 'true' to include all pages, not just approved (default: 'false')
 * - includePreviews: 'true' to include preview HTML (default: 'false')
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const runId = resolvedParams.id;

    // Parse query params
    const url = new URL(request.url);
    const format = url.searchParams.get('format') || 'json';
    const includeAll = url.searchParams.get('includeAll') === 'true';
    const includePreviews = url.searchParams.get('includePreviews') === 'true';

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get all page designs
    const allPages = runManager.getPageDesigns(runId) || [];
    const pagesToExport = includeAll
      ? allPages
      : allPages.filter((p: PageDesignSpec) => p.status === 'approved' || p.status === 'exported');

    if (pagesToExport.length === 0) {
      return NextResponse.json(
        { error: 'No approved pages to export' },
        { status: 400 }
      );
    }

    // Build export package
    const exportPackage = {
      metadata: {
        runId,
        exportedAt: new Date().toISOString(),
        totalPages: pagesToExport.length,
        format,
        version: '1.0.0',
      },
      sitemap: {
        pages: pagesToExport.map((p: PageDesignSpec) => ({
          path: p.sitemapPagePath,
          title: p.title,
          type: p.pageType,
          status: p.status,
        })),
      },
      designs: pagesToExport.map((page: PageDesignSpec) => formatPageForExport(page, includePreviews)),
      assets: {
        images: collectAssets(pagesToExport, 'images'),
        videos: collectAssets(pagesToExport, 'videos'),
      },
      summary: generateExportSummary(pagesToExport),
    };

    // Mark pages as exported
    if (!includeAll) {
      const now = new Date().toISOString();
      for (const page of pagesToExport) {
        if (page.status === 'approved') {
          runManager.updatePageDesign(runId, page.id, {
            ...page,
            status: 'exported',
            exportedAt: now,
            lastModifiedAt: now,
            versionHistory: [
              ...page.versionHistory,
              {
                version: page.version,
                timestamp: now,
                summary: 'Exported',
                snapshotId: `snapshot-export-${page.version}`,
              },
            ],
          });
        }
      }
    }

    // Return based on format
    if (format === 'json') {
      return NextResponse.json({
        success: true,
        export: exportPackage,
      });
    }

    // For ZIP format, we'll return JSON with a flag indicating ZIP is not yet implemented
    return NextResponse.json({
      success: true,
      export: exportPackage,
      note: 'ZIP export is planned for a future release. Returning JSON format.',
    });
  } catch (error) {
    console.error('[Export API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to export pages' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages/export - Batch approve and export pages
 *
 * Approves all ready pages and exports them.
 *
 * Request body:
 * {
 *   pageIds?: string[]        - Specific pages to approve and export (default: all ready)
 *   reviewer?: string         - Reviewer name
 *   comments?: string         - Approval comments
 *   skipQualityGates?: boolean - Skip quality gate checks (default: false)
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const runId = resolvedParams.id;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const {
      pageIds,
      reviewer,
      comments,
      skipQualityGates = false,
    } = body;

    // Get all page designs
    const allPages = runManager.getPageDesigns(runId) || [];

    // Determine which pages to process
    let pagesToProcess: PageDesignSpec[];
    if (pageIds && pageIds.length > 0) {
      pagesToProcess = allPages.filter((p: PageDesignSpec) => pageIds.includes(p.id));
    } else {
      // Get all pages that are ready for approval (draft with no open feedback)
      pagesToProcess = allPages.filter((p: PageDesignSpec) =>
        (p.status === 'draft' || p.status === 'feedback') &&
        (p.feedback || []).filter((f: { status: string }) => f.status === 'open').length === 0
      );
    }

    if (pagesToProcess.length === 0) {
      return NextResponse.json({
        success: true,
        message: 'No pages ready for approval',
        approved: 0,
        skipped: 0,
        failed: 0,
      });
    }

    // Run quality gates (if not skipped)
    const qualityResults: { pageId: string; passed: boolean; issues: string[] }[] = [];
    if (!skipQualityGates) {
      for (const page of pagesToProcess) {
        const issues = runQualityGates(page);
        qualityResults.push({
          pageId: page.id,
          passed: issues.length === 0,
          issues,
        });
      }
    }

    // Approve pages that pass quality gates
    const now = new Date().toISOString();
    const results = {
      approved: [] as string[],
      skipped: [] as { pageId: string; reasons: string[] }[],
      failed: [] as { pageId: string; error: string }[],
    };

    for (const page of pagesToProcess) {
      try {
        const qualityResult = qualityResults.find(r => r.pageId === page.id);
        if (!skipQualityGates && qualityResult && !qualityResult.passed) {
          results.skipped.push({
            pageId: page.id,
            reasons: qualityResult.issues,
          });
          continue;
        }

        // Approve the page
        const updatedPage: PageDesignSpec = {
          ...page,
          status: 'approved',
          approvedAt: now,
          lastModifiedAt: now,
          versionHistory: [
            ...page.versionHistory,
            {
              version: page.version,
              timestamp: now,
              summary: `Approved by ${reviewer || 'system'}${comments ? `: ${comments}` : ''}`,
              snapshotId: `snapshot-approved-${page.version}`,
              author: reviewer,
            },
          ],
        };

        runManager.updatePageDesign(runId, page.id, updatedPage);

        // Record approval
        runManager.recordPageApproval(runId, page.id, {
          pageDesignId: page.id,
          status: 'approved',
          reviewer,
          comments,
          timestamp: now,
          approvedVersion: page.version,
        });

        results.approved.push(page.id);
      } catch (error) {
        results.failed.push({
          pageId: page.id,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return NextResponse.json({
      success: true,
      approved: results.approved.length,
      skipped: results.skipped.length,
      failed: results.failed.length,
      details: results,
      timestamp: now,
    });
  } catch (error) {
    console.error('[Export API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to batch approve pages' },
      { status: 500 }
    );
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

function formatPageForExport(page: PageDesignSpec, includePreviews: boolean): Record<string, unknown> {
  const exported: Record<string, unknown> = {
    id: page.id,
    path: page.sitemapPagePath,
    title: page.title,
    description: page.description,
    type: page.pageType,
    purpose: page.purpose,
    version: page.version,
    status: page.status,
    scores: page.scores,
    layout: page.layout,
    ui: page.ui,
    ux: page.ux,
    animation: page.animation,
    content: {
      copy: page.content.copy,
      images: page.content.images?.map((img: ImageAsset) => ({
        ...img,
        // In production, this would be actual URLs to hosted assets
        generatedUrl: img.generatedUrl,
      })),
      videos: page.content.videos?.map((vid: VideoAsset) => ({
        ...vid,
        generatedUrl: vid.generatedUrl,
      })),
      icons: page.content.icons,
    },
    metadata: {
      generatedAt: page.generatedAt,
      approvedAt: page.approvedAt,
      exportedAt: page.exportedAt,
      lastModifiedAt: page.lastModifiedAt,
    },
  };

  if (includePreviews) {
    exported.previewScreenshots = page.previewScreenshots;
  }

  return exported;
}

function collectAssets(
  pages: PageDesignSpec[],
  type: 'images' | 'videos'
): { total: number; generated: number; pending: number; items: unknown[] } {
  const items: unknown[] = [];
  let generated = 0;
  let pending = 0;

  for (const page of pages) {
    const assets = type === 'images' ? page.content.images : page.content.videos;
    for (const asset of assets || []) {
      items.push({
        id: asset.id,
        pageId: page.id,
        pagePath: page.sitemapPagePath,
        role: asset.role,
        sectionId: asset.sectionId,
        generationPrompt: asset.generationPrompt,
        generatedUrl: asset.generatedUrl,
        isGenerated: !!asset.generatedUrl,
      });

      if (asset.generatedUrl) {
        generated++;
      } else if (asset.generationPrompt) {
        pending++;
      }
    }
  }

  return {
    total: items.length,
    generated,
    pending,
    items,
  };
}

function generateExportSummary(pages: PageDesignSpec[]): Record<string, unknown> {
  const totalImages = pages.reduce((sum, p) => sum + (p.content.images?.length || 0), 0);
  const totalVideos = pages.reduce((sum, p) => sum + (p.content.videos?.length || 0), 0);
  const totalCopyBlocks = pages.reduce((sum, p) => sum + (p.content.copy?.length || 0), 0);
  const totalSections = pages.reduce((sum, p) => sum + (p.layout.sections?.length || 0), 0);

  const pageTypes: Record<string, number> = {};
  pages.forEach(p => {
    pageTypes[p.pageType] = (pageTypes[p.pageType] || 0) + 1;
  });

  return {
    totalPages: pages.length,
    pageTypes,
    totalSections,
    totalCopyBlocks,
    assets: {
      images: totalImages,
      videos: totalVideos,
    },
    averageVersion: pages.reduce((sum, p) => sum + p.version, 0) / pages.length || 0,
  };
}

function runQualityGates(page: PageDesignSpec): string[] {
  const issues: string[] = [];

  // Check for required content
  if (!page.layout.sections || page.layout.sections.length === 0) {
    issues.push('Page has no layout sections defined');
  }

  if (!page.content.copy || page.content.copy.length === 0) {
    issues.push('Page has no copy/text content');
  }

  // Check for open feedback
  const openFeedback = (page.feedback || []).filter((f: FeedbackThread) => f.status === 'open');
  if (openFeedback.length > 0) {
    issues.push(`Page has ${openFeedback.length} unresolved feedback threads`);
  }

  // Check for accessibility features
  if (!page.ux.accessibilityFeatures || page.ux.accessibilityFeatures.length === 0) {
    issues.push('No accessibility features defined');
  }

  // Check for responsive breakpoints
  if (!page.layout.breakpoints || page.layout.breakpoints.length < 2) {
    issues.push('Insufficient responsive breakpoints defined');
  }

  // Check for pending assets (warning, not blocking)
  const pendingImages = (page.content.images || []).filter((i: ImageAsset) => i.generationPrompt && !i.generatedUrl);
  const pendingVideos = (page.content.videos || []).filter((v: VideoAsset) => v.generationPrompt && !v.generatedUrl);
  if (pendingImages.length + pendingVideos.length > 0) {
    // This is a warning, not a blocking issue
    // issues.push(`${pendingImages.length} images and ${pendingVideos.length} videos are pending generation`);
  }

  return issues;
}
