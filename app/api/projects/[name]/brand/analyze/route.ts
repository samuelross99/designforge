import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  BrandAsset,
  BrandAssetAIAnalysis,
  BrandAssetCategory
} from '../../../../../../lib/server/types';
import { ClaudeRunner } from '../../../../../../lib/orchestration/claude-runner';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the knowledge base directory path for a project
 */
function getProjectKBPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the knowledge base JSON file path
 */
function getKBFilePath(projectName: string): string {
  return path.join(getProjectKBPath(projectName), 'knowledge-base.json');
}

/**
 * Load a project's knowledge base from disk
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = getKBFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Brand Analyze] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's knowledge base to disk
 */
function saveKnowledgeBase(kb: ProjectKnowledgeBase): void {
  const projectDir = getProjectKBPath(kb.projectName);
  const filePath = getKBFilePath(kb.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * Valid categories for brand assets
 */
const VALID_CATEGORIES: BrandAssetCategory[] = [
  'logo-primary', 'logo-dark', 'logo-light', 'logo-monochrome',
  'logo-icon', 'logo-wordmark', 'logo-horizontal', 'logo-vertical', 'logo-badge',
  'favicon', 'photo', 'photo-team', 'photo-product', 'photo-office', 'photo-hero',
  'illustration', 'illustration-icon', 'illustration-spot',
  'banner', 'banner-hero', 'banner-social', 'pattern', 'texture', 'mockup', 'document', 'other'
];

/**
 * Build the prompt for analyzing a brand asset
 */
function buildAnalysisPrompt(asset: BrandAsset, brandName: string): string {
  return `You are analyzing a brand asset for "${brandName}". Examine the image file provided and determine:

1. What type of asset this is (logo variant, photo, illustration, banner, etc.)
2. The best category for this asset
3. How and when it should be used
4. What backgrounds it works on (light, dark, both, or transparent)
5. Whether this is a primary/main asset or a variant

The asset filename is: ${asset.originalFilename}
The asset was named: ${asset.name}

Respond with ONLY a valid JSON object in this exact format (no markdown, no explanation):
{
  "description": "Brief description of what this asset is",
  "category": "one of: ${VALID_CATEGORIES.join(', ')}",
  "suggestedFolder": "Suggested folder name for organization (e.g., 'Logos/Primary', 'Photos/Team', 'Icons')",
  "usageGuidelines": "Detailed guidance on when and how to use this asset (e.g., 'Use on dark backgrounds for maximum contrast', 'Primary logo for all official materials')",
  "backgroundCompatibility": "one of: light, dark, both, transparent",
  "isPrimary": true or false,
  "dominantColors": ["#hex1", "#hex2"],
  "suitableContexts": ["web", "print", "mobile", "social", "email", "presentation"],
  "confidence": 0.0 to 1.0
}`;
}

/**
 * POST /api/projects/[name]/brand/analyze
 * Analyze brand assets using Claude AI
 * Body: { assetIds?: string[] } - if not provided, analyzes all assets
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json().catch(() => ({}));
    const assetIds: string[] | undefined = body.assetIds;

    // Load KB
    const kb = loadKnowledgeBase(decodedName);
    if (!kb || !kb.brand) {
      return NextResponse.json(
        { success: false, error: 'No brand guidelines found' },
        { status: 404 }
      );
    }

    // Determine which assets to analyze
    let assetsToAnalyze = kb.brand.assets.filter(
      a => a.mimeType.startsWith('image/')
    );

    if (assetIds && assetIds.length > 0) {
      assetsToAnalyze = assetsToAnalyze.filter(a => assetIds.includes(a.id));
    }

    if (assetsToAnalyze.length === 0) {
      return NextResponse.json({
        success: true,
        data: { analyzed: 0, results: [] },
        message: 'No image assets to analyze',
      });
    }

    // Initialize Claude Runner
    const runner = new ClaudeRunner({
      jsonOutput: true,
      defaultTimeoutMs: 120000, // 2 minutes per asset
      maxRetries: 2,
      verbose: true,
      model: 'sonnet'
    });

    const results: Array<{
      assetId: string;
      success: boolean;
      analysis?: BrandAssetAIAnalysis;
      error?: string;
    }> = [];

    // Analyze each asset
    for (const asset of assetsToAnalyze) {
      try {
        const assetPath = path.join(getProjectKBPath(decodedName), asset.filePath);

        if (!fs.existsSync(assetPath)) {
          results.push({
            assetId: asset.id,
            success: false,
            error: 'Asset file not found',
          });
          continue;
        }

        const prompt = buildAnalysisPrompt(asset, kb.brand.name);

        // Run Claude with the image
        const result = await runner.run({
          prompt,
          files: [assetPath],
          timeoutMs: 120000,
          maxRetries: 2,
        });

        if (result.success && result.json) {
          const analysisData = result.json as Record<string, unknown>;

          // Validate and construct analysis object
          const analysis: BrandAssetAIAnalysis = {
            description: String(analysisData.description || 'Unknown asset'),
            category: VALID_CATEGORIES.includes(analysisData.category as BrandAssetCategory)
              ? (analysisData.category as BrandAssetCategory)
              : 'other',
            suggestedFolder: String(analysisData.suggestedFolder || 'Uncategorized'),
            usageGuidelines: String(analysisData.usageGuidelines || 'No specific guidelines'),
            backgroundCompatibility: ['light', 'dark', 'both', 'transparent'].includes(
              String(analysisData.backgroundCompatibility)
            )
              ? (analysisData.backgroundCompatibility as 'light' | 'dark' | 'both' | 'transparent')
              : 'both',
            isPrimary: Boolean(analysisData.isPrimary),
            dominantColors: Array.isArray(analysisData.dominantColors)
              ? analysisData.dominantColors.map(String)
              : undefined,
            suitableContexts: Array.isArray(analysisData.suitableContexts)
              ? analysisData.suitableContexts.map(String)
              : ['web'],
            confidence: typeof analysisData.confidence === 'number'
              ? Math.min(1, Math.max(0, analysisData.confidence))
              : 0.8,
            analyzedAt: new Date().toISOString(),
          };

          // Update asset in KB
          const assetIndex = kb.brand.assets.findIndex(a => a.id === asset.id);
          if (assetIndex !== -1) {
            kb.brand.assets[assetIndex].aiAnalysis = analysis;
            // Auto-set category and folder if not already set by user
            if (!kb.brand.assets[assetIndex].category) {
              kb.brand.assets[assetIndex].category = analysis.category;
            }
            if (!kb.brand.assets[assetIndex].folder) {
              kb.brand.assets[assetIndex].folder = analysis.suggestedFolder;
            }
          }

          results.push({
            assetId: asset.id,
            success: true,
            analysis,
          });
        } else {
          results.push({
            assetId: asset.id,
            success: false,
            error: result.error || 'Analysis failed',
          });
        }
      } catch (assetError) {
        console.error(`[Brand Analyze] Error analyzing asset ${asset.id}:`, assetError);
        results.push({
          assetId: asset.id,
          success: false,
          error: assetError instanceof Error ? assetError.message : 'Unknown error',
        });
      }
    }

    // Save updated KB
    kb.brand.updatedAt = new Date().toISOString();
    kb.updatedAt = new Date().toISOString();
    saveKnowledgeBase(kb);

    const successCount = results.filter(r => r.success).length;

    return NextResponse.json({
      success: true,
      data: {
        analyzed: successCount,
        total: assetsToAnalyze.length,
        results,
      },
      message: `Analyzed ${successCount} of ${assetsToAnalyze.length} assets`,
    });
  } catch (error) {
    console.error('[Brand Analyze API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to analyze brand assets' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/projects/[name]/brand/analyze
 * Update asset category/folder (user override)
 * Body: { assetId: string, category?: string, folder?: string }
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();
    const { assetId, category, folder } = body;

    if (!assetId) {
      return NextResponse.json(
        { success: false, error: 'assetId is required' },
        { status: 400 }
      );
    }

    // Load KB
    const kb = loadKnowledgeBase(decodedName);
    if (!kb || !kb.brand) {
      return NextResponse.json(
        { success: false, error: 'No brand guidelines found' },
        { status: 404 }
      );
    }

    // Find asset
    const assetIndex = kb.brand.assets.findIndex(a => a.id === assetId);
    if (assetIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Asset not found' },
        { status: 404 }
      );
    }

    // Update category if provided and valid
    if (category !== undefined) {
      if (VALID_CATEGORIES.includes(category as BrandAssetCategory)) {
        kb.brand.assets[assetIndex].category = category as BrandAssetCategory;
      } else if (category === null || category === '') {
        delete kb.brand.assets[assetIndex].category;
      }
    }

    // Update folder if provided
    if (folder !== undefined) {
      if (folder) {
        kb.brand.assets[assetIndex].folder = folder;
      } else {
        delete kb.brand.assets[assetIndex].folder;
      }
    }

    // Save
    kb.brand.updatedAt = new Date().toISOString();
    kb.updatedAt = new Date().toISOString();
    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: kb.brand.assets[assetIndex],
    });
  } catch (error) {
    console.error('[Brand Analyze API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update asset' },
      { status: 500 }
    );
  }
}
