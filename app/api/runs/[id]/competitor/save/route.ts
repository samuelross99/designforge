import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { savedAnalysesManager } from '../../../../../../lib/server/saved-analyses-manager';
import type { SaveCompetitorAnalysisRequest } from '../../../../../../lib/types/saved-analyses';

/**
 * POST /api/runs/[id]/competitor/save - Save the current competitor analysis to the library
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: runId } = await params;

  try {
    const body: SaveCompetitorAnalysisRequest = await request.json();

    // Validate required fields
    if (!body.name || body.name.trim() === '') {
      return NextResponse.json(
        {
          success: false,
          error: 'Name is required',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Get the run
    const run = runManager.getRun(runId);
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

    // Get the competitor state
    const competitorState = runManager.getCompetitorState(runId);
    if (!competitorState || competitorState.status === 'pending') {
      return NextResponse.json(
        {
          success: false,
          error: 'No competitor analysis available to save. Run the analysis first.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if there are any completed competitors
    const completedCompetitors = competitorState.competitors.filter(
      (c) => c.status === 'completed'
    );
    if (completedCompetitors.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No completed competitor analyses to save.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Save the analysis
    const metadata = savedAnalysesManager.saveCompetitorAnalysis(
      competitorState,
      body,
      runId
    );

    return NextResponse.json({
      success: true,
      data: metadata,
      message: `Saved competitor analysis "${body.name}" with ${metadata.competitorCount} competitors`,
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
