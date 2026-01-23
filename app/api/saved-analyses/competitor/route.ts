import { NextRequest, NextResponse } from 'next/server';
import { savedAnalysesManager } from '../../../../lib/server/saved-analyses-manager';
import type { SavedAnalysisFilterOptions } from '../../../../lib/types/saved-analyses';

/**
 * GET /api/saved-analyses/competitor - List all saved competitor analyses
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;

    // Build filter options from query params
    const filter: SavedAnalysisFilterOptions = {};

    const industry = searchParams.get('industry');
    if (industry) filter.industry = industry;

    const tags = searchParams.get('tags');
    if (tags) filter.tags = tags.split(',');

    const search = searchParams.get('search');
    if (search) filter.search = search;

    const sortBy = searchParams.get('sortBy') as SavedAnalysisFilterOptions['sortBy'];
    if (sortBy) filter.sortBy = sortBy;

    const sortOrder = searchParams.get('sortOrder') as SavedAnalysisFilterOptions['sortOrder'];
    if (sortOrder) filter.sortOrder = sortOrder;

    const analyses = savedAnalysesManager.listCompetitorAnalyses(
      Object.keys(filter).length > 0 ? filter : undefined
    );

    return NextResponse.json({
      success: true,
      data: analyses,
      count: analyses.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}
