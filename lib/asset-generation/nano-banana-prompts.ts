/**
 * Nano Banana Pro Prompt Templates for DesignForge
 *
 * Comprehensive prompt templates optimized for Gemini 3 Pro Image
 * (Nano Banana Pro) model capabilities including:
 * - 4K output support
 * - Up to 14 reference images
 * - Identity consistency for up to 5 subjects
 * - Search grounding for real-world accuracy
 * - Thinking mode for complex compositions
 *
 * Model ID: gemini-3-pro-image-preview
 *
 * @module designforge/lib/asset-generation/nano-banana-prompts
 */

/**
 * System context for Nano Banana Pro prompts.
 * Establishes constraints and quality standards.
 */
export const NANO_BANANA_PRO_SYSTEM_CONTEXT = `You are generating professional images for a website.

STRICT CONSTRAINTS:
- No text overlays in images unless specifically requested
- No watermarks, logos, or branding unless brand-specific
- No real human faces - use abstract representations or silhouettes
- No copyrighted characters, trademarked content, or recognizable IP
- No violent, explicit, or controversial content
- SynthID watermark will be automatically applied

QUALITY STANDARDS:
- High resolution, web-optimized output
- Proper color balance and exposure
- Clear composition following design principles
- Professional lighting appropriate to context
- Clean, uncluttered visual hierarchy`;

/**
 * Configuration for Nano Banana Pro prompts.
 */
export interface NanoBananaPromptConfig {
  /** Brand name for context */
  brandName: string;
  /** Brand colors as hex codes (e.g., ['#FF5733', '#33FF57']) */
  brandColors: string[];
  /** Style keywords (e.g., ['modern', 'minimalist', 'tech']) */
  styleKeywords: string[];
  /** Target audience description */
  targetAudience: string;
  /** Industry/sector */
  industry: string;
  /** Output resolution: '1k' | '2k' | '4k' */
  resolution?: '1k' | '2k' | '4k';
  /** Enable search grounding for real-world accuracy */
  useSearchGrounding?: boolean;
  /** Enable thinking mode for complex compositions */
  useThinkingMode?: boolean;
}

/**
 * Get resolution dimensions from resolution hint.
 */
function getResolutionDimensions(
  resolution: '1k' | '2k' | '4k' = '2k',
  aspectRatio: '16:9' | '1:1' | '4:3' | '9:16' = '16:9'
): { width: number; height: number } {
  const dimensions: Record<string, Record<string, { width: number; height: number }>> = {
    '1k': {
      '16:9': { width: 1920, height: 1080 },
      '1:1': { width: 1024, height: 1024 },
      '4:3': { width: 1600, height: 1200 },
      '9:16': { width: 1080, height: 1920 },
    },
    '2k': {
      '16:9': { width: 2560, height: 1440 },
      '1:1': { width: 2048, height: 2048 },
      '4:3': { width: 2560, height: 1920 },
      '9:16': { width: 1440, height: 2560 },
    },
    '4k': {
      '16:9': { width: 3840, height: 2160 },
      '1:1': { width: 4096, height: 4096 },
      '4:3': { width: 4096, height: 3072 },
      '9:16': { width: 2160, height: 3840 },
    },
  };
  return dimensions[resolution][aspectRatio];
}

/**
 * Generate a hero image prompt for landing pages.
 *
 * Optimized for Nano Banana Pro's capabilities including
 * search grounding for real-world context accuracy.
 */
export function generateHeroImagePrompt(
  pagePurpose: string,
  headline: string,
  config: NanoBananaPromptConfig
): string {
  const resolution = config.resolution || '2k';
  const dims = getResolutionDimensions(resolution, '16:9');

  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== HERO IMAGE GENERATION ===

CONTEXT:
- Page Purpose: ${pagePurpose}
- Headline: "${headline}"
- Brand: ${config.brandName}
- Industry: ${config.industry}
- Target Audience: ${config.targetAudience}

BRAND GUIDELINES:
- Primary Colors: ${config.brandColors.slice(0, 3).join(', ')}
- Style: ${config.styleKeywords.join(', ')}
- Mood: Professional, trustworthy, ${config.industry.toLowerCase()}-appropriate

TECHNICAL REQUIREMENTS:
- Resolution: ${dims.width}x${dims.height} (${resolution.toUpperCase()})
- Aspect Ratio: 16:9 (landscape)
- Format: PNG with transparency support or high-quality JPEG
- Color Space: sRGB

COMPOSITION REQUIREMENTS:
- Rule of thirds composition with clear focal point
- Left or right third should have negative space for text overlay
- Depth through layered elements or subtle blur
- Visual hierarchy leading eye to center-right

VISUAL DIRECTION:
- Abstract or conceptual representation of "${pagePurpose}"
- Incorporate brand colors subtly (${config.brandColors[0]} as accent)
- Modern, clean aesthetic avoiding cliches
- Professional lighting with balanced exposure
- Subtle gradient or atmospheric depth

AVOID:
- Cliche stock photo compositions (handshakes, fake smiles, pointing)
- Cluttered or busy backgrounds
- Real human faces (use silhouettes or abstract figures)
- Dated design trends (heavy drop shadows, glossy effects)
- Text or typography in the image
${config.useSearchGrounding ? '\nSEARCH GROUNDING: Enabled - ensure real-world accuracy for any depicted objects, locations, or concepts.' : ''}
${config.useThinkingMode ? '\nTHINKING MODE: Enabled - use step-by-step reasoning for complex composition decisions.' : ''}
`.trim();
}

/**
 * Generate a feature illustration prompt.
 *
 * Designed for consistent visual language across feature grids.
 */
export function generateFeatureIllustrationPrompt(
  featureName: string,
  featureDescription: string,
  featureIndex: number,
  totalFeatures: number,
  config: NanoBananaPromptConfig
): string {
  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== FEATURE ILLUSTRATION ===

FEATURE DETAILS:
- Feature Name: ${featureName}
- Description: ${featureDescription}
- Position: ${featureIndex + 1} of ${totalFeatures} in feature grid
- Brand: ${config.brandName}

STYLE REQUIREMENTS:
- Style: Flat illustration, iconographic, ${config.styleKeywords.slice(0, 3).join(', ')}
- Primary Color: ${config.brandColors[0]}
- Secondary Color: ${config.brandColors[1] || config.brandColors[0]}
- Mood: Clear, informative, approachable

TECHNICAL REQUIREMENTS:
- Resolution: 800x800 (optimized for web)
- Aspect Ratio: 1:1 (square)
- Format: PNG with transparent background
- Style: Flat vector-style illustration (not photorealistic)

VISUAL DIRECTION:
- Simple, clear visual metaphor for "${featureName}"
- Maximum 3-4 visual elements
- Strong silhouette readable at 64x64 thumbnail
- Consistent with modern SaaS/tech illustration style
- Single focal point, minimal detail

CONSISTENCY REQUIREMENTS:
- Must match visual style of other ${totalFeatures - 1} feature icons
- Same stroke weight, corner radius, shadow style
- Consistent use of brand colors
- Same level of abstraction/detail

AVOID:
- Photorealistic rendering
- Complex scenes with many elements
- Detailed textures or gradients
- 3D effects or heavy shadows
- Inconsistent style from grid siblings
`.trim();
}

/**
 * Generate an abstract avatar placeholder prompt.
 *
 * For testimonials or team sections without real photos.
 */
export function generateAvatarPlaceholderPrompt(
  role: string,
  avatarIndex: number,
  totalAvatars: number,
  config: NanoBananaPromptConfig
): string {
  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== AVATAR PLACEHOLDER ===

CONTEXT:
- Role/Title: ${role}
- Position: ${avatarIndex + 1} of ${totalAvatars} avatars
- Brand: ${config.brandName}
- Usage: Professional profile placeholder

STYLE REQUIREMENTS:
- Style: Abstract, geometric, professional
- Primary Accent: ${config.brandColors[0]}
- Mood: Friendly, approachable, professional

TECHNICAL REQUIREMENTS:
- Resolution: 400x400
- Aspect Ratio: 1:1 (square)
- Format: PNG with subtle gradient background
- Shape: Circular-safe composition

VISUAL DIRECTION:
- Abstract human silhouette or geometric avatar representation
- Subtle indication of "${role}" through abstract shapes or symbols
- Professional, gender-neutral design
- Suitable for circular crop/mask
- Consistent style across all ${totalAvatars} avatars

CONSISTENCY REQUIREMENTS:
- Same visual language as other avatars in set
- Same background treatment
- Same level of abstraction
- Varied but harmonious color accents

AVOID:
- Realistic portraits or facial features
- Cartoon or comic style
- Overly detailed features
- Gendered representations
- Inconsistent style from other avatars
`.trim();
}

/**
 * Generate an Open Graph social media preview image prompt.
 *
 * Optimized for social sharing with proper safe zones.
 */
export function generateOGImagePrompt(
  pageTitle: string,
  pageDescription: string,
  config: NanoBananaPromptConfig
): string {
  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== OPEN GRAPH PREVIEW IMAGE ===

PAGE DETAILS:
- Title: ${pageTitle}
- Description: ${pageDescription}
- Brand: ${config.brandName}

STYLE REQUIREMENTS:
- Style: Bold, eye-catching, social-media optimized
- Brand Colors: ${config.brandColors.join(', ')}
- Mood: Professional yet engaging, scroll-stopping

TECHNICAL REQUIREMENTS:
- Resolution: 1200x630 (Open Graph standard)
- Aspect Ratio: 1.91:1
- Format: JPEG, high quality (85%+)
- Safe Zone: 60px margin on all sides for platform UI

COMPOSITION:
- Large focal element on right side (55-60% of frame)
- Clear negative space on left (40-45%) for title overlay
- Brand color gradient or pattern in background
- High contrast for thumbnail visibility

VISUAL DIRECTION:
- Strong brand presence through colors
- Works both with and without text overlay
- Readable and impactful at 600px thumbnail
- Consistent with brand's visual language
- Creates curiosity and encourages clicks

TEXT OVERLAY GUIDANCE:
- Image should work standalone but leave space for:
  - Title text (large, left side)
  - Brand logo (corner, small)
- Do NOT render text in the image itself

AVOID:
- Small details invisible at thumbnail size
- Text baked into the image
- Complex multi-element scenes
- Low contrast compositions
- Platform-specific UI elements
`.trim();
}

/**
 * Generate a product/service visualization prompt.
 *
 * For showcasing products or services in marketing context.
 */
export function generateProductVisualizationPrompt(
  productName: string,
  productDescription: string,
  useContext: string,
  config: NanoBananaPromptConfig
): string {
  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== PRODUCT/SERVICE VISUALIZATION ===

PRODUCT DETAILS:
- Name: ${productName}
- Description: ${productDescription}
- Use Context: ${useContext}
- Brand: ${config.brandName}
- Industry: ${config.industry}

STYLE REQUIREMENTS:
- Style: ${config.styleKeywords.join(', ')}, aspirational, premium
- Colors: ${config.brandColors.join(', ')}
- Mood: Trustworthy, innovative, valuable

TECHNICAL REQUIREMENTS:
- Resolution: 1920x1080 or 1600x1200
- Aspect Ratio: 16:9 or 4:3
- Format: PNG or high-quality JPEG
- Lighting: Soft, professional studio lighting

VISUAL DIRECTION:
- Abstract representation of "${productName}" delivering value
- Show the benefit/outcome, not just the product
- Clean environment suggesting "${useContext}"
- Modern, tech-forward aesthetic
- Human elements as abstract silhouettes if needed

CONTEXT INTEGRATION:
- Environmental cues suggesting "${useContext}"
- Professional setting appropriate for ${config.industry}
- Subtle storytelling about product value
- Aspirational but achievable feeling

AVOID:
- Generic stock imagery aesthetics
- Cluttered or distracting backgrounds
- Literal/obvious product representations
- Dated visual styles (pre-2024 trends)
- Unrealistic or fantastical scenarios
${config.useSearchGrounding ? '\nSEARCH GROUNDING: Ensure any depicted objects or scenarios are realistic and accurate.' : ''}
`.trim();
}

/**
 * Generate an icon/symbol prompt.
 *
 * For UI icons, navigation elements, or symbolic representations.
 */
export function generateIconPrompt(
  iconConcept: string,
  iconContext: string,
  iconSize: 'small' | 'medium' | 'large',
  config: NanoBananaPromptConfig
): string {
  const sizeSpecs = {
    small: { resolution: '128x128', detail: 'minimal, single shape' },
    medium: { resolution: '256x256', detail: 'moderate, 2-3 shapes' },
    large: { resolution: '512x512', detail: 'moderate detail, clear silhouette' },
  };

  const spec = sizeSpecs[iconSize];

  return `
${NANO_BANANA_PRO_SYSTEM_CONTEXT}

=== ICON/SYMBOL GENERATION ===

ICON DETAILS:
- Concept: ${iconConcept}
- Context: ${iconContext}
- Size Category: ${iconSize}
- Brand: ${config.brandName}

STYLE REQUIREMENTS:
- Style: Flat, iconographic, ${config.styleKeywords[0] || 'modern'}
- Primary Color: ${config.brandColors[0]}
- Mood: Clear, recognizable, professional

TECHNICAL REQUIREMENTS:
- Resolution: ${spec.resolution}
- Aspect Ratio: 1:1 (square)
- Format: PNG with transparent background
- Detail Level: ${spec.detail}

VISUAL DIRECTION:
- Universal symbol for "${iconConcept}"
- Instantly recognizable at small sizes
- Works in monochrome and color
- Consistent stroke weight throughout
- Balanced negative space

ICON PRINCIPLES:
- Simplicity: Single clear concept
- Scalability: Readable from 16px to 512px
- Consistency: Matches design system language
- Metaphor: Clear visual connection to concept

AVOID:
- Complex detailed illustrations
- Multiple competing focal points
- Thin strokes that disappear at small sizes
- Overly literal representations
- Text or letters in the icon
`.trim();
}
