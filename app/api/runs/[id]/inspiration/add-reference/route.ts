import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type {
  AddCustomReferenceRequest,
  DiscoveredInspiration,
  DetailedPageType,
} from '../../../../../../lib/types/inspiration-discovery';

/**
 * POST /api/runs/[id]/inspiration/add-reference - Add a custom reference URL
 *
 * Allows users to add their own design references to the inspiration collection.
 * The system will analyze the URL to extract design elements.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: AddCustomReferenceRequest = await request.json();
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

    // Validate URL
    if (!body.url) {
      return NextResponse.json(
        {
          success: false,
          error: 'URL is required',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    try {
      new URL(body.url);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid URL format',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Initialize inspiration state if needed
    let inspirationState = runManager.getInspirationState(id);
    if (!inspirationState) {
      runManager.initializeInspirationState(id);
      inspirationState = runManager.getInspirationState(id)!;
    }

    // Check for duplicate URLs
    const existingReference = inspirationState.inspirations.find(
      i => i.sourceUrl === body.url
    );
    if (existingReference) {
      return NextResponse.json(
        {
          success: false,
          error: 'This URL has already been added as a reference',
          data: existingReference,
          timestamp: new Date().toISOString(),
        },
        { status: 409 }
      );
    }

    // Extract site name from URL
    const url = new URL(body.url);
    const siteName = url.hostname.replace('www.', '');

    // Create the inspiration record
    // Note: Design elements will be populated by the DesignElementExtractor (TODO)
    const inspiration: DiscoveredInspiration = {
      id: `insp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sourceUrl: body.url,
      siteName: siteName,
      pageType: body.pageType || 'other' as DetailedPageType,
      designElements: [], // Will be populated by DesignElementExtractor
      status: 'pending',
      addedBy: 'user',
      forPageId: body.forPageId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Add the inspiration
    runManager.addDiscoveredInspiration(id, inspiration);

    // TODO: Trigger DesignElementExtractor to analyze the URL and extract design elements
    // This would be an async operation that updates the inspiration with extracted elements

    return NextResponse.json({
      success: true,
      data: inspiration,
      message: 'Reference added. Design elements will be extracted shortly.',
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
