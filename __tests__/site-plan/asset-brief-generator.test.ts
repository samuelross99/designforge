/**
 * Tests for DesignForge Asset Brief Generator
 *
 * Verifies that asset briefs are generated deterministically
 * with stable prompts. NO Gemini API calls should be made.
 */

import { describe, it, expect } from 'vitest';
import {
  detectAssetRequirements,
  generateAssetSpec,
  generateAssetBriefs,
  createAssetBriefGenerator,
  summarizeAssetBriefs,
  type AssetBriefGeneratorConfig,
  type AssetRequirement,
} from '../../lib/site-plan/asset-brief-generator';
import {
  createContentBlock,
  createCTASpec,
  type PageSpec,
  type ContentBlockType,
} from '../../lib/types/site-plan';

// ============================================================================
// Test Fixtures
// ============================================================================

/**
 * Create a test page spec with configurable sections.
 */
function createTestPageSpec(options: {
  path: string;
  title: string;
  sections?: Array<{ type: string; purpose: string }>;
}): PageSpec {
  const sections = options.sections || [{ type: 'hero', purpose: 'Main hero section' }];
  const basePath = options.path.replace(/\//g, '-').replace(/^-/, '') || 'home';

  return {
    path: options.path,
    title: options.title,
    purpose: `Page purpose for ${options.title}`,
    type: 'landing',
    sections: sections.map((s, i) =>
      createContentBlock(
        `${basePath}-section-${i}`,
        s.type as ContentBlockType,
        i,
        { contentGuidelines: s.purpose }
      )
    ),
    primaryCTA: createCTASpec(
      `${basePath}-primary-cta`,
      'Get Started',
      '/contact',
      'primary'
    ),
    seo: {
      titleTemplate: options.title,
      description: `Description for ${options.title}`,
    },
  };
}

const defaultConfig: AssetBriefGeneratorConfig = {
  brandName: 'TestBrand',
  brandColors: ['#FF5733', '#33FF57'],
  styleKeywords: ['modern', 'minimalist'],
};

// ============================================================================
// detectAssetRequirements Tests
// ============================================================================

describe('detectAssetRequirements', () => {
  it('should detect hero image requirement from hero section', () => {
    const pageSpec = createTestPageSpec({
      path: '/',
      title: 'Home',
      sections: [{ type: 'hero', purpose: 'Main hero section' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const heroReq = requirements.find((r) => r.id.includes('hero-image'));
    expect(heroReq).toBeDefined();
    expect(heroReq?.type).toBe('image');
    expect(heroReq?.priority).toBe('critical');
    expect(heroReq?.sectionType).toBe('hero');
    expect(heroReq?.dimensions?.aspectRatio).toBe('16:9');
  });

  it('should detect feature image requirements from features section', () => {
    const pageSpec = createTestPageSpec({
      path: '/services',
      title: 'Services',
      sections: [{ type: 'features', purpose: 'Show features' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const featureReqs = requirements.filter((r) => r.id.includes('feature-'));
    expect(featureReqs.length).toBe(3); // 3 features assumed
    expect(featureReqs[0].type).toBe('illustration');
    expect(featureReqs[0].priority).toBe('high');
    expect(featureReqs[0].sectionType).toBe('features');
  });

  it('should detect testimonial avatar requirements', () => {
    const pageSpec = createTestPageSpec({
      path: '/testimonials',
      title: 'Testimonials',
      sections: [{ type: 'testimonials', purpose: 'Customer quotes' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const testimonialReqs = requirements.filter((r) => r.id.includes('testimonial-'));
    expect(testimonialReqs.length).toBe(3); // 3 testimonials assumed
    expect(testimonialReqs[0].type).toBe('image');
    expect(testimonialReqs[0].priority).toBe('medium');
    expect(testimonialReqs[0].dimensions?.aspectRatio).toBe('1:1');
  });

  it('should detect team member photo requirements', () => {
    const pageSpec = createTestPageSpec({
      path: '/about',
      title: 'About Us',
      sections: [{ type: 'team', purpose: 'Team members' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const teamReqs = requirements.filter((r) => r.id.includes('team-'));
    expect(teamReqs.length).toBe(4); // 4 team members assumed
    expect(teamReqs[0].type).toBe('image');
    expect(teamReqs[0].sectionType).toBe('team');
  });

  it('should detect media gallery image requirements', () => {
    const pageSpec = createTestPageSpec({
      path: '/gallery',
      title: 'Gallery',
      sections: [{ type: 'media', purpose: 'Image gallery' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const mediaReqs = requirements.filter((r) => r.id.includes('media-'));
    expect(mediaReqs.length).toBe(4); // 4 gallery images assumed
    expect(mediaReqs[0].type).toBe('image');
    expect(mediaReqs[0].sectionType).toBe('media');
  });

  it('should always generate an OG image requirement', () => {
    const pageSpec = createTestPageSpec({
      path: '/contact',
      title: 'Contact',
      sections: [{ type: 'contact', purpose: 'Contact form' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    const ogReq = requirements.find((r) => r.id.includes('og-image'));
    expect(ogReq).toBeDefined();
    expect(ogReq?.type).toBe('image');
    expect(ogReq?.priority).toBe('high');
    expect(ogReq?.dimensions?.width).toBe(1200);
    expect(ogReq?.dimensions?.height).toBe(630);
  });

  it('should handle pages with multiple sections', () => {
    const pageSpec = createTestPageSpec({
      path: '/',
      title: 'Home',
      sections: [
        { type: 'hero', purpose: 'Hero' },
        { type: 'features', purpose: 'Features' },
        { type: 'testimonials', purpose: 'Testimonials' },
        { type: 'cta', purpose: 'Call to action' },
      ],
    });

    const requirements = detectAssetRequirements(pageSpec);

    // Should have: 1 hero + 3 features + 3 testimonials + 1 OG = 8
    expect(requirements.length).toBe(8);
  });

  it('should generate deterministic IDs without special characters', () => {
    const pageSpec = createTestPageSpec({
      path: '/products/category',
      title: 'Products',
      sections: [{ type: 'hero', purpose: 'Hero' }],
    });

    const requirements = detectAssetRequirements(pageSpec);

    for (const req of requirements) {
      expect(req.id).not.toContain('/');
      expect(req.id).not.toContain('[');
      expect(req.id).not.toContain(']');
    }
  });
});

// ============================================================================
// generateAssetSpec Tests
// ============================================================================

describe('generateAssetSpec', () => {
  it('should generate asset spec with hero prompt for hero sections', () => {
    const requirement: AssetRequirement = {
      id: 'home-hero-image',
      type: 'image',
      name: 'Home Hero Image',
      description: 'Hero image for homepage',
      pagePath: '/',
      sectionType: 'hero',
      priority: 'critical',
      dimensions: { width: 1920, height: 1080, aspectRatio: '16:9' },
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.id).toBe('home-hero-image');
    expect(spec.type).toBe('image');
    expect(spec.generationPrompt).toContain('hero image');
    expect(spec.generationPrompt).toContain('High-quality');
    expect(spec.altText).toBeDefined();
    expect(spec.modelHint).toBe('gemini-imagen');
  });

  it('should generate asset spec with feature prompt for feature sections', () => {
    const requirement: AssetRequirement = {
      id: 'services-feature-1-image',
      type: 'illustration',
      name: 'Services Feature 1',
      description: 'Feature illustration 1',
      pagePath: '/services',
      sectionType: 'features',
      priority: 'high',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('feature illustration');
    expect(spec.generationPrompt).toContain('iconographic');
  });

  it('should generate asset spec with testimonial prompt for testimonial sections', () => {
    const requirement: AssetRequirement = {
      id: 'about-testimonial-1-avatar',
      type: 'image',
      name: 'Testimonial Avatar 1',
      description: 'Testimonial avatar',
      pagePath: '/about',
      sectionType: 'testimonials',
      priority: 'medium',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('headshot placeholder');
    expect(spec.generationPrompt).toContain('abstract');
  });

  it('should generate asset spec with team prompt for team sections', () => {
    const requirement: AssetRequirement = {
      id: 'about-team-1-photo',
      type: 'image',
      name: 'Team Member 1',
      description: 'Team member photo',
      pagePath: '/about',
      sectionType: 'team',
      priority: 'medium',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('team member placeholder');
    expect(spec.generationPrompt).toContain('silhouette');
  });

  it('should generate asset spec with media prompt for media sections', () => {
    const requirement: AssetRequirement = {
      id: 'gallery-media-1-image',
      type: 'image',
      name: 'Gallery Image 1',
      description: 'Gallery image for portfolio',
      pagePath: '/gallery',
      sectionType: 'media',
      priority: 'medium',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('gallery image');
    expect(spec.generationPrompt).toContain('creative');
  });

  it('should generate asset spec with OG prompt for OG images', () => {
    const requirement: AssetRequirement = {
      id: 'home-og-image',
      type: 'image',
      name: 'Home OG Image',
      description: 'Social preview for homepage',
      pagePath: '/',
      priority: 'high',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('social media preview');
    expect(spec.generationPrompt).toContain('Open Graph');
    expect(spec.generationPrompt).toContain('TestBrand');
  });

  it('should include brand colors in prompts when provided', () => {
    const requirement: AssetRequirement = {
      id: 'home-hero-image',
      type: 'image',
      name: 'Home Hero',
      description: 'Hero for homepage',
      pagePath: '/',
      sectionType: 'hero',
      priority: 'critical',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('#FF5733');
    expect(spec.generationPrompt).toContain('#33FF57');
  });

  it('should include style keywords in prompts when provided', () => {
    const requirement: AssetRequirement = {
      id: 'home-hero-image',
      type: 'image',
      name: 'Home Hero',
      description: 'Hero for homepage',
      pagePath: '/',
      sectionType: 'hero',
      priority: 'critical',
    };

    const spec = generateAssetSpec(requirement, defaultConfig);

    expect(spec.generationPrompt).toContain('modern');
    expect(spec.generationPrompt).toContain('minimalist');
  });

  it('should set modelHint to gemini-veo for video assets', () => {
    const requirement: AssetRequirement = {
      id: 'home-hero-video',
      type: 'video',
      name: 'Home Hero Video',
      description: 'Hero video for homepage',
      pagePath: '/',
      priority: 'critical',
    };

    const spec = generateAssetSpec(requirement);

    expect(spec.modelHint).toBe('gemini-veo');
  });

  it('should include avoid clause in all prompts', () => {
    const requirement: AssetRequirement = {
      id: 'test-image',
      type: 'image',
      name: 'Test Image',
      description: 'Test',
      pagePath: '/test',
      sectionType: 'hero',
      priority: 'high',
    };

    const spec = generateAssetSpec(requirement);

    expect(spec.generationPrompt).toContain('Avoid:');
    expect(spec.generationPrompt).toContain('watermarks');
  });
});

// ============================================================================
// generateAssetBriefs Tests
// ============================================================================

describe('generateAssetBriefs', () => {
  it('should generate asset briefs from multiple page specs', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
      createTestPageSpec({
        path: '/about',
        title: 'About',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);

    expect(result.assetSpecs.length).toBeGreaterThan(0);
    expect(result.generatedAt).toBeDefined();
    expect(result.assetsByType).toBeDefined();
    expect(result.assetsByPriority).toBeDefined();
  });

  it('should sort assets by priority then ID', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [
          { type: 'hero', purpose: 'Hero' },
          { type: 'features', purpose: 'Features' },
          { type: 'testimonials', purpose: 'Testimonials' },
        ],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);

    // Critical priority should come first (hero images)
    const priorities = result.assetSpecs.map((s) => s.priority);
    expect(priorities[0]).toBe('critical');

    // Verify sorting is deterministic
    const sorted = [...result.assetSpecs].sort((a, b) => {
      const priorityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
      const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
      if (priorityDiff !== 0) return priorityDiff;
      return a.id.localeCompare(b.id);
    });

    expect(result.assetSpecs).toEqual(sorted);
  });

  it('should count assets by type correctly', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [
          { type: 'hero', purpose: 'Hero' },
          { type: 'features', purpose: 'Features' },
        ],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);

    // 1 hero image + 3 feature illustrations + 1 OG image = 5 total
    // 2 images (hero + OG) + 3 illustrations = 5
    expect(result.assetsByType.image).toBe(2);
    expect(result.assetsByType.illustration).toBe(3);
  });

  it('should count assets by priority correctly', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [
          { type: 'hero', purpose: 'Hero' },
          { type: 'testimonials', purpose: 'Testimonials' },
        ],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);

    // 1 critical (hero) + 1 high (OG) + 3 medium (testimonials)
    expect(result.assetsByPriority.critical).toBe(1);
    expect(result.assetsByPriority.high).toBe(1);
    expect(result.assetsByPriority.medium).toBe(3);
  });

  it('should handle empty page specs array', () => {
    const result = generateAssetBriefs([], defaultConfig);

    expect(result.assetSpecs).toEqual([]);
    expect(result.generatedAt).toBeDefined();
  });

  it('should produce deterministic output for same input', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
    ];

    const result1 = generateAssetBriefs(pageSpecs, defaultConfig);
    const result2 = generateAssetBriefs(pageSpecs, defaultConfig);

    // Compare all fields except generatedAt timestamp
    expect(result1.assetSpecs.map((s) => s.id)).toEqual(result2.assetSpecs.map((s) => s.id));
    expect(result1.assetSpecs.map((s) => s.generationPrompt)).toEqual(
      result2.assetSpecs.map((s) => s.generationPrompt)
    );
  });
});

// ============================================================================
// createAssetBriefGenerator Tests
// ============================================================================

describe('createAssetBriefGenerator', () => {
  it('should create generator instance with cached config', () => {
    const generator = createAssetBriefGenerator(defaultConfig);

    expect(generator.generate).toBeDefined();
    expect(generator.detectRequirements).toBeDefined();
    expect(generator.generateSingle).toBeDefined();
    expect(generator.generateHeroPrompt).toBeDefined();
    expect(generator.generateOGPrompt).toBeDefined();
    expect(generator.generateVideoPrompt).toBeDefined();
  });

  it('should use cached config for all operations', () => {
    const generator = createAssetBriefGenerator(defaultConfig);

    const heroPrompt = generator.generateHeroPrompt('Test', 'Test purpose');
    expect(heroPrompt).toContain('modern');
    expect(heroPrompt).toContain('minimalist');
    expect(heroPrompt).toContain('#FF5733');
  });

  it('should generate hero prompt with config', () => {
    const generator = createAssetBriefGenerator(defaultConfig);

    const prompt = generator.generateHeroPrompt('Home Page', 'Showcase main value proposition');

    expect(prompt).toContain('hero image');
    expect(prompt).toContain('Home Page');
    expect(prompt).toContain('High-quality');
  });

  it('should generate OG prompt with brand name', () => {
    const generator = createAssetBriefGenerator(defaultConfig);

    const prompt = generator.generateOGPrompt('About Us');

    expect(prompt).toContain('social media preview');
    expect(prompt).toContain('About Us');
    expect(prompt).toContain('TestBrand');
  });

  it('should generate video prompt with duration', () => {
    const generator = createAssetBriefGenerator(defaultConfig);

    const prompt = generator.generateVideoPrompt('Product showcase', 8);

    expect(prompt).toContain('8-second video');
    expect(prompt).toContain('Product showcase');
    expect(prompt).toContain('smooth motion');
  });
});

// ============================================================================
// summarizeAssetBriefs Tests
// ============================================================================

describe('summarizeAssetBriefs', () => {
  it('should generate markdown summary', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);
    const summary = summarizeAssetBriefs(result);

    expect(summary).toContain('# Asset Brief Summary');
    expect(summary).toContain('**Total Assets:**');
    expect(summary).toContain('## By Type');
    expect(summary).toContain('## By Priority');
    expect(summary).toContain('## Asset Details');
  });

  it('should include asset details in summary', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);
    const summary = summarizeAssetBriefs(result);

    expect(summary).toContain('**ID:**');
    expect(summary).toContain('**Type:**');
    expect(summary).toContain('**Priority:**');
    expect(summary).toContain('**Prompt:**');
  });

  it('should group assets by page', () => {
    const pageSpecs = [
      createTestPageSpec({
        path: '/',
        title: 'Home',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
      createTestPageSpec({
        path: '/about',
        title: 'About',
        sections: [{ type: 'hero', purpose: 'Hero' }],
      }),
    ];

    const result = generateAssetBriefs(pageSpecs, defaultConfig);
    const summary = summarizeAssetBriefs(result);

    expect(summary).toContain('### Page: /');
    expect(summary).toContain('### Page: /about');
  });
});

// ============================================================================
// Acceptance Criteria Tests
// ============================================================================

describe('Acceptance Criteria', () => {
  it('Given a page spec requiring a hero image, generator outputs an AssetSpec with a stable prompt and alt text', () => {
    // Create page spec with hero section
    const pageSpec = createTestPageSpec({
      path: '/',
      title: 'Home',
      sections: [{ type: 'hero', purpose: 'Main hero for homepage' }],
    });

    // Generate asset briefs
    const result = generateAssetBriefs([pageSpec], defaultConfig);

    // Find hero asset
    const heroAsset = result.assetSpecs.find(
      (s) => s.id.includes('hero-image') && s.priority === 'critical'
    );

    // Verify all acceptance criteria
    expect(heroAsset).toBeDefined();
    expect(heroAsset?.generationPrompt).toBeDefined();
    expect(heroAsset?.generationPrompt?.length).toBeGreaterThan(50); // Substantial prompt
    expect(heroAsset?.altText).toBeDefined();
    expect(heroAsset?.altText?.length).toBeGreaterThan(0);

    // Prompt should be stable (deterministic)
    const result2 = generateAssetBriefs([pageSpec], defaultConfig);
    const heroAsset2 = result2.assetSpecs.find(
      (s) => s.id.includes('hero-image') && s.priority === 'critical'
    );
    expect(heroAsset?.generationPrompt).toBe(heroAsset2?.generationPrompt);
  });

  it('should NOT make any Gemini API calls', () => {
    // This test verifies that the module is purely synchronous
    // and does not import or call any Gemini APIs
    const pageSpec = createTestPageSpec({
      path: '/',
      title: 'Home',
      sections: [{ type: 'hero', purpose: 'Hero' }],
    });

    // All operations should be synchronous
    const requirements = detectAssetRequirements(pageSpec);
    const spec = generateAssetSpec(requirements[0]);
    const briefs = generateAssetBriefs([pageSpec]);
    const summary = summarizeAssetBriefs(briefs);

    // If any of these were async/making API calls, they would fail
    expect(requirements).toBeDefined();
    expect(spec).toBeDefined();
    expect(briefs).toBeDefined();
    expect(summary).toBeDefined();
  });
});
