'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  PageDesignSpec,
  RegenerationScope,
} from '../../lib/types/page-designer';

export interface UsePageDesignerOptions {
  runId: string;
}

export interface UsePageDesignerReturn {
  pages: PageDesignSpec[];
  loading: boolean;
  error: string | null;
  generating: Set<string>;
  fetchPages: () => Promise<void>;
  initializePages: () => Promise<void>;
  generatePage: (
    pageId: string,
    options?: {
      designDepth?: 'quick' | 'standard' | 'comprehensive';
      designStyle?: string;
    }
  ) => Promise<void>;
  regeneratePage: (
    pageId: string,
    input: {
      scope: RegenerationScope;
      instructions: string;
      targetSectionId?: string;
      keepElements?: string[];
      feedbackIds?: string[];
    }
  ) => Promise<void>;
  approvePage: (
    pageId: string,
    options?: {
      reviewer?: string;
      comments?: string;
    }
  ) => Promise<void>;
  revokeApproval: (pageId: string, reason?: string) => Promise<void>;
  addFeedback: (
    pageId: string,
    input: {
      text: string;
      author: string;
      type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
      priority?: 'low' | 'medium' | 'high' | 'critical';
      parentThreadId?: string;
    }
  ) => Promise<void>;
  updateFeedbackStatus: (
    pageId: string,
    input: {
      threadId: string;
      status?: 'open' | 'resolved' | 'wont-fix';
      commentId?: string;
      commentStatus?: 'open' | 'resolved' | 'wont-fix' | 'deferred';
    }
  ) => Promise<void>;
  generateAssets: (
    pageId: string,
    options?: {
      assetIds?: string[];
      assetType?: 'images' | 'videos' | 'all';
      imageModel?: 'nano-banana' | 'nano-banana-pro';
      videoModel?: 'veo-3.1' | 'veo-3.1-fast';
    }
  ) => Promise<unknown>;
  getAssets: (pageId: string) => Promise<unknown>;
  batchApprove: (options?: {
    pageIds?: string[];
    reviewer?: string;
    comments?: string;
    skipQualityGates?: boolean;
  }) => Promise<unknown>;
  exportPages: (options?: {
    format?: 'json' | 'zip';
    includeAll?: boolean;
    includePreviews?: boolean;
  }) => Promise<unknown>;
}

export function usePageDesigner({ runId }: UsePageDesignerOptions): UsePageDesignerReturn {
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

  const generatePage = useCallback(
    async (
      pageId: string,
      options?: {
        designDepth?: 'quick' | 'standard' | 'comprehensive';
        designStyle?: string;
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const regeneratePage = useCallback(
    async (
      pageId: string,
      input: {
        scope: RegenerationScope;
        instructions: string;
        targetSectionId?: string;
        keepElements?: string[];
        feedbackIds?: string[];
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const approvePage = useCallback(
    async (
      pageId: string,
      options?: {
        reviewer?: string;
        comments?: string;
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const revokeApproval = useCallback(
    async (pageId: string, reason?: string) => {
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
    },
    [runId, fetchPages]
  );

  const addFeedback = useCallback(
    async (
      pageId: string,
      input: {
        text: string;
        author: string;
        type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
        priority?: 'low' | 'medium' | 'high' | 'critical';
        parentThreadId?: string;
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const updateFeedbackStatus = useCallback(
    async (
      pageId: string,
      input: {
        threadId: string;
        status?: 'open' | 'resolved' | 'wont-fix';
        commentId?: string;
        commentStatus?: 'open' | 'resolved' | 'wont-fix' | 'deferred';
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const generateAssets = useCallback(
    async (
      pageId: string,
      options?: {
        assetIds?: string[];
        assetType?: 'images' | 'videos' | 'all';
        imageModel?: 'nano-banana' | 'nano-banana-pro';
        videoModel?: 'veo-3.1' | 'veo-3.1-fast';
      }
    ) => {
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
    },
    [runId, fetchPages]
  );

  const getAssets = useCallback(
    async (pageId: string) => {
      try {
        const response = await fetch(`/api/runs/${runId}/pages/${pageId}/assets`);
        if (!response.ok) throw new Error('Failed to fetch assets');
        return await response.json();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch assets');
        throw err;
      }
    },
    [runId]
  );

  const batchApprove = useCallback(
    async (options?: {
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
    },
    [runId, fetchPages]
  );

  const exportPages = useCallback(
    async (options?: {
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
    },
    [runId, fetchPages]
  );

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
