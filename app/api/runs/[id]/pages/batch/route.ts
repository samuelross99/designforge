import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { PageDesignSpec, PageApproval, RegenerationScope } from '../../../../../../lib/types/page-designer';

/**
 * Batch operation result for tracking partial failures.
 */
interface BatchOperationResult<T = unknown> {
  pageId: string;
  success: boolean;
  result?: T;
  error?: string;
  errorCode?: string;
}

/**
 * Batch operation response.
 */
interface BatchOperationResponse<T = unknown> {
  success: boolean;
  totalRequested: number;
  succeeded: number;
  failed: number;
  results: BatchOperationResult<T>[];
  hasPartialFailure: boolean;
  timestamp: string;
}

/**
 * POST /api/runs/[id]/pages/batch - Execute batch operations on multiple pages
 *
 * Supports partial failures - continues processing even if some pages fail.
 *
 * Request body:
 * {
 *   operation: 'approve' | 'regenerate' | 'update' | 'delete' | 'generateScreenshots'
 *   pageIds: string[]                    - List of page IDs to operate on
 *   stopOnFirstError?: boolean           - Stop processing on first error (default: false)
 *   ...operationSpecificOptions
 * }
 *
 * For 'approve':
 * {
 *   reviewer?: string
 *   comments?: string
 *   qualityGate?: {
 *     minOverallScore?: number           - Minimum overall score to approve (default: 0)
 *     requireAllScores?: boolean         - Require all score categories (default: false)
 *   }
 * }
 *
 * For 'regenerate':
 * {
 *   scope?: RegenerationScope
 *   instructions?: string
 * }
 *
 * For 'update':
 * {
 *   updates: Partial<PageDesignSpec>     - Updates to apply to all pages
 * }
 *
 * For 'generateScreenshots':
 * {
 *   viewports?: ('mobile' | 'tablet' | 'desktop')[]
 *   fullPage?: boolean
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId } = resolvedParams;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json();
    const {
      operation,
      pageIds,
      stopOnFirstError = false,
      ...operationOptions
    } = body;

    // Validate required fields
    if (!operation) {
      return NextResponse.json(
        { error: 'operation is required' },
        { status: 400 }
      );
    }

    if (!pageIds || !Array.isArray(pageIds) || pageIds.length === 0) {
      return NextResponse.json(
        { error: 'pageIds must be a non-empty array' },
        { status: 400 }
      );
    }

    // Execute batch operation
    const results: BatchOperationResult[] = [];

    for (const pageId of pageIds) {
      try {
        const result = await executeBatchOperation(
          runId,
          pageId,
          operation,
          operationOptions
        );
        results.push(result);

        if (!result.success && stopOnFirstError) {
          break;
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        results.push({
          pageId,
          success: false,
          error: errorMessage,
          errorCode: 'UNEXPECTED_ERROR',
        });

        if (stopOnFirstError) {
          break;
        }
      }
    }

    // Calculate summary
    const succeeded = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    const hasPartialFailure = failed > 0 && succeeded > 0;

    const response: BatchOperationResponse = {
      success: failed === 0,
      totalRequested: pageIds.length,
      succeeded,
      failed,
      results,
      hasPartialFailure,
      timestamp: new Date().toISOString(),
    };

    // Return 207 Multi-Status for partial failures, 200 for full success/failure
    const statusCode = hasPartialFailure ? 207 : (failed === 0 ? 200 : 400);

    return NextResponse.json(response, { status: statusCode });
  } catch (error) {
    console.error('[Batch API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to execute batch operation' },
      { status: 500 }
    );
  }
}

/**
 * Execute a single batch operation on a page.
 */
async function executeBatchOperation(
  runId: string,
  pageId: string,
  operation: string,
  options: Record<string, unknown>
): Promise<BatchOperationResult> {
  // Get page design
  const pageDesign = runManager.getPageDesign(runId, pageId);
  if (!pageDesign) {
    return {
      pageId,
      success: false,
      error: 'Page design not found',
      errorCode: 'PAGE_NOT_FOUND',
    };
  }

  switch (operation) {
    case 'approve':
      return executeApprove(runId, pageId, pageDesign, options);

    case 'regenerate':
      return executeRegenerate(runId, pageId, pageDesign, options);

    case 'update':
      return executeUpdate(runId, pageId, pageDesign, options);

    case 'delete':
      return executeDelete(runId, pageId);

    case 'generateScreenshots':
      return executeGenerateScreenshots(runId, pageId, pageDesign, options);

    default:
      return {
        pageId,
        success: false,
        error: `Unknown operation: ${operation}`,
        errorCode: 'UNKNOWN_OPERATION',
      };
  }
}

/**
 * Execute approve operation with quality gate checking.
 */
function executeApprove(
  runId: string,
  pageId: string,
  pageDesign: PageDesignSpec,
  options: Record<string, unknown>
): BatchOperationResult {
  const {
    reviewer,
    comments,
    qualityGate,
  } = options as {
    reviewer?: string;
    comments?: string;
    qualityGate?: {
      minOverallScore?: number;
      requireAllScores?: boolean;
    };
  };

  // Check quality gate if specified
  if (qualityGate) {
    const scores = pageDesign.scores;

    // Check minimum overall score
    if (qualityGate.minOverallScore !== undefined) {
      if (!scores?.overallScore || scores.overallScore < qualityGate.minOverallScore) {
        return {
          pageId,
          success: false,
          error: `Overall score ${scores?.overallScore || 0} is below minimum ${qualityGate.minOverallScore}`,
          errorCode: 'QUALITY_GATE_FAILED',
          result: {
            currentScore: scores?.overallScore,
            requiredScore: qualityGate.minOverallScore,
          },
        };
      }
    }

    // Check if all score categories are present
    if (qualityGate.requireAllScores) {
      const requiredScores = ['layoutScore', 'uiScore', 'uxScore', 'accessibilityScore'];
      const missingScores = requiredScores.filter(
        s => scores?.[s as keyof typeof scores] === undefined
      );

      if (missingScores.length > 0) {
        return {
          pageId,
          success: false,
          error: `Missing required scores: ${missingScores.join(', ')}`,
          errorCode: 'MISSING_SCORES',
          result: { missingScores },
        };
      }
    }
  }

  // Check if already approved
  if (pageDesign.status === 'approved') {
    return {
      pageId,
      success: true,
      result: { alreadyApproved: true },
    };
  }

  // Record approval
  const approval: PageApproval = {
    pageDesignId: pageId,
    approved: true,
    approvedAt: new Date().toISOString(),
    reviewer: reviewer as string,
    comments: comments as string,
    version: pageDesign.version,
  };

  runManager.recordPageApproval(runId, pageId, approval);

  // Update page design status
  const updatedDesign: PageDesignSpec = {
    ...pageDesign,
    status: 'approved',
    approvedAt: new Date().toISOString(),
    lastModifiedAt: new Date().toISOString(),
  };

  runManager.updatePageDesign(runId, pageId, updatedDesign);

  return {
    pageId,
    success: true,
    result: {
      status: 'approved',
      approvedAt: updatedDesign.approvedAt,
    },
  };
}

/**
 * Execute regenerate operation (placeholder - actual regeneration would require AI).
 */
function executeRegenerate(
  runId: string,
  pageId: string,
  pageDesign: PageDesignSpec,
  options: Record<string, unknown>
): BatchOperationResult {
  const { scope, instructions } = options as {
    scope?: RegenerationScope;
    instructions?: string;
  };

  // Mark as regenerating
  const updatedDesign: PageDesignSpec = {
    ...pageDesign,
    status: 'regenerating',
    lastModifiedAt: new Date().toISOString(),
  };

  runManager.updatePageDesign(runId, pageId, updatedDesign);

  return {
    pageId,
    success: true,
    result: {
      status: 'regenerating',
      scope: scope || 'full',
      queued: true,
      message: 'Regeneration queued. Full implementation requires AI integration.',
    },
  };
}

/**
 * Execute update operation.
 */
function executeUpdate(
  runId: string,
  pageId: string,
  pageDesign: PageDesignSpec,
  options: Record<string, unknown>
): BatchOperationResult {
  const { updates } = options as { updates?: Partial<PageDesignSpec> };

  if (!updates) {
    return {
      pageId,
      success: false,
      error: 'updates object is required for update operation',
      errorCode: 'MISSING_UPDATES',
    };
  }

  // Merge updates
  const updatedDesign: PageDesignSpec = {
    ...pageDesign,
    ...updates,
    id: pageDesign.id, // Prevent ID changes
    runId: pageDesign.runId,
    sitemapPagePath: pageDesign.sitemapPagePath,
    lastModifiedAt: new Date().toISOString(),
  };

  runManager.updatePageDesign(runId, pageId, updatedDesign);

  return {
    pageId,
    success: true,
    result: {
      updated: true,
      version: updatedDesign.version,
    },
  };
}

/**
 * Execute delete operation.
 */
function executeDelete(runId: string, pageId: string): BatchOperationResult {
  const deleted = runManager.deletePageDesign(runId, pageId);

  if (deleted) {
    // Also delete associated snapshots
    runManager.deletePageDesignSnapshots(runId, pageId);

    return {
      pageId,
      success: true,
      result: { deleted: true },
    };
  }

  return {
    pageId,
    success: false,
    error: 'Failed to delete page design',
    errorCode: 'DELETE_FAILED',
  };
}

/**
 * Execute screenshot generation operation.
 */
async function executeGenerateScreenshots(
  runId: string,
  pageId: string,
  pageDesign: PageDesignSpec,
  options: Record<string, unknown>
): Promise<BatchOperationResult> {
  const { viewports, fullPage } = options as {
    viewports?: ('mobile' | 'tablet' | 'desktop')[];
    fullPage?: boolean;
  };

  // Check if design is ready for screenshots
  if (pageDesign.status === 'pending') {
    return {
      pageId,
      success: false,
      error: 'Page design has not been generated yet',
      errorCode: 'DESIGN_NOT_READY',
    };
  }

  // Note: Full implementation would call the screenshot service
  // For now, return a placeholder indicating the operation was queued
  return {
    pageId,
    success: true,
    result: {
      queued: true,
      viewports: viewports || ['desktop', 'tablet', 'mobile'],
      fullPage: fullPage ?? true,
      message: 'Screenshot generation queued. Use the preview API to generate screenshots.',
    },
  };
}

/**
 * GET /api/runs/[id]/pages/batch - Get batch operation status/summary
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId } = resolvedParams;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get all page designs
    const pageDesigns = runManager.getPageDesigns(runId);
    const approvals = runManager.getPageApprovals(runId);

    // Calculate summary statistics
    const statusCounts = {
      pending: 0,
      generating: 0,
      draft: 0,
      feedback: 0,
      regenerating: 0,
      approved: 0,
      exported: 0,
    };

    for (const design of pageDesigns) {
      statusCounts[design.status]++;
    }

    const scoreSummary = {
      totalWithScores: 0,
      averageOverallScore: 0,
      minOverallScore: 100,
      maxOverallScore: 0,
    };

    let totalScore = 0;
    for (const design of pageDesigns) {
      if (design.scores?.overallScore !== undefined) {
        scoreSummary.totalWithScores++;
        totalScore += design.scores.overallScore;
        scoreSummary.minOverallScore = Math.min(
          scoreSummary.minOverallScore,
          design.scores.overallScore
        );
        scoreSummary.maxOverallScore = Math.max(
          scoreSummary.maxOverallScore,
          design.scores.overallScore
        );
      }
    }

    if (scoreSummary.totalWithScores > 0) {
      scoreSummary.averageOverallScore = Math.round(totalScore / scoreSummary.totalWithScores);
    } else {
      scoreSummary.minOverallScore = 0;
    }

    return NextResponse.json({
      success: true,
      summary: {
        totalPages: pageDesigns.length,
        statusCounts,
        approvedCount: approvals.filter(a => a.approved).length,
        scoreSummary,
      },
      availableOperations: [
        'approve',
        'regenerate',
        'update',
        'delete',
        'generateScreenshots',
      ],
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Batch API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get batch operation status' },
      { status: 500 }
    );
  }
}
