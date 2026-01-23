'use client';

import { useState, useEffect, useMemo } from 'react';

interface PlanItem {
  id: string;
  category: string;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  effort: 'trivial' | 'small' | 'medium' | 'large';
  status: 'pending' | 'accepted' | 'rejected' | 'modified';
  suggestedFix: {
    description: string;
    code?: string;
    beforeAfter?: { before: string; after: string };
  };
  userNote?: string;
  rejectionReason?: string;
  pageUrl?: string;
  breakpoint?: string;
  issueIds?: string[];
}

interface Plan {
  id: string;
  status: 'draft' | 'reviewing' | 'approved' | 'exported';
  items: PlanItem[];
  summary: {
    totalItems: number;
    acceptedCount: number;
    rejectedCount: number;
    pendingCount: number;
    modifiedCount: number;
  };
}

interface ImplementationPlanReviewProps {
  plan: Plan;
  runId: string;
  onUpdateItem: (itemId: string, updates: Partial<PlanItem>) => Promise<void>;
  onRegeneratePlan: () => Promise<void>;
  onFinalizePlan: () => Promise<void>;
  onGeneratePrompt: () => Promise<void>;
  isRegenerating?: boolean;
}

type FilterType = 'all' | 'pending' | 'accepted' | 'rejected' | 'modified';
type CategoryType = 'all' | 'visual' | 'copy' | 'accessibility' | 'performance' | 'seo' | 'responsive';
type SortType = 'priority' | 'category' | 'effort' | 'status';

const PRIORITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
const EFFORT_ORDER = { trivial: 0, small: 1, medium: 2, large: 3 };

export function ImplementationPlanReview({
  plan,
  runId,
  onUpdateItem,
  onRegeneratePlan,
  onFinalizePlan,
  onGeneratePrompt,
  isRegenerating = false,
}: ImplementationPlanReviewProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryType>('all');
  const [sortBy, setSortBy] = useState<SortType>('priority');
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

  // Calculate statistics
  const stats = useMemo(() => {
    const byCategory: Record<string, number> = {};
    const byPriority: Record<string, number> = {};

    plan.items.forEach(item => {
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
      byPriority[item.priority] = (byPriority[item.priority] || 0) + 1;
    });

    return { byCategory, byPriority };
  }, [plan.items]);

  // Filter and sort items
  const filteredItems = useMemo(() => {
    let items = [...plan.items];

    // Apply status filter
    if (filter !== 'all') {
      items = items.filter(item => item.status === filter);
    }

    // Apply category filter
    if (categoryFilter !== 'all') {
      items = items.filter(item => item.category === categoryFilter);
    }

    // Sort items
    items.sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
        case 'category':
          return a.category.localeCompare(b.category);
        case 'effort':
          return EFFORT_ORDER[a.effort] - EFFORT_ORDER[b.effort];
        case 'status':
          return a.status.localeCompare(b.status);
        default:
          return 0;
      }
    });

    return items;
  }, [plan.items, filter, categoryFilter, sortBy]);

  // Group items by category for display
  const groupedItems = useMemo(() => {
    const groups: Record<string, PlanItem[]> = {};
    filteredItems.forEach(item => {
      if (!groups[item.category]) {
        groups[item.category] = [];
      }
      groups[item.category].push(item);
    });
    return groups;
  }, [filteredItems]);

  // Check if plan can be finalized (all items decided)
  const canFinalize = plan.summary.pendingCount === 0;
  const hasChanges = plan.summary.acceptedCount > 0 || plan.summary.modifiedCount > 0;

  const toggleExpanded = (itemId: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const handleBulkAction = async (action: 'accept' | 'reject', items: PlanItem[]) => {
    for (const item of items) {
      if (item.status === 'pending') {
        await onUpdateItem(item.id, { status: action === 'accept' ? 'accepted' : 'rejected' });
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header with Stats */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-xl font-bold text-white mb-1">Implementation Plan Review</h2>
            <p className="text-sm text-gray-400">
              Review each proposed change and decide whether to include it in the final implementation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-lg text-sm font-medium ${
              plan.status === 'draft' ? 'bg-gray-700 text-gray-300' :
              plan.status === 'reviewing' ? 'bg-violet-500/20 text-violet-400' :
              plan.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400' :
              'bg-blue-500/20 text-blue-400'
            }`}>
              {plan.status.charAt(0).toUpperCase() + plan.status.slice(1)}
            </span>
          </div>
        </div>

        {/* Progress Stats */}
        <div className="grid grid-cols-5 gap-4 mb-6">
          <StatCard label="Total" value={plan.summary.totalItems} color="gray" />
          <StatCard label="Pending" value={plan.summary.pendingCount} color="amber" />
          <StatCard label="Accepted" value={plan.summary.acceptedCount} color="emerald" />
          <StatCard label="Modified" value={plan.summary.modifiedCount} color="violet" />
          <StatCard label="Rejected" value={plan.summary.rejectedCount} color="red" />
        </div>

        {/* Progress Bar */}
        <div className="mb-6">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Review Progress</span>
            <span>{Math.round(((plan.summary.totalItems - plan.summary.pendingCount) / plan.summary.totalItems) * 100)}%</span>
          </div>
          <div className="h-2 bg-gray-800 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${(plan.summary.acceptedCount / plan.summary.totalItems) * 100}%` }}
            />
            <div
              className="h-full bg-violet-500 transition-all duration-300"
              style={{ width: `${(plan.summary.modifiedCount / plan.summary.totalItems) * 100}%` }}
            />
            <div
              className="h-full bg-red-500 transition-all duration-300"
              style={{ width: `${(plan.summary.rejectedCount / plan.summary.totalItems) * 100}%` }}
            />
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
              {(['all', 'pending', 'accepted', 'modified', 'rejected'] as FilterType[]).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    filter === f
                      ? 'bg-violet-500 text-white'
                      : 'text-gray-400 hover:text-white hover:bg-gray-700'
                  }`}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              ))}
            </div>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryType)}
              className="input text-sm py-1.5"
            >
              <option value="all">All Categories</option>
              {Object.keys(stats.byCategory).map(cat => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)} ({stats.byCategory[cat]})
                </option>
              ))}
            </select>

            {/* Sort */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortType)}
              className="input text-sm py-1.5"
            >
              <option value="priority">Sort by Priority</option>
              <option value="category">Sort by Category</option>
              <option value="effort">Sort by Effort</option>
              <option value="status">Sort by Status</option>
            </select>
          </div>

          {/* Bulk Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleBulkAction('accept', filteredItems)}
              disabled={!filteredItems.some(i => i.status === 'pending')}
              className="btn btn-ghost text-emerald-400 hover:bg-emerald-500/20 text-sm disabled:opacity-50"
            >
              Accept Visible
            </button>
            <button
              onClick={() => handleBulkAction('reject', filteredItems)}
              disabled={!filteredItems.some(i => i.status === 'pending')}
              className="btn btn-ghost text-red-400 hover:bg-red-500/20 text-sm disabled:opacity-50"
            >
              Reject Visible
            </button>
          </div>
        </div>
      </div>

      {/* Items List - Grouped by Category */}
      {Object.entries(groupedItems).map(([category, items]) => (
        <div key={category} className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-white capitalize flex items-center gap-2">
              <CategoryIcon category={category} />
              {category}
              <span className="text-sm font-normal text-gray-500">({items.length})</span>
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleBulkAction('accept', items)}
                disabled={!items.some(i => i.status === 'pending')}
                className="btn btn-ghost text-xs text-emerald-400 hover:bg-emerald-500/20 disabled:opacity-50"
              >
                Accept All
              </button>
              <button
                onClick={() => handleBulkAction('reject', items)}
                disabled={!items.some(i => i.status === 'pending')}
                className="btn btn-ghost text-xs text-red-400 hover:bg-red-500/20 disabled:opacity-50"
              >
                Reject All
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {items.map(item => (
              <PlanItemCard
                key={item.id}
                item={item}
                isExpanded={expandedItems.has(item.id)}
                onToggle={() => toggleExpanded(item.id)}
                onAccept={() => onUpdateItem(item.id, { status: 'accepted' })}
                onReject={(reason) => onUpdateItem(item.id, { status: 'rejected', rejectionReason: reason })}
                onModify={(note) => onUpdateItem(item.id, { status: 'modified', userNote: note })}
                onReset={() => onUpdateItem(item.id, { status: 'pending', userNote: undefined, rejectionReason: undefined })}
              />
            ))}
          </div>
        </div>
      ))}

      {/* Empty State */}
      {filteredItems.length === 0 && (
        <div className="card text-center py-12">
          <div className="text-4xl mb-4">
            {filter === 'pending' ? '🎉' : '🔍'}
          </div>
          <p className="text-gray-400">
            {filter === 'pending'
              ? 'All items have been reviewed!'
              : 'No items match the current filters.'}
          </p>
        </div>
      )}

      {/* Action Bar */}
      <div className="card bg-gray-800/50 sticky bottom-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-400">
            {plan.summary.pendingCount > 0 ? (
              <span className="text-amber-400">
                {plan.summary.pendingCount} item{plan.summary.pendingCount !== 1 ? 's' : ''} still pending review
              </span>
            ) : hasChanges ? (
              <span className="text-emerald-400">
                Ready to finalize: {plan.summary.acceptedCount + plan.summary.modifiedCount} changes to implement
              </span>
            ) : (
              <span className="text-gray-500">
                No changes selected. Reject all or modify some items.
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Regenerate with Changes */}
            {plan.summary.rejectedCount > 0 && (
              <button
                onClick={onRegeneratePlan}
                disabled={isRegenerating}
                className="btn btn-ghost text-violet-400 hover:bg-violet-500/20"
              >
                {isRegenerating ? (
                  <>
                    <span className="w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full animate-spin mr-2"></span>
                    Regenerating...
                  </>
                ) : (
                  'Regenerate Plan'
                )}
              </button>
            )}

            {/* Finalize */}
            <button
              onClick={() => setShowFinalizeConfirm(true)}
              disabled={!canFinalize || !hasChanges}
              className="btn btn-primary disabled:opacity-50"
            >
              Finalize Plan
            </button>
          </div>
        </div>
      </div>

      {/* Finalize Confirmation Modal */}
      {showFinalizeConfirm && (
        <FinalizeModal
          acceptedCount={plan.summary.acceptedCount}
          modifiedCount={plan.summary.modifiedCount}
          rejectedCount={plan.summary.rejectedCount}
          onConfirm={async () => {
            await onFinalizePlan();
            setShowFinalizeConfirm(false);
          }}
          onGeneratePrompt={async () => {
            await onGeneratePrompt();
            setShowFinalizeConfirm(false);
          }}
          onCancel={() => setShowFinalizeConfirm(false)}
        />
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    gray: 'text-gray-300',
    amber: 'text-amber-400',
    emerald: 'text-emerald-400',
    violet: 'text-violet-400',
    red: 'text-red-400',
  };

  return (
    <div className="text-center">
      <div className={`text-2xl font-bold ${colors[color]}`}>{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}

function CategoryIcon({ category }: { category: string }) {
  const icons: Record<string, string> = {
    visual: '🎨',
    copy: '✏️',
    accessibility: '♿',
    performance: '⚡',
    seo: '🔍',
    responsive: '📱',
  };
  return <span>{icons[category] || '📋'}</span>;
}

function PlanItemCard({
  item,
  isExpanded,
  onToggle,
  onAccept,
  onReject,
  onModify,
  onReset,
}: {
  item: PlanItem;
  isExpanded: boolean;
  onToggle: () => void;
  onAccept: () => void;
  onReject: (reason?: string) => void;
  onModify: (note: string) => void;
  onReset: () => void;
}) {
  const [rejectReason, setRejectReason] = useState(item.rejectionReason || '');
  const [modifyNote, setModifyNote] = useState(item.userNote || '');
  const [showRejectInput, setShowRejectInput] = useState(false);

  const priorityColors: Record<string, string> = {
    critical: 'bg-red-500/20 text-red-400 border-red-500/30',
    high: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    low: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  };

  const effortColors: Record<string, string> = {
    trivial: 'text-emerald-400',
    small: 'text-blue-400',
    medium: 'text-yellow-400',
    large: 'text-orange-400',
  };

  const statusStyles: Record<string, string> = {
    pending: 'border-gray-700',
    accepted: 'border-emerald-500/50 bg-emerald-500/5',
    rejected: 'border-red-500/50 bg-red-500/5 opacity-75',
    modified: 'border-violet-500/50 bg-violet-500/5',
  };

  return (
    <div className={`border rounded-lg transition-all duration-200 ${statusStyles[item.status]}`}>
      {/* Header - Always visible */}
      <div
        className="p-4 cursor-pointer hover:bg-gray-800/30 transition-colors"
        onClick={onToggle}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className={`px-2 py-0.5 text-xs font-medium rounded border ${priorityColors[item.priority]}`}>
                {item.priority}
              </span>
              <span className={`text-xs ${effortColors[item.effort]}`}>
                {item.effort} effort
              </span>
              {item.status !== 'pending' && (
                <span className={`text-xs px-2 py-0.5 rounded ${
                  item.status === 'accepted' ? 'bg-emerald-500/20 text-emerald-400' :
                  item.status === 'rejected' ? 'bg-red-500/20 text-red-400' :
                  'bg-violet-500/20 text-violet-400'
                }`}>
                  {item.status}
                </span>
              )}
            </div>
            <h4 className="font-medium text-white">{item.title}</h4>
            <p className="text-sm text-gray-400 mt-1 line-clamp-2">{item.description}</p>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            {item.status === 'pending' ? (
              <>
                <button
                  onClick={onAccept}
                  className="p-2 rounded-lg text-emerald-400 hover:bg-emerald-500/20 transition-colors"
                  title="Accept"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </button>
                <button
                  onClick={() => setShowRejectInput(true)}
                  className="p-2 rounded-lg text-red-400 hover:bg-red-500/20 transition-colors"
                  title="Reject"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </>
            ) : (
              <button
                onClick={onReset}
                className="p-2 rounded-lg text-gray-400 hover:bg-gray-700 transition-colors"
                title="Reset to pending"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
              </button>
            )}
            <svg
              className={`w-5 h-5 text-gray-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
      </div>

      {/* Expanded Details */}
      {isExpanded && (
        <div className="px-4 pb-4 border-t border-gray-800 pt-4 space-y-4">
          {/* Suggested Fix */}
          <div className="bg-gray-800/50 rounded-lg p-4">
            <h5 className="text-sm font-medium text-gray-300 mb-2">Suggested Fix</h5>
            <p className="text-sm text-gray-400">{item.suggestedFix.description}</p>

            {item.suggestedFix.code && (
              <pre className="mt-3 bg-gray-900 rounded-lg p-3 text-sm overflow-auto">
                <code className="text-emerald-400">{item.suggestedFix.code}</code>
              </pre>
            )}

            {item.suggestedFix.beforeAfter && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <div className="text-xs text-red-400 mb-1">Before</div>
                  <pre className="bg-red-900/20 border border-red-500/20 rounded-lg p-2 text-xs overflow-auto">
                    <code className="text-gray-300">{item.suggestedFix.beforeAfter.before}</code>
                  </pre>
                </div>
                <div>
                  <div className="text-xs text-emerald-400 mb-1">After</div>
                  <pre className="bg-emerald-900/20 border border-emerald-500/20 rounded-lg p-2 text-xs overflow-auto">
                    <code className="text-gray-300">{item.suggestedFix.beforeAfter.after}</code>
                  </pre>
                </div>
              </div>
            )}
          </div>

          {/* Modification/Rejection Notes */}
          {item.status === 'pending' && (
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">
                  Add notes or modifications (optional)
                </label>
                <textarea
                  value={modifyNote}
                  onChange={(e) => setModifyNote(e.target.value)}
                  className="input w-full h-20 resize-none text-sm"
                  placeholder="Describe any modifications you'd like..."
                />
              </div>

              {showRejectInput && (
                <div>
                  <label className="text-xs text-gray-500 block mb-1">
                    Rejection reason (optional)
                  </label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="input w-full text-sm"
                    placeholder="Why are you rejecting this?"
                    autoFocus
                  />
                </div>
              )}

              <div className="flex gap-2">
                <button
                  onClick={() => modifyNote ? onModify(modifyNote) : onAccept()}
                  className="btn btn-primary flex-1"
                >
                  {modifyNote ? 'Accept with Modifications' : 'Accept'}
                </button>
                <button
                  onClick={() => onReject(rejectReason)}
                  className="btn bg-red-500/20 text-red-400 hover:bg-red-500/30 flex-1"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {/* Show existing notes */}
          {item.userNote && item.status !== 'pending' && (
            <div className="p-3 bg-violet-500/10 border border-violet-500/30 rounded-lg">
              <div className="text-xs text-violet-400 mb-1">Your Modifications</div>
              <p className="text-sm text-gray-300">{item.userNote}</p>
            </div>
          )}

          {item.rejectionReason && item.status === 'rejected' && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
              <div className="text-xs text-red-400 mb-1">Rejection Reason</div>
              <p className="text-sm text-gray-300">{item.rejectionReason}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FinalizeModal({
  acceptedCount,
  modifiedCount,
  rejectedCount,
  onConfirm,
  onGeneratePrompt,
  onCancel,
}: {
  acceptedCount: number;
  modifiedCount: number;
  rejectedCount: number;
  onConfirm: () => void;
  onGeneratePrompt: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-md w-full">
        <div className="p-6">
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Finalize Implementation Plan</h3>
            <p className="text-gray-400 text-sm">
              You've completed reviewing all items. Here's a summary:
            </p>
          </div>

          <div className="bg-gray-800 rounded-lg p-4 mb-6">
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-emerald-400">{acceptedCount}</div>
                <div className="text-xs text-gray-500">Accepted</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-violet-400">{modifiedCount}</div>
                <div className="text-xs text-gray-500">Modified</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-400">{rejectedCount}</div>
                <div className="text-xs text-gray-500">Rejected</div>
              </div>
            </div>
          </div>

          <p className="text-sm text-gray-400 mb-6 text-center">
            <strong className="text-white">{acceptedCount + modifiedCount}</strong> changes will be included in the Claude Code prompt.
          </p>
        </div>

        <div className="border-t border-gray-800 p-4 flex gap-3">
          <button
            onClick={onCancel}
            className="btn btn-ghost flex-1"
          >
            Back to Review
          </button>
          <button
            onClick={onGeneratePrompt}
            className="btn btn-primary flex-1"
          >
            Generate Prompt
          </button>
        </div>
      </div>
    </div>
  );
}
