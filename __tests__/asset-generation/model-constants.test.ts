/**
 * Tests for DesignForge Asset Generation Model Constants
 *
 * Verifies model ID mappings, capabilities, and recommendations.
 */

import { describe, it, expect } from 'vitest';
import {
  GEMINI_MODELS,
  MODEL_HINT_TO_ID,
  MODEL_CAPABILITIES,
  getModelId,
  getModelCapabilities,
  isModelSupported,
  getRecommendedModel,
} from '../../lib/asset-generation/model-constants';

// ============================================================================
// GEMINI_MODELS Tests
// ============================================================================

describe('GEMINI_MODELS', () => {
  it('should define image generation models', () => {
    expect(GEMINI_MODELS.image.nanoBanana).toBe('gemini-2.5-flash-image');
    expect(GEMINI_MODELS.image.nanoBananaPro).toBe('gemini-3-pro-image-preview');
  });

  it('should define video generation models', () => {
    expect(GEMINI_MODELS.video.veo31).toBe('veo-3.1-generate-preview');
    expect(GEMINI_MODELS.video.veo31Fast).toBe('veo-3.1-fast-generate-preview');
  });

  it('should define legacy aliases for backward compatibility', () => {
    expect(GEMINI_MODELS.legacy.geminiImagen).toBe(GEMINI_MODELS.image.nanoBananaPro);
    expect(GEMINI_MODELS.legacy.geminiVeo).toBe(GEMINI_MODELS.video.veo31);
  });
});

// ============================================================================
// MODEL_HINT_TO_ID Tests
// ============================================================================

describe('MODEL_HINT_TO_ID', () => {
  it('should map nano-banana hints to correct model IDs', () => {
    expect(MODEL_HINT_TO_ID['nano-banana']).toBe('gemini-2.5-flash-image');
    expect(MODEL_HINT_TO_ID['nano-banana-pro']).toBe('gemini-3-pro-image-preview');
  });

  it('should map veo hints to correct model IDs', () => {
    expect(MODEL_HINT_TO_ID['veo-3.1']).toBe('veo-3.1-generate-preview');
    expect(MODEL_HINT_TO_ID['veo-3.1-fast']).toBe('veo-3.1-fast-generate-preview');
  });

  it('should map legacy hints for backward compatibility', () => {
    expect(MODEL_HINT_TO_ID['gemini-imagen']).toBe(GEMINI_MODELS.image.nanoBananaPro);
    expect(MODEL_HINT_TO_ID['gemini-veo']).toBe(GEMINI_MODELS.video.veo31);
  });
});

// ============================================================================
// MODEL_CAPABILITIES Tests
// ============================================================================

describe('MODEL_CAPABILITIES', () => {
  describe('Nano Banana capabilities', () => {
    it('should have correct image model capabilities', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.image.nanoBanana];

      expect(caps.name).toBe('Nano Banana');
      expect(caps.type).toBe('image');
      expect(caps.maxResolution.width).toBe(2048);
      expect(caps.maxResolution.height).toBe(2048);
      expect(caps.maxReferenceImages).toBe(3);
      expect(caps.supportsIdentityConsistency).toBe(false);
      expect(caps.supports4K).toBe(false);
    });
  });

  describe('Nano Banana Pro capabilities', () => {
    it('should have correct pro image model capabilities', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.image.nanoBananaPro];

      expect(caps.name).toBe('Nano Banana Pro');
      expect(caps.type).toBe('image');
      expect(caps.maxResolution.width).toBe(4096);
      expect(caps.maxResolution.height).toBe(4096);
      expect(caps.maxReferenceImages).toBe(14);
      expect(caps.supportsIdentityConsistency).toBe(true);
      expect(caps.supports4K).toBe(true);
      expect(caps.supportsSearchGrounding).toBe(true);
      expect(caps.supportsThinkingMode).toBe(true);
    });

    it('should support all common aspect ratios', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.image.nanoBananaPro];

      expect(caps.supportedAspectRatios).toContain('1:1');
      expect(caps.supportedAspectRatios).toContain('16:9');
      expect(caps.supportedAspectRatios).toContain('9:16');
      expect(caps.supportedAspectRatios).toContain('4:3');
    });
  });

  describe('Veo 3.1 capabilities', () => {
    it('should have correct video model capabilities', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31];

      expect(caps.name).toBe('Veo 3.1');
      expect(caps.type).toBe('video');
      expect(caps.maxResolution.width).toBe(3840);
      expect(caps.maxResolution.height).toBe(2160);
      expect(caps.supportsNativeAudio).toBe(true);
      expect(caps.supportsFrameInterpolation).toBe(true);
      expect(caps.supportsVideoExtension).toBe(true);
      expect(caps.maxExtensions).toBe(20);
    });

    it('should support all standard resolutions', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31];

      expect(caps.supportedResolutions).toContain('720p');
      expect(caps.supportedResolutions).toContain('1080p');
      expect(caps.supportedResolutions).toContain('4K');
    });

    it('should support all video durations', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31];

      expect(caps.supportedDurations).toContain(4);
      expect(caps.supportedDurations).toContain(6);
      expect(caps.supportedDurations).toContain(8);
    });
  });

  describe('Veo 3.1 Fast capabilities', () => {
    it('should have speed-optimized capabilities', () => {
      const caps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31Fast];

      expect(caps.name).toBe('Veo 3.1 Fast');
      expect(caps.type).toBe('video');
      expect(caps.maxResolution.width).toBe(1920);
      expect(caps.maxResolution.height).toBe(1080);
      expect(caps.supportsNativeAudio).toBe(true);
      expect(caps.maxExtensions).toBe(10);
    });

    it('should have lower latency than standard Veo 3.1', () => {
      const fastCaps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31Fast];
      const standardCaps = MODEL_CAPABILITIES[GEMINI_MODELS.video.veo31];

      expect(fastCaps.averageLatencySeconds['720p']).toBeLessThan(
        standardCaps.averageLatencySeconds['720p']
      );
      expect(fastCaps.averageLatencySeconds['1080p']).toBeLessThan(
        standardCaps.averageLatencySeconds['1080p']
      );
    });
  });
});

// ============================================================================
// getModelId Tests
// ============================================================================

describe('getModelId', () => {
  it('should return model ID for valid hints', () => {
    expect(getModelId('nano-banana')).toBe('gemini-2.5-flash-image');
    expect(getModelId('nano-banana-pro')).toBe('gemini-3-pro-image-preview');
    expect(getModelId('veo-3.1')).toBe('veo-3.1-generate-preview');
    expect(getModelId('veo-3.1-fast')).toBe('veo-3.1-fast-generate-preview');
  });

  it('should return undefined for invalid hints', () => {
    expect(getModelId('invalid-model')).toBeUndefined();
    expect(getModelId('')).toBeUndefined();
    expect(getModelId('imagen-3')).toBeUndefined();
  });
});

// ============================================================================
// getModelCapabilities Tests
// ============================================================================

describe('getModelCapabilities', () => {
  it('should return capabilities for model hints', () => {
    const caps = getModelCapabilities('nano-banana-pro');

    expect(caps).toBeDefined();
    expect(caps?.name).toBe('Nano Banana Pro');
    expect(caps?.type).toBe('image');
  });

  it('should return capabilities for direct model IDs', () => {
    const caps = getModelCapabilities('gemini-3-pro-image-preview');

    expect(caps).toBeDefined();
    expect(caps?.name).toBe('Nano Banana Pro');
  });

  it('should return undefined for unknown models', () => {
    expect(getModelCapabilities('unknown-model')).toBeUndefined();
  });
});

// ============================================================================
// isModelSupported Tests
// ============================================================================

describe('isModelSupported', () => {
  it('should return true for supported model hints', () => {
    expect(isModelSupported('nano-banana')).toBe(true);
    expect(isModelSupported('nano-banana-pro')).toBe(true);
    expect(isModelSupported('veo-3.1')).toBe(true);
    expect(isModelSupported('veo-3.1-fast')).toBe(true);
  });

  it('should return true for direct model IDs', () => {
    expect(isModelSupported('gemini-2.5-flash-image')).toBe(true);
    expect(isModelSupported('gemini-3-pro-image-preview')).toBe(true);
    expect(isModelSupported('veo-3.1-generate-preview')).toBe(true);
  });

  it('should return false for unsupported models', () => {
    expect(isModelSupported('gpt-4')).toBe(false);
    expect(isModelSupported('dalle-3')).toBe(false);
    expect(isModelSupported('imagen-3')).toBe(false);
  });
});

// ============================================================================
// getRecommendedModel Tests
// ============================================================================

describe('getRecommendedModel', () => {
  describe('image use cases', () => {
    it('should recommend Nano Banana Pro for quality hero images', () => {
      const model = getRecommendedModel('hero-image', 'quality');
      expect(model).toBe(GEMINI_MODELS.image.nanoBananaPro);
    });

    it('should recommend Nano Banana for fast/cheap hero images', () => {
      expect(getRecommendedModel('hero-image', 'speed')).toBe(GEMINI_MODELS.image.nanoBanana);
      expect(getRecommendedModel('hero-image', 'cost')).toBe(GEMINI_MODELS.image.nanoBanana);
    });

    it('should recommend Nano Banana for icons regardless of priority', () => {
      expect(getRecommendedModel('icon', 'quality')).toBe(GEMINI_MODELS.image.nanoBanana);
      expect(getRecommendedModel('icon', 'speed')).toBe(GEMINI_MODELS.image.nanoBanana);
      expect(getRecommendedModel('icon', 'cost')).toBe(GEMINI_MODELS.image.nanoBanana);
    });

    it('should recommend Nano Banana Pro for quality OG images', () => {
      expect(getRecommendedModel('og-image', 'quality')).toBe(GEMINI_MODELS.image.nanoBananaPro);
    });
  });

  describe('video use cases', () => {
    it('should recommend Veo 3.1 for quality hero videos', () => {
      expect(getRecommendedModel('hero-video', 'quality')).toBe(GEMINI_MODELS.video.veo31);
    });

    it('should recommend Veo 3.1 Fast for speed/cost hero videos', () => {
      expect(getRecommendedModel('hero-video', 'speed')).toBe(GEMINI_MODELS.video.veo31Fast);
      expect(getRecommendedModel('hero-video', 'cost')).toBe(GEMINI_MODELS.video.veo31Fast);
    });

    it('should recommend Veo 3.1 for quality demo videos', () => {
      expect(getRecommendedModel('demo-video', 'quality')).toBe(GEMINI_MODELS.video.veo31);
    });

    it('should recommend Veo 3.1 Fast for background videos', () => {
      expect(getRecommendedModel('background-video', 'speed')).toBe(GEMINI_MODELS.video.veo31Fast);
    });
  });

  it('should default to Nano Banana Pro for unknown use cases', () => {
    // @ts-expect-error Testing invalid input
    expect(getRecommendedModel('unknown-use-case', 'quality')).toBe(GEMINI_MODELS.image.nanoBananaPro);
  });
});
