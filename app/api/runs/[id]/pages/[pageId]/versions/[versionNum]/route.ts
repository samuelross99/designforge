import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../../lib/server/run-manager';
import type { PageDesignSpec, DesignVersion } from '../../../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId]/versions/[versionNum] - Get a specific version
 *
 * Returns the snapshot for a specific version number.
 *
 * Query params:
 * - compareWith: number - Compare with another version
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string; versionNum: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId, versionNum } = resolvedParams;
    const version = parseInt(versionNum, 10);

    // Parse query params
    const url = new URL(request.url);
    const compareWithStr = url.searchParams.get('compareWith');
    const compareWith = compareWithStr ? parseInt(compareWithStr, 10) : null;

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Find version in history
    const versionEntry = pageDesign.versionHistory?.find(v => v.version === version);
    if (!versionEntry) {
      return NextResponse.json(
        { error: 'Version not found', version },
        { status: 404 }
      );
    }

    // Get snapshot
    const snapshot = runManager.getDesignSnapshot(runId, versionEntry.snapshotId);
    if (!snapshot) {
      return NextResponse.json(
        {
          success: true,
          version: versionEntry,
          snapshotAvailable: false,
          message: 'Snapshot data not available',
        }
      );
    }

    // Handle comparison if requested
    let comparison = null;
    if (compareWith !== null) {
      const compareVersionEntry = pageDesign.versionHistory?.find(v => v.version === compareWith);
      if (compareVersionEntry) {
        comparison = runManager.compareDesignSnapshots(
          runId,
          compareVersionEntry.snapshotId,
          versionEntry.snapshotId
        );
      }
    }

    return NextResponse.json({
      success: true,
      version: versionEntry,
      snapshot: snapshot.snapshot,
      snapshotAvailable: true,
      createdAt: snapshot.createdAt,
      ...(comparison ? { comparison } : {}),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Version API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get version' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages/[pageId]/versions/[versionNum] - Restore a version
 *
 * Restores the page design to a specific version.
 * Creates a new version entry for the restoration.
 *
 * Request body:
 * {
 *   createNewVersion?: boolean - If true, creates a new version (default: true)
 *   summary?: string - Summary for the new version
 *   author?: string - Author name
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string; versionNum: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId, versionNum } = resolvedParams;
    const version = parseInt(versionNum, 10);

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Find version in history
    const versionEntry = pageDesign.versionHistory?.find(v => v.version === version);
    if (!versionEntry) {
      return NextResponse.json(
        { error: 'Version not found', version },
        { status: 404 }
      );
    }

    // Get snapshot
    const snapshot = runManager.getDesignSnapshot(runId, versionEntry.snapshotId);
    if (!snapshot) {
      return NextResponse.json(
        { error: 'Snapshot data not available for restoration' },
        { status: 400 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const {
      createNewVersion = true,
      summary = `Restored from version ${version}`,
      author,
    } = body;

    const restoredDesign = snapshot.snapshot;
    let newVersion = pageDesign.version;

    if (createNewVersion) {
      newVersion = pageDesign.version + 1;

      // Save new snapshot
      const newSnapshotId = runManager.saveDesignSnapshot(runId, pageId, restoredDesign, newVersion);

      // Create version entry for restoration
      const newVersionEntry: DesignVersion = {
        version: newVersion,
        label: `Restored from v${version}`,
        timestamp: new Date().toISOString(),
        author,
        summary,
        snapshotId: newSnapshotId,
        diffSummary: {
          layoutChanges: 1,
          uiChanges: 1,
          uxChanges: 1,
          animationChanges: 1,
          contentChanges: 1,
        },
      };

      // Update design with restored content and new version
      const updatedDesign: PageDesignSpec = {
        ...restoredDesign,
        version: newVersion,
        versionHistory: [...(pageDesign.versionHistory || []), newVersionEntry],
        lastModifiedAt: new Date().toISOString(),
      };

      runManager.updatePageDesign(runId, pageId, updatedDesign);
    } else {
      // Direct restore without new version (replaces current state)
      const updatedDesign: PageDesignSpec = {
        ...restoredDesign,
        version: pageDesign.version,
        versionHistory: pageDesign.versionHistory,
        lastModifiedAt: new Date().toISOString(),
      };

      runManager.updatePageDesign(runId, pageId, updatedDesign);
    }

    return NextResponse.json({
      success: true,
      restoredFromVersion: version,
      newVersion: createNewVersion ? newVersion : pageDesign.version,
      createdNewVersion: createNewVersion,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Version API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to restore version' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/pages/[pageId]/versions/[versionNum] - Delete a version snapshot
 *
 * Deletes the snapshot for a specific version. The version entry remains in history
 * but the full snapshot data is removed.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string; versionNum: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId, versionNum } = resolvedParams;
    const version = parseInt(versionNum, 10);

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Prevent deleting current version
    if (version === pageDesign.version) {
      return NextResponse.json(
        { error: 'Cannot delete snapshot for current version' },
        { status: 400 }
      );
    }

    // Find version in history
    const versionEntry = pageDesign.versionHistory?.find(v => v.version === version);
    if (!versionEntry) {
      return NextResponse.json(
        { error: 'Version not found', version },
        { status: 404 }
      );
    }

    // Delete snapshot
    const deleted = runManager.deleteDesignSnapshot(runId, versionEntry.snapshotId);

    return NextResponse.json({
      success: true,
      deletedSnapshot: deleted,
      version,
      message: deleted
        ? 'Snapshot deleted successfully'
        : 'Snapshot was already deleted or not found',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Version API] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to delete version snapshot' },
      { status: 500 }
    );
  }
}
