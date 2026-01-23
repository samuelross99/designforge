/**
 * DesignForge Route Scanner
 *
 * Discovers routes from Next.js projects (app router, pages router)
 * or from a provided configuration list.
 *
 * @module designforge/lib/site-plan/route-scanner
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  RouteEntry,
  RouteEntrySchema,
  RouteInventory,
  RouteInventorySchema,
  RouteSource,
  RouteType,
  createRouteEntry,
} from '../types/site-plan';

// ============================================================================
// Configuration Types
// ============================================================================

export interface RouteScannerConfig {
  /** Project root directory (absolute path) */
  projectRoot: string;
  /** Enable app router scanning (app/) */
  scanAppRouter?: boolean;
  /** Enable pages router scanning (pages/) */
  scanPagesRouter?: boolean;
  /** Custom app directory name (default: 'app') */
  appDir?: string;
  /** Custom pages directory name (default: 'pages') */
  pagesDir?: string;
  /** Additional routes from config */
  configuredRoutes?: RouteEntry[];
  /** Paths to exclude from scanning (glob patterns) */
  excludePatterns?: string[];
  /** Route type inference overrides by path pattern */
  typeOverrides?: Record<string, RouteType>;
}

export interface RouteScanResult {
  /** Discovered routes */
  routes: RouteEntry[];
  /** Errors encountered during scanning */
  errors: string[];
  /** Sources that were scanned */
  sources: RouteSource[];
}

// ============================================================================
// Constants
// ============================================================================

/** Default directories to exclude from scanning */
const DEFAULT_EXCLUDE_PATTERNS = [
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '_internal',
  'api/**', // API routes are handled separately
];

/** File extensions that indicate a route file */
const ROUTE_EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js'];

/** Special Next.js app router files that don't create routes */
const NON_ROUTE_FILES = [
  'layout',
  'loading',
  'error',
  'not-found',
  'template',
  'default',
  'route', // API routes
  'middleware',
];

/** Path patterns for route type inference */
const ROUTE_TYPE_PATTERNS: [RegExp, RouteType][] = [
  [/^\/?$/, 'landing'],                          // Root
  [/^\/?index$/, 'landing'],                     // Index page
  [/\/?(home|landing)/i, 'landing'],             // Landing pages
  [/\/?about/i, 'content'],                      // About pages
  [/\/?contact/i, 'form'],                       // Contact pages
  [/\/?blog\/?$/i, 'listing'],                   // Blog listing
  [/\/?blog\/\[.*\]/, 'detail'],                 // Blog detail
  [/\/?products?\/?$/i, 'listing'],              // Product listing
  [/\/?products?\/\[.*\]/, 'detail'],            // Product detail
  [/\/?search/i, 'listing'],                     // Search results
  [/\/?login|signup|register|auth/i, 'utility'], // Auth pages
  [/\/?404|500|error/i, 'utility'],              // Error pages
  [/\/?privacy|terms|legal/i, 'content'],        // Legal pages
  [/\/?faq|help|support/i, 'content'],           // Support pages
  [/\/\[.*\]\/edit/, 'form'],                    // Edit forms
  [/\/new$/, 'form'],                            // Create forms
  [/\/\[.*\]$/, 'detail'],                       // Dynamic detail pages
];

// ============================================================================
// Route Type Inference
// ============================================================================

/**
 * Infers the route type based on path patterns.
 */
export function inferRouteType(
  routePath: string,
  overrides?: Record<string, RouteType>
): RouteType {
  // Check overrides first
  if (overrides) {
    for (const [pattern, type] of Object.entries(overrides)) {
      const regex = new RegExp(pattern, 'i');
      if (regex.test(routePath)) {
        return type;
      }
    }
  }

  // Check built-in patterns
  for (const [pattern, type] of ROUTE_TYPE_PATTERNS) {
    if (pattern.test(routePath)) {
      return type;
    }
  }

  // Default to content for unmatched routes
  return 'content';
}

/**
 * Extracts path parameters from a dynamic route.
 */
export function extractPathParams(routePath: string): string[] {
  const params: string[] = [];
  const paramRegex = /\[([^\]]+)\]/g;
  let match;

  while ((match = paramRegex.exec(routePath)) !== null) {
    // Remove ... prefix for catch-all params
    const param = match[1].replace(/^\.{3}/, '');
    params.push(param);
  }

  return params;
}

/**
 * Checks if a route path is dynamic.
 */
export function isDynamicRoute(routePath: string): boolean {
  return /\[.*\]/.test(routePath);
}

/**
 * Generates a human-readable name from a route path.
 */
export function generateRouteName(routePath: string): string {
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

// ============================================================================
// App Router Scanner
// ============================================================================

/**
 * Scans Next.js app router directory for routes.
 */
export function scanAppRouter(
  projectRoot: string,
  appDir: string = 'app',
  excludePatterns: string[] = DEFAULT_EXCLUDE_PATTERNS,
  typeOverrides?: Record<string, RouteType>
): RouteScanResult {
  const routes: RouteEntry[] = [];
  const errors: string[] = [];
  const appPath = path.join(projectRoot, appDir);

  if (!fs.existsSync(appPath)) {
    return { routes, errors: [], sources: [] };
  }

  function shouldExclude(filePath: string): boolean {
    const relativePath = path.relative(projectRoot, filePath);
    return excludePatterns.some((pattern) => {
      if (pattern.includes('*')) {
        // Simple glob matching
        const regex = new RegExp(
          pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*')
        );
        return regex.test(relativePath);
      }
      return relativePath.includes(pattern);
    });
  }

  function scanDirectory(dirPath: string, routePath: string): void {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });

      // Check for page file in this directory
      const hasPage = entries.some(
        (entry) =>
          entry.isFile() &&
          entry.name.startsWith('page.') &&
          ROUTE_EXTENSIONS.some((ext) => entry.name.endsWith(ext))
      );

      if (hasPage) {
        const normalizedPath = routePath === '' ? '/' : routePath;
        const filePath = path.relative(
          projectRoot,
          path.join(dirPath, 'page.tsx')
        );

        routes.push(
          createRouteEntry(normalizedPath, inferRouteType(normalizedPath, typeOverrides), 'filesystem', {
            name: generateRouteName(normalizedPath),
            filePath,
            isDynamic: isDynamicRoute(normalizedPath),
            params: extractPathParams(normalizedPath),
          })
        );
      }

      // Recurse into subdirectories
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const entryPath = path.join(dirPath, entry.name);
        if (shouldExclude(entryPath)) continue;

        // Skip route groups (parentheses)
        if (entry.name.startsWith('(') && entry.name.endsWith(')')) {
          // Route groups don't add to the URL path
          scanDirectory(entryPath, routePath);
          continue;
        }

        // Skip @-prefixed parallel routes
        if (entry.name.startsWith('@')) {
          continue;
        }

        // Skip _-prefixed private folders
        if (entry.name.startsWith('_')) {
          continue;
        }

        // Handle dynamic segments
        let segmentPath: string;
        if (entry.name.startsWith('[') && entry.name.endsWith(']')) {
          segmentPath = `${routePath}/${entry.name}`;
        } else {
          segmentPath = `${routePath}/${entry.name}`;
        }

        scanDirectory(entryPath, segmentPath);
      }
    } catch (err) {
      errors.push(`Error scanning ${dirPath}: ${err}`);
    }
  }

  scanDirectory(appPath, '');

  return { routes, errors, sources: ['filesystem'] };
}

// ============================================================================
// Pages Router Scanner
// ============================================================================

/**
 * Scans Next.js pages router directory for routes.
 */
export function scanPagesRouter(
  projectRoot: string,
  pagesDir: string = 'pages',
  excludePatterns: string[] = DEFAULT_EXCLUDE_PATTERNS,
  typeOverrides?: Record<string, RouteType>
): RouteScanResult {
  const routes: RouteEntry[] = [];
  const errors: string[] = [];
  const pagesPath = path.join(projectRoot, pagesDir);

  if (!fs.existsSync(pagesPath)) {
    return { routes, errors: [], sources: [] };
  }

  function shouldExclude(filePath: string): boolean {
    const relativePath = path.relative(projectRoot, filePath);
    return excludePatterns.some((pattern) => {
      if (pattern.includes('*')) {
        const regex = new RegExp(
          pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*')
        );
        return regex.test(relativePath);
      }
      return relativePath.includes(pattern);
    });
  }

  function scanDirectory(dirPath: string, routePath: string): void {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(dirPath, entry.name);
        if (shouldExclude(entryPath)) continue;

        if (entry.isFile()) {
          // Check for route file extension
          const ext = path.extname(entry.name);
          if (!ROUTE_EXTENSIONS.includes(ext)) continue;

          // Get base name without extension
          const baseName = path.basename(entry.name, ext);

          // Skip special Next.js files
          if (NON_ROUTE_FILES.includes(baseName)) continue;

          // Skip _app, _document, _error
          if (baseName.startsWith('_')) continue;

          // Build route path
          let normalizedPath: string;
          if (baseName === 'index') {
            normalizedPath = routePath === '' ? '/' : routePath;
          } else {
            normalizedPath = `${routePath}/${baseName}`;
          }

          const filePath = path.relative(projectRoot, entryPath);

          routes.push(
            createRouteEntry(normalizedPath, inferRouteType(normalizedPath, typeOverrides), 'filesystem', {
              name: generateRouteName(normalizedPath),
              filePath,
              isDynamic: isDynamicRoute(normalizedPath),
              params: extractPathParams(normalizedPath),
            })
          );
        } else if (entry.isDirectory()) {
          // Skip api directory (handled separately)
          if (entry.name === 'api') continue;

          // Handle dynamic segments
          const segmentPath = `${routePath}/${entry.name}`;
          scanDirectory(entryPath, segmentPath);
        }
      }
    } catch (err) {
      errors.push(`Error scanning ${dirPath}: ${err}`);
    }
  }

  scanDirectory(pagesPath, '');

  return { routes, errors, sources: ['filesystem'] };
}

// ============================================================================
// Main Scanner
// ============================================================================

/**
 * Scans a Next.js project for routes.
 */
export function scanRoutes(config: RouteScannerConfig): RouteScanResult {
  const {
    projectRoot,
    scanAppRouter: shouldScanApp = true,
    scanPagesRouter: shouldScanPages = true,
    appDir = 'app',
    pagesDir = 'pages',
    configuredRoutes = [],
    excludePatterns = DEFAULT_EXCLUDE_PATTERNS,
    typeOverrides,
  } = config;

  const allRoutes: RouteEntry[] = [];
  const allErrors: string[] = [];
  const allSources: RouteSource[] = [];

  // Scan app router
  if (shouldScanApp) {
    const appResult = scanAppRouter(projectRoot, appDir, excludePatterns, typeOverrides);
    allRoutes.push(...appResult.routes);
    allErrors.push(...appResult.errors);
    if (appResult.routes.length > 0) {
      allSources.push('filesystem');
    }
  }

  // Scan pages router
  if (shouldScanPages) {
    const pagesResult = scanPagesRouter(projectRoot, pagesDir, excludePatterns, typeOverrides);
    allRoutes.push(...pagesResult.routes);
    allErrors.push(...pagesResult.errors);
    if (pagesResult.routes.length > 0 && !allSources.includes('filesystem')) {
      allSources.push('filesystem');
    }
  }

  // Add configured routes
  if (configuredRoutes.length > 0) {
    allRoutes.push(...configuredRoutes);
    if (!allSources.includes('config')) {
      allSources.push('config');
    }
  }

  // Deduplicate and sort routes
  const routeMap = new Map<string, RouteEntry>();
  for (const route of allRoutes) {
    // Prefer filesystem routes over config routes
    if (!routeMap.has(route.path) || route.source === 'filesystem') {
      routeMap.set(route.path, route);
    }
  }

  // Sort routes deterministically by path
  const sortedRoutes = Array.from(routeMap.values()).sort((a, b) =>
    a.path.localeCompare(b.path)
  );

  return {
    routes: sortedRoutes,
    errors: allErrors,
    sources: allSources,
  };
}

/**
 * Creates a complete route inventory for a project.
 */
export function createRouteInventory(
  config: RouteScannerConfig
): RouteInventory {
  const result = scanRoutes(config);

  return RouteInventorySchema.parse({
    schemaVersion: 1,
    projectRoot: config.projectRoot,
    routes: result.routes,
    generatedAt: new Date().toISOString(),
    sources: result.sources.length > 0 ? result.sources : ['filesystem'],
  });
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Creates a route scanner with default configuration.
 */
export function createRouteScanner(
  projectRoot: string,
  options?: Partial<Omit<RouteScannerConfig, 'projectRoot'>>
): {
  scan: () => RouteScanResult;
  createInventory: () => RouteInventory;
} {
  const config: RouteScannerConfig = {
    projectRoot,
    ...options,
  };

  return {
    scan: () => scanRoutes(config),
    createInventory: () => createRouteInventory(config),
  };
}

/**
 * Validates and parses a route entry.
 */
export function parseRouteEntry(data: unknown): RouteEntry {
  return RouteEntrySchema.parse(data);
}

/**
 * Validates and parses a route inventory.
 */
export function parseRouteInventory(data: unknown): RouteInventory {
  return RouteInventorySchema.parse(data);
}
