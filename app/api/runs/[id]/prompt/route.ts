import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import {
  generatePrompt,
  generateCompactPrompt,
} from '../../../../../lib/server/prompt-generator';

/**
 * GET /api/runs/[id]/prompt - Generate Claude Code prompt from plan
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const format = request.nextUrl.searchParams.get('format') || 'full';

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

    if (!run.plan) {
      return NextResponse.json(
        {
          success: false,
          error: 'Plan not yet generated for this run',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Check if there are any accepted items
    const acceptedCount = run.plan.items.filter(
      (i) => i.status === 'accepted' || i.status === 'modified'
    ).length;

    if (acceptedCount === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No items accepted. Accept at least one item to generate a prompt.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Generate the prompt
    if (format === 'compact') {
      const prompt = generateCompactPrompt(run.plan);
      return NextResponse.json({
        success: true,
        data: {
          format: 'compact',
          prompt,
          acceptedCount,
        },
        timestamp: new Date().toISOString(),
      });
    }

    const prompt = generatePrompt(run.plan);

    // Save the prompt to the run
    runManager.addPrompt(id, prompt);

    // Mark plan as exported
    runManager.updatePlan(id, { ...run.plan, status: 'exported' });

    return NextResponse.json({
      success: true,
      data: prompt,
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
 * POST /api/runs/[id]/prompt - Regenerate prompt with updated settings
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const body = await request.json();
    const run = runManager.getRun(id);

    if (!run || !run.plan) {
      return NextResponse.json(
        {
          success: false,
          error: 'Run or plan not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Apply any additional constraints or preferences
    if (body.constraints) {
      run.plan.feedback = {
        ...run.plan.feedback,
        constraints: [
          ...(run.plan.feedback?.constraints || []),
          ...body.constraints,
        ],
      };
      runManager.updatePlan(id, run.plan);
    }

    // Generate fresh prompt
    const prompt = generatePrompt(run.plan);

    // Update version
    const existingPrompts = run.prompts || [];
    prompt.version = existingPrompts.length + 1;

    // Save the prompt
    runManager.addPrompt(id, prompt);

    return NextResponse.json({
      success: true,
      data: prompt,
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
