/**
 * DesignForge Codebase Crawler
 *
 * Discovers links by analyzing source code directly.
 * This provides reliable link discovery without browser automation.
 *
 * Two-pronged approach:
 * 1. Route Scanner: Find routes from Next.js file structure (app/, pages/)
 * 2. Link Parser: Parse JSX/TSX files to find Link components and anchor links
 *
 * @module designforge/lib/crawl/codebase-crawler
 */

import * as fs from 'fs';
import * as path from 'path';
import { scanRoutes, type RouteScanResult } from '../site-plan/route-scanner';
import { getResolver, type DynamicRouteResolver } from './dynamic-route-resolver';
import { registerDefaultDataSources } from './data-sources';

// =============================================================================
// Types
// =============================================================================

export interface DiscoveredRoute {
  /** Route path (e.g., '/settings', '/runs/[id]') */
  path: string;
  /** Human-readable name */
  name: string;
  /** Source of discovery */
  source: 'filesystem' | 'link-component' | 'anchor';
  /** File where this was found */
  filePath?: string;
  /** Line number in the file */
  lineNumber?: number;
  /** Link text if from a Link component */
  linkText?: string;
  /** Whether this is a dynamic route */
  isDynamic: boolean;
  /** Hash fragments found for this route */
  hashFragments: string[];
}

export interface CodebaseCrawlConfig {
  /** Project root directory (absolute path) */
  projectRoot: string;
  /** Base URL for the running app (for verification) */
  baseUrl?: string;
  /** File extensions to parse for links */
  fileExtensions?: string[];
  /** Directories to exclude */
  excludeDirs?: string[];
  /** Enable dynamic route resolution (default: true) */
  resolveDynamicRoutes?: boolean;
  /** Custom dynamic route resolver (uses singleton if not provided) */
  resolver?: DynamicRouteResolver;
}

export interface CodebaseCrawlResult {
  /** All discovered routes */
  routes: DiscoveredRoute[];
  /** Errors encountered */
  errors: string[];
  /** Statistics */
  stats: {
    filesScanned: number;
    routesFromFilesystem: number;
    routesFromLinkComponents: number;
    anchorsFound: number;
    totalUniqueRoutes: number;
  };
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_FILE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js'];

const DEFAULT_EXCLUDE_DIRS = [
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '__tests__',
  'test',
  'tests',
  '.claude',
];

// Regex patterns for finding links in source code
const LINK_PATTERNS = {
  // Next.js Link component: <Link href="/path"> or <Link href={"/path"}>
  nextjsLink: /<Link[^>]*\s+href\s*=\s*(?:{?\s*["'`]([^"'`]+)["'`]\s*}?|{([^}]+)})/gi,

  // React Router Link: <Link to="/path">
  reactRouterLink: /<Link[^>]*\s+to\s*=\s*(?:{?\s*["'`]([^"'`]+)["'`]\s*}?|{([^}]+)})/gi,

  // Anchor tags: <a href="/path">
  anchorTag: /<a[^>]*\s+href\s*=\s*(?:{?\s*["'`]([^"'`]+)["'`]\s*}?|{([^}]+)})/gi,

  // useRouter().push: router.push('/path')
  routerPush: /(?:router|navigate)\.(?:push|replace)\s*\(\s*["'`]([^"'`]+)["'`]/gi,

  // redirect function: redirect('/path')
  redirectFunc: /redirect\s*\(\s*["'`]([^"'`]+)["'`]/gi,

  // ID attributes for anchors: id="section-name"
  idAttribute: /\s+id\s*=\s*["'`]([^"'`]+)["'`]/gi,
};

// =============================================================================
// Link Parser
// =============================================================================

interface ParsedLink {
  path: string;
  lineNumber: number;
  linkText?: string;
  type: 'link' | 'anchor' | 'router' | 'redirect' | 'id';
}

/**
 * Parse a source file for links and anchor IDs.
 */
function parseFileForLinks(filePath: string, content: string): ParsedLink[] {
  const links: ParsedLink[] = [];
  const lines = content.split('\n');

  // Track line numbers for each match
  const findLineNumber = (index: number): number => {
    let charCount = 0;
    for (let i = 0; i < lines.length; i++) {
      charCount += lines[i].length + 1; // +1 for newline
      if (charCount > index) return i + 1;
    }
    return lines.length;
  };

  // Find Next.js Link components
  let match: RegExpExecArray | null;

  // Reset lastIndex for all patterns
  LINK_PATTERNS.nextjsLink.lastIndex = 0;
  while ((match = LINK_PATTERNS.nextjsLink.exec(content)) !== null) {
    const href = match[1] || match[2];
    if (href && isValidInternalPath(href)) {
      links.push({
        path: normalizeHref(href),
        lineNumber: findLineNumber(match.index),
        type: 'link',
      });
    }
  }

  // Find anchor tags
  LINK_PATTERNS.anchorTag.lastIndex = 0;
  while ((match = LINK_PATTERNS.anchorTag.exec(content)) !== null) {
    const href = match[1] || match[2];
    if (href && isValidInternalPath(href)) {
      links.push({
        path: normalizeHref(href),
        lineNumber: findLineNumber(match.index),
        type: 'anchor',
      });
    }
  }

  // Find router.push calls
  LINK_PATTERNS.routerPush.lastIndex = 0;
  while ((match = LINK_PATTERNS.routerPush.exec(content)) !== null) {
    const routePath = match[1];
    if (routePath && isValidInternalPath(routePath)) {
      links.push({
        path: normalizeHref(routePath),
        lineNumber: findLineNumber(match.index),
        type: 'router',
      });
    }
  }

  // Find redirect calls
  LINK_PATTERNS.redirectFunc.lastIndex = 0;
  while ((match = LINK_PATTERNS.redirectFunc.exec(content)) !== null) {
    const redirectPath = match[1];
    if (redirectPath && isValidInternalPath(redirectPath)) {
      links.push({
        path: normalizeHref(redirectPath),
        lineNumber: findLineNumber(match.index),
        type: 'redirect',
      });
    }
  }

  // Find ID attributes (potential anchor targets)
  LINK_PATTERNS.idAttribute.lastIndex = 0;
  while ((match = LINK_PATTERNS.idAttribute.exec(content)) !== null) {
    const id = match[1];
    if (id && !id.includes('{') && !id.includes('$')) {
      links.push({
        path: '#' + id,
        lineNumber: findLineNumber(match.index),
        type: 'id',
      });
    }
  }

  return links;
}

/**
 * Check if a href is a valid internal path.
 */
function isValidInternalPath(href: string): boolean {
  // Skip external URLs
  if (href.startsWith('http://') || href.startsWith('https://')) return false;
  if (href.startsWith('mailto:') || href.startsWith('tel:')) return false;
  if (href.startsWith('javascript:')) return false;

  // Skip template literals and variables (containing ${)
  if (href.includes('${') || href.includes('{')) return false;

  // Skip if it's just a hash
  if (href === '#') return false;

  // Valid internal paths start with / or #
  return href.startsWith('/') || href.startsWith('#');
}

/**
 * Normalize a href to a consistent format.
 */
function normalizeHref(href: string): string {
  // Remove query strings for route discovery
  const withoutQuery = href.split('?')[0];

  // Ensure leading slash (except for hash-only)
  if (!withoutQuery.startsWith('/') && !withoutQuery.startsWith('#')) {
    return '/' + withoutQuery;
  }

  return withoutQuery;
}

// =============================================================================
// File System Scanner
// =============================================================================

/**
 * Recursively scan directory for source files.
 */
function scanDirectory(
  dir: string,
  fileExtensions: string[],
  excludeDirs: string[],
  projectRoot: string
): string[] {
  const files: string[] = [];

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        // Skip excluded directories
        if (excludeDirs.includes(entry.name)) continue;

        // Recurse into subdirectory
        files.push(...scanDirectory(fullPath, fileExtensions, excludeDirs, projectRoot));
      } else if (entry.isFile()) {
        // Check file extension
        const ext = path.extname(entry.name).toLowerCase();
        if (fileExtensions.includes(ext)) {
          files.push(fullPath);
        }
      }
    }
  } catch (scanError) {
    // Log but continue scanning other directories
    console.log('[CodebaseCrawler] Directory scan warning:', dir);
  }

  return files;
}

// =============================================================================
// Main Crawler
// =============================================================================

/**
 * Crawl a codebase to discover all routes and links.
 */
export async function crawlCodebase(config: CodebaseCrawlConfig): Promise<CodebaseCrawlResult> {
  const {
    projectRoot,
    fileExtensions = DEFAULT_FILE_EXTENSIONS,
    excludeDirs = DEFAULT_EXCLUDE_DIRS,
    resolveDynamicRoutes = true,
    resolver: customResolver,
  } = config;

  // Setup dynamic route resolver if enabled
  let resolver: DynamicRouteResolver | null = null;
  if (resolveDynamicRoutes) {
    resolver = customResolver || getResolver();
    // Register default data sources if not already registered
    if (resolver.getDataSourceCount() === 0) {
      registerDefaultDataSources(resolver);
    }
  }

  const routeMap = new Map<string, DiscoveredRoute>();
  const hashFragmentMap = new Map<string, Set<string>>(); // path -> Set of hash fragments
  const errors: string[] = [];
  let filesScanned = 0;

  console.log('[CodebaseCrawler] Starting codebase scan:', projectRoot);

  // ==========================================================================
  // Step 1: Use Route Scanner for filesystem-based routes
  // ==========================================================================

  let routeScanResult: RouteScanResult;
  try {
    routeScanResult = scanRoutes({
      projectRoot,
      scanAppRouter: true,
      scanPagesRouter: true,
    });

    console.log('[CodebaseCrawler] Route scanner found', routeScanResult.routes.length, 'routes');

    // Add filesystem routes
    for (const route of routeScanResult.routes) {
      const normalizedPath = route.path === '' ? '/' : route.path;

      routeMap.set(normalizedPath, {
        path: normalizedPath,
        name: route.name || generateRouteName(normalizedPath),
        source: 'filesystem',
        filePath: route.filePath,
        isDynamic: route.isDynamic || false,
        hashFragments: [],
      });
    }

    errors.push(...routeScanResult.errors);
  } catch (routeScanError) {
    const errorMsg = 'Route scanner error: ' + (routeScanError instanceof Error ? routeScanError.message : String(routeScanError));
    errors.push(errorMsg);
    console.log('[CodebaseCrawler]', errorMsg);
    routeScanResult = { routes: [], errors: [errorMsg], sources: [] };
  }

  // ==========================================================================
  // Step 2: Parse source files for Link components and anchors
  // ==========================================================================

  console.log('[CodebaseCrawler] Scanning source files for links...');

  const sourceFiles = scanDirectory(projectRoot, fileExtensions, excludeDirs, projectRoot);
  filesScanned = sourceFiles.length;

  console.log('[CodebaseCrawler] Found', filesScanned, 'source files to parse');

  for (const filePath of sourceFiles) {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const relativePath = path.relative(projectRoot, filePath);
      const links = parseFileForLinks(filePath, content);

      for (const link of links) {
        // Handle hash fragments
        if (link.path.startsWith('#')) {
          // This is an anchor ID - collect for later association
          continue;
        }

        // Split path and hash
        const [basePath, hash] = link.path.split('#');
        const normalizedPath = basePath || '/';

        // Track hash fragments
        if (hash) {
          if (!hashFragmentMap.has(normalizedPath)) {
            hashFragmentMap.set(normalizedPath, new Set());
          }
          hashFragmentMap.get(normalizedPath)!.add('#' + hash);
        }

        // Add or update route
        if (!routeMap.has(normalizedPath)) {
          routeMap.set(normalizedPath, {
            path: normalizedPath,
            name: generateRouteName(normalizedPath),
            source: 'link-component',
            filePath: relativePath,
            lineNumber: link.lineNumber,
            isDynamic: normalizedPath.includes('['),
            hashFragments: [],
          });
        }
      }
    } catch (parseError) {
      const errorMsg = 'Error parsing file: ' + (parseError instanceof Error ? parseError.message : String(parseError));
      errors.push(errorMsg);
    }
  }

  // ==========================================================================
  // Step 3: Associate hash fragments with routes
  // ==========================================================================

  for (const [basePath, hashes] of hashFragmentMap) {
    const route = routeMap.get(basePath);
    if (route) {
      route.hashFragments = Array.from(hashes).sort();
    }
  }

  // ==========================================================================
  // Step 4: Resolve dynamic routes (if enabled)
  // ==========================================================================

  if (resolver) {
    console.log('[CodebaseCrawler] Resolving dynamic routes...');
    const resolvedRouteMap = new Map<string, DiscoveredRoute>();
    let resolvedCount = 0;
    let skippedCount = 0;

    for (const [path, route] of routeMap) {
      // Skip routes that don't have bracket notation
      if (!resolver.hasBracketNotation(path)) {
        resolvedRouteMap.set(path, route);
        continue;
      }

      // Skip API routes
      if (resolver.isApiRoute(path)) {
        console.log('[CodebaseCrawler] Skipping API route:', path);
        skippedCount++;
        continue;
      }

      // Skip catch-all routes
      if (resolver.hasCatchAllNotation(path)) {
        console.log('[CodebaseCrawler] Skipping catch-all route:', path);
        skippedCount++;
        continue;
      }

      // Try to resolve the route
      try {
        const resolved = await resolver.resolveUrl(path);
        if (resolved && resolved.resolvedUrl !== path) {
          // Successfully resolved - update the route
          const updatedRoute: DiscoveredRoute = {
            ...route,
            path: resolved.resolvedUrl,
            isDynamic: true, // Mark as originally dynamic
          };

          // Only add if we don't already have this resolved path
          if (!resolvedRouteMap.has(resolved.resolvedUrl)) {
            resolvedRouteMap.set(resolved.resolvedUrl, updatedRoute);
            console.log('[CodebaseCrawler] Resolved:', path, '->', resolved.resolvedUrl);
            resolvedCount++;
          }
        } else if (resolved) {
          // No change needed
          resolvedRouteMap.set(path, route);
        } else {
          // Could not resolve - skip this route
          console.log('[CodebaseCrawler] Could not resolve, skipping:', path);
          skippedCount++;
        }
      } catch (resolveError) {
        console.warn('[CodebaseCrawler] Resolution error for', path, ':',
          resolveError instanceof Error ? resolveError.message : String(resolveError));
        skippedCount++;
      }
    }

    console.log('[CodebaseCrawler] Dynamic route resolution complete:', {
      resolved: resolvedCount,
      skipped: skippedCount,
    });

    // Replace routeMap with resolved routes
    routeMap.clear();
    for (const [path, route] of resolvedRouteMap) {
      routeMap.set(path, route);
    }
  }

  // ==========================================================================
  // Step 5: Sort and return results
  // ==========================================================================

  const routes = Array.from(routeMap.values()).sort((a, b) => a.path.localeCompare(b.path));

  const stats = {
    filesScanned,
    routesFromFilesystem: routeScanResult.routes.length,
    routesFromLinkComponents: routes.filter(r => r.source === 'link-component').length,
    anchorsFound: Array.from(hashFragmentMap.values()).reduce((sum, set) => sum + set.size, 0),
    totalUniqueRoutes: routes.length,
  };

  console.log('[CodebaseCrawler] Scan complete:', JSON.stringify(stats));

  return { routes, errors, stats };
}

/**
 * Generate a human-readable name from a route path.
 */
function generateRouteName(routePath: string): string {
  if (routePath === '/' || routePath === '') {
    return 'Home';
  }

  // Remove leading/trailing slashes and replace params
  const cleaned = routePath
    .replace(/^\/|\/$/g, '')
    .replace(/\[\.{3}([^\]]+)\]/g, '$1')
    .replace(/\[([^\]]+)\]/g, '$1');

  // Split by / and capitalize each segment
  const segments = cleaned.split('/');
  const lastSegment = segments[segments.length - 1];

  // Convert kebab-case to Title Case
  return lastSegment
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// =============================================================================
// Export
// =============================================================================

export { scanRoutes } from '../site-plan/route-scanner';
