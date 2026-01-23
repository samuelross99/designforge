/**
 * Clone Management API Routes
 *
 * Handles clone operations:
 * - POST: Create a new clone
 * - GET: List all clones
 *
 * @module designforge/app/api/clones/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCloneManager, type CloneManagerConfig } from '../../../lib/clone';
import type { CloneConfig } from '../../../lib/types/clone';
import { z } from 'zod';

// Validation schema for clone creation
const CreateCloneSchema = z.object({
  sourceUrl: z.string().url('Invalid source URL'),
  maxPages: z.number().min(1).max(100).optional().default(50),
  maxDepth: z.number().min(1).max(5).optional().default(3),
  downloadAssets: z.boolean().optional().default(true),
  assetTypes: z.array(z.enum(['image', 'font', 'document', 'video'])).optional().default(['image', 'font']),
  maxAssetSize: z.number().min(0).optional().default(10 * 1024 * 1024), // 10MB
  optimizeImages: z.boolean().optional().default(true),
  extractCopy: z.boolean().optional().default(true),
  extractStyles: z.boolean().optional().default(true),
  extractForms: z.boolean().optional().default(true),
  targetFramework: z.literal('nextjs-app').optional().default('nextjs-app'),
  typescript: z.boolean().optional().default(true),
  tailwind: z.boolean().optional().default(true),
  enableVerification: z.boolean().optional().default(false),
  autoStart: z.boolean().optional().default(false),
});

/**
 * GET /api/clones - List all clones
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const status = searchParams.get('status');
  const limit = parseInt(searchParams.get('limit') || '20', 10);
  const offset = parseInt(searchParams.get('offset') || '0', 10);

  try {
    const cloneManager = await getCloneManager();
    let clones = cloneManager.listClones();

    // Filter by status if provided
    if (status) {
      clones = clones.filter(c => c.status === status);
    }

    // Sort by creation date (newest first)
    clones.sort((a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // Apply pagination
    const total = clones.length;
    const paginatedClones = clones.slice(offset, offset + limit);

    return NextResponse.json({
      success: true,
      clones: paginatedClones,
      pagination: {
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Clones API] Error listing clones:', error);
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
 * POST /api/clones - Create a new clone
 *
 * Request body:
 * - sourceUrl: string (required) - URL to clone
 * - maxPages: number - Maximum pages to clone (default: 50)
 * - maxDepth: number - Maximum crawl depth (default: 3)
 * - downloadAssets: boolean - Download assets (default: true)
 * - assetTypes: string[] - Asset types to download
 * - autoStart: boolean - Start cloning immediately (default: false)
 */
export async function POST(request: NextRequest) {
  try {
    let body: unknown;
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

    // Validate input
    const validationResult = CreateCloneSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed',
          details: validationResult.error.issues,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const { autoStart, ...cloneConfigFields } = validationResult.data;
    const cloneConfig: CloneConfig = cloneConfigFields;

    const cloneManager = await getCloneManager();
    const metadata = await cloneManager.createClone(cloneConfig);

    // Optionally start the clone immediately
    if (autoStart) {
      // Start cloning in background (non-blocking)
      cloneManager.startClone(metadata.id).catch(error => {
        console.error(`[Clones API] Clone ${metadata.id} failed:`, error);
      });
    }

    return NextResponse.json({
      success: true,
      clone: metadata,
      message: autoStart ? 'Clone created and started' : 'Clone created',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Clones API] Error creating clone:', error);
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
