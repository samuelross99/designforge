'use client';

import { useState, useEffect } from 'react';
import { useRun, PhaseDetail, PhaseProgress, UserQuestion, PlanItem } from '../_context/run-context';

// =============================================================================
// Status Badge
// =============================================================================

export function StatusBadge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    pending: 'badge bg-gray-500/20 text-gray-400',
    running: 'badge badge-running',
    paused: 'badge bg-amber-500/20 text-amber-400',
    success: 'badge badge-success',
    failed: 'badge badge-critical',
    cancelled: 'badge bg-orange-500/20 text-orange-400',
  };
  return <span className={classes[status] || classes.pending}>{status}</span>;
}

// =============================================================================
// Issue Count Card
// =============================================================================

export function IssueCountCard({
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

// =============================================================================
// Phase Row
// =============================================================================

export function PhaseRow({ phase }: { phase: PhaseProgress }) {
  const { setSelectedScreenshot, setSelectedIssue, handleReportClick } = useRun();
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

      {expanded && (
        <div className="mt-3 ml-7 pl-4 border-l-2 border-gray-700 space-y-2 pb-2">
          {phase.details && phase.details.length > 0 ? (
            phase.details.map((detail, idx) => (
              <PhaseDetailRow
                key={idx}
                detail={detail}
                onScreenshotClick={setSelectedScreenshot}
                onIssueClick={setSelectedIssue}
                onReportClick={handleReportClick}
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

// =============================================================================
// Phase Detail Row
// =============================================================================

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

  if (detail.type === 'screenshot') {
    return (
      <div
        className="flex items-center gap-3 text-xs p-2 -mx-2 rounded-lg cursor-pointer hover:bg-gray-700/50 transition-colors group"
        onClick={handleClick}
      >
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

// =============================================================================
// Question Card
// =============================================================================

export function QuestionCard({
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

// =============================================================================
// Plan Item Card
// =============================================================================

export function PlanItemCard({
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
// Screenshot Modal
// =============================================================================

export function ScreenshotModal() {
  const { selectedScreenshot, setSelectedScreenshot } = useRun();

  useEffect(() => {
    if (!selectedScreenshot) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedScreenshot(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedScreenshot, setSelectedScreenshot]);

  if (!selectedScreenshot) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm"
      onClick={() => setSelectedScreenshot(null)}
    >
      <div
        className="relative max-w-[90vw] max-h-[90vh] bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 bg-gray-800 border-b border-gray-700">
          <div>
            <h3 className="font-medium text-white">{selectedScreenshot.label}</h3>
            <div className="text-xs text-gray-400">
              {selectedScreenshot.breakpoint && `${selectedScreenshot.breakpoint}`}
              {selectedScreenshot.page && ` • ${selectedScreenshot.page}`}
            </div>
          </div>
          <button
            onClick={() => setSelectedScreenshot(null)}
            className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4 overflow-auto max-h-[calc(90vh-80px)]">
          {selectedScreenshot.fullUrl ? (
            <img
              src={selectedScreenshot.fullUrl}
              alt={selectedScreenshot.label}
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

        <div className="px-4 py-3 bg-gray-800 border-t border-gray-700 flex items-center justify-between text-xs text-gray-400">
          <span>Press ESC or click outside to close</span>
          {selectedScreenshot.value && <span>{selectedScreenshot.value}</span>}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Issue Detail Modal
// =============================================================================

export function IssueDetailModal() {
  const { selectedIssue, setSelectedIssue } = useRun();

  useEffect(() => {
    if (!selectedIssue) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedIssue(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedIssue, setSelectedIssue]);

  if (!selectedIssue) return null;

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
      onClick={() => setSelectedIssue(null)}
    >
      <div
        className="relative w-full max-w-2xl bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <span className={`px-3 py-1 rounded-lg text-sm font-medium border ${severityColors[selectedIssue.severity || 'info']}`}>
                {selectedIssue.severity?.toUpperCase() || 'INFO'}
              </span>
              {selectedIssue.category && (
                <span className="px-2 py-1 rounded bg-gray-700 text-gray-300 text-xs capitalize">
                  {selectedIssue.category}
                </span>
              )}
            </div>
            <h3 className="font-semibold text-white text-lg">{selectedIssue.label}</h3>
          </div>
          <button
            onClick={() => setSelectedIssue(null)}
            className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white ml-4"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[60vh] overflow-auto">
          <div className={`p-3 rounded-lg border ${severityColors[selectedIssue.severity || 'info']}`}>
            <div className="text-xs font-medium mb-1 opacity-80">Severity Level</div>
            <p className="text-sm">{severityDescriptions[selectedIssue.severity || 'info']}</p>
          </div>

          <div>
            <h4 className="text-sm font-medium text-gray-400 mb-2">Problem Description</h4>
            <p className="text-gray-300">
              {selectedIssue.description || selectedIssue.label}
            </p>
          </div>

          {(selectedIssue.element || selectedIssue.selector) && (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Affected Element</h4>
              <div className="bg-gray-800 rounded-lg p-3 font-mono text-sm">
                {selectedIssue.element && <div className="text-gray-300 mb-1">{selectedIssue.element}</div>}
                {selectedIssue.selector && (
                  <div className="text-gray-500 text-xs">
                    Selector: <code className="bg-gray-700 px-1 rounded">{selectedIssue.selector}</code>
                  </div>
                )}
              </div>
            </div>
          )}

          {selectedIssue.proposedFix ? (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Proposed Fix</h4>
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4">
                <p className="text-emerald-300 mb-3">{selectedIssue.proposedFix.description}</p>

                {selectedIssue.proposedFix.code && (
                  <div className="mt-3">
                    <div className="text-xs text-gray-400 mb-1">Code Change:</div>
                    <pre className="bg-gray-900 rounded-lg p-3 text-sm overflow-auto">
                      <code className="text-emerald-400">{selectedIssue.proposedFix.code}</code>
                    </pre>
                  </div>
                )}

                {selectedIssue.proposedFix.impact && (
                  <div className="mt-3 text-xs text-gray-400">
                    <span className="font-medium">Impact:</span> {selectedIssue.proposedFix.impact}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              <h4 className="text-sm font-medium text-gray-400 mb-2">Recommended Action</h4>
              <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4">
                <p className="text-violet-300 text-sm">
                  Review the affected element and consider how to address this {selectedIssue.severity || 'info'}-severity issue.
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

        <div className="px-6 py-4 bg-gray-800 border-t border-gray-700 flex items-center justify-between">
          <span className="text-xs text-gray-500">Press ESC or click outside to close</span>
          <button
            onClick={() => setSelectedIssue(null)}
            className="btn btn-primary text-sm"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Report Modal
// =============================================================================

export function ReportModal() {
  const { selectedReport, setSelectedReport, reportContent, loadingReport } = useRun();
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    if (!selectedReport) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedReport(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [selectedReport, setSelectedReport]);

  if (!selectedReport) return null;

  async function copyContent() {
    if (!reportContent) return;
    setCopying(true);
    await navigator.clipboard.writeText(reportContent);
    setTimeout(() => setCopying(false), 2000);
  }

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

      if (line.startsWith('|')) {
        flushList();
        if (line.includes('---')) {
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
      else if (line.match(/^[-*] /)) {
        listItems.push(line.slice(2));
      } else if (line.match(/^\d+\. /)) {
        listItems.push(line.replace(/^\d+\. /, ''));
      }
      else if (line.startsWith('> ')) {
        flushList();
        elements.push(
          <blockquote key={`quote-${idx}`} className="border-l-4 border-violet-500 pl-4 py-1 my-2 text-gray-300 italic">
            {line.slice(2)}
          </blockquote>
        );
      }
      else if (line.match(/^[-*_]{3,}$/)) {
        flushList();
        elements.push(<hr key={`hr-${idx}`} className="my-4 border-gray-700" />);
      }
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
      onClick={() => setSelectedReport(null)}
    >
      <div
        className="relative w-full max-w-4xl max-h-[90vh] bg-gray-900 rounded-xl overflow-hidden shadow-2xl border border-gray-700 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 bg-gray-800 border-b border-gray-700">
          <div className="flex items-center gap-3">
            <span className="text-2xl">📄</span>
            <div>
              <h3 className="font-semibold text-white text-lg">{selectedReport.label}</h3>
              <p className="text-xs text-gray-400">Design Review Report</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={copyContent}
              disabled={loadingReport || !reportContent}
              className="btn btn-ghost text-sm"
            >
              {copying ? 'Copied!' : 'Copy'}
            </button>
            <button
              onClick={() => setSelectedReport(null)}
              className="p-2 rounded-lg hover:bg-gray-700 transition-colors text-gray-400 hover:text-white"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-6">
          {loadingReport ? (
            <div className="flex items-center justify-center py-16">
              <div className="animate-spin w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full"></div>
              <span className="ml-3 text-gray-400">Loading report...</span>
            </div>
          ) : reportContent ? (
            <div className="prose prose-invert max-w-none">
              {renderMarkdown(reportContent)}
            </div>
          ) : (
            <div className="text-center py-16 text-gray-500">
              No content available
            </div>
          )}
        </div>

        <div className="px-6 py-3 bg-gray-800 border-t border-gray-700 flex items-center justify-between text-xs text-gray-500">
          <span>Press ESC or click outside to close</span>
          <span>{reportContent ? `${reportContent.split('\n').length} lines` : ''}</span>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Run Modals (wrapper for all modals)
// =============================================================================

export function RunModals() {
  return (
    <>
      <ScreenshotModal />
      <IssueDetailModal />
      <ReportModal />
    </>
  );
}
