'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { BrandKitSummary, BrandKitSource } from '../../lib/types/brand-kit';

// Source labels and icons
const SOURCE_INFO: Record<BrandKitSource, { label: string; icon: string }> = {
  file: { label: 'Imported', icon: '📁' },
  created: { label: 'Extracted', icon: '🔍' },
  inspired: { label: 'AI Generated', icon: '✨' },
  manual: { label: 'Manual', icon: '✏️' },
};

export default function BrandKitsPage() {
  const router = useRouter();

  // State
  const [brandKits, setBrandKits] = useState<BrandKitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<BrandKitSource | ''>('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createMode, setCreateMode] = useState<'manual' | 'import' | 'inspire' | 'extract' | null>(null);

  // Load brand kits
  useEffect(() => {
    loadBrandKits();
  }, [searchQuery, sourceFilter, showFavoritesOnly]);

  const loadBrandKits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.set('search', searchQuery);
      if (sourceFilter) params.set('source', sourceFilter);
      if (showFavoritesOnly) params.set('favorites', 'true');

      const res = await fetch(`/api/brand-kits?${params.toString()}`);
      const data = await res.json();

      if (data.success) {
        setBrandKits(data.data);
      } else {
        setError(data.error || 'Failed to load brand kits');
      }
    } catch (err) {
      setError('Failed to load brand kits');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, sourceFilter, showFavoritesOnly]);

  const toggleFavorite = async (id: string) => {
    try {
      await fetch(`/api/brand-kits/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggleFavorite' }),
      });
      loadBrandKits();
    } catch (err) {
      console.error('Failed to toggle favorite:', err);
    }
  };

  const deleteBrandKit = async (id: string, name: string) => {
    if (!confirm(`Delete brand kit "${name}"? This cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/brand-kits/${id}?force=true`, {
        method: 'DELETE',
      });
      const data = await res.json();

      if (data.success) {
        loadBrandKits();
      } else {
        alert(data.error || 'Failed to delete brand kit');
      }
    } catch (err) {
      alert('Failed to delete brand kit');
    }
  };

  const createManualBrandKit = async (name: string) => {
    try {
      const res = await fetch('/api/brand-kits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, source: 'manual' }),
      });
      const data = await res.json();

      if (data.success) {
        router.push(`/brand-kits/${data.data.id}`);
      } else {
        alert(data.error || 'Failed to create brand kit');
      }
    } catch (err) {
      alert('Failed to create brand kit');
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/95 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">Brand Kits</h1>
              <p className="text-gray-400 text-sm mt-1">
                Manage your brand identity systems
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium transition-colors"
            >
              + New Brand Kit
            </button>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-4 mt-4">
            <input
              type="text"
              placeholder="Search brand kits..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 max-w-xs px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as BrandKitSource | '')}
              className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Sources</option>
              <option value="manual">Manual</option>
              <option value="file">Imported</option>
              <option value="created">Extracted</option>
              <option value="inspired">AI Generated</option>
            </select>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showFavoritesOnly}
                onChange={(e) => setShowFavoritesOnly(e.target.checked)}
                className="w-4 h-4 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-300">Favorites only</span>
            </label>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
          </div>
        ) : error ? (
          <div className="text-center py-20">
            <p className="text-red-400">{error}</p>
            <button
              onClick={loadBrandKits}
              className="mt-4 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg"
            >
              Retry
            </button>
          </div>
        ) : brandKits.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🎨</div>
            <h2 className="text-xl font-semibold mb-2">No Brand Kits Yet</h2>
            <p className="text-gray-400 mb-6">
              Create your first brand kit to get started
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
            >
              Create Brand Kit
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {brandKits.map((kit) => (
              <BrandKitCard
                key={kit.id}
                kit={kit}
                onFavorite={() => toggleFavorite(kit.id)}
                onDelete={() => deleteBrandKit(kit.id, kit.name)}
                onClick={() => router.push(`/brand-kits/${kit.id}`)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Create Modal */}
      {showCreateModal && (
        <CreateBrandKitModal
          onClose={() => {
            setShowCreateModal(false);
            setCreateMode(null);
          }}
          onCreateManual={createManualBrandKit}
          onSelectMode={(mode) => {
            if (mode === 'manual') {
              // Show name input
            } else if (mode === 'import') {
              router.push('/brand-kits/import');
            } else if (mode === 'inspire') {
              router.push('/brand-kits/inspire');
            } else if (mode === 'extract') {
              router.push('/brand-kits/create');
            }
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// Brand Kit Card Component
// =============================================================================

interface BrandKitCardProps {
  kit: BrandKitSummary;
  onFavorite: () => void;
  onDelete: () => void;
  onClick: () => void;
}

function BrandKitCard({ kit, onFavorite, onDelete, onClick }: BrandKitCardProps) {
  const sourceInfo = SOURCE_INFO[kit.source];

  return (
    <div
      className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden hover:border-gray-600 transition-colors cursor-pointer group"
      onClick={onClick}
    >
      {/* Color Preview */}
      <div className="h-16 flex">
        {kit.previewColors.length > 0 ? (
          kit.previewColors.map((color, i) => (
            <div
              key={i}
              className="flex-1"
              style={{ backgroundColor: color }}
            />
          ))
        ) : (
          <div className="flex-1 bg-gradient-to-r from-gray-700 to-gray-600 flex items-center justify-center text-gray-500">
            No colors
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-lg truncate">{kit.name}</h3>
            <div className="flex items-center gap-2 mt-1 text-sm text-gray-400">
              <span>{sourceInfo.icon} {sourceInfo.label}</span>
              <span>•</span>
              <span>{kit.colorCount} colors</span>
              {kit.primaryFont && (
                <>
                  <span>•</span>
                  <span className="truncate">{kit.primaryFont}</span>
                </>
              )}
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onFavorite();
            }}
            className="text-2xl hover:scale-110 transition-transform"
          >
            {kit.favorite ? '⭐' : '☆'}
          </button>
        </div>

        {/* Tags */}
        {kit.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {kit.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 bg-gray-700 rounded text-xs text-gray-300"
              >
                {tag}
              </span>
            ))}
            {kit.tags.length > 3 && (
              <span className="px-2 py-0.5 text-xs text-gray-500">
                +{kit.tags.length - 3} more
              </span>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-700">
          <span className="text-xs text-gray-500">
            Updated {new Date(kit.updatedAt).toLocaleDateString()}
          </span>
          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
            {kit.hasLogo && (
              <span className="text-sm" title="Has logo">🖼️</span>
            )}
            {kit.linkedProjectCount > 0 && (
              <span className="text-xs text-gray-400" title="Linked projects">
                {kit.linkedProjectCount} project{kit.linkedProjectCount !== 1 ? 's' : ''}
              </span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-red-400"
              title="Delete"
            >
              🗑️
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Create Brand Kit Modal
// =============================================================================

interface CreateBrandKitModalProps {
  onClose: () => void;
  onCreateManual: (name: string) => void;
  onSelectMode: (mode: 'manual' | 'import' | 'inspire' | 'extract') => void;
}

function CreateBrandKitModal({ onClose, onCreateManual, onSelectMode }: CreateBrandKitModalProps) {
  const [step, setStep] = useState<'select' | 'manual'>('select');
  const [name, setName] = useState('');

  const options = [
    {
      id: 'manual',
      icon: '✏️',
      title: 'Use Existing',
      description: 'Start with a blank brand kit or load from file',
      action: () => setStep('manual'),
    },
    {
      id: 'import',
      icon: '📁',
      title: 'Import File',
      description: 'Import from JSON, Figma Tokens, or Tailwind config',
      action: () => onSelectMode('import'),
    },
    {
      id: 'extract',
      icon: '🔍',
      title: 'Create',
      description: 'Extract brand from documents, images, or URLs',
      action: () => onSelectMode('extract'),
    },
    {
      id: 'inspire',
      icon: '✨',
      title: 'Inspire',
      description: 'Generate a new palette with AI-powered tools',
      action: () => onSelectMode('inspire'),
    },
  ];

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-700">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">
              {step === 'select' ? 'Create Brand Kit' : 'New Brand Kit'}
            </h2>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-700 rounded-lg text-gray-400"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6">
          {step === 'select' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {options.map((option) => (
                <button
                  key={option.id}
                  onClick={option.action}
                  className="p-6 bg-gray-700/50 hover:bg-gray-700 border border-gray-600 hover:border-blue-500 rounded-xl text-left transition-all group"
                >
                  <div className="text-4xl mb-3">{option.icon}</div>
                  <h3 className="font-semibold text-lg group-hover:text-blue-400 transition-colors">
                    {option.title}
                  </h3>
                  <p className="text-sm text-gray-400 mt-1">
                    {option.description}
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Brand Kit Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., My Company Brand"
                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setStep('select')}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
                >
                  Back
                </button>
                <button
                  onClick={() => {
                    if (name.trim()) {
                      onCreateManual(name.trim());
                    }
                  }}
                  disabled={!name.trim()}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg font-medium"
                >
                  Create Brand Kit
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
