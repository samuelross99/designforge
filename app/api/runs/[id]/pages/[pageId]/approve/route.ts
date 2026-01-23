import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import type { PageDesignSpec } from '../../../../../../../lib/types/page-designer';

/**
 * POST /api/runs/[id]/pages/[pageId]/approve - Approve a page design
 *
 * Marks a page design as approved, making it ready for export.
 *
 * Request body:
 * {
 *   reviewer?: string - Reviewer name
 *   comments?: string - Approval comments
 *   version?: number - Specific version to approve (defaults to current)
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

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Check if design is ready for approval
    if (pageDesign.status === 'pending' || pageDesign.status === 'generating') {
      return NextResponse.json(
        { error: 'Page design must be generated before approval' },
        { status: 400 }
      );
    }

    // Check for open feedback
    const openFeedback = (pageDesign.feedback || []).filter(
      thread => thread.status === 'open'
    );
    if (openFeedback.length > 0) {
      return NextResponse.json(
        {
          error: `Cannot approve with ${openFeedback.length} open feedback threads. Resolve or dismiss them first.`,
          openFeedbackCount: openFeedback.length,
        },
        { status: 400 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const { reviewer, comments, version } = body;

    // Validate version if specified
    if (version && version !== pageDesign.version) {
      return NextResponse.json(
        {
          error: `Version mismatch. Current version is ${pageDesign.version}, but approval requested for version ${version}`,
        },
        { status: 400 }
      );
    }

    // Update to approved status
    const now = new Date().toISOString();
    const updatedDesign: PageDesignSpec = {
      ...pageDesign,
      status: 'approved',
      approvedAt: now,
      lastModifiedAt: now,
      versionHistory: [
        ...pageDesign.versionHistory,
        {
          version: pageDesign.version,
          timestamp: now,
          summary: `Approved by ${reviewer || 'unknown'}${comments ? `: ${comments}` : ''}`,
          snapshotId: `snapshot-approved-${pageDesign.version}`,
          author: reviewer,
        },
      ],
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    // Record approval in run manager
    runManager.recordPageApproval(runId, pageId, {
      pageDesignId: pageId,
      status: 'approved',
      reviewer,
      comments,
      timestamp: now,
      approvedVersion: pageDesign.version,
    });

    return NextResponse.json({
      success: true,
      page: updatedDesign,
      approval: {
        status: 'approved',
        version: pageDesign.version,
        reviewer,
        comments,
        timestamp: now,
      },
      timestamp: now,
    });
  } catch (error) {
    console.error('[Approve API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to approve page design' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/pages/[pageId]/approve - Revoke approval
 *
 * Revokes approval and returns the design to draft status.
 *
 * Query params:
 * - reason?: string - Reason for revoking approval
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Get query params
    const url = new URL(request.url);
    const reason = url.searchParams.get('reason');

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Check if design is approved
    if (pageDesign.status !== 'approved') {
      return NextResponse.json(
        { error: 'Page design is not approved' },
        { status: 400 }
      );
    }

    // Update to draft status
    const now = new Date().toISOString();
    const updatedDesign: PageDesignSpec = {
      ...pageDesign,
      status: 'draft',
      approvedAt: undefined,
      lastModifiedAt: now,
      versionHistory: [
        ...pageDesign.versionHistory,
        {
          version: pageDesign.version,
          timestamp: now,
          summary: `Approval revoked${reason ? `: ${reason}` : ''}`,
          snapshotId: `snapshot-revoked-${pageDesign.version}`,
        },
      ],
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    // Update approval record
    runManager.recordPageApproval(runId, pageId, {
      pageDesignId: pageId,
      status: 'changes-requested',
      comments: reason,
      timestamp: now,
    });

    return NextResponse.json({
      success: true,
      page: updatedDesign,
      reason,
      timestamp: now,
    });
  } catch (error) {
    console.error('[Approve API] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to revoke approval' },
      { status: 500 }
    );
  }
}
