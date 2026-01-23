import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { savedAnalysesManager } from '../../../../../../lib/server/saved-analyses-manager';
import type { LoadSavedAnalysisRequest } from '../../../../../../lib/types/saved-analyses';

/**
 * POST /api/runs/[id]/competitor/load - Load a saved competitor analysis into the run
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: runId } = await params;

  try {
    const body: LoadSavedAnalysisRequest = await request.json();

    // Validate required fields
    if (!body.savedAnalysisId) {
      return NextResponse.json(
        {
          success: false,
          error: 'savedAnalysisId is required',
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

    // Get the saved analysis
    const savedAnalysis = savedAnalysesManager.getCompetitorAnalysis(body.savedAnalysisId);
    if (!savedAnalysis) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved competitor analysis not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Load the state into the run
    // We need to copy the state and mark it as ready (since it's already analyzed)
    const loadedState = {
      ...savedAnalysis.state,
      // Keep the status as 'ready' since the analysis is complete
      status: savedAnalysis.state.status === 'ready' ? 'ready' : savedAnalysis.state.status,
    };

    // Set the competitor state on the run
    runManager.setCompetitorState(runId, loadedState);

    return NextResponse.json({
      success: true,
      data: loadedState,
      message: `Loaded competitor analysis "${savedAnalysis.metadata.name}" with ${savedAnalysis.metadata.competitorCount} competitors`,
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
