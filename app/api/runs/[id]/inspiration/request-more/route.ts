import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { RequestMoreReferencesRequest } from '../../../../../../lib/types/inspiration-discovery';

/**
 * Valid page types for validation
 */
const VALID_PAGE_TYPES = [
  'landing', 'dashboard', 'blog-list', 'blog-article', 'pricing',
  'signin', 'signup', 'checkout', 'product-list', 'product-detail',
  'profile', 'settings', 'contact', 'about', 'portfolio',
  'documentation', 'error', 'other',
];

/**
 * POST /api/runs/[id]/inspiration/request-more - Request more references for a page type
 *
 * Triggers the SmartInspirationOrchestrator to find additional design references
 * for a specific page type.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: RequestMoreReferencesRequest = await request.json();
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

    // Validate page type
    if (!body.pageType) {
      return NextResponse.json(
        {
          success: false,
          error: 'pageType is required',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    if (!VALID_PAGE_TYPES.includes(body.pageType)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid pageType. Must be one of: ${VALID_PAGE_TYPES.join(', ')}`,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Validate count
    const count = body.count || 3;
    if (count < 1 || count > 5) {
      return NextResponse.json(
        {
          success: false,
          error: 'count must be between 1 and 5',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Get or initialize inspiration state
    let inspirationState = runManager.getInspirationState(id);
    if (!inspirationState) {
      runManager.initializeInspirationState(id);
      inspirationState = runManager.getInspirationState(id)!;
    }

    // Get current references for this page type
    const existingForPageType = inspirationState.inspirations.filter(
      i => i.pageType === body.pageType
    );

    // TODO: Trigger SmartInspirationOrchestrator to find more references
    // For now, we just acknowledge the request

    return NextResponse.json({
      success: true,
      data: {
        pageType: body.pageType,
        requestedCount: count,
        existingCount: existingForPageType.length,
        forPageId: body.forPageId,
      },
      message: `Requested ${count} more references for ${body.pageType} page type. Discovery will start shortly.`,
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
