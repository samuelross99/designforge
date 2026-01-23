import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import { generatePagePreview } from '../../../../../../../lib/preview/page-preview-generator';
import type { PageDesignSpec } from '../../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId]/preview - Get page preview HTML
 *
 * Returns a full HTML document that can be rendered in an iframe.
 *
 * Query params:
 * - viewport: 'mobile' | 'tablet' | 'desktop' (default: 'desktop')
 * - showGrid: 'true' | 'false' (default: 'false')
 * - showSectionMarkers: 'true' | 'false' (default: 'false')
 * - format: 'html' | 'json' (default: 'html')
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Parse query params
    const url = new URL(request.url);
    const viewport = (url.searchParams.get('viewport') as 'mobile' | 'tablet' | 'desktop') || 'desktop';
    const showGrid = url.searchParams.get('showGrid') === 'true';
    const showSectionMarkers = url.searchParams.get('showSectionMarkers') === 'true';
    const format = url.searchParams.get('format') || 'html';

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Check if design has been generated
    if (pageDesign.status === 'pending') {
      // Return placeholder preview for pending designs
      return new NextResponse(generatePendingPreviewHTML(pageDesign), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      });
    }

    // Generate preview
    const preview = generatePagePreview(pageDesign, {
      viewport,
      showGrid,
      showSectionMarkers,
      includeAnimations: true,
      includeInteractions: true,
    });

    // Return based on format
    if (format === 'json') {
      return NextResponse.json({
        success: true,
        preview: {
          html: preview.html,
          css: preview.css,
          js: preview.js,
          generatedAt: preview.generatedAt,
        },
        pageDesign: {
          id: pageDesign.id,
          title: pageDesign.title,
          status: pageDesign.status,
          version: pageDesign.version,
        },
        viewport,
      });
    }

    // Return full HTML document
    return new NextResponse(preview.fullDocument, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (error) {
    console.error('[Preview API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate preview' },
      { status: 500 }
    );
  }
}

/**
 * Generate placeholder HTML for pending designs
 */
function generatePendingPreviewHTML(design: PageDesignSpec): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${design.title || 'Page Preview'} - Pending</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: #0a0a0a;
      color: #fafafa;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .placeholder {
      text-align: center;
      padding: 2rem;
    }
    .icon {
      font-size: 4rem;
      margin-bottom: 1.5rem;
      opacity: 0.5;
    }
    h1 {
      font-size: 1.5rem;
      font-weight: 600;
      margin-bottom: 0.5rem;
    }
    p {
      color: #6b7280;
      font-size: 0.875rem;
    }
    .path {
      font-family: monospace;
      font-size: 0.75rem;
      color: #4b5563;
      margin-top: 1rem;
      padding: 0.5rem 1rem;
      background: #1f2937;
      border-radius: 0.5rem;
    }
    .cta {
      margin-top: 2rem;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1.5rem;
      background: #6366f1;
      color: white;
      border-radius: 0.5rem;
      font-size: 0.875rem;
      font-weight: 500;
      text-decoration: none;
      transition: background 0.2s;
    }
    .btn:hover {
      background: #4f46e5;
    }
  </style>
</head>
<body>
  <div class="placeholder">
    <div class="icon">🎨</div>
    <h1>${design.title || design.pageName || 'Page Design'}</h1>
    <p>This page design has not been generated yet.</p>
    <div class="path">${design.sitemapPagePath}</div>
    <div class="cta">
      <p style="margin-bottom: 1rem; font-size: 0.75rem;">Click "Generate" in the dashboard to create this design.</p>
    </div>
  </div>
</body>
</html>`;
}

/**
 * POST /api/runs/[id]/pages/[pageId]/preview - Generate and save preview screenshots
 *
 * Uses Playwright to capture preview screenshots at different viewports.
 *
 * Request body:
 * {
 *   viewports?: ('mobile' | 'tablet' | 'desktop')[]
 *   fullPage?: boolean
 *   format?: 'png' | 'jpeg'
 *   quality?: number (0-100 for jpeg)
 *   saveToDesign?: boolean (save URLs to design spec)
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const {
      viewports = ['desktop', 'tablet', 'mobile'],
      fullPage = true,
      format = 'png',
      quality = 90,
      saveToDesign = true,
    } = body;

    // Check if design has been generated
    if (pageDesign.status === 'pending') {
      return NextResponse.json(
        { error: 'Page design has not been generated yet' },
        { status: 400 }
      );
    }

    // Import screenshot service dynamically to avoid server-side issues
    const { getScreenshotService, getViewportConfig, screenshotToDataURL } = await import(
      '../../../../../../../lib/preview/screenshot-service'
    );

    // Generate the preview HTML
    const preview = generatePagePreview(pageDesign, {
      viewport: 'desktop',
      showGrid: false,
      showSectionMarkers: false,
      includeAnimations: false, // Disable for screenshots
      includeInteractions: false,
    });

    // Get screenshot service
    const screenshotService = getScreenshotService();

    // Build viewport configs
    const viewportConfigs = viewports.map((v: 'mobile' | 'tablet' | 'desktop') => getViewportConfig(v));

    // Capture screenshots
    const result = await screenshotService.captureFromHTML(preview.fullDocument, {
      viewports: viewportConfigs,
      fullPage,
      format,
      quality,
      animations: 'disabled',
      waitForTimeout: 500,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Failed to capture screenshots',
          hint: 'Make sure Playwright is installed: npm install playwright',
        },
        { status: 500 }
      );
    }

    // Convert screenshots to data URLs
    const screenshots: Record<string, string | null> = {
      desktop: null,
      tablet: null,
      mobile: null,
    };

    const screenshotDetails: Array<{
      viewport: string;
      width: number;
      height: number;
      format: string;
      sizeBytes: number;
      capturedAt: string;
    }> = [];

    for (const screenshot of result.screenshots) {
      const dataUrl = screenshotToDataURL(screenshot);
      screenshots[screenshot.viewport] = dataUrl;

      screenshotDetails.push({
        viewport: screenshot.viewport,
        width: screenshot.width,
        height: screenshot.height,
        format: screenshot.mimeType,
        sizeBytes: screenshot.data.length,
        capturedAt: screenshot.capturedAt,
      });
    }

    // Optionally save screenshots to design spec
    if (saveToDesign) {
      const updatedDesign: PageDesignSpec = {
        ...pageDesign,
        previewScreenshots: {
          desktop: screenshots.desktop || undefined,
          tablet: screenshots.tablet || undefined,
          mobile: screenshots.mobile || undefined,
          generatedAt: new Date().toISOString(),
        },
        lastModifiedAt: new Date().toISOString(),
      };

      runManager.updatePageDesign(runId, pageId, updatedDesign);
    }

    return NextResponse.json({
      success: true,
      screenshots,
      details: screenshotDetails,
      totalDurationMs: result.totalDurationMs,
      savedToDesign: saveToDesign,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Preview API] POST Error:', error);

    // Check if it's a Playwright installation error
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const isPlaywrightMissing = errorMessage.includes('playwright') ||
                                errorMessage.includes('browser') ||
                                errorMessage.includes('Cannot find module');

    return NextResponse.json(
      {
        success: false,
        error: 'Failed to generate preview screenshots',
        details: errorMessage,
        hint: isPlaywrightMissing
          ? 'Run: npm install playwright && npx playwright install chromium'
          : undefined,
      },
      { status: 500 }
    );
  }
}
