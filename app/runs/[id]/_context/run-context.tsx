'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { useParams } from 'next/navigation';
import type { Sitemap, ProposedSitemapWithEdits } from '../../../../lib/types/site-plan';
import type { PageDesignSpec } from '../../../../lib/types/page-designer';

// =============================================================================
// Types
// =============================================================================

export interface PhaseDetail {
  type: 'screenshot' | 'check' | 'issue' | 'info';
  label: string;
  value?: string;
  status?: 'pass' | 'fail' | 'warning' | 'info';
  thumbnailUrl?: string;
  fullUrl?: string;
  breakpoint?: string;
  page?: string;
  issueId?: string;
  severity?: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category?: string;
  description?: string;
  element?: string;
  selector?: string;
  proposedFix?: {
    description: string;
    code?: string;
    impact?: string;
  };
}

export interface PhaseProgress {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
  progress?: number;
  message?: string;
  durationMs?: number;
  details?: PhaseDetail[];
}

export interface PlanItem {
  id: string;
  category: string;
  title: string;
  description: string;
  priority: string;
  effort: string;
  status: 'pending' | 'accepted' | 'rejected' | 'modified';
  suggestedFix: {
    description: string;
    beforeAfter?: { before: string; after: string };
  };
  userNote?: string;
  rejectionReason?: string;
}

export interface UserQuestion {
  id: string;
  question: string;
  context: string;
  type: string;
  options?: { value: string; label: string; description?: string }[];
  answer?: string;
  required: boolean;
}

export interface Plan {
  id: string;
  status: 'draft' | 'reviewing' | 'approved' | 'exported';
  items: PlanItem[];
  questions: UserQuestion[];
  summary: {
    totalItems: number;
    acceptedCount: number;
    rejectedCount: number;
    pendingCount: number;
    modifiedCount: number;
  };
}

export interface KnowledgeBaseContext {
  enabled: boolean;
  brand?: {
    name: string;
    colors: { name: string; hex: string; usage: string }[];
    typography: { role: string; fontFamily: string; weight: string; size: string }[];
    tone: string[];
    constraints: string[];
    preferences: string[];
    hasLogo: boolean;
    hasAssets: boolean;
  };
  inspirations: {
    name: string;
    sourceUrl?: string;
    notes: string;
    enabledAspects: {
      aspect: string;
      priority: 'high' | 'medium' | 'low';
      notes?: string;
    }[];
  }[];
}

export interface RunDetail {
  id: string;
  status: 'pending' | 'running' | 'paused' | 'success' | 'failed' | 'cancelled';
  config: {
    mode: string;
    targetUrl: string;
    projectName?: string;
    useKnowledgeBase?: boolean;
  };
  startedAt: string;
  endedAt?: string;
  phases: PhaseProgress[];
  issueCount: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  plan?: Plan;
  knowledgeBaseContext?: KnowledgeBaseContext;
}

// =============================================================================
// Context
// =============================================================================

interface RunContextValue {
  runId: string;
  run: RunDetail | null;
  loading: boolean;
  error: string | null;

  // Run controls
  pauseRun: () => Promise<void>;
  resumeRun: () => Promise<void>;
  cancelRun: () => Promise<void>;
  deleteRun: () => Promise<void>;
  isControlling: boolean;

  // Page designs
  pageDesigns: PageDesignSpec[];
  fetchPageDesigns: () => Promise<void>;

  // Prompt
  generatedPrompt: string | null;
  generatePrompt: () => Promise<void>;

  // Sitemap
  proposedSitemap: ProposedSitemapWithEdits | null;
  sitemapApproved: boolean;
  isRegeneratingSitemap: boolean;
  fetchProposedSitemap: () => Promise<void>;
  handleSitemapApproval: (sitemap: Sitemap, hasChanges: boolean) => Promise<void>;
  setSitemapApproved: (approved: boolean) => void;

  // Plan operations
  updateItem: (itemId: string, updates: Partial<PlanItem>) => Promise<void>;
  answerQuestion: (questionId: string, answer: string) => Promise<void>;
  regeneratePlan: () => Promise<void>;
  finalizePlan: () => Promise<void>;
  isRegenerating: boolean;

  // Modal state
  selectedScreenshot: PhaseDetail | null;
  setSelectedScreenshot: (detail: PhaseDetail | null) => void;
  selectedIssue: PhaseDetail | null;
  setSelectedIssue: (detail: PhaseDetail | null) => void;
  selectedReport: PhaseDetail | null;
  setSelectedReport: (detail: PhaseDetail | null) => void;
  reportContent: string | null;
  loadingReport: boolean;
  handleReportClick: (detail: PhaseDetail) => Promise<void>;

  // Refresh
  fetchRun: () => Promise<void>;
}

const RunContext = createContext<RunContextValue | null>(null);

export function useRun() {
  const context = useContext(RunContext);
  if (!context) {
    throw new Error('useRun must be used within a RunProvider');
  }
  return context;
}

// =============================================================================
// Provider
// =============================================================================

export function RunProvider({ children }: { children: ReactNode }) {
  const params = useParams();
  const runId = params.id as string;

  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageDesigns, setPageDesigns] = useState<PageDesignSpec[]>([]);
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(null);
  const [selectedScreenshot, setSelectedScreenshot] = useState<PhaseDetail | null>(null);
  const [selectedIssue, setSelectedIssue] = useState<PhaseDetail | null>(null);
  const [selectedReport, setSelectedReport] = useState<PhaseDetail | null>(null);
  const [reportContent, setReportContent] = useState<string | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isControlling, setIsControlling] = useState(false);
  const [proposedSitemap, setProposedSitemap] = useState<ProposedSitemapWithEdits | null>(null);
  const [sitemapApproved, setSitemapApproved] = useState(false);
  const [isRegeneratingSitemap, setIsRegeneratingSitemap] = useState(false);

  // Fetch run details
  const fetchRun = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}`);
      if (res.ok) {
        const data = await res.json();
        setRun(data.data);
        setError(null);
      } else {
        setError('Failed to fetch run');
      }
    } catch (err) {
      console.error('Failed to fetch run:', err);
      setError('Failed to fetch run');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  // Run control functions
  const pauseRun = useCallback(async () => {
    setIsControlling(true);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pause' }),
      });
      if (res.ok) {
        await fetchRun();
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to pause run');
      }
    } catch (err) {
      console.error('Failed to pause run:', err);
      alert('Failed to pause run');
    } finally {
      setIsControlling(false);
    }
  }, [runId, fetchRun]);

  const resumeRun = useCallback(async () => {
    setIsControlling(true);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resume' }),
      });
      if (res.ok) {
        await fetchRun();
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to resume run');
      }
    } catch (err) {
      console.error('Failed to resume run:', err);
      alert('Failed to resume run');
    } finally {
      setIsControlling(false);
    }
  }, [runId, fetchRun]);

  const cancelRun = useCallback(async () => {
    if (!confirm('Are you sure you want to cancel this run? This action cannot be undone.')) {
      return;
    }
    setIsControlling(true);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      if (res.ok) {
        await fetchRun();
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to cancel run');
      }
    } catch (err) {
      console.error('Failed to cancel run:', err);
      alert('Failed to cancel run');
    } finally {
      setIsControlling(false);
    }
  }, [runId, fetchRun]);

  const deleteRun = useCallback(async () => {
    if (!confirm('Are you sure you want to delete this run? This will also delete all artifacts.')) {
      return;
    }
    setIsControlling(true);
    try {
      const res = await fetch(`/api/runs/${runId}?deleteArtifacts=true`, {
        method: 'DELETE',
      });
      if (res.ok) {
        // Redirect to runs list
        window.location.href = '/runs';
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to delete run');
      }
    } catch (err) {
      console.error('Failed to delete run:', err);
      alert('Failed to delete run');
    } finally {
      setIsControlling(false);
    }
  }, [runId]);

  // Poll for updates
  useEffect(() => {
    fetchRun();
    const pollInterval = run?.status === 'running' ? 1000 : 5000;
    const interval = setInterval(fetchRun, pollInterval);
    return () => clearInterval(interval);
  }, [runId, run?.status, fetchRun]);

  // Connect to SSE for live updates
  useEffect(() => {
    if (!run || run.status !== 'running') return;

    const eventSource = new EventSource(`/api/runs/${runId}/stream`);

    eventSource.addEventListener('phase:progress', (e) => {
      const data = JSON.parse(e.data);
      setRun((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          phases: prev.phases.map((p) =>
            p.id === data.phaseId
              ? { ...p, progress: data.progress, message: data.message }
              : p
          ),
        };
      });
    });

    eventSource.addEventListener('run:complete', () => {
      fetchRun();
    });

    return () => eventSource.close();
  }, [runId, run?.status, fetchRun]);

  // Fetch proposed sitemap
  const fetchProposedSitemap = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}/sitemap`);
      if (res.ok) {
        const data = await res.json();
        if (data.proposedSitemap) {
          setProposedSitemap(data.proposedSitemap);
          if (data.proposedSitemap.status === 'approved') {
            setSitemapApproved(true);
          }
        }
      }
    } catch (err) {
      console.error('Failed to fetch proposed sitemap:', err);
    }
  }, [runId]);

  // Handle sitemap approval
  const handleSitemapApproval = useCallback(async (sitemap: Sitemap, hasChanges: boolean) => {
    try {
      const patchRes = await fetch(`/api/runs/${runId}/sitemap`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modifications: proposedSitemap?.userModifications || [],
          status: 'approved',
          approve: true,
        }),
      });

      if (!patchRes.ok) {
        const error = await patchRes.json();
        alert(error.error || 'Failed to approve sitemap');
        return;
      }

      setSitemapApproved(true);

      if (hasChanges) {
        setIsRegeneratingSitemap(true);
        try {
          const regenerateRes = await fetch(`/api/runs/${runId}/sitemap/regenerate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ regenerateFrom: 'incremental' }),
          });

          if (!regenerateRes.ok) {
            const error = await regenerateRes.json();
            console.warn('Sitemap regeneration note:', error.error);
          }
        } finally {
          setIsRegeneratingSitemap(false);
        }
      }

      await fetchRun();
    } catch (err) {
      console.error('Failed to approve sitemap:', err);
      alert('Failed to approve sitemap');
    }
  }, [runId, proposedSitemap, fetchRun]);

  // Fetch page designs
  const fetchPageDesigns = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}/pages`);
      if (res.ok) {
        const data = await res.json();
        setPageDesigns(data.pages || []);
      }
    } catch (err) {
      console.error('Failed to fetch page designs:', err);
    }
  }, [runId]);

  // Fetch sitemap and page designs when run is success
  useEffect(() => {
    if (run && run.status === 'success') {
      fetchProposedSitemap();
      fetchPageDesigns();
    }
  }, [run?.status, fetchProposedSitemap, fetchPageDesigns]);

  // Update plan item
  const updateItem = useCallback(async (itemId: string, updates: Partial<PlanItem>) => {
    if (!run?.plan) return;

    try {
      const res = await fetch(`/api/runs/${runId}/plan`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [{ id: itemId, updates }],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) => (prev ? { ...prev, plan: data.data } : prev));
      }
    } catch (err) {
      console.error('Failed to update item:', err);
    }
  }, [runId, run?.plan]);

  // Answer question
  const answerQuestion = useCallback(async (questionId: string, answer: string) => {
    if (!run?.plan) return;

    try {
      const res = await fetch(`/api/runs/${runId}/plan`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questions: [{ id: questionId, answer }],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) => (prev ? { ...prev, plan: data.data } : prev));
      }
    } catch (err) {
      console.error('Failed to answer question:', err);
    }
  }, [runId, run?.plan]);

  // Generate prompt
  const generatePrompt = useCallback(async () => {
    try {
      const res = await fetch(`/api/runs/${runId}/prompt`);
      if (res.ok) {
        const data = await res.json();
        setGeneratedPrompt(data.data.fullMarkdown);
      } else {
        const error = await res.json();
        alert(error.error);
      }
    } catch (err) {
      console.error('Failed to generate prompt:', err);
    }
  }, [runId]);

  // Regenerate plan
  const regeneratePlan = useCallback(async () => {
    if (!run?.plan) return;

    setIsRegenerating(true);
    try {
      const res = await fetch(`/api/runs/${runId}/plan/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) => (prev ? { ...prev, plan: data.data } : prev));
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to regenerate plan');
      }
    } catch (err) {
      console.error('Failed to regenerate plan:', err);
      alert('Failed to regenerate plan');
    } finally {
      setIsRegenerating(false);
    }
  }, [runId, run?.plan]);

  // Finalize plan
  const finalizePlan = useCallback(async () => {
    if (!run?.plan) return;

    try {
      const res = await fetch(`/api/runs/${runId}/plan/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) => (prev ? { ...prev, plan: data.data } : prev));
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to finalize plan');
      }
    } catch (err) {
      console.error('Failed to finalize plan:', err);
    }
  }, [runId, run?.plan]);

  // Handle report click
  const handleReportClick = useCallback(async (detail: PhaseDetail) => {
    if (!detail.value) return;
    setSelectedReport(detail);
    setLoadingReport(true);
    setReportContent(null);

    try {
      const res = await fetch(detail.value);
      if (res.ok) {
        const content = await res.text();
        setReportContent(content);
      } else {
        setReportContent('Failed to load report content.');
      }
    } catch (err) {
      console.error('Failed to fetch report:', err);
      setReportContent('Error loading report.');
    } finally {
      setLoadingReport(false);
    }
  }, []);

  const value: RunContextValue = {
    runId,
    run,
    loading,
    error,
    pauseRun,
    resumeRun,
    cancelRun,
    deleteRun,
    isControlling,
    pageDesigns,
    fetchPageDesigns,
    generatedPrompt,
    generatePrompt,
    proposedSitemap,
    sitemapApproved,
    isRegeneratingSitemap,
    fetchProposedSitemap,
    handleSitemapApproval,
    setSitemapApproved,
    updateItem,
    answerQuestion,
    regeneratePlan,
    finalizePlan,
    isRegenerating,
    selectedScreenshot,
    setSelectedScreenshot,
    selectedIssue,
    setSelectedIssue,
    selectedReport,
    setSelectedReport,
    reportContent,
    loadingReport,
    handleReportClick,
    fetchRun,
  };

  return <RunContext.Provider value={value}>{children}</RunContext.Provider>;
}
