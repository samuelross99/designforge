'use client';

import { useState, useEffect, useCallback } from 'react';
import type {
  RunInspirationState,
  DiscoveredInspiration,
  DetectedPageType,
  InspirationSettings,
  DetailedPageType,
} from '../../lib/types/inspiration-discovery';
import type {
  SavedInspirationSummary,
} from '../../lib/types/saved-analyses';

// =============================================================================
// Types
// =============================================================================

interface InspirationDiscoveryPanelProps {
  runId: string;
  initialState?: RunInspirationState;
  onSettingsChange?: (settings: InspirationSettings) => void;
}

// =============================================================================
// Constants
// =============================================================================

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  pending: { label: 'Not Started', color: 'text-gray-400' },
  detecting: { label: 'Detecting Page Types', color: 'text-blue-400' },
  discovering: { label: 'Finding References', color: 'text-blue-400' },
  extracting: { label: 'Extracting Elements', color: 'text-blue-400' },
  awaiting_approval: { label: 'Awaiting Approval', color: 'text-amber-400' },
  ready: { label: 'Ready', color: 'text-green-400' },
  skipped: { label: 'Skipped', color: 'text-gray-400' },
};

const MODE_LABELS: Record<string, { label: string; description: string }> = {
  automatic: {
    label: 'Automatic',
    description: 'AI discovers and auto-approves high-quality references',
  },
  manual: {
    label: 'Manual',
    description: 'You review and approve each reference before proceeding',
  },
  none: {
    label: 'Skip',
    description: 'Skip inspiration discovery for this run',
  },
};

const PAGE_TYPE_ICONS: Record<string, string> = {
  landing: '🏠',
  dashboard: '📊',
  'blog-list': '📰',
  'blog-article': '📝',
  pricing: '💰',
  signin: '🔐',
  signup: '📋',
  checkout: '🛒',
  'product-list': '🛍️',
  'product-detail': '📦',
  profile: '👤',
  settings: '⚙️',
  contact: '📞',
  about: '🏢',
  portfolio: '🎨',
  documentation: '📚',
  error: '❌',
  other: '📄',
};

// =============================================================================
// Component
// =============================================================================

export function InspirationDiscoveryPanel({
  runId,
  initialState,
  onSettingsChange,
}: InspirationDiscoveryPanelProps) {
  const [state, setState] = useState<RunInspirationState | undefined>(initialState);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showAddReference, setShowAddReference] = useState(false);

  // Library state
  const [savedInspirations, setSavedInspirations] = useState<SavedInspirationSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showLibraryDropdown, setShowLibraryDropdown] = useState(false);

  // Fetch state and saved inspirations on mount
  useEffect(() => {
    if (!initialState) {
      fetchState();
    }
    fetchSavedInspirations();
  }, [runId]);

  const fetchState = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/inspiration`);
      const data = await response.json();
      if (data.success) {
        setState(data.data);
      } else {
        setError(data.error || 'Failed to fetch inspiration state');
      }
    } catch (err) {
      setError('Failed to fetch inspiration state');
    } finally {
      setLoading(false);
    }
  }, [runId]);

  const fetchSavedInspirations = useCallback(async () => {
    try {
      const response = await fetch('/api/saved-analyses/inspiration');
      const data = await response.json();
      if (data.success) {
        setSavedInspirations(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch saved inspirations:', err);
    }
  }, []);

  const loadSavedInspiration = async (savedAnalysisId: string) => {
    try {
      setLoadingSaved(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/inspiration/load`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ savedAnalysisId }),
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data);
        setShowLibraryDropdown(false);
      } else {
        setError(data.error || 'Failed to load saved inspiration');
      }
    } catch (err) {
      setError('Failed to load saved inspiration');
    } finally {
      setLoadingSaved(false);
    }
  };

  const saveInspiration = async (
    name: string,
    description?: string,
    primaryPageType?: DetailedPageType,
    tags?: string[]
  ) => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/inspiration/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, primaryPageType, tags }),
      });
      const data = await response.json();
      if (data.success) {
        setShowSaveModal(false);
        fetchSavedInspirations(); // Refresh the list
      } else {
        setError(data.error || 'Failed to save inspiration');
      }
    } catch (err) {
      setError('Failed to save inspiration');
    } finally {
      setLoading(false);
    }
  };

  const startDiscovery = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(`/api/runs/${runId}/inspiration/start`, {
        method: 'POST',
      });
      const data = await response.json();
      if (data.success) {
        setState(data.data);
      } else {
        setError(data.error || 'Failed to start discovery');
      }
    } catch (err) {
      setError('Failed to start discovery');
    } finally {
      setLoading(false);
    }
  };

  const updateInspirationStatus = async (inspirationId: string, status: 'approved' | 'rejected') => {
    try {
      const response = await fetch(`/api/runs/${runId}/inspiration/${inspirationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (data.success) {
        fetchState(); // Refresh state
      }
    } catch (err) {
      setError('Failed to update inspiration status');
    }
  };

  const removeInspiration = async (inspirationId: string) => {
    try {
      const response = await fetch(`/api/runs/${runId}/inspiration/${inspirationId}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (data.success) {
        fetchState();
      }
    } catch (err) {
      setError('Failed to remove inspiration');
    }
  };

  const addReference = async (url: string, pageType?: string) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/runs/${runId}/inspiration/add-reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, pageType }),
      });
      const data = await response.json();
      if (data.success) {
        fetchState();
        setShowAddReference(false);
      } else {
        setError(data.error || 'Failed to add reference');
      }
    } catch (err) {
      setError('Failed to add reference');
    } finally {
      setLoading(false);
    }
  };

  const requestMore = async (pageType: string) => {
    try {
      const response = await fetch(`/api/runs/${runId}/inspiration/request-more`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageType, count: 3 }),
      });
      const data = await response.json();
      if (data.success) {
        fetchState();
      }
    } catch (err) {
      setError('Failed to request more references');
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

  return (
    <div className="card">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <span className="text-2xl">✨</span>
          <div>
            <h2 className="card-title">Smart Inspiration Discovery</h2>
            <p className={`text-sm ${statusInfo.color}`}>{statusInfo.label}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Library Dropdown */}
          {savedInspirations.length > 0 && (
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
                    <span className="text-xs text-gray-400">Saved Design Inspirations</span>
                  </div>
                  {savedInspirations.map((saved) => (
                    <button
                      key={saved.id}
                      className="w-full px-3 py-2 text-left hover:bg-gray-700 transition"
                      onClick={() => loadSavedInspiration(saved.id)}
                    >
                      <div className="font-medium text-white text-sm">{saved.name}</div>
                      <div className="text-xs text-gray-400">
                        {saved.inspirationCount} refs • {saved.pageTypes.length} page types
                      </div>
                      {saved.siteNames.length > 0 && (
                        <div className="text-xs text-gray-500 truncate mt-0.5">
                          {saved.siteNames.slice(0, 3).join(', ')}
                          {saved.siteNames.length > 3 && '...'}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {/* Save Button - show when discovery is complete */}
          {state?.status === 'ready' && state.inspirations.some(i => i.status === 'approved') && (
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
          {state?.status === 'pending' && (
            <button
              className="btn btn-primary text-sm"
              onClick={startDiscovery}
              disabled={loading}
            >
              {loading ? 'Starting...' : 'Start Discovery'}
            </button>
          )}
        </div>
      </div>

      {/* Click outside to close dropdown */}
      {showLibraryDropdown && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowLibraryDropdown(false)}
        />
      )}

      {/* Error Message */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4">
          <p className="text-red-400 text-sm">{error}</p>
        </div>
      )}

      {/* Progress */}
      {state?.progress && ['detecting', 'discovering', 'extracting'].includes(state.status) && (
        <div className="mb-6">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="text-gray-400">{state.progress.currentItem || 'Processing...'}</span>
            <span className="text-gray-500">{state.progress.processed}/{state.progress.total}</span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${(state.progress.processed / state.progress.total) * 100}%` }}
            ></div>
          </div>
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
              {state.settings.referencesPerPageType} refs per page type
            </span>
          </div>
        </div>
      )}

      {/* Detected Page Types */}
      {state?.pageTypes && state.pageTypes.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium text-gray-400 mb-3">Detected Page Types</h3>
          <div className="flex flex-wrap gap-2">
            {state.pageTypes.map((pt) => (
              <div
                key={pt.id}
                className="flex items-center gap-2 px-3 py-2 bg-gray-800 rounded-lg border border-gray-700"
              >
                <span>{PAGE_TYPE_ICONS[pt.pageType] || '📄'}</span>
                <span className="text-white text-sm">{pt.pageType}</span>
                <span className="text-xs text-gray-500">
                  {Math.round(pt.confidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Discovered Inspirations */}
      {state?.inspirations && state.inspirations.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-gray-400">Discovered References</h3>
            <button
              className="text-sm text-violet-400 hover:text-violet-300"
              onClick={() => setShowAddReference(true)}
            >
              + Add Custom
            </button>
          </div>
          <div className="space-y-3">
            {state.inspirations.map((insp) => (
              <InspirationCard
                key={insp.id}
                inspiration={insp}
                onApprove={() => updateInspirationStatus(insp.id, 'approved')}
                onReject={() => updateInspirationStatus(insp.id, 'rejected')}
                onRemove={() => removeInspiration(insp.id)}
                onRequestMore={() => requestMore(insp.pageType)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {(!state?.inspirations || state.inspirations.length === 0) && state?.status === 'pending' && (
        <div className="text-center py-8 text-gray-500">
          <p className="mb-4">No inspirations discovered yet.</p>
          <p className="text-sm">Click "Start Discovery" to find design references for your pages.</p>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && state?.settings && (
        <SettingsModal
          settings={state.settings}
          onClose={() => setShowSettings(false)}
          onSave={async (newSettings) => {
            try {
              const response = await fetch(`/api/runs/${runId}/inspiration`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newSettings),
              });
              const data = await response.json();
              if (data.success) {
                setState(data.data);
                onSettingsChange?.(data.data.settings);
              }
            } catch {
              setError('Failed to update settings');
            }
            setShowSettings(false);
          }}
        />
      )}

      {/* Add Reference Modal */}
      {showAddReference && (
        <AddReferenceModal
          pageTypes={state?.pageTypes?.map(pt => pt.pageType) || []}
          onClose={() => setShowAddReference(false)}
          onAdd={addReference}
        />
      )}

      {/* Save Inspiration Modal */}
      {showSaveModal && (
        <SaveInspirationModal
          onClose={() => setShowSaveModal(false)}
          onSave={saveInspiration}
          defaultName={state?.settings?.industry ? `${state.settings.industry} Design Inspiration` : 'Design Inspiration'}
          pageTypes={[...new Set(state?.pageTypes?.map(pt => pt.pageType) || [])] as DetailedPageType[]}
        />
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components
// =============================================================================

interface InspirationCardProps {
  inspiration: DiscoveredInspiration;
  onApprove: () => void;
  onReject: () => void;
  onRemove: () => void;
  onRequestMore: () => void;
}

function InspirationCard({
  inspiration,
  onApprove,
  onReject,
  onRemove,
  onRequestMore,
}: InspirationCardProps) {
  const [expanded, setExpanded] = useState(false);

  const statusColors = {
    pending: 'border-gray-600 bg-gray-800/50',
    approved: 'border-green-500/50 bg-green-500/10',
    rejected: 'border-red-500/30 bg-red-500/5',
  };

  return (
    <div className={`rounded-lg border ${statusColors[inspiration.status]} overflow-hidden`}>
      {/* Header */}
      <div className="p-4 flex items-start justify-between">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-lg bg-gray-700 flex items-center justify-center text-lg flex-shrink-0">
            {PAGE_TYPE_ICONS[inspiration.pageType] || '📄'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-white">{inspiration.siteName}</span>
              <span className="text-xs px-2 py-0.5 rounded bg-violet-500/20 text-violet-400">
                {inspiration.pageType}
              </span>
              {inspiration.status !== 'pending' && (
                <span className={`text-xs px-2 py-0.5 rounded ${
                  inspiration.status === 'approved'
                    ? 'bg-green-500/20 text-green-400'
                    : 'bg-red-500/20 text-red-400'
                }`}>
                  {inspiration.status}
                </span>
              )}
            </div>
            <a
              href={inspiration.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-gray-400 hover:text-violet-400 truncate block max-w-[300px]"
            >
              {inspiration.sourceUrl}
            </a>
            {inspiration.addedBy === 'user' && (
              <span className="text-xs text-gray-500">Added by you</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {inspiration.qualityScore && (
            <span className="text-sm text-gray-400">
              Score: {inspiration.qualityScore.toFixed(1)}/10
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
          {/* Selection Reason */}
          {inspiration.selectionReason && (
            <p className="text-sm text-gray-400 mb-3">
              {inspiration.selectionReason}
            </p>
          )}

          {/* Design Elements */}
          {inspiration.designElements.length > 0 && (
            <div className="mb-4">
              <h4 className="text-xs font-medium text-gray-500 mb-2">Design Elements</h4>
              <div className="flex flex-wrap gap-2">
                {inspiration.designElements.map((el) => (
                  <div
                    key={el.id}
                    className="px-2 py-1 bg-gray-700/50 rounded text-xs text-gray-300"
                    title={el.description}
                  >
                    {el.title}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2">
            {inspiration.status === 'pending' && (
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
            <button
              className="btn btn-sm text-violet-400 hover:text-violet-300 ml-auto"
              onClick={onRequestMore}
            >
              Find Similar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface SettingsModalProps {
  settings: InspirationSettings;
  onClose: () => void;
  onSave: (settings: Partial<InspirationSettings>) => void;
}

function SettingsModal({ settings, onClose, onSave }: SettingsModalProps) {
  const [mode, setMode] = useState(settings.mode);
  const [referencesPerPageType, setReferencesPerPageType] = useState(settings.referencesPerPageType);
  const [industry, setIndustry] = useState(settings.industry);
  const [tone, setTone] = useState(settings.tone);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Inspiration Settings</h3>

        {/* Mode */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Discovery Mode</label>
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

        {/* References per page type */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">
            References per Page Type: {referencesPerPageType}
          </label>
          <input
            type="range"
            min={1}
            max={5}
            value={referencesPerPageType}
            onChange={(e) => setReferencesPerPageType(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-gray-500">
            <span>1</span>
            <span>5</span>
          </div>
        </div>

        {/* Industry */}
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Industry Focus</label>
          <select
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="technology">Technology</option>
            <option value="saas">SaaS</option>
            <option value="ecommerce">E-commerce</option>
            <option value="fintech">Fintech</option>
            <option value="healthcare">Healthcare</option>
            <option value="education">Education</option>
            <option value="creative">Creative</option>
          </select>
        </div>

        {/* Tone */}
        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Design Tone</label>
          <select
            value={tone}
            onChange={(e) => setTone(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="professional">Professional</option>
            <option value="modern">Modern</option>
            <option value="minimal">Minimal</option>
            <option value="friendly">Friendly</option>
            <option value="creative">Creative</option>
            <option value="premium">Premium</option>
          </select>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3">
          <button className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={() => onSave({ mode, referencesPerPageType, industry, tone })}
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

interface AddReferenceModalProps {
  pageTypes: string[];
  onClose: () => void;
  onAdd: (url: string, pageType?: string) => void;
}

function AddReferenceModal({ pageTypes, onClose, onAdd }: AddReferenceModalProps) {
  const [url, setUrl] = useState('');
  const [pageType, setPageType] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = () => {
    // Validate URL
    try {
      new URL(url);
    } catch {
      setError('Please enter a valid URL');
      return;
    }
    onAdd(url, pageType || undefined);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Add Custom Reference</h3>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Reference URL</label>
          <input
            type="url"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(''); }}
            placeholder="https://example.com"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
          {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
        </div>

        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Page Type (optional)</label>
          <select
            value={pageType}
            onChange={(e) => setPageType(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="">Auto-detect</option>
            {pageTypes.map(pt => (
              <option key={pt} value={pt}>{pt}</option>
            ))}
            <option value="landing">Landing</option>
            <option value="dashboard">Dashboard</option>
            <option value="pricing">Pricing</option>
            <option value="blog-list">Blog List</option>
            <option value="other">Other</option>
          </select>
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
            Add Reference
          </button>
        </div>
      </div>
    </div>
  );
}

interface SaveInspirationModalProps {
  onClose: () => void;
  onSave: (name: string, description?: string, primaryPageType?: DetailedPageType, tags?: string[]) => void;
  defaultName?: string;
  pageTypes: DetailedPageType[];
}

function SaveInspirationModal({ onClose, onSave, defaultName, pageTypes }: SaveInspirationModalProps) {
  const [name, setName] = useState(defaultName || '');
  const [description, setDescription] = useState('');
  const [primaryPageType, setPrimaryPageType] = useState<DetailedPageType | ''>('');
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
    onSave(
      name.trim(),
      description.trim() || undefined,
      primaryPageType || undefined,
      tags.length > 0 ? tags : undefined
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-md w-full mx-4" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-medium text-white mb-4">Save Design Inspiration</h3>
        <p className="text-sm text-gray-400 mb-4">
          Save this inspiration collection to your library for quick access in future projects.
        </p>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); setError(''); }}
            placeholder="e.g., SaaS Landing Page Inspiration"
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          />
          {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
        </div>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Primary Page Type (optional)</label>
          <select
            value={primaryPageType}
            onChange={(e) => setPrimaryPageType(e.target.value as DetailedPageType | '')}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="">None</option>
            {pageTypes.map(pt => (
              <option key={pt} value={pt}>{PAGE_TYPE_ICONS[pt] || ''} {pt}</option>
            ))}
          </select>
          <p className="text-xs text-gray-500 mt-1">Optional: Specify the primary focus of this collection</p>
        </div>

        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">Description (optional)</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief notes about this collection..."
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white h-20 resize-none"
          />
        </div>

        <div className="mb-6">
          <label className="block text-sm text-gray-400 mb-2">Tags (optional)</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="e.g., saas, modern, minimalist (comma-separated)"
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
