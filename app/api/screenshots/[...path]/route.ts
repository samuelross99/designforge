import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';

/**
 * GET /api/screenshots/[...path] - Serve screenshot images from qa directory
 *
 * Serves screenshots from the qa/ directory, enabling the dashboard to display
 * captured screenshots from design review runs.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const resolvedParams = await params;
    const imagePath = resolvedParams.path.join('/');

    // Construct the full path, ensuring we stay within the qa directory
    const qaDir = path.resolve(process.cwd(), 'qa');
    const fullPath = path.resolve(qaDir, imagePath);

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
        { error: 'Screenshot not found' },
        { status: 404 }
      );
    }

    // Determine content type based on extension
    const ext = path.extname(fullPath).toLowerCase();
    const contentTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };

    const contentType = contentTypes[ext];
    if (!contentType) {
      return NextResponse.json(
        { error: 'Invalid file type' },
        { status: 400 }
      );
    }

    // Read and return the image
    const imageBuffer = fs.readFileSync(fullPath);

    return new NextResponse(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (error) {
    console.error('[Screenshots API] Error:', error);
    return NextResponse.json(
      { error: 'Failed to serve screenshot' },
      { status: 500 }
    );
  }
}
