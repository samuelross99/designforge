/**
 * Clone Pages API Route
 *
 * Handles retrieving extracted pages from a clone.
 *
 * @module designforge/app/api/clones/[cloneId]/pages/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCloneManager } from '../../../../../lib/clone';

type RouteParams = { params: Promise<{ cloneId: string }> };

/**
 * GET /api/clones/[cloneId]/pages - List extracted pages
 *
 * Query params:
 * - type: Filter by page type (homepage, landing, blog, etc.)
 * - limit: Number of pages to return (default: 50)
 * - offset: Pagination offset (default: 0)
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;
  const searchParams = request.nextUrl.searchParams;
  const type = searchParams.get('type');
  const limit = parseInt(searchParams.get('limit') || '50', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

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

    let pages = cloneState.pages || [];

    // Filter by type if provided
    if (type) {
      pages = pages.filter(p => p.type === type);
    }

    // Sort by depth (shallower first) then by path
    pages.sort((a, b) => {
      if (a.depth !== b.depth) return a.depth - b.depth;
      return a.path.localeCompare(b.path);
    });

    // Apply pagination
    const total = pages.length;
    const paginatedPages = pages.slice(offset, offset + limit);

    // Return summary info for each page (not full content)
    const pageSummaries = paginatedPages.map(page => ({
      id: page.id,
      url: page.url,
      path: page.path,
      title: page.title,
      type: page.type,
      depth: page.depth,
      sectionsCount: page.sections?.length || 0,
      copyBlocksCount: page.copyBlocks?.length || 0,
      imagesCount: page.images?.length || 0,
      formsCount: page.forms?.length || 0,
      extractedAt: page.extractedAt,
    }));

    return NextResponse.json({
      success: true,
      pages: pageSummaries,
      pagination: {
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error getting pages for clone ${cloneId}:`, error);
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
