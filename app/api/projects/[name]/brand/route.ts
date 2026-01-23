import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  BrandGuidelines,
  BrandColor,
  BrandTypography,
  BrandAsset
} from '../../../../../lib/server/types';
import { createEmptyBrandGuidelines, createEmptyKnowledgeBase } from '../../../../../lib/server/types';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the knowledge base directory path for a project
 */
function getProjectKBPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the knowledge base JSON file path
 */
function getKBFilePath(projectName: string): string {
  return path.join(getProjectKBPath(projectName), 'knowledge-base.json');
}

/**
 * Get the brand assets directory
 */
function getBrandAssetsDir(projectName: string): string {
  return path.join(getProjectKBPath(projectName), 'brand', 'assets');
}

/**
 * Load a project's knowledge base from disk
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = getKBFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Brand] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's knowledge base to disk
 */
function saveKnowledgeBase(kb: ProjectKnowledgeBase): void {
  const projectDir = getProjectKBPath(kb.projectName);
  const filePath = getKBFilePath(kb.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  // Ensure brand assets dir exists
  const brandAssetsDir = getBrandAssetsDir(kb.projectName);
  if (!fs.existsSync(brandAssetsDir)) {
    fs.mkdirSync(brandAssetsDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * GET /api/projects/[name]/brand
 * Get the brand guidelines for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadKnowledgeBase(decodedName);

    if (!kb || !kb.brand) {
      return NextResponse.json({
        success: true,
        data: null,
        message: 'No brand guidelines configured',
      });
    }

    return NextResponse.json({
      success: true,
      data: kb.brand,
    });
  } catch (error) {
    console.error('[Brand API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load brand guidelines' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[name]/brand
 * Update brand guidelines (colors, typography, tone, constraints, preferences)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    // Load or create KB
    let kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyKnowledgeBase(decodedName);
    }

    // Update or create brand guidelines
    if (kb.brand) {
      kb.brand = {
        ...kb.brand,
        ...body,
        id: kb.brand.id, // Preserve ID
        assets: kb.brand.assets, // Preserve assets (updated separately)
        updatedAt: new Date().toISOString(),
      };
    } else {
      kb.brand = {
        ...createEmptyBrandGuidelines(body.name || decodedName),
        ...body,
      };
    }

    kb.updatedAt = new Date().toISOString();
    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb.brand,
    });
  } catch (error) {
    console.error('[Brand API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update brand guidelines' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/brand
 * Upload a brand asset (logo, image, document)
 * Expects multipart/form-data with: file, name, type, usage
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const assetName = formData.get('name') as string || 'Unnamed Asset';
    const assetType = formData.get('type') as BrandAsset['type'] || 'image';
    const usage = formData.get('usage') as string || '';

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedMimeTypes = [
      'image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];

    if (!allowedMimeTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `File type ${file.type} not allowed` },
        { status: 400 }
      );
    }

    // Load or create KB
    let kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyKnowledgeBase(decodedName);
    }

    // Initialize brand if needed
    if (!kb.brand) {
      kb.brand = createEmptyBrandGuidelines(decodedName);
    }

    // Ensure assets directory exists
    const assetsDir = getBrandAssetsDir(decodedName);
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    // Generate unique filename
    const ext = path.extname(file.name) || `.${file.type.split('/')[1]}`;
    const assetId = generateId();
    const filename = `${assetId}${ext}`;
    const filePath = path.join(assetsDir, filename);

    // Save file
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);
    fs.writeFileSync(filePath, buffer);

    // Create asset record
    const asset: BrandAsset = {
      id: assetId,
      name: assetName,
      type: assetType,
      filePath: `brand/assets/${filename}`,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: buffer.length,
      usage,
      uploadedAt: new Date().toISOString(),
    };

    // Add to brand assets
    kb.brand.assets.push(asset);
    kb.brand.updatedAt = new Date().toISOString();
    kb.updatedAt = new Date().toISOString();

    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: asset,
    });
  } catch (error) {
    console.error('[Brand API] Error uploading asset:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to upload brand asset' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/brand?assetId=xxx
 * Delete a brand asset, or delete entire brand if no assetId
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const url = new URL(request.url);
    const assetId = url.searchParams.get('assetId');

    const kb = loadKnowledgeBase(decodedName);
    if (!kb || !kb.brand) {
      return NextResponse.json(
        { success: false, error: 'No brand guidelines found' },
        { status: 404 }
      );
    }

    if (assetId) {
      // Delete specific asset
      const assetIndex = kb.brand.assets.findIndex(a => a.id === assetId);
      if (assetIndex === -1) {
        return NextResponse.json(
          { success: false, error: 'Asset not found' },
          { status: 404 }
        );
      }

      // Delete file
      const asset = kb.brand.assets[assetIndex];
      const filePath = path.join(getProjectKBPath(decodedName), asset.filePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      // Remove from array
      kb.brand.assets.splice(assetIndex, 1);
      kb.brand.updatedAt = new Date().toISOString();
      kb.updatedAt = new Date().toISOString();

      saveKnowledgeBase(kb);

      return NextResponse.json({
        success: true,
        message: 'Asset deleted',
      });
    } else {
      // Delete entire brand (but keep KB)
      // First delete all asset files
      for (const asset of kb.brand.assets) {
        const filePath = path.join(getProjectKBPath(decodedName), asset.filePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      // Remove brand from KB
      delete kb.brand;
      kb.updatedAt = new Date().toISOString();

      saveKnowledgeBase(kb);

      return NextResponse.json({
        success: true,
        message: 'Brand guidelines deleted',
      });
    }
  } catch (error) {
    console.error('[Brand API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete' },
      { status: 500 }
    );
  }
}
