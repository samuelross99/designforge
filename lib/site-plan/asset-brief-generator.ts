/**
 * DesignForge Asset Brief Generator
 *
 * Produces deterministic Gemini image/video prompts only when requested.
 * Does NOT call Gemini APIs - only outputs prompt templates.
 *
 * IMPORTANT: This module generates prompts as strings only.
 * No API calls are made. Asset generation happens separately.
 *
 * Supported Models (as of January 2026):
 * - Nano Banana (gemini-2.5-flash-image): Fast, efficient image generation
 * - Nano Banana Pro (gemini-3-pro-image-preview): Professional 4K, 14 ref images, identity consistency
 * - Veo 3.1 (veo-3.1-generate-preview): High-quality video with native audio
 * - Veo 3.1 Fast (veo-3.1-fast-generate-preview): Speed-optimized video
 *
 * @module designforge/lib/site-plan/asset-brief-generator
 */

import {
  AssetSpec,
  AssetType,
  AssetModelHint,
  ContentBlock,
  ContentBlockType,
  PageSpec,
  createAssetSpec,
} from '../types/site-plan';

// ============================================================================
// Configuration Types
// ============================================================================

/**
 * Configuration for the asset brief generator.
 */
export interface AssetBriefGeneratorConfig {
  /** Brand name for prompts */
  brandName?: string;
  /** Brand color palette (hex codes) */
  brandColors?: string[];
  /** Brand style keywords */
  styleKeywords?: string[];
  /** Default image dimensions */
  defaultImageDimensions?: { width: number; height: number };
  /** Preferred image aspect ratios by use */
  aspectRatios?: Record<string, string>;
}

/**
 * Asset requirement derived from page spec.
 */
export interface AssetRequirement {
  /** Unique identifier */
  id: string;
  /** Asset type */
  type: AssetType;
  /** Name for the asset */
  name: string;
  /** Description of what the asset should show */
  description: string;
  /** Page path where asset is used */
  pagePath: string;
  /** Section ID where asset is used */
  sectionId?: string;
  /** Section type for context */
  sectionType?: ContentBlockType;
  /** Priority level */
  priority: 'critical' | 'high' | 'medium' | 'low';
  /** Suggested dimensions */
  dimensions?: { width: number; height: number; aspectRatio?: string };
}

/**
 * Result of asset brief generation.
 */
export interface AssetBriefGenerationResult {
  /** Generated asset specs */
  assetSpecs: AssetSpec[];
  /** Generation timestamp */
  generatedAt: string;
  /** Total assets by type */
  assetsByType: Record<AssetType, number>;
  /** Total assets by priority */
  assetsByPriority: Record<string, number>;
}

// ============================================================================
// Default Values
// ============================================================================

/**
 * Default dimensions by asset use case.
 */
const DEFAULT_DIMENSIONS: Record<string, { width: number; height: number; aspectRatio: string }> = {
  hero: { width: 1920, height: 1080, aspectRatio: '16:9' },
  feature: { width: 800, height: 600, aspectRatio: '4:3' },
  thumbnail: { width: 400, height: 300, aspectRatio: '4:3' },
  icon: { width: 128, height: 128, aspectRatio: '1:1' },
  avatar: { width: 256, height: 256, aspectRatio: '1:1' },
  og: { width: 1200, height: 630, aspectRatio: '1.91:1' },
  banner: { width: 1200, height: 400, aspectRatio: '3:1' },
  square: { width: 800, height: 800, aspectRatio: '1:1' },
};

/**
 * Section types that typically require images.
 */
const SECTIONS_REQUIRING_IMAGES: ContentBlockType[] = [
  'hero',
  'features',
  'testimonials',
  'media',
  'team',
];

/**
 * Section types that may benefit from video.
 */
const SECTIONS_BENEFITING_FROM_VIDEO: ContentBlockType[] = [
  'hero',
  'timeline',
];

// ============================================================================
// Prompt Templates
// ============================================================================

/**
 * Base prompt template parts.
 */
const PROMPT_PARTS = {
  quality: 'High-quality, professional',
  lighting: 'well-lit, balanced lighting',
  composition: 'clear composition, rule of thirds',
  style: {
    modern: 'modern, clean, minimalist aesthetic',
    corporate: 'professional, corporate, trustworthy',
    creative: 'creative, artistic, unique',
    friendly: 'warm, approachable, friendly',
    technical: 'technical, precise, detailed',
  },
  avoid: 'Avoid: watermarks, text overlays, faces of real people, copyrighted characters',
};

/**
 * Generate a prompt for hero images.
 */
function generateHeroPrompt(
  pageName: string,
  purpose: string,
  config?: AssetBriefGeneratorConfig
): string {
  const brandStyle = config?.styleKeywords?.join(', ') || 'modern, professional';
  const colors = config?.brandColors?.length
    ? `Color palette: ${config.brandColors.join(', ')}.`
    : '';

  return [
    `${PROMPT_PARTS.quality} hero image for "${pageName}" page.`,
    `Purpose: ${purpose}.`,
    `Style: ${brandStyle}, ${PROMPT_PARTS.style.modern}.`,
    `${PROMPT_PARTS.lighting}, ${PROMPT_PARTS.composition}.`,
    colors,
    PROMPT_PARTS.avoid,
  ].filter(Boolean).join(' ');
}

/**
 * Generate a prompt for feature images.
 */
function generateFeaturePrompt(
  featureName: string,
  description: string,
  config?: AssetBriefGeneratorConfig
): string {
  const brandStyle = config?.styleKeywords?.join(', ') || 'clean, illustrative';

  return [
    `${PROMPT_PARTS.quality} feature illustration for "${featureName}".`,
    `Description: ${description}.`,
    `Style: ${brandStyle}, iconographic, ${PROMPT_PARTS.style.modern}.`,
    `${PROMPT_PARTS.composition}.`,
    PROMPT_PARTS.avoid,
  ].filter(Boolean).join(' ');
}

/**
 * Generate a prompt for testimonial/avatar images.
 */
function generateTestimonialPrompt(config?: AssetBriefGeneratorConfig): string {
  return [
    `${PROMPT_PARTS.quality} professional headshot placeholder.`,
    `Style: ${PROMPT_PARTS.style.corporate}, abstract or silhouette representation.`,
    `${PROMPT_PARTS.lighting}.`,
    'Note: Use abstract/stylized representation, not real faces.',
    PROMPT_PARTS.avoid,
  ].join(' ');
}

/**
 * Generate a prompt for team member images.
 */
function generateTeamPrompt(config?: AssetBriefGeneratorConfig): string {
  return [
    `${PROMPT_PARTS.quality} team member placeholder image.`,
    `Style: ${PROMPT_PARTS.style.corporate}, professional silhouette or abstract avatar.`,
    `${PROMPT_PARTS.lighting}.`,
    'Note: Use placeholder/abstract style for team representation.',
    PROMPT_PARTS.avoid,
  ].join(' ');
}

/**
 * Generate a prompt for media gallery images.
 */
function generateMediaPrompt(
  context: string,
  config?: AssetBriefGeneratorConfig
): string {
  const brandStyle = config?.styleKeywords?.join(', ') || 'professional, engaging';

  return [
    `${PROMPT_PARTS.quality} gallery image.`,
    `Context: ${context}.`,
    `Style: ${brandStyle}, ${PROMPT_PARTS.style.creative}.`,
    `${PROMPT_PARTS.lighting}, ${PROMPT_PARTS.composition}.`,
    PROMPT_PARTS.avoid,
  ].filter(Boolean).join(' ');
}

/**
 * Generate a prompt for OG/social images.
 */
function generateOGPrompt(
  pageName: string,
  config?: AssetBriefGeneratorConfig
): string {
  const brandName = config?.brandName || 'Website';
  const colors = config?.brandColors?.length
    ? `Brand colors: ${config.brandColors.join(', ')}.`
    : '';

  return [
    `${PROMPT_PARTS.quality} social media preview image for "${pageName}".`,
    `Brand: ${brandName}.`,
    `Style: ${PROMPT_PARTS.style.modern}, eye-catching, social-media optimized.`,
    colors,
    'Dimensions: 1200x630px (Open Graph standard).',
    PROMPT_PARTS.avoid,
  ].filter(Boolean).join(' ');
}

/**
 * Generate a prompt for video content.
 */
function generateVideoPrompt(
  context: string,
  duration: number,
  config?: AssetBriefGeneratorConfig
): string {
  const brandStyle = config?.styleKeywords?.join(', ') || 'professional, dynamic';

  return [
    `${PROMPT_PARTS.quality} ${duration}-second video.`,
    `Context: ${context}.`,
    `Style: ${brandStyle}, smooth motion, engaging visuals.`,
    'Type: Motion graphics or product showcase.',
    PROMPT_PARTS.avoid,
  ].filter(Boolean).join(' ');
}

// ============================================================================
// Asset Requirement Detection
// ============================================================================

/**
 * Detect asset requirements from a page spec.
 */
export function detectAssetRequirements(
  pageSpec: PageSpec,
  config?: AssetBriefGeneratorConfig
): AssetRequirement[] {
  const requirements: AssetRequirement[] = [];
  const basePath = pageSpec.path.replace(/\//g, '-').replace(/^-/, '') || 'home';

  // Hero image requirement
  const heroSection = pageSpec.sections.find((s) => s.type === 'hero');
  if (heroSection) {
    requirements.push({
      id: `${basePath}-hero-image`,
      type: 'image',
      name: `${pageSpec.title} Hero Image`,
      description: `Hero image for ${pageSpec.title} page - ${pageSpec.purpose.split('.')[0]}`,
      pagePath: pageSpec.path,
      sectionId: heroSection.id,
      sectionType: 'hero',
      priority: 'critical',
      dimensions: DEFAULT_DIMENSIONS.hero,
    });
  }

  // Feature images
  const featuresSection = pageSpec.sections.find((s) => s.type === 'features');
  if (featuresSection) {
    // Assume 3-6 features
    for (let i = 1; i <= 3; i++) {
      requirements.push({
        id: `${basePath}-feature-${i}-image`,
        type: 'illustration',
        name: `${pageSpec.title} Feature ${i} Illustration`,
        description: `Feature illustration ${i} for ${pageSpec.title} page`,
        pagePath: pageSpec.path,
        sectionId: featuresSection.id,
        sectionType: 'features',
        priority: 'high',
        dimensions: DEFAULT_DIMENSIONS.feature,
      });
    }
  }

  // Testimonial avatars
  const testimonialsSection = pageSpec.sections.find((s) => s.type === 'testimonials');
  if (testimonialsSection) {
    // Assume 3 testimonials
    for (let i = 1; i <= 3; i++) {
      requirements.push({
        id: `${basePath}-testimonial-${i}-avatar`,
        type: 'image',
        name: `${pageSpec.title} Testimonial ${i} Avatar`,
        description: `Testimonial avatar ${i} for ${pageSpec.title} page`,
        pagePath: pageSpec.path,
        sectionId: testimonialsSection.id,
        sectionType: 'testimonials',
        priority: 'medium',
        dimensions: DEFAULT_DIMENSIONS.avatar,
      });
    }
  }

  // Team member images
  const teamSection = pageSpec.sections.find((s) => s.type === 'team');
  if (teamSection) {
    // Assume 4 team members
    for (let i = 1; i <= 4; i++) {
      requirements.push({
        id: `${basePath}-team-${i}-photo`,
        type: 'image',
        name: `${pageSpec.title} Team Member ${i}`,
        description: `Team member photo ${i} for ${pageSpec.title} page`,
        pagePath: pageSpec.path,
        sectionId: teamSection.id,
        sectionType: 'team',
        priority: 'medium',
        dimensions: DEFAULT_DIMENSIONS.avatar,
      });
    }
  }

  // Media gallery images
  const mediaSection = pageSpec.sections.find((s) => s.type === 'media');
  if (mediaSection) {
    // Assume 4 gallery images
    for (let i = 1; i <= 4; i++) {
      requirements.push({
        id: `${basePath}-media-${i}-image`,
        type: 'image',
        name: `${pageSpec.title} Gallery Image ${i}`,
        description: `Gallery image ${i} for ${pageSpec.title} page`,
        pagePath: pageSpec.path,
        sectionId: mediaSection.id,
        sectionType: 'media',
        priority: 'medium',
        dimensions: DEFAULT_DIMENSIONS.square,
      });
    }
  }

  // OG image for each page
  requirements.push({
    id: `${basePath}-og-image`,
    type: 'image',
    name: `${pageSpec.title} OG Image`,
    description: `Social media preview image for ${pageSpec.title} page`,
    pagePath: pageSpec.path,
    priority: 'high',
    dimensions: DEFAULT_DIMENSIONS.og,
  });

  return requirements;
}

// ============================================================================
// Asset Spec Generation
// ============================================================================

/**
 * Generate an asset spec from a requirement.
 */
export function generateAssetSpec(
  requirement: AssetRequirement,
  config?: AssetBriefGeneratorConfig
): AssetSpec {
  let prompt: string;
  let modelHint: AssetModelHint = 'nano-banana-pro'; // Default to Nano Banana Pro for high-quality images

  // Generate appropriate prompt based on section type
  switch (requirement.sectionType) {
    case 'hero':
      prompt = generateHeroPrompt(requirement.name, requirement.description, config);
      break;
    case 'features':
      prompt = generateFeaturePrompt(requirement.name, requirement.description, config);
      break;
    case 'testimonials':
      prompt = generateTestimonialPrompt(config);
      break;
    case 'team':
      prompt = generateTeamPrompt(config);
      break;
    case 'media':
      prompt = generateMediaPrompt(requirement.description, config);
      break;
    default:
      // OG images or general images
      if (requirement.id.includes('og-image')) {
        prompt = generateOGPrompt(requirement.name, config);
      } else {
        prompt = generateHeroPrompt(requirement.name, requirement.description, config);
      }
  }

  // Determine model hint based on type
  if (requirement.type === 'video' || requirement.type === 'animation') {
    modelHint = 'veo-3.1'; // Use Veo 3.1 for video with native audio
  }

  // Generate alt text
  const altText = `${requirement.name} - ${requirement.description.split('.')[0]}`;

  return createAssetSpec(
    requirement.id,
    requirement.type,
    requirement.name,
    requirement.description,
    altText,
    [requirement.pagePath],
    {
      generationPrompt: prompt,
      modelHint,
      dimensions: requirement.dimensions,
      priority: requirement.priority,
      styleGuidance: config?.styleKeywords?.join(', '),
      brandConstraints: config?.brandColors,
    }
  );
}

/**
 * Generate asset specs from page specs.
 */
export function generateAssetBriefs(
  pageSpecs: PageSpec[],
  config?: AssetBriefGeneratorConfig
): AssetBriefGenerationResult {
  const assetSpecs: AssetSpec[] = [];
  const assetsByType: Record<AssetType, number> = {
    image: 0,
    illustration: 0,
    icon: 0,
    video: 0,
    animation: 0,
    document: 0,
  };
  const assetsByPriority: Record<string, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  // Process each page spec
  for (const pageSpec of pageSpecs) {
    const requirements = detectAssetRequirements(pageSpec, config);

    for (const requirement of requirements) {
      const spec = generateAssetSpec(requirement, config);
      assetSpecs.push(spec);

      // Update counters
      assetsByType[spec.type]++;
      assetsByPriority[spec.priority]++;
    }
  }

  // Sort by priority then by ID for deterministic output
  const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
  assetSpecs.sort((a, b) => {
    const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
    if (priorityDiff !== 0) return priorityDiff;
    return a.id.localeCompare(b.id);
  });

  return {
    assetSpecs,
    generatedAt: new Date().toISOString(),
    assetsByType,
    assetsByPriority,
  };
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Creates an asset brief generator instance with cached configuration.
 */
export function createAssetBriefGenerator(config?: AssetBriefGeneratorConfig) {
  return {
    /**
     * Generate asset briefs from page specs.
     */
    generate: (pageSpecs: PageSpec[]) => generateAssetBriefs(pageSpecs, config),

    /**
     * Detect asset requirements from a single page spec.
     */
    detectRequirements: (pageSpec: PageSpec) => detectAssetRequirements(pageSpec, config),

    /**
     * Generate a single asset spec from a requirement.
     */
    generateSingle: (requirement: AssetRequirement) => generateAssetSpec(requirement, config),

    /**
     * Generate a hero image prompt.
     */
    generateHeroPrompt: (pageName: string, purpose: string) =>
      generateHeroPrompt(pageName, purpose, config),

    /**
     * Generate an OG image prompt.
     */
    generateOGPrompt: (pageName: string) => generateOGPrompt(pageName, config),

    /**
     * Generate a video prompt.
     */
    generateVideoPrompt: (context: string, duration: number) =>
      generateVideoPrompt(context, duration, config),
  };
}

/**
 * Generates a markdown summary of asset briefs.
 */
export function summarizeAssetBriefs(result: AssetBriefGenerationResult): string {
  const lines: string[] = [
    '# Asset Brief Summary',
    '',
    `**Total Assets:** ${result.assetSpecs.length}`,
    `**Generated At:** ${result.generatedAt}`,
    '',
    '## By Type',
    '',
  ];

  for (const [type, count] of Object.entries(result.assetsByType)) {
    if (count > 0) {
      lines.push(`- **${type}:** ${count}`);
    }
  }

  lines.push('');
  lines.push('## By Priority');
  lines.push('');

  for (const [priority, count] of Object.entries(result.assetsByPriority)) {
    if (count > 0) {
      lines.push(`- **${priority}:** ${count}`);
    }
  }

  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('## Asset Details');
  lines.push('');

  // Group by page
  const byPage = new Map<string, AssetSpec[]>();
  for (const spec of result.assetSpecs) {
    const page = spec.usedOnPages[0] || 'global';
    if (!byPage.has(page)) byPage.set(page, []);
    byPage.get(page)!.push(spec);
  }

  for (const [page, specs] of Array.from(byPage.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    lines.push(`### Page: ${page}`);
    lines.push('');

    for (const spec of specs) {
      lines.push(`#### ${spec.name}`);
      lines.push(`- **ID:** ${spec.id}`);
      lines.push(`- **Type:** ${spec.type}`);
      lines.push(`- **Priority:** ${spec.priority}`);
      lines.push(`- **Model Hint:** ${spec.modelHint}`);
      if (spec.dimensions) {
        lines.push(`- **Dimensions:** ${spec.dimensions.width}x${spec.dimensions.height} (${spec.dimensions.aspectRatio || 'custom'})`);
      }
      lines.push(`- **Alt Text:** ${spec.altText}`);
      lines.push('');
      lines.push('**Prompt:**');
      lines.push('```');
      lines.push(spec.generationPrompt || 'No prompt generated');
      lines.push('```');
      lines.push('');
    }
  }

  return lines.join('\n');
}
