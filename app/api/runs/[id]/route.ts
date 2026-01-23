/**
 * Individual Run API Routes
 *
 * Handles operations on a specific run:
 * - GET: Retrieve run details
 * - PATCH: Pause, resume, or cancel a run
 * - DELETE: Delete a completed/cancelled run
 *
 * @module designforge/app/api/runs/[id]/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../lib/server/run-manager';

type RouteParams = { params: Promise<{ id: string }> };

/**
 * GET /api/runs/[id] - Get run details
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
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

    return NextResponse.json({
      success: true,
      data: run,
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
 * PATCH /api/runs/[id] - Perform an action on a run
 *
 * Actions: pause, resume, cancel
 *
 * Request body:
 * - action: 'pause' | 'resume' | 'cancel'
 * - reason?: string (optional, for cancel action)
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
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

    let body: { action: string; reason?: string };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid JSON body',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const { action, reason } = body;

    if (!action || !['pause', 'resume', 'cancel'].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid action. Must be 'pause', 'resume', or 'cancel'",
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    let success = false;
    let message = '';

    switch (action) {
      case 'pause':
        success = runManager.pauseRun(id);
        message = success
          ? 'Run paused successfully'
          : 'Cannot pause run. It must be in running state.';
        break;

      case 'resume':
        success = runManager.resumeRun(id);
        message = success
          ? 'Run resumed successfully'
          : 'Cannot resume run. It must be in paused state.';
        break;

      case 'cancel':
        success = runManager.cancelRun(id, reason);
        message = success
          ? 'Run cancelled successfully'
          : 'Cannot cancel run. It may already be completed, failed, or cancelled.';
        break;
    }

    if (!success) {
      return NextResponse.json(
        {
          success: false,
          error: message,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Return updated run data
    const updatedRun = runManager.getRun(id);
    return NextResponse.json({
      success: true,
      message,
      data: updatedRun,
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
 * DELETE /api/runs/[id] - Delete a run
 *
 * Only completed, failed, or cancelled runs can be deleted.
 *
 * Query params:
 * - deleteArtifacts: 'true' | 'false' (default: false)
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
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

    // Check if run can be deleted
    if (!runManager.canDeleteRun(id)) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Cannot delete run. Only completed, failed, or cancelled runs can be deleted.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if artifacts should be deleted
    const deleteArtifacts =
      request.nextUrl.searchParams.get('deleteArtifacts') === 'true';

    const deleted = runManager.deleteRun(id, deleteArtifacts);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to delete run',
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: deleteArtifacts
        ? 'Run and artifacts deleted successfully'
        : 'Run deleted successfully (artifacts preserved)',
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
