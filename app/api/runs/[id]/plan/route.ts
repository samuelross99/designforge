import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import {
  updatePlanItem,
  answerQuestion,
} from '../../../../../lib/server/plan-generator';
import { generatePrompt } from '../../../../../lib/server/prompt-generator';

/**
 * GET /api/runs/[id]/plan - Get implementation plan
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

    return NextResponse.json({
      success: true,
      data: run.plan,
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
 * PATCH /api/runs/[id]/plan - Update plan with user decisions
 */
export async function PATCH(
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

    let updatedPlan = run.plan;

    // Update items
    if (body.items) {
      for (const itemUpdate of body.items) {
        updatedPlan = updatePlanItem(
          updatedPlan,
          itemUpdate.id,
          itemUpdate.updates
        );
      }
    }

    // Answer questions
    if (body.questions) {
      for (const questionAnswer of body.questions) {
        updatedPlan = answerQuestion(
          updatedPlan,
          questionAnswer.id,
          questionAnswer.answer
        );
      }
    }

    // Update feedback
    if (body.feedback) {
      updatedPlan.feedback = {
        ...updatedPlan.feedback,
        ...body.feedback,
      };
    }

    // Update status
    if (body.status) {
      updatedPlan.status = body.status;
    }

    // Save updated plan
    runManager.updatePlan(id, updatedPlan);

    return NextResponse.json({
      success: true,
      data: updatedPlan,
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
 * POST /api/runs/[id]/plan/approve - Approve plan and mark as ready
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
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

    // Check if all required questions are answered
    const unansweredRequired = run.plan.questions.filter(
      (q) => q.required && q.answer === undefined
    );

    if (unansweredRequired.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Please answer ${unansweredRequired.length} required question(s) before approving`,
          data: { unansweredQuestions: unansweredRequired.map((q) => q.id) },
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Update plan status to approved
    const updatedPlan = { ...run.plan, status: 'approved' as const };
    runManager.updatePlan(id, updatedPlan);

    return NextResponse.json({
      success: true,
      data: updatedPlan,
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
