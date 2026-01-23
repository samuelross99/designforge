'use client';

import { useState } from 'react';

interface Inspiration {
  name: string;
  sourceUrl?: string;
  notes: string;
  enabledAspects: {
    aspect: string;
    priority: 'high' | 'medium' | 'low';
    notes?: string;
  }[];
}

interface InspirationSectionProps {
  inspirations: Inspiration[];
}

const PRIORITY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  high: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/30' },
  medium: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
  low: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30' },
};

export function InspirationSection({ inspirations }: InspirationSectionProps) {
  const [expandedItems, setExpandedItems] = useState<Set<number>>(new Set());

  if (!inspirations || inspirations.length === 0) {
    return null;
  }

  const toggleItem = (index: number) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  // Count total enabled aspects
  const totalAspects = inspirations.reduce((sum, insp) => sum + insp.enabledAspects.length, 0);

  return (
    <div className="card">
      <h2 className="card-title mb-4 flex items-center gap-2">
        <span className="text-lg">💡</span>
        Design Inspiration
        <span className="ml-auto text-xs text-gray-500 font-normal">
          {inspirations.length} source{inspirations.length !== 1 ? 's' : ''} | {totalAspects} aspect{totalAspects !== 1 ? 's' : ''}
        </span>
      </h2>

      <div className="space-y-4">
        {inspirations.map((inspiration, index) => {
          const isExpanded = expandedItems.has(index);

          return (
            <div
              key={index}
              className="rounded-lg border border-violet-500/30 overflow-hidden"
            >
              {/* Header */}
              <button
                className="w-full px-4 py-3 flex items-center justify-between bg-violet-500/10 hover:bg-violet-500/15 transition-colors"
                onClick={() => toggleItem(index)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center text-lg">
                    🎨
                  </div>
                  <div className="text-left">
                    <div className="font-medium text-white">{inspiration.name}</div>
                    {inspiration.sourceUrl && (
                      <div className="text-xs text-gray-500 truncate max-w-[200px]">
                        {new URL(inspiration.sourceUrl).hostname}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-violet-400 bg-violet-500/20 px-2 py-1 rounded">
                    {inspiration.enabledAspects.length} aspect{inspiration.enabledAspects.length !== 1 ? 's' : ''}
                  </span>
                  <svg
                    className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </button>

              {/* Expanded Content */}
              {isExpanded && (
                <div className="p-4 bg-gray-900/50 border-t border-gray-800 space-y-4">
                  {/* Notes */}
                  {inspiration.notes && (
                    <div className="text-sm text-gray-300 bg-gray-800/50 rounded-lg p-3">
                      <span className="text-gray-500 font-medium">Notes: </span>
                      {inspiration.notes}
                    </div>
                  )}

                  {/* Source URL */}
                  {inspiration.sourceUrl && (
                    <div className="flex items-center gap-2">
                      <span className="text-gray-500 text-sm">Source:</span>
                      <a
                        href={inspiration.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-violet-400 hover:text-violet-300 text-sm truncate"
                      >
                        {inspiration.sourceUrl}
                      </a>
                    </div>
                  )}

                  {/* Enabled Aspects */}
                  <div>
                    <h4 className="text-sm font-medium text-gray-400 mb-3">Borrowable Aspects</h4>
                    <div className="space-y-2">
                      {inspiration.enabledAspects.map((aspect, aspectIndex) => {
                        const colors = PRIORITY_COLORS[aspect.priority];

                        return (
                          <div
                            key={aspectIndex}
                            className={`rounded-lg border ${colors.border} ${colors.bg} p-3`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-white font-medium">{aspect.aspect}</span>
                              <span className={`text-xs px-2 py-0.5 rounded ${colors.bg} ${colors.text} border ${colors.border}`}>
                                {aspect.priority.toUpperCase()}
                              </span>
                            </div>
                            {aspect.notes && (
                              <p className="text-sm text-gray-400">{aspect.notes}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Summary */}
      <div className="mt-4 pt-4 border-t border-gray-800">
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-500">
            These inspirations are used to inform the AI analysis and recommendations.
          </span>
        </div>
      </div>
    </div>
  );
}
