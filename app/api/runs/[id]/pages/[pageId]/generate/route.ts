import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import { PageDesignAgent, type PageDesignInput } from '../../../../../../../lib/agents/page-design-agent';
import type { PageDesignSpec } from '../../../../../../../lib/types/page-designer';

/**
 * POST /api/runs/[id]/pages/[pageId]/generate - Generate a page design
 *
 * Uses the Page Design Agent to generate a comprehensive page design
 * based on all previous phase outputs.
 *
 * Request body:
 * {
 *   designDepth?: 'quick' | 'standard' | 'comprehensive'
 *   brandGuidelines?: { colorPalette?: string[], fonts?: string[], ... }
 *   targetAudience?: string
 *   industry?: string
 *   designStyle?: 'modern' | 'classic' | 'minimal' | 'bold' | 'playful' | 'corporate'
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get existing page design
    const existingDesign = runManager.getPageDesign(runId, pageId);
    if (!existingDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const {
      designDepth = 'standard',
      brandGuidelines,
      targetAudience,
      industry,
      designStyle,
    } = body;

    // Update status to generating
    runManager.updatePageDesign(runId, pageId, {
      ...existingDesign,
      status: 'generating',
      lastModifiedAt: new Date().toISOString(),
    });

    // Get sitemap page info
    const proposedSitemap = runManager.getProposedSitemap(runId);
    const sitemapPage = proposedSitemap?.current?.pages?.find(
      (p: any) => p.path === existingDesign.sitemapPagePath
    );

    if (!sitemapPage) {
      return NextResponse.json(
        { error: 'Sitemap page not found' },
        { status: 400 }
      );
    }

    // Get previous phase outputs
    const phaseOutputs = runManager.getPhaseOutputs(runId);

    // Build agent input
    const agentInput: PageDesignInput = {
      sitemapPage,
      runId,
      // Get screenshots if available
      screenshotPaths: runManager.getScreenshotPaths(runId, existingDesign.sitemapPagePath),
      // Phase outputs
      pageReview: phaseOutputs?.pageReviews?.find(
        (r: any) => r.url?.includes(existingDesign.sitemapPagePath)
      ),
      siteContext: phaseOutputs?.siteContext,
      pageOptimization: phaseOutputs?.pageOptimizations?.find(
        (o: any) => o.url?.includes(existingDesign.sitemapPagePath)
      ),
      enhancedCritique: phaseOutputs?.enhancedCritiques?.find(
        (c: any) => c.url?.includes(existingDesign.sitemapPagePath)
      ),
      pageCopyAnalysis: phaseOutputs?.pageCopyAnalyses?.find(
        (a: any) => a.url?.includes(existingDesign.sitemapPagePath)
      ),
      siteMessaging: phaseOutputs?.siteMessaging,
      copyRecommendations: phaseOutputs?.copyRecommendations?.find(
        (r: any) => r.url?.includes(existingDesign.sitemapPagePath)
      ),
      copywritingProposal: phaseOutputs?.copywritingProposal,
      // Design constraints
      brandGuidelines,
      targetAudience,
      industry,
      designStyle,
    };

    // Create and run the agent
    const agent = new PageDesignAgent({
      designDepth,
      verbose: true,
      timeoutMs: 300000, // 5 minutes
    });

    const result = await agent.run(agentInput);

    if (!result.success || !result.output) {
      // Revert status on failure
      runManager.updatePageDesign(runId, pageId, {
        ...existingDesign,
        status: 'pending',
        lastModifiedAt: new Date().toISOString(),
      });

      return NextResponse.json(
        {
          error: result.error || 'Design generation failed',
          rawResponse: result.rawResponse,
        },
        { status: 500 }
      );
    }

    // Update with generated design
    const generatedDesign: PageDesignSpec = {
      ...result.output,
      id: existingDesign.id, // Keep original ID
      runId: existingDesign.runId,
      sitemapPagePath: existingDesign.sitemapPagePath,
      status: 'draft',
      version: existingDesign.version,
      versionHistory: existingDesign.versionHistory,
      feedback: existingDesign.feedback,
      generatedAt: new Date().toISOString(),
      lastModifiedAt: new Date().toISOString(),
      generatedBy: 'claude',
    };

    runManager.updatePageDesign(runId, pageId, generatedDesign);

    return NextResponse.json({
      success: true,
      page: generatedDesign,
      durationMs: result.durationMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Generate API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate page design' },
      { status: 500 }
    );
  }
}
