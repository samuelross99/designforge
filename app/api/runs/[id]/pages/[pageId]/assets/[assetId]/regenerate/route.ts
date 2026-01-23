import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../../lib/server/run-manager';
import { GeminiAssetClient, type GenerationResult } from '../../../../../../../../lib/asset-generation/gemini-client';
import type { PageDesignSpec, ImageAsset, VideoAsset } from '../../../../../../../../lib/types/page-designer';

/**
 * POST /api/runs/[id]/pages/[pageId]/assets/[assetId]/regenerate
 *
 * Regenerate a specific asset with optional custom guidance.
 * This allows users to provide additional instructions to refine the generation.
 *
 * Request body:
 * {
 *   guidance?: string          - Additional guidance to append to the original prompt
 *   replacePrompt?: boolean    - If true, use guidance as the full prompt instead of appending
 *   imageModel?: 'nano-banana' | 'nano-banana-pro'
 *   videoModel?: 'veo-3.1' | 'veo-3.1-fast'
 *   maxRetries?: number        - Max retry attempts on failure (default: 3)
 *   retryDelayMs?: number      - Initial retry delay in ms (default: 1000)
 * }
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string; assetId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId, assetId } = resolvedParams;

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
      guidance = '',
      replacePrompt = false,
      imageModel = 'nano-banana-pro',
      videoModel = 'veo-3.1',
      maxRetries = 3,
      retryDelayMs = 1000,
    } = body;

    // Check if API key is configured
    if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
      return NextResponse.json(
        {
          error: 'Asset generation requires GEMINI_API_KEY environment variable',
          hint: 'Set GEMINI_API_KEY in your .env.local file',
        },
        { status: 400 }
      );
    }

    // Find the asset
    const images = pageDesign.content?.images || [];
    const videos = pageDesign.content?.videos || [];

    const imageAsset = images.find(i => i.id === assetId);
    const videoAsset = videos.find(v => v.id === assetId);

    if (!imageAsset && !videoAsset) {
      return NextResponse.json(
        { error: 'Asset not found', assetId },
        { status: 404 }
      );
    }

    const isImage = !!imageAsset;
    const asset = imageAsset || videoAsset;
    const originalPrompt = asset?.generationPrompt;

    if (!originalPrompt && !guidance) {
      return NextResponse.json(
        {
          error: 'No prompt available for regeneration',
          hint: 'Provide guidance or ensure the asset has a generation prompt',
        },
        { status: 400 }
      );
    }

    // Construct the final prompt
    let finalPrompt: string;
    if (replacePrompt && guidance) {
      finalPrompt = guidance;
    } else if (guidance) {
      finalPrompt = `${originalPrompt}\n\nAdditional guidance: ${guidance}`;
    } else {
      finalPrompt = originalPrompt!;
    }

    // Create Gemini client
    const client = new GeminiAssetClient();

    // Generate with retry logic
    const result = await generateWithRetry(
      client,
      isImage,
      finalPrompt,
      {
        imageModel,
        videoModel,
        imageAsset: imageAsset,
        videoAsset: videoAsset,
      },
      maxRetries,
      retryDelayMs
    );

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          retries: result.retries,
          totalDurationMs: result.totalDurationMs,
        },
        { status: 500 }
      );
    }

    // Update the asset in the page design
    let updatedDesign: PageDesignSpec;

    if (isImage) {
      const updatedImages = images.map(img => {
        if (img.id === assetId && result.asset) {
          // In production, upload to cloud storage and get URL
          const dataUrl = `data:${result.asset.mimeType};base64,${result.asset.data.toString('base64').slice(0, 100)}...`;
          return {
            ...img,
            generatedUrl: dataUrl,
            generatedAt: result.asset.generatedAt,
            status: 'generated' as const,
            // Store the enhanced prompt for reference
            generationPrompt: finalPrompt,
            lastGuidance: guidance || undefined,
          };
        }
        return img;
      });

      updatedDesign = {
        ...pageDesign,
        content: {
          ...pageDesign.content,
          images: updatedImages,
        },
        lastModifiedAt: new Date().toISOString(),
      };
    } else {
      const updatedVideos = videos.map(vid => {
        if (vid.id === assetId && result.asset) {
          const dataUrl = `data:${result.asset.mimeType};base64,${result.asset.data.toString('base64').slice(0, 100)}...`;
          return {
            ...vid,
            generatedUrl: dataUrl,
            generatedAt: result.asset.generatedAt,
            status: 'generated' as const,
            generationPrompt: finalPrompt,
            lastGuidance: guidance || undefined,
          };
        }
        return vid;
      });

      updatedDesign = {
        ...pageDesign,
        content: {
          ...pageDesign.content,
          videos: updatedVideos,
        },
        lastModifiedAt: new Date().toISOString(),
      };
    }

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      assetId,
      assetType: isImage ? 'image' : 'video',
      generatedAt: result.asset?.generatedAt,
      promptUsed: finalPrompt,
      hadGuidance: !!guidance,
      retries: result.retries,
      totalDurationMs: result.totalDurationMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Asset Regenerate API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to regenerate asset' },
      { status: 500 }
    );
  }
}

/**
 * Generate asset with exponential backoff retry logic
 */
async function generateWithRetry(
  client: GeminiAssetClient,
  isImage: boolean,
  prompt: string,
  options: {
    imageModel: 'nano-banana' | 'nano-banana-pro';
    videoModel: 'veo-3.1' | 'veo-3.1-fast';
    imageAsset?: ImageAsset;
    videoAsset?: VideoAsset;
  },
  maxRetries: number,
  initialDelayMs: number
): Promise<GenerationResult & { retries: number; totalDurationMs: number }> {
  let lastResult: GenerationResult | null = null;
  let totalDurationMs = 0;
  let retries = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      // Exponential backoff with jitter
      const delay = initialDelayMs * Math.pow(2, attempt - 1) + Math.random() * 500;
      await sleep(delay);
      retries = attempt;
    }

    try {
      let result: GenerationResult;

      if (isImage && options.imageAsset) {
        result = await client.generateImage(prompt, {
          model: options.imageModel,
          aspectRatio: parseAspectRatio(options.imageAsset.dimensions?.aspectRatio),
          resolution: parseResolution(options.imageAsset.dimensions?.width),
        });
      } else if (!isImage && options.videoAsset) {
        result = await client.generateVideo(prompt, {
          model: options.videoModel,
          durationSeconds: parseDuration(options.videoAsset.duration),
          aspectRatio: parseVideoAspectRatio(options.videoAsset.dimensions?.aspectRatio),
        });
      } else {
        throw new Error('Invalid asset configuration');
      }

      totalDurationMs += result.durationMs;
      lastResult = result;

      if (result.success) {
        return {
          ...result,
          retries,
          totalDurationMs,
        };
      }

      // Check if error is retryable
      if (!isRetryableError(result.error)) {
        return {
          ...result,
          retries,
          totalDurationMs,
        };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      lastResult = {
        success: false,
        error: errorMessage,
        durationMs: 0,
      };

      if (!isRetryableError(errorMessage)) {
        break;
      }
    }
  }

  return {
    success: false,
    error: lastResult?.error || 'Max retries exceeded',
    durationMs: lastResult?.durationMs || 0,
    retries,
    totalDurationMs,
  };
}

/**
 * Check if an error is retryable (transient errors)
 */
function isRetryableError(error?: string): boolean {
  if (!error) return false;

  const retryablePatterns = [
    /rate limit/i,
    /timeout/i,
    /temporarily unavailable/i,
    /service unavailable/i,
    /internal server error/i,
    /503/i,
    /504/i,
    /429/i,
    /connection reset/i,
    /network error/i,
    /ECONNRESET/i,
    /ETIMEDOUT/i,
  ];

  return retryablePatterns.some(pattern => pattern.test(error));
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Helper functions (same as assets route)

function parseAspectRatio(ratio?: string): '1:1' | '16:9' | '9:16' | '4:3' | '3:4' {
  if (!ratio) return '16:9';
  if (ratio.includes('1:1') || ratio.toLowerCase().includes('square')) return '1:1';
  if (ratio.includes('9:16') || ratio.toLowerCase().includes('portrait')) return '9:16';
  if (ratio.includes('4:3')) return '4:3';
  if (ratio.includes('3:4')) return '3:4';
  return '16:9';
}

function parseVideoAspectRatio(ratio?: string): '16:9' | '9:16' {
  if (!ratio) return '16:9';
  if (ratio.includes('9:16') || ratio.toLowerCase().includes('portrait')) return '9:16';
  return '16:9';
}

function parseResolution(width?: number): '1k' | '2k' | '4k' {
  if (!width) return '2k';
  if (width >= 3840) return '4k';
  if (width >= 2048) return '2k';
  return '1k';
}

function parseDuration(duration?: number): 4 | 6 | 8 {
  if (!duration) return 8;
  if (duration <= 4) return 4;
  if (duration <= 6) return 6;
  return 8;
}

/**
 * GET /api/runs/[id]/pages/[pageId]/assets/[assetId]/regenerate
 *
 * Get regeneration status and history for a specific asset.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string; assetId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId, assetId } = resolvedParams;

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Find the asset
    const images = pageDesign.content?.images || [];
    const videos = pageDesign.content?.videos || [];

    const imageAsset = images.find(i => i.id === assetId);
    const videoAsset = videos.find(v => v.id === assetId);

    if (!imageAsset && !videoAsset) {
      return NextResponse.json(
        { error: 'Asset not found', assetId },
        { status: 404 }
      );
    }

    const isImage = !!imageAsset;
    const asset = (imageAsset || videoAsset) as ImageAsset | VideoAsset;

    return NextResponse.json({
      success: true,
      asset: {
        id: asset.id,
        type: isImage ? 'image' : 'video',
        role: asset.role,
        sectionId: asset.sectionId,
        purpose: asset.purpose,
        status: asset.status,
        hasPrompt: !!asset.generationPrompt,
        isGenerated: !!asset.generatedUrl,
        generatedUrl: asset.generatedUrl,
        generatedAt: asset.generatedAt,
        currentPrompt: asset.generationPrompt,
        lastGuidance: (asset as ImageAsset & { lastGuidance?: string }).lastGuidance,
        dimensions: asset.dimensions,
        ...(isImage ? {} : { duration: (asset as VideoAsset).duration }),
      },
      canRegenerate: !!asset.generationPrompt || true, // Can always regenerate with custom guidance
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Asset Regenerate API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get asset info' },
      { status: 500 }
    );
  }
}
