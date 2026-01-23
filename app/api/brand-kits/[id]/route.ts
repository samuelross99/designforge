import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitVersion } from '../../../../lib/types/brand-kit';
import { BrandKitSchema } from '../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

/**
 * Get the directory path for a brand kit
 */
function getBrandKitDir(id: string): string {
  return path.join(BRAND_KITS_DIR, id);
}

/**
 * Get the brand kit JSON file path
 */
function getBrandKitFilePath(id: string): string {
  return path.join(getBrandKitDir(id), 'brand-kit.json');
}

/**
 * Get the history directory for a brand kit
 */
function getHistoryDir(id: string): string {
  return path.join(getBrandKitDir(id), 'history');
}

/**
 * Load a brand kit from disk
 */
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

/**
 * Save a brand kit to disk
 */
function saveBrandKit(brandKit: BrandKit): void {
  const kitDir = getBrandKitDir(brandKit.id);
  const filePath = getBrandKitFilePath(brandKit.id);

  if (!fs.existsSync(kitDir)) {
    fs.mkdirSync(kitDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

/**
 * Save a version snapshot
 */
function saveVersionSnapshot(brandKit: BrandKit, description?: string): BrandKitVersion {
  const historyDir = getHistoryDir(brandKit.id);
  if (!fs.existsSync(historyDir)) {
    fs.mkdirSync(historyDir, { recursive: true });
  }

  const versionId = `v-${Date.now()}`;
  const snapshotFilename = `${versionId}.json`;
  const snapshotPath = path.join(historyDir, snapshotFilename);

  // Save snapshot
  fs.writeFileSync(snapshotPath, JSON.stringify(brandKit, null, 2));

  const version: BrandKitVersion = {
    id: versionId,
    version: brandKit.currentVersion,
    description,
    createdAt: new Date().toISOString(),
    createdBy: 'user',
    snapshotPath: `history/${snapshotFilename}`,
  };

  return version;
}

/**
 * Delete a brand kit directory recursively
 */
function deleteBrandKitDir(id: string): void {
  const kitDir = getBrandKitDir(id);
  if (fs.existsSync(kitDir)) {
    fs.rmSync(kitDir, { recursive: true, force: true });
  }
}

/**
 * GET /api/brand-kits/[id]
 * Get a brand kit by ID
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
      data: brandKit,
    });
  } catch (error) {
    console.error('[BrandKit API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load brand kit' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/brand-kits/[id]
 * Update a brand kit
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { saveVersion = false, versionDescription } = body;

    const existingKit = loadBrandKit(id);
    if (!existingKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    // Optionally save current state as a version before updating
    if (saveVersion) {
      const version = saveVersionSnapshot(existingKit, versionDescription);
      existingKit.versions.push(version);
    }

    // Merge updates
    const updatedKit: BrandKit = {
      ...existingKit,
      ...body,
      id: existingKit.id, // Preserve ID
      createdAt: existingKit.createdAt, // Preserve creation date
      updatedAt: new Date().toISOString(),
      versions: saveVersion ? existingKit.versions : (body.versions || existingKit.versions),
    };

    // Validate with Zod
    const validation = BrandKitSchema.safeParse(updatedKit);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid brand kit data',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    saveBrandKit(updatedKit);

    return NextResponse.json({
      success: true,
      data: updatedKit,
    });
  } catch (error) {
    console.error('[BrandKit API] Error updating:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update brand kit' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/brand-kits/[id]
 * Partial update (e.g., toggle favorite, add tag)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const existingKit = loadBrandKit(id);
    if (!existingKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    // Handle specific patch operations
    const { action, ...data } = body;

    switch (action) {
      case 'toggleFavorite':
        existingKit.favorite = !existingKit.favorite;
        break;
      case 'addTag':
        if (data.tag && !existingKit.tags.includes(data.tag)) {
          existingKit.tags.push(data.tag);
        }
        break;
      case 'removeTag':
        existingKit.tags = existingKit.tags.filter(t => t !== data.tag);
        break;
      case 'linkProject':
        if (data.projectName && !existingKit.linkedProjects.includes(data.projectName)) {
          existingKit.linkedProjects.push(data.projectName);
        }
        break;
      case 'unlinkProject':
        existingKit.linkedProjects = existingKit.linkedProjects.filter(p => p !== data.projectName);
        break;
      default:
        // Generic partial update
        Object.assign(existingKit, data);
    }

    existingKit.updatedAt = new Date().toISOString();
    saveBrandKit(existingKit);

    return NextResponse.json({
      success: true,
      data: existingKit,
    });
  } catch (error) {
    console.error('[BrandKit API] Error patching:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update brand kit' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/brand-kits/[id]
 * Delete a brand kit
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const existingKit = loadBrandKit(id);
    if (!existingKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    // Check if linked to any projects
    if (existingKit.linkedProjects.length > 0) {
      const url = new URL(request.url);
      const force = url.searchParams.get('force') === 'true';

      if (!force) {
        return NextResponse.json(
          {
            success: false,
            error: 'Brand kit is linked to projects',
            linkedProjects: existingKit.linkedProjects,
            hint: 'Use ?force=true to delete anyway',
          },
          { status: 409 }
        );
      }
    }

    deleteBrandKitDir(id);

    return NextResponse.json({
      success: true,
      message: 'Brand kit deleted',
    });
  } catch (error) {
    console.error('[BrandKit API] Error deleting:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete brand kit' },
      { status: 500 }
    );
  }
}
