import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import type { PageDesignSpec, DesignVersion } from '../../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId]/versions - List version history for a page design
 *
 * Returns the version history with metadata and optional snapshot comparison.
 *
 * Query params:
 * - includeSnapshots: 'true' | 'false' (default: false) - Include full snapshot data
 * - limit: number (default: 20) - Max versions to return
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Parse query params
    const url = new URL(request.url);
    const includeSnapshots = url.searchParams.get('includeSnapshots') === 'true';
    const limit = parseInt(url.searchParams.get('limit') || '20', 10);

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Get version history from design
    const versionHistory = pageDesign.versionHistory || [];

    // Get snapshots if requested
    const snapshots = runManager.getDesignSnapshots(runId, pageId);

    // Build response
    const versions = versionHistory
      .slice(0, limit)
      .map(version => {
        const snapshot = snapshots.find(s => s.id === version.snapshotId);
        return {
          version: version.version,
          label: version.label,
          timestamp: version.timestamp,
          author: version.author,
          summary: version.summary,
          regenerationScope: version.regenerationScope,
          triggeringFeedbackId: version.triggeringFeedbackId,
          snapshotId: version.snapshotId,
          diffSummary: version.diffSummary,
          hasSnapshot: !!snapshot,
          ...(includeSnapshots && snapshot ? { snapshot: snapshot.snapshot } : {}),
        };
      });

    return NextResponse.json({
      success: true,
      currentVersion: pageDesign.version,
      totalVersions: versionHistory.length,
      versions,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Versions API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get version history' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages/[pageId]/versions - Create a new version snapshot
 *
 * Creates a snapshot of the current design state.
 *
 * Request body:
 * {
 *   label?: string           - Version label
 *   summary: string          - Change summary
 *   author?: string          - Author name
 *   regenerationScope?: RegenerationScope
 *   triggeringFeedbackId?: string
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const {
      label,
      summary = 'Manual snapshot',
      author,
      regenerationScope,
      triggeringFeedbackId,
    } = body;

    // Increment version
    const newVersion = pageDesign.version + 1;

    // Save snapshot
    const snapshotId = runManager.saveDesignSnapshot(runId, pageId, pageDesign, newVersion);

    // Calculate diff from previous version if exists
    let diffSummary: DesignVersion['diffSummary'] | undefined;
    const previousSnapshot = runManager.getDesignSnapshotByVersion(
      runId,
      pageId,
      pageDesign.version
    );

    if (previousSnapshot) {
      const comparison = runManager.compareDesignSnapshots(runId, previousSnapshot.id, snapshotId);
      if (comparison) {
        diffSummary = {
          layoutChanges: comparison.layoutChanges,
          uiChanges: comparison.uiChanges,
          uxChanges: comparison.uxChanges,
          animationChanges: comparison.animationChanges,
          contentChanges: comparison.contentChanges,
        };
      }
    }

    // Create version entry
    const versionEntry: DesignVersion = {
      version: newVersion,
      label,
      timestamp: new Date().toISOString(),
      author,
      summary,
      regenerationScope,
      triggeringFeedbackId,
      snapshotId,
      diffSummary,
    };

    // Update page design with new version
    const updatedDesign: PageDesignSpec = {
      ...pageDesign,
      version: newVersion,
      versionHistory: [...(pageDesign.versionHistory || []), versionEntry],
      lastModifiedAt: new Date().toISOString(),
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      version: newVersion,
      snapshotId,
      diffSummary,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Versions API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to create version snapshot' },
      { status: 500 }
    );
  }
}
