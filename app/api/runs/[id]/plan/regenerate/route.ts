import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import { regeneratePlan } from '../../../../../../lib/server/plan-generator';
import type { PlanItem } from '../../../../../../lib/server/types';

/**
 * POST /api/runs/[id]/plan/regenerate - Regenerate plan based on user feedback
 *
 * This endpoint regenerates the implementation plan taking into account
 * the user's rejected items and modifications. It preserves accepted items
 * and creates new alternatives for rejected ones.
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

    // Check if there are rejected items to regenerate for
    const rejectedItems = run.plan.items.filter(
      (item: PlanItem) => item.status === 'rejected'
    );

    if (rejectedItems.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No rejected items to regenerate alternatives for',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Regenerate the plan
    const regeneratedPlan = await regeneratePlan(run.plan, {
      rejectedItems,
      modifiedItems: run.plan.items.filter((item: PlanItem) => item.status === 'modified'),
      acceptedItems: run.plan.items.filter((item: PlanItem) => item.status === 'accepted'),
    });

    // Update the plan in run manager
    runManager.updatePlan(id, regeneratedPlan);

    return NextResponse.json({
      success: true,
      data: regeneratedPlan,
      message: `Plan regenerated with ${regeneratedPlan.items.filter((i: PlanItem) => i.status === 'pending').length} new suggestions`,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Plan Regenerate] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to regenerate plan',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
