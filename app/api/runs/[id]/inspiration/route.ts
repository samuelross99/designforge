import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import type {
  UpdateInspirationSettingsRequest,
} from '../../../../../lib/types/inspiration-discovery';
import { DEFAULT_INSPIRATION_STATE } from '../../../../../lib/types/inspiration-discovery';

/**
 * GET /api/runs/[id]/inspiration - Get inspiration state
 */
export async function GET(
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

    // Return the inspiration state, or default if not initialized
    const inspirationState = run.metadata.inspirationState || DEFAULT_INSPIRATION_STATE;

    return NextResponse.json({
      success: true,
      data: inspirationState,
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
 * PATCH /api/runs/[id]/inspiration - Update inspiration settings
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: UpdateInspirationSettingsRequest = await request.json();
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

    // Validate settings
    if (body.mode && !['automatic', 'manual', 'none'].includes(body.mode)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid mode. Must be "automatic", "manual", or "none"',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    if (body.referencesPerPageType !== undefined) {
      if (body.referencesPerPageType < 1 || body.referencesPerPageType > 5) {
        return NextResponse.json(
          {
            success: false,
            error: 'referencesPerPageType must be between 1 and 5',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (body.minQualityScore !== undefined) {
      if (body.minQualityScore < 0 || body.minQualityScore > 10) {
        return NextResponse.json(
          {
            success: false,
            error: 'minQualityScore must be between 0 and 10',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    // Update settings
    runManager.setInspirationSettings(id, body);
    const updatedState = runManager.getInspirationState(id);

    return NextResponse.json({
      success: true,
      data: updatedState,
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
 * POST /api/runs/[id]/inspiration - Initialize inspiration state
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json().catch(() => ({}));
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

    // Initialize inspiration state with optional settings
    runManager.initializeInspirationState(id, body.settings);
    const inspirationState = runManager.getInspirationState(id);

    return NextResponse.json({
      success: true,
      data: inspirationState,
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
