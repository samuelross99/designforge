import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../lib/server/run-manager';
import type { PageDesignSpec } from '../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId] - Get a single page design
 *
 * Returns the full page design specification.
 *
 * Response headers include:
 * - ETag: Current version number
 * - Last-Modified: Last modification timestamp
 *
 * These can be used with If-Match header on PATCH for optimistic locking.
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

    // Create response with ETag headers for optimistic locking
    const response = NextResponse.json({
      success: true,
      page: pageDesign,
      timestamp: new Date().toISOString(),
    });

    // Set ETag headers for optimistic locking
    response.headers.set('ETag', String(pageDesign.version));
    response.headers.set('Last-Modified', pageDesign.lastModifiedAt);

    return response;
  } catch (error) {
    console.error('[Page API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get page design' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/runs/[id]/pages/[pageId] - Update a page design
 *
 * Request body: Partial<PageDesignSpec> - Fields to update
 *
 * Supports optimistic locking via:
 * - If-Match header: Expected version or lastModifiedAt timestamp
 * - expectedVersion in body: Expected version number
 *
 * Returns 409 Conflict if version mismatch detected.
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

    // Get existing page design
    const existingDesign = runManager.getPageDesign(runId, pageId);
    if (!existingDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const updates = await request.json();

    // === Optimistic Locking Check ===

    // Check If-Match header (ETag-style)
    const ifMatch = request.headers.get('If-Match');
    if (ifMatch) {
      // If-Match can be version number or lastModifiedAt timestamp
      const expectedVersion = parseInt(ifMatch, 10);

      if (!isNaN(expectedVersion)) {
        // Version-based check
        if (existingDesign.version !== expectedVersion) {
          return NextResponse.json(
            {
              error: 'Version conflict',
              code: 'VERSION_CONFLICT',
              expectedVersion,
              currentVersion: existingDesign.version,
              currentLastModified: existingDesign.lastModifiedAt,
              hint: 'The page design has been modified by another process. Please refresh and try again.',
            },
            { status: 409 }
          );
        }
      } else {
        // Timestamp-based check
        if (existingDesign.lastModifiedAt !== ifMatch) {
          return NextResponse.json(
            {
              error: 'Timestamp conflict',
              code: 'TIMESTAMP_CONFLICT',
              expectedTimestamp: ifMatch,
              currentTimestamp: existingDesign.lastModifiedAt,
              currentVersion: existingDesign.version,
              hint: 'The page design has been modified since you last loaded it. Please refresh and try again.',
            },
            { status: 409 }
          );
        }
      }
    }

    // Check expectedVersion in body (alternative approach)
    if (updates.expectedVersion !== undefined) {
      if (existingDesign.version !== updates.expectedVersion) {
        return NextResponse.json(
          {
            error: 'Version conflict',
            code: 'VERSION_CONFLICT',
            expectedVersion: updates.expectedVersion,
            currentVersion: existingDesign.version,
            currentLastModified: existingDesign.lastModifiedAt,
            hint: 'The page design has been modified by another process. Please refresh and try again.',
          },
          { status: 409 }
        );
      }
      // Remove expectedVersion from updates (it's not a real field)
      delete updates.expectedVersion;
    }

    // Check expectedLastModified in body (alternative timestamp approach)
    if (updates.expectedLastModified !== undefined) {
      if (existingDesign.lastModifiedAt !== updates.expectedLastModified) {
        return NextResponse.json(
          {
            error: 'Timestamp conflict',
            code: 'TIMESTAMP_CONFLICT',
            expectedTimestamp: updates.expectedLastModified,
            currentTimestamp: existingDesign.lastModifiedAt,
            currentVersion: existingDesign.version,
            hint: 'The page design has been modified since you last loaded it. Please refresh and try again.',
          },
          { status: 409 }
        );
      }
      delete updates.expectedLastModified;
    }

    // === End Optimistic Locking Check ===

    // Merge updates with existing design
    const updatedDesign: PageDesignSpec = {
      ...existingDesign,
      ...updates,
      id: existingDesign.id, // Prevent ID changes
      runId: existingDesign.runId, // Prevent runId changes
      sitemapPagePath: existingDesign.sitemapPagePath, // Prevent path changes
      lastModifiedAt: new Date().toISOString(),
    };

    // Save updated design
    runManager.updatePageDesign(runId, pageId, updatedDesign);

    // Return with ETag-compatible headers
    const response = NextResponse.json({
      success: true,
      page: updatedDesign,
      timestamp: new Date().toISOString(),
    });

    // Set ETag header for future optimistic locking
    response.headers.set('ETag', String(updatedDesign.version));
    response.headers.set('Last-Modified', updatedDesign.lastModifiedAt);

    return response;
  } catch (error) {
    console.error('[Page API] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update page design' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/pages/[pageId] - Delete a page design
 *
 * Removes the page design from the run.
 */
export async function DELETE(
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

    // Delete the design
    runManager.deletePageDesign(runId, pageId);

    return NextResponse.json({
      success: true,
      deleted: pageId,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Page API] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to delete page design' },
      { status: 500 }
    );
  }
}
