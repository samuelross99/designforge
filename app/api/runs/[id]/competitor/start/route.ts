import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { CompetitorDiscoveryAgent } from '../../../../../../lib/agents/competitor-discovery-agent';
import { eventEmitter } from '../../../../../../lib/server/event-emitter';

/**
 * POST /api/runs/[id]/competitor/start - Start competitor analysis
 *
 * In automatic mode: Triggers AI competitor discovery
 * In manual mode: Waits for user to add competitors and approve
 */
export async function POST(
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

    const competitorState = runManager.getCompetitorState(id);

    if (!competitorState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Competitor state not initialized. Call POST /api/runs/[id]/competitor first.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if mode is 'none' - skip analysis
    if (competitorState.settings.mode === 'none') {
      runManager.setCompetitorStatus(id, 'skipped');
      return NextResponse.json({
        success: true,
        data: {
          message: 'Competitor analysis skipped (mode is "none")',
          state: runManager.getCompetitorState(id),
        },
        timestamp: new Date().toISOString(),
      });
    }

    // Check if already started
    if (competitorState.status !== 'pending') {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot start - current status is "${competitorState.status}"`,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Start the competitor analysis phase
    runManager.startCompetitorPhase(id);

    // In automatic mode, trigger AI competitor discovery
    // In manual mode, set to awaiting_approval for user to add competitors
    if (competitorState.settings.mode === 'automatic') {
      runManager.setCompetitorStatus(id, 'discovering');

      // Run discovery asynchronously (don't await - return immediately)
      runDiscoveryAsync(id, run, competitorState.settings).catch((err) => {
        console.error('[CompetitorStart] Discovery error:', err);
        runManager.setCompetitorStatus(id, 'failed');
      });

      return NextResponse.json({
        success: true,
        data: {
          message: 'Competitor discovery started in automatic mode',
          state: runManager.getCompetitorState(id),
        },
        timestamp: new Date().toISOString(),
      });
    } else {
      // Manual mode - wait for user to add competitors
      runManager.setCompetitorStatus(id, 'awaiting_approval');

      return NextResponse.json({
        success: true,
        data: {
          message: 'Competitor analysis ready for manual input. Add competitors using POST /api/runs/[id]/competitor/add-site',
          state: runManager.getCompetitorState(id),
        },
        timestamp: new Date().toISOString(),
      });
    }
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
 * Run competitor discovery asynchronously.
 * Updates the run state as discovery progresses.
 */
async function runDiscoveryAsync(
  runId: string,
  run: any,
  settings: any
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
      industry: settings.industry || 'technology',
      market: settings.market || 'Global',
      maxResults: settings.maxCompetitors || 5,
      existingCompetitors: [],
    });

    if (result.success && result.output) {
      // Convert to CompetitorSite objects and add to state
      const competitors = CompetitorDiscoveryAgent.toCompetitorSites(result.output);
      runManager.setDiscoveredCompetitors(runId, competitors);

      // Emit event for UI updates
      eventEmitter.emitCompetitorDiscovered(
        runId,
        competitors,
        result.output.industryInsights
      );

      // Move to awaiting_approval for user review
      runManager.setCompetitorStatus(runId, 'awaiting_approval');
    } else {
      console.error('[CompetitorStart] Discovery failed:', result.error);
      runManager.setCompetitorStatus(runId, 'failed');
    }
  } catch (error) {
    console.error('[CompetitorStart] Discovery error:', error);
    runManager.setCompetitorStatus(runId, 'failed');
    throw error;
  }
}
