import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the knowledge base directory path for a project
 */
function getProjectKBPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * GET /api/projects/[name]/assets/[...path]
 * Serve uploaded assets (images, PDFs, etc.)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string; path: string[] }> }
) {
  try {
    const { name, path: pathParts } = await params;
    const projectName = decodeURIComponent(name);

    if (!pathParts || pathParts.length === 0) {
      return NextResponse.json(
        { error: 'Asset path required' },
        { status: 400 }
      );
    }

    // Reconstruct the file path
    const assetPath = pathParts.join('/');
    const fullPath = path.join(getProjectKBPath(projectName), assetPath);

    // Security: ensure the path doesn't escape the project directory
    const projectDir = getProjectKBPath(projectName);
    const resolvedPath = path.resolve(fullPath);
    if (!resolvedPath.startsWith(path.resolve(projectDir))) {
      return NextResponse.json(
        { error: 'Invalid path' },
        { status: 400 }
      );
    }

    if (!fs.existsSync(fullPath)) {
      return NextResponse.json(
        { error: 'Asset not found' },
        { status: 404 }
      );
    }

    // Read the file
    const buffer = fs.readFileSync(fullPath);

    // Determine content type
    const ext = path.extname(fullPath).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    const contentType = contentTypes[ext] || 'application/octet-stream';

    // Return the file
    return new NextResponse(buffer, {
      headers: {
        'Content-Type': contentType,
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('[Assets API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to serve asset' },
      { status: 500 }
    );
  }
}
