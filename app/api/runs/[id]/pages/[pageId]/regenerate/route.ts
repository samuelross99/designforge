import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import { PageDesignAgent, type RegenerationInput } from '../../../../../../../lib/agents/page-design-agent';
import type { PageDesignSpec, RegenerationScope } from '../../../../../../../lib/types/page-designer';

/**
 * POST /api/runs/[id]/pages/[pageId]/regenerate - Regenerate parts of a page design
 *
 * Uses the Page Design Agent to regenerate specific parts of a design
 * based on user instructions and feedback.
 *
 * Request body:
 * {
 *   scope: 'full' | 'layout' | 'ui' | 'ux' | 'animation' | 'copy' | 'images' | 'videos' | 'section'
 *   targetSectionId?: string - Required if scope is 'section'
 *   instructions: string - User instructions for regeneration
 *   keepElements?: string[] - Element IDs to preserve
 *   feedbackIds?: string[] - Feedback IDs to address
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

    // Check if design has been generated
    if (existingDesign.status === 'pending') {
      return NextResponse.json(
        { error: 'Page design has not been generated yet. Use /generate first.' },
        { status: 400 }
      );
    }

    // Parse request body
    const body = await request.json();
    const {
      scope,
      targetSectionId,
      instructions,
      keepElements,
      feedbackIds,
    } = body;

    // Validate scope
    const validScopes: RegenerationScope[] = [
      'full', 'layout', 'ui', 'ux', 'animation', 'copy', 'images', 'videos', 'section'
    ];
    if (!scope || !validScopes.includes(scope)) {
      return NextResponse.json(
        { error: `Invalid scope. Must be one of: ${validScopes.join(', ')}` },
        { status: 400 }
      );
    }

    // Validate section-specific regeneration
    if (scope === 'section' && !targetSectionId) {
      return NextResponse.json(
        { error: 'targetSectionId is required when scope is "section"' },
        { status: 400 }
      );
    }

    // Validate instructions
    if (!instructions || typeof instructions !== 'string') {
      return NextResponse.json(
        { error: 'instructions is required' },
        { status: 400 }
      );
    }

    // Get feedback to address
    let feedbackToAddress: string[] = [];
    if (feedbackIds?.length) {
      feedbackToAddress = existingDesign.feedback
        .flatMap(thread => [thread.rootComment, ...thread.replies])
        .filter(comment => feedbackIds.includes(comment.id))
        .map(comment => comment.text);
    }

    // Update status to regenerating
    runManager.updatePageDesign(runId, pageId, {
      ...existingDesign,
      status: 'regenerating',
      lastModifiedAt: new Date().toISOString(),
    });

    // Build regeneration input
    const regenerationInput: RegenerationInput = {
      existingDesign,
      scope,
      targetSectionId,
      instructions,
      keepElements,
      feedbackToAddress,
    };

    // Create and run the agent
    const agent = new PageDesignAgent({
      verbose: true,
      timeoutMs: 300000, // 5 minutes
    });

    const result = await agent.regenerate(regenerationInput);

    if (!result.success || !result.output) {
      // Revert status on failure
      runManager.updatePageDesign(runId, pageId, {
        ...existingDesign,
        status: 'draft',
        lastModifiedAt: new Date().toISOString(),
      });

      return NextResponse.json(
        {
          error: result.error || 'Regeneration failed',
          rawResponse: result.rawResponse,
        },
        { status: 500 }
      );
    }

    // Mark addressed feedback as resolved
    if (feedbackIds?.length) {
      const updatedFeedback = result.output.feedback.map(thread => {
        if (feedbackIds.includes(thread.rootComment.id)) {
          return { ...thread, status: 'resolved' as const };
        }
        return thread;
      });
      result.output.feedback = updatedFeedback;
    }

    // Update with regenerated design
    const regeneratedDesign: PageDesignSpec = {
      ...result.output,
      status: 'draft',
      lastModifiedAt: new Date().toISOString(),
    };

    runManager.updatePageDesign(runId, pageId, regeneratedDesign);

    return NextResponse.json({
      success: true,
      page: regeneratedDesign,
      scope,
      previousVersion: existingDesign.version,
      newVersion: regeneratedDesign.version,
      durationMs: result.durationMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Regenerate API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to regenerate page design' },
      { status: 500 }
    );
  }
}
