import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitSummary } from '../../../lib/types/brand-kit';
import { createEmptyBrandKit, BrandKitSchema } from '../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

/**
 * Ensure brand kits directory exists
 */
function ensureBrandKitsDir(): void {
  if (!fs.existsSync(BRAND_KITS_DIR)) {
    fs.mkdirSync(BRAND_KITS_DIR, { recursive: true });
  }
}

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
 * Load a brand kit from disk
 */
function loadBrandKit(id: string): BrandKit | null {
  const filePath = getBrandKitFilePath(id);
  try {
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return data;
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

  // Create subdirectories
  const subDirs = ['assets', 'history', 'sources'];
  for (const dir of subDirs) {
    const subDirPath = path.join(kitDir, dir);
    if (!fs.existsSync(subDirPath)) {
      fs.mkdirSync(subDirPath, { recursive: true });
    }
  }

  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

/**
 * Get all brand kit IDs
 */
function getAllBrandKitIds(): string[] {
  ensureBrandKitsDir();
  try {
    return fs.readdirSync(BRAND_KITS_DIR, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);
  } catch (error) {
    console.error('[BrandKit] Failed to list brand kits:', error);
    return [];
  }
}

/**
 * Convert a BrandKit to BrandKitSummary for list views
 */
function toSummary(kit: BrandKit): BrandKitSummary {
  const previewColors = kit.colors.slice(0, 5).map(c => c.hex);
  const primaryFont = kit.typography.find(t => t.role === 'body' || t.role === 'h1')?.fontFamily;
  const hasLogo = kit.assets.some(a => a.type === 'logo');

  return {
    id: kit.id,
    name: kit.name,
    previewColors,
    primaryFont,
    colorCount: kit.colors.length,
    hasLogo,
    source: kit.metadata.source,
    linkedProjectCount: kit.linkedProjects.length,
    favorite: kit.favorite,
    tags: kit.tags,
    updatedAt: kit.updatedAt,
  };
}

/**
 * GET /api/brand-kits
 * List all brand kits with optional filtering
 */
export async function GET(request: NextRequest) {
  try {
    ensureBrandKitsDir();
    const url = new URL(request.url);
    const search = url.searchParams.get('search')?.toLowerCase();
    const tag = url.searchParams.get('tag');
    const source = url.searchParams.get('source');
    const favoritesOnly = url.searchParams.get('favorites') === 'true';

    const ids = getAllBrandKitIds();
    const summaries: BrandKitSummary[] = [];

    for (const id of ids) {
      const kit = loadBrandKit(id);
      if (!kit) continue;

      // Apply filters
      if (search && !kit.name.toLowerCase().includes(search)) continue;
      if (tag && !kit.tags.includes(tag)) continue;
      if (source && kit.metadata.source !== source) continue;
      if (favoritesOnly && !kit.favorite) continue;

      summaries.push(toSummary(kit));
    }

    // Sort by updatedAt desc (most recent first)
    summaries.sort((a, b) =>
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );

    return NextResponse.json({
      success: true,
      data: summaries,
      total: summaries.length,
    });
  } catch (error) {
    console.error('[BrandKit API] Error listing brand kits:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to list brand kits' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/brand-kits
 * Create a new brand kit
 */
export async function POST(request: NextRequest) {
  try {
    ensureBrandKitsDir();
    const body = await request.json();

    const { name, source = 'manual', ...rest } = body;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return NextResponse.json(
        { success: false, error: 'Brand kit name is required' },
        { status: 400 }
      );
    }

    // Create new brand kit with defaults
    const brandKit = createEmptyBrandKit(name.trim(), source);

    // Apply any additional fields from body
    const finalKit: BrandKit = {
      ...brandKit,
      ...rest,
      id: brandKit.id, // Preserve generated ID
      name: name.trim(),
      metadata: {
        ...brandKit.metadata,
        source,
        ...(rest.metadata || {}),
      },
      createdAt: brandKit.createdAt,
      updatedAt: brandKit.updatedAt,
    };

    // Validate with Zod
    const validation = BrandKitSchema.safeParse(finalKit);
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

    saveBrandKit(finalKit);

    return NextResponse.json({
      success: true,
      data: finalKit,
    });
  } catch (error) {
    console.error('[BrandKit API] Error creating brand kit:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create brand kit' },
      { status: 500 }
    );
  }
}
