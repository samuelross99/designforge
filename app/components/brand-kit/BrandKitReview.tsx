'use client';

import { useState, useEffect, useCallback } from 'react';
import type { BrandKit, BrandKitColor } from '../../../lib/types/brand-kit';

/**
 * Design workflow phases
 */
type DesignPhase =
  | 'initial'
  | 'design_recommendations'
  | 'enhanced_recommendations'
  | 'designer'
  | 'review';

const PHASE_INFO: Record<DesignPhase, { label: string; description: string; icon: string }> = {
  initial: {
    label: 'Initial Setup',
    description: 'Create or import your brand kit',
    icon: '1',
  },
  design_recommendations: {
    label: 'Design Recommendations',
    description: 'Claude suggests initial color improvements',
    icon: '2',
  },
  enhanced_recommendations: {
    label: 'Enhanced Recommendations',
    description: 'Advanced suggestions for gradients and effects',
    icon: '3',
  },
  designer: {
    label: 'Designer Mode',
    description: 'Full editing and Huemint regeneration',
    icon: '4',
  },
  review: {
    label: 'Review',
    description: 'Compare versions and finalize',
    icon: '5',
  },
};

interface ColorSuggestion {
  hex: string;
  name: string;
  role: string;
  reasoning: string;
  wcagContrast?: {
    againstWhite: number;
    againstBlack: number;
    meetsAA: boolean;
    meetsAAA: boolean;
  };
}

interface BrandKitReviewProps {
  /** Current brand kit */
  brandKit: BrandKit;
  /** Current design phase */
  phase: DesignPhase;
  /** Callback when brand kit is updated */
  onUpdate: (updatedKit: BrandKit) => void;
  /** Callback when user wants to regenerate colors */
  onRegenerate?: () => void;
  /** Whether suggestions are loading */
  isLoadingSuggestions?: boolean;
}

export function BrandKitReview({
  brandKit,
  phase,
  onUpdate,
  onRegenerate,
  isLoadingSuggestions = false,
}: BrandKitReviewProps) {
  const [suggestions, setSuggestions] = useState<ColorSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState<ColorSuggestion | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [pendingChanges, setPendingChanges] = useState<BrandKitColor[]>([]);

  // Fetch suggestions when entering recommendation phases
  const fetchSuggestions = useCallback(async () => {
    if (phase !== 'design_recommendations' && phase !== 'enhanced_recommendations') {
      return;
    }

    setLoadingSuggestions(true);
    try {
      const response = await fetch('/api/claude/suggest-colors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandKitId: brandKit.id,
          phase,
          purpose: 'palette improvement',
          accessibility: 'AA',
          numSuggestions: 5,
          colorRole: 'accent',
        }),
      });

      const data = await response.json();
      if (data.success) {
        setSuggestions(data.data.suggestions);
      }
    } catch (error) {
      console.error('Failed to fetch suggestions:', error);
    } finally {
      setLoadingSuggestions(false);
    }
  }, [brandKit.id, phase]);

  useEffect(() => {
    fetchSuggestions();
  }, [fetchSuggestions]);

  const applySuggestion = (suggestion: ColorSuggestion) => {
    // Find an appropriate color slot to update (first accent or add new)
    const updatedColors = [...brandKit.colors];
    const accentIndex = updatedColors.findIndex(
      c => c.role === 'accent' || c.role === suggestion.role
    );

    const newColor: BrandKitColor = {
      id: `color-${Date.now()}`,
      name: suggestion.name,
      hex: suggestion.hex,
      role: suggestion.role as BrandKitColor['role'],
      usage: suggestion.reasoning,
      verified: true,
    };

    if (accentIndex >= 0) {
      updatedColors[accentIndex] = newColor;
    } else {
      updatedColors.push(newColor);
    }

    setPendingChanges(updatedColors);
    setSelectedSuggestion(suggestion);
    setShowComparison(true);
  };

  const confirmChanges = () => {
    if (pendingChanges.length > 0) {
      onUpdate({
        ...brandKit,
        colors: pendingChanges,
        updatedAt: new Date().toISOString(),
      });
      setPendingChanges([]);
      setShowComparison(false);
      setSelectedSuggestion(null);
    }
  };

  const cancelChanges = () => {
    setPendingChanges([]);
    setShowComparison(false);
    setSelectedSuggestion(null);
  };

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      {/* Phase Header */}
      <div className="bg-gray-700 p-4 border-b border-gray-600">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold">
            {PHASE_INFO[phase].icon}
          </div>
          <div>
            <h3 className="font-semibold">{PHASE_INFO[phase].label}</h3>
            <p className="text-sm text-gray-400">{PHASE_INFO[phase].description}</p>
          </div>
        </div>
      </div>

      {/* Current Palette */}
      <div className="p-4">
        <h4 className="text-sm font-medium text-gray-300 mb-3">Current Palette</h4>
        <div className="flex gap-2 mb-4">
          {brandKit.colors.map((color) => (
            <div key={color.id} className="group relative">
              <div
                className="w-12 h-12 rounded-lg shadow-inner"
                style={{ backgroundColor: color.hex }}
                title={`${color.name}: ${color.hex}`}
              />
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity">
                <span className="text-xs text-gray-400 whitespace-nowrap">{color.role}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Suggestions Section */}
      {(phase === 'design_recommendations' || phase === 'enhanced_recommendations') && (
        <div className="p-4 border-t border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-medium text-gray-300">AI Suggestions</h4>
            <button
              onClick={fetchSuggestions}
              disabled={loadingSuggestions || isLoadingSuggestions}
              className="text-xs text-blue-400 hover:text-blue-300 disabled:text-gray-500"
            >
              {loadingSuggestions ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          {loadingSuggestions || isLoadingSuggestions ? (
            <div className="flex items-center gap-2 text-gray-400 py-4">
              <div className="animate-spin w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full" />
              <span className="text-sm">Generating suggestions...</span>
            </div>
          ) : suggestions.length > 0 ? (
            <div className="space-y-2">
              {suggestions.map((suggestion, index) => (
                <button
                  key={index}
                  onClick={() => applySuggestion(suggestion)}
                  className={`w-full p-3 rounded-lg text-left transition-colors ${
                    selectedSuggestion === suggestion
                      ? 'bg-blue-600/20 border border-blue-500'
                      : 'bg-gray-700 hover:bg-gray-600 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-lg flex-shrink-0"
                      style={{ backgroundColor: suggestion.hex }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{suggestion.name}</div>
                      <div className="text-xs text-gray-400 truncate">{suggestion.reasoning}</div>
                    </div>
                    {suggestion.wcagContrast?.meetsAA && (
                      <span className="text-xs bg-green-600/20 text-green-400 px-2 py-0.5 rounded">
                        AA
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500 py-4">
              No suggestions available. Click Refresh to generate new suggestions.
            </p>
          )}
        </div>
      )}

      {/* Designer Mode Actions */}
      {phase === 'designer' && (
        <div className="p-4 border-t border-gray-700">
          <h4 className="text-sm font-medium text-gray-300 mb-3">Designer Tools</h4>
          <div className="space-y-2">
            {onRegenerate && (
              <button
                onClick={onRegenerate}
                className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 rounded-lg text-sm font-medium"
              >
                Regenerate with Huemint
              </button>
            )}
            <button
              onClick={fetchSuggestions}
              disabled={loadingSuggestions}
              className="w-full px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
            >
              Get AI Suggestions
            </button>
          </div>
        </div>
      )}

      {/* Comparison Modal */}
      {showComparison && pendingChanges.length > 0 && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl max-w-lg w-full">
            <div className="p-6 border-b border-gray-700">
              <h2 className="text-xl font-semibold">Preview Changes</h2>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-6">
                {/* Before */}
                <div>
                  <h4 className="text-sm font-medium text-gray-400 mb-3">Current</h4>
                  <div className="h-16 flex rounded-lg overflow-hidden">
                    {brandKit.colors.map((color) => (
                      <div
                        key={color.id}
                        className="flex-1"
                        style={{ backgroundColor: color.hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* After */}
                <div>
                  <h4 className="text-sm font-medium text-gray-400 mb-3">After Update</h4>
                  <div className="h-16 flex rounded-lg overflow-hidden">
                    {pendingChanges.map((color) => (
                      <div
                        key={color.id}
                        className="flex-1"
                        style={{ backgroundColor: color.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {selectedSuggestion && (
                <div className="mt-4 p-4 bg-gray-700 rounded-lg">
                  <p className="text-sm text-gray-300">
                    <span className="font-medium">Change:</span> {selectedSuggestion.reasoning}
                  </p>
                </div>
              )}
            </div>
            <div className="p-6 border-t border-gray-700 flex gap-3">
              <button
                onClick={cancelChanges}
                className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={confirmChanges}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
              >
                Apply Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact version for sidebar use
 */
export function BrandKitReviewCompact({
  brandKit,
  phase,
  onRequestUpdate,
}: {
  brandKit: BrandKit;
  phase: DesignPhase;
  onRequestUpdate: () => void;
}) {
  return (
    <div className="bg-gray-800 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-medium">{brandKit.name}</h4>
        <span className="text-xs bg-blue-600/20 text-blue-400 px-2 py-0.5 rounded">
          {PHASE_INFO[phase].label}
        </span>
      </div>

      {/* Palette Preview */}
      <div className="h-8 flex rounded overflow-hidden mb-3">
        {brandKit.colors.slice(0, 5).map((color) => (
          <div
            key={color.id}
            className="flex-1"
            style={{ backgroundColor: color.hex }}
          />
        ))}
      </div>

      <button
        onClick={onRequestUpdate}
        className="w-full px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded text-sm"
      >
        Update Brand Kit
      </button>
    </div>
  );
}

/**
 * Phase Progress Indicator
 */
export function DesignPhaseProgress({
  currentPhase,
  onPhaseClick,
}: {
  currentPhase: DesignPhase;
  onPhaseClick?: (phase: DesignPhase) => void;
}) {
  const phases: DesignPhase[] = [
    'initial',
    'design_recommendations',
    'enhanced_recommendations',
    'designer',
    'review',
  ];

  const currentIndex = phases.indexOf(currentPhase);

  return (
    <div className="flex items-center gap-2">
      {phases.map((phase, index) => {
        const isCompleted = index < currentIndex;
        const isCurrent = index === currentIndex;

        return (
          <button
            key={phase}
            onClick={() => onPhaseClick?.(phase)}
            disabled={!onPhaseClick}
            className={`flex items-center gap-2 ${
              onPhaseClick ? 'cursor-pointer' : 'cursor-default'
            }`}
            title={PHASE_INFO[phase].label}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                isCompleted
                  ? 'bg-green-600 text-white'
                  : isCurrent
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-700 text-gray-400'
              }`}
            >
              {isCompleted ? '✓' : PHASE_INFO[phase].icon}
            </div>
            {index < phases.length - 1 && (
              <div
                className={`w-8 h-1 rounded ${
                  isCompleted ? 'bg-green-600' : 'bg-gray-700'
                }`}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export default BrandKitReview;
