import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { ProjectKnowledgeBase, BrandGuidelines } from '../../../../../lib/server/types';
import { createEmptyKnowledgeBase } from '../../../../../lib/server/types';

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
 * Load a project's knowledge base from disk
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = getKBFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      return data;
    }
  } catch (error) {
    console.error(`[KnowledgeBase] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's knowledge base to disk
 */
function saveKnowledgeBase(kb: ProjectKnowledgeBase): void {
  const projectDir = getProjectKBPath(kb.projectName);
  const filePath = getKBFilePath(kb.projectName);

  try {
    // Ensure directory exists
    if (!fs.existsSync(projectDir)) {
      fs.mkdirSync(projectDir, { recursive: true });
    }

    // Create subdirectories for assets
    const brandDir = path.join(projectDir, 'brand', 'assets');
    const inspirationDir = path.join(projectDir, 'inspiration');

    if (!fs.existsSync(brandDir)) {
      fs.mkdirSync(brandDir, { recursive: true });
    }
    if (!fs.existsSync(inspirationDir)) {
      fs.mkdirSync(inspirationDir, { recursive: true });
    }

    // Save the knowledge base
    fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
  } catch (error) {
    console.error(`[KnowledgeBase] Failed to save KB for ${kb.projectName}:`, error);
    throw error;
  }
}

/**
 * List all projects with knowledge bases
 */
function listProjects(): string[] {
  try {
    if (!fs.existsSync(PROJECTS_DIR)) {
      return [];
    }
    const dirs = fs.readdirSync(PROJECTS_DIR, { withFileTypes: true });
    return dirs
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(name => fs.existsSync(path.join(PROJECTS_DIR, name, 'knowledge-base.json')));
  } catch (error) {
    console.error('[KnowledgeBase] Failed to list projects:', error);
    return [];
  }
}

/**
 * GET /api/projects/[name]/knowledge-base
 * Get the knowledge base for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);

    // Special case: list all projects
    if (decodedName === '_list') {
      const projects = listProjects();
      const kbs = projects.map(p => loadKnowledgeBase(p)).filter(Boolean);
      return NextResponse.json({
        success: true,
        data: kbs,
      });
    }

    let kb = loadKnowledgeBase(decodedName);

    if (!kb) {
      // Return empty template if doesn't exist yet
      kb = createEmptyKnowledgeBase(decodedName);
    }

    return NextResponse.json({
      success: true,
      data: kb,
    });
  } catch (error) {
    console.error('[KnowledgeBase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load knowledge base' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[name]/knowledge-base
 * Update the knowledge base for a project
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    // Load existing or create new
    let kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyKnowledgeBase(decodedName);
    }

    // Merge updates
    const updatedKB: ProjectKnowledgeBase = {
      ...kb,
      ...body,
      id: kb.id, // Preserve ID
      projectName: kb.projectName, // Preserve project name
      updatedAt: new Date().toISOString(),
    };

    // Save to disk
    saveKnowledgeBase(updatedKB);

    return NextResponse.json({
      success: true,
      data: updatedKB,
    });
  } catch (error) {
    console.error('[KnowledgeBase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update knowledge base' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/knowledge-base
 * Create a new knowledge base for a project
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);

    // Check if already exists
    const existing = loadKnowledgeBase(decodedName);
    if (existing) {
      return NextResponse.json(
        { success: false, error: 'Knowledge base already exists for this project' },
        { status: 409 }
      );
    }

    // Create new knowledge base
    const kb = createEmptyKnowledgeBase(decodedName);
    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb,
    });
  } catch (error) {
    console.error('[KnowledgeBase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create knowledge base' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/knowledge-base
 * Delete a project's knowledge base
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const projectDir = getProjectKBPath(decodedName);

    if (fs.existsSync(projectDir)) {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }

    return NextResponse.json({
      success: true,
      message: `Knowledge base for ${decodedName} deleted`,
    });
  } catch (error) {
    console.error('[KnowledgeBase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete knowledge base' },
      { status: 500 }
    );
  }
}
