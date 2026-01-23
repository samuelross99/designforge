import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the user edits file path
 */
function getUserEditsFilePath(projectName: string): string {
  return path.join(getProjectPath(projectName), 'company-kb-user-edits.json');
}

/**
 * Load user edits from disk
 */
function loadUserEdits(projectName: string): Record<string, string | string[]> {
  const filePath = getUserEditsFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[UserEdits] Failed to load edits for ${projectName}:`, error);
  }
  return {};
}

/**
 * Save user edits to disk
 */
function saveUserEdits(projectName: string, edits: Record<string, string | string[]>): void {
  const projectDir = getProjectPath(projectName);
  const filePath = getUserEditsFilePath(projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(edits, null, 2));
}

/**
 * GET /api/projects/[name]/company-kb/edits
 * Get user edits for the company knowledge base
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const edits = loadUserEdits(decodedName);

    return NextResponse.json({
      success: true,
      data: edits,
    });
  } catch (error) {
    console.error('[UserEdits API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load user edits' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/projects/[name]/company-kb/edits
 * Update user edits for specific sections
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const updates = await request.json();

    // Load existing edits
    const edits = loadUserEdits(decodedName);

    // Merge updates
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
        // Remove edit if value is empty
        delete edits[key];
      } else {
        edits[key] = value as string | string[];
      }
    }

    // Save
    saveUserEdits(decodedName, edits);

    return NextResponse.json({
      success: true,
      data: edits,
    });
  } catch (error) {
    console.error('[UserEdits API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to save user edits' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/company-kb/edits
 * Delete all user edits (reset to AI-generated content)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const filePath = getUserEditsFilePath(decodedName);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    return NextResponse.json({
      success: true,
      message: 'User edits deleted',
    });
  } catch (error) {
    console.error('[UserEdits API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete user edits' },
      { status: 500 }
    );
  }
}
