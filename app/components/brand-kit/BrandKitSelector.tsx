'use client';

import { useState, useEffect, useCallback } from 'react';
import type { BrandKitSummary, BrandKitSource } from '../../../lib/types/brand-kit';

const SOURCE_INFO: Record<BrandKitSource, { label: string; icon: string }> = {
  file: { label: 'Imported', icon: '📁' },
  created: { label: 'Extracted', icon: '🔍' },
  inspired: { label: 'AI Generated', icon: '✨' },
  manual: { label: 'Manual', icon: '✏️' },
};

interface BrandKitSelectorProps {
  /** Currently selected brand kit ID */
  selectedKitId: string | null;
  /** Callback when a brand kit is selected */
  onSelect: (kitId: string | null) => void;
  /** Callback when user wants to create a new brand kit */
  onCreateNew?: () => void;
  /** Whether the selector is disabled */
  disabled?: boolean;
  /** Label for the selector */
  label?: string;
  /** Show "None" option */
  allowNone?: boolean;
}

export function BrandKitSelector({
  selectedKitId,
  onSelect,
  onCreateNew,
  disabled = false,
  label = 'Brand Kit',
  allowNone = true,
}: BrandKitSelectorProps) {
  const [brandKits, setBrandKits] = useState<BrandKitSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const selectedKit = brandKits.find(k => k.id === selectedKitId);

  useEffect(() => {
    loadBrandKits();
  }, []);

  const loadBrandKits = useCallback(async () => {
    try {
      const res = await fetch('/api/brand-kits');
      const data = await res.json();
      if (data.success) {
        setBrandKits(data.data);
      }
    } catch (err) {
      console.error('Failed to load brand kits:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const filteredKits = brandKits.filter(kit =>
    kit.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Favorites first, then by update date
  const sortedKits = [...filteredKits].sort((a, b) => {
    if (a.favorite && !b.favorite) return -1;
    if (!a.favorite && b.favorite) return 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  return (
    <div className="relative">
      <label className="block text-sm font-medium text-gray-300 mb-2">
        {label}
      </label>

      {/* Selected Kit / Trigger */}
      <button
        type="button"
        onClick={() => !disabled && setShowDropdown(!showDropdown)}
        disabled={disabled}
        className={`w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-left transition-colors ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-gray-600'
        }`}
      >
        {loading ? (
          <span className="text-gray-400">Loading...</span>
        ) : selectedKit ? (
          <div className="flex items-center gap-3">
            {/* Color Preview */}
            <div className="flex h-6 w-16 rounded overflow-hidden flex-shrink-0">
              {selectedKit.previewColors.length > 0 ? (
                selectedKit.previewColors.slice(0, 4).map((color, i) => (
                  <div key={i} className="flex-1" style={{ backgroundColor: color }} />
                ))
              ) : (
                <div className="flex-1 bg-gray-600" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{selectedKit.name}</div>
              <div className="text-xs text-gray-400">
                {SOURCE_INFO[selectedKit.source].icon} {selectedKit.colorCount} colors
              </div>
            </div>
            <span className="text-gray-400">▼</span>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-gray-400">
              {allowNone ? 'No brand kit selected' : 'Select a brand kit'}
            </span>
            <span className="text-gray-400">▼</span>
          </div>
        )}
      </button>

      {/* Dropdown */}
      {showDropdown && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />

          {/* Dropdown Content */}
          <div className="absolute z-20 mt-2 w-full bg-gray-800 border border-gray-700 rounded-lg shadow-xl max-h-96 overflow-hidden">
            {/* Search */}
            <div className="p-3 border-b border-gray-700">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search brand kits..."
                className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />
            </div>

            {/* Options */}
            <div className="max-h-64 overflow-y-auto">
              {/* None Option */}
              {allowNone && (
                <button
                  onClick={() => {
                    onSelect(null);
                    setShowDropdown(false);
                  }}
                  className={`w-full px-4 py-3 text-left hover:bg-gray-700 flex items-center gap-3 ${
                    !selectedKitId ? 'bg-blue-900/30' : ''
                  }`}
                >
                  <div className="w-16 h-6 bg-gray-600 rounded flex items-center justify-center text-xs text-gray-400">
                    None
                  </div>
                  <span className="text-gray-300">No brand kit</span>
                  {!selectedKitId && <span className="ml-auto text-blue-400">✓</span>}
                </button>
              )}

              {/* Brand Kits */}
              {sortedKits.map((kit) => (
                <button
                  key={kit.id}
                  onClick={() => {
                    onSelect(kit.id);
                    setShowDropdown(false);
                  }}
                  className={`w-full px-4 py-3 text-left hover:bg-gray-700 flex items-center gap-3 ${
                    selectedKitId === kit.id ? 'bg-blue-900/30' : ''
                  }`}
                >
                  {/* Color Preview */}
                  <div className="flex h-6 w-16 rounded overflow-hidden flex-shrink-0">
                    {kit.previewColors.length > 0 ? (
                      kit.previewColors.slice(0, 4).map((color, i) => (
                        <div key={i} className="flex-1" style={{ backgroundColor: color }} />
                      ))
                    ) : (
                      <div className="flex-1 bg-gray-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate flex items-center gap-2">
                      {kit.name}
                      {kit.favorite && <span className="text-yellow-500">⭐</span>}
                    </div>
                    <div className="text-xs text-gray-400">
                      {SOURCE_INFO[kit.source].icon} {kit.colorCount} colors
                      {kit.primaryFont && ` • ${kit.primaryFont}`}
                    </div>
                  </div>
                  {selectedKitId === kit.id && <span className="text-blue-400">✓</span>}
                </button>
              ))}

              {/* Empty State */}
              {sortedKits.length === 0 && searchQuery && (
                <div className="px-4 py-6 text-center text-gray-400">
                  No brand kits match "{searchQuery}"
                </div>
              )}

              {/* No Brand Kits */}
              {brandKits.length === 0 && !loading && (
                <div className="px-4 py-6 text-center text-gray-400">
                  No brand kits yet
                </div>
              )}
            </div>

            {/* Create New */}
            {onCreateNew && (
              <div className="p-3 border-t border-gray-700">
                <button
                  onClick={() => {
                    setShowDropdown(false);
                    onCreateNew();
                  }}
                  className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-sm font-medium"
                >
                  + Create New Brand Kit
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Compact version for inline use
 */
export function BrandKitSelectorCompact({
  selectedKitId,
  onSelect,
  disabled = false,
}: {
  selectedKitId: string | null;
  onSelect: (kitId: string | null) => void;
  disabled?: boolean;
}) {
  const [brandKits, setBrandKits] = useState<BrandKitSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/brand-kits')
      .then(res => res.json())
      .then(data => {
        if (data.success) setBrandKits(data.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <select disabled className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm">
        <option>Loading...</option>
      </select>
    );
  }

  return (
    <select
      value={selectedKitId || ''}
      onChange={(e) => onSelect(e.target.value || null)}
      disabled={disabled}
      className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <option value="">No brand kit</option>
      {brandKits.map((kit) => (
        <option key={kit.id} value={kit.id}>
          {kit.favorite ? '⭐ ' : ''}{kit.name} ({kit.colorCount} colors)
        </option>
      ))}
    </select>
  );
}

/**
 * Preview-only card for displaying selected brand kit
 */
export function BrandKitPreviewCard({
  kitId,
  onRemove,
}: {
  kitId: string;
  onRemove?: () => void;
}) {
  const [kit, setKit] = useState<BrandKitSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/brand-kits')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          const found = data.data.find((k: BrandKitSummary) => k.id === kitId);
          setKit(found || null);
        }
      })
      .finally(() => setLoading(false));
  }, [kitId]);

  if (loading) {
    return (
      <div className="animate-pulse bg-gray-800 rounded-lg p-4 h-20" />
    );
  }

  if (!kit) {
    return (
      <div className="bg-gray-800 rounded-lg p-4 text-gray-400 text-sm">
        Brand kit not found
      </div>
    );
  }

  return (
    <div className="bg-gray-800 rounded-lg overflow-hidden">
      {/* Color Bar */}
      <div className="h-8 flex">
        {kit.previewColors.map((color, i) => (
          <div key={i} className="flex-1" style={{ backgroundColor: color }} />
        ))}
      </div>

      {/* Info */}
      <div className="p-4 flex items-center justify-between">
        <div>
          <div className="font-medium flex items-center gap-2">
            {kit.name}
            {kit.favorite && <span className="text-yellow-500 text-sm">⭐</span>}
          </div>
          <div className="text-sm text-gray-400">
            {kit.colorCount} colors
            {kit.primaryFont && ` • ${kit.primaryFont}`}
          </div>
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            className="p-2 hover:bg-gray-700 rounded-lg text-gray-400 hover:text-white"
            title="Remove brand kit"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}

export default BrandKitSelector;
