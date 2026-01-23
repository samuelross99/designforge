import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { CompetitorDiscoveryAgent } from '../../../../../../lib/agents/competitor-discovery-agent';
import { eventEmitter } from '../../../../../../lib/server/event-emitter';
import type { RequestMoreCompetitorsRequest, CompetitorSite } from '../../../../../../lib/types/competitor-analysis';

/**
 * POST /api/runs/[id]/competitor/request-more - Request more competitor suggestions
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body: RequestMoreCompetitorsRequest = await request.json();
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

    // Validate count
    const count = body.count || 3;
    if (count < 1 || count > 10) {
      return NextResponse.json(
        {
          success: false,
          error: 'Count must be between 1 and 10',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if we can add more
    const currentCount = competitorState.competitors.length;
    const maxCompetitors = competitorState.settings.maxCompetitors;
    const availableSlots = maxCompetitors - currentCount;

    if (availableSlots <= 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Maximum number of competitors (${maxCompetitors}) already reached. Remove some competitors first.`,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const actualCount = Math.min(count, availableSlots);

    // Run discovery asynchronously
    discoverMoreCompetitorsAsync(
      id,
      run,
      competitorState.settings,
      competitorState.competitors,
      actualCount,
      body.industry,
      body.keywords
    ).catch((err) => {
      console.error('[RequestMore] Discovery error:', err);
    });

    return NextResponse.json({
      success: true,
      data: {
        message: `Searching for ${actualCount} more competitors...`,
        requestedCount: actualCount,
        availableSlots,
        industry: body.industry || competitorState.settings.industry,
        keywords: body.keywords || [],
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

/**
 * Run additional competitor discovery asynchronously.
 */
async function discoverMoreCompetitorsAsync(
  runId: string,
  run: any,
  settings: any,
  existingCompetitors: CompetitorSite[],
  count: number,
  industry?: string,
  keywords?: string[]
): Promise<void> {
  const agent = new CompetitorDiscoveryAgent({ verbose: true });

  try {
    // Get target URL from run configuration
    const targetUrl = run.config?.targetUrl || run.targetUrl || '';
    const targetName = run.config?.projectName || run.projectName || '';

    if (!targetUrl) {
      throw new Error('No target URL configured for this run');
    }

    const result = await agent.discover({
      targetSiteUrl: targetUrl,
      targetSiteName: targetName,
      industry: industry || settings.industry || 'technology',
      market: settings.market || 'Global',
      maxResults: count,
      existingCompetitors: existingCompetitors.map((c) => c.url),
      keywords,
    });

    if (result.success && result.output) {
      // Convert to CompetitorSite objects
      const newCompetitors = CompetitorDiscoveryAgent.toCompetitorSites(result.output);

      // Add each new competitor to the state
      for (const competitor of newCompetitors) {
        runManager.addCompetitor(runId, competitor);
      }

      // Emit event for UI updates
      eventEmitter.emitCompetitorDiscovered(
        runId,
        newCompetitors,
        result.output.industryInsights
      );
    } else {
      console.error('[RequestMore] Discovery failed:', result.error);
    }
  } catch (error) {
    console.error('[RequestMore] Discovery error:', error);
    throw error;
  }
}
