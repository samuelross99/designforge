'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import type {
  PageDesignSpec,
  PageDesignStatus,
  FeedbackThread,
  RegenerationScope,
} from '../../lib/types/page-designer';
import type { SitemapPage } from '../../lib/types/site-plan';
import PageDesignEditor from './PageDesignEditor';

// =============================================================================
// Types
// =============================================================================

interface PageDesignerDashboardProps {
  runId: string;
  pages: PageDesignSpec[];
  onRefresh: () => void;
}

type ViewMode = 'grid' | 'list';
type SortBy = 'path' | 'status' | 'lastModified';
type FilterStatus = 'all' | PageDesignStatus;

interface PageSummary {
  id: string;
  title: string;
  path: string;
  status: PageDesignStatus;
  feedbackCount: number;
  openFeedbackCount: number;
  lastModifiedAt?: string;
  generatedAt?: string;
  approvedAt?: string;
}

// =============================================================================
// Constants
// =============================================================================

const STATUS_CONFIG: Record<PageDesignStatus, { label: string; color: string; icon: string }> = {
  pending: {
    label: 'Pending',
    color: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
    icon: '...',
  },
  generating: {
    label: 'Generating',
    color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    icon: '',
  },
  regenerating: {
    label: 'Regenerating',
    color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    icon: '',
  },
  draft: {
    label: 'Draft',
    color: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    icon: '',
  },
  feedback: {
    label: 'Has Feedback',
    color: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
    icon: '',
  },
  approved: {
    label: 'Approved',
    color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    icon: '',
  },
  exported: {
    label: 'Exported',
    color: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
    icon: '',
  },
};

// =============================================================================
// Hooks
// =============================================================================

function usePageDesigner(runId: string) {
  const [pages, setPages] = useState<PageDesignSpec[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState<Set<string>>(new Set());

  const fetchPages = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/pages`);
      if (!response.ok) throw new Error('Failed to fetch pages');
      const data = await response.json();
      setPages(data.pages || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  const initializePages = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/pages`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to initialize pages');
      const data = await response.json();
      setPages(data.pages || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  const generatePage = useCallback(async (pageId: string, options?: {
    designDepth?: 'quick' | 'standard' | 'comprehensive';
    designStyle?: string;
  }) => {
    try {
      setGenerating(prev => new Set(prev).add(pageId));
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      if (!response.ok) throw new Error('Failed to generate page');
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setGenerating(prev => {
        const next = new Set(prev);
        next.delete(pageId);
        return next;
      });
    }
  }, [runId, fetchPages]);

  const regeneratePage = useCallback(async (pageId: string, input: {
    scope: RegenerationScope;
    instructions: string;
    targetSectionId?: string;
    keepElements?: string[];
    feedbackIds?: string[];
  }) => {
    try {
      setGenerating(prev => new Set(prev).add(pageId));
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error('Failed to regenerate page');
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Regeneration failed');
    } finally {
      setGenerating(prev => {
        const next = new Set(prev);
        next.delete(pageId);
        return next;
      });
    }
  }, [runId, fetchPages]);

  const approvePage = useCallback(async (pageId: string, options?: {
    reviewer?: string;
    comments?: string;
  }) => {
    try {
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to approve page');
      }
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
      throw err;
    }
  }, [runId, fetchPages]);

  const revokeApproval = useCallback(async (pageId: string, reason?: string) => {
    try {
      const url = new URL(`/api/runs/${runId}/pages/${pageId}/approve`, window.location.origin);
      if (reason) url.searchParams.set('reason', reason);

      const response = await fetch(url.toString(), {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to revoke approval');
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Revoke failed');
    }
  }, [runId, fetchPages]);

  const addFeedback = useCallback(async (pageId: string, input: {
    text: string;
    author: string;
    type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
    priority?: 'low' | 'medium' | 'high' | 'critical';
    parentThreadId?: string;
  }) => {
    try {
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error('Failed to add feedback');
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Feedback failed');
    }
  }, [runId, fetchPages]);

  const updateFeedbackStatus = useCallback(async (pageId: string, input: {
    threadId: string;
    status?: 'open' | 'resolved' | 'wont-fix';
    commentId?: string;
    commentStatus?: 'open' | 'resolved' | 'wont-fix' | 'deferred';
  }) => {
    try {
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/feedback`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error('Failed to update feedback');
      await fetchPages();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  }, [runId, fetchPages]);

  const generateAssets = useCallback(async (pageId: string, options?: {
    assetIds?: string[];
    assetType?: 'images' | 'videos' | 'all';
    imageModel?: 'nano-banana' | 'nano-banana-pro';
    videoModel?: 'veo-3.1' | 'veo-3.1-fast';
  }) => {
    try {
      setGenerating(prev => new Set(prev).add(pageId));
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to generate assets');
      }
      await fetchPages();
      return await response.json();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset generation failed');
      throw err;
    } finally {
      setGenerating(prev => {
        const next = new Set(prev);
        next.delete(pageId);
        return next;
      });
    }
  }, [runId, fetchPages]);

  const getAssets = useCallback(async (pageId: string) => {
    try {
      const response = await fetch(`/api/runs/${runId}/pages/${pageId}/assets`);
      if (!response.ok) throw new Error('Failed to fetch assets');
      return await response.json();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch assets');
      throw err;
    }
  }, [runId]);

  const batchApprove = useCallback(async (options?: {
    pageIds?: string[];
    reviewer?: string;
    comments?: string;
    skipQualityGates?: boolean;
  }) => {
    try {
      const response = await fetch(`/api/runs/${runId}/pages/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to batch approve');
      }
      await fetchPages();
      return await response.json();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch approval failed');
      throw err;
    }
  }, [runId, fetchPages]);

  const exportPages = useCallback(async (options?: {
    format?: 'json' | 'zip';
    includeAll?: boolean;
    includePreviews?: boolean;
  }) => {
    try {
      const params = new URLSearchParams();
      if (options?.format) params.set('format', options.format);
      if (options?.includeAll) params.set('includeAll', 'true');
      if (options?.includePreviews) params.set('includePreviews', 'true');

      const response = await fetch(`/api/runs/${runId}/pages/export?${params.toString()}`);
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to export pages');
      }
      const result = await response.json();
      await fetchPages(); // Refresh to show exported status
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
      throw err;
    }
  }, [runId, fetchPages]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  return {
    pages,
    loading,
    error,
    generating,
    fetchPages,
    initializePages,
    generatePage,
    regeneratePage,
    approvePage,
    revokeApproval,
    addFeedback,
    updateFeedbackStatus,
    generateAssets,
    getAssets,
    batchApprove,
    exportPages,
  };
}

// =============================================================================
// Sub-Components
// =============================================================================

function StatusBadge({ status }: { status: PageDesignStatus }) {
  const config = STATUS_CONFIG[status];
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded border ${config.color}`}>
      {config.icon && <span className="animate-spin">{config.icon}</span>}
      {config.label}
    </span>
  );
}

function ProgressSummary({ pages }: { pages: PageSummary[] }) {
  const stats = useMemo(() => {
    const counts: Record<PageDesignStatus, number> = {
      pending: 0,
      generating: 0,
      regenerating: 0,
      draft: 0,
      feedback: 0,
      approved: 0,
      exported: 0,
    };
    pages.forEach(p => counts[p.status]++);
    return counts;
  }, [pages]);

  const total = pages.length;
  const complete = stats.approved + stats.exported;
  const inProgress = stats.generating + stats.regenerating;
  const needsWork = stats.draft + stats.feedback;

  return (
    <div className="grid grid-cols-4 gap-4">
      <div className="bg-gray-800/50 rounded-lg p-4">
        <div className="text-2xl font-bold text-white">{total}</div>
        <div className="text-sm text-gray-400">Total Pages</div>
      </div>
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
        <div className="text-2xl font-bold text-emerald-400">{complete}</div>
        <div className="text-sm text-gray-400">Approved</div>
      </div>
      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
        <div className="text-2xl font-bold text-amber-400">{needsWork}</div>
        <div className="text-sm text-gray-400">Need Review</div>
      </div>
      <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
        <div className="text-2xl font-bold text-blue-400">{inProgress}</div>
        <div className="text-sm text-gray-400">In Progress</div>
      </div>
    </div>
  );
}

function PageGridCard({
  page,
  isGenerating,
  onView,
  onGenerate,
  onApprove,
}: {
  page: PageSummary;
  isGenerating: boolean;
  onView: () => void;
  onGenerate: () => void;
  onApprove: () => void;
}) {
  return (
    <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 hover:border-gray-600 transition-colors group">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-white truncate">{page.title}</h3>
          <p className="text-xs text-gray-500 font-mono truncate">{page.path}</p>
        </div>
        <StatusBadge status={page.status} />
      </div>

      {/* Feedback indicator */}
      {page.feedbackCount > 0 && (
        <div className="flex items-center gap-2 text-xs text-gray-400 mb-3">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
          </svg>
          <span>
            {page.openFeedbackCount > 0 ? (
              <span className="text-violet-400">{page.openFeedbackCount} open</span>
            ) : (
              'All resolved'
            )}
            <span className="text-gray-600 ml-1">({page.feedbackCount} total)</span>
          </span>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
        {page.status === 'pending' && (
          <button
            onClick={onGenerate}
            disabled={isGenerating}
            className="flex-1 btn btn-primary text-xs py-1.5"
          >
            {isGenerating ? 'Generating...' : 'Generate'}
          </button>
        )}
        {(page.status === 'draft' || page.status === 'feedback') && (
          <>
            <button onClick={onView} className="flex-1 btn btn-ghost text-xs py-1.5">
              Edit
            </button>
            {page.openFeedbackCount === 0 && (
              <button onClick={onApprove} className="flex-1 btn btn-primary text-xs py-1.5">
                Approve
              </button>
            )}
          </>
        )}
        {page.status === 'approved' && (
          <button onClick={onView} className="flex-1 btn btn-ghost text-xs py-1.5">
            View
          </button>
        )}
        {(page.status === 'generating' || page.status === 'regenerating') && (
          <div className="flex-1 text-center text-xs text-blue-400">
            <span className="inline-block w-4 h-4 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin mr-2" />
            Processing...
          </div>
        )}
      </div>
    </div>
  );
}

function PageListRow({
  page,
  isGenerating,
  onView,
  onGenerate,
  onApprove,
}: {
  page: PageSummary;
  isGenerating: boolean;
  onView: () => void;
  onGenerate: () => void;
  onApprove: () => void;
}) {
  return (
    <tr className="hover:bg-gray-800/50 group">
      <td className="py-3 px-4">
        <div>
          <div className="font-medium text-white">{page.title}</div>
          <div className="text-xs text-gray-500 font-mono">{page.path}</div>
        </div>
      </td>
      <td className="py-3 px-4">
        <StatusBadge status={page.status} />
      </td>
      <td className="py-3 px-4 text-sm text-gray-400">
        {page.feedbackCount > 0 ? (
          <span>
            {page.openFeedbackCount > 0 && (
              <span className="text-violet-400">{page.openFeedbackCount} open</span>
            )}
            {page.openFeedbackCount > 0 && page.feedbackCount > page.openFeedbackCount && ' / '}
            {page.feedbackCount - page.openFeedbackCount > 0 && (
              <span className="text-gray-500">{page.feedbackCount - page.openFeedbackCount} resolved</span>
            )}
          </span>
        ) : (
          <span className="text-gray-600">-</span>
        )}
      </td>
      <td className="py-3 px-4 text-sm text-gray-500">
        {page.lastModifiedAt ? new Date(page.lastModifiedAt).toLocaleDateString() : '-'}
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
          {page.status === 'pending' && (
            <button
              onClick={onGenerate}
              disabled={isGenerating}
              className="btn btn-primary text-xs py-1"
            >
              {isGenerating ? '...' : 'Generate'}
            </button>
          )}
          {(page.status === 'draft' || page.status === 'feedback' || page.status === 'approved') && (
            <button onClick={onView} className="btn btn-ghost text-xs py-1">
              {page.status === 'approved' ? 'View' : 'Edit'}
            </button>
          )}
          {(page.status === 'draft' || page.status === 'feedback') && page.openFeedbackCount === 0 && (
            <button onClick={onApprove} className="btn btn-primary text-xs py-1">
              Approve
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function FilterBar({
  viewMode,
  setViewMode,
  sortBy,
  setSortBy,
  filterStatus,
  setFilterStatus,
  searchQuery,
  setSearchQuery,
}: {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  sortBy: SortBy;
  setSortBy: (sort: SortBy) => void;
  filterStatus: FilterStatus;
  setFilterStatus: (status: FilterStatus) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4">
      {/* Search */}
      <div className="flex-1 min-w-[200px]">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search pages..."
          className="input w-full text-sm"
        />
      </div>

      {/* Status filter */}
      <select
        value={filterStatus}
        onChange={(e) => setFilterStatus(e.target.value as FilterStatus)}
        className="input text-sm"
      >
        <option value="all">All Statuses</option>
        <option value="pending">Pending</option>
        <option value="draft">Draft</option>
        <option value="feedback">Has Feedback</option>
        <option value="approved">Approved</option>
      </select>

      {/* Sort */}
      <select
        value={sortBy}
        onChange={(e) => setSortBy(e.target.value as SortBy)}
        className="input text-sm"
      >
        <option value="path">Sort by Path</option>
        <option value="status">Sort by Status</option>
        <option value="lastModified">Sort by Modified</option>
      </select>

      {/* View toggle */}
      <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
        <button
          onClick={() => setViewMode('grid')}
          className={`p-1.5 rounded ${viewMode === 'grid' ? 'bg-violet-500 text-white' : 'text-gray-400 hover:text-white'}`}
          title="Grid view"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
        </button>
        <button
          onClick={() => setViewMode('list')}
          className={`p-1.5 rounded ${viewMode === 'list' ? 'bg-violet-500 text-white' : 'text-gray-400 hover:text-white'}`}
          title="List view"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function BulkActionsBar({
  pages,
  onGenerateAll,
  onApproveAll,
  isGenerating,
}: {
  pages: PageSummary[];
  onGenerateAll: () => void;
  onApproveAll: () => void;
  isGenerating: boolean;
}) {
  const pendingCount = pages.filter(p => p.status === 'pending').length;
  const readyToApproveCount = pages.filter(
    p => (p.status === 'draft' || p.status === 'feedback') && p.openFeedbackCount === 0
  ).length;

  if (pendingCount === 0 && readyToApproveCount === 0) return null;

  return (
    <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4 flex items-center justify-between">
      <div className="text-sm text-gray-300">
        <span className="text-violet-400 font-medium">Bulk Actions:</span>{' '}
        {pendingCount > 0 && <span>{pendingCount} pages ready to generate</span>}
        {pendingCount > 0 && readyToApproveCount > 0 && ' | '}
        {readyToApproveCount > 0 && <span>{readyToApproveCount} pages ready to approve</span>}
      </div>
      <div className="flex items-center gap-2">
        {pendingCount > 0 && (
          <button
            onClick={onGenerateAll}
            disabled={isGenerating}
            className="btn btn-primary text-sm"
          >
            {isGenerating ? 'Generating...' : `Generate All (${pendingCount})`}
          </button>
        )}
        {readyToApproveCount > 0 && (
          <button
            onClick={onApproveAll}
            className="btn btn-primary text-sm"
          >
            Approve All ({readyToApproveCount})
          </button>
        )}
      </div>
    </div>
  );
}

function ExportPanel({
  pages,
  onExport,
  onBatchApprove,
  isExporting,
}: {
  pages: PageSummary[];
  onExport: (options?: { format?: 'json' | 'zip'; includeAll?: boolean; includePreviews?: boolean }) => Promise<unknown>;
  onBatchApprove: (options?: { skipQualityGates?: boolean }) => Promise<unknown>;
  isExporting: boolean;
}) {
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportResult, setExportResult] = useState<{ success: boolean; data?: unknown; error?: string } | null>(null);
  const [includeAll, setIncludeAll] = useState(false);
  const [includePreviews, setIncludePreviews] = useState(false);

  const approvedCount = pages.filter(p => p.status === 'approved').length;
  const exportedCount = pages.filter(p => p.status === 'exported').length;
  const readyToApproveCount = pages.filter(
    p => (p.status === 'draft' || p.status === 'feedback') && p.openFeedbackCount === 0
  ).length;

  const totalReadyForExport = approvedCount + exportedCount;

  if (totalReadyForExport === 0 && readyToApproveCount === 0) return null;

  const handleExport = async () => {
    try {
      const result = await onExport({
        format: 'json',
        includeAll,
        includePreviews,
      });
      setExportResult({ success: true, data: result });
    } catch (err) {
      setExportResult({ success: false, error: err instanceof Error ? err.message : 'Export failed' });
    }
  };

  const handleBatchApprove = async () => {
    try {
      await onBatchApprove();
      setShowExportModal(false);
    } catch {
      // Error is handled by hook
    }
  };

  const downloadExport = () => {
    if (!exportResult?.data) return;
    const blob = new Blob([JSON.stringify(exportResult.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `page-designs-export-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 flex items-center justify-between">
        <div className="text-sm text-gray-300">
          <span className="text-emerald-400 font-medium">Export Ready:</span>{' '}
          <span>{totalReadyForExport} approved pages ready to export</span>
          {readyToApproveCount > 0 && (
            <span className="text-gray-500 ml-2">({readyToApproveCount} more can be approved)</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {readyToApproveCount > 0 && (
            <button
              onClick={handleBatchApprove}
              className="btn btn-ghost text-sm border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10"
            >
              Approve & Add ({readyToApproveCount})
            </button>
          )}
          <button
            onClick={() => setShowExportModal(true)}
            disabled={totalReadyForExport === 0}
            className="btn btn-primary text-sm bg-emerald-600 hover:bg-emerald-700"
          >
            Export All ({totalReadyForExport})
          </button>
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-lg w-full">
            <div className="p-4 border-b border-gray-800 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Export Page Designs
              </h3>
              <button
                onClick={() => {
                  setShowExportModal(false);
                  setExportResult(null);
                }}
                className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-4">
              {!exportResult ? (
                <>
                  <div className="bg-gray-800/50 rounded-lg p-4">
                    <div className="text-sm text-gray-400 mb-2">Export Summary</div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-2xl font-bold text-emerald-400">{approvedCount}</div>
                        <div className="text-xs text-gray-500">Approved Pages</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold text-cyan-400">{exportedCount}</div>
                        <div className="text-xs text-gray-500">Previously Exported</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="flex items-center gap-3 p-3 bg-gray-800/30 rounded-lg cursor-pointer hover:bg-gray-800/50">
                      <input
                        type="checkbox"
                        checked={includeAll}
                        onChange={(e) => setIncludeAll(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                      />
                      <div>
                        <div className="text-sm text-white">Include all pages</div>
                        <div className="text-xs text-gray-500">Export drafts and pending pages too</div>
                      </div>
                    </label>

                    <label className="flex items-center gap-3 p-3 bg-gray-800/30 rounded-lg cursor-pointer hover:bg-gray-800/50">
                      <input
                        type="checkbox"
                        checked={includePreviews}
                        onChange={(e) => setIncludePreviews(e.target.checked)}
                        className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                      />
                      <div>
                        <div className="text-sm text-white">Include preview HTML</div>
                        <div className="text-xs text-gray-500">Add preview screenshots to export</div>
                      </div>
                    </label>
                  </div>

                  <div className="flex justify-end gap-3 pt-4">
                    <button
                      onClick={() => setShowExportModal(false)}
                      className="btn btn-ghost"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleExport}
                      disabled={isExporting || totalReadyForExport === 0}
                      className="btn btn-primary bg-emerald-600 hover:bg-emerald-700"
                    >
                      {isExporting ? 'Exporting...' : 'Export as JSON'}
                    </button>
                  </div>
                </>
              ) : exportResult.success ? (
                <>
                  <div className="text-center py-4">
                    <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <h4 className="text-lg font-medium text-white mb-2">Export Complete!</h4>
                    <p className="text-sm text-gray-400">
                      Your page designs have been exported successfully.
                    </p>
                  </div>

                  <div className="flex justify-center gap-3 pt-4">
                    <button
                      onClick={() => {
                        setShowExportModal(false);
                        setExportResult(null);
                      }}
                      className="btn btn-ghost"
                    >
                      Close
                    </button>
                    <button
                      onClick={downloadExport}
                      className="btn btn-primary bg-emerald-600 hover:bg-emerald-700"
                    >
                      Download JSON
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-center py-4">
                    <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                      <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </div>
                    <h4 className="text-lg font-medium text-white mb-2">Export Failed</h4>
                    <p className="text-sm text-red-400">{exportResult.error}</p>
                  </div>

                  <div className="flex justify-center gap-3 pt-4">
                    <button
                      onClick={() => setExportResult(null)}
                      className="btn btn-primary"
                    >
                      Try Again
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function PageDesignerDashboard({
  runId,
  pages: initialPages,
  onRefresh,
}: PageDesignerDashboardProps) {
  const {
    pages,
    loading,
    error,
    generating,
    fetchPages,
    initializePages,
    generatePage,
    approvePage,
    batchApprove,
    exportPages,
  } = usePageDesigner(runId);

  const [isExporting, setIsExporting] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortBy>('path');
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [fullPageDesign, setFullPageDesign] = useState<PageDesignSpec | null>(null);
  const [isLoadingPageDesign, setIsLoadingPageDesign] = useState(false);

  // Fetch full page design when a page is selected for editing
  useEffect(() => {
    if (!selectedPage) {
      setFullPageDesign(null);
      return;
    }

    const fetchFullPageDesign = async () => {
      setIsLoadingPageDesign(true);
      try {
        const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}`);
        if (res.ok) {
          const data = await res.json();
          setFullPageDesign(data.page);
        }
      } catch (error) {
        console.error('Failed to fetch full page design:', error);
      } finally {
        setIsLoadingPageDesign(false);
      }
    };

    fetchFullPageDesign();
  }, [selectedPage, runId]);

  // Get selected page design (full design if loaded, fallback to summary)
  const selectedPageDesign = useMemo(() => {
    if (!selectedPage) return null;
    if (fullPageDesign && fullPageDesign.id === selectedPage) return fullPageDesign;
    return pages.find(p => p.id === selectedPage) || null;
  }, [selectedPage, pages, fullPageDesign]);

  // Helper to refetch full page design after changes
  const refetchFullPageDesign = useCallback(async () => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}`);
      if (res.ok) {
        const data = await res.json();
        setFullPageDesign(data.page);
      }
    } catch (error) {
      console.error('Failed to refetch full page design:', error);
    }
  }, [selectedPage, runId]);

  // Editor handlers
  const handleEditorUpdate = useCallback(async (updates: Partial<PageDesignSpec>) => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      if (res.ok) {
        // Refetch full design first to ensure fresh data is in state before onRefresh triggers re-render
        await refetchFullPageDesign();
        onRefresh();
      }
    } catch (error) {
      console.error('Failed to update page design:', error);
    }
  }, [runId, selectedPage, onRefresh, refetchFullPageDesign]);

  const handleEditorRegenerate = useCallback(async (
    scope: RegenerationScope,
    instructions: string,
    options?: { targetSectionId?: string; keepElements?: string[]; feedbackIds?: string[] }
  ) => {
    if (!selectedPage) return;
    setIsRegenerating(true);
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, instructions, ...options }),
      });
      if (res.ok) {
        // Refetch full design first to ensure fresh data is in state before onRefresh triggers re-render
        await refetchFullPageDesign();
        onRefresh();
      }
    } catch (error) {
      console.error('Failed to regenerate page design:', error);
    } finally {
      setIsRegenerating(false);
    }
  }, [runId, selectedPage, onRefresh, refetchFullPageDesign]);

  const handleEditorAddFeedback = useCallback(async (input: {
    text: string;
    author: string;
    type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
    priority?: 'low' | 'medium' | 'high' | 'critical';
    parentThreadId?: string;
  }) => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.ok) {
        // Refetch full design first to ensure fresh data is in state before onRefresh triggers re-render
        await refetchFullPageDesign();
        onRefresh();
      }
    } catch (error) {
      console.error('Failed to add feedback:', error);
    }
  }, [runId, selectedPage, onRefresh, refetchFullPageDesign]);

  const handleEditorUpdateFeedback = useCallback(async (input: {
    threadId: string;
    status?: 'open' | 'resolved' | 'wont-fix';
  }) => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}/feedback/${input.threadId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: input.status }),
      });
      if (res.ok) {
        // Refetch full design first to ensure fresh data is in state before onRefresh triggers re-render
        await refetchFullPageDesign();
        onRefresh();
      }
    } catch (error) {
      console.error('Failed to update feedback:', error);
    }
  }, [runId, selectedPage, onRefresh, refetchFullPageDesign]);

  const handleEditorApprove = useCallback(async (options?: { reviewer?: string; comments?: string }) => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options || {}),
      });
      if (res.ok) {
        onRefresh();
        setSelectedPage(null);
      }
    } catch (error) {
      console.error('Failed to approve page:', error);
    }
  }, [runId, selectedPage, onRefresh]);

  const handleEditorRegenerateAsset = useCallback(async (
    assetId: string,
    assetType: 'image' | 'video',
    guidance: string
  ) => {
    if (!selectedPage) return;
    try {
      const res = await fetch(`/api/runs/${runId}/pages/${selectedPage}/assets/${assetId}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetType, guidance }),
      });
      if (res.ok) {
        // Refetch full design first to ensure fresh data is in state before onRefresh triggers re-render
        await refetchFullPageDesign();
        onRefresh();
      }
    } catch (error) {
      console.error('Failed to regenerate asset:', error);
    }
  }, [runId, selectedPage, onRefresh, refetchFullPageDesign]);

  // Convert full pages to summaries
  const pageSummaries: PageSummary[] = useMemo(() => {
    return pages.map(p => ({
      id: p.id,
      title: p.pageName || p.sitemapPagePath,
      path: p.sitemapPagePath,
      status: p.status,
      feedbackCount: p.feedback?.length || 0,
      openFeedbackCount: p.feedback?.filter(f => f.status === 'open').length || 0,
      lastModifiedAt: p.lastModifiedAt,
      generatedAt: p.generatedAt,
      approvedAt: p.approvedAt,
    }));
  }, [pages]);

  // Filter and sort pages
  const filteredPages = useMemo(() => {
    let result = [...pageSummaries];

    // Filter by search
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        p => p.title.toLowerCase().includes(query) || p.path.toLowerCase().includes(query)
      );
    }

    // Filter by status
    if (filterStatus !== 'all') {
      result = result.filter(p => p.status === filterStatus);
    }

    // Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case 'path':
          return a.path.localeCompare(b.path);
        case 'status':
          return a.status.localeCompare(b.status);
        case 'lastModified':
          return (b.lastModifiedAt || '').localeCompare(a.lastModifiedAt || '');
        default:
          return 0;
      }
    });

    return result;
  }, [pageSummaries, searchQuery, filterStatus, sortBy]);

  const handleGenerateAll = async () => {
    const pending = pageSummaries.filter(p => p.status === 'pending');
    for (const page of pending) {
      await generatePage(page.id);
    }
  };

  const handleApproveAll = async () => {
    const ready = pageSummaries.filter(
      p => (p.status === 'draft' || p.status === 'feedback') && p.openFeedbackCount === 0
    );
    for (const page of ready) {
      try {
        await approvePage(page.id);
      } catch {
        // Continue with other pages
      }
    }
  };

  const handleExport = async (options?: { format?: 'json' | 'zip'; includeAll?: boolean; includePreviews?: boolean }) => {
    setIsExporting(true);
    try {
      return await exportPages(options);
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchApprove = async (options?: { skipQualityGates?: boolean }) => {
    try {
      return await batchApprove(options);
    } catch {
      // Error handled by hook
    }
  };

  if (loading && pages.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400">Loading page designs...</p>
        </div>
      </div>
    );
  }

  if (pages.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-white mb-2">No Page Designs Yet</h3>
        <p className="text-gray-400 mb-6 max-w-md mx-auto">
          Initialize page designs from the approved sitemap to start creating visual designs for each page.
        </p>
        <button onClick={initializePages} className="btn btn-primary">
          Initialize Page Designs
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Page Designer</h2>
          <p className="text-sm text-gray-400">
            Design and customize each page in your sitemap
          </p>
        </div>
        <button onClick={fetchPages} className="btn btn-ghost text-sm">
          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </button>
      </div>

      {/* Error display */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Progress summary */}
      <ProgressSummary pages={pageSummaries} />

      {/* Bulk actions */}
      <BulkActionsBar
        pages={pageSummaries}
        onGenerateAll={handleGenerateAll}
        onApproveAll={handleApproveAll}
        isGenerating={generating.size > 0}
      />

      {/* Export panel */}
      <ExportPanel
        pages={pageSummaries}
        onExport={handleExport}
        onBatchApprove={handleBatchApprove}
        isExporting={isExporting}
      />

      {/* Filters */}
      <div className="card">
        <FilterBar
          viewMode={viewMode}
          setViewMode={setViewMode}
          sortBy={sortBy}
          setSortBy={setSortBy}
          filterStatus={filterStatus}
          setFilterStatus={setFilterStatus}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
        />
      </div>

      {/* Pages */}
      <div className="card">
        {filteredPages.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            No pages match your filters
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPages.map(page => (
              <PageGridCard
                key={page.id}
                page={page}
                isGenerating={generating.has(page.id)}
                onView={() => setSelectedPage(page.id)}
                onGenerate={() => generatePage(page.id)}
                onApprove={() => approvePage(page.id)}
              />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                  <th className="pb-3 px-4 font-medium">Page</th>
                  <th className="pb-3 px-4 font-medium">Status</th>
                  <th className="pb-3 px-4 font-medium">Feedback</th>
                  <th className="pb-3 px-4 font-medium">Last Modified</th>
                  <th className="pb-3 px-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filteredPages.map(page => (
                  <PageListRow
                    key={page.id}
                    page={page}
                    isGenerating={generating.has(page.id)}
                    onView={() => setSelectedPage(page.id)}
                    onGenerate={() => generatePage(page.id)}
                    onApprove={() => approvePage(page.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Page Design Editor */}
      {selectedPage && selectedPageDesign && (
        <PageDesignEditor
          runId={runId}
          pageDesign={selectedPageDesign}
          onClose={() => setSelectedPage(null)}
          onUpdate={handleEditorUpdate}
          onRegenerate={handleEditorRegenerate}
          onAddFeedback={handleEditorAddFeedback}
          onUpdateFeedback={handleEditorUpdateFeedback}
          onApprove={handleEditorApprove}
          onRegenerateAsset={handleEditorRegenerateAsset}
          isRegenerating={isRegenerating}
        />
      )}
    </div>
  );
}

export default PageDesignerDashboard;
