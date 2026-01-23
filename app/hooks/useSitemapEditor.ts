'use client';

import { useState, useCallback, useMemo } from 'react';
import type {
  Sitemap,
  SitemapPage,
  SitemapUserModification,
  ProposedSitemapWithEdits,
  SitemapChangesSummary,
  AddPageInput,
  EditPageInput,
  RemovePageInput,
  SitemapReviewStatus,
  RouteType,
} from '../../lib/types/site-plan';

// =============================================================================
// Types
// =============================================================================

export interface UseSitemapEditorOptions {
  /** Run ID for API calls */
  runId: string;
  /** Initial proposed sitemap */
  initialSitemap: Sitemap;
  /** Callback when sitemap is approved */
  onApprove?: (sitemap: Sitemap, hasChanges: boolean) => void;
  /** Callback when changes are saved */
  onSave?: (sitemapWithEdits: ProposedSitemapWithEdits) => Promise<void>;
}

export interface UseSitemapEditorResult {
  /** Current state of the sitemap with edits */
  sitemapWithEdits: ProposedSitemapWithEdits;
  /** Summary of changes made */
  changesSummary: SitemapChangesSummary;
  /** Whether there are unsaved changes */
  isDirty: boolean;
  /** Whether the hook is loading data */
  isLoading: boolean;
  /** Whether a save operation is in progress */
  isSaving: boolean;
  /** Error message if any */
  error: string | null;

  // Actions
  /** Add a new page to the sitemap */
  addPage: (input: AddPageInput) => void;
  /** Edit an existing page */
  editPage: (input: EditPageInput) => void;
  /** Remove a page from the sitemap */
  removePage: (input: RemovePageInput) => void;
  /** Reorder a page (change its order or parent) */
  reorderPage: (path: string, newOrder: number, newParentPath: string | null) => void;
  /** Reset all changes to the original sitemap */
  resetToOriginal: () => void;
  /** Undo the last modification */
  undoLastChange: () => void;
  /** Save changes to the server */
  saveChanges: () => Promise<void>;
  /** Approve the sitemap and proceed */
  approveSitemap: () => Promise<void>;
  /** Get a page by path */
  getPage: (path: string) => SitemapPage | undefined;
  /** Check if a path exists */
  pathExists: (path: string) => boolean;
  /** Get child pages of a given path */
  getChildPages: (parentPath: string | null) => SitemapPage[];
}

// =============================================================================
// Helper Functions
// =============================================================================

function generateModificationId(): string {
  return `mod-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createSitemapPage(input: AddPageInput): SitemapPage {
  return {
    path: input.path,
    title: input.title,
    type: input.type,
    parentPath: input.parentPath,
    description: input.description,
    inMainNav: input.inMainNav,
    inFooter: input.inFooter,
    priority: input.priority,
    order: 0, // Will be set based on siblings
    changeFrequency: undefined,
  };
}

function calculateChangesSummary(
  original: Sitemap,
  modifications: SitemapUserModification[]
): SitemapChangesSummary {
  const currentPageCount = original.pages.length +
    modifications.filter(m => m.type === 'add').length -
    modifications.filter(m => m.type === 'remove').length;

  return {
    pagesAdded: modifications.filter(m => m.type === 'add').length,
    pagesRemoved: modifications.filter(m => m.type === 'remove').length,
    pagesEdited: modifications.filter(m => m.type === 'edit').length,
    pagesReordered: modifications.filter(m => m.type === 'reorder').length,
    originalPageCount: original.pages.length,
    currentPageCount,
    hasChanges: modifications.length > 0,
  };
}

function applyModificationsToSitemap(
  original: Sitemap,
  modifications: SitemapUserModification[]
): Sitemap {
  // Start with a copy of original pages
  let pages = [...original.pages];

  for (const mod of modifications) {
    switch (mod.type) {
      case 'add':
        if (mod.newData) {
          const newPage: SitemapPage = {
            path: mod.path,
            title: mod.newData.title || 'New Page',
            type: mod.newData.type || 'content',
            parentPath: mod.newData.parentPath ?? null,
            description: mod.newData.description,
            inMainNav: mod.newData.inMainNav ?? false,
            inFooter: mod.newData.inFooter ?? false,
            priority: mod.newData.priority ?? 0.5,
            order: mod.newData.order ?? pages.filter(p => p.parentPath === mod.newData?.parentPath).length,
            changeFrequency: mod.newData.changeFrequency,
          };
          pages.push(newPage);
        }
        break;

      case 'remove':
        pages = pages.filter(p => p.path !== mod.path);
        // Also remove any children
        pages = pages.filter(p => p.parentPath !== mod.path);
        break;

      case 'edit':
        if (mod.newData) {
          pages = pages.map(p =>
            p.path === mod.path ? { ...p, ...mod.newData } : p
          );
        }
        break;

      case 'reorder':
        if (mod.newData) {
          pages = pages.map(p =>
            p.path === mod.path
              ? {
                  ...p,
                  order: mod.newData?.order ?? p.order,
                  parentPath: mod.newData?.parentPath !== undefined
                    ? mod.newData.parentPath
                    : p.parentPath,
                }
              : p
          );
        }
        break;
    }
  }

  // Sort pages by order
  pages.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.path.localeCompare(b.path);
  });

  return {
    ...original,
    type: 'proposed',
    pages,
    generatedAt: new Date().toISOString(),
  };
}

// =============================================================================
// Hook Implementation
// =============================================================================

export function useSitemapEditor({
  runId,
  initialSitemap,
  onApprove,
  onSave,
}: UseSitemapEditorOptions): UseSitemapEditorResult {
  // State
  const [modifications, setModifications] = useState<SitemapUserModification[]>([]);
  const [status, setStatus] = useState<SitemapReviewStatus>('pending');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedModifications, setSavedModifications] = useState<SitemapUserModification[]>([]);

  // Derived state
  const currentSitemap = useMemo(
    () => applyModificationsToSitemap(initialSitemap, modifications),
    [initialSitemap, modifications]
  );

  const changesSummary = useMemo(
    () => calculateChangesSummary(initialSitemap, modifications),
    [initialSitemap, modifications]
  );

  const isDirty = useMemo(
    () => JSON.stringify(modifications) !== JSON.stringify(savedModifications),
    [modifications, savedModifications]
  );

  const sitemapWithEdits: ProposedSitemapWithEdits = useMemo(() => ({
    original: initialSitemap,
    current: currentSitemap,
    userModifications: modifications,
    status,
    generatedAt: initialSitemap.generatedAt,
    lastModifiedAt: modifications.length > 0
      ? modifications[modifications.length - 1].timestamp
      : undefined,
    approvedAt: status === 'approved' || status === 'modified'
      ? new Date().toISOString()
      : undefined,
    requiresRegeneration: modifications.length > 0,
  }), [initialSitemap, currentSitemap, modifications, status]);

  // Actions
  const addPage = useCallback((input: AddPageInput) => {
    // Check if path already exists
    if (currentSitemap.pages.some(p => p.path === input.path)) {
      setError(`A page with path "${input.path}" already exists`);
      return;
    }

    const newPage = createSitemapPage(input);

    // Calculate order based on siblings
    const siblings = currentSitemap.pages.filter(p => p.parentPath === input.parentPath);
    newPage.order = siblings.length;

    const modification: SitemapUserModification = {
      id: generateModificationId(),
      type: 'add',
      path: input.path,
      newData: newPage,
      timestamp: new Date().toISOString(),
      userNote: input.userNote,
    };

    setModifications(prev => [...prev, modification]);
    setStatus('reviewing');
    setError(null);
  }, [currentSitemap.pages]);

  const editPage = useCallback((input: EditPageInput) => {
    const existingPage = currentSitemap.pages.find(p => p.path === input.path);
    if (!existingPage) {
      setError(`Page with path "${input.path}" not found`);
      return;
    }

    const modification: SitemapUserModification = {
      id: generateModificationId(),
      type: 'edit',
      path: input.path,
      originalData: existingPage,
      newData: input.updates,
      timestamp: new Date().toISOString(),
      userNote: input.userNote,
    };

    setModifications(prev => [...prev, modification]);
    setStatus('reviewing');
    setError(null);
  }, [currentSitemap.pages]);

  const removePage = useCallback((input: RemovePageInput) => {
    const existingPage = currentSitemap.pages.find(p => p.path === input.path);
    if (!existingPage) {
      setError(`Page with path "${input.path}" not found`);
      return;
    }

    // Check for children
    const children = currentSitemap.pages.filter(p => p.parentPath === input.path);
    if (children.length > 0) {
      setError(`Cannot remove page "${input.path}" because it has ${children.length} child page(s). Remove children first.`);
      return;
    }

    const modification: SitemapUserModification = {
      id: generateModificationId(),
      type: 'remove',
      path: input.path,
      originalData: existingPage,
      timestamp: new Date().toISOString(),
      userNote: input.userNote,
    };

    setModifications(prev => [...prev, modification]);
    setStatus('reviewing');
    setError(null);
  }, [currentSitemap.pages]);

  const reorderPage = useCallback((
    path: string,
    newOrder: number,
    newParentPath: string | null
  ) => {
    const existingPage = currentSitemap.pages.find(p => p.path === path);
    if (!existingPage) {
      setError(`Page with path "${path}" not found`);
      return;
    }

    const modification: SitemapUserModification = {
      id: generateModificationId(),
      type: 'reorder',
      path,
      originalData: existingPage,
      newData: {
        order: newOrder,
        parentPath: newParentPath,
      },
      timestamp: new Date().toISOString(),
    };

    setModifications(prev => [...prev, modification]);
    setStatus('reviewing');
    setError(null);
  }, [currentSitemap.pages]);

  const resetToOriginal = useCallback(() => {
    setModifications([]);
    setStatus('pending');
    setError(null);
  }, []);

  const undoLastChange = useCallback(() => {
    setModifications(prev => prev.slice(0, -1));
    if (modifications.length <= 1) {
      setStatus('pending');
    }
    setError(null);
  }, [modifications.length]);

  const saveChanges = useCallback(async () => {
    if (!isDirty) return;

    setIsSaving(true);
    setError(null);

    try {
      // Call API to save changes
      const response = await fetch(`/api/runs/${runId}/sitemap`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modifications,
          status,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save changes');
      }

      setSavedModifications(modifications);

      if (onSave) {
        await onSave(sitemapWithEdits);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setIsSaving(false);
    }
  }, [isDirty, runId, modifications, status, onSave, sitemapWithEdits]);

  const approveSitemap = useCallback(async () => {
    setIsSaving(true);
    setError(null);

    try {
      // Save any pending changes first
      const response = await fetch(`/api/runs/${runId}/sitemap`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modifications,
          status: modifications.length > 0 ? 'modified' : 'approved',
          approve: true,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to approve sitemap');
      }

      const newStatus = modifications.length > 0 ? 'modified' : 'approved';
      setStatus(newStatus as SitemapReviewStatus);
      setSavedModifications(modifications);

      if (onApprove) {
        onApprove(currentSitemap, modifications.length > 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve sitemap');
    } finally {
      setIsSaving(false);
    }
  }, [runId, modifications, currentSitemap, onApprove]);

  const getPage = useCallback((path: string): SitemapPage | undefined => {
    return currentSitemap.pages.find(p => p.path === path);
  }, [currentSitemap.pages]);

  const pathExists = useCallback((path: string): boolean => {
    return currentSitemap.pages.some(p => p.path === path);
  }, [currentSitemap.pages]);

  const getChildPages = useCallback((parentPath: string | null): SitemapPage[] => {
    return currentSitemap.pages
      .filter(p => p.parentPath === parentPath)
      .sort((a, b) => a.order - b.order);
  }, [currentSitemap.pages]);

  return {
    sitemapWithEdits,
    changesSummary,
    isDirty,
    isLoading,
    isSaving,
    error,
    addPage,
    editPage,
    removePage,
    reorderPage,
    resetToOriginal,
    undoLastChange,
    saveChanges,
    approveSitemap,
    getPage,
    pathExists,
    getChildPages,
  };
}

export default useSitemapEditor;
