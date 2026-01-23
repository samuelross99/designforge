import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import { buildSitemapTree, serializeTree, type DiscoveredLink, type CrawlProgress } from '../../../../../lib/crawl';
import type { SitemapUserModification, SitemapReviewStatus } from '../../../../../lib/server/types';

/**
 * GET /api/runs/[id]/sitemap - Get live sitemap tree for a run
 *
 * Returns the sitemap tree built from discovered links, and the proposed sitemap if available.
 */
export async function GET(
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

    // Get discovered links
    const discoveredLinks = runManager.getDiscoveredLinks(runId);

    // Get crawl progress
    const crawlProgress = runManager.getCrawlProgress(runId) || {
      discovered: 0,
      crawled: 0,
      queued: 0,
      failed: 0,
    };

    // Build sitemap tree
    const tree = buildSitemapTree(
      discoveredLinks.map((link: DiscoveredLink) => ({
        ...link,
        // Map status values to match DiscoveredLink expected types
        status: link.status as 'discovered' | 'crawling' | 'crawled' | 'queued' | 'failed',
      })) as DiscoveredLink[],
      crawlProgress
    );

    // Serialize tree (removes pathIndex Map which can't be JSON serialized)
    const serializedTree = serializeTree(tree);

    // Get proposed sitemap if available
    const proposedSitemap = runManager.getProposedSitemap(runId);

    return NextResponse.json({
      success: true,
      tree: serializedTree,
      progress: crawlProgress,
      proposedSitemap: proposedSitemap || null,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Sitemap API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to get sitemap' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/runs/[id]/sitemap - Update proposed sitemap with user modifications
 *
 * Request body:
 * {
 *   modifications: SitemapUserModification[] - List of user modifications
 *   status: SitemapReviewStatus - Current review status
 *   approve?: boolean - Whether to approve the sitemap
 * }
 */
export async function PATCH(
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
    const body = await request.json();
    const {
      modifications = [] as SitemapUserModification[],
      status = 'reviewing' as SitemapReviewStatus,
      approve = false,
    } = body;

    // Validate modifications
    if (!Array.isArray(modifications)) {
      return NextResponse.json(
        { error: 'modifications must be an array' },
        { status: 400 }
      );
    }

    // Check if proposed sitemap exists
    const existingProposed = runManager.getProposedSitemap(runId);
    if (!existingProposed) {
      return NextResponse.json(
        { error: 'No proposed sitemap found for this run. Generate one first.' },
        { status: 400 }
      );
    }

    // Update the proposed sitemap
    const updatedSitemap = runManager.updateProposedSitemap(
      runId,
      modifications,
      status,
      approve
    );

    if (!updatedSitemap) {
      return NextResponse.json(
        { error: 'Failed to update proposed sitemap' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      proposedSitemap: updatedSitemap,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Sitemap API] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update sitemap' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/sitemap - Set a proposed sitemap for a run
 *
 * Request body:
 * {
 *   sitemap: Sitemap - The proposed sitemap to set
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
    const body = await request.json();
    const { sitemap } = body;

    if (!sitemap || !sitemap.pages || !Array.isArray(sitemap.pages)) {
      return NextResponse.json(
        { error: 'Invalid sitemap: must have a pages array' },
        { status: 400 }
      );
    }

    // Set the proposed sitemap
    runManager.setProposedSitemap(runId, sitemap);

    // Get the newly set sitemap
    const proposedSitemap = runManager.getProposedSitemap(runId);

    return NextResponse.json({
      success: true,
      proposedSitemap,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Sitemap API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to set proposed sitemap' },
      { status: 500 }
    );
  }
}
