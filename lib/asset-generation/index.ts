/**
 * DesignForge Asset Generation Module
 *
 * Provides Gemini API integration for image and video generation with
 * a unified pipeline for brand asset creation.
 *
 * IMPORTANT: This module is called ONLY when asset generation is explicitly
 * requested. It is NOT called during analysis or planning phases.
 *
 * Supported Models (January 2026):
 * - Nano Banana (gemini-2.5-flash-image): Fast, efficient image generation
 * - Nano Banana Pro (gemini-3-pro-image-preview): Professional 4K, 14 ref images
 * - Veo 3.1 (veo-3.1-generate-preview): High-quality video with native audio
 * - Veo 3.1 Fast (veo-3.1-fast-generate-preview): Speed-optimized video
 *
 * Pipeline: Nano Banana Pro (images) → Veo 3.1 (animation) → Remotion (composition)
 *
 * @module designforge/lib/asset-generation
 */

// Gemini client for API calls
export {
  GeminiAssetClient,
  createGeminiAssetClient,
  type GeminiClientConfig,
  type GeneratedAsset,
  type GenerationResult,
  type ImageGenerationOptions,
  type VideoGenerationOptions,
} from './gemini-client';

// Prompt templates for Nano Banana Pro
export {
  generateHeroImagePrompt,
  generateFeatureIllustrationPrompt,
  generateAvatarPlaceholderPrompt,
  generateOGImagePrompt,
  generateProductVisualizationPrompt,
  generateIconPrompt,
  NANO_BANANA_PRO_SYSTEM_CONTEXT,
  type NanoBananaPromptConfig,
} from './nano-banana-prompts';

// Prompt templates for Veo 3.1
export {
  generateHeroVideoPrompt,
  generateProductDemoVideoPrompt,
  generateTestimonialVideoPrompt,
  generateProcessVideoPrompt,
  generateLoopingBackgroundPrompt,
  VEO_31_SYSTEM_CONTEXT,
  type Veo31PromptConfig,
} from './veo-prompts';

// Model constants
export {
  GEMINI_MODELS,
  MODEL_CAPABILITIES,
  getModelId,
  getModelCapabilities,
  isModelSupported,
} from './model-constants';

// Brand Asset Pipeline (Nano Banana Pro → Veo 3.1 → Remotion)
export {
  BrandAssetPipeline,
  createBrandAssetPipeline,
  buildBrandContext,
  generateBrandAsset,
  type PipelineStage,
  type BrandAssetType,
  type OutputResolution,
  type BrandContext,
  type PipelineInput,
  type PipelineAsset,
  type RemotionCompositionProps,
  type PipelineResult,
  type PipelineProgressCallback,
} from './brand-asset-pipeline';

// Video Idea Generator
export {
  VideoIdeaGenerator,
  createVideoIdeaGenerator,
  generateVideoIdeas,
  type VideoIdea,
  type VideoScene,
  type VideoIdeaGeneratorInput,
  type VideoIdeaGeneratorResult,
  type VideoAudience,
  type VideoPurpose,
  type VideoFormat,
  type VideoStyle,
} from './video-idea-generator';
