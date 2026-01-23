/**
 * Individual Clone API Routes
 *
 * Handles operations on a specific clone:
 * - GET: Retrieve clone details
 * - POST: Start or perform actions on a clone
 * - DELETE: Delete a clone
 *
 * @module designforge/app/api/clones/[cloneId]/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCloneManager } from '../../../../lib/clone';

type RouteParams = { params: Promise<{ cloneId: string }> };

/**
 * GET /api/clones/[cloneId] - Get clone details
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;

  try {
    const cloneManager = await getCloneManager();
    const cloneState = cloneManager.getClone(cloneId);

    if (!cloneState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Clone not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Determine what to include in response
    const searchParams = request.nextUrl.searchParams;
    const includePages = searchParams.get('includePages') === 'true';
    const includeBrand = searchParams.get('includeBrand') === 'true';
    const includeAssets = searchParams.get('includeAssets') === 'true';

    const response: {
      metadata: typeof cloneState.metadata;
      pages?: typeof cloneState.pages;
      brand?: typeof cloneState.brand;
      assetManifest?: typeof cloneState.assetManifest;
      generatedProject?: typeof cloneState.generatedProject;
    } = {
      metadata: cloneState.metadata,
    };

    if (includePages) {
      response.pages = cloneState.pages;
    }

    if (includeBrand) {
      response.brand = cloneState.brand;
    }

    if (includeAssets) {
      response.assetManifest = cloneState.assetManifest;
    }

    // Always include generated project info if available
    if (cloneState.generatedProject) {
      response.generatedProject = cloneState.generatedProject;
    }

    return NextResponse.json({
      success: true,
      data: response,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error getting clone ${cloneId}:`, error);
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
 * POST /api/clones/[cloneId] - Perform an action on a clone
 *
 * Actions:
 * - start: Start the cloning process
 * - generate: Regenerate the Next.js project
 *
 * Request body:
 * - action: 'start' | 'generate'
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;

  try {
    const cloneManager = await getCloneManager();
    const cloneState = cloneManager.getClone(cloneId);

    if (!cloneState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Clone not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    let body: { action: string };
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

    const { action } = body;

    if (!action || !['start', 'generate'].includes(action)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid action. Must be 'start' or 'generate'",
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    switch (action) {
      case 'start': {
        // Check if clone can be started
        if (cloneState.metadata.status !== 'pending') {
          return NextResponse.json(
            {
              success: false,
              error: `Cannot start clone. Current status: ${cloneState.metadata.status}`,
              timestamp: new Date().toISOString(),
            },
            { status: 400 }
          );
        }

        // Start cloning in background (non-blocking)
        cloneManager.startClone(cloneId).catch(error => {
          console.error(`[Clones API] Clone ${cloneId} failed:`, error);
        });

        return NextResponse.json({
          success: true,
          message: 'Clone started',
          timestamp: new Date().toISOString(),
        });
      }

      case 'generate': {
        // Regenerate requires extraction to be complete
        if (!['ready', 'failed'].includes(cloneState.metadata.status)) {
          return NextResponse.json(
            {
              success: false,
              error: 'Cannot regenerate. Clone must be in ready or failed state.',
              timestamp: new Date().toISOString(),
            },
            { status: 400 }
          );
        }

        // Note: Regeneration would restart from the generation phase
        // This is a placeholder for now
        return NextResponse.json({
          success: false,
          error: 'Regeneration not yet implemented',
          timestamp: new Date().toISOString(),
        }, { status: 501 });
      }

      default:
        return NextResponse.json(
          {
            success: false,
            error: 'Unknown action',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error(`[Clones API] Error performing action on clone ${cloneId}:`, error);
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
 * DELETE /api/clones/[cloneId] - Delete a clone
 *
 * Query params:
 * - force: 'true' | 'false' - Force delete even if in progress (default: false)
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;

  try {
    const cloneManager = await getCloneManager();
    const cloneState = cloneManager.getClone(cloneId);

    if (!cloneState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Clone not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Check if force delete
    const force = request.nextUrl.searchParams.get('force') === 'true';

    // Check if clone is in progress
    const inProgressStatuses = ['crawling', 'extracting', 'downloading-assets', 'generating', 'verifying'];
    if (inProgressStatuses.includes(cloneState.metadata.status) && !force) {
      return NextResponse.json(
        {
          success: false,
          error: 'Cannot delete clone in progress. Use ?force=true to force delete.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const deleted = await cloneManager.deleteClone(cloneId);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Failed to delete clone',
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Clone deleted successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error deleting clone ${cloneId}:`, error);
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
