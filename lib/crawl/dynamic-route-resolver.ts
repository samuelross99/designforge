/**
 * Dynamic Route Resolver
 *
 * Resolves Next.js bracket notation in URLs (e.g., /runs/[id], /projects/[name])
 * to actual URLs by substituting example values from registered data sources.
 *
 * @module designforge/lib/crawl/dynamic-route-resolver
 */

// =============================================================================
// Types
// =============================================================================

/**
 * A data source that provides example values for a specific dynamic segment.
 */
export interface DynamicRouteDataSource {
  /** The bracket pattern to match (e.g., '[id]', '[name]', '[slug]') */
  pattern: string;
  /** Regex pattern to match the parent path where this segment appears */
  parentPathPattern: RegExp;
  /** Function to retrieve an example value for the segment */
  getExampleValue(): Promise<string | null>;
  /** Optional priority (higher priority sources are checked first) */
  priority?: number;
}

/**
 * Result of resolving a dynamic route.
 */
export interface ResolvedRoute {
  /** Original URL with bracket notation */
  originalUrl: string;
  /** Resolved URL with actual values */
  resolvedUrl: string;
  /** Segments that were resolved */
  resolvedSegments: Array<{
    pattern: string;
    value: string;
  }>;
}

/**
 * Cache entry for resolved values.
 */
interface CacheEntry {
  value: string | null;
  timestamp: number;
}

// =============================================================================
// Constants
// =============================================================================

/** Regex to detect bracket notation in URL paths */
const BRACKET_NOTATION_REGEX = /\[([^\]]+)\]/g;

/** Regex to detect catch-all routes */
const CATCH_ALL_REGEX = /\[\.{3}([^\]]+)\]/;

/** Default cache TTL in milliseconds (5 minutes) */
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;

// =============================================================================
// Dynamic Route Resolver Class
// =============================================================================

/**
 * Resolves Next.js dynamic route segments to actual values.
 */
export class DynamicRouteResolver {
  private dataSources: DynamicRouteDataSource[] = [];
  private cache: Map<string, CacheEntry> = new Map();
  private cacheTtlMs: number;

  constructor(options: { cacheTtlMs?: number } = {}) {
    this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  }

  /**
   * Register a data source for resolving dynamic segments.
   */
  registerDataSource(source: DynamicRouteDataSource): void {
    this.dataSources.push(source);
    // Sort by priority (higher first)
    this.dataSources.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  }

  /**
   * Register multiple data sources at once.
   */
  registerDataSources(sources: DynamicRouteDataSource[]): void {
    for (const source of sources) {
      this.registerDataSource(source);
    }
  }

  /**
   * Check if a URL contains bracket notation.
   */
  hasBracketNotation(url: string): boolean {
    return BRACKET_NOTATION_REGEX.test(url);
  }

  /**
   * Check if a URL contains catch-all notation (not supported).
   */
  hasCatchAllNotation(url: string): boolean {
    return CATCH_ALL_REGEX.test(url);
  }

  /**
   * Check if a URL is an API route.
   */
  isApiRoute(url: string): boolean {
    try {
      const pathname = new URL(url, 'http://localhost').pathname;
      return pathname.startsWith('/api/') || pathname.startsWith('/api');
    } catch {
      return url.startsWith('/api/') || url.startsWith('/api');
    }
  }

  /**
   * Resolve a URL with bracket notation to an actual URL.
   * Returns null if resolution is not possible.
   */
  async resolveUrl(url: string): Promise<ResolvedRoute | null> {
    // Skip API routes
    if (this.isApiRoute(url)) {
      console.log('[DynamicRouteResolver] Skipping API route:', url);
      return null;
    }

    // Skip catch-all routes (not supported)
    if (this.hasCatchAllNotation(url)) {
      console.log('[DynamicRouteResolver] Skipping catch-all route:', url);
      return null;
    }

    // If no bracket notation, return as-is
    if (!this.hasBracketNotation(url)) {
      return {
        originalUrl: url,
        resolvedUrl: url,
        resolvedSegments: [],
      };
    }

    // Parse the URL into segments
    let pathname: string;
    try {
      pathname = new URL(url, 'http://localhost').pathname;
    } catch {
      pathname = url;
    }

    const segments = pathname.split('/').filter(Boolean);
    const resolvedSegments: Array<{ pattern: string; value: string }> = [];
    let currentPath = '';

    // Process each segment
    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];

      if (BRACKET_NOTATION_REGEX.test(segment)) {
        // Reset regex state
        BRACKET_NOTATION_REGEX.lastIndex = 0;

        // Find a data source that can resolve this segment
        const match = segment.match(BRACKET_NOTATION_REGEX);
        if (!match) {
          console.log('[DynamicRouteResolver] Could not parse bracket notation:', segment);
          return null;
        }

        const bracketPattern = match[0]; // e.g., '[id]'
        const resolved = await this.resolveSegment(bracketPattern, currentPath);

        if (resolved === null) {
          console.log('[DynamicRouteResolver] Could not resolve segment:', {
            segment,
            pattern: bracketPattern,
            parentPath: currentPath,
          });
          return null;
        }

        segments[i] = resolved;
        resolvedSegments.push({ pattern: bracketPattern, value: resolved });
      }

      currentPath = '/' + segments.slice(0, i + 1).join('/');
    }

    const resolvedUrl = '/' + segments.join('/');

    return {
      originalUrl: url,
      resolvedUrl,
      resolvedSegments,
    };
  }

  /**
   * Resolve a single dynamic segment using registered data sources.
   */
  private async resolveSegment(pattern: string, parentPath: string): Promise<string | null> {
    // Check cache first
    const cacheKey = `${parentPath}:${pattern}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheTtlMs) {
      return cached.value;
    }

    // Find matching data source
    for (const source of this.dataSources) {
      if (source.pattern !== pattern) continue;
      if (!source.parentPathPattern.test(parentPath)) continue;

      try {
        const value = await source.getExampleValue();

        // Cache the result
        this.cache.set(cacheKey, {
          value,
          timestamp: Date.now(),
        });

        if (value !== null) {
          console.log('[DynamicRouteResolver] Resolved segment:', {
            pattern,
            parentPath,
            value,
          });
          return value;
        }
      } catch (error) {
        console.warn('[DynamicRouteResolver] Data source error:', {
          pattern,
          parentPath,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    // Cache negative result too
    this.cache.set(cacheKey, {
      value: null,
      timestamp: Date.now(),
    });

    return null;
  }

  /**
   * Clear the resolver cache.
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get the number of registered data sources.
   */
  getDataSourceCount(): number {
    return this.dataSources.length;
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let _resolverInstance: DynamicRouteResolver | null = null;

/**
 * Get the singleton resolver instance.
 */
export function getResolver(): DynamicRouteResolver {
  if (!_resolverInstance) {
    _resolverInstance = new DynamicRouteResolver();
  }
  return _resolverInstance;
}

/**
 * Create a new resolver instance (for testing or isolated use).
 */
export function createResolver(options?: { cacheTtlMs?: number }): DynamicRouteResolver {
  return new DynamicRouteResolver(options);
}
