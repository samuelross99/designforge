import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../lib/server/run-manager';
import type { PageDesignSummary, PageDesignSpec } from '../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages - List all page designs for a run
 *
 * Returns page design summaries with status, version, and thumbnail info.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const runId = resolvedParams.id;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Get all page designs for this run
    const pageDesigns = runManager.getPageDesigns(runId) || [];

    // Convert to summaries
    const summaries: PageDesignSummary[] = pageDesigns.map((design: PageDesignSpec) => ({
      id: design.id,
      sitemapPagePath: design.sitemapPagePath,
      title: design.title,
      pageType: design.pageType,
      status: design.status,
      version: design.version,
      overallScore: design.scores?.overallScore,
      openFeedbackCount: design.feedback?.filter(f => f.status === 'open').length || 0,
      thumbnailUrl: design.previewScreenshots?.desktop,
      lastModifiedAt: design.lastModifiedAt,
    }));

    // Calculate progress
    const progress = {
      total: summaries.length,
      pending: summaries.filter(s => s.status === 'pending').length,
      generating: summaries.filter(s => s.status === 'generating').length,
      draft: summaries.filter(s => s.status === 'draft').length,
      feedback: summaries.filter(s => s.status === 'feedback').length,
      approved: summaries.filter(s => s.status === 'approved').length,
      exported: summaries.filter(s => s.status === 'exported').length,
    };

    return NextResponse.json({
      success: true,
      pages: summaries,
      progress,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Pages API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get page designs' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages - Initialize page designs from sitemap
 *
 * Creates placeholder page design entries for all pages in the approved sitemap.
 * This prepares the Designer phase for design generation.
 *
 * Request body:
 * {
 *   force?: boolean - Force re-initialization even if designs exist
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const runId = resolvedParams.id;

    // Get run details
    const run = runManager.getRun(runId);
    if (!run) {
      return NextResponse.json(
        { error: 'Run not found' },
        { status: 404 }
      );
    }

    // Parse request body
    const body = await request.json().catch(() => ({}));
    const { force = false } = body;

    // Get proposed sitemap
    const proposedSitemap = runManager.getProposedSitemap(runId);
    if (!proposedSitemap) {
      return NextResponse.json(
        { error: 'No proposed sitemap found. Complete the Sitemap phase first.' },
        { status: 400 }
      );
    }

    // Check if sitemap is approved
    if (proposedSitemap.status !== 'approved' && proposedSitemap.status !== 'modified') {
      return NextResponse.json(
        { error: 'Sitemap must be approved before initializing page designs.' },
        { status: 400 }
      );
    }

    // Get existing designs
    const existingDesigns = runManager.getPageDesigns(runId) || [];
    if (existingDesigns.length > 0 && !force) {
      return NextResponse.json(
        { error: 'Page designs already exist. Use force=true to reinitialize.' },
        { status: 400 }
      );
    }

    // Initialize page designs from sitemap
    const now = new Date().toISOString();
    const newDesigns: PageDesignSpec[] = proposedSitemap.current.pages.map((page: any) => ({
      id: `pd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      sitemapPagePath: page.path,
      runId,
      title: page.title,
      description: page.description || '',
      pageType: page.type,
      purpose: '',
      status: 'pending' as const,
      version: 1,
      versionHistory: [],
      feedback: [],
      generatedAt: now,
      lastModifiedAt: now,
      layout: {
        type: 'hero-sections' as const,
        sections: [],
        breakpoints: [
          { name: 'mobile', minWidth: 0, maxWidth: 639, columns: 4 },
          { name: 'tablet', minWidth: 640, maxWidth: 1023, columns: 8 },
          { name: 'desktop', minWidth: 1024, columns: 12 },
        ],
      },
      ui: {
        colorScheme: { primary: [], neutrals: [], semantic: [], mode: 'light' as const },
        typography: {
          headingFont: { family: 'Inter', category: 'sans-serif' as const, weights: [400, 500, 600, 700], source: 'google-fonts' as const, fallbacks: ['system-ui', 'sans-serif'] },
          bodyFont: { family: 'Inter', category: 'sans-serif' as const, weights: [400, 500], source: 'google-fonts' as const, fallbacks: ['system-ui', 'sans-serif'] },
          scale: [],
          baseFontSize: '16px',
          scaleRatio: 1.25,
        },
        spacing: {
          baseUnit: '4px',
          scale: {},
          tokens: {
            sectionGap: '4rem',
            componentGap: '2rem',
            elementGap: '1rem',
            containerPadding: '1rem',
            cardPadding: '1.5rem',
            buttonPadding: '0.75rem 1.5rem',
            inputPadding: '0.75rem 1rem',
          },
        },
        components: [],
      },
      ux: {
        userFlows: [],
        interactions: [],
        navigation: {
          primary: 'top-bar' as const,
          mobile: 'hamburger' as const,
          items: [],
          sticky: true,
        },
        accessibilityFeatures: [],
      },
      animation: {
        pageTransitions: [],
        microInteractions: [],
        scrollAnimations: [],
        loadingStates: [],
      },
      content: {
        copy: [],
        images: [],
        videos: [],
        icons: [],
      },
    }));

    // Save the new designs
    runManager.setPageDesigns(runId, newDesigns);

    // Return summaries
    const summaries: PageDesignSummary[] = newDesigns.map((design) => ({
      id: design.id,
      sitemapPagePath: design.sitemapPagePath,
      title: design.title,
      pageType: design.pageType,
      status: design.status,
      version: design.version,
      openFeedbackCount: 0,
      lastModifiedAt: design.lastModifiedAt,
    }));

    return NextResponse.json({
      success: true,
      pages: summaries,
      count: newDesigns.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Pages API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to initialize page designs' },
      { status: 500 }
    );
  }
}
