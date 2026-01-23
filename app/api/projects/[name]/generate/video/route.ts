import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  CompanyKnowledgeBase,
  ProjectGeneratedAssets,
  GenerationSession,
  GeneratedAssetVersion,
  GenerationFeedback,
} from '../../../../../../lib/server/types';
import {
  GeminiAssetClient,
  VideoGenerationOptions,
} from '../../../../../../lib/asset-generation/gemini-client';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get generated assets file path
 */
function getGeneratedAssetsPath(projectName: string): string {
  return path.join(getProjectPath(projectName), 'generated-assets.json');
}

/**
 * Load generated assets for a project
 */
function loadGeneratedAssets(projectName: string): ProjectGeneratedAssets {
  const filePath = getGeneratedAssetsPath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      // Migration: rename logoSessions to imageSessions if needed
      if (data.logoSessions && !data.imageSessions) {
        data.imageSessions = data.logoSessions;
        delete data.logoSessions;
      }
      return data;
    }
  } catch (error) {
    console.error(`[Generate Video] Failed to load generated assets:`, error);
  }
  return {
    projectName,
    imageSessions: [],
    videoSessions: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Save generated assets
 */
function saveGeneratedAssets(assets: ProjectGeneratedAssets): void {
  const projectDir = getProjectPath(assets.projectName);
  const filePath = getGeneratedAssetsPath(assets.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  assets.updatedAt = new Date().toISOString();
  fs.writeFileSync(filePath, JSON.stringify(assets, null, 2));
}

/**
 * Load project knowledge base
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'knowledge-base.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Generate Video] Failed to load KB:`, error);
  }
  return null;
}

/**
 * Load company knowledge base
 */
function loadCompanyKB(projectName: string): CompanyKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'company-kb.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Generate Video] Failed to load company KB:`, error);
  }
  return null;
}

/**
 * Build context-aware video generation prompt
 */
function buildVideoPrompt(
  basePrompt: string,
  kb: ProjectKnowledgeBase | null,
  companyKB: CompanyKnowledgeBase | null,
  options: {
    useBrandToolkit: boolean;
    useKnowledgeBase: boolean;
    styleInstructions?: string;
    previousFeedback?: GenerationFeedback;
  }
): string {
  const parts: string[] = [];

  // Base prompt
  parts.push(basePrompt);

  // Add brand toolkit context
  if (options.useBrandToolkit && kb?.brand) {
    const brand = kb.brand;
    parts.push('\n\n=== BRAND CONTEXT ===');
    parts.push(`Brand Name: ${brand.name}`);

    if (brand.colors && brand.colors.length > 0) {
      const colorList = brand.colors
        .slice(0, 4)
        .map((c) => `${c.name} (${c.hex})`)
        .join(', ');
      parts.push(`Brand Colors: ${colorList}`);
    }

    if (brand.tone && brand.tone.length > 0) {
      parts.push(`Brand Tone: ${brand.tone.join(', ')}`);
    }
  }

  // Add company KB context
  if (options.useKnowledgeBase && companyKB?.summary) {
    const summary = companyKB.summary.sections;
    parts.push('\n\n=== COMPANY CONTEXT ===');

    if (summary.vision) {
      parts.push(`Company Vision: ${summary.vision}`);
    }
    if (summary.uniqueValueProposition) {
      parts.push(`Value Proposition: ${summary.uniqueValueProposition}`);
    }
    if (summary.industries && summary.industries.length > 0) {
      parts.push(`Industry: ${summary.industries.join(', ')}`);
    }
  }

  // Add style instructions
  if (options.styleInstructions) {
    parts.push(`\n\n=== STYLE INSTRUCTIONS ===\n${options.styleInstructions}`);
  }

  // Add feedback from previous iteration
  if (options.previousFeedback) {
    parts.push('\n\n=== FEEDBACK FROM PREVIOUS ITERATION ===');
    if (options.previousFeedback.liked.length > 0) {
      parts.push(`Keep these aspects: ${options.previousFeedback.liked.join('; ')}`);
    }
    if (options.previousFeedback.disliked.length > 0) {
      parts.push(`Avoid/improve these aspects: ${options.previousFeedback.disliked.join('; ')}`);
    }
    if (options.previousFeedback.notes) {
      parts.push(`Additional notes: ${options.previousFeedback.notes}`);
    }
  }

  // Add video-specific instructions
  parts.push('\n\n=== VIDEO REQUIREMENTS ===');
  parts.push('- Create a professional, high-quality video');
  parts.push('- Ensure smooth transitions and professional motion');
  parts.push('- Maintain brand consistency throughout');

  return parts.join('\n');
}

/**
 * GET /api/projects/[name]/generate/video
 * Get all video generation sessions for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const assets = loadGeneratedAssets(decodedName);

    return NextResponse.json({
      success: true,
      data: {
        sessions: assets.videoSessions,
        total: assets.videoSessions.length,
      },
    });
  } catch (error) {
    console.error('[Generate Video API] GET Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load video sessions' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/generate/video
 * Generate a new video or add a version to an existing session
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    const {
      sessionId, // Optional: add to existing session
      sessionName, // Required for new session
      prompt,
      negativePrompt,
      aspectRatio = '16:9',
      resolution = '1080p',
      durationSeconds = 8,
      includeAudio = true,
      useBrandToolkit = true,
      useKnowledgeBase = true,
      styleInstructions,
      forkFromVersionId, // Fork from a previous version
      model = 'veo-3.1', // or 'veo-3.1-fast'
    } = body;

    if (!prompt) {
      return NextResponse.json(
        { success: false, error: 'Prompt is required' },
        { status: 400 }
      );
    }

    // Load data
    const assets = loadGeneratedAssets(decodedName);
    const kb = useBrandToolkit ? loadKnowledgeBase(decodedName) : null;
    const companyKB = useKnowledgeBase ? loadCompanyKB(decodedName) : null;

    // Find or create session
    let session: GenerationSession;
    let isNewSession = false;

    if (sessionId) {
      const existingSession = assets.videoSessions.find((s) => s.id === sessionId);
      if (!existingSession) {
        return NextResponse.json(
          { success: false, error: 'Session not found' },
          { status: 404 }
        );
      }
      session = existingSession;
    } else {
      if (!sessionName) {
        return NextResponse.json(
          { success: false, error: 'sessionName is required for new session' },
          { status: 400 }
        );
      }
      isNewSession = true;
      session = {
        id: `video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: sessionName,
        type: 'video',
        projectName: decodedName,
        versions: [],
        context: {
          brandToolkit: useBrandToolkit,
          knowledgeBase: useKnowledgeBase,
          styleInstructions,
        },
        status: 'generating',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    // Get feedback from forked version if specified
    let previousFeedback: GenerationFeedback | undefined;
    if (forkFromVersionId) {
      const forkedVersion = session.versions.find((v) => v.id === forkFromVersionId);
      if (forkedVersion?.feedback) {
        previousFeedback = forkedVersion.feedback;
      }
    }

    // Build context-aware prompt
    const fullPrompt = buildVideoPrompt(prompt, kb, companyKB, {
      useBrandToolkit,
      useKnowledgeBase,
      styleInstructions,
      previousFeedback,
    });

    // Initialize Gemini client
    const client = new GeminiAssetClient({
      timeout: 600000, // 10 minutes for video
    });

    // Generate video
    const videoOptions: VideoGenerationOptions = {
      aspectRatio: aspectRatio as '16:9' | '9:16',
      resolution: resolution as '720p' | '1080p' | '4k',
      durationSeconds: durationSeconds as 4 | 6 | 8,
      negativePrompt,
      includeAudio,
      model: model as 'veo-3.1' | 'veo-3.1-fast',
    };

    // Add reference images from brand assets if available
    if (useBrandToolkit && kb?.brand?.assets) {
      const heroAssets = kb.brand.assets.filter(
        (a) => a.mimeType.startsWith('image/') && a.category?.includes('hero')
      );
      if (heroAssets.length > 0) {
        const referenceImages: Buffer[] = [];
        for (const asset of heroAssets.slice(0, 3)) {
          const assetPath = path.join(getProjectPath(decodedName), asset.filePath);
          if (fs.existsSync(assetPath)) {
            try {
              referenceImages.push(fs.readFileSync(assetPath));
            } catch {
              // Skip if can't read
            }
          }
        }
        if (referenceImages.length > 0) {
          videoOptions.referenceImages = referenceImages;
        }
      }
    }

    session.status = 'generating';
    session.updatedAt = new Date().toISOString();

    // Save early to show generating state
    if (isNewSession) {
      assets.videoSessions.push(session);
    }
    saveGeneratedAssets(assets);

    const result = await client.generateVideo(fullPrompt, videoOptions);

    if (!result.success || !result.asset) {
      session.status = 'draft';
      saveGeneratedAssets(assets);

      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Video generation failed',
          errorCode: result.errorCode,
        },
        { status: 500 }
      );
    }

    // Save the generated video
    const generatedDir = path.join(getProjectPath(decodedName), 'generated', 'videos', session.id);
    if (!fs.existsSync(generatedDir)) {
      fs.mkdirSync(generatedDir, { recursive: true });
    }

    const versionNumber = session.versions.length + 1;
    const filename = `video-v${versionNumber}-${result.asset.id}.mp4`;
    const filePath = path.join('generated', 'videos', session.id, filename);
    const fullPath = path.join(getProjectPath(decodedName), filePath);

    fs.writeFileSync(fullPath, result.asset.data);

    // Create version record
    const version: GeneratedAssetVersion = {
      id: result.asset.id,
      version: versionNumber,
      type: 'video',
      filePath,
      filename,
      mimeType: result.asset.mimeType,
      fileSize: result.asset.data.length,
      dimensions: result.asset.dimensions,
      prompt,
      negativePrompt,
      model: result.asset.modelUsed,
      options: {
        aspectRatio,
        resolution,
        durationSeconds,
        includeAudio,
        useBrandToolkit,
        useKnowledgeBase,
      },
      forkedFrom: forkFromVersionId,
      generationDurationMs: result.asset.generationDurationMs,
      estimatedCost: result.asset.estimatedCost,
      createdAt: result.asset.generatedAt,
    };

    session.versions.push(version);
    session.status = 'completed';
    session.updatedAt = new Date().toISOString();

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      data: {
        session,
        version,
        generationDurationMs: result.durationMs,
      },
      message: `Video generated successfully (v${versionNumber})`,
    });
  } catch (error) {
    console.error('[Generate Video API] POST Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate video' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/projects/[name]/generate/video
 * Update session or version (add feedback, select version, rename session)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    const {
      sessionId,
      versionId,
      // Session updates
      sessionName,
      sessionStatus,
      // Version updates
      feedback,
      isSelected,
    } = body;

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: 'sessionId is required' },
        { status: 400 }
      );
    }

    const assets = loadGeneratedAssets(decodedName);
    const sessionIndex = assets.videoSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    const session = assets.videoSessions[sessionIndex];

    // Update session properties
    if (sessionName !== undefined) {
      session.name = sessionName;
    }
    if (sessionStatus !== undefined) {
      session.status = sessionStatus;
    }

    // Update version properties
    if (versionId) {
      const versionIndex = session.versions.findIndex((v) => v.id === versionId);
      if (versionIndex === -1) {
        return NextResponse.json(
          { success: false, error: 'Version not found' },
          { status: 404 }
        );
      }

      if (feedback !== undefined) {
        session.versions[versionIndex].feedback = feedback;
      }

      if (isSelected !== undefined) {
        // If selecting this version, unselect others
        if (isSelected) {
          session.versions.forEach((v) => {
            v.isSelected = false;
          });
        }
        session.versions[versionIndex].isSelected = isSelected;
      }
    }

    session.updatedAt = new Date().toISOString();
    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      data: session,
    });
  } catch (error) {
    console.error('[Generate Video API] PATCH Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/generate/video
 * Delete a session or version
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');
    const versionId = searchParams.get('versionId');

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: 'sessionId is required' },
        { status: 400 }
      );
    }

    const assets = loadGeneratedAssets(decodedName);
    const sessionIndex = assets.videoSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    if (versionId) {
      // Delete specific version
      const session = assets.videoSessions[sessionIndex];
      const versionIndex = session.versions.findIndex((v) => v.id === versionId);

      if (versionIndex === -1) {
        return NextResponse.json(
          { success: false, error: 'Version not found' },
          { status: 404 }
        );
      }

      // Delete the file
      const version = session.versions[versionIndex];
      const filePath = path.join(getProjectPath(decodedName), version.filePath);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      session.versions.splice(versionIndex, 1);
      session.updatedAt = new Date().toISOString();
    } else {
      // Delete entire session
      const session = assets.videoSessions[sessionIndex];

      // Delete all version files
      for (const version of session.versions) {
        const filePath = path.join(getProjectPath(decodedName), version.filePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      // Delete session directory
      const sessionDir = path.join(getProjectPath(decodedName), 'generated', 'videos', session.id);
      if (fs.existsSync(sessionDir)) {
        fs.rmdirSync(sessionDir, { recursive: true });
      }

      assets.videoSessions.splice(sessionIndex, 1);
    }

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      message: versionId ? 'Version deleted' : 'Session deleted',
    });
  } catch (error) {
    console.error('[Generate Video API] DELETE Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete' },
      { status: 500 }
    );
  }
}
