'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { SitemapTree } from '../../components/SitemapTree';
import { WorkflowDiagram } from '../../components/WorkflowDiagram';
import { ImplementationPlanReview } from '../../components/ImplementationPlanReview';
import { ActiveTaskBanner } from '../../components/ActiveTaskBanner';
import { AnalysisSection } from '../../components/AnalysisSection';
import { InspirationSection } from '../../components/InspirationSection';
import { InspirationDiscoveryPanel } from '../../components/InspirationDiscoveryPanel';
import { CompetitorAnalysisPanel } from '../../components/CompetitorAnalysisPanel';
import { ProposedSitemapEditor } from '../../components/ProposedSitemapEditor';
import { PageDesignerDashboard } from '../../components/PageDesignerDashboard';
import type { Sitemap, ProposedSitemapWithEdits } from '../../../lib/types/site-plan';
import type { PageDesignSpec } from '../../../lib/types/page-designer';

interface PhaseDetail {
  type: 'screenshot' | 'check' | 'issue' | 'info';
  label: string;
  value?: string;
  status?: 'pass' | 'fail' | 'warning' | 'info';
  // Enhanced fields for screenshots
  thumbnailUrl?: string;
  fullUrl?: string;
  breakpoint?: string;
  page?: string;
  // Enhanced fields for issues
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

interface PhaseProgress {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
  progress?: number;
  message?: string;
  durationMs?: number;
  details?: PhaseDetail[];
}

interface PlanItem {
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

interface UserQuestion {
  id: string;
  question: string;
  context: string;
  type: string;
  options?: { value: string; label: string; description?: string }[];
  answer?: string;
  required: boolean;
}

interface Plan {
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

interface KnowledgeBaseContext {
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

interface RunDetail {
  id: string;
  status: 'pending' | 'running' | 'success' | 'failed';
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

export default function RunDetailPage() {
  const params = useParams();
  const runId = params.id as string;

  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'progress' | 'sitemap' | 'competitor' | 'inspiration' | 'plan' | 'designer' | 'prompt'>(
    'progress'
  );
  const [pageDesigns, setPageDesigns] = useState<PageDesignSpec[]>([]);
  const [generatedPrompt, setGeneratedPrompt] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [selectedScreenshot, setSelectedScreenshot] = useState<PhaseDetail | null>(null);
  const [selectedIssue, setSelectedIssue] = useState<PhaseDetail | null>(null);
  const [selectedReport, setSelectedReport] = useState<PhaseDetail | null>(null);
  const [reportContent, setReportContent] = useState<string | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [proposedSitemap, setProposedSitemap] = useState<ProposedSitemapWithEdits | null>(null);
  const [sitemapApproved, setSitemapApproved] = useState(false);
  const [isRegeneratingSitemap, setIsRegeneratingSitemap] = useState(false);

  // Fetch run details - poll faster when running
  useEffect(() => {
    fetchRun();
    // Poll every 1 second when running for real-time updates, otherwise every 5 seconds
    const pollInterval = run?.status === 'running' ? 1000 : 5000;
    const interval = setInterval(fetchRun, pollInterval);
    return () => clearInterval(interval);
  }, [runId, run?.status]);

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
  }, [runId, run?.status]);

  async function fetchRun() {
    try {
      const res = await fetch(`/api/runs/${runId}`);
      if (res.ok) {
        const data = await res.json();
        setRun(data.data);
        if (data.data.status === 'success' && data.data.plan) {
          setActiveTab('plan');
        }
      }
    } catch (error) {
      console.error('Failed to fetch run:', error);
    } finally {
      setLoading(false);
    }
  }

  // Fetch proposed sitemap data
  async function fetchProposedSitemap() {
    try {
      const res = await fetch(`/api/runs/${runId}/sitemap`);
      if (res.ok) {
        const data = await res.json();
        if (data.proposedSitemap) {
          setProposedSitemap(data.proposedSitemap);
          // Check if already approved
          if (data.proposedSitemap.status === 'approved') {
            setSitemapApproved(true);
          }
        }
      }
    } catch (error) {
      console.error('Failed to fetch proposed sitemap:', error);
    }
  }

  // Handle sitemap approval
  async function handleSitemapApproval(sitemap: Sitemap, hasChanges: boolean) {
    try {
      // First, save and approve the sitemap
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

      // If there were changes, trigger plan regeneration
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

      // Refresh run data and move to plan tab
      await fetchRun();
      if (run?.plan) {
        setActiveTab('plan');
      }
    } catch (error) {
      console.error('Failed to approve sitemap:', error);
      alert('Failed to approve sitemap');
    }
  }

  // Fetch page designs
  async function fetchPageDesigns() {
    try {
      const res = await fetch(`/api/runs/${runId}/pages`);
      if (res.ok) {
        const data = await res.json();
        setPageDesigns(data.pages || []);
      }
    } catch (error) {
      console.error('Failed to fetch page designs:', error);
    }
  }

  // Fetch sitemap and page designs when run data is available
  useEffect(() => {
    if (run && run.status === 'success') {
      fetchProposedSitemap();
      fetchPageDesigns();
    }
  }, [run?.status]);

  async function updateItem(itemId: string, updates: Partial<PlanItem>) {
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
        setRun((prev) =>
          prev ? { ...prev, plan: data.data } : prev
        );
      }
    } catch (error) {
      console.error('Failed to update item:', error);
    }
  }

  async function answerQuestion(questionId: string, answer: string) {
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
        setRun((prev) =>
          prev ? { ...prev, plan: data.data } : prev
        );
      }
    } catch (error) {
      console.error('Failed to answer question:', error);
    }
  }

  async function generatePrompt() {
    try {
      const res = await fetch(`/api/runs/${runId}/prompt`);
      if (res.ok) {
        const data = await res.json();
        setGeneratedPrompt(data.data.fullMarkdown);
        setActiveTab('prompt');
      } else {
        const error = await res.json();
        alert(error.error);
      }
    } catch (error) {
      console.error('Failed to generate prompt:', error);
    }
  }

  async function copyPrompt() {
    if (!generatedPrompt) return;
    setCopying(true);
    await navigator.clipboard.writeText(generatedPrompt);
    setTimeout(() => setCopying(false), 2000);
  }

  async function regeneratePlan() {
    if (!run?.plan) return;

    setIsRegenerating(true);
    try {
      const res = await fetch(`/api/runs/${runId}/plan/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) =>
          prev ? { ...prev, plan: data.data } : prev
        );
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to regenerate plan');
      }
    } catch (error) {
      console.error('Failed to regenerate plan:', error);
      alert('Failed to regenerate plan');
    } finally {
      setIsRegenerating(false);
    }
  }

  async function finalizePlan() {
    if (!run?.plan) return;

    try {
      const res = await fetch(`/api/runs/${runId}/plan/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const data = await res.json();
        setRun((prev) =>
          prev ? { ...prev, plan: data.data } : prev
        );
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to finalize plan');
      }
    } catch (error) {
      console.error('Failed to finalize plan:', error);
    }
  }

  async function handleReportClick(detail: PhaseDetail) {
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
    } catch (error) {
      console.error('Failed to fetch report:', error);
      setReportContent('Error loading report.');
    } finally {
      setLoadingReport(false);
    }
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="text-center py-16 text-gray-400">Loading...</div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="text-center py-16 text-gray-400">Run not found</div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <a
            href="/runs"
            className="text-gray-400 hover:text-white transition-colors"
          >
            ← Runs
          </a>
          <span className="text-gray-600">/</span>
          <span className="text-gray-400 font-mono text-sm">{run.id}</span>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold mb-1">{run.config.targetUrl}</h1>
            <div className="flex items-center gap-4 text-sm text-gray-400">
              <span className="capitalize">{run.config.mode} mode</span>
              <span>•</span>
              <span>{run.issueCount.total} issues found</span>
              <span>•</span>
              <StatusBadge status={run.status} />
            </div>
          </div>
          {run.plan && run.plan.status === 'approved' && !generatedPrompt && (
            <button onClick={generatePrompt} className="btn btn-primary">
              Generate Prompt
            </button>
          )}
          {generatedPrompt && (
            <button onClick={() => setActiveTab('prompt')} className="btn btn-primary">
              View Generated Prompt
            </button>
          )}
        </div>
      </div>

      {/* Knowledge Base Context Summary */}
      {run.knowledgeBaseContext && run.knowledgeBaseContext.enabled && (
        <div className="mb-6 p-4 bg-violet-500/10 rounded-lg border border-violet-500/30">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              <h3 className="text-sm font-medium text-violet-300">Knowledge Base Applied</h3>
            </div>
            {run.config.projectName && (
              <a
                href={`/projects/${encodeURIComponent(run.config.projectName)}/knowledge-base`}
                className="text-xs text-violet-400 hover:text-violet-300"
              >
                Manage KB →
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {/* Brand Info */}
            {run.knowledgeBaseContext.brand && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-gray-300">
                  <span className="text-violet-400 font-medium">Brand:</span>
                  <span>{run.knowledgeBaseContext.brand.name}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {run.knowledgeBaseContext.brand.colors.length > 0 && (
                    <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                      {run.knowledgeBaseContext.brand.colors.length} colors
                    </span>
                  )}
                  {run.knowledgeBaseContext.brand.typography.length > 0 && (
                    <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                      {run.knowledgeBaseContext.brand.typography.length} typography styles
                    </span>
                  )}
                  {run.knowledgeBaseContext.brand.constraints.length > 0 && (
                    <span className="px-2 py-0.5 bg-amber-500/20 rounded text-xs text-amber-400">
                      {run.knowledgeBaseContext.brand.constraints.length} constraints
                    </span>
                  )}
                  {run.knowledgeBaseContext.brand.tone.length > 0 && (
                    <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                      Tone: {run.knowledgeBaseContext.brand.tone.slice(0, 2).join(', ')}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Inspirations Info */}
            {run.knowledgeBaseContext.inspirations.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-gray-300">
                  <span className="text-violet-400 font-medium">Inspirations:</span>
                  <span>{run.knowledgeBaseContext.inspirations.length} reference{run.knowledgeBaseContext.inspirations.length !== 1 ? 's' : ''}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {run.knowledgeBaseContext.inspirations.map((insp, i) => (
                    <span key={i} className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                      {insp.name} ({insp.enabledAspects.length} aspects)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-800 mb-6">
        <nav className="flex gap-6">
          {['progress', 'sitemap', 'competitor', 'inspiration', 'plan', 'designer', 'prompt'].map((tab) => {
            // Check if inspiration phases exist
            const hasInspirationPhases = run.phases.some(p => p.id.startsWith('inspiration-'));
            const inspirationPhase = run.phases.find(p => p.id === 'inspiration-discover');
            const inspirationComplete = inspirationPhase?.status === 'success' || inspirationPhase?.status === 'failed';

            // Check if competitor phases exist
            const hasCompetitorPhases = run.phases.some(p => p.id.startsWith('competitor-'));
            const competitorPhase = run.phases.find(p => p.id === 'competitor-discover');
            const competitorComplete = competitorPhase?.status === 'success' || competitorPhase?.status === 'failed';

            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab as typeof activeTab)}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab
                    ? 'border-violet-500 text-white'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
                {tab === 'sitemap' && proposedSitemap && (
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    sitemapApproved
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-amber-500/20 text-amber-400'
                  }`}>
                    {sitemapApproved ? 'Approved' : 'Review'}
                  </span>
                )}
                {tab === 'competitor' && hasCompetitorPhases && (
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    competitorComplete
                      ? 'bg-orange-500/20 text-orange-400'
                      : 'bg-violet-500/20 text-violet-400'
                  }`}>
                    {competitorComplete ? 'Ready' : 'Running'}
                  </span>
                )}
                {tab === 'inspiration' && hasInspirationPhases && (
                  <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                    inspirationComplete
                      ? 'bg-sky-500/20 text-sky-400'
                      : 'bg-violet-500/20 text-violet-400'
                  }`}>
                    {inspirationComplete ? 'Ready' : 'Running'}
                  </span>
                )}
                {tab === 'plan' && run.plan && (
                  <span className="ml-2 text-xs bg-gray-800 px-2 py-0.5 rounded-full">
                    {run.plan.summary.acceptedCount}/{run.plan.summary.totalItems}
                  </span>
                )}
                {tab === 'designer' && pageDesigns.length > 0 && (
                  <span className="ml-2 text-xs bg-violet-500/20 text-violet-400 px-2 py-0.5 rounded-full">
                    {pageDesigns.filter(p => p.status === 'approved').length}/{pageDesigns.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Progress Tab */}
      {activeTab === 'progress' && (
        <div className="space-y-6">
          {/* Sitemap Review Banner - Show when proposed sitemap exists but not yet approved */}
          {proposedSitemap && !sitemapApproved && run.status === 'success' && (
            <div className="p-4 bg-amber-500/10 rounded-lg border border-amber-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium text-amber-300">Review Proposed Sitemap</h3>
                  <p className="text-sm text-gray-400">
                    {proposedSitemap.original.pages.length} pages proposed. Review and customize the site structure before generating your implementation plan.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('sitemap')}
                className="btn bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30"
              >
                Review Sitemap
              </button>
            </div>
          )}

          {/* Plan Ready Banner - Show when plan exists but we're on Progress tab */}
          {run.plan && run.status === 'success' && (
            <div className="p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium text-emerald-300">Implementation Plan Ready</h3>
                  <p className="text-sm text-gray-400">
                    {run.plan.summary.totalItems} recommendations generated. Review and approve items to generate your implementation prompt.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('plan')}
                className="btn btn-primary"
              >
                Review Plan
              </button>
            </div>
          )}

          {/* Active Task Banner - Shows real-time status of current tasks */}
          <ActiveTaskBanner
            runId={run.id}
            isRunning={run.status === 'running'}
          />

          {/* Visual Workflow Pipeline */}
          <WorkflowDiagram
            phases={run.phases}
            isRunning={run.status === 'running'}
            onIssueClick={setSelectedIssue}
            onReportClick={handleReportClick}
          />

          {/* Sitemap Tree - Show when crawl phase exists or is running */}
          {(run.phases.some(p => p.id === 'crawl') || run.status === 'running') && (
            <SitemapTree
              runId={run.id}
              isRunning={run.status === 'running'}
            />
          )}

          {/* AI Analysis Results - Show inline expandable reports */}
          <AnalysisSection
            runId={run.id}
            phases={run.phases}
          />

          {/* Inspiration Section - Show design inspirations from knowledge base */}
          {run.knowledgeBaseContext?.inspirations && run.knowledgeBaseContext.inspirations.length > 0 && (
            <InspirationSection
              inspirations={run.knowledgeBaseContext.inspirations}
            />
          )}

          {/* Detailed Phase Progress - Collapsible */}
          <div className="card">
            <h2 className="card-title mb-4">Detailed Progress</h2>
            <div className="space-y-4">
              {run.phases.map((phase) => (
                <PhaseRow
                  key={phase.id}
                  phase={phase}
                  onScreenshotClick={setSelectedScreenshot}
                  onIssueClick={setSelectedIssue}
                  onReportClick={handleReportClick}
                />
              ))}
            </div>
          </div>

          {/* Issue Summary */}
          <div className="card">
            <h2 className="card-title mb-4">Issues Found</h2>
            <div className="grid grid-cols-5 gap-4">
              <IssueCountCard
                label="Critical"
                count={run.issueCount.critical}
                color="red"
              />
              <IssueCountCard
                label="High"
                count={run.issueCount.high}
                color="orange"
              />
              <IssueCountCard
                label="Medium"
                count={run.issueCount.medium}
                color="yellow"
              />
              <IssueCountCard
                label="Low"
                count={run.issueCount.low}
                color="blue"
              />
              <IssueCountCard
                label="Total"
                count={run.issueCount.total}
                color="gray"
              />
            </div>
          </div>
        </div>
      )}

      {/* Sitemap Tab */}
      {activeTab === 'sitemap' && !proposedSitemap && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">No Sitemap Available</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              The proposed sitemap will appear here after the analysis phase completes.
              The sitemap is generated during the initial crawl and analysis of the target website.
            </p>
          </div>
        </div>
      )}
      {activeTab === 'sitemap' && proposedSitemap && (
        <div className="space-y-6">
          {/* Regenerating banner */}
          {isRegeneratingSitemap && (
            <div className="p-4 bg-violet-500/10 rounded-lg border border-violet-500/30 flex items-center gap-3">
              <div className="w-5 h-5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-violet-300">Updating implementation plan based on sitemap changes...</span>
            </div>
          )}

          {/* Sitemap approved banner */}
          {sitemapApproved && (
            <div className="p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                  <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-medium text-emerald-300">Sitemap Approved</h3>
                  <p className="text-sm text-gray-400">
                    {proposedSitemap.current.pages.length} pages confirmed. You can now review the implementation plan.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveTab('plan')}
                className="btn btn-primary"
                disabled={!run.plan}
              >
                View Plan
              </button>
            </div>
          )}

          {/* Sitemap editor */}
          {!sitemapApproved ? (
            <ProposedSitemapEditor
              runId={runId}
              proposedSitemap={proposedSitemap.original}
              currentSitemap={proposedSitemap.current}
              onApprove={handleSitemapApproval}
              onCancel={() => setActiveTab('progress')}
            />
          ) : (
            // Show read-only sitemap summary when already approved
            <div className="card">
              <h2 className="card-title mb-4">Approved Site Structure</h2>
              <div className="space-y-2">
                {proposedSitemap.current.pages
                  .filter(p => p.parentPath === null)
                  .sort((a, b) => a.order - b.order)
                  .map(page => (
                    <div key={page.path} className="p-3 bg-gray-800/50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{page.title}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-gray-700 text-gray-400">
                          {page.type}
                        </span>
                        {page.inMainNav && (
                          <span className="text-xs px-1.5 py-0.5 bg-violet-500/20 text-violet-400 rounded">nav</span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 font-mono mt-1">{page.path}</div>
                      {/* Show children */}
                      {proposedSitemap.current.pages
                        .filter(child => child.parentPath === page.path)
                        .sort((a, b) => a.order - b.order)
                        .map(child => (
                          <div key={child.path} className="ml-6 mt-2 p-2 bg-gray-900/50 rounded border-l-2 border-gray-700">
                            <div className="flex items-center gap-2">
                              <span className="text-gray-300">{child.title}</span>
                              <span className="text-xs px-1.5 py-0.5 rounded bg-gray-800 text-gray-500">
                                {child.type}
                              </span>
                            </div>
                            <div className="text-xs text-gray-600 font-mono">{child.path}</div>
                          </div>
                        ))
                      }
                    </div>
                  ))
                }
              </div>
              <div className="mt-4 pt-4 border-t border-gray-800 flex justify-end">
                <button
                  onClick={() => {
                    setSitemapApproved(false);
                    // Refresh sitemap data to allow re-editing
                    fetchProposedSitemap();
                  }}
                  className="btn btn-ghost text-sm"
                >
                  Edit Sitemap
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Competitor Tab */}
      {activeTab === 'competitor' && !run.phases.some(p => p.id.startsWith('competitor-')) && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">No Competitor Analysis</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              Competitor analysis was not included in this run.
              To analyze competitors, start a new run with competitor analysis enabled,
              or this run may have been created before the competitor analysis feature was added.
            </p>
          </div>
        </div>
      )}
      {activeTab === 'competitor' && run.phases.some(p => p.id.startsWith('competitor-')) && (
        <div className="space-y-6">
          <CompetitorAnalysisPanel
            runId={runId}
            isRunning={run.status === 'running'}
          />
        </div>
      )}

      {/* Inspiration Tab */}
      {activeTab === 'inspiration' && !run.phases.some(p => p.id.startsWith('inspiration-')) && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">No Design Inspiration</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              Design inspiration discovery was not included in this run.
              To discover design inspirations, start a new run with inspiration discovery enabled,
              or this run may have been created before the inspiration feature was added.
            </p>
          </div>
        </div>
      )}
      {activeTab === 'inspiration' && run.phases.some(p => p.id.startsWith('inspiration-')) && (
        <div className="space-y-6">
          <InspirationDiscoveryPanel
            runId={runId}
            isRunning={run.status === 'running'}
          />
        </div>
      )}

      {/* Plan Tab */}
      {activeTab === 'plan' && !run.plan && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">No Implementation Plan</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              The implementation plan will be generated after the analysis phase completes.
              It contains prioritized recommendations for improving the website design and functionality.
            </p>
          </div>
        </div>
      )}
      {activeTab === 'plan' && run.plan && (
        <div className="space-y-6">
          {/* Questions Section - shown if there are unanswered questions */}
          {run.plan.questions.filter(q => !q.answer).length > 0 && (
            <div className="card bg-amber-500/10 border-amber-500/30">
              <h2 className="card-title mb-4 text-amber-400">Questions Requiring Your Input</h2>
              <div className="space-y-4">
                {run.plan.questions.filter(q => !q.answer).map((q) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    onAnswer={(answer) => answerQuestion(q.id, answer)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Interactive Implementation Plan Review */}
          <ImplementationPlanReview
            plan={run.plan}
            runId={runId}
            onUpdateItem={updateItem}
            onRegeneratePlan={regeneratePlan}
            onFinalizePlan={finalizePlan}
            onGeneratePrompt={generatePrompt}
            isRegenerating={isRegenerating}
          />
        </div>
      )}

      {/* Designer Tab */}
      {activeTab === 'designer' && !sitemapApproved && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">Designer Not Available</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              The page designer becomes available after you approve the sitemap.
              Go to the Sitemap tab to review and approve the proposed site structure first.
            </p>
            <button
              onClick={() => setActiveTab('sitemap')}
              className="mt-4 btn btn-primary text-sm"
            >
              Go to Sitemap
            </button>
          </div>
        </div>
      )}
      {activeTab === 'designer' && sitemapApproved && (
        <PageDesignerDashboard
          runId={runId}
          pages={pageDesigns}
          onRefresh={fetchPageDesigns}
        />
      )}

      {/* Prompt Tab */}
      {activeTab === 'prompt' && !generatedPrompt && (
        <div className="card">
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
              <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-medium text-gray-300 mb-2">No Prompt Generated</h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto">
              The implementation prompt will appear here after you approve the plan.
              Review and approve items in the Plan tab, then click "Generate Prompt" to create
              a ready-to-use prompt for Claude Code.
            </p>
            {run.plan && (
              <button
                onClick={() => setActiveTab('plan')}
                className="mt-4 btn btn-primary text-sm"
              >
                Go to Plan
              </button>
            )}
          </div>
        </div>
      )}
      {activeTab === 'prompt' && generatedPrompt && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Generated Prompt</h2>
            <button
              onClick={copyPrompt}
              className="btn btn-primary"
            >
              {copying ? 'Copied!' : 'Copy to Clipboard'}
            </button>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 overflow-auto max-h-[600px]">
            <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">
              {generatedPrompt}
            </pre>
          </div>
          <div className="mt-4 p-4 bg-violet-500/10 rounded-lg border border-violet-500/30">
            <p className="text-sm text-violet-300">
              <strong>Next step:</strong> Copy this prompt and paste it into
              Claude Code to implement the approved design improvements.
            </p>
          </div>
        </div>
      )}

      {/* Screenshot Modal */}
      {selectedScreenshot && (
        <ScreenshotModal
          screenshot={selectedScreenshot}
          onClose={() => setSelectedScreenshot(null)}
        />
      )}

      {/* Issue Detail Modal */}
      {selectedIssue && (
        <IssueDetailModal
          issue={selectedIssue}
          onClose={() => setSelectedIssue(null)}
        />
      )}

      {/* Report Modal */}
      {selectedReport && (
        <ReportModal
          report={selectedReport}
          content={reportContent}
          loading={loadingReport}
          onClose={() => {
            setSelectedReport(null);
            setReportContent(null);
          }}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    pending: 'badge bg-gray-500/20 text-gray-400',
    running: 'badge badge-running',
    success: 'badge badge-success',
    failed: 'badge badge-critical',
  };
  return <span className={classes[status] || classes.pending}>{status}</span>;
}

function PhaseRow({
  phase,
  onScreenshotClick,
  onIssueClick,
  onReportClick,
}: {
  phase: PhaseProgress;
  onScreenshotClick: (detail: PhaseDetail) => void;
  onIssueClick: (detail: PhaseDetail) => void;
  onReportClick: (detail: PhaseDetail) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const statusColors: Record<string, string> = {
    pending: 'bg-gray-700',
    running: 'bg-violet-500',
    success: 'bg-emerald-500',
    failed: 'bg-red-500',
    skipped: 'bg-gray-600',
  };

  const hasDetails = phase.details && phase.details.length > 0;
  const isClickable = hasDetails || phase.status === 'success' || phase.status === 'failed';

  return (
    <div className={`rounded-lg transition-colors ${expanded ? 'bg-gray-800/50' : ''}`}>
      <div
        className={`flex items-center gap-4 p-2 -m-2 rounded-lg ${
          isClickable ? 'cursor-pointer hover:bg-gray-800/30' : ''
        }`}
        onClick={() => isClickable && setExpanded(!expanded)}
      >
        <div
          className={`w-3 h-3 rounded-full ${statusColors[phase.status]} ${
            phase.status === 'running' ? 'animate-pulse' : ''
          }`}
        />
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{phase.name}</span>
              {isClickable && (
                <svg
                  className={`w-4 h-4 text-gray-500 transition-transform ${
                    expanded ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              )}
            </div>
            <span className="text-xs text-gray-500">
              {phase.durationMs
                ? `${Math.round(phase.durationMs / 1000)}s`
                : phase.message || ''}
            </span>
          </div>
          {phase.status === 'running' && phase.progress !== undefined && (
            <div className="progress-bar h-1">
              <div
                className="progress-bar-fill progress-bar-fill-violet"
                style={{ width: `${phase.progress}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Expanded Details */}
      {expanded && (
        <div className="mt-3 ml-7 pl-4 border-l-2 border-gray-700 space-y-2 pb-2">
          {phase.details && phase.details.length > 0 ? (
            phase.details.map((detail, idx) => (
              <PhaseDetailRow
                key={idx}
                detail={detail}
                onScreenshotClick={onScreenshotClick}
                onIssueClick={onIssueClick}
                onReportClick={onReportClick}
              />
            ))
          ) : (
            <div className="text-xs text-gray-500 italic">
              {phase.status === 'success' && 'Phase completed successfully'}
              {phase.status === 'failed' && 'Phase failed - check logs for details'}
              {phase.status === 'pending' && 'Waiting to start...'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PhaseDetailRow({
  detail,
  onScreenshotClick,
  onIssueClick,
  onReportClick,
}: {
  detail: PhaseDetail;
  onScreenshotClick: (detail: PhaseDetail) => void;
  onIssueClick: (detail: PhaseDetail) => void;
  onReportClick?: (detail: PhaseDetail) => void;
}) {
  const typeIcons: Record<string, string> = {
    screenshot: '📸',
    check: '✓',
    issue: '⚠',
    info: 'ℹ',
  };

  const statusColors: Record<string, string> = {
    pass: 'text-emerald-400',
    fail: 'text-red-400',
    warning: 'text-yellow-400',
    info: 'text-blue-400',
  };

  const severityColors: Record<string, string> = {
    critical: 'bg-red-500/20 text-red-400 border-red-500/30',
    high: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    low: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    info: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  };

  const handleClick = () => {
    if (detail.type === 'screenshot') {
      onScreenshotClick(detail);
    } else if (detail.type === 'issue') {
      onIssueClick(detail);
    }
  };

  // Screenshot row with actual thumbnail
  if (detail.type === 'screenshot') {
    return (
      <div
        className="flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg cursor-pointer hover:bg-gray-700/50 transition-colors group"
        onClick={handleClick}
      >
        {/* Thumbnail with actual image */}
        <div className="w-20 h-12 bg-gray-700 rounded border border-gray-600 flex items-center justify-center overflow-hidden group-hover:border-violet-500 transition-colors shadow-lg">
          {detail.thumbnailUrl ? (
            <img
              src={detail.thumbnailUrl}
              alt={detail.label}
              className="w-full h-full object-cover object-top"
              loading="lazy"
            />
          ) : (
            <span className="text-gray-500 text-lg">📸</span>
          )}
        </div>
        <div className="flex-1">
          <div className="text-gray-300 group-hover:text-white transition-colors font-medium">{detail.label}</div>
          <div className="text-gray-500 text-[10px]">
            {detail.breakpoint && `${detail.breakpoint}`}
            {detail.page && ` • ${detail.page}`}
          </div>
        </div>
        <span className="text-gray-500 group-hover:text-violet-400 transition-colors text-[10px]">
          Click to view full size →
        </span>
      </div>
    );
  }

  // Issue row with severity badge
  if (detail.type === 'issue') {
    return (
      <div
        className="flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg cursor-pointer hover:bg-gray-700/50 transition-colors group"
        onClick={handleClick}
      >
        <span className={`px-2 py-0.5 rounded text-[10px] font-medium border ${severityColors[detail.severity || 'info']}`}>
          {detail.severity?.toUpperCase() || 'INFO'}
        </span>
        <div className="flex-1">
          <div className={`group-hover:text-white transition-colors ${detail.status ? statusColors[detail.status] : 'text-gray-400'}`}>
            {detail.label}
          </div>
          {detail.category && (
            <div className="text-gray-500 text-[10px] capitalize">{detail.category}</div>
          )}
        </div>
        <span className="text-gray-500 group-hover:text-violet-400 transition-colors">
          Details →
        </span>
      </div>
    );
  }

  // Check row with icon - make clickable if it has issues
  if (detail.type === 'check') {
    const hasIssueInfo = detail.status === 'fail' || detail.status === 'warning';
    const isCheckClickable = hasIssueInfo && detail.description;

    return (
      <div
        className={`flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg ${
          isCheckClickable ? 'cursor-pointer hover:bg-gray-700/50 transition-colors group' : ''
        }`}
        onClick={isCheckClickable ? () => onIssueClick(detail) : undefined}
      >
        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${
          detail.status === 'pass' ? 'bg-emerald-500/20 text-emerald-400' :
          detail.status === 'fail' ? 'bg-red-500/20 text-red-400' :
          detail.status === 'warning' ? 'bg-yellow-500/20 text-yellow-400' :
          'bg-gray-500/20 text-gray-400'
        }`}>
          {detail.status === 'pass' ? '✓' : detail.status === 'fail' ? '✗' : '•'}
        </div>
        <span className={`flex-1 ${isCheckClickable ? 'text-gray-300 group-hover:text-white transition-colors' : 'text-gray-300'}`}>
          {detail.label}
        </span>
        {detail.value && (
          <span className={`${detail.status ? statusColors[detail.status] : 'text-gray-500'}`}>
            {detail.value}
          </span>
        )}
        {isCheckClickable && (
          <span className="text-gray-500 group-hover:text-violet-400 transition-colors text-[10px]">
            View details →
          </span>
        )}
      </div>
    );
  }

  // Info row - check if it's a report link (value starts with /api/reports/)
  const isReportLink = detail.value?.startsWith('/api/reports/');

  if (isReportLink && onReportClick) {
    return (
      <div
        className="flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg cursor-pointer hover:bg-gray-700/50 transition-colors group"
        onClick={() => onReportClick(detail)}
      >
        <span className="text-violet-400">📄</span>
        <span className="text-gray-300 group-hover:text-white transition-colors flex-1">
          {detail.label}
        </span>
        <span className="text-gray-500 group-hover:text-violet-400 transition-colors text-[10px]">
          View report →
        </span>
      </div>
    );
  }

  // Default row for info types
  return (
    <div className="flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg">
      <span className={`opacity-70 ${detail.status ? statusColors[detail.status] : ''}`}>
        {typeIcons[detail.type] || '•'}
      </span>
      <span className={detail.status ? statusColors[detail.status] : 'text-gray-400'}>
        {detail.label}
      </span>
      {detail.value && !isReportLink && (
        <span className={`ml-auto font-medium ${
          detail.status === 'pass' ? 'text-emerald-400' :
          detail.status === 'fail' ? 'text-red-400' :
          detail.status === 'warning' ? 'text-yellow-400' :
          'text-gray-400'
        }`}>{detail.value}</span>
      )}
    </div>
  );
}

function IssueCountCard({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  const colors: Record<string, string> = {
    red: 'text-red-400',
    orange: 'text-orange-400',
    yellow: 'text-yellow-400',
    blue: 'text-blue-400',
    gray: 'text-gray-300',
  };

  return (
    <div className="text-center">
      <div className={`text-2xl font-bold ${colors[color]}`}>{count}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}

function QuestionCard({
  question,
  onAnswer,
}: {
  question: UserQuestion;
  onAnswer: (answer: string) => void;
}) {
  const [selected, setSelected] = useState(question.answer || '');

  return (
    <div className="p-4 bg-gray-800/50 rounded-lg">
      <div className="flex items-start gap-2 mb-2">
        <span className="text-sm font-medium">{question.question}</span>
        {question.required && (
          <span className="text-xs text-red-400">Required</span>
        )}
      </div>
      <p className="text-xs text-gray-500 mb-3">{question.context}</p>
      {question.options ? (
        <div className="space-y-2">
          {question.options.map((opt) => (
            <label
              key={opt.value}
              className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                selected === opt.value
                  ? 'bg-violet-500/20 border border-violet-500/50'
                  : 'bg-gray-800 hover:bg-gray-700'
              }`}
            >
              <input
                type="radio"
                name={question.id}
                value={opt.value}
                checked={selected === opt.value}
                onChange={(e) => {
                  setSelected(e.target.value);
                  onAnswer(e.target.value);
                }}
                className="sr-only"
              />
              <div
                className={`w-4 h-4 rounded-full border-2 ${
                  selected === opt.value
                    ? 'border-violet-500 bg-violet-500'
                    : 'border-gray-600'
                }`}
              />
              <div>
                <div className="text-sm font-medium">{opt.label}</div>
                {opt.description && (
                  <div className="text-xs text-gray-500">{opt.description}</div>
                )}
              </div>
            </label>
          ))}
        </div>
      ) : (
        <input
          type="text"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          onBlur={() => onAnswer(selected)}
          className="input w-full"
          placeholder="Type your answer..."
        />
      )}
    </div>
  );
}

function PlanItemCard({
  item,
  onAccept,
  onReject,
  onModify,
}: {
  item: PlanItem;
  onAccept: () => void;
  onReject: (reason?: string) => void;
  onModify: (note: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [modifyNote, setModifyNote] = useState('');

  const priorityColors: Record<string, string> = {
    critical: 'badge-critical',
    high: 'badge-high',
    medium: 'badge-medium',
    low: 'badge-low',
  };

  const statusColors: Record<string, string> = {
    pending: 'border-gray-700',
    accepted: 'border-emerald-500/50 bg-emerald-500/5',
    rejected: 'border-red-500/50 bg-red-500/5 opacity-60',
    modified: 'border-violet-500/50 bg-violet-500/5',
  };

  return (
    <div
      className={`border rounded-lg transition-colors ${statusColors[item.status]}`}
    >
      <div
        className="p-4 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className={`badge ${priorityColors[item.priority]}`}>
              {item.priority}
            </span>
            <span className="font-medium">{item.title}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 capitalize">
              {item.effort}
            </span>
            {item.status === 'pending' ? (
              <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={onAccept}
                  className="btn btn-ghost text-emerald-400 hover:bg-emerald-500/20 px-2 py-1 text-xs"
                >
                  Accept
                </button>
                <button
                  onClick={() => {
                    setExpanded(true);
                  }}
                  className="btn btn-ghost text-red-400 hover:bg-red-500/20 px-2 py-1 text-xs"
                >
                  Reject
                </button>
              </div>
            ) : (
              <span
                className={`text-xs ${
                  item.status === 'accepted'
                    ? 'text-emerald-400'
                    : item.status === 'rejected'
                    ? 'text-red-400'
                    : 'text-violet-400'
                }`}
              >
                {item.status}
              </span>
            )}
          </div>
        </div>
      </div>

      {expanded && (
        <div className="px-4 pb-4 border-t border-gray-800 pt-4">
          <p className="text-sm text-gray-400 mb-4">{item.description}</p>

          <div className="bg-gray-800/50 rounded-lg p-3 mb-4">
            <div className="text-xs text-gray-500 mb-1">Suggested Fix:</div>
            <p className="text-sm">{item.suggestedFix.description}</p>
            {item.suggestedFix.beforeAfter && (
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-red-400">Before:</span>
                  <div className="bg-gray-900 p-2 rounded mt-1 font-mono">
                    {item.suggestedFix.beforeAfter.before}
                  </div>
                </div>
                <div>
                  <span className="text-emerald-400">After:</span>
                  <div className="bg-gray-900 p-2 rounded mt-1 font-mono">
                    {item.suggestedFix.beforeAfter.after}
                  </div>
                </div>
              </div>
            )}
          </div>

          {item.status === 'pending' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">
                  Modify suggestion (optional):
                </label>
                <textarea
                  value={modifyNote}
                  onChange={(e) => setModifyNote(e.target.value)}
                  className="input w-full h-20 resize-none"
                  placeholder="Add notes or modifications..."
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    if (modifyNote) {
                      onModify(modifyNote);
                    } else {
                      onAccept();
                    }
                  }}
                  className="btn btn-primary flex-1"
                >
                  {modifyNote ? 'Accept with Modifications' : 'Accept'}
                </button>
                <button
                  onClick={() => onReject(rejectReason)}
                  className="btn btn-danger flex-1"
                >
                  Reject
                </button>
              </div>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="input w-full text-sm"
                placeholder="Rejection reason (optional)"
              />
            </div>
          )}

          {item.userNote && (
            <div className="mt-3 p-2 bg-violet-500/10 rounded text-sm">
              <span className="text-violet-400">Note:</span> {item.userNote}
            </div>
          )}

          {item.rejectionReason && (
            <div className="mt-3 p-2 bg-red-500/10 rounded text-sm">
              <span className="text-red-400">Rejected:</span>{' '}
              {item.rejectionReason}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Modal Components
// =============================================================================

function ScreenshotModal({
  screenshot,
  onClose,
}: {
  screenshot: PhaseDetail;
  onClose: () => void;
}) {
  // Close on escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-w-[90vw] max-h-[90vh] bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-gray-800 border-b border-gray-700">
          <div>
            <h3 className="font-medium text-white">{screenshot.label}</h3>
            <div className="text-xs text-gray-400">
              {screenshot.breakpoint && `${screenshot.breakpoint}`}
              {screenshot.page && ` • ${screenshot.page}`}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Screenshot Content */}
        <div className="p-4 overflow-auto max-h-[calc(90vh-80px)]">
          {screenshot.fullUrl ? (
            <img
              src={screenshot.fullUrl}
              alt={screenshot.label}
              className="max-w-full h-auto rounded-lg"
            />
          ) : (
            <div className="w-full h-[400px] bg-gray-800 rounded-lg flex flex-col items-center justify-center text-gray-500">
              <span className="text-6xl mb-4">📸</span>
              <p className="text-sm">Screenshot preview</p>
              <p className="text-xs text-gray-600 mt-1">(No image URL available - demo mode)</p>
            </div>
          )}
        </div>

        {/* Footer with metadata */}
        <div className="px-4 py-3 bg-gray-800 border-t border-gray-700 flex items-center justify-between text-xs text-gray-400">
          <span>Press ESC or click outside to close</span>
          {screenshot.value && <span>{screenshot.value}</span>}
        </div>
      </div>
    </div>
  );
}

function IssueDetailModal({
  issue,
  onClose,
}: {
  issue: PhaseDetail;
  onClose: () => void;
}) {
  // Close on escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const severityColors: Record<string, string> = {
    critical: 'bg-red-500/20 text-red-400 border-red-500/50',
    high: 'bg-orange-500/20 text-orange-400 border-orange-500/50',
    medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50',
    low: 'bg-blue-500/20 text-blue-400 border-blue-500/50',
    info: 'bg-gray-500/20 text-gray-400 border-gray-500/50',
  };

  const severityDescriptions: Record<string, string> = {
    critical: 'Requires immediate attention - severely impacts user experience or accessibility',
    high: 'Should be fixed soon - significantly affects usability or design consistency',
    medium: 'Plan to address - noticeable issue that affects quality',
    low: 'Nice to have - minor improvement opportunity',
    info: 'Informational - no action required',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <span className={`px-3 py-1 rounded-lg text-sm font-medium border ${severityColors[issue.severity || 'info']}`}>
                {issue.severity?.toUpperCase() || 'INFO'}
              </span>
              {issue.category && (
                <span className="px-2 py-1 rounded bg-gray-700 text-gray-300 text-xs capitalize">
                  {issue.category}
                </span>
              )}
            </div>
            <h3 className="font-semibold text-white text-lg">{issue.label}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white ml-4"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 max-h-[60vh] overflow-auto">
          {/* Severity Explanation */}
          <div className={`p-3 rounded-lg border ${severityColors[issue.severity || 'info']}`}>
            <div className="text-xs font-medium mb-1 opacity-80">Severity Level</div>
            <p className="text-sm">{severityDescriptions[issue.severity || 'info']}</p>
          </div>

          {/* Description */}
          <div>
            <h4 className="text-sm font-medium text-gray-400 mb-2">Problem Description</h4>
            <p className="text-gray-300">
              {issue.description || issue.label}
            </p>
          </div>

          {/* Element/Selector Info */}
          {(issue.element || issue.selector) && (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Affected Element</h4>
              <div className="bg-gray-800 rounded-lg p-3 font-mono text-sm">
                {issue.element && <div className="text-gray-300 mb-1">{issue.element}</div>}
                {issue.selector && (
                  <div className="text-gray-500 text-xs">
                    Selector: <code className="bg-gray-700 px-1 rounded">{issue.selector}</code>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Proposed Fix */}
          {issue.proposedFix && (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Proposed Fix</h4>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                <p className="text-emerald-300 mb-3">{issue.proposedFix.description}</p>

                {issue.proposedFix.code && (
                  <div className="mt-3">
                    <div className="text-xs text-gray-400 mb-1">Code Change:</div>
                    <pre className="bg-gray-900 rounded-lg p-3 text-sm overflow-auto">
                      <code className="text-emerald-400">{issue.proposedFix.code}</code>
                    </pre>
                  </div>
                )}

                {issue.proposedFix.impact && (
                  <div className="mt-3 text-xs text-gray-400">
                    <span className="font-medium">Impact:</span> {issue.proposedFix.impact}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* No proposed fix - show default help */}
          {!issue.proposedFix && (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Recommended Action</h4>
              <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4">
                <p className="text-violet-300 text-sm">
                  Review the affected element and consider how to address this {issue.severity || 'info'}-severity issue.
                  Common approaches include:
                </p>
                <ul className="mt-2 text-sm text-gray-400 list-disc list-inside space-y-1">
                  <li>Updating CSS styles or Tailwind classes</li>
                  <li>Modifying component props or structure</li>
                  <li>Adding ARIA attributes for accessibility</li>
                  <li>Adjusting color contrast ratios</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-800 border-t border-gray-700 flex items-center justify-between">
          <span className="text-xs text-gray-500">Press ESC or click outside to close</span>
          <button
            onClick={onClose}
            className="btn btn-primary text-sm"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

function ReportModal({
  report,
  content,
  loading,
  onClose,
}: {
  report: PhaseDetail;
  content: string | null;
  loading: boolean;
  onClose: () => void;
}) {
  const [copying, setCopying] = useState(false);

  // Close on escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  async function copyContent() {
    if (!content) return;
    setCopying(true);
    await navigator.clipboard.writeText(content);
    setTimeout(() => setCopying(false), 2000);
  }

  // Safe markdown rendering without dangerouslySetInnerHTML
  function renderMarkdown(md: string) {
    const lines = md.split('\n');
    const elements: JSX.Element[] = [];
    let inCodeBlock = false;
    let codeContent = '';
    let listItems: string[] = [];
    let inTable = false;
    let tableRows: string[][] = [];

    const flushList = () => {
      if (listItems.length > 0) {
        elements.push(
          <ul key={`list-${elements.length}`} className="list-disc list-inside space-y-1 my-2 text-gray-300">
            {listItems.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        );
        listItems = [];
      }
    };

    const flushTable = () => {
      if (tableRows.length > 0) {
        elements.push(
          <div key={`table-${elements.length}`} className="my-4 border border-gray-700 rounded-lg overflow-hidden">
            {tableRows.map((row, rowIdx) => (
              <div
                key={rowIdx}
                className={`flex ${rowIdx === 0 ? 'bg-gray-800 font-medium' : 'bg-gray-900'} ${rowIdx > 0 ? 'border-t border-gray-700' : ''}`}
              >
                {row.map((cell, cellIdx) => (
                  <div key={cellIdx} className="flex-1 px-3 py-2 text-sm text-gray-300">
                    {cell}
                  </div>
                ))}
              </div>
            ))}
          </div>
        );
        tableRows = [];
        inTable = false;
      }
    };

    lines.forEach((line, idx) => {
      // Code blocks
      if (line.startsWith('```')) {
        if (inCodeBlock) {
          flushList();
          flushTable();
          elements.push(
            <pre key={`code-${idx}`} className="bg-gray-800 p-3 rounded-lg my-2 overflow-auto text-sm">
              <code className="text-emerald-400">{codeContent}</code>
            </pre>
          );
          codeContent = '';
        }
        inCodeBlock = !inCodeBlock;
        return;
      }

      if (inCodeBlock) {
        codeContent += (codeContent ? '\n' : '') + line;
        return;
      }

      // Tables
      if (line.startsWith('|')) {
        flushList();
        if (line.includes('---')) {
          // Skip separator row
          return;
        }
        const cells = line.split('|').filter(c => c.trim()).map(c => c.trim());
        if (cells.length > 0) {
          inTable = true;
          tableRows.push(cells);
        }
        return;
      } else if (inTable) {
        flushTable();
      }

      // Headers
      if (line.startsWith('# ')) {
        flushList();
        elements.push(<h1 key={`h1-${idx}`} className="text-xl font-bold text-white mt-4 mb-2">{line.slice(2)}</h1>);
      } else if (line.startsWith('## ')) {
        flushList();
        elements.push(<h2 key={`h2-${idx}`} className="text-lg font-semibold text-white mt-4 mb-2">{line.slice(3)}</h2>);
      } else if (line.startsWith('### ')) {
        flushList();
        elements.push(<h3 key={`h3-${idx}`} className="text-md font-medium text-white mt-3 mb-1">{line.slice(4)}</h3>);
      }
      // List items
      else if (line.match(/^[-*] /)) {
        listItems.push(line.slice(2));
      } else if (line.match(/^\d+\. /)) {
        listItems.push(line.replace(/^\d+\. /, ''));
      }
      // Blockquotes
      else if (line.startsWith('> ')) {
        flushList();
        elements.push(
          <blockquote key={`quote-${idx}`} className="border-l-4 border-violet-500 pl-4 py-1 my-2 text-gray-300 italic">
            {line.slice(2)}
          </blockquote>
        );
      }
      // Horizontal rules
      else if (line.match(/^[-*_]{3,}$/)) {
        flushList();
        elements.push(<hr key={`hr-${idx}`} className="my-4 border-gray-700" />);
      }
      // Regular paragraphs
      else if (line.trim()) {
        flushList();
        elements.push(<p key={`p-${idx}`} className="text-gray-300 my-1">{line}</p>);
      } else {
        flushList();
      }
    });

    flushList();
    flushTable();
    return elements;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📄</span>
            <div>
              <h3 className="font-semibold text-white text-lg">{report.label}</h3>
              <p className="text-xs text-gray-400">Design Review Report</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyContent}
              disabled={loading || !content}
              className="btn btn-ghost text-sm"
            >
              {copying ? 'Copied!' : 'Copy'}
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full"></div>
              <span className="ml-3 text-gray-400">Loading report...</span>
            </div>
          ) : content ? (
            <div className="prose prose-invert max-w-none">
              {renderMarkdown(content)}
            </div>
          ) : (
            <div className="text-center py-16 text-gray-500">
              No content available
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-gray-800 border-t border-gray-700 flex items-center justify-between text-xs text-gray-500">
          <span>Press ESC or click outside to close</span>
          <span>{content ? `${content.split('\n').length} lines` : ''}</span>
        </div>
      </div>
    </div>
  );
}
