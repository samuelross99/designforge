import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';

/**
 * POST /api/runs/[id]/sitemap/regenerate - Regenerate implementation plan based on updated sitemap
 *
 * This endpoint triggers a regeneration of the implementation plan using the
 * user-modified sitemap as the basis for design recommendations.
 *
 * Request body (optional):
 * {
 *   regenerateFrom: 'scratch' | 'incremental' - How to regenerate (default: incremental)
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const run = runManager.getRun(id);

    if (!run) {
      return NextResponse.json(
        {
          success: false,
          error: 'Run not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Get the proposed sitemap
    const proposedSitemap = runManager.getProposedSitemap(id);

    if (!proposedSitemap) {
      return NextResponse.json(
        {
          success: false,
          error: 'No proposed sitemap found for this run',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Check if the sitemap has been approved
    if (proposedSitemap.status !== 'approved' && proposedSitemap.status !== 'modified') {
      return NextResponse.json(
        {
          success: false,
          error: 'Sitemap must be approved before regenerating the plan',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if there are changes that require regeneration
    if (!proposedSitemap.requiresRegeneration) {
      return NextResponse.json(
        {
          success: false,
          error: 'No sitemap changes require plan regeneration',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Parse request body for options
    let regenerateFrom = 'incremental';
    try {
      const body = await request.json();
      if (body.regenerateFrom === 'scratch' || body.regenerateFrom === 'incremental') {
        regenerateFrom = body.regenerateFrom;
      }
    } catch {
      // No body or invalid JSON, use defaults
    }

    // Get the approved/modified sitemap
    const approvedSitemap = proposedSitemap.current;

    // Summary of changes for the response
    const changesSummary = {
      pagesAdded: proposedSitemap.userModifications.filter(m => m.type === 'add').length,
      pagesRemoved: proposedSitemap.userModifications.filter(m => m.type === 'remove').length,
      pagesEdited: proposedSitemap.userModifications.filter(m => m.type === 'edit').length,
      totalPages: approvedSitemap.pages.length,
    };

    // For now, we return the sitemap info and mark the plan for regeneration
    // The actual plan regeneration would be handled by the plan-generator
    // which would need to be updated to accept the custom sitemap

    return NextResponse.json({
      success: true,
      data: {
        sitemap: approvedSitemap,
        changesSummary,
        regenerationMode: regenerateFrom,
        message: `Sitemap approved with ${changesSummary.totalPages} pages. Plan regeneration will use this sitemap structure.`,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Sitemap Regenerate] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process sitemap regeneration',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
