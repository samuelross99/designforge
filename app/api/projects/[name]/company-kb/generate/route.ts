import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { CompanyKnowledgeBase, KBSummary } from '../../../../../../lib/server/types';
import { createEmptyCompanyKnowledgeBase } from '../../../../../../lib/server/types';
import { KnowledgeBaseAnalyzer } from '../../../../../../lib/agents/knowledge-base-analyzer';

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
 * POST /api/projects/[name]/company-kb/generate
 * Trigger AI analysis to generate/regenerate the knowledge base summary
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);

    // Load KB
    let kb = loadCompanyKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyCompanyKnowledgeBase(decodedName);
    }

    // Validate that there's content to analyze
    if (kb.documents.length === 0 && kb.urls.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'No documents or URLs to analyze. Please add at least one document or URL first.',
        },
        { status: 400 }
      );
    }

    // Mark summary as generating
    const existingSummary = kb.summary;
    kb.summary = {
      id: `kb-summary-${Date.now()}`,
      generatedAt: new Date().toISOString(),
      version: existingSummary ? existingSummary.version + 1 : 1,
      sections: {},
      rawMarkdown: '',
      sourceDocuments: [],
      sourceUrls: [],
      status: 'generating',
    };
    kb.updatedAt = new Date().toISOString();
    saveCompanyKnowledgeBase(kb);

    // Create analyzer and run analysis
    const projectDir = getProjectPath(decodedName);
    const analyzer = new KnowledgeBaseAnalyzer({ projectDir });

    try {
      const summary = await analyzer.analyzeAndGenerate(kb, (progress) => {
        console.log(`[KBGenerate] ${progress.stage}: ${progress.message} (${progress.progress}%)`);
      });

      // Update KB with generated summary
      kb.summary = summary;
      kb.updatedAt = new Date().toISOString();

      // Update document/URL processing status
      // Mark successfully processed items as 'completed', failed ones as 'failed'
      for (const doc of kb.documents) {
        if (summary.sourceDocuments.includes(doc.id)) {
          doc.processingStatus = 'completed';
          doc.lastProcessedAt = new Date().toISOString();
        } else if (doc.processingStatus === 'pending') {
          // Document extraction failed - mark as failed so user knows
          doc.processingStatus = 'failed';
          doc.lastProcessedAt = new Date().toISOString();
        }
      }
      for (const url of kb.urls) {
        if (summary.sourceUrls.includes(url.id)) {
          url.processingStatus = 'completed';
          url.lastCrawledAt = new Date().toISOString();
        } else if (url.processingStatus === 'pending') {
          // URL extraction failed - mark as failed so user knows
          url.processingStatus = 'failed';
          url.lastCrawledAt = new Date().toISOString();
        }
      }

      saveCompanyKnowledgeBase(kb);

      return NextResponse.json({
        success: true,
        data: {
          summary,
          documentsProcessed: summary.sourceDocuments.length,
          urlsProcessed: summary.sourceUrls.length,
        },
      });
    } catch (analysisError) {
      // Mark summary as failed
      kb.summary = {
        ...kb.summary!,
        status: 'failed',
        error: analysisError instanceof Error ? analysisError.message : 'Unknown error',
      };
      saveCompanyKnowledgeBase(kb);

      throw analysisError;
    }
  } catch (error) {
    console.error('[CompanyKB Generate API] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate knowledge base',
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/projects/[name]/company-kb/generate
 * Get the current generation status/summary
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const kb = loadCompanyKnowledgeBase(decodedName);

    if (!kb || !kb.summary) {
      return NextResponse.json({
        success: true,
        data: {
          hasSummary: false,
          canGenerate: kb ? kb.documents.length > 0 || kb.urls.length > 0 : false,
          documentsCount: kb?.documents.length || 0,
          urlsCount: kb?.urls.length || 0,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        hasSummary: true,
        summary: kb.summary,
        documentsCount: kb.documents.length,
        urlsCount: kb.urls.length,
        canRegenerate: kb.documents.length > 0 || kb.urls.length > 0,
      },
    });
  } catch (error) {
    console.error('[CompanyKB Generate API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get generation status' },
      { status: 500 }
    );
  }
}
