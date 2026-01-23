import { NextRequest, NextResponse } from 'next/server';
import { savedAnalysesManager } from '../../../../../lib/server/saved-analyses-manager';
import type { UpdateSavedAnalysisRequest } from '../../../../../lib/types/saved-analyses';

/**
 * GET /api/saved-analyses/competitor/[id] - Get a specific saved competitor analysis
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const analysis = savedAnalysesManager.getCompetitorAnalysis(id);

    if (!analysis) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved competitor analysis not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: analysis,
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
 * PATCH /api/saved-analyses/competitor/[id] - Update saved analysis metadata
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: UpdateSavedAnalysisRequest = await request.json();

    const updatedMetadata = savedAnalysesManager.updateCompetitorAnalysis(id, body);

    if (!updatedMetadata) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved competitor analysis not found',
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
 * DELETE /api/saved-analyses/competitor/[id] - Delete a saved competitor analysis
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const deleted = savedAnalysesManager.deleteCompetitorAnalysis(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Saved competitor analysis not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Competitor analysis deleted successfully',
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
