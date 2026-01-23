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
  createEmptyGeneratedAssets,
} from '../../../../../../lib/server/types';
import {
  GeminiAssetClient,
  ImageGenerationOptions,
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
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Generate Logo] Failed to load generated assets:`, error);
  }
  return {
    projectName,
    logoSessions: [],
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
    console.error(`[Generate Logo] Failed to load KB:`, error);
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
    console.error(`[Generate Logo] Failed to load company KB:`, error);
  }
  return null;
}

/**
 * Build context-aware logo generation prompt
 */
function buildLogoPrompt(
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
        .map((c) => `${c.name} (${c.hex}) - ${c.usage}`)
        .join(', ');
      parts.push(`Brand Colors: ${colorList}`);
    }

    if (brand.tone && brand.tone.length > 0) {
      parts.push(`Brand Tone: ${brand.tone.join(', ')}`);
    }

    if (brand.constraints && brand.constraints.length > 0) {
      parts.push(`Design Constraints: ${brand.constraints.slice(0, 5).join('; ')}`);
    }

    if (brand.preferences && brand.preferences.length > 0) {
      parts.push(`Design Preferences: ${brand.preferences.slice(0, 5).join('; ')}`);
    }
  }

  // Add company KB context
  if (options.useKnowledgeBase && companyKB?.summary) {
    const summary = companyKB.summary.sections;
    parts.push('\n\n=== COMPANY CONTEXT ===');

    if (summary.vision) {
      parts.push(`Company Vision: ${summary.vision}`);
    }
    if (summary.mission) {
      parts.push(`Company Mission: ${summary.mission}`);
    }
    if (summary.values && summary.values.length > 0) {
      parts.push(`Core Values: ${summary.values.join(', ')}`);
    }
    if (summary.industries && summary.industries.length > 0) {
      parts.push(`Industry: ${summary.industries.join(', ')}`);
    }
    if (summary.uniqueValueProposition) {
      parts.push(`Unique Value: ${summary.uniqueValueProposition}`);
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

  // Add logo-specific instructions
  parts.push('\n\n=== LOGO REQUIREMENTS ===');
  parts.push('- Create a professional, modern logo design');
  parts.push('- Ensure the logo is clean, scalable, and works on light and dark backgrounds');
  parts.push('- Use appropriate visual metaphors that represent the brand identity');
  parts.push('- Design should be memorable and distinctive');

  return parts.join('\n');
}

/**
 * GET /api/projects/[name]/generate/logo
 * Get all logo generation sessions for a project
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
        sessions: assets.logoSessions,
        total: assets.logoSessions.length,
      },
    });
  } catch (error) {
    console.error('[Generate Logo API] GET Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load logo sessions' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/generate/logo
 * Generate a new logo or add a version to an existing session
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
      aspectRatio = '1:1',
      resolution = '2k',
      numberOfImages = 1,
      useBrandToolkit = true,
      useKnowledgeBase = true,
      styleInstructions,
      forkFromVersionId, // Fork from a previous version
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
      const existingSession = assets.logoSessions.find((s) => s.id === sessionId);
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
        id: `logo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: sessionName,
        type: 'logo',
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
    const fullPrompt = buildLogoPrompt(prompt, kb, companyKB, {
      useBrandToolkit,
      useKnowledgeBase,
      styleInstructions,
      previousFeedback,
    });

    // Initialize Gemini client
    const client = new GeminiAssetClient();

    // Generate image(s)
    const imageOptions: ImageGenerationOptions = {
      aspectRatio: aspectRatio as '1:1' | '16:9' | '9:16' | '4:3' | '3:4',
      resolution: resolution as '1k' | '2k' | '4k',
      numberOfImages,
      negativePrompt,
      model: 'nano-banana-pro',
    };

    // Add reference images from existing brand assets if available
    if (useBrandToolkit && kb?.brand?.assets) {
      const logoAssets = kb.brand.assets.filter(
        (a) => a.type === 'logo' && a.mimeType.startsWith('image/')
      );
      if (logoAssets.length > 0) {
        const referenceImages: Buffer[] = [];
        for (const asset of logoAssets.slice(0, 3)) {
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
          imageOptions.referenceImages = referenceImages;
        }
      }
    }

    session.status = 'generating';
    session.updatedAt = new Date().toISOString();

    const result = await client.generateImage(fullPrompt, imageOptions);

    if (!result.success || !result.asset) {
      session.status = 'draft';
      if (isNewSession) {
        assets.logoSessions.push(session);
      }
      saveGeneratedAssets(assets);

      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Logo generation failed',
          errorCode: result.errorCode,
        },
        { status: 500 }
      );
    }

    // Save the generated image
    const generatedDir = path.join(getProjectPath(decodedName), 'generated', 'logos', session.id);
    if (!fs.existsSync(generatedDir)) {
      fs.mkdirSync(generatedDir, { recursive: true });
    }

    const versionNumber = session.versions.length + 1;
    const filename = `logo-v${versionNumber}-${result.asset.id}.png`;
    const filePath = path.join('generated', 'logos', session.id, filename);
    const fullPath = path.join(getProjectPath(decodedName), filePath);

    fs.writeFileSync(fullPath, result.asset.data);

    // Create version record
    const version: GeneratedAssetVersion = {
      id: result.asset.id,
      version: versionNumber,
      type: 'logo',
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
        numberOfImages,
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

    if (isNewSession) {
      assets.logoSessions.push(session);
    }

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      data: {
        session,
        version,
        generationDurationMs: result.durationMs,
      },
      message: `Logo generated successfully (v${versionNumber})`,
    });
  } catch (error) {
    console.error('[Generate Logo API] POST Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate logo' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/projects/[name]/generate/logo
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
    const sessionIndex = assets.logoSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    const session = assets.logoSessions[sessionIndex];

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
    console.error('[Generate Logo API] PATCH Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/generate/logo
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
    const sessionIndex = assets.logoSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    if (versionId) {
      // Delete specific version
      const session = assets.logoSessions[sessionIndex];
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
      const session = assets.logoSessions[sessionIndex];

      // Delete all version files
      for (const version of session.versions) {
        const filePath = path.join(getProjectPath(decodedName), version.filePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      // Delete session directory
      const sessionDir = path.join(getProjectPath(decodedName), 'generated', 'logos', session.id);
      if (fs.existsSync(sessionDir)) {
        fs.rmdirSync(sessionDir, { recursive: true });
      }

      assets.logoSessions.splice(sessionIndex, 1);
    }

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      message: versionId ? 'Version deleted' : 'Session deleted',
    });
  } catch (error) {
    console.error('[Generate Logo API] DELETE Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete' },
      { status: 500 }
    );
  }
}
