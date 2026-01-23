import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { AddCompetitorRequest, CompetitorSite } from '../../../../../../lib/types/competitor-analysis';

/**
 * POST /api/runs/[id]/competitor/add-site - Add a competitor site manually
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: AddCompetitorRequest = await request.json();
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

    const competitorState = runManager.getCompetitorState(id);

    if (!competitorState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor state not initialized',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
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

    // Basic URL validation
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(body.url);
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid URL. Must be a valid HTTP or HTTPS URL.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check for duplicates
    const existingCompetitor = competitorState.competitors.find(
      (c: CompetitorSite) => {
        try {
          const existingUrl = new URL(c.url);
          return existingUrl.hostname === parsedUrl.hostname;
        } catch {
          return c.url === body.url;
        }
      }
    );

    if (existingCompetitor) {
      return NextResponse.json(
        {
          success: false,
          error: `Competitor "${existingCompetitor.name}" with this domain already exists`,
          timestamp: new Date().toISOString(),
        },
        { status: 409 }
      );
    }

    // Check max competitors limit
    if (competitorState.competitors.length >= competitorState.settings.maxCompetitors) {
      return NextResponse.json(
        {
          success: false,
          error: `Maximum number of competitors (${competitorState.settings.maxCompetitors}) reached`,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Create new competitor
    const now = new Date().toISOString();
    const newCompetitor: CompetitorSite = {
      id: `competitor-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      url: parsedUrl.origin, // Normalize to origin
      name: body.name || parsedUrl.hostname.replace(/^www\./, ''),
      description: body.description,
      status: 'pending', // User-added competitors start as pending for approval in manual mode
      addedBy: 'user',
      createdAt: now,
      updatedAt: now,
    };

    // Add to state
    runManager.addCompetitor(id, newCompetitor);

    return NextResponse.json({
      success: true,
      data: {
        competitor: newCompetitor,
        state: runManager.getCompetitorState(id),
      },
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
