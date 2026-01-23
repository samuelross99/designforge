import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { CompanyKnowledgeBase } from '../../../../../../../../lib/server/types';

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
function loadCompanyKnowledgeBase(projectName: string): CompanyKnowledgeBase | null {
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
 * GET /api/projects/[name]/company-kb/documents/[id]/view
 * View a document inline (for PDF viewing in iframe)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string; id: string }> }
) {
  try {
    const { name, id } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadCompanyKnowledgeBase(decodedName);

    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    const doc = kb.documents.find(d => d.id === id);
    if (!doc) {
      return NextResponse.json(
        { success: false, error: 'Document not found' },
        { status: 404 }
      );
    }

    // Get the file path
    const filePath = path.join(getProjectPath(decodedName), doc.filePath);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json(
        { success: false, error: 'Document file not found' },
        { status: 404 }
      );
    }

    // Read the file
    const fileBuffer = fs.readFileSync(filePath);

    // Return the file with appropriate content type for inline viewing
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': doc.mimeType,
        'Content-Disposition': `inline; filename="${doc.originalFilename}"`,
        'Content-Length': fileBuffer.length.toString(),
      },
    });
  } catch (error) {
    console.error('[CompanyKB Documents View API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to view document' },
      { status: 500 }
    );
  }
}
