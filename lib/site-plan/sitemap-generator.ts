/**
 * DesignForge Sitemap Generator
 *
 * Generates current and proposed sitemaps based on route inventory
 * and audit insights. Outputs are deterministic and include page
 * objectives and CTAs per pageType.
 *
 * @module designforge/lib/site-plan/sitemap-generator
 */

import {
  RouteEntry,
  RouteInventory,
  RouteType,
  Sitemap,
  SitemapPage,
  SitemapSchema,
  createSitemapPage,
} from '../types/site-plan';

// ============================================================================
// Configuration Types
// ============================================================================

/**
 * Configuration for the sitemap generator.
 */
export interface SitemapGeneratorConfig {
  /** Base URL for the site */
  baseUrl?: string;
  /** Default page priorities by route type */
  priorityByType?: Partial<Record<RouteType, number>>;
  /** Default change frequencies by route type */
  changeFrequencyByType?: Partial<Record<RouteType, Sitemap['pages'][0]['changeFrequency']>>;
  /** Pages to always include in main navigation */
  mainNavPaths?: string[];
  /** Pages to always include in footer */
  footerPaths?: string[];
  /** Routes to exclude from sitemap */
  excludePatterns?: RegExp[];
}

/**
 * Page objectives by route type - what each page type should achieve.
 */
export interface PageObjective {
  /** Primary goal of this page type */
  primaryGoal: string;
  /** Suggested primary CTA */
  suggestedCTA: string;
  /** Key metrics to track */
  metrics: string[];
}

/**
 * Proposed page change.
 */
export interface ProposedChange {
  /** Type of change */
  type: 'add' | 'modify' | 'remove' | 'reorder';
  /** Path affected */
  path: string;
  /** Rationale for the change */
  rationale: string;
  /** New data (for add/modify) */
  newData?: Partial<SitemapPage>;
}

/**
 * Sitemap generation result.
 */
export interface SitemapGenerationResult {
  /** Current sitemap based on existing routes */
  currentSitemap: Sitemap;
  /** Proposed sitemap with improvements */
  proposedSitemap: Sitemap;
  /** List of proposed changes */
  proposedChanges: ProposedChange[];
  /** Overall rationale for the proposal */
  rationale: string;
}

// ============================================================================
// Default Values
// ============================================================================

/**
 * Default page priorities by route type (0-1 scale for sitemap.xml).
 */
const DEFAULT_PRIORITIES: Record<RouteType, number> = {
  landing: 1.0,
  content: 0.7,
  listing: 0.8,
  detail: 0.6,
  form: 0.5,
  utility: 0.3,
  api: 0.1,
  static: 0.2,
};

/**
 * Default change frequencies by route type.
 */
const DEFAULT_CHANGE_FREQUENCIES: Record<RouteType, Sitemap['pages'][0]['changeFrequency']> = {
  landing: 'weekly',
  content: 'monthly',
  listing: 'daily',
  detail: 'weekly',
  form: 'monthly',
  utility: 'yearly',
  api: 'never',
  static: 'yearly',
};

/**
 * Page objectives by route type.
 */
export const PAGE_OBJECTIVES: Record<RouteType, PageObjective> = {
  landing: {
    primaryGoal: 'Convert visitors to leads or customers',
    suggestedCTA: 'Get Started / Sign Up / Contact Us',
    metrics: ['conversion rate', 'bounce rate', 'time on page'],
  },
  content: {
    primaryGoal: 'Educate visitors and build trust',
    suggestedCTA: 'Learn More / Read Related / Subscribe',
    metrics: ['time on page', 'scroll depth', 'engagement'],
  },
  listing: {
    primaryGoal: 'Help users find what they need',
    suggestedCTA: 'View Details / Filter Results / Compare',
    metrics: ['click-through rate', 'search usage', 'pagination depth'],
  },
  detail: {
    primaryGoal: 'Provide comprehensive information for decision-making',
    suggestedCTA: 'Add to Cart / Request Quote / Contact',
    metrics: ['conversion rate', 'add to cart rate', 'time on page'],
  },
  form: {
    primaryGoal: 'Capture user information or complete transactions',
    suggestedCTA: 'Submit / Complete / Finish',
    metrics: ['form completion rate', 'field drop-off', 'submission rate'],
  },
  utility: {
    primaryGoal: 'Assist users with account/system tasks',
    suggestedCTA: 'Continue / Retry / Get Help',
    metrics: ['task completion rate', 'error rate', 'time to complete'],
  },
  api: {
    primaryGoal: 'Provide programmatic access to data/services',
    suggestedCTA: 'N/A - API endpoints',
    metrics: ['response time', 'error rate', 'usage volume'],
  },
  static: {
    primaryGoal: 'Serve static assets efficiently',
    suggestedCTA: 'N/A - Static assets',
    metrics: ['load time', 'cache hit rate'],
  },
};

/**
 * Common pages that should exist in most sites.
 */
const RECOMMENDED_PAGES: Array<{ path: string; title: string; type: RouteType; rationale: string }> = [
  { path: '/', title: 'Home', type: 'landing', rationale: 'Primary entry point for visitors' },
  { path: '/about', title: 'About', type: 'content', rationale: 'Builds trust and credibility' },
  { path: '/contact', title: 'Contact', type: 'form', rationale: 'Essential for lead capture' },
  { path: '/privacy', title: 'Privacy Policy', type: 'content', rationale: 'Legal compliance' },
  { path: '/terms', title: 'Terms of Service', type: 'content', rationale: 'Legal compliance' },
];

// ============================================================================
// Sitemap Generator Implementation
// ============================================================================

/**
 * Generates a title from a route path.
 */
function generateTitleFromPath(path: string): string {
  if (path === '/') return 'Home';

  // Get the last segment of the path
  const segments = path.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1] || 'Page';

  // Remove dynamic parameter brackets
  const cleanSegment = lastSegment.replace(/\[([^\]]+)\]/g, '$1');

  // Convert to title case
  return cleanSegment
    .split(/[-_]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Determines parent path for a route (for hierarchy).
 */
function determineParentPath(path: string): string | null {
  if (path === '/') return null;

  const segments = path.split('/').filter(Boolean);
  if (segments.length <= 1) return '/';

  // Parent is everything except the last segment
  return '/' + segments.slice(0, -1).join('/');
}

/**
 * Determines navigation order based on path and type.
 */
function determineOrder(path: string, type: RouteType): number {
  // Predefined orders for common pages
  const orderMap: Record<string, number> = {
    '/': 0,
    '/home': 0,
    '/about': 1,
    '/services': 2,
    '/products': 2,
    '/work': 3,
    '/portfolio': 3,
    '/blog': 4,
    '/news': 4,
    '/contact': 5,
    '/pricing': 6,
    '/faq': 7,
    '/privacy': 98,
    '/terms': 99,
  };

  if (path in orderMap) return orderMap[path];

  // Order by type for unknown paths
  const typeOrder: Record<RouteType, number> = {
    landing: 10,
    listing: 20,
    detail: 30,
    content: 40,
    form: 50,
    utility: 60,
    api: 70,
    static: 80,
  };

  return typeOrder[type] || 50;
}

/**
 * Determines if a path should be in main navigation.
 */
function shouldBeInMainNav(path: string, type: RouteType, config?: SitemapGeneratorConfig): boolean {
  // Check explicit config
  if (config?.mainNavPaths?.includes(path)) return true;

  // Only top-level non-dynamic pages in main nav by default
  const segments = path.split('/').filter(Boolean);
  if (segments.length > 1) return false;
  if (path.includes('[')) return false;

  // Exclude utility/api/static types
  if (['utility', 'api', 'static'].includes(type)) return false;

  // Exclude common utility pages
  const excludedFromNav = ['/login', '/signup', '/404', '/500', '/privacy', '/terms'];
  if (excludedFromNav.includes(path)) return false;

  return true;
}

/**
 * Determines if a path should be in footer.
 */
function shouldBeInFooter(path: string, type: RouteType, config?: SitemapGeneratorConfig): boolean {
  // Check explicit config
  if (config?.footerPaths?.includes(path)) return true;

  // Common footer pages
  const footerPages = ['/about', '/contact', '/privacy', '/terms', '/faq', '/support'];
  return footerPages.includes(path);
}

/**
 * Converts a RouteEntry to a SitemapPage.
 */
function routeToSitemapPage(route: RouteEntry, config?: SitemapGeneratorConfig): SitemapPage {
  const priority =
    config?.priorityByType?.[route.type] ?? DEFAULT_PRIORITIES[route.type] ?? 0.5;
  const changeFrequency =
    config?.changeFrequencyByType?.[route.type] ?? DEFAULT_CHANGE_FREQUENCIES[route.type];

  return createSitemapPage(route.path, route.name || generateTitleFromPath(route.path), route.type, {
    description: route.seoHints?.description,
    parentPath: determineParentPath(route.path),
    order: determineOrder(route.path, route.type),
    inMainNav: shouldBeInMainNav(route.path, route.type, config),
    inFooter: shouldBeInFooter(route.path, route.type, config),
    priority,
    changeFrequency,
  });
}

/**
 * Checks if a path matches any exclude pattern.
 */
function isExcluded(path: string, patterns?: RegExp[]): boolean {
  if (!patterns || patterns.length === 0) return false;
  return patterns.some((pattern) => pattern.test(path));
}

/**
 * Generates current sitemap from route inventory.
 */
export function generateCurrentSitemap(
  inventory: RouteInventory,
  config?: SitemapGeneratorConfig
): Sitemap {
  // Filter and convert routes
  const pages = inventory.routes
    .filter((route) => {
      // Exclude API and static routes from sitemap
      if (route.type === 'api' || route.type === 'static') return false;
      // Check exclude patterns
      if (isExcluded(route.path, config?.excludePatterns)) return false;
      return true;
    })
    .map((route) => routeToSitemapPage(route, config))
    // Sort by order, then by path for deterministic output
    .sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.path.localeCompare(b.path);
    });

  return SitemapSchema.parse({
    type: 'current',
    baseUrl: config?.baseUrl,
    pages,
    generatedAt: new Date().toISOString(),
  });
}

/**
 * Analyzes current sitemap and generates improvement proposals.
 */
function analyzeAndPropose(
  currentSitemap: Sitemap,
  inventory: RouteInventory,
  config?: SitemapGeneratorConfig
): { changes: ProposedChange[]; rationale: string } {
  const changes: ProposedChange[] = [];
  const existingPaths = new Set(currentSitemap.pages.map((p) => p.path));

  // Check for missing recommended pages
  for (const recommended of RECOMMENDED_PAGES) {
    if (!existingPaths.has(recommended.path)) {
      // Check if there's a similar page
      const hasSimilar = currentSitemap.pages.some(
        (p) => p.title.toLowerCase() === recommended.title.toLowerCase()
      );
      if (!hasSimilar) {
        changes.push({
          type: 'add',
          path: recommended.path,
          rationale: recommended.rationale,
          newData: {
            path: recommended.path,
            title: recommended.title,
            type: recommended.type,
            parentPath: recommended.path === '/' ? null : '/',
            order: determineOrder(recommended.path, recommended.type),
            inMainNav: shouldBeInMainNav(recommended.path, recommended.type, config),
            inFooter: shouldBeInFooter(recommended.path, recommended.type, config),
            priority: DEFAULT_PRIORITIES[recommended.type],
            changeFrequency: DEFAULT_CHANGE_FREQUENCIES[recommended.type],
          },
        });
      }
    }
  }

  // Check for pages without proper hierarchy
  for (const page of currentSitemap.pages) {
    // Check if parent exists when it should
    if (page.parentPath && page.parentPath !== '/' && !existingPaths.has(page.parentPath)) {
      changes.push({
        type: 'modify',
        path: page.path,
        rationale: `Parent path ${page.parentPath} does not exist; suggest flattening hierarchy`,
        newData: { parentPath: '/' },
      });
    }
  }

  // Check navigation distribution
  const mainNavCount = currentSitemap.pages.filter((p) => p.inMainNav).length;
  if (mainNavCount === 0) {
    // Suggest adding top-level content pages to nav
    currentSitemap.pages
      .filter(
        (p) =>
          p.path !== '/' &&
          !p.path.includes('[') &&
          p.path.split('/').filter(Boolean).length === 1 &&
          !['utility', 'api', 'static'].includes(p.type)
      )
      .slice(0, 5)
      .forEach((p) => {
        changes.push({
          type: 'modify',
          path: p.path,
          rationale: 'Adding to main navigation for better discoverability',
          newData: { inMainNav: true },
        });
      });
  } else if (mainNavCount > 7) {
    // Suggest reducing nav items
    changes.push({
      type: 'modify',
      path: '_navigation',
      rationale: `Main navigation has ${mainNavCount} items; consider reducing to 5-7 for better UX`,
    });
  }

  // Build overall rationale
  const rationaleItems: string[] = [];
  const addCount = changes.filter((c) => c.type === 'add').length;
  const modifyCount = changes.filter((c) => c.type === 'modify').length;

  if (addCount > 0) {
    rationaleItems.push(`${addCount} new page(s) recommended for better site structure`);
  }
  if (modifyCount > 0) {
    rationaleItems.push(`${modifyCount} modification(s) suggested for improved navigation and SEO`);
  }
  if (changes.length === 0) {
    rationaleItems.push('Current sitemap structure is well-organized');
  }

  return {
    changes,
    rationale: rationaleItems.join('. ') + '.',
  };
}

/**
 * Generates proposed sitemap by applying changes to current sitemap.
 */
export function generateProposedSitemap(
  currentSitemap: Sitemap,
  changes: ProposedChange[],
  rationale: string,
  config?: SitemapGeneratorConfig
): Sitemap {
  // Start with current pages
  const pagesMap = new Map<string, SitemapPage>(currentSitemap.pages.map((p) => [p.path, { ...p }]));

  // Apply changes
  for (const change of changes) {
    switch (change.type) {
      case 'add':
        if (change.newData) {
          const newPage = createSitemapPage(
            change.path,
            change.newData.title || generateTitleFromPath(change.path),
            change.newData.type || 'content',
            {
              description: change.newData.description,
              parentPath: change.newData.parentPath ?? null,
              order: change.newData.order ?? 50,
              inMainNav: change.newData.inMainNav ?? false,
              inFooter: change.newData.inFooter ?? false,
              priority: change.newData.priority ?? 0.5,
              changeFrequency: change.newData.changeFrequency,
            }
          );
          pagesMap.set(change.path, newPage);
        }
        break;
      case 'modify':
        if (change.path !== '_navigation' && pagesMap.has(change.path) && change.newData) {
          const existing = pagesMap.get(change.path)!;
          pagesMap.set(change.path, { ...existing, ...change.newData });
        }
        break;
      case 'remove':
        pagesMap.delete(change.path);
        break;
      case 'reorder':
        if (pagesMap.has(change.path) && change.newData?.order !== undefined) {
          const existing = pagesMap.get(change.path)!;
          pagesMap.set(change.path, { ...existing, order: change.newData.order });
        }
        break;
    }
  }

  // Convert to sorted array
  const pages = Array.from(pagesMap.values()).sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.path.localeCompare(b.path);
  });

  return SitemapSchema.parse({
    type: 'proposed',
    baseUrl: config?.baseUrl,
    pages,
    generatedAt: new Date().toISOString(),
    rationale,
  });
}

/**
 * Main function to generate both current and proposed sitemaps.
 */
export function generateSitemaps(
  inventory: RouteInventory,
  config?: SitemapGeneratorConfig
): SitemapGenerationResult {
  // Generate current sitemap
  const currentSitemap = generateCurrentSitemap(inventory, config);

  // Analyze and generate proposals
  const { changes, rationale } = analyzeAndPropose(currentSitemap, inventory, config);

  // Generate proposed sitemap
  const proposedSitemap = generateProposedSitemap(currentSitemap, changes, rationale, config);

  return {
    currentSitemap,
    proposedSitemap,
    proposedChanges: changes,
    rationale,
  };
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Creates a sitemap generator instance with cached configuration.
 */
export function createSitemapGenerator(config?: SitemapGeneratorConfig) {
  return {
    /**
     * Generates sitemaps from a route inventory.
     */
    generate: (inventory: RouteInventory) => generateSitemaps(inventory, config),

    /**
     * Gets page objectives for a route type.
     */
    getObjectives: (type: RouteType) => PAGE_OBJECTIVES[type],

    /**
     * Gets all page objectives.
     */
    getAllObjectives: () => PAGE_OBJECTIVES,

    /**
     * Generates only the current sitemap.
     */
    generateCurrent: (inventory: RouteInventory) => generateCurrentSitemap(inventory, config),
  };
}

/**
 * Gets a human-readable summary of the proposed changes.
 */
export function summarizeProposedChanges(result: SitemapGenerationResult): string {
  const lines: string[] = [
    '# Sitemap Improvement Summary',
    '',
    `**Current Pages:** ${result.currentSitemap.pages.length}`,
    `**Proposed Pages:** ${result.proposedSitemap.pages.length}`,
    '',
    '## Rationale',
    result.rationale,
    '',
  ];

  if (result.proposedChanges.length > 0) {
    lines.push('## Proposed Changes');
    lines.push('');

    const addChanges = result.proposedChanges.filter((c) => c.type === 'add');
    const modifyChanges = result.proposedChanges.filter((c) => c.type === 'modify');
    const removeChanges = result.proposedChanges.filter((c) => c.type === 'remove');

    if (addChanges.length > 0) {
      lines.push('### Pages to Add');
      for (const change of addChanges) {
        lines.push(`- **${change.path}**: ${change.rationale}`);
      }
      lines.push('');
    }

    if (modifyChanges.length > 0) {
      lines.push('### Modifications');
      for (const change of modifyChanges) {
        lines.push(`- **${change.path}**: ${change.rationale}`);
      }
      lines.push('');
    }

    if (removeChanges.length > 0) {
      lines.push('### Pages to Remove');
      for (const change of removeChanges) {
        lines.push(`- **${change.path}**: ${change.rationale}`);
      }
      lines.push('');
    }
  } else {
    lines.push('No changes recommended. Current sitemap structure is optimal.');
    lines.push('');
  }

  // Add page objectives reference
  lines.push('## Page Type Objectives Reference');
  lines.push('');
  for (const [type, objective] of Object.entries(PAGE_OBJECTIVES)) {
    if (['api', 'static'].includes(type)) continue;
    lines.push(`### ${type.charAt(0).toUpperCase() + type.slice(1)} Pages`);
    lines.push(`- **Goal:** ${objective.primaryGoal}`);
    lines.push(`- **CTA:** ${objective.suggestedCTA}`);
    lines.push(`- **Metrics:** ${objective.metrics.join(', ')}`);
    lines.push('');
  }

  return lines.join('\n');
}
