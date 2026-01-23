'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  RunCompetitorState,
  CompetitorSite,
  CompetitorSettings,
  CompetitorKnowledgeBase,
} from '../../lib/types/competitor-analysis';
import type {
  SavedCompetitorAnalysisSummary,
} from '../../lib/types/saved-analyses';

// =============================================================================
// Types
// =============================================================================

interface CompetitorAnalysisPanelProps {
  runId: string;
  initialState?: RunCompetitorState;
  onSettingsChange?: (settings: CompetitorSettings) => void;
}

// =============================================================================
// Constants
// =============================================================================

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Not Started', color: 'text-gray-400' },
  discovering: { label: 'Finding Competitors', color: 'text-blue-400' },
  awaiting_approval: { label: 'Awaiting Review', color: 'text-amber-400' },
  crawling: { label: 'Analyzing Sites', color: 'text-blue-400' },
  analyzing: { label: 'Extracting Insights', color: 'text-blue-400' },
  generating_benchmark: { label: 'Building Benchmark', color: 'text-blue-400' },
  complete: { label: 'Complete', color: 'text-green-400' },
  failed: { label: 'Failed', color: 'text-red-400' },
  skipped: { label: 'Skipped', color: 'text-gray-400' },
};

const MODE_LABELS: Record<string, { label: string; description: string }> = {
  automatic: {
    label: 'Automatic',
    description: 'AI discovers and analyzes competitors automatically',
  },
  manual: {
    label: 'Manual',
    description: 'You review and approve each competitor before analysis',
  },
  none: {
    label: 'Skip',
    description: 'Skip competitor analysis for this run',
  },
};

const COMPETITOR_STATUS_COLORS: Record<string, string> = {
  pending: 'border-gray-600 bg-gray-800/50',
  approved: 'border-green-500/50 bg-green-500/10',
  rejected: 'border-red-500/30 bg-red-500/5',
};

const PROCESSING_STATUS_COLORS: Record<string, { bg: string; text: string }> = {
  pending: { bg: 'bg-gray-500/20', text: 'text-gray-400' },
  crawling: { bg: 'bg-blue-500/20', text: 'text-blue-400' },
  screenshots: { bg: 'bg-blue-500/20', text: 'text-blue-400' },
  analyzing: { bg: 'bg-purple-500/20', text: 'text-purple-400' },
  complete: { bg: 'bg-green-500/20', text: 'text-green-400' },
  failed: { bg: 'bg-red-500/20', text: 'text-red-400' },
};

// =============================================================================
// Component
// =============================================================================

export function CompetitorAnalysisPanel({
  runId,
  initialState,
  onSettingsChange,
}: CompetitorAnalysisPanelProps) {
  const [state, setState] = useState<RunCompetitorState | undefined>(initialState);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAddCompetitor, setShowAddCompetitor] = useState(false);
  const [selectedKnowledgeBase, setSelectedKnowledgeBase] = useState<CompetitorKnowledgeBase | null>(null);

  // Library state
  const [savedAnalyses, setSavedAnalyses] = useState<SavedCompetitorAnalysisSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showLibraryDropdown, setShowLibraryDropdown] = useState(false);

  // Fetch state and saved analyses on mount
  useEffect(() => {
    if (!initialState) {
      fetchState();
    }
    fetchSavedAnalyses();
  }, [runId]);

  const fetchState = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/competitor`);
      const data = await response.json();
      if (data.success) {
        setState(data.data);
      } else {
        setError(data.error || 'Failed to fetch competitor state');
      }
    } catch (err) {
      setError('Failed to fetch competitor state');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  const fetchSavedAnalyses = useCallback(async () => {
    try {
      const response = await fetch('/api/saved-analyses/competitor');
      const data = await response.json();
      if (data.success) {
        setSavedAnalyses(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch saved analyses:', err);
    }
  }, []);

  const loadSavedAnalysis = async (savedAnalysisId: string) => {
    try {
      setLoadingSaved(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/competitor/load`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedAnalysisId }),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data);
        setShowLibraryDropdown(false);
      } else {
        setError(data.error || 'Failed to load saved analysis');
      }
    } catch (err) {
      setError('Failed to load saved analysis');
    } finally {
      setLoadingSaved(false);
    }
  };

  const saveAnalysis = async (name: string, description?: string, tags?: string[]) => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/competitor/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, tags }),
      });
      const data = await response.json();
      if (data.success) {
        setShowSaveModal(false);
        fetchSavedAnalyses(); // Refresh the list
      } else {
        setError(data.error || 'Failed to save analysis');
      }
    } catch (err) {
      setError('Failed to save analysis');
    } finally {
      setLoading(false);
    }
  };

  const initializeCompetitorAnalysis = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/competitor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state?.settings || {}),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
      } else {
        setError(data.error || 'Failed to initialize competitor analysis');
      }
    } catch (err) {
      setError('Failed to initialize competitor analysis');
    } finally {
      setLoading(false);
    }
  };

  const startAnalysis = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/competitor/start`, {
        method: 'POST',
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
      } else {
        setError(data.error || 'Failed to start analysis');
      }
    } catch (err) {
      setError('Failed to start analysis');
    } finally {
      setLoading(false);
    }
  };

  const updateCompetitorStatus = async (siteId: string, status: 'approved' | 'rejected') => {
    try {
      const response = await fetch(`/api/runs/${runId}/competitor/${siteId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
      }
    } catch (err) {
      setError('Failed to update competitor status');
    }
  };

  const removeCompetitor = async (siteId: string) => {
    try {
      const response = await fetch(`/api/runs/${runId}/competitor/${siteId}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
      }
    } catch (err) {
      setError('Failed to remove competitor');
    }
  };

  const addCompetitor = async (url: string, name?: string, description?: string) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/competitor/add-site`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, name, description }),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
        setShowAddCompetitor(false);
      } else {
        setError(data.error || 'Failed to add competitor');
      }
    } catch (err) {
      setError('Failed to add competitor');
    } finally {
      setLoading(false);
    }
  };

  const requestMoreCompetitors = async () => {
    try {
      const response = await fetch(`/api/runs/${runId}/competitor/request-more`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: 3 }),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data.state);
      }
    } catch (err) {
      setError('Failed to request more competitors');
    }
  };

  const viewKnowledgeBase = async (siteId: string) => {
    try {
      const response = await fetch(`/api/runs/${runId}/competitor/${siteId}`);
      const data = await response.json();
      if (data.success && data.data.knowledgeBase) {
        setSelectedKnowledgeBase(data.data.knowledgeBase);
      }
    } catch (err) {
      setError('Failed to load knowledge base');
    }
  };

  if (loading && !state) {
    return (
      <div className="card animate-pulse">
        <div className="h-6 bg-gray-700 rounded w-1/3 mb-4"></div>
        <div className="space-y-3">
          <div className="h-24 bg-gray-700 rounded"></div>
          <div className="h-24 bg-gray-700 rounded"></div>
        </div>
      </div>
    );
  }

  const statusInfo = STATUS_LABELS[state?.status || 'pending'];
  const approvedCount = state?.competitors.filter(c => c.status === 'approved').length || 0;
  const pendingCount = state?.competitors.filter(c => c.status === 'pending').length || 0;

  return (
    <div className="card">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🎯</span>
          <div>
            <h2 className="card-title">Competitor Analysis</h2>
            <p className={`text-sm ${statusInfo.color}`}>{statusInfo.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Library Dropdown */}
          {savedAnalyses.length > 0 && (
            <div className="relative">
              <button
                className="btn btn-secondary text-sm flex items-center gap-2"
                onClick={() => setShowLibraryDropdown(!showLibraryDropdown)}
                disabled={loadingSaved}
              >
                <span>📚</span>
                {loadingSaved ? 'Loading...' : 'Load Saved'}
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showLibraryDropdown && (
                <div className="absolute right-0 mt-2 w-72 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 max-h-64 overflow-y-auto">
                  <div className="p-2 border-b border-gray-700">
                    <span className="text-xs text-gray-400">Saved Competitor Analyses</span>
                  </div>
                  {savedAnalyses.map((saved) => (
                    <button
                      key={saved.id}
                      className="w-full px-3 py-2 text-left hover:bg-gray-700 transition"
                      onClick={() => loadSavedAnalysis(saved.id)}
                    >
                      <div className="font-medium text-white text-sm">{saved.name}</div>
                      <div className="text-xs text-gray-400">
                        {saved.competitorCount} competitors • {saved.industry}
                      </div>
                      {saved.competitorNames.length > 0 && (
                        <div className="text-xs text-gray-500 truncate mt-0.5">
                          {saved.competitorNames.slice(0, 3).join(', ')}
                          {saved.competitorNames.length > 3 && '...'}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* Save Button - show when analysis is complete */}
          {state?.status === 'ready' && Object.keys(state.knowledgeBases).length > 0 && (
            <button
              className="btn btn-secondary text-sm flex items-center gap-2"
              onClick={() => setShowSaveModal(true)}
            >
              <span>💾</span>
              Save to Library
            </button>
          )}
          <button
            className="btn btn-secondary text-sm"
            onClick={() => setShowSettings(true)}
          >
            Settings
          </button>
          {!state && (
            <button
              className="btn btn-primary text-sm"
              onClick={initializeCompetitorAnalysis}
              disabled={loading}
            >
              {loading ? 'Initializing...' : 'Initialize'}
            </button>
          )}
          {state?.status === 'pending' && (
            <button
              className="btn btn-primary text-sm"
              onClick={startAnalysis}
              disabled={loading}
            >
              {loading ? 'Starting...' : 'Start Analysis'}
            </button>
          )}
          {state?.status === 'awaiting_approval' && approvedCount > 0 && (
            <button
              className="btn btn-primary text-sm"
              onClick={startAnalysis}
              disabled={loading}
            >
              Proceed with {approvedCount} Competitors
            </button>
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4">
          <p className="text-red-400 text-sm">{error}</p>
          <button
            className="text-red-300 text-xs mt-1 hover:underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Progress */}
      {state?.progress && ['crawling', 'analyzing', 'generating_benchmark'].includes(state.status) && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-gray-400">
              {state.progress.currentCompetitor || 'Processing...'}
            </span>
            <span className="text-gray-500">
              {state.progress.analyzedCompetitors}/{state.progress.totalCompetitors}
            </span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${state.progress.overallProgress}%` }}
            ></div>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Phase: {state.progress.phase}
          </p>
        </div>
      )}

      {/* Mode Display */}
      {state?.settings && (
        <div className="mb-6 p-3 bg-gray-800/50 rounded-lg">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500">Mode:</span>
            <span className="text-white font-medium">
              {MODE_LABELS[state.settings.mode].label}
            </span>
            <span className="text-gray-500">|</span>
            <span className="text-gray-400">
              Max {state.settings.maxCompetitors} competitors
            </span>
            <span className="text-gray-500">|</span>
            <span className="text-gray-400">
              {state.settings.crawlDepth} pages deep
            </span>
          </div>
        </div>
      )}

      {/* Statistics Summary */}
      {state?.competitors && state.competitors.length > 0 && (
        <div className="mb-6 grid grid-cols-4 gap-3">
          <div className="p-3 bg-gray-800/50 rounded-lg text-center">
            <div className="text-2xl font-bold text-white">{state.competitors.length}</div>
            <div className="text-xs text-gray-500">Total</div>
          </div>
          <div className="p-3 bg-green-500/10 rounded-lg text-center">
            <div className="text-2xl font-bold text-green-400">{approvedCount}</div>
            <div className="text-xs text-gray-500">Approved</div>
          </div>
          <div className="p-3 bg-amber-500/10 rounded-lg text-center">
            <div className="text-2xl font-bold text-amber-400">{pendingCount}</div>
            <div className="text-xs text-gray-500">Pending</div>
          </div>
          <div className="p-3 bg-blue-500/10 rounded-lg text-center">
            <div className="text-2xl font-bold text-blue-400">
              {Object.keys(state.knowledgeBases).length}
            </div>
            <div className="text-xs text-gray-500">Analyzed</div>
          </div>
        </div>
      )}

      {/* Industry Benchmark Summary */}
      {state?.industryBenchmark && (
        <div className="mb-6 p-4 bg-violet-500/10 border border-violet-500/30 rounded-lg">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-lg">📊</span>
            <h3 className="font-medium text-violet-300">Industry Benchmark Ready</h3>
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-gray-400">Avg Quality Score:</span>
              <span className="ml-2 text-white font-medium">
                {state.industryBenchmark.averageMetrics.qualityScore}/10
              </span>
            </div>
            <div>
              <span className="text-gray-400">Avg Pages/Site:</span>
              <span className="ml-2 text-white font-medium">
                {state.industryBenchmark.averageMetrics.pagesPerSite}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Social Proof Usage:</span>
              <span className="ml-2 text-white font-medium">
                {state.industryBenchmark.averageMetrics.socialProofUsage}%
              </span>
            </div>
          </div>
          {state.industryBenchmark.recommendations.length > 0 && (
            <div className="mt-3 pt-3 border-t border-violet-500/20">
              <h4 className="text-xs font-medium text-gray-400 mb-2">Key Recommendations</h4>
              <ul className="space-y-1">
                {state.industryBenchmark.recommendations.slice(0, 3).map((rec, i) => (
                  <li key={i} className="text-sm text-gray-300 flex items-start gap-2">
                    <span className="text-violet-400">•</span>
                    {rec}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Competitors List */}
      {state?.competitors && state.competitors.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-400">Discovered Competitors</h3>
            <div className="flex items-center gap-2">
              <button
                className="text-sm text-violet-400 hover:text-violet-300"
                onClick={() => setShowAddCompetitor(true)}
              >
                + Add Custom
              </button>
              {state.settings.mode !== 'none' && (
                <button
                  className="text-sm text-blue-400 hover:text-blue-300"
                  onClick={requestMoreCompetitors}
                >
                  Request More
                </button>
              )}
            </div>
          </div>
          <div className="space-y-3">
            {state.competitors.map((competitor) => (
              <CompetitorCard
                key={competitor.id}
                competitor={competitor}
                knowledgeBase={state.knowledgeBases[competitor.id]}
                onApprove={() => updateCompetitorStatus(competitor.id, 'approved')}
                onReject={() => updateCompetitorStatus(competitor.id, 'rejected')}
                onRemove={() => removeCompetitor(competitor.id)}
                onViewKnowledgeBase={() => viewKnowledgeBase(competitor.id)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {(!state?.competitors || state.competitors.length === 0) && state?.status === 'pending' && (
        <div className="text-center py-8 text-gray-500">
          <p className="mb-4">No competitors discovered yet.</p>
          <p className="text-sm">Click "Start Analysis" to find and analyze your competitors.</p>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={state?.settings || {
            mode: 'automatic',
            maxCompetitors: 5,
            crawlDepth: 3,
            industry: '',
            includeSubdomains: false,
          }}
          onClose={() => setShowSettings(false)}
          onSave={async (newSettings) => {
            try {
              const response = await fetch(`/api/runs/${runId}/competitor`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSettings),
              });
              const data = await response.json();
              if (data.success) {
                setState(data.data.state);
                onSettingsChange?.(data.data.state.settings);
              }
            } catch {
              setError('Failed to update settings');
            }
            setShowSettings(false);
          }}
        />
      )}

      {/* Add Competitor Modal */}
      {showAddCompetitor && (
        <AddCompetitorModal
          onClose={() => setShowAddCompetitor(false)}
          onAdd={addCompetitor}
        />
      )}

      {/* Knowledge Base Detail Modal */}
      {selectedKnowledgeBase && (
        <KnowledgeBaseModal
          knowledgeBase={selectedKnowledgeBase}
          onClose={() => setSelectedKnowledgeBase(null)}
        />
      )}

      {/* Save Analysis Modal */}
      {showSaveModal && (
        <SaveAnalysisModal
          onClose={() => setShowSaveModal(false)}
          onSave={saveAnalysis}
          defaultName={state?.settings?.industry ? `${state.settings.industry} Competitor Analysis` : 'Competitor Analysis'}
        />
      )}

      {/* Click outside to close dropdown */}
      {showLibraryDropdown && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowLibraryDropdown(false)}
        />
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components
// =============================================================================

interface CompetitorCardProps {
  competitor: CompetitorSite;
  knowledgeBase?: CompetitorKnowledgeBase;
  onApprove: () => void;
  onReject: () => void;
  onRemove: () => void;
  onViewKnowledgeBase: () => void;
}

function CompetitorCard({
  competitor,
  knowledgeBase,
  onApprove,
  onReject,
  onRemove,
  onViewKnowledgeBase,
}: CompetitorCardProps) {
  const [expanded, setExpanded] = useState(false);

  const processingStatus = PROCESSING_STATUS_COLORS[competitor.processingStatus || 'pending'];

  return (
    <div className={`rounded-lg border ${COMPETITOR_STATUS_COLORS[competitor.status]} overflow-hidden`}>
      {/* Header */}
      <div className="p-4 flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-lg bg-gray-700 flex items-center justify-center text-lg flex-shrink-0">
            🏢
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-white">{competitor.name}</span>
              {competitor.addedBy === 'user' && (
                <span className="text-xs px-2 py-0.5 rounded bg-blue-500/20 text-blue-400">
                  Custom
                </span>
              )}
              {competitor.status !== 'pending' && (
                <span className={`text-xs px-2 py-0.5 rounded ${
                  competitor.status === 'approved'
                    ? 'bg-green-500/20 text-green-400'
                    : 'bg-red-500/20 text-red-400'
                }`}>
                  {competitor.status}
                </span>
              )}
              {competitor.processingStatus && competitor.processingStatus !== 'pending' && (
                <span className={`text-xs px-2 py-0.5 rounded ${processingStatus.bg} ${processingStatus.text}`}>
                  {competitor.processingStatus}
                </span>
              )}
            </div>
            <a
              href={competitor.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-gray-400 hover:text-violet-400 truncate block max-w-[300px]"
            >
              {competitor.url}
            </a>
            {competitor.description && (
              <p className="text-xs text-gray-500 mt-1">{competitor.description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {competitor.relevanceScore !== undefined && (
            <span className="text-sm text-gray-400">
              Relevance: {competitor.relevanceScore}/10
            </span>
          )}
          <button
            className="text-gray-400 hover:text-white"
            onClick={() => setExpanded(!expanded)}
          >
            <svg
              className={`w-5 h-5 transition-transform ${expanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-gray-700/50">
          {/* Relevance Reason */}
          {competitor.relevanceReason && (
            <p className="text-sm text-gray-400 mb-3">
              {competitor.relevanceReason}
            </p>
          )}

          {/* Knowledge Base Summary */}
          {knowledgeBase && (
            <div className="mb-4 p-3 bg-gray-800/50 rounded-lg">
              <h4 className="text-xs font-medium text-gray-400 mb-2">Analysis Summary</h4>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <span className="text-gray-500">Pages Analyzed:</span>
                  <span className="ml-1 text-white">{knowledgeBase.pages.length}</span>
                </div>
                <div>
                  <span className="text-gray-500">Discovered:</span>
                  <span className="ml-1 text-white">{knowledgeBase.crawlStats.totalPagesDiscovered}</span>
                </div>
                <div>
                  <span className="text-gray-500">Duration:</span>
                  <span className="ml-1 text-white">
                    {Math.round(knowledgeBase.crawlStats.crawlDurationMs / 1000)}s
                  </span>
                </div>
              </div>
              <button
                className="mt-2 text-sm text-violet-400 hover:text-violet-300"
                onClick={onViewKnowledgeBase}
              >
                View Full Analysis →
              </button>
            </div>
          )}

          {/* Processing Error */}
          {competitor.processingError && (
            <div className="mb-4 p-2 bg-red-500/10 rounded text-sm text-red-400">
              {competitor.processingError}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2">
            {competitor.status === 'pending' && (
              <>
                <button
                  className="btn btn-sm bg-green-500/20 text-green-400 hover:bg-green-500/30"
                  onClick={onApprove}
                >
                  Approve
                </button>
                <button
                  className="btn btn-sm bg-red-500/20 text-red-400 hover:bg-red-500/30"
                  onClick={onReject}
                >
                  Reject
                </button>
              </>
            )}
            <button
              className="btn btn-sm text-gray-400 hover:text-white"
              onClick={onRemove}
            >
              Remove
            </button>
            {knowledgeBase && (
              <button
                className="btn btn-sm text-violet-400 hover:text-violet-300 ml-auto"
                onClick={onViewKnowledgeBase}
              >
                View Details
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface SettingsModalProps {
  settings: CompetitorSettings;
  onClose: () => void;
  onSave: (settings: Partial<CompetitorSettings>) => void;
}

function SettingsModal({ settings, onClose, onSave }: SettingsModalProps) {
  const [mode, setMode] = useState(settings.mode);
  const [maxCompetitors, setMaxCompetitors] = useState(settings.maxCompetitors);
  const [crawlDepth, setCrawlDepth] = useState(settings.crawlDepth);
  const [industry, setIndustry] = useState(settings.industry);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Competitor Analysis Settings</h3>

        {/* Mode */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Analysis Mode</label>
          <div className="space-y-2">
            {Object.entries(MODE_LABELS).map(([key, { label, description }]) => (
              <label
                key={key}
                className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
                  mode === key
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-gray-700 hover:border-gray-600'
                }`}
              >
                <input
                  type="radio"
                  name="mode"
                  value={key}
                  checked={mode === key}
                  onChange={() => setMode(key as 'automatic' | 'manual' | 'none')}
                  className="mt-1"
                />
                <div>
                  <div className="text-white font-medium">{label}</div>
                  <div className="text-sm text-gray-400">{description}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Max Competitors */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">
            Maximum Competitors: {maxCompetitors}
          </label>
          <input
            type="range"
            min={1}
            max={10}
            value={maxCompetitors}
            onChange={(e) => setMaxCompetitors(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-gray-500">
            <span>1</span>
            <span>10</span>
          </div>
        </div>

        {/* Crawl Depth */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">
            Analysis Depth: {crawlDepth} pages per competitor
          </label>
          <input
            type="range"
            min={1}
            max={10}
            value={crawlDepth}
            onChange={(e) => setCrawlDepth(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-gray-500">
            <span>1 (Quick)</span>
            <span>10 (Thorough)</span>
          </div>
        </div>

        {/* Industry */}
        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Industry Focus</label>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="">Auto-detect</option>
            <option value="technology">Technology</option>
            <option value="saas">SaaS</option>
            <option value="ecommerce">E-commerce</option>
            <option value="fintech">Fintech</option>
            <option value="healthcare">Healthcare</option>
            <option value="education">Education</option>
            <option value="creative">Creative Agency</option>
            <option value="professional-services">Professional Services</option>
            <option value="real-estate">Real Estate</option>
            <option value="hospitality">Hospitality</option>
          </select>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={() => onSave({ mode, maxCompetitors, crawlDepth, industry })}
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

interface AddCompetitorModalProps {
  onClose: () => void;
  onAdd: (url: string, name?: string, description?: string) => void;
}

function AddCompetitorModal({ onClose, onAdd }: AddCompetitorModalProps) {
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    // Validate URL
    try {
      new URL(url);
    } catch {
      setError('Please enter a valid URL');
      return;
    }
    onAdd(url, name || undefined, description || undefined);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Add Competitor</h3>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Competitor Website URL *</label>
          <input
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(''); }}
            placeholder="https://competitor.com"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
          {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
        </div>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Company Name (optional)</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Competitor Inc."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
        </div>

        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Description (optional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief description of why this is a competitor..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white h-20 resize-none"
          />
        </div>

        <div className="flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={!url}
          >
            Add Competitor
          </button>
        </div>
      </div>
    </div>
  );
}

interface KnowledgeBaseModalProps {
  knowledgeBase: CompetitorKnowledgeBase;
  onClose: () => void;
}

function KnowledgeBaseModal({ knowledgeBase, onClose }: KnowledgeBaseModalProps) {
  const [selectedPage, setSelectedPage] = useState(0);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div
        className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-medium text-white">
            {knowledgeBase.competitor.name} - Analysis Details
          </h3>
          <button
            className="text-gray-400 hover:text-white text-2xl"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {/* Site Structure Summary */}
        <div className="mb-6 p-4 bg-gray-800/50 rounded-lg">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Site Structure</h4>
          <div className="grid grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Total Pages:</span>
              <span className="ml-2 text-white font-medium">
                {knowledgeBase.siteStructure.totalPages}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Primary Nav:</span>
              <span className="ml-2 text-white font-medium">
                {knowledgeBase.siteStructure.primaryNavigation.length} items
              </span>
            </div>
            <div>
              <span className="text-gray-500">Page Types:</span>
              <span className="ml-2 text-white font-medium">
                {Object.keys(knowledgeBase.siteStructure.pagesByType).length}
              </span>
            </div>
            <div>
              <span className="text-gray-500">Dynamic Routes:</span>
              <span className="ml-2 text-white font-medium">
                {knowledgeBase.siteStructure.dynamicRoutes.length}
              </span>
            </div>
          </div>
        </div>

        {/* Page Selector */}
        {knowledgeBase.pages.length > 0 && (
          <>
            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-2">Analyzed Pages</label>
              <div className="flex flex-wrap gap-2">
                {knowledgeBase.pages.map((page, idx) => (
                  <button
                    key={idx}
                    className={`px-3 py-1.5 rounded-lg text-sm transition ${
                      selectedPage === idx
                        ? 'bg-violet-500/20 text-violet-400 border border-violet-500/50'
                        : 'bg-gray-800 text-gray-400 border border-gray-700 hover:border-gray-600'
                    }`}
                    onClick={() => setSelectedPage(idx)}
                  >
                    {page.pageType || page.path}
                  </button>
                ))}
              </div>
            </div>

            {/* Selected Page Analysis */}
            <div className="border border-gray-700 rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="font-medium text-white">
                    {knowledgeBase.pages[selectedPage].pageType || 'Page'} Analysis
                  </h4>
                  <a
                    href={knowledgeBase.pages[selectedPage].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-gray-400 hover:text-violet-400"
                  >
                    {knowledgeBase.pages[selectedPage].path}
                  </a>
                </div>
              </div>

              {/* Screenshots */}
              {knowledgeBase.pages[selectedPage].screenshots.length > 0 && (
                <div className="mb-4">
                  <h5 className="text-xs font-medium text-gray-400 mb-2">Screenshots</h5>
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {knowledgeBase.pages[selectedPage].screenshots.map((ss, i) => (
                      <div key={i} className="flex-shrink-0">
                        <img
                          src={ss.dataUrl}
                          alt={`${ss.viewport} screenshot`}
                          className="h-32 rounded border border-gray-700"
                        />
                        <p className="text-xs text-gray-500 text-center mt-1">
                          {ss.viewport} ({ss.width}x{ss.height})
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Analysis Details */}
              {knowledgeBase.pages[selectedPage].analysis && (
                <div className="space-y-4">
                  {/* Overall Assessment */}
                  {knowledgeBase.pages[selectedPage].analysis.overallAssessment && (
                    <div className="p-3 bg-gray-800/50 rounded-lg">
                      <h5 className="text-xs font-medium text-gray-400 mb-2">Overall Assessment</h5>
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <div className="text-center">
                          <div className="text-xl font-bold text-white">
                            {knowledgeBase.pages[selectedPage].analysis.overallAssessment.qualityScore}
                          </div>
                          <div className="text-xs text-gray-500">Quality</div>
                        </div>
                        <div className="text-center">
                          <div className="text-xl font-bold text-white">
                            {knowledgeBase.pages[selectedPage].analysis.overallAssessment.modernityScore}
                          </div>
                          <div className="text-xs text-gray-500">Modernity</div>
                        </div>
                        <div className="text-center">
                          <div className="text-xl font-bold text-white">
                            {knowledgeBase.pages[selectedPage].analysis.overallAssessment.professionalismScore}
                          </div>
                          <div className="text-xs text-gray-500">Professionalism</div>
                        </div>
                      </div>
                      {knowledgeBase.pages[selectedPage].analysis.overallAssessment.designStrengths.length > 0 && (
                        <div className="mt-2">
                          <span className="text-xs text-gray-400">Strengths: </span>
                          <span className="text-xs text-green-400">
                            {knowledgeBase.pages[selectedPage].analysis.overallAssessment.designStrengths.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Colors */}
                  {knowledgeBase.pages[selectedPage].analysis.colors && (
                    <div className="p-3 bg-gray-800/50 rounded-lg">
                      <h5 className="text-xs font-medium text-gray-400 mb-2">Color Palette</h5>
                      <div className="flex gap-2">
                        {knowledgeBase.pages[selectedPage].analysis.colors.palette?.map((color, i) => (
                          <div
                            key={i}
                            className="w-8 h-8 rounded border border-gray-600"
                            style={{ backgroundColor: color }}
                            title={color}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Hero Section */}
                  {knowledgeBase.pages[selectedPage].analysis.hero && (
                    <div className="p-3 bg-gray-800/50 rounded-lg">
                      <h5 className="text-xs font-medium text-gray-400 mb-2">Hero Section</h5>
                      <div className="text-sm text-gray-300">
                        <p><span className="text-gray-500">Layout:</span> {knowledgeBase.pages[selectedPage].analysis.hero.layout}</p>
                        {knowledgeBase.pages[selectedPage].analysis.hero.headlineText && (
                          <p><span className="text-gray-500">Headline:</span> {knowledgeBase.pages[selectedPage].analysis.hero.headlineText}</p>
                        )}
                        {knowledgeBase.pages[selectedPage].analysis.hero.ctaText && (
                          <p><span className="text-gray-500">CTA:</span> {knowledgeBase.pages[selectedPage].analysis.hero.ctaText}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {/* Close Button */}
        <div className="flex justify-end mt-4">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

interface SaveAnalysisModalProps {
  onClose: () => void;
  onSave: (name: string, description?: string, tags?: string[]) => void;
  defaultName?: string;
}

function SaveAnalysisModal({ onClose, onSave, defaultName }: SaveAnalysisModalProps) {
  const [name, setName] = useState(defaultName || '');
  const [description, setDescription] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t);
    onSave(name.trim(), description.trim() || undefined, tags.length > 0 ? tags : undefined);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Save Competitor Analysis</h3>
        <p className="text-sm text-gray-400 mb-4">
          Save this analysis to your library for quick access in future projects.
        </p>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            placeholder="e.g., SaaS Competitor Analysis Q1 2024"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
          {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
        </div>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Description (optional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief notes about this analysis..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white h-20 resize-none"
          />
        </div>

        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Tags (optional)</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g., saas, fintech, 2024 (comma-separated)"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
          <p className="text-xs text-gray-500 mt-1">Separate multiple tags with commas</p>
        </div>

        <div className="flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={!name.trim()}
          >
            Save to Library
          </button>
        </div>
      </div>
    </div>
  );
}
