/**
 * Tests for the sitemap generator module.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import {
  generateCurrentSitemap,
  generateProposedSitemap,
  generateSitemaps,
  createSitemapGenerator,
  summarizeProposedChanges,
  PAGE_OBJECTIVES,
  type SitemapGeneratorConfig,
  type ProposedChange,
} from '../../lib/site-plan/sitemap-generator';
import { RouteInventory, SitemapSchema } from '../../lib/types/site-plan';

// ============================================================================
// Test Fixtures
// ============================================================================

/**
 * Creates a minimal route inventory for testing.
 */
function createTestInventory(routes: Partial<RouteInventory['routes'][0]>[] = []): RouteInventory {
  return {
    schemaVersion: 1,
    projectRoot: '/test/project',
    routes: routes.map((r, i) => ({
      path: r.path || `/page-${i}`,
      name: r.name,
      type: r.type || 'content',
      source: r.source || 'filesystem',
      isDynamic: r.isDynamic || false,
      params: r.params,
      seoHints: r.seoHints,
      metadata: r.metadata,
    })),
    generatedAt: new Date().toISOString(),
    sources: ['filesystem'],
  };
}

/**
 * Creates a well-structured inventory with common pages.
 */
function createCompleteInventory(): RouteInventory {
  return createTestInventory([
    { path: '/', name: 'Home', type: 'landing' },
    { path: '/about', name: 'About Us', type: 'content' },
    { path: '/services', name: 'Services', type: 'listing' },
    { path: '/services/[slug]', name: 'Service Detail', type: 'detail', isDynamic: true, params: ['slug'] },
    { path: '/blog', name: 'Blog', type: 'listing' },
    { path: '/blog/[slug]', name: 'Blog Post', type: 'detail', isDynamic: true, params: ['slug'] },
    { path: '/contact', name: 'Contact', type: 'form' },
    { path: '/privacy', name: 'Privacy Policy', type: 'content' },
    { path: '/terms', name: 'Terms of Service', type: 'content' },
    { path: '/login', name: 'Login', type: 'utility' },
    { path: '/404', name: 'Not Found', type: 'utility' },
  ]);
}

/**
 * Creates a minimal inventory missing recommended pages.
 */
function createMinimalInventory(): RouteInventory {
  return createTestInventory([
    { path: '/', name: 'Home', type: 'landing' },
    { path: '/products', name: 'Products', type: 'listing' },
    { path: '/products/[id]', name: 'Product', type: 'detail', isDynamic: true, params: ['id'] },
  ]);
}

// ============================================================================
// Tests for generateCurrentSitemap
// ============================================================================

describe('generateCurrentSitemap', () => {
  it('should generate sitemap from route inventory', () => {
    const inventory = createCompleteInventory();
    const sitemap = generateCurrentSitemap(inventory);

    expect(sitemap.type).toBe('current');
    expect(sitemap.pages.length).toBeGreaterThan(0);
    expect(sitemap.generatedAt).toBeDefined();
  });

  it('should exclude API routes by default', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/api/users', type: 'api' },
      { path: '/api/posts', type: 'api' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    expect(sitemap.pages).toHaveLength(1);
    expect(sitemap.pages[0].path).toBe('/');
  });

  it('should exclude static routes by default', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/favicon.ico', type: 'static' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    expect(sitemap.pages).toHaveLength(1);
    expect(sitemap.pages[0].path).toBe('/');
  });

  it('should apply custom exclude patterns', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/admin', type: 'utility' },
      { path: '/admin/dashboard', type: 'utility' },
      { path: '/about', type: 'content' },
    ]);

    const config: SitemapGeneratorConfig = {
      excludePatterns: [/^\/admin/],
    };

    const sitemap = generateCurrentSitemap(inventory, config);

    expect(sitemap.pages).toHaveLength(2);
    expect(sitemap.pages.map((p) => p.path)).toEqual(['/', '/about']);
  });

  it('should set base URL when provided', () => {
    const inventory = createTestInventory([{ path: '/', type: 'landing' }]);
    const config: SitemapGeneratorConfig = {
      baseUrl: 'https://example.com',
    };

    const sitemap = generateCurrentSitemap(inventory, config);

    expect(sitemap.baseUrl).toBe('https://example.com');
  });

  it('should set priorities based on route type', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/about', type: 'content' },
      { path: '/login', type: 'utility' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const aboutPage = sitemap.pages.find((p) => p.path === '/about');
    const loginPage = sitemap.pages.find((p) => p.path === '/login');

    expect(homePage?.priority).toBe(1.0);
    expect(aboutPage?.priority).toBe(0.7);
    expect(loginPage?.priority).toBe(0.3);
  });

  it('should allow custom priorities per type', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/about', type: 'content' },
    ]);

    const config: SitemapGeneratorConfig = {
      priorityByType: {
        landing: 0.9,
        content: 0.5,
      },
    };

    const sitemap = generateCurrentSitemap(inventory, config);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const aboutPage = sitemap.pages.find((p) => p.path === '/about');

    expect(homePage?.priority).toBe(0.9);
    expect(aboutPage?.priority).toBe(0.5);
  });

  it('should set change frequency based on route type', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/blog', type: 'listing' },
      { path: '/privacy', type: 'content' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const blogPage = sitemap.pages.find((p) => p.path === '/blog');
    const privacyPage = sitemap.pages.find((p) => p.path === '/privacy');

    expect(homePage?.changeFrequency).toBe('weekly');
    expect(blogPage?.changeFrequency).toBe('daily');
    expect(privacyPage?.changeFrequency).toBe('monthly');
  });

  it('should generate title from path when name not provided', () => {
    const inventory = createTestInventory([
      { path: '/' },
      { path: '/about-us' },
      { path: '/our_team' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const aboutPage = sitemap.pages.find((p) => p.path === '/about-us');
    const teamPage = sitemap.pages.find((p) => p.path === '/our_team');

    expect(homePage?.title).toBe('Home');
    expect(aboutPage?.title).toBe('About Us');
    expect(teamPage?.title).toBe('Our Team');
  });

  it('should handle dynamic route titles', () => {
    const inventory = createTestInventory([
      { path: '/blog/[slug]', type: 'detail', isDynamic: true },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    const blogPage = sitemap.pages.find((p) => p.path === '/blog/[slug]');
    expect(blogPage?.title).toBe('Slug');
  });

  it('should determine parent paths correctly', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/services', type: 'listing' },
      { path: '/services/consulting', type: 'detail' },
      { path: '/services/development', type: 'detail' },
    ]);

    const sitemap = generateCurrentSitemap(inventory);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const servicesPage = sitemap.pages.find((p) => p.path === '/services');
    const consultingPage = sitemap.pages.find((p) => p.path === '/services/consulting');

    expect(homePage?.parentPath).toBeNull();
    expect(servicesPage?.parentPath).toBe('/');
    expect(consultingPage?.parentPath).toBe('/services');
  });

  it('should mark appropriate pages for main navigation', () => {
    const inventory = createCompleteInventory();
    const sitemap = generateCurrentSitemap(inventory);

    const homePage = sitemap.pages.find((p) => p.path === '/');
    const aboutPage = sitemap.pages.find((p) => p.path === '/about');
    const loginPage = sitemap.pages.find((p) => p.path === '/login');
    const privacyPage = sitemap.pages.find((p) => p.path === '/privacy');
    const serviceDetailPage = sitemap.pages.find((p) => p.path === '/services/[slug]');

    expect(homePage?.inMainNav).toBe(true);
    expect(aboutPage?.inMainNav).toBe(true);
    expect(loginPage?.inMainNav).toBe(false); // Utility excluded
    expect(privacyPage?.inMainNav).toBe(false); // Privacy excluded
    expect(serviceDetailPage?.inMainNav).toBe(false); // Nested excluded
  });

  it('should mark appropriate pages for footer', () => {
    const inventory = createCompleteInventory();
    const sitemap = generateCurrentSitemap(inventory);

    const aboutPage = sitemap.pages.find((p) => p.path === '/about');
    const contactPage = sitemap.pages.find((p) => p.path === '/contact');
    const privacyPage = sitemap.pages.find((p) => p.path === '/privacy');
    const termsPage = sitemap.pages.find((p) => p.path === '/terms');
    const blogPage = sitemap.pages.find((p) => p.path === '/blog');

    expect(aboutPage?.inFooter).toBe(true);
    expect(contactPage?.inFooter).toBe(true);
    expect(privacyPage?.inFooter).toBe(true);
    expect(termsPage?.inFooter).toBe(true);
    expect(blogPage?.inFooter).toBe(false);
  });

  it('should allow custom main nav paths', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/custom-page', type: 'content' },
    ]);

    const config: SitemapGeneratorConfig = {
      mainNavPaths: ['/custom-page'],
    };

    const sitemap = generateCurrentSitemap(inventory, config);
    const customPage = sitemap.pages.find((p) => p.path === '/custom-page');

    expect(customPage?.inMainNav).toBe(true);
  });

  it('should sort pages by order then path', () => {
    const inventory = createCompleteInventory();
    const sitemap = generateCurrentSitemap(inventory);

    // Home should come first (order 0)
    expect(sitemap.pages[0].path).toBe('/');

    // Pages with same order should be sorted alphabetically by path
    const orders = sitemap.pages.map((p) => p.order);
    for (let i = 1; i < orders.length; i++) {
      if (orders[i] === orders[i - 1]) {
        expect(sitemap.pages[i].path.localeCompare(sitemap.pages[i - 1].path)).toBeGreaterThanOrEqual(0);
      } else {
        expect(orders[i]).toBeGreaterThanOrEqual(orders[i - 1]);
      }
    }
  });

  it('should produce deterministic output', () => {
    const inventory = createCompleteInventory();
    const sitemap1 = generateCurrentSitemap(inventory);
    const sitemap2 = generateCurrentSitemap(inventory);

    // Compare pages (excluding timestamps)
    expect(sitemap1.pages).toEqual(sitemap2.pages);
    expect(sitemap1.type).toEqual(sitemap2.type);
  });

  it('should validate against schema', () => {
    const inventory = createCompleteInventory();
    const sitemap = generateCurrentSitemap(inventory);

    expect(() => SitemapSchema.parse(sitemap)).not.toThrow();
  });
});

// ============================================================================
// Tests for generateProposedSitemap
// ============================================================================

describe('generateProposedSitemap', () => {
  it('should apply add changes', () => {
    const inventory = createMinimalInventory();
    const currentSitemap = generateCurrentSitemap(inventory);

    const changes: ProposedChange[] = [
      {
        type: 'add',
        path: '/about',
        rationale: 'Build trust',
        newData: {
          title: 'About Us',
          type: 'content',
          priority: 0.7,
        },
      },
    ];

    const proposedSitemap = generateProposedSitemap(currentSitemap, changes, 'Adding about page', {});

    expect(proposedSitemap.type).toBe('proposed');
    expect(proposedSitemap.pages.find((p) => p.path === '/about')).toBeDefined();
    expect(proposedSitemap.rationale).toBe('Adding about page');
  });

  it('should apply modify changes', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/about', type: 'content', name: 'About' },
    ]);
    const currentSitemap = generateCurrentSitemap(inventory);

    const changes: ProposedChange[] = [
      {
        type: 'modify',
        path: '/about',
        rationale: 'Add to nav',
        newData: {
          inMainNav: true,
          inFooter: true,
        },
      },
    ];

    const proposedSitemap = generateProposedSitemap(currentSitemap, changes, 'Improving navigation', {});

    const aboutPage = proposedSitemap.pages.find((p) => p.path === '/about');
    expect(aboutPage?.inMainNav).toBe(true);
    expect(aboutPage?.inFooter).toBe(true);
  });

  it('should apply remove changes', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/old-page', type: 'content' },
      { path: '/about', type: 'content' },
    ]);
    const currentSitemap = generateCurrentSitemap(inventory);

    const changes: ProposedChange[] = [
      {
        type: 'remove',
        path: '/old-page',
        rationale: 'Obsolete content',
      },
    ];

    const proposedSitemap = generateProposedSitemap(currentSitemap, changes, 'Removing obsolete content', {});

    expect(proposedSitemap.pages.find((p) => p.path === '/old-page')).toBeUndefined();
    expect(proposedSitemap.pages.find((p) => p.path === '/about')).toBeDefined();
  });

  it('should apply reorder changes', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/about', type: 'content' },
      { path: '/services', type: 'listing' },
    ]);
    const currentSitemap = generateCurrentSitemap(inventory);

    const changes: ProposedChange[] = [
      {
        type: 'reorder',
        path: '/services',
        rationale: 'Move services higher',
        newData: { order: 0 },
      },
    ];

    const proposedSitemap = generateProposedSitemap(currentSitemap, changes, 'Reordering nav', {});

    const servicesPage = proposedSitemap.pages.find((p) => p.path === '/services');
    expect(servicesPage?.order).toBe(0);
  });

  it('should validate against schema', () => {
    const inventory = createMinimalInventory();
    const currentSitemap = generateCurrentSitemap(inventory);
    const proposedSitemap = generateProposedSitemap(currentSitemap, [], 'No changes', {});

    expect(() => SitemapSchema.parse(proposedSitemap)).not.toThrow();
  });
});

// ============================================================================
// Tests for generateSitemaps
// ============================================================================

describe('generateSitemaps', () => {
  it('should generate both current and proposed sitemaps', () => {
    const inventory = createCompleteInventory();
    const result = generateSitemaps(inventory);

    expect(result.currentSitemap).toBeDefined();
    expect(result.proposedSitemap).toBeDefined();
    expect(result.currentSitemap.type).toBe('current');
    expect(result.proposedSitemap.type).toBe('proposed');
  });

  it('should include proposed changes list', () => {
    const inventory = createMinimalInventory();
    const result = generateSitemaps(inventory);

    expect(result.proposedChanges).toBeDefined();
    expect(Array.isArray(result.proposedChanges)).toBe(true);
  });

  it('should include rationale', () => {
    const inventory = createMinimalInventory();
    const result = generateSitemaps(inventory);

    expect(result.rationale).toBeDefined();
    expect(typeof result.rationale).toBe('string');
    expect(result.rationale.length).toBeGreaterThan(0);
  });

  it('should recommend missing essential pages', () => {
    const inventory = createMinimalInventory();
    const result = generateSitemaps(inventory);

    const addChanges = result.proposedChanges.filter((c) => c.type === 'add');

    // Should recommend about, contact, privacy, terms
    const recommendedPaths = ['/about', '/contact', '/privacy', '/terms'];
    for (const recPath of recommendedPaths) {
      const found = addChanges.find((c) => c.path === recPath);
      expect(found).toBeDefined();
    }
  });

  it('should not recommend pages that already exist', () => {
    const inventory = createCompleteInventory();
    const result = generateSitemaps(inventory);

    const addChanges = result.proposedChanges.filter((c) => c.type === 'add');

    // Complete inventory already has about, contact, privacy, terms
    // These should not be recommended
    expect(addChanges.find((c) => c.path === '/about')).toBeUndefined();
    expect(addChanges.find((c) => c.path === '/contact')).toBeUndefined();
  });

  it('should output deterministic ordering', () => {
    const inventory = createCompleteInventory();
    const result1 = generateSitemaps(inventory);
    const result2 = generateSitemaps(inventory);

    // Pages should be in same order
    expect(result1.currentSitemap.pages.map((p) => p.path)).toEqual(
      result2.currentSitemap.pages.map((p) => p.path)
    );
    expect(result1.proposedSitemap.pages.map((p) => p.path)).toEqual(
      result2.proposedSitemap.pages.map((p) => p.path)
    );
  });

  it('should validate both sitemaps against schema', () => {
    const inventory = createCompleteInventory();
    const result = generateSitemaps(inventory);

    expect(() => SitemapSchema.parse(result.currentSitemap)).not.toThrow();
    expect(() => SitemapSchema.parse(result.proposedSitemap)).not.toThrow();
  });
});

// ============================================================================
// Tests for createSitemapGenerator
// ============================================================================

describe('createSitemapGenerator', () => {
  it('should create generator with cached config', () => {
    const config: SitemapGeneratorConfig = {
      baseUrl: 'https://example.com',
    };

    const generator = createSitemapGenerator(config);
    const inventory = createTestInventory([{ path: '/', type: 'landing' }]);

    const result = generator.generate(inventory);

    expect(result.currentSitemap.baseUrl).toBe('https://example.com');
  });

  it('should expose getObjectives method', () => {
    const generator = createSitemapGenerator();

    const landingObjective = generator.getObjectives('landing');
    expect(landingObjective.primaryGoal).toBeDefined();
    expect(landingObjective.suggestedCTA).toBeDefined();
    expect(landingObjective.metrics).toBeDefined();
  });

  it('should expose getAllObjectives method', () => {
    const generator = createSitemapGenerator();

    const allObjectives = generator.getAllObjectives();
    expect(allObjectives.landing).toBeDefined();
    expect(allObjectives.content).toBeDefined();
    expect(allObjectives.listing).toBeDefined();
  });

  it('should expose generateCurrent method', () => {
    const generator = createSitemapGenerator();
    const inventory = createTestInventory([{ path: '/', type: 'landing' }]);

    const sitemap = generator.generateCurrent(inventory);

    expect(sitemap.type).toBe('current');
    expect(sitemap.pages).toHaveLength(1);
  });
});

// ============================================================================
// Tests for PAGE_OBJECTIVES
// ============================================================================

describe('PAGE_OBJECTIVES', () => {
  it('should have objectives for all route types', () => {
    const routeTypes: Array<keyof typeof PAGE_OBJECTIVES> = [
      'landing',
      'content',
      'listing',
      'detail',
      'form',
      'utility',
      'api',
      'static',
    ];

    for (const type of routeTypes) {
      expect(PAGE_OBJECTIVES[type]).toBeDefined();
      expect(PAGE_OBJECTIVES[type].primaryGoal).toBeDefined();
      expect(PAGE_OBJECTIVES[type].suggestedCTA).toBeDefined();
      expect(PAGE_OBJECTIVES[type].metrics).toBeDefined();
      expect(Array.isArray(PAGE_OBJECTIVES[type].metrics)).toBe(true);
    }
  });

  it('should have non-empty values', () => {
    for (const [type, objective] of Object.entries(PAGE_OBJECTIVES)) {
      expect(objective.primaryGoal.length).toBeGreaterThan(0);
      expect(objective.suggestedCTA.length).toBeGreaterThan(0);
      expect(objective.metrics.length).toBeGreaterThan(0);
    }
  });
});

// ============================================================================
// Tests for summarizeProposedChanges
// ============================================================================

describe('summarizeProposedChanges', () => {
  it('should generate markdown summary', () => {
    const inventory = createMinimalInventory();
    const result = generateSitemaps(inventory);

    const summary = summarizeProposedChanges(result);

    expect(summary).toContain('# Sitemap Improvement Summary');
    expect(summary).toContain('**Current Pages:**');
    expect(summary).toContain('**Proposed Pages:**');
    expect(summary).toContain('## Rationale');
  });

  it('should list proposed changes by type', () => {
    const inventory = createMinimalInventory();
    const result = generateSitemaps(inventory);

    const summary = summarizeProposedChanges(result);

    if (result.proposedChanges.length > 0) {
      expect(summary).toContain('## Proposed Changes');
    }
  });

  it('should include page objectives reference', () => {
    const inventory = createCompleteInventory();
    const result = generateSitemaps(inventory);

    const summary = summarizeProposedChanges(result);

    expect(summary).toContain('## Page Type Objectives Reference');
    expect(summary).toContain('### Landing Pages');
    expect(summary).toContain('### Content Pages');
    expect(summary).toContain('**Goal:**');
    expect(summary).toContain('**CTA:**');
    expect(summary).toContain('**Metrics:**');
  });

  it('should handle empty changes gracefully', () => {
    const inventory = createCompleteInventory();
    const result = generateSitemaps(inventory);

    // Manually create result with no changes
    const noChangesResult = {
      ...result,
      proposedChanges: [],
    };

    const summary = summarizeProposedChanges(noChangesResult);

    expect(summary).toContain('No changes recommended');
  });
});

// ============================================================================
// Integration Tests
// ============================================================================

describe('sitemap-generator integration', () => {
  let testDir: string;

  beforeAll(async () => {
    testDir = path.join(os.tmpdir(), `sitemap-gen-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
  });

  afterAll(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it('should handle empty inventory', () => {
    const inventory = createTestInventory([]);
    const result = generateSitemaps(inventory);

    expect(result.currentSitemap.pages).toHaveLength(0);
    expect(result.proposedChanges.length).toBeGreaterThan(0); // Should recommend home page
  });

  it('should handle inventory with only API routes', () => {
    const inventory = createTestInventory([
      { path: '/api/users', type: 'api' },
      { path: '/api/posts', type: 'api' },
    ]);

    const result = generateSitemaps(inventory);

    expect(result.currentSitemap.pages).toHaveLength(0);
    expect(result.proposedChanges.length).toBeGreaterThan(0); // Should recommend home page
  });

  it('should handle deeply nested routes', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing' },
      { path: '/docs', type: 'listing' },
      { path: '/docs/api', type: 'listing' },
      { path: '/docs/api/reference', type: 'content' },
      { path: '/docs/api/reference/endpoints', type: 'content' },
    ]);

    const result = generateSitemaps(inventory);

    expect(result.currentSitemap.pages).toHaveLength(5);

    // Check hierarchy
    const docsApiRef = result.currentSitemap.pages.find((p) => p.path === '/docs/api/reference');
    expect(docsApiRef?.parentPath).toBe('/docs/api');
  });

  it('should produce valid schema for complex inventory', () => {
    const inventory = createTestInventory([
      { path: '/', type: 'landing', name: 'Home', seoHints: { title: 'Home', description: 'Welcome' } },
      { path: '/products', type: 'listing', name: 'Products' },
      { path: '/products/[category]', type: 'listing', isDynamic: true, params: ['category'] },
      { path: '/products/[category]/[id]', type: 'detail', isDynamic: true, params: ['category', 'id'] },
      { path: '/blog', type: 'listing' },
      { path: '/blog/[year]/[month]/[slug]', type: 'detail', isDynamic: true, params: ['year', 'month', 'slug'] },
      { path: '/about', type: 'content' },
      { path: '/contact', type: 'form' },
      { path: '/login', type: 'utility' },
      { path: '/signup', type: 'utility' },
      { path: '/profile/[username]', type: 'detail', isDynamic: true, params: ['username'] },
    ]);

    const result = generateSitemaps(inventory);

    expect(() => SitemapSchema.parse(result.currentSitemap)).not.toThrow();
    expect(() => SitemapSchema.parse(result.proposedSitemap)).not.toThrow();
  });
});
