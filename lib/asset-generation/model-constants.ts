/**
 * Gemini Model Constants for Asset Generation
 *
 * Defines model IDs, capabilities, and pricing for all supported
 * image and video generation models.
 *
 * @module designforge/lib/asset-generation/model-constants
 */

/**
 * Gemini model identifiers for asset generation.
 * Updated January 2026.
 *
 * Image Generation Models:
 * - gemini-2.5-flash-image (Nano Banana): Fast, efficient image generation
 * - gemini-3-pro-image-preview (Nano Banana Pro): Professional 4K images with advanced reasoning
 *
 * Video Generation Models:
 * - veo-3.1-generate-preview (Veo 3.1): High-fidelity 720p/1080p/4K video with native audio
 * - veo-3.1-fast-generate-preview (Veo 3.1 Fast): Speed-optimized video generation
 *
 * See: https://ai.google.dev/gemini-api/docs/image-generation
 * See: https://ai.google.dev/gemini-api/docs/video
 */
export const GEMINI_MODELS = {
  // Image Generation Models
  image: {
    /** Nano Banana - Gemini 2.5 Flash Image model, optimized for speed */
    nanoBanana: 'gemini-2.5-flash-image',
    /** Nano Banana Pro - Gemini 3 Pro Image Preview, professional quality with advanced reasoning */
    nanoBananaPro: 'gemini-3-pro-image-preview',
  },

  // Video Generation Models
  video: {
    /** Veo 3.1 - High-fidelity video with native audio, up to 4K */
    veo31: 'veo-3.1-generate-preview',
    /** Veo 3.1 Fast - Speed-optimized video generation */
    veo31Fast: 'veo-3.1-fast-generate-preview',
  },

  // Legacy aliases (for backward compatibility)
  legacy: {
    /** @deprecated Use nanoBananaPro instead */
    geminiImagen: 'gemini-3-pro-image-preview',
    /** @deprecated Use veo31 instead */
    geminiVeo: 'veo-3.1-generate-preview',
  },
} as const;

/**
 * Model hint to actual model ID mapping.
 */
export const MODEL_HINT_TO_ID: Record<string, string> = {
  'nano-banana': GEMINI_MODELS.image.nanoBanana,
  'nano-banana-pro': GEMINI_MODELS.image.nanoBananaPro,
  'veo-3.1': GEMINI_MODELS.video.veo31,
  'veo-3.1-fast': GEMINI_MODELS.video.veo31Fast,
  // Legacy mappings
  'gemini-imagen': GEMINI_MODELS.image.nanoBananaPro,
  'gemini-veo': GEMINI_MODELS.video.veo31,
};

/**
 * Model capabilities and specifications.
 */
export const MODEL_CAPABILITIES = {
  [GEMINI_MODELS.image.nanoBanana]: {
    name: 'Nano Banana',
    type: 'image' as const,
    maxResolution: { width: 2048, height: 2048 },
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'] as const,
    maxReferenceImages: 3,
    supportsIdentityConsistency: false,
    supports4K: false,
    averageLatencySeconds: { '1k': 3, '2k': 5 },
    pricing: { '1k': 0.04, '2k': 0.08 },
  },

  [GEMINI_MODELS.image.nanoBananaPro]: {
    name: 'Nano Banana Pro',
    type: 'image' as const,
    maxResolution: { width: 4096, height: 4096 },
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'] as const,
    maxReferenceImages: 14, // 6 objects + 5 humans for consistency
    supportsIdentityConsistency: true,
    maxIdentitySubjects: 5,
    supports4K: true,
    supportsSearchGrounding: true, // Google Search grounding for real-time data
    supportsThinkingMode: true, // Advanced reasoning mode
    averageLatencySeconds: { '1k': 5, '2k': 10, '4k': 20 },
    pricing: { '1k': 0.10, '2k': 0.134, '4k': 0.24 },
  },

  [GEMINI_MODELS.video.veo31]: {
    name: 'Veo 3.1',
    type: 'video' as const,
    maxResolution: { width: 3840, height: 2160 }, // 4K
    supportedResolutions: ['720p', '1080p', '4k'] as const,
    supportedAspectRatios: ['16:9', '9:16'] as const,
    supportedDurations: [4, 6, 8] as const,
    maxReferenceImages: 3,
    supportsNativeAudio: true, // Native audio generation
    supportsFrameInterpolation: true,
    supportsVideoExtension: true,
    maxExtensions: 20,
    extensionDuration: 7,
    averageLatencySeconds: { '720p': 60, '1080p': 120, '4k': 300 },
    pricing: { '720p': 0.35, '1080p': 0.50, '4k': 1.00 },
  },

  [GEMINI_MODELS.video.veo31Fast]: {
    name: 'Veo 3.1 Fast',
    type: 'video' as const,
    maxResolution: { width: 1920, height: 1080 }, // 1080p max
    supportedResolutions: ['720p', '1080p'] as const,
    supportedAspectRatios: ['16:9', '9:16'] as const,
    supportedDurations: [4, 6, 8] as const,
    maxReferenceImages: 3,
    supportsNativeAudio: true,
    supportsFrameInterpolation: true,
    supportsVideoExtension: true,
    maxExtensions: 10,
    extensionDuration: 7,
    averageLatencySeconds: { '720p': 30, '1080p': 60 },
    pricing: { '720p': 0.20, '1080p': 0.30 },
  },
} as const;

/**
 * Get the actual model ID from a model hint.
 */
export function getModelId(
  hint: string
): string | undefined {
  return MODEL_HINT_TO_ID[hint];
}

/**
 * Get model capabilities by model ID or hint.
 */
export function getModelCapabilities(
  modelIdOrHint: string
): (typeof MODEL_CAPABILITIES)[keyof typeof MODEL_CAPABILITIES] | undefined {
  const modelId = MODEL_HINT_TO_ID[modelIdOrHint] || modelIdOrHint;
  return MODEL_CAPABILITIES[modelId as keyof typeof MODEL_CAPABILITIES];
}

/**
 * Check if a model is supported.
 */
export function isModelSupported(modelIdOrHint: string): boolean {
  const modelId = MODEL_HINT_TO_ID[modelIdOrHint] || modelIdOrHint;
  return modelId in MODEL_CAPABILITIES;
}

/**
 * Get recommended model for a use case.
 */
export function getRecommendedModel(
  useCase: 'hero-image' | 'feature-image' | 'icon' | 'og-image' | 'hero-video' | 'demo-video' | 'background-video',
  prioritize: 'quality' | 'speed' | 'cost' = 'quality'
): string {
  const recommendations: Record<string, Record<string, string>> = {
    'hero-image': {
      quality: GEMINI_MODELS.image.nanoBananaPro,
      speed: GEMINI_MODELS.image.nanoBanana,
      cost: GEMINI_MODELS.image.nanoBanana,
    },
    'feature-image': {
      quality: GEMINI_MODELS.image.nanoBananaPro,
      speed: GEMINI_MODELS.image.nanoBanana,
      cost: GEMINI_MODELS.image.nanoBanana,
    },
    'icon': {
      quality: GEMINI_MODELS.image.nanoBanana,
      speed: GEMINI_MODELS.image.nanoBanana,
      cost: GEMINI_MODELS.image.nanoBanana,
    },
    'og-image': {
      quality: GEMINI_MODELS.image.nanoBananaPro,
      speed: GEMINI_MODELS.image.nanoBanana,
      cost: GEMINI_MODELS.image.nanoBanana,
    },
    'hero-video': {
      quality: GEMINI_MODELS.video.veo31,
      speed: GEMINI_MODELS.video.veo31Fast,
      cost: GEMINI_MODELS.video.veo31Fast,
    },
    'demo-video': {
      quality: GEMINI_MODELS.video.veo31,
      speed: GEMINI_MODELS.video.veo31Fast,
      cost: GEMINI_MODELS.video.veo31Fast,
    },
    'background-video': {
      quality: GEMINI_MODELS.video.veo31,
      speed: GEMINI_MODELS.video.veo31Fast,
      cost: GEMINI_MODELS.video.veo31Fast,
    },
  };

  return recommendations[useCase]?.[prioritize] || GEMINI_MODELS.image.nanoBananaPro;
}
