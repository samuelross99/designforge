import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { CompanyKnowledgeBase } from '../../../../../lib/server/types';
import { createEmptyCompanyKnowledgeBase } from '../../../../../lib/server/types';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the company KB JSON file path
 */
function getCompanyKBFilePath(projectName: string): string {
  return path.join(getProjectPath(projectName), 'company-kb.json');
}

/**
 * Load a project's company knowledge base from disk
 */
export function loadCompanyKnowledgeBase(projectName: string): CompanyKnowledgeBase | null {
  const filePath = getCompanyKBFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[CompanyKB] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's company knowledge base to disk
 */
export function saveCompanyKnowledgeBase(kb: CompanyKnowledgeBase): void {
  const projectDir = getProjectPath(kb.projectName);
  const filePath = getCompanyKBFilePath(kb.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  // Ensure kb-documents dir exists
  const docsDir = path.join(projectDir, 'kb-documents');
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * GET /api/projects/[name]/company-kb
 * Get the company knowledge base for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    let kb = loadCompanyKnowledgeBase(decodedName);

    if (!kb) {
      // Return empty KB structure
      kb = createEmptyCompanyKnowledgeBase(decodedName);
    }

    return NextResponse.json({
      success: true,
      data: kb,
    });
  } catch (error) {
    console.error('[CompanyKB API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load company knowledge base' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/company-kb
 * Delete the entire company knowledge base
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadCompanyKnowledgeBase(decodedName);

    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    // Delete all document files
    const projectDir = getProjectPath(decodedName);
    for (const doc of kb.documents) {
      const filePath = path.join(projectDir, doc.filePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    // Delete the KB file
    const kbFilePath = getCompanyKBFilePath(decodedName);
    if (fs.existsSync(kbFilePath)) {
      fs.unlinkSync(kbFilePath);
    }

    return NextResponse.json({
      success: true,
      message: 'Company knowledge base deleted',
    });
  } catch (error) {
    console.error('[CompanyKB API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete company knowledge base' },
      { status: 500 }
    );
  }
}
