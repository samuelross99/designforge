import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { savedAnalysesManager } from '../../../../../../lib/server/saved-analyses-manager';
import type { LoadSavedAnalysisRequest } from '../../../../../../lib/types/saved-analyses';

/**
 * POST /api/runs/[id]/inspiration/load - Load a saved design inspiration into the run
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

    // Get the saved inspiration
    const savedInspiration = savedAnalysesManager.getInspiration(body.savedAnalysisId);
    if (!savedInspiration) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved design inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Load the state into the run
    const loadedState = {
      ...savedInspiration.state,
      // Keep the status as 'ready' since the analysis is complete
      status: savedInspiration.state.status === 'ready' ? 'ready' : savedInspiration.state.status,
    };

    // Set the inspiration state on the run
    runManager.setInspirationState(runId, loadedState);

    return NextResponse.json({
      success: true,
      data: loadedState,
      message: `Loaded design inspiration "${savedInspiration.metadata.name}" with ${savedInspiration.metadata.inspirationCount} references`,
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
