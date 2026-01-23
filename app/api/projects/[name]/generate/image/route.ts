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
  ImageType,
  ImageStyle,
  ImageMood,
  ColorSchemePreference,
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
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      // Migration: rename logoSessions to imageSessions if needed
      if (data.logoSessions && !data.imageSessions) {
        data.imageSessions = data.logoSessions;
        delete data.logoSessions;
      }
      return data;
    }
  } catch (error) {
    console.error(`[Generate Image] Failed to load generated assets:`, error);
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
    console.error(`[Generate Image] Failed to load KB:`, error);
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
    console.error(`[Generate Image] Failed to load company KB:`, error);
  }
  return null;
}

/**
 * Get style prompt modifier based on style preset
 */
function getStylePrompt(style: ImageStyle): string {
  const styleMap: Record<ImageStyle, string> = {
    minimalist: 'minimalist design, clean lines, simple shapes, lots of white space',
    modern: 'modern contemporary design, sleek, current design trends',
    corporate: 'professional corporate style, business-appropriate, polished',
    playful: 'fun playful design, vibrant, energetic, whimsical elements',
    elegant: 'elegant sophisticated design, refined, luxurious feel',
    retro: 'retro vintage style, nostalgic, classic design elements',
    vintage: 'vintage aesthetic, aged look, classic typography',
    'hand-drawn': 'hand-drawn illustration style, organic lines, sketchy feel',
    'flat-design': 'flat design style, no gradients, bold colors, 2D aesthetic',
    '3d-render': '3D rendered style, depth, realistic lighting and shadows',
    isometric: 'isometric 3D style, geometric, technical illustration',
    watercolor: 'watercolor painting style, soft edges, flowing colors',
    sketch: 'pencil sketch style, rough lines, artistic',
    photorealistic: 'photorealistic, highly detailed, lifelike',
    cinematic: 'cinematic style, dramatic lighting, movie-like quality',
    anime: 'anime manga style, Japanese animation aesthetic',
    'pixel-art': 'pixel art style, 8-bit retro game aesthetic',
    'pop-art': 'pop art style, bold colors, comic-inspired',
    geometric: 'geometric design, shapes, mathematical precision',
    organic: 'organic flowing shapes, natural curves, nature-inspired',
    neon: 'neon glow style, bright colors, dark background, cyberpunk feel',
    grunge: 'grunge style, textured, distressed, raw aesthetic',
    clean: 'clean professional design, crisp edges, well-organized',
    custom: '',
  };
  return styleMap[style] || '';
}

/**
 * Get mood prompt modifier
 */
function getMoodPrompt(mood: ImageMood): string {
  const moodMap: Record<ImageMood, string> = {
    professional: 'professional, business-like, trustworthy',
    friendly: 'friendly, approachable, warm',
    energetic: 'energetic, dynamic, exciting',
    calm: 'calm, peaceful, serene',
    playful: 'playful, fun, lighthearted',
    serious: 'serious, formal, authoritative',
    luxurious: 'luxurious, premium, high-end',
    trustworthy: 'trustworthy, reliable, dependable',
    innovative: 'innovative, cutting-edge, forward-thinking',
    warm: 'warm, inviting, comforting',
    cool: 'cool, sleek, sophisticated',
    bold: 'bold, striking, attention-grabbing',
    subtle: 'subtle, understated, refined',
    dramatic: 'dramatic, impactful, powerful',
    whimsical: 'whimsical, magical, imaginative',
  };
  return moodMap[mood] || '';
}

/**
 * Get image type prompt modifier
 */
function getImageTypePrompt(imageType: ImageType): string {
  const typeMap: Record<ImageType, string> = {
    logo: 'logo design, brand mark, scalable vector-style, works on any background',
    icon: 'icon design, simple recognizable symbol, works at small sizes',
    illustration: 'illustration, artistic rendering, detailed artwork',
    cartoon: 'cartoon style illustration, animated look, character design',
    'photo-realistic': 'photorealistic image, looks like a real photograph',
    banner: 'banner image, wide format, suitable for headers',
    'social-media': 'social media graphic, engaging, shareable',
    'product-mockup': 'product mockup, showcase design in context',
    infographic: 'infographic style, data visualization, informative',
    pattern: 'seamless pattern, tileable, repeating design',
    background: 'background image, atmospheric, non-distracting',
    character: 'character design, mascot, personality',
    scene: 'scene illustration, environment, setting',
    abstract: 'abstract art, non-representational, artistic',
    other: '',
  };
  return typeMap[imageType] || '';
}

/**
 * Build context-aware image generation prompt
 */
function buildImagePrompt(
  config: {
    subject: string;
    imageType: ImageType;
    style: ImageStyle;
    customStyle?: string;
    mood?: ImageMood;
    colorScheme?: ColorSchemePreference;
    customColors?: string[];
    background?: string;
    composition?: string;
    includeText?: string;
    additionalDetails?: string;
  },
  kb: ProjectKnowledgeBase | null,
  companyKB: CompanyKnowledgeBase | null,
  options: {
    useBrandToolkit: boolean;
    useKnowledgeBase: boolean;
    previousFeedback?: GenerationFeedback;
  }
): string {
  const parts: string[] = [];

  // Image type instruction
  const imageTypePrompt = getImageTypePrompt(config.imageType);
  if (imageTypePrompt) {
    parts.push(`Create a ${imageTypePrompt}`);
  }

  // Main subject
  parts.push(`Subject: ${config.subject}`);

  // Style
  if (config.style === 'custom' && config.customStyle) {
    parts.push(`Style: ${config.customStyle}`);
  } else {
    const stylePrompt = getStylePrompt(config.style);
    if (stylePrompt) {
      parts.push(`Style: ${stylePrompt}`);
    }
  }

  // Mood
  if (config.mood) {
    const moodPrompt = getMoodPrompt(config.mood);
    if (moodPrompt) {
      parts.push(`Mood/Tone: ${moodPrompt}`);
    }
  }

  // Composition
  if (config.composition) {
    parts.push(`Composition: ${config.composition}`);
  }

  // Background
  if (config.background) {
    const bgMap: Record<string, string> = {
      transparent: 'transparent background',
      solid: 'solid color background',
      gradient: 'gradient background',
      scene: 'contextual scene background',
      abstract: 'abstract artistic background',
    };
    parts.push(`Background: ${bgMap[config.background] || config.background}`);
  }

  // Text to include
  if (config.includeText) {
    parts.push(`Include text: "${config.includeText}"`);
  }

  // Add brand toolkit context
  if (options.useBrandToolkit && kb?.brand) {
    const brand = kb.brand;
    parts.push('\n=== BRAND CONTEXT ===');
    parts.push(`Brand Name: ${brand.name}`);

    // Use brand colors if color scheme is brand-colors or not specified
    if ((!config.colorScheme || config.colorScheme === 'brand-colors') && brand.colors && brand.colors.length > 0) {
      const colorList = brand.colors
        .map((c) => `${c.name} (${c.hex}) - ${c.usage}`)
        .join(', ');
      parts.push(`Use these brand colors: ${colorList}`);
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

  // Custom colors (override brand colors if specified)
  if (config.colorScheme && config.colorScheme !== 'brand-colors') {
    if (config.colorScheme === 'custom' && config.customColors && config.customColors.length > 0) {
      parts.push(`Color palette: ${config.customColors.join(', ')}`);
    } else {
      const schemeMap: Record<ColorSchemePreference, string> = {
        'brand-colors': '',
        monochrome: 'Use a monochrome color scheme, single color with shades',
        vibrant: 'Use vibrant, saturated colors',
        pastel: 'Use soft pastel colors',
        'earth-tones': 'Use natural earth tones, browns, greens, tans',
        'cool-tones': 'Use cool colors like blues, greens, purples',
        'warm-tones': 'Use warm colors like reds, oranges, yellows',
        neon: 'Use bright neon colors',
        muted: 'Use muted, desaturated colors',
        'high-contrast': 'Use high contrast colors, strong visual impact',
        custom: '',
      };
      const schemePrompt = schemeMap[config.colorScheme];
      if (schemePrompt) {
        parts.push(schemePrompt);
      }
    }
  }

  // Add company KB context
  if (options.useKnowledgeBase && companyKB?.summary) {
    const summary = companyKB.summary.sections;
    parts.push('\n=== COMPANY CONTEXT ===');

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

  // Additional details
  if (config.additionalDetails) {
    parts.push(`\nAdditional details: ${config.additionalDetails}`);
  }

  // Add feedback from previous iteration
  if (options.previousFeedback) {
    parts.push('\n=== FEEDBACK FROM PREVIOUS ITERATION ===');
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

  // Quality requirements
  parts.push('\n=== QUALITY REQUIREMENTS ===');
  parts.push('- High quality, professional result');
  parts.push('- Clean and well-composed');
  parts.push('- Appropriate for commercial use');

  return parts.join('\n');
}

/**
 * GET /api/projects/[name]/generate/image
 * Get all image generation sessions for a project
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
        sessions: assets.imageSessions,
        total: assets.imageSessions.length,
      },
    });
  } catch (error) {
    console.error('[Generate Image API] GET Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load image sessions' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/projects/[name]/generate/image
 * Generate a new image or add a version to an existing session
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
      // Guided configuration
      subject,
      imageType = 'logo' as ImageType,
      style = 'modern' as ImageStyle,
      customStyle,
      mood,
      colorScheme,
      customColors,
      background = 'transparent',
      composition,
      includeText,
      additionalDetails,
      // Legacy prompt support
      prompt,
      negativePrompt,
      // Options
      aspectRatio = '1:1',
      resolution = '2k',
      numberOfImages = 1,
      useBrandToolkit = true,
      useKnowledgeBase = true,
      forkFromVersionId, // Fork from a previous version
    } = body;

    // Require either subject (guided) or prompt (legacy)
    if (!subject && !prompt) {
      return NextResponse.json(
        { success: false, error: 'Subject or prompt is required' },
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
      const existingSession = assets.imageSessions.find((s) => s.id === sessionId);
      if (!existingSession) {
        return NextResponse.json(
          { success: false, error: 'Session not found' },
          { status: 404 }
        );
      }
      session = existingSession;
    } else {
      const defaultName = imageType === 'logo'
        ? `Logo Session ${new Date().toLocaleDateString()}`
        : `${imageType.charAt(0).toUpperCase() + imageType.slice(1)} Session ${new Date().toLocaleDateString()}`;

      isNewSession = true;
      session = {
        id: `image-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: sessionName || defaultName,
        type: 'image',
        imageType,
        projectName: decodedName,
        versions: [],
        context: {
          brandToolkit: useBrandToolkit,
          knowledgeBase: useKnowledgeBase,
          style,
          mood,
          colorScheme,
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
    const fullPrompt = prompt || buildImagePrompt(
      {
        subject: subject || '',
        imageType,
        style,
        customStyle,
        mood,
        colorScheme,
        customColors,
        background,
        composition,
        includeText,
        additionalDetails,
      },
      kb,
      companyKB,
      {
        useBrandToolkit,
        useKnowledgeBase,
        previousFeedback,
      }
    );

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

    // Add reference images from existing brand assets if available (for logos)
    if (useBrandToolkit && kb?.brand?.assets && imageType === 'logo') {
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
        assets.imageSessions.push(session);
      }
      saveGeneratedAssets(assets);

      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Image generation failed',
          errorCode: result.errorCode,
        },
        { status: 500 }
      );
    }

    // Save the generated image
    const generatedDir = path.join(getProjectPath(decodedName), 'generated', 'images', session.id);
    if (!fs.existsSync(generatedDir)) {
      fs.mkdirSync(generatedDir, { recursive: true });
    }

    const versionNumber = session.versions.length + 1;
    const filename = `${imageType}-v${versionNumber}-${result.asset.id}.png`;
    const filePath = path.join('generated', 'images', session.id, filename);
    const fullPath = path.join(getProjectPath(decodedName), filePath);

    fs.writeFileSync(fullPath, result.asset.data);

    // Create version record
    const version: GeneratedAssetVersion = {
      id: result.asset.id,
      version: versionNumber,
      type: 'image',
      imageType,
      filePath,
      filename,
      mimeType: result.asset.mimeType,
      fileSize: result.asset.data.length,
      dimensions: result.asset.dimensions,
      prompt: subject || prompt,
      negativePrompt,
      model: result.asset.modelUsed,
      options: {
        aspectRatio,
        resolution,
        numberOfImages,
        useBrandToolkit,
        useKnowledgeBase,
        imageType,
        style,
        mood,
        colorScheme,
        background,
        composition,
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
      assets.imageSessions.push(session);
    }

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      data: {
        session,
        version,
        generationDurationMs: result.durationMs,
      },
      message: `Image generated successfully (v${versionNumber})`,
    });
  } catch (error) {
    console.error('[Generate Image API] POST Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate image' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/projects/[name]/generate/image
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
    const sessionIndex = assets.imageSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    const session = assets.imageSessions[sessionIndex];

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
    console.error('[Generate Image API] PATCH Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/projects/[name]/generate/image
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
    const sessionIndex = assets.imageSessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    if (versionId) {
      // Delete specific version
      const session = assets.imageSessions[sessionIndex];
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
      const session = assets.imageSessions[sessionIndex];

      // Delete all version files
      for (const version of session.versions) {
        const filePath = path.join(getProjectPath(decodedName), version.filePath);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      // Delete session directory
      const sessionDir = path.join(getProjectPath(decodedName), 'generated', 'images', session.id);
      if (fs.existsSync(sessionDir)) {
        fs.rmdirSync(sessionDir, { recursive: true });
      }

      assets.imageSessions.splice(sessionIndex, 1);
    }

    saveGeneratedAssets(assets);

    return NextResponse.json({
      success: true,
      message: versionId ? 'Version deleted' : 'Session deleted',
    });
  } catch (error) {
    console.error('[Generate Image API] DELETE Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete' },
      { status: 500 }
    );
  }
}
