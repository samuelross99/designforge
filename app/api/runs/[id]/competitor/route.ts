import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import type {
  UpdateCompetitorSettingsRequest,
} from '../../../../../lib/types/competitor-analysis';
import { DEFAULT_COMPETITOR_STATE } from '../../../../../lib/types/competitor-analysis';

/**
 * GET /api/runs/[id]/competitor - Get competitor analysis state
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

    // Return the competitor state, or default if not initialized
    const competitorState = run.metadata.competitorState || DEFAULT_COMPETITOR_STATE;

    return NextResponse.json({
      success: true,
      data: competitorState,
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
 * PATCH /api/runs/[id]/competitor - Update competitor settings
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: UpdateCompetitorSettingsRequest = await request.json();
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

    if (body.maxCompetitors !== undefined) {
      if (body.maxCompetitors < 1 || body.maxCompetitors > 10) {
        return NextResponse.json(
          {
            success: false,
            error: 'maxCompetitors must be between 1 and 10',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (body.crawlDepth !== undefined) {
      if (body.crawlDepth < 1 || body.crawlDepth > 5) {
        return NextResponse.json(
          {
            success: false,
            error: 'crawlDepth must be between 1 and 5',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (body.maxPagesPerCompetitor !== undefined) {
      if (body.maxPagesPerCompetitor < 1 || body.maxPagesPerCompetitor > 50) {
        return NextResponse.json(
          {
            success: false,
            error: 'maxPagesPerCompetitor must be between 1 and 50',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (body.minRelevanceScore !== undefined) {
      if (body.minRelevanceScore < 0 || body.minRelevanceScore > 10) {
        return NextResponse.json(
          {
            success: false,
            error: 'minRelevanceScore must be between 0 and 10',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (body.autoApproveThreshold !== undefined) {
      if (body.autoApproveThreshold < 0 || body.autoApproveThreshold > 10) {
        return NextResponse.json(
          {
            success: false,
            error: 'autoApproveThreshold must be between 0 and 10',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    // Validate screenshotViewports
    if (body.screenshotViewports) {
      const validViewports = ['desktop', 'tablet', 'mobile'];
      const invalidViewports = body.screenshotViewports.filter(
        v => !validViewports.includes(v)
      );
      if (invalidViewports.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid viewports: ${invalidViewports.join(', ')}. Must be one of: ${validViewports.join(', ')}`,
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    // Update settings
    runManager.setCompetitorSettings(id, body);
    const updatedState = runManager.getCompetitorState(id);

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
 * POST /api/runs/[id]/competitor - Initialize competitor analysis state
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    // Parse JSON body - return 400 for malformed JSON
    let body: { settings?: Partial<UpdateCompetitorSettingsRequest> };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid JSON in request body',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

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

    // Validate settings if provided
    const settings = body.settings || body;

    if (settings.mode && !['automatic', 'manual', 'none'].includes(settings.mode)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid mode. Must be "automatic", "manual", or "none"',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    if (settings.maxCompetitors !== undefined) {
      const maxComp = Number(settings.maxCompetitors);
      if (isNaN(maxComp) || maxComp < 1 || maxComp > 10) {
        return NextResponse.json(
          {
            success: false,
            error: 'maxCompetitors must be between 1 and 10',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (settings.crawlDepth !== undefined) {
      const depth = Number(settings.crawlDepth);
      if (isNaN(depth) || depth < 1 || depth > 5) {
        return NextResponse.json(
          {
            success: false,
            error: 'crawlDepth must be between 1 and 5',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (settings.maxPagesPerCompetitor !== undefined) {
      const maxPages = Number(settings.maxPagesPerCompetitor);
      if (isNaN(maxPages) || maxPages < 1 || maxPages > 50) {
        return NextResponse.json(
          {
            success: false,
            error: 'maxPagesPerCompetitor must be between 1 and 50',
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    if (settings.screenshotViewports) {
      const validViewports = ['desktop', 'tablet', 'mobile'];
      const viewports = Array.isArray(settings.screenshotViewports)
        ? settings.screenshotViewports
        : [];
      const invalidViewports = viewports.filter(
        (v: string) => !validViewports.includes(v)
      );
      if (invalidViewports.length > 0) {
        return NextResponse.json(
          {
            success: false,
            error: `Invalid viewports: ${invalidViewports.join(', ')}. Must be one of: ${validViewports.join(', ')}`,
            timestamp: new Date().toISOString(),
          },
          { status: 400 }
        );
      }
    }

    // Initialize competitor state with validated settings
    runManager.initializeCompetitorState(id, settings);
    const competitorState = runManager.getCompetitorState(id);

    return NextResponse.json({
      success: true,
      data: competitorState,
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
