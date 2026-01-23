import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  InspirationReference,
  InspirationAsset,
  AspectConfig,
  KnowledgeBaseSettings,
} from '../../../../../lib/server/types';
import {
  createEmptyKnowledgeBase,
  createDefaultAspectConfigs,
  DEFAULT_KNOWLEDGE_BASE_SETTINGS,
} from '../../../../../lib/server/types';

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
 * Get the inspirations directory
 */
function getInspirationsDir(projectName: string): string {
  return path.join(getProjectKBPath(projectName), 'inspiration');
}

/**
 * Get a specific inspiration's assets directory
 */
function getInspirationAssetsDir(projectName: string, inspirationId: string): string {
  return path.join(getInspirationsDir(projectName), inspirationId, 'assets');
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
    console.error(`[Inspirations] Failed to load KB for ${projectName}:`, error);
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

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * Generate a unique ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

/**
 * GET /api/projects/[name]/inspirations
 * List all inspirations for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadKnowledgeBase(decodedName);

    return NextResponse.json({
      success: true,
      data: kb?.inspirations || [],
    });
  } catch (error) {
    console.error('[Inspirations API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load inspirations' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/inspirations
 * Create a new inspiration reference
 * Body: { name, sourceUrl?, notes }
 */
export async function POST(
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

    // Create new inspiration
    const inspirationId = generateId();
    const inspiration: InspirationReference = {
      id: inspirationId,
      name: body.name || 'Unnamed Inspiration',
      sourceUrl: body.sourceUrl,
      assets: [],
      notes: body.notes || '',
      borrowableAspects: createDefaultAspectConfigs(DEFAULT_KNOWLEDGE_BASE_SETTINGS),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Create assets directory
    const assetsDir = getInspirationAssetsDir(decodedName, inspirationId);
    if (!fs.existsSync(assetsDir)) {
      fs.mkdirSync(assetsDir, { recursive: true });
    }

    // Add to KB
    kb.inspirations.push(inspiration);
    kb.updatedAt = new Date().toISOString();

    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: inspiration,
    });
  } catch (error) {
    console.error('[Inspirations API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create inspiration' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[name]/inspirations
 * Update an existing inspiration
 * Body: { id, name?, sourceUrl?, notes?, borrowableAspects? }
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    if (!body.id) {
      return NextResponse.json(
        { success: false, error: 'Inspiration ID required' },
        { status: 400 }
      );
    }

    const kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    const index = kb.inspirations.findIndex(i => i.id === body.id);
    if (index === -1) {
      return NextResponse.json(
        { success: false, error: 'Inspiration not found' },
        { status: 404 }
      );
    }

    // Update inspiration
    const existing = kb.inspirations[index];
    kb.inspirations[index] = {
      ...existing,
      name: body.name ?? existing.name,
      sourceUrl: body.sourceUrl ?? existing.sourceUrl,
      notes: body.notes ?? existing.notes,
      borrowableAspects: body.borrowableAspects ?? existing.borrowableAspects,
      updatedAt: new Date().toISOString(),
    };

    kb.updatedAt = new Date().toISOString();
    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb.inspirations[index],
    });
  } catch (error) {
    console.error('[Inspirations API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update inspiration' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/inspirations?id=xxx
 * Delete an inspiration and all its assets
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const url = new URL(request.url);
    const inspirationId = url.searchParams.get('id');

    if (!inspirationId) {
      return NextResponse.json(
        { success: false, error: 'Inspiration ID required' },
        { status: 400 }
      );
    }

    const kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'Project not found' },
        { status: 404 }
      );
    }

    const index = kb.inspirations.findIndex(i => i.id === inspirationId);
    if (index === -1) {
      return NextResponse.json(
        { success: false, error: 'Inspiration not found' },
        { status: 404 }
      );
    }

    // Delete assets directory
    const inspirationDir = path.join(getInspirationsDir(decodedName), inspirationId);
    if (fs.existsSync(inspirationDir)) {
      fs.rmSync(inspirationDir, { recursive: true, force: true });
    }

    // Remove from array
    kb.inspirations.splice(index, 1);
    kb.updatedAt = new Date().toISOString();

    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      message: 'Inspiration deleted',
    });
  } catch (error) {
    console.error('[Inspirations API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete inspiration' },
      { status: 500 }
    );
  }
}
