/**
 * Individual Clone Page API Route
 *
 * Handles retrieving a specific extracted page from a clone.
 *
 * @module designforge/app/api/clones/[cloneId]/pages/[pageId]/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCloneManager } from '../../../../../../lib/clone';

type RouteParams = { params: Promise<{ cloneId: string; pageId: string }> };

/**
 * GET /api/clones/[cloneId]/pages/[pageId] - Get a specific extracted page
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { cloneId, pageId } = await params;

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

    const page = cloneState.pages?.find(p => p.id === pageId);

    if (!page) {
      return NextResponse.json(
        {
          success: false,
          error: 'Page not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      page,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error getting page ${pageId} for clone ${cloneId}:`, error);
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
