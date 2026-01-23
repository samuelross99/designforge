'use client';

import { useState, useEffect } from 'react';

// =============================================================================
// Types
// =============================================================================

type PhaseStatus = 'not-started' | 'in-progress' | 'completed' | 'failed' | 'skipped' | 'awaiting-approval' | 'awaiting-input' | 'paused';

interface SubPhaseProgress {
  id: string;
  name: string;
  status: PhaseStatus;
  progress: number;
  error?: string;
}

interface PhaseProgress {
  phaseId: string;
  phaseNumber: number;
  name: string;
  status: PhaseStatus;
  progress: number;
  message?: string;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  subPhases: SubPhaseProgress[];
  canRunParallel: boolean;
  error?: string;
}

interface ApprovalGate {
  gateId: string;
  status: 'pending' | 'approved' | 'rejected' | 'skipped';
  feedback?: string;
}

interface WorkflowPhaseProgressProps {
  phases: PhaseProgress[];
  currentPhase: string;
  overallProgress: number;
  parallelPhases: string[];
  approvalGates: ApprovalGate[];
  onApprove?: (gateId: string, feedback?: string) => void;
  onReject?: (gateId: string, reason: string) => void;
}

// =============================================================================
// Phase Configuration
// =============================================================================

const PHASE_CONFIG = [
  { id: 'setup', number: 0, name: 'Setup', icon: '⚙️', description: 'Project Configuration' },
  { id: 'discovery', number: 1, name: 'Discovery', icon: '🔍', description: 'Links & Screenshots' },
  { id: 'quality', number: 2, name: 'Quality', icon: '✓', description: 'Checks & Validation' },
  { id: 'analysis', number: 3, name: 'Analysis', icon: '📊', description: 'Design & Copy Analysis' },
  { id: 'preliminary-recommendations', number: 4, name: 'Preliminary', icon: '💡', description: 'Initial Recommendations' },
  { id: 'research', number: 5, name: 'Research', icon: '🔬', description: 'Inspiration & Competitors' },
  { id: 'enhanced-recommendations', number: 6, name: 'Enhanced', icon: '✨', description: 'Final Recommendations' },
  { id: 'designer', number: 7, name: 'Designer', icon: '🎨', description: 'Iterative Design' },
  { id: 'wrap-up', number: 8, name: 'Wrap-up', icon: '📦', description: 'Export & Prompts' },
];

// =============================================================================
// Status Badge Component
// =============================================================================

function StatusBadge({ status }: { status: PhaseStatus }) {
  const statusConfig: Record<PhaseStatus, { label: string; className: string }> = {
    'not-started': { label: 'Not Started', className: 'bg-gray-700 text-gray-300' },
    'in-progress': { label: 'In Progress', className: 'bg-blue-600 text-white animate-pulse' },
    'completed': { label: 'Completed', className: 'bg-emerald-600 text-white' },
    'failed': { label: 'Failed', className: 'bg-red-600 text-white' },
    'skipped': { label: 'Skipped', className: 'bg-gray-600 text-gray-300' },
    'awaiting-approval': { label: 'Awaiting Approval', className: 'bg-amber-600 text-white animate-pulse' },
    'awaiting-input': { label: 'Awaiting Input', className: 'bg-violet-600 text-white animate-pulse' },
    'paused': { label: 'Paused', className: 'bg-gray-600 text-white' },
  };

  const config = statusConfig[status];

  return (
    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${config.className}`}>
      {config.label}
    </span>
  );
}

// =============================================================================
// Phase Card Component
// =============================================================================

function PhaseCard({
  phase,
  config,
  isCurrentPhase,
  isParallel,
  approvalGate,
  onApprove,
  onReject,
}: {
  phase: PhaseProgress;
  config: typeof PHASE_CONFIG[0];
  isCurrentPhase: boolean;
  isParallel: boolean;
  approvalGate?: ApprovalGate;
  onApprove?: (feedback?: string) => void;
  onReject?: (reason: string) => void;
}) {
  const [showDetails, setShowDetails] = useState(false);
  const [approvalFeedback, setApprovalFeedback] = useState('');

  const borderColor = {
    'not-started': 'border-gray-700',
    'in-progress': 'border-blue-500',
    'completed': 'border-emerald-500',
    'failed': 'border-red-500',
    'skipped': 'border-gray-600',
    'awaiting-approval': 'border-amber-500',
    'awaiting-input': 'border-violet-500',
    'paused': 'border-gray-600',
  }[phase.status];

  const bgColor = isCurrentPhase ? 'bg-gray-800/80' : 'bg-gray-900/50';

  return (
    <div
      className={`relative rounded-lg border-2 ${borderColor} ${bgColor} p-4 transition-all ${
        isCurrentPhase ? 'ring-2 ring-blue-500/50' : ''
      }`}
    >
      {/* Parallel indicator */}
      {isParallel && phase.status === 'in-progress' && (
        <div className="absolute -top-2 -right-2 px-2 py-0.5 text-xs bg-violet-600 text-white rounded-full">
          Parallel
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{config.icon}</span>
          <div>
            <div className="font-semibold text-white">
              Phase {config.number}: {config.name}
            </div>
            <div className="text-xs text-gray-400">{config.description}</div>
          </div>
        </div>
        <StatusBadge status={phase.status} />
      </div>

      {/* Progress bar */}
      {phase.status === 'in-progress' && (
        <div className="mb-3">
          <div className="flex items-center justify-between text-xs text-gray-400 mb-1">
            <span>{phase.message || 'Processing...'}</span>
            <span>{phase.progress}%</span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${phase.progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Duration */}
      {phase.durationMs && phase.status === 'completed' && (
        <div className="text-xs text-gray-500 mb-2">
          Completed in {(phase.durationMs / 1000).toFixed(1)}s
        </div>
      )}

      {/* Error message */}
      {phase.error && (
        <div className="text-xs text-red-400 bg-red-900/20 rounded p-2 mb-2">
          {phase.error}
        </div>
      )}

      {/* Sub-phases */}
      {phase.subPhases.length > 0 && (
        <div className="mt-3 pt-3 border-t border-gray-700">
          <button
            onClick={() => setShowDetails(!showDetails)}
            className="text-xs text-gray-400 hover:text-gray-200 flex items-center gap-1"
          >
            <svg
              className={`w-3 h-3 transition-transform ${showDetails ? 'rotate-90' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
            {phase.subPhases.length} sub-phases
          </button>
          {showDetails && (
            <div className="mt-2 space-y-1">
              {phase.subPhases.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between text-xs">
                  <span className="text-gray-300">{sub.name}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-16 h-1 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${
                          sub.status === 'completed' ? 'bg-emerald-500' :
                          sub.status === 'in-progress' ? 'bg-blue-500' :
                          sub.status === 'failed' ? 'bg-red-500' : 'bg-gray-600'
                        }`}
                        style={{ width: `${sub.progress}%` }}
                      />
                    </div>
                    <span className="text-gray-500 w-8 text-right">{sub.progress}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approval gate */}
      {approvalGate && approvalGate.status === 'pending' && phase.status === 'awaiting-approval' && (
        <div className="mt-3 pt-3 border-t border-amber-700/50">
          <div className="text-xs text-amber-400 mb-2 font-medium">
            Approval Required
          </div>
          <textarea
            value={approvalFeedback}
            onChange={(e) => setApprovalFeedback(e.target.value)}
            placeholder="Optional feedback..."
            className="w-full text-xs bg-gray-800 border border-gray-700 rounded p-2 text-gray-200 mb-2 resize-none"
            rows={2}
          />
          <div className="flex gap-2">
            <button
              onClick={() => onApprove?.(approvalFeedback)}
              className="flex-1 px-3 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors"
            >
              Approve
            </button>
            <button
              onClick={() => onReject?.(approvalFeedback || 'No reason provided')}
              className="flex-1 px-3 py-1.5 text-xs font-medium bg-red-600 hover:bg-red-500 text-white rounded transition-colors"
            >
              Reject
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function WorkflowPhaseProgress({
  phases,
  currentPhase,
  overallProgress,
  parallelPhases,
  approvalGates,
  onApprove,
  onReject,
}: WorkflowPhaseProgressProps) {
  return (
    <div className="space-y-6">
      {/* Overall Progress Header */}
      <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-semibold text-white">Workflow Progress</h2>
          <span className="text-2xl font-bold text-blue-400">{overallProgress}%</span>
        </div>
        <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-600 to-violet-600 transition-all duration-500"
            style={{ width: `${overallProgress}%` }}
          />
        </div>
        <div className="mt-2 flex items-center gap-4 text-xs text-gray-400">
          <span>
            {phases.filter((p) => p.status === 'completed').length} of {phases.length} phases complete
          </span>
          {parallelPhases.length > 0 && (
            <span className="text-violet-400">
              {parallelPhases.length} phases running in parallel
            </span>
          )}
        </div>
      </div>

      {/* Phase Timeline */}
      <div className="relative">
        {/* Connection line */}
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-gray-700 -translate-x-1/2 hidden lg:block" />

        {/* Phases Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PHASE_CONFIG.map((config) => {
            const phase = phases.find((p) => p.phaseId === config.id);
            if (!phase) return null;

            const approvalGate = approvalGates.find(
              (g) =>
                (config.id === 'enhanced-recommendations' && g.gateId === 'after-enhanced-recommendations') ||
                (config.id === 'designer' && g.gateId === 'after-designer')
            );

            return (
              <PhaseCard
                key={config.id}
                phase={phase}
                config={config}
                isCurrentPhase={currentPhase === config.id}
                isParallel={parallelPhases.includes(config.id)}
                approvalGate={approvalGate}
                onApprove={approvalGate ? (feedback) => onApprove?.(approvalGate.gateId, feedback) : undefined}
                onReject={approvalGate ? (reason) => onReject?.(approvalGate.gateId, reason) : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* Phase Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-gray-700" />
          <span>Not Started</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-blue-600 animate-pulse" />
          <span>In Progress</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-emerald-600" />
          <span>Completed</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-amber-600" />
          <span>Awaiting Approval</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-violet-600" />
          <span>Awaiting Input</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-full bg-red-600" />
          <span>Failed</span>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Designer Feedback Panel Component
// =============================================================================

interface DesignerFeedbackPanelProps {
  iterationNumber: number;
  subPhase: 'sitemap' | 'global' | 'page' | 'review';
  pageId?: string;
  outputPreview?: string;
  onFeedback: (feedback: {
    approved: boolean;
    positives: string[];
    negatives: string[];
    requestedChanges: string[];
    feedbackText?: string;
  }) => void;
}

export function DesignerFeedbackPanel({
  iterationNumber,
  subPhase,
  pageId,
  outputPreview,
  onFeedback,
}: DesignerFeedbackPanelProps) {
  const [positives, setPositives] = useState<string[]>([]);
  const [negatives, setNegatives] = useState<string[]>([]);
  const [requestedChanges, setRequestedChanges] = useState<string[]>([]);
  const [feedbackText, setFeedbackText] = useState('');
  const [newPositive, setNewPositive] = useState('');
  const [newNegative, setNewNegative] = useState('');
  const [newChange, setNewChange] = useState('');

  const subPhaseLabels = {
    sitemap: 'Sitemap Design',
    global: 'Global Design System',
    page: 'Page Design',
    review: 'Design Review',
  };

  const addItem = (list: string[], setList: (items: string[]) => void, item: string, setInput: (v: string) => void) => {
    if (item.trim()) {
      setList([...list, item.trim()]);
      setInput('');
    }
  };

  const removeItem = (list: string[], setList: (items: string[]) => void, index: number) => {
    setList(list.filter((_, i) => i !== index));
  };

  const handleApprove = () => {
    onFeedback({
      approved: true,
      positives,
      negatives,
      requestedChanges,
      feedbackText: feedbackText || undefined,
    });
  };

  const handleRequestRevision = () => {
    onFeedback({
      approved: false,
      positives,
      negatives,
      requestedChanges,
      feedbackText: feedbackText || undefined,
    });
  };

  return (
    <div className="bg-gray-800/50 rounded-lg border border-gray-700 p-6">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-white">
          {subPhaseLabels[subPhase]} - Iteration {iterationNumber}
        </h3>
        {pageId && <div className="text-sm text-gray-400">Page: {pageId}</div>}
      </div>

      {/* Preview placeholder */}
      {outputPreview && (
        <div className="mb-4 p-4 bg-gray-900 rounded-lg border border-gray-700">
          <div className="text-xs text-gray-500 mb-2">Design Preview</div>
          <div className="text-gray-300 text-sm">{outputPreview}</div>
        </div>
      )}

      {/* Positives */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-200 mb-2">
          What do you like? (helps the AI learn your preferences)
        </label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={newPositive}
            onChange={(e) => setNewPositive(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addItem(positives, setPositives, newPositive, setNewPositive)}
            placeholder="e.g., Clean layout, good typography"
            className="flex-1 text-sm bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-200"
          />
          <button
            onClick={() => addItem(positives, setPositives, newPositive, setNewPositive)}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-sm"
          >
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {positives.map((item, i) => (
            <span
              key={i}
              className="px-2 py-1 bg-emerald-900/50 text-emerald-300 text-xs rounded-full flex items-center gap-1"
            >
              {item}
              <button onClick={() => removeItem(positives, setPositives, i)} className="hover:text-white">
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Negatives */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-200 mb-2">
          What should be avoided?
        </label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={newNegative}
            onChange={(e) => setNewNegative(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addItem(negatives, setNegatives, newNegative, setNewNegative)}
            placeholder="e.g., Too cluttered, wrong colors"
            className="flex-1 text-sm bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-200"
          />
          <button
            onClick={() => addItem(negatives, setNegatives, newNegative, setNewNegative)}
            className="px-3 py-2 bg-red-600 hover:bg-red-500 text-white rounded text-sm"
          >
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {negatives.map((item, i) => (
            <span
              key={i}
              className="px-2 py-1 bg-red-900/50 text-red-300 text-xs rounded-full flex items-center gap-1"
            >
              {item}
              <button onClick={() => removeItem(negatives, setNegatives, i)} className="hover:text-white">
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Requested Changes */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-200 mb-2">
          Specific changes requested
        </label>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            value={newChange}
            onChange={(e) => setNewChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addItem(requestedChanges, setRequestedChanges, newChange, setNewChange)}
            placeholder="e.g., Make the header larger, add more whitespace"
            className="flex-1 text-sm bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-200"
          />
          <button
            onClick={() => addItem(requestedChanges, setRequestedChanges, newChange, setNewChange)}
            className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded text-sm"
          >
            Add
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {requestedChanges.map((item, i) => (
            <span
              key={i}
              className="px-2 py-1 bg-amber-900/50 text-amber-300 text-xs rounded-full flex items-center gap-1"
            >
              {item}
              <button onClick={() => removeItem(requestedChanges, setRequestedChanges, i)} className="hover:text-white">
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Additional Feedback */}
      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-200 mb-2">
          Additional feedback (optional)
        </label>
        <textarea
          value={feedbackText}
          onChange={(e) => setFeedbackText(e.target.value)}
          placeholder="Any other comments or context..."
          className="w-full text-sm bg-gray-900 border border-gray-700 rounded px-3 py-2 text-gray-200 resize-none"
          rows={3}
        />
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button
          onClick={handleApprove}
          className="flex-1 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded transition-colors"
        >
          Approve Design
        </button>
        <button
          onClick={handleRequestRevision}
          disabled={requestedChanges.length === 0 && negatives.length === 0}
          className="flex-1 px-4 py-2 bg-amber-600 hover:bg-amber-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-medium rounded transition-colors"
        >
          Request Revision
        </button>
      </div>
    </div>
  );
}

export default WorkflowPhaseProgress;
