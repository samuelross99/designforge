import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { PlanItem, UserQuestion } from '../../../../../../lib/server/types';

/**
 * POST /api/runs/[id]/plan/finalize - Finalize the implementation plan
 *
 * This endpoint marks the plan as approved and ready for prompt generation.
 * All items must be reviewed (no pending items) before finalization.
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

    // Check if all items have been reviewed
    const pendingItems = run.plan.items.filter(
      (item: PlanItem) => item.status === 'pending'
    );

    if (pendingItems.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `${pendingItems.length} item(s) still pending review. Please review all items before finalizing.`,
          data: { pendingCount: pendingItems.length },
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if there are any accepted or modified items to implement
    const actionableItems = run.plan.items.filter(
      (item: PlanItem) => item.status === 'accepted' || item.status === 'modified'
    );

    if (actionableItems.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No items accepted or modified. Please accept at least one item to finalize the plan.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if all required questions are answered
    const unansweredRequired = run.plan.questions.filter(
      (q: UserQuestion) => q.required && q.answer === undefined
    );

    if (unansweredRequired.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Please answer ${unansweredRequired.length} required question(s) before finalizing`,
          data: { unansweredQuestions: unansweredRequired.map((q: UserQuestion) => q.id) },
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Update plan status to approved
    const finalizedPlan = {
      ...run.plan,
      status: 'approved' as const,
      finalizedAt: new Date().toISOString(),
      summary: {
        ...run.plan.summary,
        totalItems: run.plan.items.length,
        acceptedCount: run.plan.items.filter((i: PlanItem) => i.status === 'accepted').length,
        modifiedCount: run.plan.items.filter((i: PlanItem) => i.status === 'modified').length,
        rejectedCount: run.plan.items.filter((i: PlanItem) => i.status === 'rejected').length,
        pendingCount: 0,
      },
    };

    runManager.updatePlan(id, finalizedPlan);

    return NextResponse.json({
      success: true,
      data: finalizedPlan,
      message: `Plan finalized with ${actionableItems.length} item(s) to implement`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Plan Finalize] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to finalize plan',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
