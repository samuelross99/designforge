/**
 * Data Sources Index
 *
 * Exports all data sources for the Dynamic Route Resolver and provides
 * a helper function to register all default data sources.
 *
 * @module designforge/lib/crawl/data-sources
 */

import type { DynamicRouteDataSource, DynamicRouteResolver } from '../dynamic-route-resolver';
import { createRunsDataSource, createRunPageDataSource } from './runs-data-source';
import {
  createProjectsDataSource,
  createSettingsProjectDataSource,
  getProjectNames,
} from './projects-data-source';

// Re-export individual data source creators
export {
  createRunsDataSource,
  createRunPageDataSource,
  createProjectsDataSource,
  createSettingsProjectDataSource,
  getProjectNames,
};

/**
 * Options for registering default data sources.
 */
export interface RegisterDataSourcesOptions {
  /** Custom projects directory (default: 'qa/projects') */
  projectsDir?: string;
  /** Include nested dynamic route sources (e.g., [pageId]) */
  includeNested?: boolean;
}

/**
 * Create all default data sources for DesignForge routes.
 */
export function createDefaultDataSources(
  options: RegisterDataSourcesOptions = {}
): DynamicRouteDataSource[] {
  const { projectsDir, includeNested = false } = options;
  const sources: DynamicRouteDataSource[] = [];

  // Runs data sources
  sources.push(createRunsDataSource());
  if (includeNested) {
    sources.push(createRunPageDataSource());
  }

  // Projects data sources
  sources.push(createProjectsDataSource(projectsDir));
  sources.push(createSettingsProjectDataSource(projectsDir));

  return sources;
}

/**
 * Register all default data sources with a resolver.
 */
export function registerDefaultDataSources(
  resolver: DynamicRouteResolver,
  options: RegisterDataSourcesOptions = {}
): void {
  const sources = createDefaultDataSources(options);
  resolver.registerDataSources(sources);
  console.log(
    '[DataSources] Registered',
    sources.length,
    'default data sources'
  );
}

/**
 * Create and configure a resolver with default data sources.
 * This is a convenience function for quick setup.
 */
export async function createConfiguredResolver(
  options: RegisterDataSourcesOptions = {}
): Promise<DynamicRouteResolver> {
  const { createResolver } = await import('../dynamic-route-resolver');
  const resolver = createResolver();
  registerDefaultDataSources(resolver, options);
  return resolver;
}
