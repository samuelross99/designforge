import { NextRequest, NextResponse } from 'next/server';
import { savedAnalysesManager } from '../../../../../lib/server/saved-analyses-manager';
import type { UpdateSavedAnalysisRequest } from '../../../../../lib/types/saved-analyses';

/**
 * GET /api/saved-analyses/inspiration/[id] - Get a specific saved design inspiration
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const inspiration = savedAnalysesManager.getInspiration(id);

    if (!inspiration) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved design inspiration not found',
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
 * PATCH /api/saved-analyses/inspiration/[id] - Update saved inspiration metadata
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: UpdateSavedAnalysisRequest = await request.json();

    const updatedMetadata = savedAnalysesManager.updateInspiration(id, body);

    if (!updatedMetadata) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved design inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updatedMetadata,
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
 * DELETE /api/saved-analyses/inspiration/[id] - Delete a saved design inspiration
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const deleted = savedAnalysesManager.deleteInspiration(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved design inspiration not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Design inspiration deleted successfully',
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
