'use client';

import { useState, useEffect, useCallback } from 'react';

// =============================================================================
// Types
// =============================================================================

type NodeStatus = 'discovered' | 'crawling' | 'crawled' | 'queued' | 'captured' | 'failed';
type RouteType = 'landing' | 'content' | 'listing' | 'detail' | 'form' | 'utility' | 'unknown';
type Breakpoint = 'mobile' | 'tablet' | 'desktop' | 'wide';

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

interface PageScreenshots {
  pagePath: string;
  pageName: string;
  breakpoints: {
    mobile?: string;
    tablet?: string;
    desktop?: string;
    wide?: string;
  };
}

interface SitemapTreeProps {
  runId: string;
  isRunning?: boolean;
  targetUrl?: string;
}

// =============================================================================
// Modal Components
// =============================================================================

interface ScreenshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  screenshotUrl: string;
  pagePath: string;
  breakpoint: string;
}

function ScreenshotModal({ isOpen, onClose, screenshotUrl, pagePath, breakpoint }: ScreenshotModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-w-[90vw] max-h-[90vh] bg-[#1a1d29] rounded-lg border border-gray-700 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700">
          <div>
            <h3 className="text-white font-semibold">{pagePath}</h3>
            <p className="text-sm text-gray-400 capitalize">{breakpoint} viewport</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Screenshot */}
        <div className="overflow-auto max-h-[calc(90vh-80px)]">
          <img
            src={screenshotUrl}
            alt={`Screenshot of ${pagePath} at ${breakpoint}`}
            className="max-w-full h-auto"
          />
        </div>
      </div>
    </div>
  );
}

interface PagePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  pageUrl: string;
  pagePath: string;
}

function PagePreviewModal({ isOpen, onClose, pageUrl, pagePath }: PagePreviewModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-[90vw] h-[90vh] bg-[#1a1d29] rounded-lg border border-gray-700 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 flex-shrink-0">
          <div>
            <h3 className="text-white font-semibold">{pagePath}</h3>
            <a
              href={pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-violet-400 hover:text-violet-300"
            >
              {pageUrl} <span className="text-xs">&#8599;</span>
            </a>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Iframe */}
        <div className="flex-1 bg-white">
          <iframe
            src={pageUrl}
            className="w-full h-full border-0"
            title={`Preview of ${pagePath}`}
          />
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Screenshot Icon Component
// =============================================================================

interface ScreenshotIconProps {
  url?: string;
  breakpoint: Breakpoint;
  pagePath: string;
  onClick: () => void;
}

function ScreenshotIcon({ url, breakpoint, pagePath, onClick }: ScreenshotIconProps) {
  if (!url) {
    return (
      <span className="w-6 h-6 flex items-center justify-center text-gray-600" title={`No ${breakpoint} screenshot`}>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
        </svg>
      </span>
    );
  }

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="w-6 h-6 flex items-center justify-center text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 rounded transition-colors"
      title={`View ${breakpoint} screenshot for ${pagePath}`}
    >
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    </button>
  );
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
// Collect All Paths from Tree
// =============================================================================

function collectPaths(node: SitemapTreeNode, paths: string[] = []): string[] {
  paths.push(node.path);
  for (const child of node.children) {
    collectPaths(child, paths);
  }
  return paths;
}

// =============================================================================
// Tree Row Component (Table-based)
// =============================================================================

interface TreeRowProps {
  node: SitemapTreeNode;
  depth: number;
  screenshots: Record<string, PageScreenshots>;
  targetUrl: string;
  onScreenshotClick: (url: string, pagePath: string, breakpoint: string) => void;
  onPageClick: (pageUrl: string, pagePath: string) => void;
  expandedPaths: Set<string>;
  onToggle: (path: string) => void;
}

function TreeRow({
  node,
  depth,
  screenshots,
  targetUrl,
  onScreenshotClick,
  onPageClick,
  expandedPaths,
  onToggle,
}: TreeRowProps) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedPaths.has(node.path);
  const pageScreenshots = screenshots[node.path]?.breakpoints || {};

  const displayName = node.segment || '/ (home)';
  const statusIcon = getStatusIcon(node.status);
  const statusColor = getStatusColor(node.status);
  const routeLabel = getRouteTypeLabel(node.routeType);

  // Build full URL
  const fullUrl = node.url || `${targetUrl}${node.path}`;

  return (
    <>
      <tr className="hover:bg-[#2a2f3f] transition-colors group">
        {/* Page Path Column */}
        <td className="px-3 py-2">
          <div className="flex items-center">
            {/* Indentation */}
            <span style={{ width: depth * 20 }} className="inline-block" />

            {/* Expand/collapse */}
            {hasChildren ? (
              <button
                onClick={() => onToggle(node.path)}
                className="w-5 h-5 flex items-center justify-center text-gray-400 hover:text-white mr-1"
              >
                {isExpanded ? '\u25BC' : '\u25B6'}
              </button>
            ) : (
              <span className="w-5 h-5 mr-1" />
            )}

            {/* Clickable page path */}
            <button
              onClick={() => onPageClick(fullUrl, node.path)}
              className="text-gray-200 font-mono text-sm hover:text-violet-400 hover:underline text-left"
              title={`Preview ${node.path}`}
            >
              {displayName}
            </button>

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
          </div>
        </td>

        {/* Status Column */}
        <td className="px-3 py-2 text-center">
          <span
            className="text-sm"
            style={{ color: statusColor }}
            title={node.status}
          >
            {statusIcon}
          </span>
        </td>

        {/* Mobile Screenshot */}
        <td className="px-2 py-2 text-center">
          <ScreenshotIcon
            url={pageScreenshots.mobile}
            breakpoint="mobile"
            pagePath={node.path}
            onClick={() => pageScreenshots.mobile && onScreenshotClick(pageScreenshots.mobile, node.path, 'mobile')}
          />
        </td>

        {/* Tablet Screenshot */}
        <td className="px-2 py-2 text-center">
          <ScreenshotIcon
            url={pageScreenshots.tablet}
            breakpoint="tablet"
            pagePath={node.path}
            onClick={() => pageScreenshots.tablet && onScreenshotClick(pageScreenshots.tablet, node.path, 'tablet')}
          />
        </td>

        {/* Desktop Screenshot */}
        <td className="px-2 py-2 text-center">
          <ScreenshotIcon
            url={pageScreenshots.desktop}
            breakpoint="desktop"
            pagePath={node.path}
            onClick={() => pageScreenshots.desktop && onScreenshotClick(pageScreenshots.desktop, node.path, 'desktop')}
          />
        </td>

        {/* Wide Screenshot */}
        <td className="px-2 py-2 text-center">
          <ScreenshotIcon
            url={pageScreenshots.wide}
            breakpoint="wide"
            pagePath={node.path}
            onClick={() => pageScreenshots.wide && onScreenshotClick(pageScreenshots.wide, node.path, 'wide')}
          />
        </td>
      </tr>

      {/* Children */}
      {hasChildren && isExpanded && node.children.map((child) => (
        <TreeRow
          key={child.path}
          node={child}
          depth={depth + 1}
          screenshots={screenshots}
          targetUrl={targetUrl}
          onScreenshotClick={onScreenshotClick}
          onPageClick={onPageClick}
          expandedPaths={expandedPaths}
          onToggle={onToggle}
        />
      ))}
    </>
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

export function SitemapTree({ runId, isRunning = false, targetUrl = '' }: SitemapTreeProps) {
  const [treeData, setTreeData] = useState<SitemapTreeData | null>(null);
  const [screenshots, setScreenshots] = useState<Record<string, PageScreenshots>>({});
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set(['/']));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [screenshotModal, setScreenshotModal] = useState<{
    isOpen: boolean;
    url: string;
    pagePath: string;
    breakpoint: string;
  }>({ isOpen: false, url: '', pagePath: '', breakpoint: '' });

  const [pageModal, setPageModal] = useState<{
    isOpen: boolean;
    url: string;
    pagePath: string;
  }>({ isOpen: false, url: '', pagePath: '' });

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
        setTreeData(data.tree);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sitemap');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  // Fetch screenshots
  const fetchScreenshots = useCallback(async () => {
    try {
      const response = await fetch(`/api/runs/${runId}/screenshots`);
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.screenshots) {
          setScreenshots(data.screenshots);
        }
      }
    } catch (err) {
      console.error('Failed to fetch screenshots:', err);
    }
  }, [runId]);

  // Initial fetch
  useEffect(() => {
    fetchSitemap();
    fetchScreenshots();
  }, [fetchSitemap, fetchScreenshots]);

  // Poll for updates when running
  useEffect(() => {
    if (!isRunning) return;

    const interval = setInterval(() => {
      fetchSitemap();
      fetchScreenshots();
    }, 2000);
    return () => clearInterval(interval);
  }, [isRunning, fetchSitemap, fetchScreenshots]);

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

  // Expand all paths
  const expandAll = () => {
    if (!treeData) return;
    const allPaths = collectPaths(treeData.root);
    setExpandedPaths(new Set(allPaths));
  };

  // Collapse all paths
  const collapseAll = () => {
    setExpandedPaths(new Set(['/']));
  };

  // Handle screenshot click
  const handleScreenshotClick = (url: string, pagePath: string, breakpoint: string) => {
    setScreenshotModal({ isOpen: true, url, pagePath, breakpoint });
  };

  // Handle page click
  const handlePageClick = (url: string, pagePath: string) => {
    setPageModal({ isOpen: true, url, pagePath });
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

  const screenshotCount = Object.values(screenshots).reduce(
    (sum, page) => sum + Object.keys(page.breakpoints).length, 0
  );

  return (
    <div className="bg-[#1a1d29] rounded-lg border border-gray-700">
      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-700 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">Site Structure</h3>
          <p className="text-sm text-gray-400">
            {treeData.totalPaths} pages discovered{screenshotCount > 0 && ` \u2022 ${screenshotCount} screenshots`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={expandAll}
            className="px-3 py-1 text-xs text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
          >
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className="px-3 py-1 text-xs text-gray-400 hover:text-white hover:bg-gray-700 rounded transition-colors"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Progress */}
      <div className="px-4 pt-4">
        <ProgressBar progress={treeData.progress} />
      </div>

      {/* Table */}
      <div className="px-4 pb-4 max-h-[500px] overflow-auto">
        <table className="w-full">
          <thead className="text-left text-xs text-gray-400 border-b border-gray-700 sticky top-0 bg-[#1a1d29]">
            <tr>
              <th className="px-3 py-2 font-medium">Page</th>
              <th className="px-3 py-2 font-medium text-center w-16">Status</th>
              <th className="px-2 py-2 font-medium text-center w-12" title="Mobile (375px)">
                <span className="hidden sm:inline">Mobile</span>
                <span className="sm:hidden">M</span>
              </th>
              <th className="px-2 py-2 font-medium text-center w-12" title="Tablet (768px)">
                <span className="hidden sm:inline">Tablet</span>
                <span className="sm:hidden">T</span>
              </th>
              <th className="px-2 py-2 font-medium text-center w-12" title="Desktop (1280px)">
                <span className="hidden sm:inline">Desktop</span>
                <span className="sm:hidden">D</span>
              </th>
              <th className="px-2 py-2 font-medium text-center w-12" title="Wide (1920px)">
                <span className="hidden sm:inline">Wide</span>
                <span className="sm:hidden">W</span>
              </th>
            </tr>
          </thead>
          <tbody className="text-sm">
            <TreeRow
              node={treeData.root}
              depth={0}
              screenshots={screenshots}
              targetUrl={targetUrl}
              onScreenshotClick={handleScreenshotClick}
              onPageClick={handlePageClick}
              expandedPaths={expandedPaths}
              onToggle={handleToggle}
            />
          </tbody>
        </table>
      </div>

      {/* Screenshot Modal */}
      <ScreenshotModal
        isOpen={screenshotModal.isOpen}
        onClose={() => setScreenshotModal({ ...screenshotModal, isOpen: false })}
        screenshotUrl={screenshotModal.url}
        pagePath={screenshotModal.pagePath}
        breakpoint={screenshotModal.breakpoint}
      />

      {/* Page Preview Modal */}
      <PagePreviewModal
        isOpen={pageModal.isOpen}
        onClose={() => setPageModal({ ...pageModal, isOpen: false })}
        pageUrl={pageModal.url}
        pagePath={pageModal.pagePath}
      />
    </div>
  );
}

export default SitemapTree;
