/**
 * DesignForge Sitemap Tree
 *
 * Tree data structure for representing discovered site structure.
 * Supports hierarchical organization and real-time updates.
 *
 * @module designforge/lib/crawl/sitemap-tree
 */

import type { DiscoveredLink, CrawlProgress, RouteType } from './link-crawler';

// =============================================================================
// Types
// =============================================================================

export type NodeStatus = 'discovered' | 'crawling' | 'crawled' | 'queued' | 'captured' | 'failed';

export interface SitemapTreeNode {
  /** URL path segment (e.g., 'about' for /about) */
  segment: string;
  /** Full path from root (e.g., '/about/team') */
  path: string;
  /** Full URL */
  url?: string;
  /** Page status */
  status: NodeStatus;
  /** Depth from root */
  depth: number;
  /** Inferred route type */
  routeType?: RouteType;
  /** Link text from first discovery */
  linkText?: string;
  /** Whether this is a dynamic route pattern */
  isDynamic?: boolean;
  /** The pattern for dynamic routes */
  dynamicPattern?: string;
  /** Number of instances for dynamic routes (e.g., 3 blog posts) */
  instanceCount?: number;
  /** Number of links found on this page */
  linksFoundCount?: number;
  /** Error message if failed */
  error?: string;
  /** Child nodes */
  children: SitemapTreeNode[];
  /** Whether node is expanded in UI */
  expanded?: boolean;
}

export interface SitemapTree {
  /** Root node (/) */
  root: SitemapTreeNode;
  /** Current crawl progress */
  progress: CrawlProgress;
  /** Timestamp of last update */
  lastUpdated: string;
  /** Total unique paths */
  totalPaths: number;
  /** Map of path to node for quick lookup */
  pathIndex: Map<string, SitemapTreeNode>;
}

// =============================================================================
// Tree Builder
// =============================================================================

/**
 * Build a sitemap tree from discovered links.
 */
export function buildSitemapTree(links: DiscoveredLink[], progress: CrawlProgress): SitemapTree {
  // Create root node
  const root: SitemapTreeNode = {
    segment: '',
    path: '/',
    status: 'discovered',
    depth: 0,
    children: [],
    expanded: true,
  };

  const pathIndex = new Map<string, SitemapTreeNode>();
  pathIndex.set('/', root);

  // Track dynamic route instances
  const dynamicInstances = new Map<string, number>();

  // Sort links by path for consistent tree building
  const sortedLinks = [...links].sort((a, b) => a.path.localeCompare(b.path));

  for (const link of sortedLinks) {
    // Handle dynamic routes - increment instance count
    if (link.isDynamic && link.dynamicPattern) {
      const count = dynamicInstances.get(link.dynamicPattern) || 0;
      dynamicInstances.set(link.dynamicPattern, count + 1);
    }

    // Build path to this node
    const pathToUse = link.isDynamic && link.dynamicPattern ? link.dynamicPattern : link.path;
    const segments = pathToUse.split('/').filter(Boolean);

    let currentNode = root;
    let currentPath = '';

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      currentPath += '/' + segment;

      // Check if child exists
      let child = currentNode.children.find((c) => c.segment === segment);

      if (!child) {
        // Create new node
        child = {
          segment,
          path: currentPath,
          status: 'discovered',
          depth: i + 1,
          children: [],
          expanded: i < 2, // Expand first two levels by default
        };
        currentNode.children.push(child);
        pathIndex.set(currentPath, child);
      }

      // Update with link info if this is the target path
      if (currentPath === pathToUse || currentPath === link.path) {
        child.url = link.url;
        child.status = mapLinkStatus(link.status);
        child.routeType = link.inferredType;
        child.linkText = link.linkText || child.linkText;
        child.isDynamic = link.isDynamic;
        child.dynamicPattern = link.dynamicPattern;
        child.linksFoundCount = link.linksFoundCount;
        child.error = link.error;

        // Update instance count for dynamic routes
        if (link.isDynamic && link.dynamicPattern) {
          child.instanceCount = dynamicInstances.get(link.dynamicPattern);
        }
      }

      currentNode = child;
    }
  }

  // Find root page status if exists
  const rootLink = links.find((l) => l.path === '/');
  if (rootLink) {
    root.url = rootLink.url;
    root.status = mapLinkStatus(rootLink.status);
    root.routeType = rootLink.inferredType;
    root.linkText = rootLink.linkText;
    root.linksFoundCount = rootLink.linksFoundCount;
  }

  // Sort children at each level
  sortNodeChildren(root);

  return {
    root,
    progress,
    lastUpdated: new Date().toISOString(),
    totalPaths: pathIndex.size,
    pathIndex,
  };
}

/**
 * Update an existing tree with a new link.
 */
export function updateTreeWithLink(
  tree: SitemapTree,
  link: DiscoveredLink,
  progress: CrawlProgress
): SitemapTree {
  const pathToUse = link.isDynamic && link.dynamicPattern ? link.dynamicPattern : link.path;

  // Check if node already exists
  let node = tree.pathIndex.get(pathToUse);

  if (!node) {
    // Build path to this node
    const segments = pathToUse.split('/').filter(Boolean);
    let currentNode = tree.root;
    let currentPath = '';

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      currentPath += '/' + segment;

      let child = currentNode.children.find((c) => c.segment === segment);

      if (!child) {
        child = {
          segment,
          path: currentPath,
          status: 'discovered',
          depth: i + 1,
          children: [],
          expanded: i < 2,
        };
        currentNode.children.push(child);
        tree.pathIndex.set(currentPath, child);
      }

      currentNode = child;
    }

    node = currentNode;
  }

  // Update node with link info
  node.url = link.url;
  node.status = mapLinkStatus(link.status);
  node.routeType = link.inferredType;
  node.linkText = link.linkText || node.linkText;
  node.isDynamic = link.isDynamic;
  node.dynamicPattern = link.dynamicPattern;
  node.linksFoundCount = link.linksFoundCount;
  node.error = link.error;

  // Update instance count for dynamic routes
  if (link.isDynamic && link.dynamicPattern) {
    node.instanceCount = (node.instanceCount || 0) + 1;
  }

  // Update progress and timestamp
  tree.progress = progress;
  tree.lastUpdated = new Date().toISOString();
  tree.totalPaths = tree.pathIndex.size;

  return tree;
}

/**
 * Serialize tree for API response (without pathIndex).
 */
export function serializeTree(tree: SitemapTree): Omit<SitemapTree, 'pathIndex'> & { pathIndex?: never } {
  const { pathIndex, ...rest } = tree;
  return rest;
}

/**
 * Create an empty tree.
 */
export function createEmptyTree(): SitemapTree {
  const root: SitemapTreeNode = {
    segment: '',
    path: '/',
    status: 'discovered',
    depth: 0,
    children: [],
    expanded: true,
  };

  return {
    root,
    progress: {
      discovered: 0,
      crawled: 0,
      queued: 0,
      failed: 0,
    },
    lastUpdated: new Date().toISOString(),
    totalPaths: 1,
    pathIndex: new Map([['/', root]]),
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Map link status to node status.
 */
function mapLinkStatus(linkStatus: DiscoveredLink['status']): NodeStatus {
  return linkStatus as NodeStatus;
}

/**
 * Sort children of a node recursively.
 * Priority: routes without dynamic segments first, then alphabetically.
 */
function sortNodeChildren(node: SitemapTreeNode): void {
  node.children.sort((a, b) => {
    // Static routes before dynamic
    if (a.isDynamic !== b.isDynamic) {
      return a.isDynamic ? 1 : -1;
    }
    // Alphabetical
    return a.segment.localeCompare(b.segment);
  });

  // Recurse
  for (const child of node.children) {
    sortNodeChildren(child);
  }
}

/**
 * Flatten tree to array of nodes (for rendering).
 */
export function flattenTree(
  tree: SitemapTree,
  includeCollapsed: boolean = true
): SitemapTreeNode[] {
  const result: SitemapTreeNode[] = [];

  function traverse(node: SitemapTreeNode): void {
    result.push(node);

    if (node.expanded || includeCollapsed) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }

  traverse(tree.root);
  return result;
}

/**
 * Get statistics from tree.
 */
export function getTreeStats(tree: SitemapTree): {
  totalPages: number;
  crawled: number;
  queued: number;
  failed: number;
  byType: Record<RouteType, number>;
  dynamicRoutes: number;
  maxDepth: number;
} {
  const stats = {
    totalPages: 0,
    crawled: 0,
    queued: 0,
    failed: 0,
    byType: {
      landing: 0,
      content: 0,
      listing: 0,
      detail: 0,
      form: 0,
      utility: 0,
      unknown: 0,
    } as Record<RouteType, number>,
    dynamicRoutes: 0,
    maxDepth: 0,
  };

  function traverse(node: SitemapTreeNode): void {
    if (node.url) {
      stats.totalPages++;

      if (node.status === 'crawled' || node.status === 'captured') {
        stats.crawled++;
      } else if (node.status === 'queued') {
        stats.queued++;
      } else if (node.status === 'failed') {
        stats.failed++;
      }

      if (node.routeType) {
        stats.byType[node.routeType]++;
      }

      if (node.isDynamic) {
        stats.dynamicRoutes++;
      }

      stats.maxDepth = Math.max(stats.maxDepth, node.depth);
    }

    for (const child of node.children) {
      traverse(child);
    }
  }

  traverse(tree.root);
  return stats;
}

/**
 * Find node by path.
 */
export function findNode(tree: SitemapTree, path: string): SitemapTreeNode | undefined {
  return tree.pathIndex.get(path);
}

/**
 * Update node status by path.
 */
export function updateNodeStatus(
  tree: SitemapTree,
  path: string,
  status: NodeStatus,
  extraData?: Partial<SitemapTreeNode>
): boolean {
  const node = tree.pathIndex.get(path);
  if (!node) return false;

  node.status = status;
  if (extraData) {
    Object.assign(node, extraData);
  }

  tree.lastUpdated = new Date().toISOString();
  return true;
}
