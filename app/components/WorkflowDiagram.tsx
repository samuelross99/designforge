'use client';

import { useState, useEffect } from 'react';

interface PhaseProgress {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
  progress?: number;
  message?: string;
  durationMs?: number;
  details?: PhaseDetail[];
}

interface PhaseDetail {
  type: 'screenshot' | 'check' | 'issue' | 'info';
  label: string;
  value?: string;
  status?: 'pass' | 'fail' | 'warning' | 'info';
  issueId?: string;
  severity?: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category?: string;
  description?: string;
}

interface WorkflowDiagramProps {
  phases: PhaseProgress[];
  isRunning: boolean;
  onPhaseClick?: (phase: PhaseProgress) => void;
  onIssueClick?: (detail: PhaseDetail) => void;
  onReportClick?: (detail: PhaseDetail) => void;
}

// Define the workflow structure with groups
interface WorkflowNode {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  group: 'discovery' | 'analysis' | 'copy' | 'synthesis' | 'planning' | 'designer' | 'approval' | 'inspiration';
}

interface WorkflowGroup {
  id: string;
  name: string;
  color: string;
  nodes: WorkflowNode[];
  parallel?: boolean;
}

const WORKFLOW_GROUPS: WorkflowGroup[] = [
  {
    id: 'discovery',
    name: 'Discovery',
    color: 'blue',
    parallel: true,
    nodes: [
      { id: 'crawl', name: 'Link Discovery', shortName: 'Links', icon: '🔍', group: 'discovery' },
      { id: 'capture', name: 'Screenshot Capture', shortName: 'Screenshots', icon: '📸', group: 'discovery' },
    ],
  },
  {
    id: 'checks',
    name: 'Quality',
    color: 'amber',
    nodes: [
      { id: 'checkers', name: 'Quality Checks', shortName: 'Checks', icon: '✓', group: 'analysis' },
    ],
  },
  {
    id: 'inspiration',
    name: 'Inspiration',
    color: 'sky',
    parallel: false,
    nodes: [
      { id: 'inspiration-detect', name: 'Page Type Detection', shortName: 'Detect', icon: '🔎', group: 'inspiration' },
      { id: 'inspiration-discover', name: 'Reference Discovery', shortName: 'Discover', icon: '✨', group: 'inspiration' },
      { id: 'inspiration-review', name: 'Inspiration Review', shortName: 'Review', icon: '👁️', group: 'inspiration' },
    ],
  },
  {
    id: 'analysis',
    name: 'Design Analysis',
    color: 'violet',
    nodes: [
      { id: 'phase1', name: 'Page Review', shortName: 'Page', icon: '📄', group: 'analysis' },
      { id: 'phase2', name: 'Site Context', shortName: 'Context', icon: '🌐', group: 'analysis' },
      { id: 'phase3', name: 'Optimization', shortName: 'Optimize', icon: '⚡', group: 'analysis' },
      { id: 'phase4', name: 'Enhanced Critique', shortName: 'Critique', icon: '🎨', group: 'analysis' },
    ],
  },
  {
    id: 'copy',
    name: 'Copy Analysis',
    color: 'emerald',
    nodes: [
      { id: 'phase1c', name: 'Copy Analysis', shortName: 'Copy', icon: '✏️', group: 'copy' },
      { id: 'phase2c', name: 'Site Messaging', shortName: 'Messaging', icon: '💬', group: 'copy' },
      { id: 'phase3c', name: 'Copy Recommendations', shortName: 'Recommend', icon: '📝', group: 'copy' },
      { id: 'phase4c', name: 'Copywriting Proposal', shortName: 'Proposal', icon: '📋', group: 'copy' },
    ],
  },
  {
    id: 'synthesis',
    name: 'Output',
    color: 'rose',
    nodes: [
      { id: 'synthesis', name: 'Issue Synthesis', shortName: 'Synthesis', icon: '🔄', group: 'synthesis' },
      { id: 'report', name: 'Report Generation', shortName: 'Reports', icon: '📊', group: 'synthesis' },
    ],
  },
  {
    id: 'planning',
    name: 'Planning',
    color: 'cyan',
    nodes: [
      { id: 'sitemap', name: 'Sitemap Generation', shortName: 'Sitemap', icon: '🗺️', group: 'planning' },
      { id: 'plan', name: 'Implementation Plan', shortName: 'Plan', icon: '📋', group: 'planning' },
    ],
  },
  {
    id: 'designer',
    name: 'Designer',
    color: 'fuchsia',
    nodes: [
      { id: 'page-design', name: 'Page Design', shortName: 'Design', icon: '🎨', group: 'designer' },
      { id: 'assets', name: 'Asset Generation', shortName: 'Assets', icon: '🖼️', group: 'designer' },
      { id: 'preview', name: 'Preview Generation', shortName: 'Preview', icon: '👁️', group: 'designer' },
    ],
  },
  {
    id: 'approval',
    name: 'Approval',
    color: 'lime',
    nodes: [
      { id: 'review', name: 'Design Review', shortName: 'Review', icon: '✅', group: 'approval' },
      { id: 'export', name: 'Export', shortName: 'Export', icon: '📤', group: 'approval' },
    ],
  },
];

export function WorkflowDiagram({
  phases,
  isRunning,
  onPhaseClick,
  onIssueClick,
  onReportClick,
}: WorkflowDiagramProps) {
  const [expandedNode, setExpandedNode] = useState<string | null>(null);

  // Get phase data by ID
  const getPhase = (id: string): PhaseProgress | undefined => {
    return phases.find(p => p.id === id);
  };

  // Check if a group is active (has running nodes)
  const isGroupActive = (group: WorkflowGroup): boolean => {
    return group.nodes.some(node => getPhase(node.id)?.status === 'running');
  };

  // Check if a group is complete
  const isGroupComplete = (group: WorkflowGroup): boolean => {
    return group.nodes.every(node => {
      const phase = getPhase(node.id);
      return phase?.status === 'success' || phase?.status === 'failed' || phase?.status === 'skipped';
    });
  };

  // Get group status color
  const getGroupStatusColor = (group: WorkflowGroup): string => {
    if (isGroupActive(group)) return 'border-violet-500 shadow-violet-500/20';
    if (isGroupComplete(group)) {
      const hasFailure = group.nodes.some(node => getPhase(node.id)?.status === 'failed');
      return hasFailure ? 'border-red-500/50' : 'border-emerald-500/50';
    }
    return 'border-gray-700';
  };

  return (
    <div className="card">
      <h2 className="card-title mb-4 flex items-center gap-2">
        <span className="text-lg">🔄</span>
        Design Forge Status
        {isRunning && (
          <span className="ml-auto text-xs text-violet-400 flex items-center gap-2">
            <span className="w-2 h-2 bg-violet-500 rounded-full animate-pulse"></span>
            Running
          </span>
        )}
      </h2>

      {/* Main workflow visualization */}
      <div className="relative">
        {/* No-scroll container - fit everything horizontally */}
        <div className="pb-4">
          <div className="flex items-start gap-1 justify-center flex-wrap">
            {WORKFLOW_GROUPS.map((group, groupIdx) => {
              // Check if any phases in this group exist
              const hasAnyPhase = group.nodes.some(node => getPhase(node.id));
              if (!hasAnyPhase) return null;

              return (
                <div key={group.id} className="flex items-center">
                  {/* Group container */}
                  <div className={`rounded-lg border p-2 transition-all duration-300 flex-shrink ${getGroupStatusColor(group)} ${
                    isGroupActive(group) ? 'shadow-lg' : ''
                  }`}>
                    {/* Group header */}
                    <div className="text-[9px] text-gray-500 uppercase tracking-wider mb-1.5 text-center font-medium">
                      {group.name}
                    </div>

                    {/* Nodes - use 2x2 grid for groups with 4 nodes */}
                    <div className={`${
                      group.parallel ? 'flex flex-col gap-1' :
                      group.nodes.length === 4 ? 'grid grid-cols-2 gap-1' :
                      'flex gap-1'
                    }`}>
                      {group.nodes.map((node, nodeIdx) => {
                        const phase = getPhase(node.id);
                        if (!phase) return null;

                        return (
                          <WorkflowNode
                            key={node.id}
                            node={node}
                            phase={phase}
                            isExpanded={expandedNode === node.id}
                            onToggle={() => setExpandedNode(expandedNode === node.id ? null : node.id)}
                            onPhaseClick={onPhaseClick}
                            onIssueClick={onIssueClick}
                            onReportClick={onReportClick}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Connection arrow */}
                  {groupIdx < WORKFLOW_GROUPS.length - 1 && (
                    <div className="flex items-center px-1">
                      <ConnectionArrow
                        isActive={isGroupComplete(group) && isGroupActive(WORKFLOW_GROUPS[groupIdx + 1])}
                        isComplete={isGroupComplete(group)}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="mt-4 pt-4 border-t border-gray-800 flex items-center justify-center gap-6 text-xs text-gray-500">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-gray-600"></div>
          <span>Pending</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-violet-500 animate-pulse"></div>
          <span>Running</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
          <span>Complete</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
          <span>Failed</span>
        </div>
      </div>
    </div>
  );
}

function WorkflowNode({
  node,
  phase,
  isExpanded,
  onToggle,
  onPhaseClick,
  onIssueClick,
  onReportClick,
}: {
  node: WorkflowNode;
  phase: PhaseProgress;
  isExpanded: boolean;
  onToggle: () => void;
  onPhaseClick?: (phase: PhaseProgress) => void;
  onIssueClick?: (detail: PhaseDetail) => void;
  onReportClick?: (detail: PhaseDetail) => void;
}) {
  const statusStyles: Record<string, { bg: string; border: string; text: string; icon: string }> = {
    pending: { bg: 'bg-gray-800', border: 'border-gray-700', text: 'text-gray-400', icon: '○' },
    running: { bg: 'bg-violet-900/30', border: 'border-violet-500', text: 'text-violet-300', icon: '◉' },
    success: { bg: 'bg-emerald-900/20', border: 'border-emerald-500/50', text: 'text-emerald-400', icon: '✓' },
    failed: { bg: 'bg-red-900/20', border: 'border-red-500/50', text: 'text-red-400', icon: '✗' },
    skipped: { bg: 'bg-gray-800/50', border: 'border-gray-700', text: 'text-gray-500', icon: '–' },
  };

  const style = statusStyles[phase.status] || statusStyles.pending;
  const hasDetails = phase.details && phase.details.length > 0;
  const issueCount = phase.details?.filter(d => d.type === 'issue').length || 0;
  const hasIssues = issueCount > 0;

  return (
    <div className="relative">
      {/* Main node */}
      <div
        className={`
          relative w-[52px] rounded-md border p-1 cursor-pointer transition-all duration-200
          ${style.bg} ${style.border}
          ${phase.status === 'running' ? 'shadow-md shadow-violet-500/20' : ''}
          hover:scale-105 hover:shadow-sm
        `}
        onClick={onToggle}
      >
        {/* Status indicator dot */}
        <div className={`absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-gray-900 ${
          phase.status === 'running' ? 'bg-violet-500 animate-pulse' :
          phase.status === 'success' ? 'bg-emerald-500' :
          phase.status === 'failed' ? 'bg-red-500' :
          'bg-gray-600'
        }`}></div>

        {/* Icon and name */}
        <div className="flex flex-col items-center text-center">
          <span className="text-sm mb-0.5">{node.icon}</span>
          <span className={`text-[8px] font-medium leading-tight ${style.text}`}>{node.shortName}</span>

          {/* Progress or status message */}
          {phase.status === 'running' && (
            <div className="mt-1 w-full">
              {phase.progress !== undefined && (
                <div className="h-0.5 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-violet-500 transition-all duration-300"
                    style={{ width: `${phase.progress}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Duration for completed */}
          {phase.durationMs && phase.status !== 'running' && (
            <div className="text-[7px] text-gray-500 mt-0.5">
              {Math.round(phase.durationMs / 1000)}s
            </div>
          )}

          {/* Issue badge */}
          {hasIssues && phase.status !== 'running' && (
            <div className="absolute -bottom-0.5 -right-0.5 bg-amber-500 text-[7px] text-black font-bold px-1 rounded-full leading-none py-0.5">
              {issueCount}
            </div>
          )}
        </div>
      </div>

      {/* Expanded details panel - positioned below with smart overflow */}
      {isExpanded && hasDetails && (
        <div className="fixed inset-0 z-30" onClick={(e) => { e.stopPropagation(); onToggle(); }}>
          <div
            className="absolute z-40 w-[280px] bg-gray-900 rounded-lg border border-gray-700 shadow-2xl overflow-hidden"
            style={{
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-2 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
              <span className="text-sm font-medium text-white">{node.name}</span>
              <button
                onClick={(e) => { e.stopPropagation(); onToggle(); }}
                className="text-gray-400 hover:text-white text-lg"
              >
                ✕
              </button>
            </div>
            <div className="max-h-[300px] overflow-auto p-2">
              {phase.details?.map((detail, idx) => (
                <NodeDetailRow
                  key={idx}
                  detail={detail}
                  onClick={() => {
                    if (detail.type === 'issue' && onIssueClick) {
                      onIssueClick(detail);
                    } else if (detail.type === 'info' && detail.value?.startsWith('/api/reports/') && onReportClick) {
                      onReportClick(detail);
                    }
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NodeDetailRow({
  detail,
  onClick,
}: {
  detail: PhaseDetail;
  onClick?: () => void;
}) {
  const isClickable = detail.type === 'issue' || (detail.type === 'info' && detail.value?.startsWith('/api/reports/'));

  const severityColors: Record<string, string> = {
    critical: 'text-red-400',
    high: 'text-orange-400',
    medium: 'text-yellow-400',
    low: 'text-blue-400',
    info: 'text-gray-400',
  };

  const statusColors: Record<string, string> = {
    pass: 'text-emerald-400',
    fail: 'text-red-400',
    warning: 'text-yellow-400',
    info: 'text-blue-400',
  };

  return (
    <div
      className={`flex items-center gap-2 px-2 py-1.5 rounded text-xs ${
        isClickable ? 'cursor-pointer hover:bg-gray-800' : ''
      }`}
      onClick={isClickable ? onClick : undefined}
    >
      {detail.type === 'issue' && (
        <>
          <span className={severityColors[detail.severity || 'info']}>⚠</span>
          <span className="flex-1 text-gray-300 truncate">{detail.label}</span>
          {detail.severity && (
            <span className={`text-[10px] ${severityColors[detail.severity]}`}>
              {detail.severity.toUpperCase()}
            </span>
          )}
        </>
      )}
      {detail.type === 'check' && (
        <>
          <span className={statusColors[detail.status || 'info']}>
            {detail.status === 'pass' ? '✓' : detail.status === 'fail' ? '✗' : '•'}
          </span>
          <span className="flex-1 text-gray-300">{detail.label}</span>
          {detail.value && (
            <span className={`text-[10px] ${statusColors[detail.status || 'info']}`}>
              {detail.value}
            </span>
          )}
        </>
      )}
      {detail.type === 'screenshot' && (
        <>
          <span className="text-blue-400">📸</span>
          <span className="flex-1 text-gray-300">{detail.label}</span>
        </>
      )}
      {detail.type === 'info' && (
        <>
          <span className="text-violet-400">
            {detail.value?.startsWith('/api/reports/') ? '📄' : 'ℹ'}
          </span>
          <span className="flex-1 text-gray-300">{detail.label}</span>
          {detail.value && !detail.value.startsWith('/api/') && (
            <span className={`text-[10px] ${statusColors[detail.status || 'info']}`}>
              {detail.value}
            </span>
          )}
          {detail.value?.startsWith('/api/reports/') && (
            <span className="text-[10px] text-violet-400">View →</span>
          )}
        </>
      )}
    </div>
  );
}

function ConnectionArrow({ isActive, isComplete }: { isActive: boolean; isComplete: boolean }) {
  return (
    <div className="relative w-4 flex items-center justify-center">
      {/* Arrow line */}
      <div className={`h-px w-full ${
        isActive ? 'bg-violet-500' :
        isComplete ? 'bg-emerald-500/50' :
        'bg-gray-700'
      }`}>
        {/* Animated dot for active connection */}
        {isActive && (
          <div className="absolute top-1/2 -translate-y-1/2 left-0 w-1.5 h-1.5 bg-violet-400 rounded-full animate-flow"></div>
        )}
      </div>
      {/* Arrow head */}
      <div className={`absolute right-0 w-0 h-0 border-t-[3px] border-t-transparent border-b-[3px] border-b-transparent border-l-[4px] ${
        isActive ? 'border-l-violet-500' :
        isComplete ? 'border-l-emerald-500/50' :
        'border-l-gray-700'
      }`}></div>
    </div>
  );
}

// Add animation keyframes via style tag
const AnimationStyles = () => (
  <style jsx global>{`
    @keyframes flow {
      0% { left: 0; opacity: 1; }
      100% { left: calc(100% - 8px); opacity: 0; }
    }
    .animate-flow {
      animation: flow 1s ease-in-out infinite;
    }
  `}</style>
);
