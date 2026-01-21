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
