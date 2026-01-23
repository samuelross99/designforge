import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import type {
  FeedbackComment,
  FeedbackThread,
  AnnotationPosition,
} from '../../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId]/feedback - Get all feedback for a page design
 */
export async function GET(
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

    // Filter by status if provided
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get('status');

    let feedback = pageDesign.feedback || [];
    if (statusFilter) {
      feedback = feedback.filter(thread => thread.status === statusFilter);
    }

    return NextResponse.json({
      success: true,
      feedback,
      count: feedback.length,
      openCount: feedback.filter(t => t.status === 'open').length,
      resolvedCount: feedback.filter(t => t.status === 'resolved').length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Feedback API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get feedback' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages/[pageId]/feedback - Add feedback to a page design
 *
 * Request body:
 * {
 *   text: string - The feedback comment text
 *   author: string - Author name
 *   authorEmail?: string - Author email
 *   type: 'general' | 'issue' | 'suggestion' | 'question' | 'approval'
 *   priority?: 'low' | 'medium' | 'high' | 'critical'
 *   position?: { x: number, y: number, selector?: string, componentId?: string, sectionId?: string }
 *   parentThreadId?: string - If replying to existing thread
 *   scope?: { type: 'page' | 'section' | 'component' | 'general', targetId?: string }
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

    // Parse request body
    const body = await request.json();
    const {
      text,
      author,
      authorEmail,
      type = 'general',
      priority,
      position,
      parentThreadId,
      scope = { type: 'page' },
    } = body;

    // Validate required fields
    if (!text || typeof text !== 'string') {
      return NextResponse.json(
        { error: 'text is required' },
        { status: 400 }
      );
    }
    if (!author || typeof author !== 'string') {
      return NextResponse.json(
        { error: 'author is required' },
        { status: 400 }
      );
    }

    // Validate type
    const validTypes = ['general', 'issue', 'suggestion', 'question', 'approval'];
    if (!validTypes.includes(type)) {
      return NextResponse.json(
        { error: `Invalid type. Must be one of: ${validTypes.join(', ')}` },
        { status: 400 }
      );
    }

    // Create the comment
    const now = new Date().toISOString();
    const commentId = `fc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    const comment: FeedbackComment = {
      id: commentId,
      text,
      author,
      authorEmail,
      timestamp: now,
      type,
      priority,
      status: 'open',
      position: position as AnnotationPosition | undefined,
    };

    let updatedFeedback = [...(pageDesign.feedback || [])];

    if (parentThreadId) {
      // Add as reply to existing thread
      const threadIndex = updatedFeedback.findIndex(t => t.id === parentThreadId);
      if (threadIndex === -1) {
        return NextResponse.json(
          { error: 'Parent thread not found' },
          { status: 404 }
        );
      }

      comment.parentId = updatedFeedback[threadIndex].rootComment.id;
      updatedFeedback[threadIndex] = {
        ...updatedFeedback[threadIndex],
        replies: [...updatedFeedback[threadIndex].replies, comment],
        lastActivity: now,
      };
    } else {
      // Create new thread
      const threadId = `ft-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const newThread: FeedbackThread = {
        id: threadId,
        rootComment: comment,
        replies: [],
        status: 'open',
        lastActivity: now,
        scope,
      };
      updatedFeedback.push(newThread);
    }

    // Update page design
    const updatedDesign = {
      ...pageDesign,
      feedback: updatedFeedback,
      status: pageDesign.status === 'draft' ? 'feedback' : pageDesign.status,
      lastModifiedAt: now,
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      comment,
      threadId: parentThreadId || updatedFeedback[updatedFeedback.length - 1].id,
      feedbackCount: updatedFeedback.length,
      timestamp: now,
    });
  } catch (error) {
    console.error('[Feedback API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to add feedback' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/runs/[id]/pages/[pageId]/feedback - Update feedback thread status
 *
 * Request body:
 * {
 *   threadId: string - Thread ID to update
 *   status?: 'open' | 'resolved' | 'wont-fix'
 *   commentId?: string - Specific comment to update (status only)
 *   commentStatus?: 'open' | 'resolved' | 'wont-fix' | 'deferred'
 * }
 */
export async function PATCH(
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

    // Parse request body
    const body = await request.json();
    const { threadId, status, commentId, commentStatus } = body;

    if (!threadId) {
      return NextResponse.json(
        { error: 'threadId is required' },
        { status: 400 }
      );
    }

    // Find thread
    const updatedFeedback = [...(pageDesign.feedback || [])];
    const threadIndex = updatedFeedback.findIndex(t => t.id === threadId);

    if (threadIndex === -1) {
      return NextResponse.json(
        { error: 'Thread not found' },
        { status: 404 }
      );
    }

    const now = new Date().toISOString();

    // Update thread status
    if (status) {
      const validStatuses = ['open', 'resolved', 'wont-fix'];
      if (!validStatuses.includes(status)) {
        return NextResponse.json(
          { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
          { status: 400 }
        );
      }
      updatedFeedback[threadIndex] = {
        ...updatedFeedback[threadIndex],
        status,
        lastActivity: now,
      };
    }

    // Update specific comment status
    if (commentId && commentStatus) {
      const validCommentStatuses = ['open', 'resolved', 'wont-fix', 'deferred'];
      if (!validCommentStatuses.includes(commentStatus)) {
        return NextResponse.json(
          { error: `Invalid commentStatus. Must be one of: ${validCommentStatuses.join(', ')}` },
          { status: 400 }
        );
      }

      const thread = updatedFeedback[threadIndex];
      if (thread.rootComment.id === commentId) {
        thread.rootComment = { ...thread.rootComment, status: commentStatus };
      } else {
        const replyIndex = thread.replies.findIndex(r => r.id === commentId);
        if (replyIndex !== -1) {
          thread.replies[replyIndex] = { ...thread.replies[replyIndex], status: commentStatus };
        } else {
          return NextResponse.json(
            { error: 'Comment not found in thread' },
            { status: 404 }
          );
        }
      }
      updatedFeedback[threadIndex] = { ...thread, lastActivity: now };
    }

    // Update page design
    const updatedDesign = {
      ...pageDesign,
      feedback: updatedFeedback,
      lastModifiedAt: now,
    };

    // Check if all feedback is resolved
    const allResolved = updatedFeedback.every(t => t.status === 'resolved' || t.status === 'wont-fix');
    if (allResolved && pageDesign.status === 'feedback') {
      updatedDesign.status = 'draft';
    }

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      thread: updatedFeedback[threadIndex],
      timestamp: now,
    });
  } catch (error) {
    console.error('[Feedback API] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update feedback' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/pages/[pageId]/feedback - Delete a feedback thread
 *
 * Query params:
 * - threadId: string - Thread ID to delete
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
    const threadId = url.searchParams.get('threadId');

    if (!threadId) {
      return NextResponse.json(
        { error: 'threadId query parameter is required' },
        { status: 400 }
      );
    }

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

    // Remove thread
    const updatedFeedback = (pageDesign.feedback || []).filter(t => t.id !== threadId);

    if (updatedFeedback.length === (pageDesign.feedback || []).length) {
      return NextResponse.json(
        { error: 'Thread not found' },
        { status: 404 }
      );
    }

    // Update page design
    const now = new Date().toISOString();
    const updatedDesign = {
      ...pageDesign,
      feedback: updatedFeedback,
      lastModifiedAt: now,
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      deleted: threadId,
      remainingCount: updatedFeedback.length,
      timestamp: now,
    });
  } catch (error) {
    console.error('[Feedback API] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to delete feedback' },
      { status: 500 }
    );
  }
}
