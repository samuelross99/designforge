import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

/**
 * GET /api/reports/[...path] - Serve report files from qa directory
 *
 * Serves markdown and text reports from the qa/ directory.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const resolvedParams = await params;
    const filePath = resolvedParams.path.join('/');

    // Construct the full path, ensuring we stay within the qa directory
    const qaDir = path.resolve(process.cwd(), 'qa');
    const fullPath = path.resolve(qaDir, filePath);

    // Security check: ensure the path is within the qa directory
    if (!fullPath.startsWith(qaDir)) {
      return NextResponse.json(
        { error: 'Invalid path' },
        { status: 403 }
      );
    }

    // Check if file exists
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json(
        { error: 'Report not found' },
        { status: 404 }
      );
    }

    // Only allow markdown and text files
    const ext = path.extname(fullPath).toLowerCase();
    if (!['.md', '.txt', '.json'].includes(ext)) {
      return NextResponse.json(
        { error: 'Invalid file type' },
        { status: 400 }
      );
    }

    // Read and return the file
    const content = fs.readFileSync(fullPath, 'utf-8');

    const contentType = ext === '.json' ? 'application/json' : 'text/plain; charset=utf-8';

    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch (error) {
    console.error('[Reports API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to serve report' },
      { status: 500 }
    );
  }
}
