import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { savedAnalysesManager } from '../../../../../../lib/server/saved-analyses-manager';
import type { SaveInspirationRequest } from '../../../../../../lib/types/saved-analyses';

/**
 * POST /api/runs/[id]/inspiration/save - Save the current design inspirations to the library
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: runId } = await params;

  try {
    const body: SaveInspirationRequest = await request.json();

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

    // Get the inspiration state
    const inspirationState = runManager.getInspirationState(runId);
    if (!inspirationState || inspirationState.status === 'pending') {
      return NextResponse.json(
        {
          success: false,
          error: 'No design inspiration available to save. Run the discovery first.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if there are any approved inspirations
    const approvedInspirations = inspirationState.inspirations.filter(
      (i) => i.status === 'approved'
    );
    if (approvedInspirations.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No approved design inspirations to save.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Save the inspiration collection
    const metadata = savedAnalysesManager.saveInspiration(
      inspirationState,
      body,
      runId
    );

    return NextResponse.json({
      success: true,
      data: metadata,
      message: `Saved design inspiration "${body.name}" with ${metadata.inspirationCount} references`,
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
