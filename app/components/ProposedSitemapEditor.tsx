'use client';

import { useState, useMemo, useEffect } from 'react';
import { useSitemapEditor } from '../hooks/useSitemapEditor';
import type { Sitemap, SitemapPage, RouteType, AddPageInput } from '../../lib/types/site-plan';

// =============================================================================
// Types
// =============================================================================

interface ProposedSitemapEditorProps {
  runId: string;
  proposedSitemap: Sitemap;
  currentSitemap?: Sitemap;
  onApprove: (sitemap: Sitemap, hasChanges: boolean) => void;
  onCancel?: () => void;
}

type ViewMode = 'tree' | 'list' | 'diff';

// =============================================================================
// Constants
// =============================================================================

const ROUTE_TYPES: { value: RouteType; label: string; description: string }[] = [
  { value: 'landing', label: 'Landing', description: 'Landing/home pages' },
  { value: 'content', label: 'Content', description: 'Content/article pages' },
  { value: 'listing', label: 'Listing', description: 'List/index pages' },
  { value: 'detail', label: 'Detail', description: 'Detail/item pages' },
  { value: 'form', label: 'Form', description: 'Form/input pages' },
  { value: 'utility', label: 'Utility', description: 'Utility pages (404, auth, etc.)' },
];

const TYPE_COLORS: Record<RouteType, string> = {
  landing: 'bg-violet-500/20 text-violet-400 border-violet-500/30',
  content: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  listing: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
  detail: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  form: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
  utility: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
  api: 'bg-red-500/20 text-red-400 border-red-500/30',
  static: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
};

// =============================================================================
// Sub-Components
// =============================================================================

function ChangesSummaryBar({
  summary,
  onReset,
  onUndo,
  hasChanges,
}: {
  summary: ReturnType<typeof useSitemapEditor>['changesSummary'];
  onReset: () => void;
  onUndo: () => void;
  hasChanges: boolean;
}) {
  if (!hasChanges) return null;

  return (
    <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-3 flex items-center justify-between">
      <div className="flex items-center gap-4 text-sm">
        <span className="text-violet-400 font-medium">Changes:</span>
        {summary.pagesAdded > 0 && (
          <span className="text-emerald-400">+{summary.pagesAdded} added</span>
        )}
        {summary.pagesRemoved > 0 && (
          <span className="text-red-400">-{summary.pagesRemoved} removed</span>
        )}
        {summary.pagesEdited > 0 && (
          <span className="text-amber-400">{summary.pagesEdited} edited</span>
        )}
        <span className="text-gray-500">
          ({summary.originalPageCount} &rarr; {summary.currentPageCount} pages)
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onUndo}
          className="btn btn-ghost text-xs text-gray-400 hover:text-white"
        >
          Undo Last
        </button>
        <button
          onClick={onReset}
          className="btn btn-ghost text-xs text-red-400 hover:text-red-300"
        >
          Reset All
        </button>
      </div>
    </div>
  );
}

function AddPageModal({
  isOpen,
  onClose,
  onAdd,
  existingPages,
}: {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (input: AddPageInput) => void;
  existingPages: SitemapPage[];
}) {
  const [path, setPath] = useState('/');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<RouteType>('content');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [inMainNav, setInMainNav] = useState(false);
  const [inFooter, setInFooter] = useState(false);
  const [error, setError] = useState('');

  const potentialParents = useMemo(() => {
    return existingPages.filter(p =>
      p.type === 'landing' || p.type === 'listing' || p.type === 'content'
    );
  }, [existingPages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation
    if (!path.startsWith('/')) {
      setError('Path must start with /');
      return;
    }
    if (existingPages.some(p => p.path === path)) {
      setError('A page with this path already exists');
      return;
    }
    if (!title.trim()) {
      setError('Title is required');
      return;
    }

    onAdd({
      path,
      title: title.trim(),
      type,
      parentPath,
      description: description.trim() || undefined,
      inMainNav,
      inFooter,
      priority: 0.5,
    });

    // Reset form
    setPath('/');
    setTitle('');
    setType('content');
    setParentPath(null);
    setDescription('');
    setInMainNav(false);
    setInFooter(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-lg w-full">
        <form onSubmit={handleSubmit}>
          <div className="p-6">
            <h3 className="text-xl font-bold text-white mb-4">Add New Page</h3>

            {error && (
              <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
                {error}
              </div>
            )}

            <div className="space-y-4">
              {/* Path */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Path <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  className="input w-full"
                  placeholder="/about"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Must start with /</p>
              </div>

              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input w-full"
                  placeholder="About Us"
                  required
                />
              </div>

              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Page Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as RouteType)}
                  className="input w-full"
                >
                  {ROUTE_TYPES.map(rt => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label} - {rt.description}
                    </option>
                  ))}
                </select>
              </div>

              {/* Parent */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Parent Page
                </label>
                <select
                  value={parentPath || ''}
                  onChange={(e) => setParentPath(e.target.value || null)}
                  className="input w-full"
                >
                  <option value="">None (top-level)</option>
                  {potentialParents.map(p => (
                    <option key={p.path} value={p.path}>
                      {p.title} ({p.path})
                    </option>
                  ))}
                </select>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input w-full h-20 resize-none"
                  placeholder="Brief description of the page..."
                />
              </div>

              {/* Navigation options */}
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={inMainNav}
                    onChange={(e) => setInMainNav(e.target.checked)}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                  />
                  Include in main navigation
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={inFooter}
                    onChange={(e) => setInFooter(e.target.checked)}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                  />
                  Include in footer
                </label>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-800 p-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Page
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditPageModal({
  isOpen,
  onClose,
  onSave,
  page,
  existingPages,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (path: string, updates: Partial<SitemapPage>) => void;
  page: SitemapPage | null;
  existingPages: SitemapPage[];
}) {
  const [title, setTitle] = useState(page?.title || '');
  const [type, setType] = useState<RouteType>(page?.type || 'content');
  const [parentPath, setParentPath] = useState<string | null>(page?.parentPath || null);
  const [description, setDescription] = useState(page?.description || '');
  const [inMainNav, setInMainNav] = useState(page?.inMainNav || false);
  const [inFooter, setInFooter] = useState(page?.inFooter || false);

  // Update state when page changes
  useEffect(() => {
    if (page) {
      setTitle(page.title);
      setType(page.type);
      setParentPath(page.parentPath);
      setDescription(page.description || '');
      setInMainNav(page.inMainNav);
      setInFooter(page.inFooter);
    }
  }, [page]);

  const potentialParents = useMemo(() => {
    return existingPages.filter(p =>
      p.path !== page?.path &&
      (p.type === 'landing' || p.type === 'listing' || p.type === 'content')
    );
  }, [existingPages, page?.path]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!page) return;

    onSave(page.path, {
      title: title.trim(),
      type,
      parentPath,
      description: description.trim() || undefined,
      inMainNav,
      inFooter,
    });

    onClose();
  };

  if (!isOpen || !page) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-lg w-full">
        <form onSubmit={handleSubmit}>
          <div className="p-6">
            <h3 className="text-xl font-bold text-white mb-2">Edit Page</h3>
            <p className="text-sm text-gray-400 mb-4 font-mono">{page.path}</p>

            <div className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="input w-full"
                  required
                />
              </div>

              {/* Type */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Page Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as RouteType)}
                  className="input w-full"
                >
                  {ROUTE_TYPES.map(rt => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label} - {rt.description}
                    </option>
                  ))}
                </select>
              </div>

              {/* Parent */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Parent Page
                </label>
                <select
                  value={parentPath || ''}
                  onChange={(e) => setParentPath(e.target.value || null)}
                  className="input w-full"
                >
                  <option value="">None (top-level)</option>
                  {potentialParents.map(p => (
                    <option key={p.path} value={p.path}>
                      {p.title} ({p.path})
                    </option>
                  ))}
                </select>
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">
                  Description
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="input w-full h-20 resize-none"
                />
              </div>

              {/* Navigation options */}
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={inMainNav}
                    onChange={(e) => setInMainNav(e.target.checked)}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                  />
                  Include in main navigation
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={inFooter}
                    onChange={(e) => setInFooter(e.target.checked)}
                    className="rounded border-gray-600 bg-gray-800 text-violet-500 focus:ring-violet-500"
                  />
                  Include in footer
                </label>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-800 p-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-ghost"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PageCard({
  page,
  depth = 0,
  onEdit,
  onRemove,
  childPages,
  getChildPages,
}: {
  page: SitemapPage;
  depth?: number;
  onEdit: (page: SitemapPage) => void;
  onRemove: (path: string) => void;
  childPages: SitemapPage[];
  getChildPages: (parentPath: string | null) => SitemapPage[];
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const hasChildren = childPages.length > 0;

  return (
    <div className={depth > 0 ? 'ml-6 border-l border-gray-700 pl-4' : ''}>
      <div className="flex items-center gap-3 p-3 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors group">
        {/* Expand/collapse */}
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className={`w-5 h-5 flex items-center justify-center text-gray-500 ${
            hasChildren ? 'cursor-pointer hover:text-white' : 'invisible'
          }`}
        >
          {hasChildren && (isExpanded ? '▼' : '▶')}
        </button>

        {/* Page info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-white truncate">{page.title}</span>
            <span className={`px-2 py-0.5 text-xs rounded border ${TYPE_COLORS[page.type]}`}>
              {page.type}
            </span>
            {page.inMainNav && (
              <span className="px-1.5 py-0.5 text-xs bg-violet-500/20 text-violet-400 rounded">
                nav
              </span>
            )}
            {page.inFooter && (
              <span className="px-1.5 py-0.5 text-xs bg-gray-600/50 text-gray-400 rounded">
                footer
              </span>
            )}
          </div>
          <div className="text-xs text-gray-500 font-mono truncate">{page.path}</div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => onEdit(page)}
            className="p-1.5 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition-colors"
            title="Edit page"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </button>
          <button
            onClick={() => onRemove(page.path)}
            className="p-1.5 rounded hover:bg-red-500/20 text-gray-400 hover:text-red-400 transition-colors"
            title="Remove page"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </button>
        </div>
      </div>

      {/* Children */}
      {hasChildren && isExpanded && (
        <div className="mt-2 space-y-2">
          {childPages.map(child => (
            <PageCard
              key={child.path}
              page={child}
              depth={depth + 1}
              onEdit={onEdit}
              onRemove={onRemove}
              childPages={getChildPages(child.path)}
              getChildPages={getChildPages}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function DiffView({
  original,
  current,
}: {
  original: Sitemap;
  current: Sitemap;
}) {
  const originalPaths = new Set(original.pages.map(p => p.path));
  const currentPaths = new Set(current.pages.map(p => p.path));

  const added = current.pages.filter(p => !originalPaths.has(p.path));
  const removed = original.pages.filter(p => !currentPaths.has(p.path));
  const modified = current.pages.filter(p => {
    if (!originalPaths.has(p.path)) return false;
    const orig = original.pages.find(op => op.path === p.path);
    if (!orig) return false;
    return JSON.stringify(orig) !== JSON.stringify(p);
  });
  const unchanged = current.pages.filter(p => {
    if (!originalPaths.has(p.path)) return false;
    const orig = original.pages.find(op => op.path === p.path);
    if (!orig) return false;
    return JSON.stringify(orig) === JSON.stringify(p);
  });

  return (
    <div className="space-y-4">
      {/* Added */}
      {added.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-emerald-400 mb-2">
            + Added ({added.length})
          </h4>
          <div className="space-y-1">
            {added.map(p => (
              <div key={p.path} className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded text-sm">
                <span className="text-emerald-400 font-mono">{p.path}</span>
                <span className="text-gray-400 ml-2">- {p.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Removed */}
      {removed.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-red-400 mb-2">
            - Removed ({removed.length})
          </h4>
          <div className="space-y-1">
            {removed.map(p => (
              <div key={p.path} className="p-2 bg-red-500/10 border border-red-500/30 rounded text-sm line-through opacity-75">
                <span className="text-red-400 font-mono">{p.path}</span>
                <span className="text-gray-400 ml-2">- {p.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modified */}
      {modified.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-amber-400 mb-2">
            ~ Modified ({modified.length})
          </h4>
          <div className="space-y-1">
            {modified.map(p => (
              <div key={p.path} className="p-2 bg-amber-500/10 border border-amber-500/30 rounded text-sm">
                <span className="text-amber-400 font-mono">{p.path}</span>
                <span className="text-gray-400 ml-2">- {p.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unchanged */}
      {unchanged.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-500 mb-2">
            Unchanged ({unchanged.length})
          </h4>
          <div className="space-y-1 opacity-50">
            {unchanged.map(p => (
              <div key={p.path} className="p-2 bg-gray-800/30 rounded text-sm">
                <span className="text-gray-400 font-mono">{p.path}</span>
                <span className="text-gray-500 ml-2">- {p.title}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {added.length === 0 && removed.length === 0 && modified.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          No changes made to the sitemap
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function ProposedSitemapEditor({
  runId,
  proposedSitemap,
  currentSitemap,
  onApprove,
  onCancel,
}: ProposedSitemapEditorProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('tree');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPage, setEditingPage] = useState<SitemapPage | null>(null);
  const [showConfirmRemove, setShowConfirmRemove] = useState<string | null>(null);

  const editor = useSitemapEditor({
    runId,
    initialSitemap: proposedSitemap,
    onApprove,
  });

  const {
    sitemapWithEdits,
    changesSummary,
    isDirty,
    isSaving,
    error,
    addPage,
    editPage,
    removePage,
    resetToOriginal,
    undoLastChange,
    approveSitemap,
    getChildPages,
  } = editor;

  const topLevelPages = useMemo(
    () => getChildPages(null),
    [getChildPages]
  );

  const handleEditPage = (page: SitemapPage) => {
    setEditingPage(page);
  };

  const handleSaveEdit = (path: string, updates: Partial<SitemapPage>) => {
    editPage({ path, updates });
    setEditingPage(null);
  };

  const handleRemovePage = (path: string) => {
    setShowConfirmRemove(path);
  };

  const confirmRemovePage = () => {
    if (showConfirmRemove) {
      removePage({ path: showConfirmRemove });
      setShowConfirmRemove(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold text-white mb-1">Review Proposed Sitemap</h2>
            <p className="text-sm text-gray-400">
              Review and customize the AI-proposed site structure. Add, remove, or modify pages as needed.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">
              {sitemapWithEdits.current.pages.length} pages
            </span>
          </div>
        </div>

        {/* View mode toggle */}
        <div className="flex items-center gap-2 mb-4">
          <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
            {(['tree', 'list', 'diff'] as ViewMode[]).map(mode => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  viewMode === mode
                    ? 'bg-violet-500 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-gray-700'
                }`}
              >
                {mode === 'tree' && 'Tree View'}
                {mode === 'list' && 'List View'}
                {mode === 'diff' && 'Changes'}
              </button>
            ))}
          </div>

          <div className="flex-1" />

          <button
            onClick={() => setShowAddModal(true)}
            className="btn btn-primary text-sm"
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Add Page
          </button>
        </div>

        {/* Changes summary */}
        <ChangesSummaryBar
          summary={changesSummary}
          onReset={resetToOriginal}
          onUndo={undoLastChange}
          hasChanges={changesSummary.hasChanges}
        />

        {/* Error display */}
        {error && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Content based on view mode */}
      <div className="card">
        {viewMode === 'tree' && (
          <div className="space-y-2">
            {topLevelPages.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <p>No pages in sitemap.</p>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="mt-4 btn btn-primary"
                >
                  Add First Page
                </button>
              </div>
            ) : (
              topLevelPages.map(page => (
                <PageCard
                  key={page.path}
                  page={page}
                  onEdit={handleEditPage}
                  onRemove={handleRemovePage}
                  childPages={getChildPages(page.path)}
                  getChildPages={getChildPages}
                />
              ))
            )}
          </div>
        )}

        {viewMode === 'list' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                  <th className="pb-2 font-medium">Path</th>
                  <th className="pb-2 font-medium">Title</th>
                  <th className="pb-2 font-medium">Type</th>
                  <th className="pb-2 font-medium">Nav</th>
                  <th className="pb-2 font-medium">Footer</th>
                  <th className="pb-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {sitemapWithEdits.current.pages.map(page => (
                  <tr key={page.path} className="hover:bg-gray-800/50">
                    <td className="py-2 font-mono text-sm text-gray-300">{page.path}</td>
                    <td className="py-2 text-sm text-white">{page.title}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 text-xs rounded border ${TYPE_COLORS[page.type]}`}>
                        {page.type}
                      </span>
                    </td>
                    <td className="py-2 text-sm">
                      {page.inMainNav ? (
                        <span className="text-emerald-400">Yes</span>
                      ) : (
                        <span className="text-gray-600">No</span>
                      )}
                    </td>
                    <td className="py-2 text-sm">
                      {page.inFooter ? (
                        <span className="text-emerald-400">Yes</span>
                      ) : (
                        <span className="text-gray-600">No</span>
                      )}
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEditPage(page)}
                          className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-white"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleRemovePage(page.path)}
                          className="p-1 rounded hover:bg-red-500/20 text-gray-400 hover:text-red-400"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {viewMode === 'diff' && (
          <DiffView
            original={sitemapWithEdits.original}
            current={sitemapWithEdits.current}
          />
        )}
      </div>

      {/* Action bar */}
      <div className="card bg-gray-800/50 sticky bottom-4">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-400">
            {changesSummary.hasChanges ? (
              <span className="text-violet-400">
                {changesSummary.pagesAdded + changesSummary.pagesRemoved + changesSummary.pagesEdited} change(s) will be applied
              </span>
            ) : (
              <span>No changes made - using AI-proposed sitemap</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {onCancel && (
              <button onClick={onCancel} className="btn btn-ghost">
                Cancel
              </button>
            )}
            <button
              onClick={approveSitemap}
              disabled={isSaving}
              className="btn btn-primary"
            >
              {isSaving ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin mr-2"></span>
                  Saving...
                </>
              ) : changesSummary.hasChanges ? (
                'Approve & Continue'
              ) : (
                'Continue with Proposed Sitemap'
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      <AddPageModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAdd={addPage}
        existingPages={sitemapWithEdits.current.pages}
      />

      <EditPageModal
        isOpen={!!editingPage}
        onClose={() => setEditingPage(null)}
        onSave={handleSaveEdit}
        page={editingPage}
        existingPages={sitemapWithEdits.current.pages}
      />

      {/* Remove confirmation */}
      {showConfirmRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-md w-full p-6">
            <h3 className="text-lg font-bold text-white mb-2">Remove Page?</h3>
            <p className="text-gray-400 mb-4">
              Are you sure you want to remove <span className="font-mono text-white">{showConfirmRemove}</span> from the sitemap?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowConfirmRemove(null)}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button
                onClick={confirmRemovePage}
                className="btn bg-red-500/20 text-red-400 hover:bg-red-500/30"
              >
                Remove Page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProposedSitemapEditor;
