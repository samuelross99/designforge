/**
 * Site Improvement Plan Schema Tests
 */

import { describe, it, expect } from 'vitest';
import {
  RouteTypeSchema,
  RouteSourceSchema,
  RouteEntrySchema,
  RouteInventorySchema,
  SitemapPageSchema,
  SitemapSchema,
  ContentBlockTypeSchema,
  ContentBlockSchema,
  CTASpecSchema,
  SEORequirementsSchema,
  PageSpecSchema,
  AssetTypeSchema,
  AssetModelHintSchema,
  ImageDimensionsSchema,
  AssetSpecSchema,
  SiteImprovementPlanSchema,
  validateNoApiKeys,
  validateAssetSpec,
  validateSiteImprovementPlan,
  createRouteEntry,
  createSitemapPage,
  createContentBlock,
  createCTASpec,
  createAssetSpec,
  type RouteType,
  type AssetSpec,
} from '../../lib/types/site-plan';

describe('Route Inventory Types', () => {
  describe('RouteTypeSchema', () => {
    it('should accept valid route types', () => {
      const validTypes = ['landing', 'content', 'listing', 'detail', 'form', 'utility', 'api', 'static'];
      for (const type of validTypes) {
        expect(() => RouteTypeSchema.parse(type)).not.toThrow();
      }
    });

    it('should reject invalid route types', () => {
      expect(() => RouteTypeSchema.parse('invalid')).toThrow();
    });
  });

  describe('RouteSourceSchema', () => {
    it('should accept valid route sources', () => {
      const validSources = ['filesystem', 'config', 'sitemap', 'manual'];
      for (const source of validSources) {
        expect(() => RouteSourceSchema.parse(source)).not.toThrow();
      }
    });
  });

  describe('RouteEntrySchema', () => {
    it('should parse valid route entry', () => {
      const entry = RouteEntrySchema.parse({
        path: '/about',
        type: 'content',
        source: 'filesystem',
      });

      expect(entry.path).toBe('/about');
      expect(entry.type).toBe('content');
      expect(entry.isDynamic).toBe(false);
    });

    it('should parse route entry with all fields', () => {
      const entry = RouteEntrySchema.parse({
        path: '/blog/[slug]',
        name: 'Blog Post',
        type: 'detail',
        source: 'filesystem',
        filePath: 'app/blog/[slug]/page.tsx',
        isDynamic: true,
        params: ['slug'],
        seoHints: {
          title: 'Blog | My Site',
          description: 'Read our latest blog posts',
        },
      });

      expect(entry.isDynamic).toBe(true);
      expect(entry.params).toEqual(['slug']);
    });

    it('should reject empty path', () => {
      expect(() =>
        RouteEntrySchema.parse({
          path: '',
          type: 'landing',
          source: 'config',
        })
      ).toThrow();
    });
  });

  describe('RouteInventorySchema', () => {
    it('should parse valid inventory', () => {
      const inventory = RouteInventorySchema.parse({
        projectRoot: '/project',
        routes: [
          { path: '/', type: 'landing', source: 'filesystem' },
          { path: '/about', type: 'content', source: 'filesystem' },
        ],
        generatedAt: new Date().toISOString(),
        sources: ['filesystem'],
      });

      expect(inventory.routes).toHaveLength(2);
      expect(inventory.schemaVersion).toBe(1);
    });
  });
});

describe('Sitemap Types', () => {
  describe('SitemapPageSchema', () => {
    it('should parse valid sitemap page', () => {
      const page = SitemapPageSchema.parse({
        path: '/',
        title: 'Home',
        parentPath: null,
        type: 'landing',
      });

      expect(page.path).toBe('/');
      expect(page.inMainNav).toBe(false);
      expect(page.priority).toBe(0.5);
    });

    it('should parse page with all options', () => {
      const page = SitemapPageSchema.parse({
        path: '/about',
        title: 'About Us',
        description: 'Learn about our company',
        parentPath: '/',
        order: 1,
        inMainNav: true,
        inFooter: true,
        type: 'content',
        priority: 0.8,
        changeFrequency: 'monthly',
      });

      expect(page.inMainNav).toBe(true);
      expect(page.changeFrequency).toBe('monthly');
    });
  });

  describe('SitemapSchema', () => {
    it('should parse current sitemap', () => {
      const sitemap = SitemapSchema.parse({
        type: 'current',
        pages: [
          { path: '/', title: 'Home', parentPath: null, type: 'landing' },
        ],
        generatedAt: new Date().toISOString(),
      });

      expect(sitemap.type).toBe('current');
      expect(sitemap.schemaVersion).toBe(1);
    });

    it('should parse proposed sitemap with rationale', () => {
      const sitemap = SitemapSchema.parse({
        type: 'proposed',
        baseUrl: 'https://example.com',
        pages: [
          { path: '/', title: 'Home', parentPath: null, type: 'landing' },
          { path: '/pricing', title: 'Pricing', parentPath: '/', type: 'content' },
        ],
        generatedAt: new Date().toISOString(),
        rationale: 'Added pricing page based on audit findings',
      });

      expect(sitemap.type).toBe('proposed');
      expect(sitemap.rationale).toBeDefined();
    });
  });
});

describe('Page Spec Types', () => {
  describe('ContentBlockSchema', () => {
    it('should parse valid content block', () => {
      const block = ContentBlockSchema.parse({
        id: 'hero-1',
        type: 'hero',
        order: 0,
      });

      expect(block.id).toBe('hero-1');
      expect(block.required).toBe(true);
    });

    it('should accept all content block types', () => {
      const types = [
        'hero', 'features', 'testimonials', 'pricing', 'cta', 'faq',
        'contact', 'text', 'media', 'stats', 'team', 'timeline',
        'comparison', 'custom',
      ];

      for (const type of types) {
        expect(() =>
          ContentBlockSchema.parse({ id: `block-${type}`, type, order: 0 })
        ).not.toThrow();
      }
    });
  });

  describe('CTASpecSchema', () => {
    it('should parse valid CTA', () => {
      const cta = CTASpecSchema.parse({
        id: 'cta-1',
        text: 'Get Started',
        target: '/signup',
        priority: 'primary',
      });

      expect(cta.text).toBe('Get Started');
      expect(cta.priority).toBe('primary');
    });
  });

  describe('SEORequirementsSchema', () => {
    it('should parse SEO requirements', () => {
      const seo = SEORequirementsSchema.parse({
        titleTemplate: '{page} | My Site',
        description: 'Welcome to my site',
        keywords: ['keyword1', 'keyword2'],
      });

      expect(seo.titleTemplate).toBe('{page} | My Site');
    });
  });

  describe('PageSpecSchema', () => {
    it('should parse valid page spec', () => {
      const spec = PageSpecSchema.parse({
        path: '/',
        title: 'Home',
        purpose: 'Landing page to convert visitors',
        type: 'landing',
        sections: [
          { id: 'hero', type: 'hero', order: 0 },
          { id: 'features', type: 'features', order: 1 },
        ],
        primaryCTA: {
          id: 'cta-1',
          text: 'Get Started',
          target: '/signup',
          priority: 'primary',
        },
        seo: {
          titleTemplate: 'Home | My Site',
          description: 'Welcome to my site',
        },
      });

      expect(spec.sections).toHaveLength(2);
      expect(spec.primaryCTA.text).toBe('Get Started');
    });
  });
});

describe('Asset Spec Types', () => {
  describe('AssetTypeSchema', () => {
    it('should accept valid asset types', () => {
      const types = ['image', 'illustration', 'icon', 'video', 'animation', 'document'];
      for (const type of types) {
        expect(() => AssetTypeSchema.parse(type)).not.toThrow();
      }
    });
  });

  describe('AssetModelHintSchema', () => {
    it('should accept valid model hints', () => {
      const hints = ['gemini-imagen', 'gemini-veo', 'manual', 'stock', 'existing'];
      for (const hint of hints) {
        expect(() => AssetModelHintSchema.parse(hint)).not.toThrow();
      }
    });
  });

  describe('ImageDimensionsSchema', () => {
    it('should parse dimensions', () => {
      const dims = ImageDimensionsSchema.parse({
        width: 1920,
        height: 1080,
        aspectRatio: '16:9',
      });

      expect(dims.width).toBe(1920);
      expect(dims.aspectRatio).toBe('16:9');
    });
  });

  describe('AssetSpecSchema', () => {
    it('should parse valid asset spec', () => {
      const spec = AssetSpecSchema.parse({
        id: 'hero-image',
        type: 'image',
        name: 'Hero Background',
        description: 'A professional hero image showing the product',
        altText: 'Product showcase with modern design',
        usedOnPages: ['/'],
        modelHint: 'manual',
      });

      expect(spec.id).toBe('hero-image');
      expect(spec.priority).toBe('medium');
    });

    it('should parse asset spec with generation prompt', () => {
      const spec = AssetSpecSchema.parse({
        id: 'hero-image',
        type: 'image',
        name: 'Hero Background',
        description: 'A professional hero image',
        generationPrompt: 'Create a modern tech workspace with soft lighting, 16:9 aspect ratio',
        modelHint: 'gemini-imagen',
        altText: 'Modern tech workspace',
        usedOnPages: ['/'],
        dimensions: { width: 1920, height: 1080, aspectRatio: '16:9' },
        styleGuidance: 'Minimalist, professional, cool tones',
        priority: 'high',
      });

      expect(spec.generationPrompt).toBeDefined();
      expect(spec.modelHint).toBe('gemini-imagen');
    });
  });
});

describe('Validation Helpers', () => {
  describe('validateNoApiKeys', () => {
    it('should pass for safe objects', () => {
      expect(validateNoApiKeys({ name: 'test', value: 123 })).toBe(true);
      expect(validateNoApiKeys('just a string')).toBe(true);
      expect(validateNoApiKeys([1, 2, 3])).toBe(true);
    });

    it('should reject objects with api_key field', () => {
      expect(validateNoApiKeys({ api_key: 'secret' })).toBe(false);
      expect(validateNoApiKeys({ apiKey: 'secret' })).toBe(false);
      expect(validateNoApiKeys({ API_KEY: 'secret' })).toBe(false);
    });

    it('should reject objects with secret_key field', () => {
      expect(validateNoApiKeys({ secret_key: 'secret' })).toBe(false);
      expect(validateNoApiKeys({ secretKey: 'secret' })).toBe(false);
    });

    it('should reject objects with access_token field', () => {
      expect(validateNoApiKeys({ access_token: 'token' })).toBe(false);
      expect(validateNoApiKeys({ accessToken: 'token' })).toBe(false);
    });

    it('should reject objects with auth_token field', () => {
      expect(validateNoApiKeys({ auth_token: 'token' })).toBe(false);
      expect(validateNoApiKeys({ authToken: 'token' })).toBe(false);
    });

    it('should reject nested forbidden fields', () => {
      expect(validateNoApiKeys({ config: { api_key: 'secret' } })).toBe(false);
      expect(validateNoApiKeys({ items: [{ secret_key: 'x' }] })).toBe(false);
    });

    it('should pass for null and undefined', () => {
      expect(validateNoApiKeys(null)).toBe(true);
      expect(validateNoApiKeys(undefined)).toBe(true);
    });
  });

  describe('validateAssetSpec', () => {
    it('should validate valid asset spec', () => {
      const spec = validateAssetSpec({
        id: 'test-asset',
        type: 'image',
        name: 'Test Asset',
        description: 'A test asset',
        altText: 'Test image',
        usedOnPages: ['/'],
        modelHint: 'manual',
      });

      expect(spec.id).toBe('test-asset');
    });

    it('should reject asset spec with api key in description', () => {
      // Note: Zod strips unknown fields, so we test with a valid field that contains forbidden patterns
      expect(() =>
        validateAssetSpec({
          id: 'test-asset',
          type: 'image',
          name: 'Test Asset',
          description: 'Store the api_key here for later use',
          altText: 'Test image',
          usedOnPages: ['/'],
        })
      ).toThrow(/forbidden patterns/i);
    });
  });

  describe('validateSiteImprovementPlan', () => {
    const validPlan = {
      id: 'plan-1',
      title: 'Site Improvement Plan',
      description: 'Improve the website',
      routeInventory: {
        projectRoot: '/project',
        routes: [{ path: '/', type: 'landing', source: 'filesystem' }],
        generatedAt: new Date().toISOString(),
        sources: ['filesystem'],
      },
      currentSitemap: {
        type: 'current',
        pages: [{ path: '/', title: 'Home', parentPath: null, type: 'landing' }],
        generatedAt: new Date().toISOString(),
      },
      proposedSitemap: {
        type: 'proposed',
        pages: [{ path: '/', title: 'Home', parentPath: null, type: 'landing' }],
        generatedAt: new Date().toISOString(),
      },
      pageSpecs: [
        {
          path: '/',
          title: 'Home',
          purpose: 'Landing page',
          type: 'landing',
          sections: [{ id: 'hero', type: 'hero', order: 0 }],
          primaryCTA: { id: 'cta', text: 'Start', target: '/signup', priority: 'primary' },
          seo: { titleTemplate: 'Home', description: 'Welcome' },
        },
      ],
      assetSpecs: [
        {
          id: 'hero-img',
          type: 'image',
          name: 'Hero',
          description: 'Hero image',
          altText: 'Hero',
          usedOnPages: ['/'],
          modelHint: 'manual',
        },
      ],
      rationale: 'Improve user experience',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      geminiPolicy: 'prompts-only',
    };

    it('should validate valid plan', () => {
      const plan = validateSiteImprovementPlan(validPlan);
      expect(plan.id).toBe('plan-1');
    });

    it('should reject plan with wrong geminiPolicy', () => {
      expect(() =>
        validateSiteImprovementPlan({
          ...validPlan,
          geminiPolicy: 'any-other-value',
        })
      ).toThrow();
    });

    it('should reject plan with api key patterns in asset description', () => {
      // Note: Zod strips unknown fields, so we test with a valid field that contains forbidden patterns
      expect(() =>
        validateSiteImprovementPlan({
          ...validPlan,
          assetSpecs: [
            {
              ...validPlan.assetSpecs[0],
              description: 'Store the gemini_key here for later API calls',
            },
          ],
        })
      ).toThrow(/patterns.*api key|api key.*patterns/i);
    });
  });
});

describe('Factory Functions', () => {
  describe('createRouteEntry', () => {
    it('should create route entry with defaults', () => {
      const entry = createRouteEntry('/about', 'content', 'filesystem');
      expect(entry.path).toBe('/about');
      expect(entry.type).toBe('content');
      expect(entry.isDynamic).toBe(false);
    });

    it('should create route entry with options', () => {
      const entry = createRouteEntry('/blog/[slug]', 'detail', 'filesystem', {
        isDynamic: true,
        params: ['slug'],
      });
      expect(entry.isDynamic).toBe(true);
      expect(entry.params).toEqual(['slug']);
    });
  });

  describe('createSitemapPage', () => {
    it('should create sitemap page with defaults', () => {
      const page = createSitemapPage('/', 'Home', 'landing');
      expect(page.path).toBe('/');
      expect(page.parentPath).toBeNull();
      expect(page.inMainNav).toBe(false);
    });

    it('should create sitemap page with options', () => {
      const page = createSitemapPage('/about', 'About', 'content', {
        parentPath: '/',
        inMainNav: true,
      });
      expect(page.parentPath).toBe('/');
      expect(page.inMainNav).toBe(true);
    });
  });

  describe('createContentBlock', () => {
    it('should create content block', () => {
      const block = createContentBlock('hero-1', 'hero', 0);
      expect(block.id).toBe('hero-1');
      expect(block.type).toBe('hero');
      expect(block.order).toBe(0);
    });

    it('should create content block with options', () => {
      const block = createContentBlock('features-1', 'features', 1, {
        heading: 'Our Features',
        required: false,
      });
      expect(block.heading).toBe('Our Features');
      expect(block.required).toBe(false);
    });
  });

  describe('createCTASpec', () => {
    it('should create CTA spec', () => {
      const cta = createCTASpec('cta-1', 'Get Started', '/signup', 'primary');
      expect(cta.id).toBe('cta-1');
      expect(cta.text).toBe('Get Started');
      expect(cta.priority).toBe('primary');
    });
  });

  describe('createAssetSpec', () => {
    it('should create asset spec with safe defaults', () => {
      const spec = createAssetSpec(
        'hero-image',
        'image',
        'Hero Image',
        'A hero image for the landing page',
        'Modern workspace with laptop',
        ['/']
      );

      expect(spec.id).toBe('hero-image');
      expect(spec.modelHint).toBe('manual'); // Safe default
    });

    it('should create asset spec with options', () => {
      const spec = createAssetSpec(
        'hero-image',
        'image',
        'Hero Image',
        'A hero image',
        'Modern workspace',
        ['/'],
        {
          generationPrompt: 'Create a modern workspace image',
          modelHint: 'gemini-imagen',
          priority: 'high',
        }
      );

      expect(spec.generationPrompt).toBeDefined();
      expect(spec.modelHint).toBe('gemini-imagen');
      expect(spec.priority).toBe('high');
    });

    it('should reject asset spec with api key in options', () => {
      // Note: Zod strips unknown fields, so we test with a valid field that contains forbidden patterns
      expect(() =>
        createAssetSpec(
          'hero-image',
          'image',
          'Hero Image',
          'Configure the api_key for generation',  // Forbidden pattern in description
          'Alt text',
          ['/']
        )
      ).toThrow();
    });
  });
});

describe('Policy Enforcement', () => {
  it('SiteImprovementPlanSchema requires prompts-only policy', () => {
    const basePlan = {
      id: 'plan-1',
      title: 'Test Plan',
      description: 'Test',
      routeInventory: {
        projectRoot: '/',
        routes: [],
        generatedAt: new Date().toISOString(),
        sources: [],
      },
      currentSitemap: {
        type: 'current' as const,
        pages: [],
        generatedAt: new Date().toISOString(),
      },
      proposedSitemap: {
        type: 'proposed' as const,
        pages: [],
        generatedAt: new Date().toISOString(),
      },
      pageSpecs: [],
      assetSpecs: [],
      rationale: 'Test',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Should fail without geminiPolicy
    expect(() => SiteImprovementPlanSchema.parse(basePlan)).toThrow();

    // Should fail with wrong geminiPolicy
    expect(() =>
      SiteImprovementPlanSchema.parse({ ...basePlan, geminiPolicy: 'anything-else' })
    ).toThrow();

    // Should pass with correct geminiPolicy
    expect(() =>
      SiteImprovementPlanSchema.parse({ ...basePlan, geminiPolicy: 'prompts-only' })
    ).not.toThrow();
  });

  it('AssetSpec generationPrompt must be string only', () => {
    // generationPrompt as string should work
    const validSpec = AssetSpecSchema.parse({
      id: 'test',
      type: 'image',
      name: 'Test',
      description: 'Test',
      generationPrompt: 'A simple text prompt',
      altText: 'Test',
      usedOnPages: ['/'],
    });
    expect(typeof validSpec.generationPrompt).toBe('string');

    // generationPrompt as object should fail (Zod will reject)
    expect(() =>
      AssetSpecSchema.parse({
        id: 'test',
        type: 'image',
        name: 'Test',
        description: 'Test',
        generationPrompt: { api_call: 'gemini.generate()' },
        altText: 'Test',
        usedOnPages: ['/'],
      })
    ).toThrow();
  });
});
