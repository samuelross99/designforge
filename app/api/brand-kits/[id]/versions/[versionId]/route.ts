import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitVersion } from '../../../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function getBrandKitDir(id: string): string {
  return path.join(BRAND_KITS_DIR, id);
}

function getBrandKitFilePath(id: string): string {
  return path.join(getBrandKitDir(id), 'brand-kit.json');
}

function loadBrandKit(id: string): BrandKit | null {
  const filePath = getBrandKitFilePath(id);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[BrandKit] Failed to load brand kit ${id}:`, error);
  }
  return null;
}

function saveBrandKit(brandKit: BrandKit): void {
  const filePath = getBrandKitFilePath(brandKit.id);
  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

function loadVersionSnapshot(brandKitId: string, snapshotPath: string): BrandKit | null {
  const fullPath = path.join(getBrandKitDir(brandKitId), snapshotPath);
  try {
    if (fs.existsSync(fullPath)) {
      return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[BrandKit] Failed to load version snapshot:`, error);
  }
  return null;
}

/**
 * GET /api/brand-kits/[id]/versions/[versionId]
 * Get a specific version snapshot
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const { id, versionId } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const version = brandKit.versions.find(v => v.id === versionId);
    if (!version) {
      return NextResponse.json(
        { success: false, error: 'Version not found' },
        { status: 404 }
      );
    }

    const snapshot = loadVersionSnapshot(id, version.snapshotPath);
    if (!snapshot) {
      return NextResponse.json(
        { success: false, error: 'Version snapshot file not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        version,
        snapshot,
      },
    });
  } catch (error) {
    console.error('[BrandKit Version API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load version' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/brand-kits/[id]/versions/[versionId]
 * Restore a version (makes it the current state)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const { id, versionId } = await params;
    const body = await request.json();
    const { saveCurrentAsVersion = true } = body;

    const brandKit = loadBrandKit(id);
    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const version = brandKit.versions.find(v => v.id === versionId);
    if (!version) {
      return NextResponse.json(
        { success: false, error: 'Version not found' },
        { status: 404 }
      );
    }

    const snapshot = loadVersionSnapshot(id, version.snapshotPath);
    if (!snapshot) {
      return NextResponse.json(
        { success: false, error: 'Version snapshot file not found' },
        { status: 404 }
      );
    }

    // Optionally save current state before restoring
    if (saveCurrentAsVersion) {
      const historyDir = path.join(getBrandKitDir(id), 'history');
      if (!fs.existsSync(historyDir)) {
        fs.mkdirSync(historyDir, { recursive: true });
      }

      const beforeRestoreId = `v-${Date.now()}-before-restore`;
      const beforeRestoreFilename = `${beforeRestoreId}.json`;
      const beforeRestorePath = path.join(historyDir, beforeRestoreFilename);

      fs.writeFileSync(beforeRestorePath, JSON.stringify(brandKit, null, 2));

      const beforeRestoreVersion: BrandKitVersion = {
        id: beforeRestoreId,
        version: brandKit.currentVersion,
        description: `Auto-saved before restoring to ${version.version}`,
        createdAt: new Date().toISOString(),
        createdBy: 'system',
        snapshotPath: `history/${beforeRestoreFilename}`,
      };

      brandKit.versions.push(beforeRestoreVersion);
    }

    // Restore the snapshot values, but preserve identity and metadata
    const restoredKit: BrandKit = {
      ...snapshot,
      id: brandKit.id, // Preserve current ID
      versions: brandKit.versions, // Keep full version history
      linkedProjects: brandKit.linkedProjects, // Keep project links
      currentVersion: version.version,
      updatedAt: new Date().toISOString(),
    };

    saveBrandKit(restoredKit);

    return NextResponse.json({
      success: true,
      data: restoredKit,
      message: `Restored to version ${version.version}`,
    });
  } catch (error) {
    console.error('[BrandKit Version API] Error restoring:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to restore version' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/brand-kits/[id]/versions/[versionId]
 * Delete a version snapshot
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const { id, versionId } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const versionIndex = brandKit.versions.findIndex(v => v.id === versionId);
    if (versionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Version not found' },
        { status: 404 }
      );
    }

    const version = brandKit.versions[versionIndex];

    // Delete the snapshot file
    const snapshotFullPath = path.join(getBrandKitDir(id), version.snapshotPath);
    if (fs.existsSync(snapshotFullPath)) {
      fs.unlinkSync(snapshotFullPath);
    }

    // Remove from versions array
    brandKit.versions.splice(versionIndex, 1);
    brandKit.updatedAt = new Date().toISOString();

    saveBrandKit(brandKit);

    return NextResponse.json({
      success: true,
      message: 'Version deleted',
    });
  } catch (error) {
    console.error('[BrandKit Version API] Error deleting:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete version' },
      { status: 500 }
    );
  }
}
