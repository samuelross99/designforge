import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { UpdateInspirationStatusRequest } from '../../../../../../lib/types/inspiration-discovery';

/**
 * GET /api/runs/[id]/inspiration/[inspirationId] - Get a specific inspiration
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; inspirationId: string }> }
) {
  const { id, inspirationId } = await params;

  try {
    const inspirationState = runManager.getInspirationState(id);

    if (!inspirationState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Inspiration state not found for this run',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    const inspiration = inspirationState.inspirations.find(i => i.id === inspirationId);

    if (!inspiration) {
      return NextResponse.json(
        {
          success: false,
          error: 'Inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: inspiration,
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
 * PATCH /api/runs/[id]/inspiration/[inspirationId] - Update inspiration status (approve/reject)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; inspirationId: string }> }
) {
  const { id, inspirationId } = await params;

  try {
    const body: UpdateInspirationStatusRequest = await request.json();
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

    // Validate status
    if (!['approved', 'rejected'].includes(body.status)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid status. Must be "approved" or "rejected"',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Update inspiration status
    const updated = runManager.updateInspirationStatus(id, inspirationId, body.status);

    if (!updated) {
      return NextResponse.json(
        {
          success: false,
          error: 'Inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    const inspirationState = runManager.getInspirationState(id);
    const inspiration = inspirationState?.inspirations.find(i => i.id === inspirationId);

    return NextResponse.json({
      success: true,
      data: inspiration,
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
 * DELETE /api/runs/[id]/inspiration/[inspirationId] - Remove an inspiration
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; inspirationId: string }> }
) {
  const { id, inspirationId } = await params;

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

    // Remove inspiration
    const removed = runManager.removeInspiration(id, inspirationId);

    if (!removed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Inspiration removed',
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
