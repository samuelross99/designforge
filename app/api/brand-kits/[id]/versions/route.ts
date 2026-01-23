import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitVersion } from '../../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function getBrandKitDir(id: string): string {
  return path.join(BRAND_KITS_DIR, id);
}

function getBrandKitFilePath(id: string): string {
  return path.join(getBrandKitDir(id), 'brand-kit.json');
}

function getHistoryDir(id: string): string {
  return path.join(getBrandKitDir(id), 'history');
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

/**
 * GET /api/brand-kits/[id]/versions
 * List all versions for a brand kit
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        currentVersion: brandKit.currentVersion,
        versions: brandKit.versions,
      },
    });
  } catch (error) {
    console.error('[BrandKit Versions API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to list versions' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/brand-kits/[id]/versions
 * Create a new version snapshot
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { description, incrementVersion = true, createdBy = 'user' } = body;

    const brandKit = loadBrandKit(id);
    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    const historyDir = getHistoryDir(id);
    if (!fs.existsSync(historyDir)) {
      fs.mkdirSync(historyDir, { recursive: true });
    }

    // Generate version ID and filename
    const versionId = `v-${Date.now()}`;
    const snapshotFilename = `${versionId}.json`;
    const snapshotPath = path.join(historyDir, snapshotFilename);

    // Save snapshot of current state
    fs.writeFileSync(snapshotPath, JSON.stringify(brandKit, null, 2));

    // Create version record
    const version: BrandKitVersion = {
      id: versionId,
      version: brandKit.currentVersion,
      description: description || `Version ${brandKit.currentVersion}`,
      createdAt: new Date().toISOString(),
      createdBy,
      snapshotPath: `history/${snapshotFilename}`,
    };

    // Add to versions array
    brandKit.versions.push(version);

    // Optionally increment version number
    if (incrementVersion) {
      const parts = brandKit.currentVersion.split('.');
      const patch = parseInt(parts[2] || '0', 10) + 1;
      brandKit.currentVersion = `${parts[0]}.${parts[1]}.${patch}`;
    }

    brandKit.updatedAt = new Date().toISOString();
    saveBrandKit(brandKit);

    return NextResponse.json({
      success: true,
      data: {
        version,
        currentVersion: brandKit.currentVersion,
      },
    });
  } catch (error) {
    console.error('[BrandKit Versions API] Error creating version:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create version' },
      { status: 500 }
    );
  }
}
