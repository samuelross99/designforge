import { NextRequest, NextResponse } from 'next/server';
import { runManager } from '../../../../../../../lib/server/run-manager';
import { GeminiAssetClient, type GenerationResult } from '../../../../../../../lib/asset-generation/gemini-client';
import type { PageDesignSpec, ImageAsset, VideoAsset } from '../../../../../../../lib/types/page-designer';

/**
 * GET /api/runs/[id]/pages/[pageId]/assets - List all assets for a page design
 *
 * Returns image and video assets with their generation status.
 */
export async function GET(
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

    // Extract assets
    const images = pageDesign.content?.images || [];
    const videos = pageDesign.content?.videos || [];

    // Calculate statistics
    const stats = {
      totalImages: images.length,
      generatedImages: images.filter(i => i.generatedUrl).length,
      pendingImages: images.filter(i => !i.generatedUrl && i.generationPrompt).length,
      totalVideos: videos.length,
      generatedVideos: videos.filter(v => v.generatedUrl).length,
      pendingVideos: videos.filter(v => !v.generatedUrl && v.generationPrompt).length,
    };

    return NextResponse.json({
      success: true,
      assets: {
        images: images.map(i => ({
          id: i.id,
          role: i.role,
          sectionId: i.sectionId,
          alt: i.alt,
          hasPrompt: !!i.generationPrompt,
          isGenerated: !!i.generatedUrl,
          generatedUrl: i.generatedUrl,
          dimensions: i.dimensions,
        })),
        videos: videos.map(v => ({
          id: v.id,
          role: v.role,
          sectionId: v.sectionId,
          hasPrompt: !!v.generationPrompt,
          isGenerated: !!v.generatedUrl,
          generatedUrl: v.generatedUrl,
          duration: v.duration,
        })),
      },
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Assets API] GET Error:', error);
    return NextResponse.json(
      { error: 'Failed to get assets' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/runs/[id]/pages/[pageId]/assets - Generate assets for a page design
 *
 * Triggers asset generation using Gemini (Nano Banana Pro for images, Veo 3.1 for videos).
 *
 * Request body:
 * {
 *   assetIds?: string[]     - Specific asset IDs to generate (default: all pending)
 *   assetType?: 'images' | 'videos' | 'all'
 *   imageModel?: 'nano-banana' | 'nano-banana-pro'
 *   videoModel?: 'veo-3.1' | 'veo-3.1-fast'
 *   concurrency?: number    - Max concurrent generations (default: 2)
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
      assetIds,
      assetType = 'all',
      imageModel = 'nano-banana-pro',
      videoModel = 'veo-3.1',
      concurrency = 2,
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

    // Create Gemini client
    const client = new GeminiAssetClient();

    // Get assets to generate
    const images = pageDesign.content?.images || [];
    const videos = pageDesign.content?.videos || [];

    let imagesToGenerate: ImageAsset[] = [];
    let videosToGenerate: VideoAsset[] = [];

    if (assetIds && assetIds.length > 0) {
      // Generate specific assets
      imagesToGenerate = images.filter(i => assetIds.includes(i.id) && i.generationPrompt);
      videosToGenerate = videos.filter(v => assetIds.includes(v.id) && v.generationPrompt);
    } else {
      // Generate all pending assets
      if (assetType === 'all' || assetType === 'images') {
        imagesToGenerate = images.filter(i => !i.generatedUrl && i.generationPrompt);
      }
      if (assetType === 'all' || assetType === 'videos') {
        videosToGenerate = videos.filter(v => !v.generatedUrl && v.generationPrompt);
      }
    }

    const totalAssets = imagesToGenerate.length + videosToGenerate.length;
    if (totalAssets === 0) {
      return NextResponse.json({
        success: true,
        message: 'No assets to generate',
        generated: { images: 0, videos: 0 },
        timestamp: new Date().toISOString(),
      });
    }

    // Generate images
    const imageResults: { id: string; result: GenerationResult }[] = [];
    for (let i = 0; i < imagesToGenerate.length; i += concurrency) {
      const batch = imagesToGenerate.slice(i, i + concurrency);
      const batchPromises = batch.map(async (img) => {
        const result = await client.generateImage(img.generationPrompt!, {
          model: imageModel,
          aspectRatio: parseAspectRatio(img.dimensions?.aspectRatio),
          resolution: parseResolution(img.dimensions?.width),
        });
        return { id: img.id, result };
      });
      const batchResults = await Promise.all(batchPromises);
      imageResults.push(...batchResults);
    }

    // Generate videos
    const videoResults: { id: string; result: GenerationResult }[] = [];
    for (const vid of videosToGenerate) {
      const result = await client.generateVideo(vid.generationPrompt!, {
        model: videoModel,
        durationSeconds: parseDuration(vid.duration),
        aspectRatio: parseVideoAspectRatio(vid.dimensions?.aspectRatio),
      });
      videoResults.push({ id: vid.id, result });
    }

    // Update page design with generated assets
    const updatedImages = images.map(img => {
      const result = imageResults.find(r => r.id === img.id);
      if (result?.result.success && result.result.asset) {
        // In a real implementation, you'd save the image to storage and get a URL
        // For now, we'll use a data URL placeholder
        const dataUrl = `data:${result.result.asset.mimeType};base64,${result.result.asset.data.toString('base64').slice(0, 100)}...`;
        return {
          ...img,
          generatedUrl: dataUrl, // In production: upload to cloud storage
          generatedAt: result.result.asset.generatedAt,
        };
      }
      return img;
    });

    const updatedVideos = videos.map(vid => {
      const result = videoResults.find(r => r.id === vid.id);
      if (result?.result.success && result.result.asset) {
        const dataUrl = `data:${result.result.asset.mimeType};base64,${result.result.asset.data.toString('base64').slice(0, 100)}...`;
        return {
          ...vid,
          generatedUrl: dataUrl, // In production: upload to cloud storage
          generatedAt: result.result.asset.generatedAt,
        };
      }
      return vid;
    });

    // Save updated design
    const updatedDesign: PageDesignSpec = {
      ...pageDesign,
      content: {
        ...pageDesign.content,
        images: updatedImages,
        videos: updatedVideos,
      },
      lastModifiedAt: new Date().toISOString(),
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    // Compile results
    const successfulImages = imageResults.filter(r => r.result.success).length;
    const failedImages = imageResults.filter(r => !r.result.success);
    const successfulVideos = videoResults.filter(r => r.result.success).length;
    const failedVideos = videoResults.filter(r => !r.result.success);

    return NextResponse.json({
      success: true,
      generated: {
        images: successfulImages,
        videos: successfulVideos,
      },
      failed: {
        images: failedImages.map(f => ({ id: f.id, error: f.result.error })),
        videos: failedVideos.map(f => ({ id: f.id, error: f.result.error })),
      },
      totalDurationMs: imageResults.reduce((sum, r) => sum + r.result.durationMs, 0) +
                       videoResults.reduce((sum, r) => sum + r.result.durationMs, 0),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Assets API] POST Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate assets' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/runs/[id]/pages/[pageId]/assets - Clear generated assets
 *
 * Removes generated URLs from assets, allowing regeneration.
 *
 * Query params:
 * - assetIds: Comma-separated list of asset IDs to clear (default: all)
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; pageId: string }> }
) {
  try {
    const resolvedParams = await params;
    const { id: runId, pageId } = resolvedParams;

    // Get query params
    const url = new URL(request.url);
    const assetIdsParam = url.searchParams.get('assetIds');
    const assetIds = assetIdsParam ? assetIdsParam.split(',') : null;

    // Get page design
    const pageDesign = runManager.getPageDesign(runId, pageId);
    if (!pageDesign) {
      return NextResponse.json(
        { error: 'Page design not found' },
        { status: 404 }
      );
    }

    // Clear generated URLs
    const images = (pageDesign.content?.images || []).map(img => {
      if (!assetIds || assetIds.includes(img.id)) {
        return { ...img, generatedUrl: undefined, generatedAt: undefined };
      }
      return img;
    });

    const videos = (pageDesign.content?.videos || []).map(vid => {
      if (!assetIds || assetIds.includes(vid.id)) {
        return { ...vid, generatedUrl: undefined, generatedAt: undefined };
      }
      return vid;
    });

    // Save updated design
    const updatedDesign: PageDesignSpec = {
      ...pageDesign,
      content: {
        ...pageDesign.content,
        images,
        videos,
      },
      lastModifiedAt: new Date().toISOString(),
    };

    runManager.updatePageDesign(runId, pageId, updatedDesign);

    return NextResponse.json({
      success: true,
      cleared: {
        images: images.filter(i => !i.generatedUrl).length,
        videos: videos.filter(v => !v.generatedUrl).length,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Assets API] DELETE Error:', error);
    return NextResponse.json(
      { error: 'Failed to clear assets' },
      { status: 500 }
    );
  }
}

// Helper functions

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
