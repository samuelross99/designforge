import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';

/**
 * POST /api/runs/[id]/inspiration/start - Start the inspiration discovery phase
 *
 * This endpoint initiates the automatic discovery of design inspirations.
 * It triggers the SmartInspirationOrchestrator (when implemented) to:
 * 1. Detect page types from captured screenshots
 * 2. Find best-practice design references for each page type
 * 3. Extract borrowable design elements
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

    // Check if inspiration state exists
    const inspirationState = runManager.getInspirationState(id);
    if (!inspirationState) {
      // Initialize with defaults if not set
      runManager.initializeInspirationState(id);
    }

    // Check if mode is 'none' - skip discovery
    const currentState = runManager.getInspirationState(id)!;
    if (currentState.settings.mode === 'none') {
      runManager.setInspirationStatus(id, 'skipped');
      return NextResponse.json({
        success: true,
        data: runManager.getInspirationState(id),
        message: 'Inspiration discovery skipped (mode is "none")',
        timestamp: new Date().toISOString(),
      });
    }

    // Check if already in progress
    if (['detecting', 'discovering', 'extracting'].includes(currentState.status)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Inspiration discovery already in progress',
          data: currentState,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if already complete
    if (currentState.status === 'ready') {
      return NextResponse.json({
        success: true,
        data: currentState,
        message: 'Inspiration discovery already complete',
        timestamp: new Date().toISOString(),
      });
    }

    // Start the inspiration phase
    runManager.startInspirationPhase(id);

    // TODO: Trigger SmartInspirationOrchestrator here
    // For now, we just mark it as started and return
    // The orchestrator will be called from the pipeline integration

    return NextResponse.json({
      success: true,
      data: runManager.getInspirationState(id),
      message: 'Inspiration discovery started',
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
