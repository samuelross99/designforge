'use client';

import React, { useState, useEffect, useCallback } from 'react';
import type { PageDesignSpec, DesignVersion } from '../../lib/types/page-designer';

/**
 * Props for the VersionComparisonPanel component.
 */
interface VersionComparisonPanelProps {
  runId: string;
  pageId: string;
  currentVersion: number;
  versionHistory: DesignVersion[];
  onRestore: (version: number) => Promise<void>;
  onClose: () => void;
}

/**
 * Comparison data between two versions.
 */
interface ComparisonData {
  layoutChanges: number;
  uiChanges: number;
  uxChanges: number;
  animationChanges: number;
  contentChanges: number;
  details: string[];
}

/**
 * Version snapshot with full design data.
 */
interface VersionSnapshot {
  version: DesignVersion;
  snapshot?: PageDesignSpec;
  isLoading: boolean;
  error?: string;
}

/**
 * VersionComparisonPanel Component
 *
 * Displays version history with side-by-side comparison capabilities.
 * Allows users to view changes between versions and restore previous versions.
 */
export function VersionComparisonPanel({
  runId,
  pageId,
  currentVersion,
  versionHistory,
  onRestore,
  onClose,
}: VersionComparisonPanelProps) {
  const [selectedVersions, setSelectedVersions] = useState<[number | null, number | null]>([
    currentVersion,
    currentVersion > 1 ? currentVersion - 1 : null,
  ]);
  const [leftSnapshot, setLeftSnapshot] = useState<VersionSnapshot | null>(null);
  const [rightSnapshot, setRightSnapshot] = useState<VersionSnapshot | null>(null);
  const [comparison, setComparison] = useState<ComparisonData | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [viewMode, setViewMode] = useState<'diff' | 'side-by-side' | 'unified'>('diff');

  // Load version snapshot
  const loadVersionSnapshot = useCallback(
    async (version: number): Promise<VersionSnapshot> => {
      try {
        const response = await fetch(
          `/api/runs/${runId}/pages/${pageId}/versions/${version}`
        );
        const data = await response.json();

        if (!response.ok || !data.success) {
          return {
            version: versionHistory.find(v => v.version === version)!,
            isLoading: false,
            error: data.error || 'Failed to load version',
          };
        }

        return {
          version: data.version,
          snapshot: data.snapshot,
          isLoading: false,
        };
      } catch {
        return {
          version: versionHistory.find(v => v.version === version)!,
          isLoading: false,
          error: 'Network error',
        };
      }
    },
    [runId, pageId, versionHistory]
  );

  // Load comparison data
  const loadComparison = useCallback(
    async (leftVersion: number, rightVersion: number): Promise<ComparisonData | null> => {
      try {
        const response = await fetch(
          `/api/runs/${runId}/pages/${pageId}/versions/${rightVersion}?compareWith=${leftVersion}`
        );
        const data = await response.json();

        if (response.ok && data.comparison) {
          return data.comparison;
        }
        return null;
      } catch {
        return null;
      }
    },
    [runId, pageId]
  );

  // Load snapshots when versions change
  useEffect(() => {
    const loadSnapshots = async () => {
      if (selectedVersions[0] !== null) {
        setLeftSnapshot({ version: {} as DesignVersion, isLoading: true });
        const left = await loadVersionSnapshot(selectedVersions[0]);
        setLeftSnapshot(left);
      }

      if (selectedVersions[1] !== null) {
        setRightSnapshot({ version: {} as DesignVersion, isLoading: true });
        const right = await loadVersionSnapshot(selectedVersions[1]);
        setRightSnapshot(right);
      }

      if (selectedVersions[0] !== null && selectedVersions[1] !== null) {
        const comparisonData = await loadComparison(
          selectedVersions[1],
          selectedVersions[0]
        );
        setComparison(comparisonData);
      }
    };

    loadSnapshots();
  }, [selectedVersions, loadVersionSnapshot, loadComparison]);

  // Handle version selection
  const handleVersionSelect = (side: 'left' | 'right', version: number) => {
    if (side === 'left') {
      setSelectedVersions([version, selectedVersions[1]]);
    } else {
      setSelectedVersions([selectedVersions[0], version]);
    }
  };

  // Handle restore
  const handleRestore = async (version: number) => {
    setIsRestoring(true);
    try {
      await onRestore(version);
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="bg-zinc-900 rounded-lg border border-zinc-700 max-w-7xl w-full max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-700">
          <div>
            <h2 className="text-xl font-semibold text-white">Version History</h2>
            <p className="text-sm text-zinc-400 mt-1">
              Compare and restore previous versions of your design
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-zinc-400">View:</span>
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as typeof viewMode)}
                className="bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-white text-sm"
              >
                <option value="diff">Changes Summary</option>
                <option value="side-by-side">Side by Side</option>
                <option value="unified">Unified View</option>
              </select>
            </div>
            <button
              onClick={onClose}
              className="text-zinc-400 hover:text-white p-2 rounded-lg hover:bg-zinc-800"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Version List Sidebar */}
          <div className="w-72 border-r border-zinc-700 overflow-y-auto">
            <div className="p-4">
              <h3 className="text-sm font-medium text-zinc-300 mb-3">Versions</h3>
              <div className="space-y-2">
                {[...versionHistory].reverse().map((version) => (
                  <VersionListItem
                    key={version.version}
                    version={version}
                    isCurrentVersion={version.version === currentVersion}
                    isSelectedLeft={selectedVersions[0] === version.version}
                    isSelectedRight={selectedVersions[1] === version.version}
                    onSelectLeft={() => handleVersionSelect('left', version.version)}
                    onSelectRight={() => handleVersionSelect('right', version.version)}
                    onRestore={() => handleRestore(version.version)}
                    isRestoring={isRestoring}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Comparison Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {viewMode === 'diff' && (
              <DiffSummaryView
                comparison={comparison}
                leftVersion={selectedVersions[1]}
                rightVersion={selectedVersions[0]}
              />
            )}

            {viewMode === 'side-by-side' && (
              <SideBySideView
                leftSnapshot={rightSnapshot}
                rightSnapshot={leftSnapshot}
              />
            )}

            {viewMode === 'unified' && (
              <UnifiedView
                leftSnapshot={rightSnapshot}
                rightSnapshot={leftSnapshot}
                comparison={comparison}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Version list item component.
 */
function VersionListItem({
  version,
  isCurrentVersion,
  isSelectedLeft,
  isSelectedRight,
  onSelectLeft,
  onSelectRight,
  onRestore,
  isRestoring,
}: {
  version: DesignVersion;
  isCurrentVersion: boolean;
  isSelectedLeft: boolean;
  isSelectedRight: boolean;
  onSelectLeft: () => void;
  onSelectRight: () => void;
  onRestore: () => void;
  isRestoring: boolean;
}) {
  const formatDate = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div
      className={`
        p-3 rounded-lg border transition-colors
        ${isSelectedLeft || isSelectedRight
          ? 'border-indigo-500 bg-indigo-500/10'
          : 'border-zinc-700 bg-zinc-800/50 hover:bg-zinc-800'
        }
      `}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-medium text-white">
            v{version.version}
          </span>
          {isCurrentVersion && (
            <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded">
              Current
            </span>
          )}
        </div>
        <span className="text-xs text-zinc-500">
          {formatDate(version.timestamp)}
        </span>
      </div>

      <p className="text-sm text-zinc-400 mb-2 line-clamp-2">
        {version.summary}
      </p>

      {version.author && (
        <p className="text-xs text-zinc-500 mb-2">
          by {version.author}
        </p>
      )}

      {version.diffSummary && (
        <div className="flex gap-2 mb-2 flex-wrap">
          {version.diffSummary.layoutChanges > 0 && (
            <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded">
              Layout
            </span>
          )}
          {version.diffSummary.uiChanges > 0 && (
            <span className="text-xs bg-purple-500/20 text-purple-400 px-1.5 py-0.5 rounded">
              UI
            </span>
          )}
          {version.diffSummary.uxChanges > 0 && (
            <span className="text-xs bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded">
              UX
            </span>
          )}
          {version.diffSummary.contentChanges > 0 && (
            <span className="text-xs bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded">
              Content
            </span>
          )}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={onSelectLeft}
          className={`
            flex-1 text-xs py-1.5 rounded border transition-colors
            ${isSelectedLeft
              ? 'bg-indigo-500 border-indigo-500 text-white'
              : 'border-zinc-600 text-zinc-400 hover:border-zinc-500 hover:text-white'
            }
          `}
        >
          Compare A
        </button>
        <button
          onClick={onSelectRight}
          className={`
            flex-1 text-xs py-1.5 rounded border transition-colors
            ${isSelectedRight
              ? 'bg-indigo-500 border-indigo-500 text-white'
              : 'border-zinc-600 text-zinc-400 hover:border-zinc-500 hover:text-white'
            }
          `}
        >
          Compare B
        </button>
        {!isCurrentVersion && (
          <button
            onClick={onRestore}
            disabled={isRestoring}
            className="text-xs py-1.5 px-3 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Restore
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Diff summary view component.
 */
function DiffSummaryView({
  comparison,
  leftVersion,
  rightVersion,
}: {
  comparison: ComparisonData | null;
  leftVersion: number | null;
  rightVersion: number | null;
}) {
  if (!comparison) {
    return (
      <div className="text-center text-zinc-400 py-12">
        <p>Select two versions to compare</p>
      </div>
    );
  }

  const totalChanges =
    comparison.layoutChanges +
    comparison.uiChanges +
    comparison.uxChanges +
    comparison.animationChanges +
    comparison.contentChanges;

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <span className="text-lg font-medium text-white">
          v{leftVersion} to v{rightVersion}
        </span>
        <span className="text-sm text-zinc-400">
          {totalChanges} area{totalChanges !== 1 ? 's' : ''} changed
        </span>
      </div>

      <div className="grid grid-cols-5 gap-4 mb-8">
        <ChangeCard
          label="Layout"
          changed={comparison.layoutChanges > 0}
          color="blue"
        />
        <ChangeCard
          label="UI"
          changed={comparison.uiChanges > 0}
          color="purple"
        />
        <ChangeCard
          label="UX"
          changed={comparison.uxChanges > 0}
          color="yellow"
        />
        <ChangeCard
          label="Animation"
          changed={comparison.animationChanges > 0}
          color="pink"
        />
        <ChangeCard
          label="Content"
          changed={comparison.contentChanges > 0}
          color="green"
        />
      </div>

      {comparison.details.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-zinc-300 mb-3">Change Details</h4>
          <ul className="space-y-2">
            {comparison.details.map((detail, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm text-zinc-400">
                <span className="text-indigo-400">-</span>
                {detail}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Change indicator card.
 */
function ChangeCard({
  label,
  changed,
  color,
}: {
  label: string;
  changed: boolean;
  color: 'blue' | 'purple' | 'yellow' | 'pink' | 'green';
}) {
  const colorClasses = {
    blue: changed ? 'bg-blue-500/20 border-blue-500/50 text-blue-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500',
    purple: changed ? 'bg-purple-500/20 border-purple-500/50 text-purple-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500',
    yellow: changed ? 'bg-yellow-500/20 border-yellow-500/50 text-yellow-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500',
    pink: changed ? 'bg-pink-500/20 border-pink-500/50 text-pink-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500',
    green: changed ? 'bg-green-500/20 border-green-500/50 text-green-400' : 'bg-zinc-800 border-zinc-700 text-zinc-500',
  };

  return (
    <div className={`p-4 rounded-lg border text-center ${colorClasses[color]}`}>
      <div className="text-2xl mb-1">
        {changed ? (
          <svg className="w-6 h-6 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
        ) : (
          <svg className="w-6 h-6 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        )}
      </div>
      <div className="text-sm font-medium">{label}</div>
      <div className="text-xs mt-1">{changed ? 'Changed' : 'No change'}</div>
    </div>
  );
}

/**
 * Side by side view component.
 */
function SideBySideView({
  leftSnapshot,
  rightSnapshot,
}: {
  leftSnapshot: VersionSnapshot | null;
  rightSnapshot: VersionSnapshot | null;
}) {
  const renderSnapshotPreview = (snapshot: VersionSnapshot | null, label: string) => {
    if (!snapshot) {
      return (
        <div className="flex-1 bg-zinc-800 rounded-lg p-4">
          <div className="text-center text-zinc-400 py-8">
            Select a version to view
          </div>
        </div>
      );
    }

    if (snapshot.isLoading) {
      return (
        <div className="flex-1 bg-zinc-800 rounded-lg p-4">
          <div className="text-center text-zinc-400 py-8">
            Loading snapshot...
          </div>
        </div>
      );
    }

    if (snapshot.error) {
      return (
        <div className="flex-1 bg-zinc-800 rounded-lg p-4">
          <div className="text-center text-red-400 py-8">
            {snapshot.error}
          </div>
        </div>
      );
    }

    const design = snapshot.snapshot;

    return (
      <div className="flex-1 bg-zinc-800 rounded-lg overflow-hidden">
        <div className="px-4 py-2 bg-zinc-700/50 border-b border-zinc-700">
          <span className="text-sm font-medium text-white">
            {label} - v{snapshot.version.version}
          </span>
        </div>
        <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto">
          {/* Layout Summary */}
          <div>
            <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">Layout</h4>
            <div className="text-sm text-zinc-300">
              {design?.layout.sections?.length || 0} sections,{' '}
              {design?.layout.type || 'unknown'} layout
            </div>
          </div>

          {/* UI Summary */}
          <div>
            <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">UI</h4>
            <div className="flex gap-2">
              {design?.ui.colorScheme?.primary?.slice(0, 5).map((color, i) => (
                <div
                  key={i}
                  className="w-6 h-6 rounded border border-zinc-600"
                  style={{ backgroundColor: color.value }}
                  title={color.name || color.value}
                />
              ))}
            </div>
          </div>

          {/* Content Summary */}
          <div>
            <h4 className="text-xs font-medium text-zinc-400 uppercase mb-2">Content</h4>
            <div className="text-sm text-zinc-300">
              {design?.content.copy?.length || 0} copy blocks,{' '}
              {design?.content.images?.length || 0} images,{' '}
              {design?.content.videos?.length || 0} videos
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex gap-4 h-full">
      {renderSnapshotPreview(leftSnapshot, 'Before')}
      {renderSnapshotPreview(rightSnapshot, 'After')}
    </div>
  );
}

/**
 * Unified view component showing both versions with highlights.
 */
function UnifiedView({
  leftSnapshot,
  rightSnapshot,
  comparison,
}: {
  leftSnapshot: VersionSnapshot | null;
  rightSnapshot: VersionSnapshot | null;
  comparison: ComparisonData | null;
}) {
  if (!leftSnapshot?.snapshot || !rightSnapshot?.snapshot) {
    return (
      <div className="text-center text-zinc-400 py-12">
        <p>Select two versions to compare</p>
      </div>
    );
  }

  const leftDesign = leftSnapshot.snapshot;
  const rightDesign = rightSnapshot.snapshot;

  const renderSection = (
    title: string,
    hasChanges: boolean,
    leftContent: React.ReactNode,
    rightContent: React.ReactNode
  ) => (
    <div className={`border rounded-lg overflow-hidden ${hasChanges ? 'border-amber-500/50' : 'border-zinc-700'}`}>
      <div className={`px-4 py-2 flex items-center justify-between ${hasChanges ? 'bg-amber-500/10' : 'bg-zinc-800'}`}>
        <span className="text-sm font-medium text-white">{title}</span>
        {hasChanges && (
          <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded">
            Changed
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 divide-x divide-zinc-700">
        <div className="p-4 bg-zinc-800/50">
          <div className="text-xs text-zinc-500 mb-2">v{leftSnapshot.version.version}</div>
          {leftContent}
        </div>
        <div className="p-4 bg-zinc-800/50">
          <div className="text-xs text-zinc-500 mb-2">v{rightSnapshot.version.version}</div>
          {rightContent}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Layout Section */}
      {renderSection(
        'Layout',
        comparison?.layoutChanges ? comparison.layoutChanges > 0 : false,
        <div className="text-sm text-zinc-300">
          <div>Type: {leftDesign.layout.type}</div>
          <div>Sections: {leftDesign.layout.sections?.length || 0}</div>
        </div>,
        <div className="text-sm text-zinc-300">
          <div>Type: {rightDesign.layout.type}</div>
          <div>Sections: {rightDesign.layout.sections?.length || 0}</div>
        </div>
      )}

      {/* UI Section */}
      {renderSection(
        'UI / Styling',
        comparison?.uiChanges ? comparison.uiChanges > 0 : false,
        <div className="text-sm text-zinc-300">
          <div>Typography: {leftDesign.ui.typography?.headingFont?.family || 'Default'}</div>
          <div className="flex gap-1 mt-2">
            {leftDesign.ui.colorScheme?.primary?.slice(0, 6).map((c, i) => (
              <div key={i} className="w-5 h-5 rounded" style={{ backgroundColor: c.value }} />
            ))}
          </div>
        </div>,
        <div className="text-sm text-zinc-300">
          <div>Typography: {rightDesign.ui.typography?.headingFont?.family || 'Default'}</div>
          <div className="flex gap-1 mt-2">
            {rightDesign.ui.colorScheme?.primary?.slice(0, 6).map((c, i) => (
              <div key={i} className="w-5 h-5 rounded" style={{ backgroundColor: c.value }} />
            ))}
          </div>
        </div>
      )}

      {/* Content Section */}
      {renderSection(
        'Content',
        comparison?.contentChanges ? comparison.contentChanges > 0 : false,
        <div className="text-sm text-zinc-300">
          <div>Copy: {leftDesign.content.copy?.length || 0} blocks</div>
          <div>Images: {leftDesign.content.images?.length || 0}</div>
          <div>Videos: {leftDesign.content.videos?.length || 0}</div>
        </div>,
        <div className="text-sm text-zinc-300">
          <div>Copy: {rightDesign.content.copy?.length || 0} blocks</div>
          <div>Images: {rightDesign.content.images?.length || 0}</div>
          <div>Videos: {rightDesign.content.videos?.length || 0}</div>
        </div>
      )}
    </div>
  );
}
