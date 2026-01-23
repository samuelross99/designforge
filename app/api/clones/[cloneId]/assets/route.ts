/**
 * Clone Assets API Route
 *
 * Handles retrieving downloaded assets from a clone.
 *
 * @module designforge/app/api/clones/[cloneId]/assets/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCloneManager } from '../../../../../lib/clone';

type RouteParams = { params: Promise<{ cloneId: string }> };

/**
 * GET /api/clones/[cloneId]/assets - List downloaded assets
 *
 * Query params:
 * - type: Filter by asset type (image, font, document, video)
 * - limit: Number of assets to return (default: 100)
 * - offset: Pagination offset (default: 0)
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;
  const searchParams = request.nextUrl.searchParams;
  const type = searchParams.get('type');
  const limit = parseInt(searchParams.get('limit') || '100', 10);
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

    if (!cloneState.assetManifest) {
      return NextResponse.json({
        success: true,
        assets: [],
        summary: {
          totalAssets: 0,
          totalSizeBytes: 0,
          byType: {},
        },
        pagination: {
          page: 1,
          pageSize: limit,
          total: 0,
          totalPages: 0,
        },
        timestamp: new Date().toISOString(),
      });
    }

    let assets = cloneState.assetManifest.assets || [];

    // Filter by type if provided
    if (type) {
      assets = assets.filter(a => a.type === type);
    }

    // Sort by type then by original URL
    assets.sort((a, b) => {
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.originalUrl.localeCompare(b.originalUrl);
    });

    // Apply pagination
    const total = assets.length;
    const paginatedAssets = assets.slice(offset, offset + limit);

    // Calculate summary statistics
    const allAssets = cloneState.assetManifest.assets || [];
    const summary = {
      totalAssets: cloneState.assetManifest.totalAssets,
      totalSizeBytes: cloneState.assetManifest.totalSizeBytes,
      totalSizeMB: Math.round(cloneState.assetManifest.totalSizeBytes / (1024 * 1024) * 100) / 100,
      byType: allAssets.reduce((acc, asset) => {
        if (!acc[asset.type]) {
          acc[asset.type] = { count: 0, sizeBytes: 0 };
        }
        acc[asset.type].count++;
        acc[asset.type].sizeBytes += asset.sizeBytes;
        return acc;
      }, {} as Record<string, { count: number; sizeBytes: number }>),
    };

    return NextResponse.json({
      success: true,
      assets: paginatedAssets,
      summary,
      pagination: {
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error getting assets for clone ${cloneId}:`, error);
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
