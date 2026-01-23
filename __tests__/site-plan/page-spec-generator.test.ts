/**
 * Tests for the page spec generator module.
 */

import { describe, it, expect } from 'vitest';
import {
  generatePageSpec,
  generatePageSpecs,
  createPageSpecGenerator,
  summarizePageSpecs,
  type PageSpecGeneratorConfig,
} from '../../lib/site-plan/page-spec-generator';
import {
  Sitemap,
  SitemapPage,
  PageSpecSchema,
  RouteType,
  createSitemapPage,
} from '../../lib/types/site-plan';

// ============================================================================
// Test Fixtures
// ============================================================================

/**
 * Creates a test sitemap page.
 */
function createTestPage(
  path: string,
  title: string,
  type: RouteType,
  options?: Partial<SitemapPage>
): SitemapPage {
  return createSitemapPage(path, title, type, options);
}

/**
 * Creates a test sitemap.
 */
function createTestSitemap(pages: SitemapPage[]): Sitemap {
  return {
    schemaVersion: 1,
    type: 'proposed',
    pages,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Creates a complete test sitemap with various page types.
 */
function createCompleteSitemap(): Sitemap {
  return createTestSitemap([
    createTestPage('/', 'Home', 'landing'),
    createTestPage('/about', 'About Us', 'content'),
    createTestPage('/services', 'Our Services', 'listing'),
    createTestPage('/services/consulting', 'Consulting', 'detail'),
    createTestPage('/contact', 'Contact Us', 'form'),
    createTestPage('/login', 'Login', 'utility'),
    createTestPage('/api/users', 'Users API', 'api'),
  ]);
}

// ============================================================================
// Tests for generatePageSpec
// ============================================================================

describe('generatePageSpec', () => {
  it('should generate spec for landing page', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/');
    expect(spec.title).toBe('Home');
    expect(spec.type).toBe('landing');
    expect(spec.sections.length).toBeGreaterThan(0);
    expect(spec.primaryCTA).toBeDefined();
    expect(spec.seo).toBeDefined();
  });

  it('should generate spec for content page', () => {
    const page = createTestPage('/about', 'About Us', 'content');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/about');
    expect(spec.type).toBe('content');
    expect(spec.sections.some((s) => s.type === 'text')).toBe(true);
  });

  it('should generate spec for listing page', () => {
    const page = createTestPage('/products', 'Products', 'listing');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/products');
    expect(spec.type).toBe('listing');
    expect(spec.sections.some((s) => s.type === 'hero')).toBe(true);
  });

  it('should generate spec for detail page', () => {
    const page = createTestPage('/products/widget', 'Widget', 'detail');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/products/widget');
    expect(spec.type).toBe('detail');
    expect(spec.sections.length).toBeGreaterThan(0);
  });

  it('should generate spec for form page', () => {
    const page = createTestPage('/contact', 'Contact', 'form');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/contact');
    expect(spec.type).toBe('form');
    expect(spec.sections.some((s) => s.type === 'contact')).toBe(true);
  });

  it('should generate spec for utility page', () => {
    const page = createTestPage('/404', 'Not Found', 'utility');
    const spec = generatePageSpec(page);

    expect(spec.path).toBe('/404');
    expect(spec.type).toBe('utility');
  });

  it('should include primary CTA', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.primaryCTA).toBeDefined();
    expect(spec.primaryCTA.id).toBeDefined();
    expect(spec.primaryCTA.text).toBeDefined();
    expect(spec.primaryCTA.target).toBeDefined();
    expect(spec.primaryCTA.priority).toBe('primary');
  });

  it('should include secondary CTA for landing pages', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.secondaryCTAs).toBeDefined();
    expect(spec.secondaryCTAs!.length).toBeGreaterThan(0);
    expect(spec.secondaryCTAs![0].priority).toBe('secondary');
  });

  it('should include SEO requirements', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.seo.titleTemplate).toBeDefined();
    expect(spec.seo.description).toBeDefined();
    expect(spec.seo.canonicalPattern).toBe('/');
  });

  it('should include structured data types', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.seo.structuredDataTypes).toBeDefined();
    expect(spec.seo.structuredDataTypes).toContain('WebPage');
    expect(spec.seo.structuredDataTypes).toContain('Organization');
  });

  it('should use custom site name in SEO', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const config: PageSpecGeneratorConfig = {
      siteName: 'My Awesome Site',
    };
    const spec = generatePageSpec(page, config);

    expect(spec.seo.titleTemplate).toContain('My Awesome Site');
  });

  it('should include brand keywords in SEO', () => {
    const page = createTestPage('/about', 'About', 'content');
    const config: PageSpecGeneratorConfig = {
      brandKeywords: ['innovation', 'quality'],
    };
    const spec = generatePageSpec(page, config);

    expect(spec.seo.keywords).toContain('innovation');
    expect(spec.seo.keywords).toContain('quality');
  });

  it('should generate purpose based on objectives', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.purpose).toBeDefined();
    expect(spec.purpose.length).toBeGreaterThan(0);
  });

  it('should include content requirements', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.contentRequirements).toBeDefined();
    expect(spec.contentRequirements!.length).toBeGreaterThan(0);
  });

  it('should include design notes', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(spec.designNotes).toBeDefined();
    expect(spec.designNotes!.length).toBeGreaterThan(0);
  });

  it('should validate against schema', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    expect(() => PageSpecSchema.parse(spec)).not.toThrow();
  });

  it('should generate unique section IDs', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    const ids = spec.sections.map((s) => s.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it('should generate unique CTA IDs', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    const allCTAs = [spec.primaryCTA, ...(spec.secondaryCTAs || [])];
    const ids = allCTAs.map((c) => c.id);
    const uniqueIds = new Set(ids);
    expect(uniqueIds.size).toBe(ids.length);
  });

  it('should order sections correctly', () => {
    const page = createTestPage('/', 'Home', 'landing');
    const spec = generatePageSpec(page);

    for (let i = 0; i < spec.sections.length; i++) {
      expect(spec.sections[i].order).toBe(i);
    }
  });
});

// ============================================================================
// Tests for generatePageSpecs
// ============================================================================

describe('generatePageSpecs', () => {
  it('should generate specs for all pages', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    // Should skip API pages
    expect(result.pageSpecs.length).toBe(6);
  });

  it('should skip API routes', () => {
    const sitemap = createTestSitemap([
      createTestPage('/api/users', 'Users API', 'api'),
      createTestPage('/api/posts', 'Posts API', 'api'),
      createTestPage('/', 'Home', 'landing'),
    ]);

    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs.length).toBe(1);
    expect(result.pageSpecs[0].path).toBe('/');
  });

  it('should skip static routes', () => {
    const sitemap = createTestSitemap([
      createTestPage('/favicon.ico', 'Favicon', 'static'),
      createTestPage('/', 'Home', 'landing'),
    ]);

    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs.length).toBe(1);
    expect(result.pageSpecs[0].path).toBe('/');
  });

  it('should include generation timestamp', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    expect(result.generatedAt).toBeDefined();
    expect(new Date(result.generatedAt).getTime()).not.toBeNaN();
  });

  it('should calculate total sections', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    const manualTotal = result.pageSpecs.reduce((sum, spec) => sum + spec.sections.length, 0);
    expect(result.totalSections).toBe(manualTotal);
  });

  it('should calculate total CTAs', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    const manualTotal = result.pageSpecs.reduce(
      (sum, spec) => sum + 1 + (spec.secondaryCTAs?.length || 0),
      0
    );
    expect(result.totalCTAs).toBe(manualTotal);
  });

  it('should sort specs by path', () => {
    const sitemap = createTestSitemap([
      createTestPage('/z-page', 'Z Page', 'content'),
      createTestPage('/a-page', 'A Page', 'content'),
      createTestPage('/m-page', 'M Page', 'content'),
    ]);

    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs[0].path).toBe('/a-page');
    expect(result.pageSpecs[1].path).toBe('/m-page');
    expect(result.pageSpecs[2].path).toBe('/z-page');
  });

  it('should produce deterministic output', () => {
    const sitemap = createCompleteSitemap();
    const result1 = generatePageSpecs(sitemap);
    const result2 = generatePageSpecs(sitemap);

    // Compare page paths (excluding timestamps)
    expect(result1.pageSpecs.map((s) => s.path)).toEqual(
      result2.pageSpecs.map((s) => s.path)
    );
    expect(result1.totalSections).toEqual(result2.totalSections);
    expect(result1.totalCTAs).toEqual(result2.totalCTAs);
  });

  it('should apply config to all pages', () => {
    const sitemap = createTestSitemap([
      createTestPage('/', 'Home', 'landing'),
      createTestPage('/about', 'About', 'content'),
    ]);

    const config: PageSpecGeneratorConfig = {
      siteName: 'Test Site',
      brandKeywords: ['brand', 'keyword'],
    };

    const result = generatePageSpecs(sitemap, config);

    // Both pages should have the site name in title
    for (const spec of result.pageSpecs) {
      expect(spec.seo.titleTemplate).toContain('Test Site');
    }
  });

  it('should validate all specs against schema', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    for (const spec of result.pageSpecs) {
      expect(() => PageSpecSchema.parse(spec)).not.toThrow();
    }
  });
});

// ============================================================================
// Tests for createPageSpecGenerator
// ============================================================================

describe('createPageSpecGenerator', () => {
  it('should create generator with cached config', () => {
    const config: PageSpecGeneratorConfig = {
      siteName: 'Cached Site',
    };

    const generator = createPageSpecGenerator(config);
    const sitemap = createTestSitemap([createTestPage('/', 'Home', 'landing')]);

    const result = generator.generate(sitemap);

    expect(result.pageSpecs[0].seo.titleTemplate).toContain('Cached Site');
  });

  it('should expose generateSingle method', () => {
    const generator = createPageSpecGenerator();
    const page = createTestPage('/', 'Home', 'landing');

    const spec = generator.generateSingle(page);

    expect(spec).toBeDefined();
    expect(spec.path).toBe('/');
  });

  it('should expose getSectionTemplate method', () => {
    const generator = createPageSpecGenerator();

    const landingTemplate = generator.getSectionTemplate('landing');

    expect(Array.isArray(landingTemplate)).toBe(true);
    expect(landingTemplate.length).toBeGreaterThan(0);
  });

  it('should allow custom section templates', () => {
    const config: PageSpecGeneratorConfig = {
      sectionTemplates: {
        landing: ['hero', 'features'],
      },
    };

    const generator = createPageSpecGenerator(config);
    const template = generator.getSectionTemplate('landing');

    expect(template).toEqual(['hero', 'features']);
  });

  it('should expose getAllSectionTemplates method', () => {
    const generator = createPageSpecGenerator();

    const templates = generator.getAllSectionTemplates();

    expect(templates.landing).toBeDefined();
    expect(templates.content).toBeDefined();
    expect(templates.listing).toBeDefined();
  });
});

// ============================================================================
// Tests for summarizePageSpecs
// ============================================================================

describe('summarizePageSpecs', () => {
  it('should generate markdown summary', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    const summary = summarizePageSpecs(result);

    expect(summary).toContain('# Page Specifications Summary');
    expect(summary).toContain('**Total Pages:**');
    expect(summary).toContain('**Total Sections:**');
    expect(summary).toContain('**Total CTAs:**');
  });

  it('should include page details', () => {
    const sitemap = createTestSitemap([
      createTestPage('/', 'Home', 'landing'),
    ]);
    const result = generatePageSpecs(sitemap);

    const summary = summarizePageSpecs(result);

    expect(summary).toContain('## Home (/)');
    expect(summary).toContain('**Type:** landing');
    expect(summary).toContain('### Sections');
    expect(summary).toContain('### CTAs');
    expect(summary).toContain('### SEO');
  });

  it('should include CTA details', () => {
    const sitemap = createTestSitemap([
      createTestPage('/', 'Home', 'landing'),
    ]);
    const result = generatePageSpecs(sitemap);

    const summary = summarizePageSpecs(result);

    expect(summary).toContain('**Primary:**');
    expect(summary).toContain('**Secondary:**');
  });

  it('should include SEO details', () => {
    const sitemap = createTestSitemap([
      createTestPage('/', 'Home', 'landing'),
    ]);
    const result = generatePageSpecs(sitemap);

    const summary = summarizePageSpecs(result);

    expect(summary).toContain('**Title:**');
    expect(summary).toContain('**Description:**');
    expect(summary).toContain('**Structured Data:**');
  });

  it('should handle multiple pages', () => {
    const sitemap = createCompleteSitemap();
    const result = generatePageSpecs(sitemap);

    const summary = summarizePageSpecs(result);

    // Should have headings for each non-API page
    expect(summary).toContain('## Home (/)');
    expect(summary).toContain('## About Us (/about)');
    expect(summary).toContain('## Our Services (/services)');
    expect(summary).toContain('## Contact Us (/contact)');
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe('page-spec-generator integration', () => {
  it('should handle empty sitemap', () => {
    const sitemap = createTestSitemap([]);
    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs).toHaveLength(0);
    expect(result.totalSections).toBe(0);
    expect(result.totalCTAs).toBe(0);
  });

  it('should handle sitemap with only API routes', () => {
    const sitemap = createTestSitemap([
      createTestPage('/api/users', 'Users', 'api'),
      createTestPage('/api/posts', 'Posts', 'api'),
    ]);

    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs).toHaveLength(0);
  });

  it('should handle pages with special characters in path', () => {
    const sitemap = createTestSitemap([
      createTestPage('/products/[id]', 'Product Detail', 'detail'),
      createTestPage('/users/[...slug]', 'User Page', 'detail'),
    ]);

    const result = generatePageSpecs(sitemap);

    expect(result.pageSpecs).toHaveLength(2);
    // IDs should be valid (no invalid characters)
    for (const spec of result.pageSpecs) {
      expect(spec.primaryCTA.id).not.toContain('/');
      expect(spec.primaryCTA.id).not.toContain('[');
      expect(spec.primaryCTA.id).not.toContain(']');
    }
  });

  it('should generate complete specs for all route types', () => {
    const routeTypes: RouteType[] = ['landing', 'content', 'listing', 'detail', 'form', 'utility'];

    for (const type of routeTypes) {
      const page = createTestPage(`/${type}`, type.charAt(0).toUpperCase() + type.slice(1), type);
      const spec = generatePageSpec(page);

      expect(spec.sections.length).toBeGreaterThan(0);
      expect(spec.primaryCTA).toBeDefined();
      expect(spec.seo).toBeDefined();
      expect(() => PageSpecSchema.parse(spec)).not.toThrow();
    }
  });

  it('should handle page with description', () => {
    const page = createTestPage('/', 'Home', 'landing', {
      description: 'Custom homepage description',
    });

    const spec = generatePageSpec(page);

    // The description should be available for SEO use
    expect(spec.seo.description).toBeDefined();
  });
});
