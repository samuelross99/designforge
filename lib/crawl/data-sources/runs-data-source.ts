/**
 * Runs Data Source
 *
 * Provides example run IDs for resolving /runs/[id]/* dynamic routes.
 * Uses the RunManager to fetch available runs.
 *
 * @module designforge/lib/crawl/data-sources/runs-data-source
 */

import type { DynamicRouteDataSource } from '../dynamic-route-resolver';

/**
 * Data source for resolving [id] in /runs/[id]/* routes.
 */
export function createRunsDataSource(): DynamicRouteDataSource {
  let cachedRunId: string | null = null;
  let cacheTime = 0;
  const CACHE_TTL_MS = 60000; // 1 minute cache

  return {
    pattern: '[id]',
    // Match paths that are exactly /runs or /runs/
    parentPathPattern: /^\/runs\/?$/,
    priority: 100, // High priority for runs

    async getExampleValue(): Promise<string | null> {
      // Check cache
      if (cachedRunId && Date.now() - cacheTime < CACHE_TTL_MS) {
        return cachedRunId;
      }

      try {
        // Dynamic import to avoid circular dependencies
        const { runManager } = await import('../../server/run-manager');
        const result = runManager.listRuns({ limit: 1 });

        if (result.runs.length > 0) {
          cachedRunId = result.runs[0].id;
          cacheTime = Date.now();
          console.log('[RunsDataSource] Found run ID:', cachedRunId);
          return cachedRunId;
        }

        console.log('[RunsDataSource] No runs found');
        return null;
      } catch (error) {
        console.error('[RunsDataSource] Error fetching runs:', error);
        return null;
      }
    },
  };
}

/**
 * Data source for resolving [pageId] in /runs/[id]/pages/[pageId]/* routes.
 * This is a placeholder for nested dynamic routes if needed.
 */
export function createRunPageDataSource(): DynamicRouteDataSource {
  return {
    pattern: '[pageId]',
    // Match paths like /runs/run-xxx/pages or /runs/run-xxx/pages/
    parentPathPattern: /^\/runs\/[^/]+\/pages\/?$/,
    priority: 90,

    async getExampleValue(): Promise<string | null> {
      // For now, we don't have a way to get example page IDs
      // This could be extended to fetch from page designs
      console.log('[RunPageDataSource] Page ID resolution not implemented');
      return null;
    },
  };
}
