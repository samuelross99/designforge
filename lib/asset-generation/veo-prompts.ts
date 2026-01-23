/**
 * Veo 3.1 Prompt Templates for DesignForge
 *
 * Comprehensive prompt templates optimized for Google's Veo 3.1
 * video generation model capabilities including:
 * - Native audio generation (dialogue, sound effects, ambient)
 * - 720p, 1080p, and 4K resolution support
 * - Up to 3 reference images for consistency
 * - Frame interpolation (first/last frame control)
 * - Video extension (up to 20x, 7 seconds per extension)
 * - Portrait (9:16) and landscape (16:9) aspect ratios
 *
 * Model IDs:
 * - veo-3.1-generate-preview (high quality)
 * - veo-3.1-fast-generate-preview (speed optimized)
 *
 * @module designforge/lib/asset-generation/veo-prompts
 */

/**
 * System context for Veo 3.1 prompts.
 * Establishes constraints and quality standards.
 */
export const VEO_31_SYSTEM_CONTEXT = `You are generating professional video content for a website.

STRICT CONSTRAINTS:
- No real human faces - use abstract representations, silhouettes, or distant figures
- No copyrighted music, characters, or trademarked content
- No violent, explicit, or controversial content
- No text overlays (will be added in post-production)
- SynthID watermark will be automatically applied

QUALITY STANDARDS:
- Smooth, professional motion (no jitter or artifacts)
- Proper color grading and exposure
- Clear visual narrative
- Professional audio (if native audio enabled)
- Web-optimized output (compressed but high quality)

AUDIO GUIDELINES (Native Audio):
- Use quotation marks for dialogue: "Hello, welcome to our service"
- Describe sound effects explicitly: [sound of keyboard typing]
- Specify ambient audio: Background: soft office ambiance
- Audio should match visual action timing`;

/**
 * Configuration for Veo 3.1 prompts.
 */
export interface Veo31PromptConfig {
  /** Brand name for context */
  brandName: string;
  /** Brand colors as hex codes */
  brandColors: string[];
  /** Style keywords */
  styleKeywords: string[];
  /** Target audience description */
  targetAudience: string;
  /** Industry/sector */
  industry: string;
  /** Video duration in seconds (4, 6, or 8) */
  duration: 4 | 6 | 8;
  /** Resolution: '720p' | '1080p' | '4k' */
  resolution?: '720p' | '1080p' | '4k';
  /** Aspect ratio */
  aspectRatio?: '16:9' | '9:16';
  /** Include native audio generation */
  includeAudio?: boolean;
  /** Use Veo 3.1 Fast for speed optimization */
  useFastModel?: boolean;
}

/**
 * Audio cue helper for native audio prompts.
 */
function formatAudioCue(
  type: 'dialogue' | 'effect' | 'ambient',
  content: string
): string {
  switch (type) {
    case 'dialogue':
      return `"${content}"`;
    case 'effect':
      return `[${content}]`;
    case 'ambient':
      return `Background: ${content}`;
    default:
      return content;
  }
}

/**
 * Generate a hero background video prompt.
 *
 * Designed for seamless looping background videos on hero sections.
 * Optimized for subtle, non-distracting ambient motion.
 */
export function generateHeroVideoPrompt(
  pagePurpose: string,
  headline: string,
  config: Veo31PromptConfig
): string {
  const resolution = config.resolution || '1080p';
  const aspectRatio = config.aspectRatio || '16:9';

  return `
${VEO_31_SYSTEM_CONTEXT}

=== HERO BACKGROUND VIDEO ===

CONTEXT:
- Page Purpose: ${pagePurpose}
- Headline: "${headline}"
- Brand: ${config.brandName}
- Industry: ${config.industry}
- Target Audience: ${config.targetAudience}

BRAND GUIDELINES:
- Color Palette: ${config.brandColors.join(', ')}
- Style: ${config.styleKeywords.join(', ')}
- Mood: Professional, calm, sophisticated, ambient

TECHNICAL REQUIREMENTS:
- Duration: ${config.duration} seconds
- Resolution: ${resolution}
- Aspect Ratio: ${aspectRatio}
- Frame Rate: 30fps
- Loop: SEAMLESS LOOP REQUIRED - end frame must match start frame
- Audio: ${config.includeAudio ? 'Ambient soundtrack (no dialogue)' : 'None (silent background)'}

MOTION DIRECTION:
- Style: Subtle, hypnotic, non-distracting
- Speed: Slow, ambient (not attention-grabbing)
- Elements: Parallax layers, particles, gradients, atmospheric effects
- Camera: Minimal movement, gentle drift or static

VISUAL NARRATIVE:
- Seconds 0-1: Establish scene with slow reveal
- Seconds 1-${config.duration - 1}: Continuous ambient motion
- Seconds ${config.duration - 1}-${config.duration}: Seamless blend to frame 0

VISUAL DIRECTION:
- Abstract, atmospheric visuals suggesting "${pagePurpose}"
- Layered depth through parallax or blur effects
- Subtle brand color integration (${config.brandColors[0]} accents)
- Professional, modern aesthetic

${config.includeAudio ? `
AUDIO DIRECTION:
${formatAudioCue('ambient', 'Soft, ambient synthesizer pad, ${config.industry}-appropriate')}
- Volume: Low, background level
- Style: Calming, professional, unobtrusive
- No dialogue or sound effects
` : ''}

AVOID:
- Fast or jarring movements
- Distracting focal points or action
- Motion sickness-inducing effects
- Real human subjects with visible faces
- Literal representations of "${pagePurpose}"
- Obvious loop point/jump cut
`.trim();
}

/**
 * Generate a product demo video prompt.
 *
 * For showcasing product features with clear visual narrative.
 */
export function generateProductDemoVideoPrompt(
  productName: string,
  keyFeatures: string[],
  config: Veo31PromptConfig
): string {
  const featureCount = Math.min(keyFeatures.length, 3);
  const featureDuration = Math.floor((config.duration - 3) / featureCount);
  const resolution = config.resolution || '1080p';

  return `
${VEO_31_SYSTEM_CONTEXT}

=== PRODUCT DEMO VIDEO ===

PRODUCT DETAILS:
- Name: ${productName}
- Brand: ${config.brandName}
- Industry: ${config.industry}
- Target Audience: ${config.targetAudience}

KEY FEATURES TO HIGHLIGHT:
${keyFeatures.slice(0, 3).map((f, i) => `${i + 1}. ${f}`).join('\n')}

BRAND GUIDELINES:
- Colors: ${config.brandColors.join(', ')}
- Style: ${config.styleKeywords.join(', ')}, premium tech aesthetic
- Mood: Innovative, trustworthy, exciting

TECHNICAL REQUIREMENTS:
- Duration: ${config.duration} seconds
- Resolution: ${resolution}
- Aspect Ratio: ${config.aspectRatio || '16:9'}
- Frame Rate: 30fps
- Audio: ${config.includeAudio ? 'Native audio with effects' : 'None (music/VO added in post)'}

VISUAL NARRATIVE TIMELINE:
- Opening (0-1.5s): Brand-colored abstract intro with logo reveal motion
${keyFeatures.slice(0, 3).map((feature, i) => {
  const startTime = 1.5 + (i * featureDuration);
  const endTime = startTime + featureDuration;
  return `- Feature ${i + 1} (${startTime.toFixed(1)}-${endTime.toFixed(1)}s): "${feature}" - visual metaphor with smooth motion`;
}).join('\n')}
- Closing (${config.duration - 1.5}-${config.duration}s): Brand outro with completion feeling

MOTION STYLE:
- Camera: Smooth movements (dolly, pan, orbital)
- Transitions: Elegant morphs, brand-color wipes
- Pacing: Professional, not rushed
- Easing: Smooth ease-in-out on all movements

${config.includeAudio ? `
AUDIO DIRECTION:
- Opening: ${formatAudioCue('effect', 'Soft whoosh, brand-appropriate tone')}
${keyFeatures.slice(0, 3).map((_, i) => `- Feature ${i + 1}: ${formatAudioCue('effect', 'Subtle UI interaction sound, positive feedback tone')}`).join('\n')}
- Closing: ${formatAudioCue('effect', 'Satisfying completion chime')}
${formatAudioCue('ambient', 'Light, modern electronic background music, ${config.industry}-appropriate')}
` : ''}

VISUAL DIRECTION:
- Abstract motion graphics representing each feature
- Consistent visual language throughout
- Brand colors as transitions and accents
- Clean, modern aesthetic (no dated effects)

AVOID:
- Jarring cuts or jump transitions
- Shaky camera movements
- Real human subjects with visible faces
- Text/typography in video (added in post)
- Copyrighted UI elements or designs
- Overly complex or busy compositions
`.trim();
}

/**
 * Generate a testimonial section background video prompt.
 *
 * Warm, trustworthy aesthetic for customer testimonial areas.
 */
export function generateTestimonialVideoPrompt(
  testimonialContext: string,
  config: Veo31PromptConfig
): string {
  return `
${VEO_31_SYSTEM_CONTEXT}

=== TESTIMONIAL BACKGROUND VIDEO ===

CONTEXT:
- Purpose: Background for customer testimonials
- Theme: ${testimonialContext}
- Brand: ${config.brandName}
- Industry: ${config.industry}

BRAND GUIDELINES:
- Colors: ${config.brandColors.join(', ')} (muted, warm tones)
- Style: Warm, trustworthy, human (but abstract)
- Mood: Confidence, satisfaction, professionalism

TECHNICAL REQUIREMENTS:
- Duration: ${config.duration} seconds
- Resolution: ${config.resolution || '1080p'}
- Aspect Ratio: ${config.aspectRatio || '16:9'}
- Frame Rate: 24fps (cinematic feel)
- Loop: Seamless loop required
- Audio: ${config.includeAudio ? 'Ambient only' : 'None'}

VISUAL DIRECTION:
- Soft, out-of-focus bokeh effects
- Warm lighting with brand color accents
- Abstract representation of positive human interaction
- Calm, reassuring ambient motion
- Depth through layered blur planes

COMPOSITION:
- Soft gradients transitioning through brand colors
- Gentle light leaks and lens flares
- Subtle particle effects (dust motes, soft orbs)
- Clean negative space for text overlay
- Depth of field shifts for visual interest

MOTION CHOREOGRAPHY:
- Very slow, ambient movement
- Gentle breathing rhythm
- Soft focus pulls
- Minimal camera drift

${config.includeAudio ? `
AUDIO DIRECTION:
${formatAudioCue('ambient', 'Soft piano or acoustic guitar, warm and reassuring')}
- Volume: Very low, barely perceptible
- Style: Emotional, trustworthy, calming
- No dialogue or effects
` : ''}

AVOID:
- Identifiable faces or people
- Distracting focal points
- Cold or corporate feeling
- Static frames with no motion
- Obvious loop points
- Busy or cluttered compositions
`.trim();
}

/**
 * Generate a process/timeline animation video prompt.
 *
 * For explaining multi-step processes or workflows.
 */
export function generateProcessVideoPrompt(
  processName: string,
  steps: string[],
  config: Veo31PromptConfig
): string {
  const stepCount = Math.min(steps.length, 4);
  const stepDuration = Math.floor((config.duration - 2) / stepCount);

  return `
${VEO_31_SYSTEM_CONTEXT}

=== PROCESS/TIMELINE VIDEO ===

PROCESS DETAILS:
- Name: ${processName}
- Brand: ${config.brandName}
- Industry: ${config.industry}

STEPS TO VISUALIZE:
${steps.slice(0, 4).map((s, i) => `${i + 1}. ${s}`).join('\n')}

BRAND GUIDELINES:
- Colors: ${config.brandColors.join(', ')}
- Style: Motion graphics, ${config.styleKeywords.join(', ')}
- Mood: Clear, organized, progressive, professional

TECHNICAL REQUIREMENTS:
- Duration: ${config.duration} seconds
- Resolution: ${config.resolution || '1080p'}
- Aspect Ratio: ${config.aspectRatio || '16:9'}
- Frame Rate: 30fps
- Audio: ${config.includeAudio ? 'Sound effects and ambient' : 'None'}

VISUAL NARRATIVE TIMELINE:
- Intro (0-1s): "${processName}" concept reveal with brand colors
${steps.slice(0, 4).map((step, i) => {
  const startTime = 1 + (i * stepDuration);
  const endTime = startTime + stepDuration;
  return `- Step ${i + 1} (${startTime}-${endTime}s): "${step}" - icon/shape transforms with number indicator`;
}).join('\n')}
- Outro (${config.duration - 1}-${config.duration}s): Completion celebration, all steps connected

MOTION DESIGN:
- Style: Flat motion graphics, icon-based
- Icons/shapes that morph and transform
- Smooth easing on all animations
- Consistent visual language throughout
- Clear step numbering or progression indicators

TRANSITIONS:
- Smooth morphing between steps
- Brand-colored wipes or reveals
- Elements building on previous steps
- Progress indication (line, dots, numbers)

${config.includeAudio ? `
AUDIO DIRECTION:
- Intro: ${formatAudioCue('effect', 'Soft startup chime')}
${steps.slice(0, 4).map((_, i) => `- Step ${i + 1}: ${formatAudioCue('effect', 'Light click or pop, progression tone')}`).join('\n')}
- Outro: ${formatAudioCue('effect', 'Satisfying completion sound, success tone')}
${formatAudioCue('ambient', 'Light, upbeat background rhythm')}
` : ''}

AVOID:
- Choppy or jerky animations
- Overly complex compositions
- Conflicting visual styles between steps
- Real-world footage
- Text (added in post-production)
- Inconsistent timing between steps
`.trim();
}

/**
 * Generate a seamless looping background video prompt.
 *
 * Generic looping background for various sections.
 */
export function generateLoopingBackgroundPrompt(
  context: string,
  mood: 'calm' | 'energetic' | 'professional' | 'creative',
  config: Veo31PromptConfig
): string {
  const moodStyles: Record<string, { motion: string; colors: string; speed: string }> = {
    calm: {
      motion: 'Slow, breathing rhythm, gentle waves',
      colors: 'Muted, soft gradients, low saturation',
      speed: 'Very slow, meditative',
    },
    energetic: {
      motion: 'Dynamic particles, flowing lines, pulse rhythm',
      colors: 'Vibrant accents, high contrast moments',
      speed: 'Moderate, rhythmic, engaging',
    },
    professional: {
      motion: 'Subtle grid movements, geometric transitions',
      colors: 'Brand colors, clean whites, subtle grays',
      speed: 'Slow, deliberate, confident',
    },
    creative: {
      motion: 'Organic flows, morphing shapes, artistic',
      colors: 'Bold gradients, unexpected combinations',
      speed: 'Variable, playful, surprising',
    },
  };

  const style = moodStyles[mood];

  return `
${VEO_31_SYSTEM_CONTEXT}

=== LOOPING BACKGROUND VIDEO ===

CONTEXT:
- Usage: ${context}
- Mood: ${mood}
- Brand: ${config.brandName}

BRAND GUIDELINES:
- Colors: ${config.brandColors.join(', ')}
- Style: ${config.styleKeywords.join(', ')}

TECHNICAL REQUIREMENTS:
- Duration: ${config.duration} seconds
- Resolution: ${config.resolution || '1080p'}
- Aspect Ratio: ${config.aspectRatio || '16:9'}
- Frame Rate: 30fps
- Loop: PERFECT SEAMLESS LOOP (critical)
- Audio: None (background video only)

MOOD-SPECIFIC DIRECTION:
- Motion Style: ${style.motion}
- Color Treatment: ${style.colors}
- Speed: ${style.speed}

VISUAL ELEMENTS:
- Abstract shapes and gradients
- Particle systems or flowing elements
- Layered depth through blur/parallax
- Brand color integration as accents

LOOP REQUIREMENTS:
- Frame 0 must exactly match final frame
- No visible jump or pop at loop point
- Continuous motion that cycles perfectly
- Test: Video should loop infinitely without detection

COMPOSITION:
- Full-frame coverage (no dead zones)
- Even visual weight distribution
- Subtle focal point movement
- Negative space for potential text overlay

AVOID:
- Obvious loop points or jumps
- Static areas with no motion
- Distracting focal elements
- Motion that draws attention from content
- Busy or cluttered compositions
`.trim();
}
