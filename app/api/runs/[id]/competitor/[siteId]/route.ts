import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { UpdateCompetitorStatusRequest, CompetitorSite } from '../../../../../../lib/types/competitor-analysis';

/**
 * GET /api/runs/[id]/competitor/[siteId] - Get a specific competitor site
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; siteId: string }> }
) {
  const { id, siteId } = await params;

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

    const competitorState = runManager.getCompetitorState(id);

    if (!competitorState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor state not initialized',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const competitor = competitorState.competitors.find(
      (c: CompetitorSite) => c.id === siteId
    );

    if (!competitor) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Include knowledge base if available
    const knowledgeBase = competitorState.knowledgeBases[siteId];

    return NextResponse.json({
      success: true,
      data: {
        competitor,
        knowledgeBase: knowledgeBase || null,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/runs/[id]/competitor/[siteId] - Update competitor status (approve/reject)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; siteId: string }> }
) {
  const { id, siteId } = await params;

  try {
    const body: UpdateCompetitorStatusRequest = await request.json();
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

    const competitorState = runManager.getCompetitorState(id);

    if (!competitorState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor state not initialized',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Validate status
    if (!body.status || !['approved', 'rejected'].includes(body.status)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid status. Must be "approved" or "rejected"',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Find the competitor
    const competitor = competitorState.competitors.find(
      (c: CompetitorSite) => c.id === siteId
    );

    if (!competitor) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Update status
    const updated = runManager.updateCompetitorSiteStatus(id, siteId, body.status);

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to update competitor status',
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        message: `Competitor "${competitor.name}" ${body.status}`,
        state: runManager.getCompetitorState(id),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/competitor/[siteId] - Remove a competitor site
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; siteId: string }> }
) {
  const { id, siteId } = await params;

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

    const competitorState = runManager.getCompetitorState(id);

    if (!competitorState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor state not initialized',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Find the competitor to get name for confirmation message
    const competitor = competitorState.competitors.find(
      (c: CompetitorSite) => c.id === siteId
    );

    if (!competitor) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    const competitorName = competitor.name;

    // Remove competitor
    const removed = runManager.removeCompetitor(id, siteId);

    if (!removed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to remove competitor',
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        message: `Competitor "${competitorName}" removed`,
        state: runManager.getCompetitorState(id),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
