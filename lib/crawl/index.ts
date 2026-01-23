/**
 * DesignForge Crawl Module
 *
 * Exports for link crawling and sitemap tree functionality.
 *
 * @module designforge/lib/crawl
 */

// Link Crawler
export {
  LinkCrawler,
  crawlLinks,
  type LinkCrawlerConfig,
  type DiscoveredLink,
  type CrawlProgress,
  type CrawlResult,
  type RouteType,
} from './link-crawler';

// Sitemap Tree
export {
  buildSitemapTree,
  updateTreeWithLink,
  serializeTree,
  createEmptyTree,
  flattenTree,
  getTreeStats,
  findNode,
  updateNodeStatus,
  type SitemapTree,
  type SitemapTreeNode,
  type NodeStatus,
} from './sitemap-tree';

// Codebase Crawler
export {
  crawlCodebase,
  type DiscoveredRoute,
  type CodebaseCrawlConfig,
  type CodebaseCrawlResult,
} from './codebase-crawler';

// Dynamic Route Resolver
export {
  DynamicRouteResolver,
  getResolver,
  createResolver,
  type DynamicRouteDataSource,
  type ResolvedRoute,
} from './dynamic-route-resolver';

// Data Sources
export {
  createRunsDataSource,
  createRunPageDataSource,
  createProjectsDataSource,
  createSettingsProjectDataSource,
  getProjectNames,
  createDefaultDataSources,
  registerDefaultDataSources,
  createConfiguredResolver,
  type RegisterDataSourcesOptions,
} from './data-sources';
