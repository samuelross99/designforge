'use client';

import { useState, useEffect, useCallback } from 'react';

// =============================================================================
// Types
// =============================================================================

type NodeStatus = 'discovered' | 'crawling' | 'crawled' | 'queued' | 'captured' | 'failed';
type RouteType = 'landing' | 'content' | 'listing' | 'detail' | 'form' | 'utility' | 'unknown';

interface SitemapTreeNode {
  segment: string;
  path: string;
  url?: string;
  status: NodeStatus;
  depth: number;
  routeType?: RouteType;
  linkText?: string;
  isDynamic?: boolean;
  dynamicPattern?: string;
  instanceCount?: number;
  linksFoundCount?: number;
  error?: string;
  children: SitemapTreeNode[];
  expanded?: boolean;
}

interface CrawlProgress {
  discovered: number;
  crawled: number;
  queued: number;
  failed: number;
  currentUrl?: string;
}

interface SitemapTreeData {
  root: SitemapTreeNode;
  progress: CrawlProgress;
  lastUpdated: string;
  totalPaths: number;
}

interface SitemapTreeProps {
  runId: string;
  isRunning?: boolean;
}

// =============================================================================
// Status Icons and Colors
// =============================================================================

function getStatusIcon(status: NodeStatus): string {
  switch (status) {
    case 'discovered':
      return '\u2713'; // checkmark
    case 'crawling':
      return '\uD83D\uDD04'; // arrows circling
    case 'crawled':
      return '\u2713'; // checkmark
    case 'queued':
      return '\u23F3'; // hourglass
    case 'captured':
      return '\uD83D\uDCF8'; // camera
    case 'failed':
      return '\u2717'; // X mark
    default:
      return '\u2022'; // bullet
  }
}

function getStatusColor(status: NodeStatus): string {
  switch (status) {
    case 'discovered':
      return '#10b981'; // green
    case 'crawling':
      return '#f59e0b'; // amber
    case 'crawled':
      return '#10b981'; // green
    case 'queued':
      return '#6b7280'; // gray
    case 'captured':
      return '#3b82f6'; // blue
    case 'failed':
      return '#ef4444'; // red
    default:
      return '#6b7280'; // gray
  }
}

function getRouteTypeLabel(routeType?: RouteType): string {
  if (!routeType) return '';
  const labels: Record<RouteType, string> = {
    landing: 'Landing',
    content: 'Content',
    listing: 'Listing',
    detail: 'Detail',
    form: 'Form',
    utility: 'Utility',
    unknown: '',
  };
  return labels[routeType];
}

// =============================================================================
// Tree Node Component
// =============================================================================

interface TreeNodeProps {
  node: SitemapTreeNode;
  isLast: boolean;
  prefix: string;
  onToggle: (path: string) => void;
}

function TreeNode({ node, isLast, prefix, onToggle }: TreeNodeProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = node.expanded !== false;

  const lineChar = isLast ? '\u2514' : '\u251c';
  const connector = `${prefix}${lineChar}\u2500\u2500 `;
  const childPrefix = `${prefix}${isLast ? '    ' : '\u2502   '}`;

  const displayName = node.segment || '/ (home)';
  const statusIcon = getStatusIcon(node.status);
  const statusColor = getStatusColor(node.status);
  const routeLabel = getRouteTypeLabel(node.routeType);

  return (
    <div>
      <div
        className="flex items-center py-0.5 hover:bg-[#2a2f3f] rounded cursor-pointer group"
        onClick={() => hasChildren && onToggle(node.path)}
      >
        {/* Tree structure */}
        <span className="text-gray-500 font-mono text-sm whitespace-pre">
          {node.depth === 0 ? '' : connector}
        </span>

        {/* Expand/collapse indicator */}
        {hasChildren && (
          <span className="text-gray-400 mr-1 w-4 text-center">
            {isExpanded ? '\u25BC' : '\u25B6'}
          </span>
        )}
        {!hasChildren && <span className="w-4 mr-1" />}

        {/* Page path */}
        <span className="text-gray-200 font-mono text-sm">
          {displayName}
        </span>

        {/* Dynamic route badge */}
        {node.isDynamic && node.instanceCount && node.instanceCount > 1 && (
          <span className="ml-2 px-1.5 py-0.5 text-xs bg-purple-900/50 text-purple-300 rounded">
            {node.instanceCount} pages
          </span>
        )}

        {/* Route type badge */}
        {routeLabel && (
          <span className="ml-2 px-1.5 py-0.5 text-xs bg-gray-700 text-gray-300 rounded">
            {routeLabel}
          </span>
        )}

        {/* Status indicator */}
        <span
          className="ml-auto mr-2 text-sm"
          style={{ color: statusColor }}
          title={node.status}
        >
          {statusIcon} {node.status}
        </span>

        {/* Links found count */}
        {typeof node.linksFoundCount === 'number' && (
          <span className="text-xs text-gray-500 mr-2">
            {node.linksFoundCount} links
          </span>
        )}
      </div>

      {/* Children */}
      {hasChildren && isExpanded && (
        <div>
          {node.children.map((child, index) => (
            <TreeNode
              key={child.path}
              node={child}
              isLast={index === node.children.length - 1}
              prefix={node.depth === 0 ? '' : childPrefix}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Progress Bar Component
// =============================================================================

interface ProgressBarProps {
  progress: CrawlProgress;
}

function ProgressBar({ progress }: ProgressBarProps) {
  const total = progress.discovered || 1;
  const crawledPercent = (progress.crawled / total) * 100;
  const failedPercent = (progress.failed / total) * 100;

  return (
    <div className="mb-4">
      {/* Stats row */}
      <div className="flex gap-4 text-sm mb-2">
        <span className="text-green-400">
          {progress.discovered} discovered
        </span>
        <span className="text-blue-400">
          {progress.crawled} crawled
        </span>
        <span className="text-gray-400">
          {progress.queued} queued
        </span>
        {progress.failed > 0 && (
          <span className="text-red-400">
            {progress.failed} failed
          </span>
        )}
      </div>

      {/* Progress bar */}
      <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
        <div className="h-full flex">
          <div
            className="bg-green-500 transition-all duration-300"
            style={{ width: `${crawledPercent}%` }}
          />
          <div
            className="bg-red-500 transition-all duration-300"
            style={{ width: `${failedPercent}%` }}
          />
        </div>
      </div>

      {/* Current URL */}
      {progress.currentUrl && (
        <div className="mt-2 text-xs text-gray-500 truncate">
          Crawling: {progress.currentUrl}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function SitemapTree({ runId, isRunning = false }: SitemapTreeProps) {
  const [treeData, setTreeData] = useState<SitemapTreeData | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set(['/']));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch sitemap data
  const fetchSitemap = useCallback(async () => {
    try {
      const response = await fetch(`/api/runs/${runId}/sitemap`);
      if (!response.ok) {
        if (response.status === 404) {
          setTreeData(null);
          return;
        }
        throw new Error('Failed to fetch sitemap');
      }

      const data = await response.json();
      if (data.success && data.tree) {
        // Apply expanded state from our local state
        const applyExpanded = (node: SitemapTreeNode): SitemapTreeNode => ({
          ...node,
          expanded: expandedPaths.has(node.path),
          children: node.children.map(applyExpanded),
        });

        setTreeData({
          ...data.tree,
          root: applyExpanded(data.tree.root),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sitemap');
    } finally {
      setLoading(false);
    }
  }, [runId, expandedPaths]);

  // Initial fetch
  useEffect(() => {
    fetchSitemap();
  }, [fetchSitemap]);

  // Poll for updates when running
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(fetchSitemap, 1000);
    return () => clearInterval(interval);
  }, [isRunning, fetchSitemap]);

  // Toggle node expansion
  const handleToggle = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="p-4 text-gray-400">
        Loading sitemap...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-red-400">
        Error: {error}
      </div>
    );
  }

  if (!treeData || treeData.totalPaths === 0) {
    return (
      <div className="p-4 text-gray-500">
        No pages discovered yet.
        {isRunning && <span className="ml-2 animate-pulse">Crawling...</span>}
      </div>
    );
  }

  return (
    <div className="bg-[#1a1d29] rounded-lg border border-gray-700">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-700">
        <h3 className="text-lg font-semibold text-white">Site Structure</h3>
        <p className="text-sm text-gray-400">
          {treeData.totalPaths} pages discovered
        </p>
      </div>

      {/* Progress */}
      <div className="px-4 pt-4">
        <ProgressBar progress={treeData.progress} />
      </div>

      {/* Tree */}
      <div className="px-4 pb-4 max-h-[500px] overflow-y-auto">
        <TreeNode
          node={treeData.root}
          isLast={true}
          prefix=""
          onToggle={handleToggle}
        />
      </div>
    </div>
  );
}

export default SitemapTree;
