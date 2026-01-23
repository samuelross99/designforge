/**
 * Tests for DesignForge Asset Generation Prompts
 *
 * Verifies prompt templates for Nano Banana Pro (images) and Veo 3.1 (videos).
 */

import { describe, it, expect } from 'vitest';
import {
  NANO_BANANA_PRO_SYSTEM_CONTEXT,
  generateHeroImagePrompt,
  generateFeatureIllustrationPrompt,
  generateAvatarPlaceholderPrompt,
  generateOGImagePrompt,
  generateProductVisualizationPrompt,
  generateIconPrompt,
  type NanoBananaPromptConfig,
} from '../../lib/asset-generation/nano-banana-prompts';
import {
  VEO_31_SYSTEM_CONTEXT,
  generateHeroVideoPrompt,
  generateProductDemoVideoPrompt,
  generateTestimonialVideoPrompt,
  generateProcessVideoPrompt,
  generateLoopingBackgroundPrompt,
  type Veo31PromptConfig,
} from '../../lib/asset-generation/veo-prompts';

// ============================================================================
// Test Fixtures
// ============================================================================

const defaultImageConfig: NanoBananaPromptConfig = {
  brandName: 'TestBrand',
  brandColors: ['#FF5733', '#33FF57', '#3357FF'],
  styleKeywords: ['modern', 'minimalist', 'professional'],
  targetAudience: 'Business professionals aged 25-45',
  industry: 'Technology',
  resolution: '2k',
  useSearchGrounding: false,
  useThinkingMode: false,
};

const defaultVideoConfig: Veo31PromptConfig = {
  brandName: 'TestBrand',
  brandColors: ['#FF5733', '#33FF57'],
  styleKeywords: ['modern', 'dynamic', 'professional'],
  targetAudience: 'Tech-savvy professionals',
  industry: 'SaaS',
  duration: 6,
  resolution: '1080p',
  aspectRatio: '16:9',
  includeAudio: true,
  useFastModel: false,
};

// ============================================================================
// System Context Tests
// ============================================================================

describe('System Contexts', () => {
  describe('NANO_BANANA_PRO_SYSTEM_CONTEXT', () => {
    it('should include quality standards', () => {
      expect(NANO_BANANA_PRO_SYSTEM_CONTEXT).toContain('QUALITY STANDARDS');
      expect(NANO_BANANA_PRO_SYSTEM_CONTEXT).toContain('High resolution');
    });

    it('should include strict constraints about human faces', () => {
      expect(NANO_BANANA_PRO_SYSTEM_CONTEXT).toContain('No real human faces');
    });

    it('should mention SynthID watermark', () => {
      expect(NANO_BANANA_PRO_SYSTEM_CONTEXT).toContain('SynthID');
    });
  });

  describe('VEO_31_SYSTEM_CONTEXT', () => {
    it('should include quality standards', () => {
      expect(VEO_31_SYSTEM_CONTEXT).toContain('QUALITY STANDARDS');
      expect(VEO_31_SYSTEM_CONTEXT).toContain('Smooth, professional motion');
    });

    it('should include strict constraints about human faces', () => {
      expect(VEO_31_SYSTEM_CONTEXT).toContain('No real human faces');
    });

    it('should include audio guidelines', () => {
      expect(VEO_31_SYSTEM_CONTEXT).toContain('AUDIO GUIDELINES');
      expect(VEO_31_SYSTEM_CONTEXT).toContain('quotation marks for dialogue');
    });
  });
});

// ============================================================================
// Image Prompt Tests
// ============================================================================

describe('Nano Banana Pro Image Prompts', () => {
  describe('generateHeroImagePrompt', () => {
    it('should generate a comprehensive hero image prompt', () => {
      const prompt = generateHeroImagePrompt('Home Page', 'Welcome to TestBrand', defaultImageConfig);

      expect(prompt).toContain('HERO IMAGE GENERATION');
      expect(prompt).toContain('Home Page');
      expect(prompt).toContain('Welcome to TestBrand');
      expect(prompt).toContain('TestBrand');
      expect(prompt).toContain('Technology');
    });

    it('should include brand colors', () => {
      const prompt = generateHeroImagePrompt('Services', 'Our Services', defaultImageConfig);

      expect(prompt).toContain('#FF5733');
      expect(prompt).toContain('#33FF57');
    });

    it('should include resolution specifications', () => {
      const prompt = generateHeroImagePrompt('About', 'About Us', {
        ...defaultImageConfig,
        resolution: '4k',
      });

      expect(prompt).toContain('3840x2160');
      expect(prompt).toContain('4K');
    });

    it('should include search grounding when enabled', () => {
      const prompt = generateHeroImagePrompt('Products', 'Our Products', {
        ...defaultImageConfig,
        useSearchGrounding: true,
      });

      expect(prompt).toContain('SEARCH GROUNDING');
      expect(prompt).toContain('real-world accuracy');
    });

    it('should include thinking mode when enabled', () => {
      const prompt = generateHeroImagePrompt('Home', 'Welcome', {
        ...defaultImageConfig,
        useThinkingMode: true,
      });

      expect(prompt).toContain('THINKING MODE');
    });

    it('should include composition requirements', () => {
      const prompt = generateHeroImagePrompt('Home', 'Welcome', defaultImageConfig);

      expect(prompt).toContain('Rule of thirds');
      expect(prompt).toContain('negative space');
    });

    it('should include avoid clauses', () => {
      const prompt = generateHeroImagePrompt('Home', 'Welcome', defaultImageConfig);

      expect(prompt).toContain('AVOID');
      expect(prompt).toContain('stock photo');
    });
  });

  describe('generateFeatureIllustrationPrompt', () => {
    it('should generate feature illustration prompt with position context', () => {
      const prompt = generateFeatureIllustrationPrompt(
        'Fast Processing',
        'Our system processes data in milliseconds',
        1,
        3,
        defaultImageConfig
      );

      expect(prompt).toContain('FEATURE ILLUSTRATION');
      expect(prompt).toContain('Fast Processing');
      expect(prompt).toContain('2 of 3');
    });

    it('should include consistency requirements', () => {
      const prompt = generateFeatureIllustrationPrompt('Feature', 'Description', 0, 4, defaultImageConfig);

      expect(prompt).toContain('CONSISTENCY REQUIREMENTS');
      expect(prompt).toContain('match visual style');
    });

    it('should specify flat illustration style', () => {
      const prompt = generateFeatureIllustrationPrompt('Feature', 'Description', 0, 3, defaultImageConfig);

      expect(prompt).toContain('Flat illustration');
      expect(prompt).toContain('iconographic');
    });
  });

  describe('generateAvatarPlaceholderPrompt', () => {
    it('should generate gender-neutral avatar placeholder', () => {
      const prompt = generateAvatarPlaceholderPrompt('CEO', 0, 4, defaultImageConfig);

      expect(prompt).toContain('AVATAR PLACEHOLDER');
      expect(prompt).toContain('CEO');
      expect(prompt).toContain('gender-neutral');
    });

    it('should specify circular-safe composition', () => {
      const prompt = generateAvatarPlaceholderPrompt('Developer', 1, 5, defaultImageConfig);

      expect(prompt).toContain('Circular-safe composition');
    });

    it('should avoid realistic portraits', () => {
      const prompt = generateAvatarPlaceholderPrompt('Designer', 2, 5, defaultImageConfig);

      expect(prompt).toContain('AVOID');
      expect(prompt).toContain('Realistic portraits');
    });
  });

  describe('generateOGImagePrompt', () => {
    it('should generate Open Graph image prompt with safe zones', () => {
      const prompt = generateOGImagePrompt('About Us - TestBrand', 'Learn about our company', defaultImageConfig);

      expect(prompt).toContain('OPEN GRAPH PREVIEW IMAGE');
      expect(prompt).toContain('1200x630');
      expect(prompt).toContain('Safe Zone');
    });

    it('should specify scroll-stopping design', () => {
      const prompt = generateOGImagePrompt('Products', 'Our product lineup', defaultImageConfig);

      expect(prompt).toContain('scroll-stopping');
      expect(prompt).toContain('thumbnail');
    });
  });

  describe('generateProductVisualizationPrompt', () => {
    it('should generate product visualization prompt with context', () => {
      const prompt = generateProductVisualizationPrompt(
        'Analytics Dashboard',
        'Real-time data visualization tool',
        'Office environment',
        defaultImageConfig
      );

      expect(prompt).toContain('PRODUCT/SERVICE VISUALIZATION');
      expect(prompt).toContain('Analytics Dashboard');
      expect(prompt).toContain('Office environment');
    });

    it('should include search grounding note when enabled', () => {
      const prompt = generateProductVisualizationPrompt(
        'Product',
        'Description',
        'Context',
        { ...defaultImageConfig, useSearchGrounding: true }
      );

      expect(prompt).toContain('SEARCH GROUNDING');
    });
  });

  describe('generateIconPrompt', () => {
    it('should generate icon prompt with size specifications', () => {
      const prompt = generateIconPrompt('settings', 'Configuration panel', 'medium', defaultImageConfig);

      expect(prompt).toContain('ICON/SYMBOL GENERATION');
      expect(prompt).toContain('settings');
      expect(prompt).toContain('256x256');
    });

    it('should specify different detail levels for sizes', () => {
      const smallPrompt = generateIconPrompt('home', 'Navigation', 'small', defaultImageConfig);
      const largePrompt = generateIconPrompt('home', 'Navigation', 'large', defaultImageConfig);

      expect(smallPrompt).toContain('minimal');
      expect(largePrompt).toContain('moderate detail');
    });

    it('should include scalability requirements', () => {
      const prompt = generateIconPrompt('search', 'Search feature', 'medium', defaultImageConfig);

      expect(prompt).toContain('Scalability');
      expect(prompt).toContain('16px to 512px');
    });
  });
});

// ============================================================================
// Video Prompt Tests
// ============================================================================

describe('Veo 3.1 Video Prompts', () => {
  describe('generateHeroVideoPrompt', () => {
    it('should generate comprehensive hero video prompt', () => {
      const prompt = generateHeroVideoPrompt('Homepage', 'Welcome to TestBrand', defaultVideoConfig);

      expect(prompt).toContain('HERO BACKGROUND VIDEO');
      expect(prompt).toContain('Homepage');
      expect(prompt).toContain('Welcome to TestBrand');
    });

    it('should include seamless loop requirement', () => {
      const prompt = generateHeroVideoPrompt('Home', 'Welcome', defaultVideoConfig);

      expect(prompt).toContain('SEAMLESS LOOP');
      expect(prompt).toContain('end frame must match start frame');
    });

    it('should include audio direction when enabled', () => {
      const prompt = generateHeroVideoPrompt('Home', 'Welcome', {
        ...defaultVideoConfig,
        includeAudio: true,
      });

      expect(prompt).toContain('AUDIO DIRECTION');
      expect(prompt).toContain('ambient');
    });

    it('should omit audio when disabled', () => {
      const prompt = generateHeroVideoPrompt('Home', 'Welcome', {
        ...defaultVideoConfig,
        includeAudio: false,
      });

      expect(prompt).toContain('silent background');
    });

    it('should include visual narrative timeline', () => {
      const prompt = generateHeroVideoPrompt('Home', 'Welcome', defaultVideoConfig);

      expect(prompt).toContain('VISUAL NARRATIVE');
      expect(prompt).toContain('Seconds 0-1');
    });
  });

  describe('generateProductDemoVideoPrompt', () => {
    it('should generate product demo with feature highlights', () => {
      const prompt = generateProductDemoVideoPrompt(
        'Analytics Pro',
        ['Real-time dashboards', 'Custom reports', 'API access'],
        defaultVideoConfig
      );

      expect(prompt).toContain('PRODUCT DEMO VIDEO');
      expect(prompt).toContain('Analytics Pro');
      expect(prompt).toContain('Real-time dashboards');
      expect(prompt).toContain('Custom reports');
      expect(prompt).toContain('API access');
    });

    it('should include timeline for each feature', () => {
      const prompt = generateProductDemoVideoPrompt(
        'Product',
        ['Feature 1', 'Feature 2'],
        defaultVideoConfig
      );

      expect(prompt).toContain('Feature 1');
      expect(prompt).toContain('Feature 2');
      expect(prompt).toContain('Opening');
      expect(prompt).toContain('Closing');
    });

    it('should include audio effects when enabled', () => {
      const prompt = generateProductDemoVideoPrompt(
        'Product',
        ['Feature'],
        { ...defaultVideoConfig, includeAudio: true }
      );

      expect(prompt).toContain('AUDIO DIRECTION');
      expect(prompt).toContain('whoosh');
    });
  });

  describe('generateTestimonialVideoPrompt', () => {
    it('should generate warm, trustworthy testimonial background', () => {
      const prompt = generateTestimonialVideoPrompt('Customer success stories', defaultVideoConfig);

      expect(prompt).toContain('TESTIMONIAL BACKGROUND VIDEO');
      expect(prompt).toContain('Customer success stories');
      expect(prompt).toContain('warm');
      expect(prompt).toContain('trustworthy');
    });

    it('should include bokeh and soft focus elements', () => {
      const prompt = generateTestimonialVideoPrompt('Reviews', defaultVideoConfig);

      expect(prompt).toContain('bokeh');
      expect(prompt).toContain('soft');
    });

    it('should require seamless loop', () => {
      const prompt = generateTestimonialVideoPrompt('Testimonials', defaultVideoConfig);

      expect(prompt).toContain('Seamless loop');
    });
  });

  describe('generateProcessVideoPrompt', () => {
    it('should generate process video with numbered steps', () => {
      const prompt = generateProcessVideoPrompt(
        'Getting Started',
        ['Sign up', 'Configure settings', 'Start using'],
        defaultVideoConfig
      );

      expect(prompt).toContain('PROCESS/TIMELINE VIDEO');
      expect(prompt).toContain('Getting Started');
      expect(prompt).toContain('1. Sign up');
      expect(prompt).toContain('2. Configure settings');
      expect(prompt).toContain('3. Start using');
    });

    it('should include step timing', () => {
      const prompt = generateProcessVideoPrompt(
        'Workflow',
        ['Step 1', 'Step 2'],
        defaultVideoConfig
      );

      expect(prompt).toContain('Step 1');
      expect(prompt).toContain('Step 2');
    });

    it('should include motion design specifications', () => {
      const prompt = generateProcessVideoPrompt(
        'Process',
        ['A', 'B'],
        defaultVideoConfig
      );

      expect(prompt).toContain('MOTION DESIGN');
      expect(prompt).toContain('morphing');
      expect(prompt).toContain('easing');
    });
  });

  describe('generateLoopingBackgroundPrompt', () => {
    it('should generate mood-specific backgrounds', () => {
      const calmPrompt = generateLoopingBackgroundPrompt('Relaxation section', 'calm', defaultVideoConfig);
      const energeticPrompt = generateLoopingBackgroundPrompt('Action section', 'energetic', defaultVideoConfig);

      expect(calmPrompt).toContain('Slow, breathing rhythm');
      expect(energeticPrompt).toContain('Dynamic particles');
    });

    it('should include professional mood style', () => {
      const prompt = generateLoopingBackgroundPrompt('Business section', 'professional', defaultVideoConfig);

      expect(prompt).toContain('Subtle grid movements');
      expect(prompt).toContain('geometric');
    });

    it('should include creative mood style', () => {
      const prompt = generateLoopingBackgroundPrompt('Creative section', 'creative', defaultVideoConfig);

      expect(prompt).toContain('Organic flows');
      expect(prompt).toContain('morphing shapes');
    });

    it('should require perfect seamless loop', () => {
      const prompt = generateLoopingBackgroundPrompt('Any section', 'calm', defaultVideoConfig);

      expect(prompt).toContain('PERFECT SEAMLESS LOOP');
      expect(prompt).toContain('critical');
    });

    it('should include loop verification requirements', () => {
      const prompt = generateLoopingBackgroundPrompt('Section', 'professional', defaultVideoConfig);

      expect(prompt).toContain('Frame 0 must exactly match final frame');
      expect(prompt).toContain('loop infinitely');
    });
  });
});

// ============================================================================
// Determinism Tests
// ============================================================================

describe('Prompt Determinism', () => {
  it('should generate identical image prompts for same inputs', () => {
    const prompt1 = generateHeroImagePrompt('Test', 'Test headline', defaultImageConfig);
    const prompt2 = generateHeroImagePrompt('Test', 'Test headline', defaultImageConfig);

    expect(prompt1).toBe(prompt2);
  });

  it('should generate identical video prompts for same inputs', () => {
    const prompt1 = generateHeroVideoPrompt('Test', 'Test headline', defaultVideoConfig);
    const prompt2 = generateHeroVideoPrompt('Test', 'Test headline', defaultVideoConfig);

    expect(prompt1).toBe(prompt2);
  });

  it('should generate different prompts for different inputs', () => {
    const prompt1 = generateHeroImagePrompt('Page A', 'Headline A', defaultImageConfig);
    const prompt2 = generateHeroImagePrompt('Page B', 'Headline B', defaultImageConfig);

    expect(prompt1).not.toBe(prompt2);
  });
});
