import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { ProjectKnowledgeBase, InspirationAsset } from '../../../../../../../lib/server/types';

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
 * Get a specific inspiration's assets directory
 */
function getInspirationAssetsDir(projectName: string, inspirationId: string): string {
  return path.join(getProjectKBPath(projectName), 'inspiration', inspirationId, 'assets');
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
    console.error(`[Inspiration Assets] Failed to load KB:`, error);
  }
  return null;
}

/**
 * Save a project's knowledge base to disk
 */
function saveKnowledgeBase(kb: ProjectKnowledgeBase): void {
  const filePath = getKBFilePath(kb.projectName);
  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * POST /api/projects/[name]/inspirations/[id]/assets
 * Upload an asset to an inspiration
 * Expects multipart/form-data with: file, name
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string; id: string }> }
) {
  try {
    const { name, id: inspirationId } = await params;
    const projectName = decodeURIComponent(name);

    const kb = loadKnowledgeBase(projectName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    const inspirationIndex = kb.inspirations.findIndex(i => i.id === inspirationId);
    if (inspirationIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Inspiration not found' },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const assetName = formData.get('name') as string || 'Unnamed Asset';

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
    ];

    if (!allowedMimeTypes.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `File type ${file.type} not allowed` },
        { status: 400 }
      );
    }

    // Determine asset type
    let assetType: InspirationAsset['type'] = 'image';
    if (file.type === 'application/pdf') {
      assetType = 'document';
    } else if (file.type.startsWith('image/')) {
      // Check if it looks like a screenshot based on name
      assetType = file.name.toLowerCase().includes('screenshot') ? 'screenshot' : 'image';
    }

    // Ensure assets directory exists
    const assetsDir = getInspirationAssetsDir(projectName, inspirationId);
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
    const asset: InspirationAsset = {
      id: assetId,
      name: assetName,
      type: assetType,
      filePath: `inspiration/${inspirationId}/assets/${filename}`,
      originalFilename: file.name,
      mimeType: file.type,
      fileSize: buffer.length,
      uploadedAt: new Date().toISOString(),
    };

    // Add to inspiration
    kb.inspirations[inspirationIndex].assets.push(asset);
    kb.inspirations[inspirationIndex].updatedAt = new Date().toISOString();
    kb.updatedAt = new Date().toISOString();

    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: asset,
    });
  } catch (error) {
    console.error('[Inspiration Assets API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to upload asset' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/inspirations/[id]/assets?assetId=xxx
 * Delete a specific asset from an inspiration
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string; id: string }> }
) {
  try {
    const { name, id: inspirationId } = await params;
    const projectName = decodeURIComponent(name);

    const url = new URL(request.url);
    const assetId = url.searchParams.get('assetId');

    if (!assetId) {
      return NextResponse.json(
        { success: false, error: 'Asset ID required' },
        { status: 400 }
      );
    }

    const kb = loadKnowledgeBase(projectName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    const inspirationIndex = kb.inspirations.findIndex(i => i.id === inspirationId);
    if (inspirationIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Inspiration not found' },
        { status: 404 }
      );
    }

    const assetIndex = kb.inspirations[inspirationIndex].assets.findIndex(
      a => a.id === assetId
    );
    if (assetIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Asset not found' },
        { status: 404 }
      );
    }

    // Delete file
    const asset = kb.inspirations[inspirationIndex].assets[assetIndex];
    const filePath = path.join(getProjectKBPath(projectName), asset.filePath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Remove from array
    kb.inspirations[inspirationIndex].assets.splice(assetIndex, 1);
    kb.inspirations[inspirationIndex].updatedAt = new Date().toISOString();
    kb.updatedAt = new Date().toISOString();

    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      message: 'Asset deleted',
    });
  } catch (error) {
    console.error('[Inspiration Assets API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete asset' },
      { status: 500 }
    );
  }
}
