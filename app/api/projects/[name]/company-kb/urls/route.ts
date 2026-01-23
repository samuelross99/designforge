import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { KBUrl, CompanyKnowledgeBase } from '../../../../../../lib/server/types';
import { createEmptyCompanyKnowledgeBase } from '../../../../../../lib/server/types';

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
 * Save a project's company knowledge base to disk
 */
function saveCompanyKnowledgeBase(kb: CompanyKnowledgeBase): void {
  const projectDir = getProjectPath(kb.projectName);
  const filePath = getCompanyKBFilePath(kb.projectName);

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
 * Validate URL format
 */
function isValidUrl(urlString: string): boolean {
  try {
    const url = new URL(urlString);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * GET /api/projects/[name]/company-kb/urls
 * Get all URLs in the company knowledge base
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadCompanyKnowledgeBase(decodedName);

    return NextResponse.json({
      success: true,
      data: kb?.urls || [],
    });
  } catch (error) {
    console.error('[CompanyKB URLs API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load URLs' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/company-kb/urls
 * Add a new URL to the company knowledge base
 * Expects JSON body: { url, title, description? }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    const { url, title, description } = body;

    if (!url) {
      return NextResponse.json(
        { success: false, error: 'URL is required' },
        { status: 400 }
      );
    }

    if (!isValidUrl(url)) {
      return NextResponse.json(
        { success: false, error: 'Invalid URL format. Must be http:// or https://' },
        { status: 400 }
      );
    }

    // Load or create KB
    let kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyCompanyKnowledgeBase(decodedName);
    }

    // Check for duplicate URL
    if (kb.urls.some(u => u.url === url)) {
      return NextResponse.json(
        { success: false, error: 'URL already exists in knowledge base' },
        { status: 400 }
      );
    }

    // Create URL record
    const urlRecord: KBUrl = {
      id: generateId(),
      url,
      title: title || new URL(url).hostname,
      description: description || '',
      addedAt: new Date().toISOString(),
      processingStatus: 'pending',
    };

    // Add to URLs array
    kb.urls.push(urlRecord);
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: urlRecord,
    });
  } catch (error) {
    console.error('[CompanyKB URLs API] Error adding URL:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to add URL' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/company-kb/urls?id=xxx
 * Delete a URL from the company knowledge base
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const url = new URL(request.url);
    const urlId = url.searchParams.get('id');

    if (!urlId) {
      return NextResponse.json(
        { success: false, error: 'URL ID required' },
        { status: 400 }
      );
    }

    const kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    const urlIndex = kb.urls.findIndex(u => u.id === urlId);
    if (urlIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'URL not found' },
        { status: 404 }
      );
    }

    // Remove from array
    kb.urls.splice(urlIndex, 1);
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      message: 'URL deleted',
    });
  } catch (error) {
    console.error('[CompanyKB URLs API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete URL' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/projects/[name]/company-kb/urls?id=xxx
 * Update a URL's metadata (title, description)
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const requestUrl = new URL(request.url);
    const urlId = requestUrl.searchParams.get('id');
    const body = await request.json();

    if (!urlId) {
      return NextResponse.json(
        { success: false, error: 'URL ID required' },
        { status: 400 }
      );
    }

    const kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      return NextResponse.json(
        { success: false, error: 'No company knowledge base found' },
        { status: 404 }
      );
    }

    const urlIndex = kb.urls.findIndex(u => u.id === urlId);
    if (urlIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'URL not found' },
        { status: 404 }
      );
    }

    // Update URL metadata
    kb.urls[urlIndex] = {
      ...kb.urls[urlIndex],
      title: body.title ?? kb.urls[urlIndex].title,
      description: body.description ?? kb.urls[urlIndex].description,
    };
    kb.updatedAt = new Date().toISOString();

    saveCompanyKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb.urls[urlIndex],
    });
  } catch (error) {
    console.error('[CompanyKB URLs API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update URL' },
      { status: 500 }
    );
  }
}
