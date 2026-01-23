/**
 * Tests for DesignForge Route Scanner
 *
 * @module designforge/__tests__/site-plan/route-scanner.test
 */

import * as fs from 'fs';
import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  inferRouteType,
  extractPathParams,
  isDynamicRoute,
  generateRouteName,
  scanAppRouter,
  scanPagesRouter,
  scanRoutes,
  createRouteInventory,
  createRouteScanner,
  parseRouteEntry,
  parseRouteInventory,
  RouteScannerConfig,
} from '../../lib/site-plan/route-scanner';
import { createRouteEntry, RouteType } from '../../lib/types/site-plan';

// ============================================================================
// Test Fixtures
// ============================================================================

const TEST_DIR = path.join(process.cwd(), 'designforge/__tests__/site-plan/.test-fixtures');

function setupTestDirectory(): void {
  // Clean up if exists
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_DIR, { recursive: true });
}

function teardownTestDirectory(): void {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
}

function createAppRouterFixture(): void {
  const appDir = path.join(TEST_DIR, 'app');

  // Create app directory structure
  fs.mkdirSync(appDir, { recursive: true });

  // Root page
  fs.writeFileSync(path.join(appDir, 'page.tsx'), 'export default function Home() {}');
  fs.writeFileSync(path.join(appDir, 'layout.tsx'), 'export default function Layout() {}');

  // About page
  fs.mkdirSync(path.join(appDir, 'about'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'about', 'page.tsx'), 'export default function About() {}');

  // Blog listing
  fs.mkdirSync(path.join(appDir, 'blog'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'blog', 'page.tsx'), 'export default function Blog() {}');

  // Blog detail (dynamic)
  fs.mkdirSync(path.join(appDir, 'blog', '[slug]'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'blog', '[slug]', 'page.tsx'), 'export default function BlogPost() {}');

  // Contact form
  fs.mkdirSync(path.join(appDir, 'contact'), { recursive: true });
  fs.writeFileSync(path.join(appDir, 'contact', 'page.tsx'), 'export default function Contact() {}');

  // Route group (doesn't add to URL)
  fs.mkdirSync(path.join(appDir, '(marketing)', 'pricing'), { recursive: true });
  fs.writeFileSync(path.join(appDir, '(marketing)', 'pricing', 'page.tsx'), 'export default function Pricing() {}');

  // Parallel route (should be skipped)
  fs.mkdirSync(path.join(appDir, '@modal'), { recursive: true });
  fs.writeFileSync(path.join(appDir, '@modal', 'page.tsx'), 'export default function Modal() {}');

  // Private folder (should be skipped)
  fs.mkdirSync(path.join(appDir, '_components'), { recursive: true });
  fs.writeFileSync(path.join(appDir, '_components', 'page.tsx'), 'export default function Components() {}');
}

function createPagesRouterFixture(): void {
  const pagesDir = path.join(TEST_DIR, 'pages');

  // Create pages directory structure
  fs.mkdirSync(pagesDir, { recursive: true });

  // Root page
  fs.writeFileSync(path.join(pagesDir, 'index.tsx'), 'export default function Home() {}');
  fs.writeFileSync(path.join(pagesDir, '_app.tsx'), 'export default function App() {}');
  fs.writeFileSync(path.join(pagesDir, '_document.tsx'), 'export default function Document() {}');

  // About page
  fs.writeFileSync(path.join(pagesDir, 'about.tsx'), 'export default function About() {}');

  // Products listing
  fs.mkdirSync(path.join(pagesDir, 'products'), { recursive: true });
  fs.writeFileSync(path.join(pagesDir, 'products', 'index.tsx'), 'export default function Products() {}');

  // Product detail (dynamic)
  fs.writeFileSync(path.join(pagesDir, 'products', '[id].tsx'), 'export default function Product() {}');

  // API routes (should be skipped)
  fs.mkdirSync(path.join(pagesDir, 'api'), { recursive: true });
  fs.writeFileSync(path.join(pagesDir, 'api', 'hello.ts'), 'export default function handler() {}');
}

// ============================================================================
// inferRouteType Tests
// ============================================================================

describe('inferRouteType', () => {
  it('should identify landing pages', () => {
    expect(inferRouteType('/')).toBe('landing');
    expect(inferRouteType('/home')).toBe('landing');
    expect(inferRouteType('/landing')).toBe('landing');
  });

  it('should identify content pages', () => {
    expect(inferRouteType('/about')).toBe('content');
    expect(inferRouteType('/about-us')).toBe('content');
    expect(inferRouteType('/privacy')).toBe('content');
    expect(inferRouteType('/terms')).toBe('content');
    expect(inferRouteType('/faq')).toBe('content');
  });

  it('should identify listing pages', () => {
    expect(inferRouteType('/blog')).toBe('listing');
    expect(inferRouteType('/products')).toBe('listing');
    expect(inferRouteType('/search')).toBe('listing');
  });

  it('should identify detail pages', () => {
    expect(inferRouteType('/blog/[slug]')).toBe('detail');
    expect(inferRouteType('/products/[id]')).toBe('detail');
    expect(inferRouteType('/users/[userId]')).toBe('detail');
  });

  it('should identify form pages', () => {
    expect(inferRouteType('/contact')).toBe('form');
    expect(inferRouteType('/users/[id]/edit')).toBe('form');
    expect(inferRouteType('/posts/new')).toBe('form');
  });

  it('should identify utility pages', () => {
    expect(inferRouteType('/login')).toBe('utility');
    expect(inferRouteType('/signup')).toBe('utility');
    expect(inferRouteType('/auth')).toBe('utility');
    expect(inferRouteType('/404')).toBe('utility');
  });

  it('should use type overrides', () => {
    const overrides: Record<string, RouteType> = {
      '/custom': 'listing',
      '^/special': 'utility',
    };
    expect(inferRouteType('/custom', overrides)).toBe('listing');
    expect(inferRouteType('/special-page', overrides)).toBe('utility');
  });

  it('should default to content for unknown paths', () => {
    expect(inferRouteType('/unknown-page')).toBe('content');
    expect(inferRouteType('/misc/stuff')).toBe('content');
  });
});

// ============================================================================
// extractPathParams Tests
// ============================================================================

describe('extractPathParams', () => {
  it('should extract single params', () => {
    expect(extractPathParams('/blog/[slug]')).toEqual(['slug']);
    expect(extractPathParams('/users/[id]')).toEqual(['id']);
  });

  it('should extract multiple params', () => {
    expect(extractPathParams('/users/[userId]/posts/[postId]')).toEqual(['userId', 'postId']);
  });

  it('should handle catch-all params', () => {
    expect(extractPathParams('/docs/[...path]')).toEqual(['path']);
    expect(extractPathParams('/files/[...rest]')).toEqual(['rest']);
  });

  it('should return empty array for static routes', () => {
    expect(extractPathParams('/')).toEqual([]);
    expect(extractPathParams('/about')).toEqual([]);
    expect(extractPathParams('/blog/posts')).toEqual([]);
  });
});

// ============================================================================
// isDynamicRoute Tests
// ============================================================================

describe('isDynamicRoute', () => {
  it('should return true for dynamic routes', () => {
    expect(isDynamicRoute('/blog/[slug]')).toBe(true);
    expect(isDynamicRoute('/users/[id]/edit')).toBe(true);
    expect(isDynamicRoute('/[...path]')).toBe(true);
  });

  it('should return false for static routes', () => {
    expect(isDynamicRoute('/')).toBe(false);
    expect(isDynamicRoute('/about')).toBe(false);
    expect(isDynamicRoute('/blog/featured')).toBe(false);
  });
});

// ============================================================================
// generateRouteName Tests
// ============================================================================

describe('generateRouteName', () => {
  it('should generate Home for root', () => {
    expect(generateRouteName('/')).toBe('Home');
    expect(generateRouteName('')).toBe('Home');
  });

  it('should capitalize single word routes', () => {
    expect(generateRouteName('/about')).toBe('About');
    expect(generateRouteName('/blog')).toBe('Blog');
  });

  it('should convert kebab-case to Title Case', () => {
    expect(generateRouteName('/about-us')).toBe('About Us');
    expect(generateRouteName('/privacy-policy')).toBe('Privacy Policy');
  });

  it('should use last segment for nested routes', () => {
    expect(generateRouteName('/blog/posts')).toBe('Posts');
    expect(generateRouteName('/users/settings')).toBe('Settings');
  });

  it('should handle dynamic params', () => {
    expect(generateRouteName('/blog/[slug]')).toBe('Slug');
    expect(generateRouteName('/users/[userId]/posts')).toBe('Posts');
  });
});

// ============================================================================
// scanAppRouter Tests
// ============================================================================

describe('scanAppRouter', () => {
  beforeEach(() => {
    setupTestDirectory();
    createAppRouterFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should scan app router directory', () => {
    const result = scanAppRouter(TEST_DIR);

    expect(result.errors).toHaveLength(0);
    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.sources).toContain('filesystem');
  });

  it('should find root page', () => {
    const result = scanAppRouter(TEST_DIR);
    const rootRoute = result.routes.find(r => r.path === '/');

    expect(rootRoute).toBeDefined();
    expect(rootRoute?.type).toBe('landing');
    expect(rootRoute?.source).toBe('filesystem');
  });

  it('should find nested pages', () => {
    const result = scanAppRouter(TEST_DIR);

    expect(result.routes.find(r => r.path === '/about')).toBeDefined();
    expect(result.routes.find(r => r.path === '/blog')).toBeDefined();
    expect(result.routes.find(r => r.path === '/contact')).toBeDefined();
  });

  it('should find dynamic routes', () => {
    const result = scanAppRouter(TEST_DIR);
    const dynamicRoute = result.routes.find(r => r.path === '/blog/[slug]');

    expect(dynamicRoute).toBeDefined();
    expect(dynamicRoute?.isDynamic).toBe(true);
    expect(dynamicRoute?.params).toContain('slug');
  });

  it('should handle route groups', () => {
    const result = scanAppRouter(TEST_DIR);
    const pricingRoute = result.routes.find(r => r.path === '/pricing');

    expect(pricingRoute).toBeDefined();
    // Route groups don't add to URL path
  });

  it('should skip parallel routes', () => {
    const result = scanAppRouter(TEST_DIR);
    const modalRoute = result.routes.find(r => r.path.includes('@modal'));

    expect(modalRoute).toBeUndefined();
  });

  it('should skip private folders', () => {
    const result = scanAppRouter(TEST_DIR);
    const privateRoute = result.routes.find(r => r.path.includes('_components'));

    expect(privateRoute).toBeUndefined();
  });

  it('should return empty for non-existent directory', () => {
    const result = scanAppRouter('/non-existent-path');

    expect(result.routes).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });
});

// ============================================================================
// scanPagesRouter Tests
// ============================================================================

describe('scanPagesRouter', () => {
  beforeEach(() => {
    setupTestDirectory();
    createPagesRouterFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should scan pages router directory', () => {
    const result = scanPagesRouter(TEST_DIR);

    expect(result.errors).toHaveLength(0);
    expect(result.routes.length).toBeGreaterThan(0);
    expect(result.sources).toContain('filesystem');
  });

  it('should find index page as root', () => {
    const result = scanPagesRouter(TEST_DIR);
    const rootRoute = result.routes.find(r => r.path === '/');

    expect(rootRoute).toBeDefined();
    expect(rootRoute?.type).toBe('landing');
  });

  it('should find static pages', () => {
    const result = scanPagesRouter(TEST_DIR);

    expect(result.routes.find(r => r.path === '/about')).toBeDefined();
  });

  it('should find nested index pages', () => {
    const result = scanPagesRouter(TEST_DIR);
    const productsRoute = result.routes.find(r => r.path === '/products');

    expect(productsRoute).toBeDefined();
    expect(productsRoute?.type).toBe('listing');
  });

  it('should find dynamic routes', () => {
    const result = scanPagesRouter(TEST_DIR);
    const dynamicRoute = result.routes.find(r => r.path === '/products/[id]');

    expect(dynamicRoute).toBeDefined();
    expect(dynamicRoute?.isDynamic).toBe(true);
  });

  it('should skip _app and _document', () => {
    const result = scanPagesRouter(TEST_DIR);

    expect(result.routes.find(r => r.path.includes('_app'))).toBeUndefined();
    expect(result.routes.find(r => r.path.includes('_document'))).toBeUndefined();
  });

  it('should skip api routes', () => {
    const result = scanPagesRouter(TEST_DIR);

    expect(result.routes.find(r => r.path.includes('/api/'))).toBeUndefined();
  });
});

// ============================================================================
// scanRoutes Tests
// ============================================================================

describe('scanRoutes', () => {
  beforeEach(() => {
    setupTestDirectory();
    createAppRouterFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should combine routes from multiple sources', () => {
    const config: RouteScannerConfig = {
      projectRoot: TEST_DIR,
      configuredRoutes: [
        createRouteEntry('/custom', 'content', 'config'),
      ],
    };

    const result = scanRoutes(config);

    expect(result.routes.find(r => r.source === 'filesystem')).toBeDefined();
    expect(result.routes.find(r => r.source === 'config')).toBeDefined();
  });

  it('should deduplicate routes', () => {
    const config: RouteScannerConfig = {
      projectRoot: TEST_DIR,
      configuredRoutes: [
        createRouteEntry('/', 'landing', 'config'),
      ],
    };

    const result = scanRoutes(config);
    const rootRoutes = result.routes.filter(r => r.path === '/');

    expect(rootRoutes).toHaveLength(1);
    // Filesystem routes take precedence
    expect(rootRoutes[0].source).toBe('filesystem');
  });

  it('should sort routes deterministically', () => {
    const result = scanRoutes({ projectRoot: TEST_DIR });

    const paths = result.routes.map(r => r.path);
    const sortedPaths = [...paths].sort();

    expect(paths).toEqual(sortedPaths);
  });

  it('should apply type overrides', () => {
    const config: RouteScannerConfig = {
      projectRoot: TEST_DIR,
      typeOverrides: {
        '/about': 'listing',
      },
    };

    const result = scanRoutes(config);
    const aboutRoute = result.routes.find(r => r.path === '/about');

    expect(aboutRoute?.type).toBe('listing');
  });
});

// ============================================================================
// createRouteInventory Tests
// ============================================================================

describe('createRouteInventory', () => {
  beforeEach(() => {
    setupTestDirectory();
    createAppRouterFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should create valid route inventory', () => {
    const inventory = createRouteInventory({ projectRoot: TEST_DIR });

    expect(inventory.schemaVersion).toBe(1);
    expect(inventory.projectRoot).toBe(TEST_DIR);
    expect(inventory.routes.length).toBeGreaterThan(0);
    expect(inventory.generatedAt).toBeDefined();
    expect(inventory.sources).toContain('filesystem');
  });

  it('should include all required fields', () => {
    const inventory = createRouteInventory({ projectRoot: TEST_DIR });

    for (const route of inventory.routes) {
      expect(route.path).toBeDefined();
      expect(route.type).toBeDefined();
      expect(route.source).toBeDefined();
    }
  });
});

// ============================================================================
// createRouteScanner Tests
// ============================================================================

describe('createRouteScanner', () => {
  beforeEach(() => {
    setupTestDirectory();
    createAppRouterFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should create scanner with scan method', () => {
    const scanner = createRouteScanner(TEST_DIR);

    expect(typeof scanner.scan).toBe('function');

    const result = scanner.scan();
    expect(result.routes.length).toBeGreaterThan(0);
  });

  it('should create scanner with createInventory method', () => {
    const scanner = createRouteScanner(TEST_DIR);

    expect(typeof scanner.createInventory).toBe('function');

    const inventory = scanner.createInventory();
    expect(inventory.routes.length).toBeGreaterThan(0);
  });
});

// ============================================================================
// parseRouteEntry Tests
// ============================================================================

describe('parseRouteEntry', () => {
  it('should parse valid route entry', () => {
    const data = {
      path: '/about',
      type: 'content',
      source: 'filesystem',
    };

    const entry = parseRouteEntry(data);

    expect(entry.path).toBe('/about');
    expect(entry.type).toBe('content');
    expect(entry.source).toBe('filesystem');
  });

  it('should apply defaults', () => {
    const data = {
      path: '/blog',
      type: 'listing',
      source: 'config',
    };

    const entry = parseRouteEntry(data);

    expect(entry.isDynamic).toBe(false);
  });

  it('should reject invalid data', () => {
    expect(() => parseRouteEntry({})).toThrow();
    expect(() => parseRouteEntry({ path: '' })).toThrow();
    expect(() => parseRouteEntry({ path: '/test', type: 'invalid' })).toThrow();
  });
});

// ============================================================================
// parseRouteInventory Tests
// ============================================================================

describe('parseRouteInventory', () => {
  it('should parse valid route inventory', () => {
    const data = {
      projectRoot: '/test',
      routes: [
        { path: '/', type: 'landing', source: 'filesystem' },
      ],
      generatedAt: new Date().toISOString(),
      sources: ['filesystem'],
    };

    const inventory = parseRouteInventory(data);

    expect(inventory.projectRoot).toBe('/test');
    expect(inventory.routes).toHaveLength(1);
  });

  it('should apply defaults', () => {
    const data = {
      projectRoot: '/test',
      routes: [],
      generatedAt: new Date().toISOString(),
      sources: ['filesystem'],
    };

    const inventory = parseRouteInventory(data);

    expect(inventory.schemaVersion).toBe(1);
  });
});
