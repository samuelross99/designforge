'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useProject } from '../../_context/project-context';
import type {
  ProjectKnowledgeBase,
  InspirationReference,
  InspirationAsset,
  AspectConfig,
  BorrowableAspect,
} from '../../../../lib/server/types';
import { ALL_BORROWABLE_ASPECTS } from '../../../../lib/server/types';

// Aspect display names
const ASPECT_LABELS: Record<BorrowableAspect, string> = {
  colors: 'Colors',
  typography: 'Typography',
  layout: 'Layout',
  imagery: 'Imagery',
  header: 'Header',
  footer: 'Footer',
  navigation: 'Navigation',
  cards: 'Cards',
  buttons: 'Buttons',
  forms: 'Forms',
  effects: 'Effects',
  whitespace: 'Whitespace',
  icons: 'Icons',
  animations: 'Animations',
};

// =============================================================================
// Inspirations Page
// =============================================================================

export default function InspirationsPage() {
  const { projectName } = useProject();
  const [loading, setLoading] = useState(true);
  const [inspirations, setInspirations] = useState<InspirationReference[]>([]);
  const [selectedInspiration, setSelectedInspiration] = useState<string | null>(null);
  const [showInspirationModal, setShowInspirationModal] = useState(false);

  // Load inspirations
  useEffect(() => {
    loadInspirations();
  }, [projectName]);

  async function loadInspirations() {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          setInspirations(data.data.inspirations || []);
        }
      }
    } catch (error) {
      console.error('Failed to load inspirations:', error);
    } finally {
      setLoading(false);
    }
  }

  async function createInspiration(name: string, sourceUrl: string, notes: string) {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/inspirations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, sourceUrl, notes }),
      });
      if (res.ok) {
        await loadInspirations();
        setShowInspirationModal(false);
      }
    } catch (error) {
      console.error('Failed to create inspiration:', error);
    }
  }

  async function updateInspiration(inspiration: InspirationReference) {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/inspirations`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inspiration),
      });
      if (res.ok) {
        await loadInspirations();
      }
    } catch (error) {
      console.error('Failed to update inspiration:', error);
    }
  }

  async function deleteInspiration(inspirationId: string) {
    if (!confirm('Delete this inspiration and all its assets?')) return;
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/inspirations?id=${inspirationId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        setSelectedInspiration(null);
        await loadInspirations();
      }
    } catch (error) {
      console.error('Failed to delete inspiration:', error);
    }
  }

  async function uploadInspirationAsset(inspirationId: string, file: File, name: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/inspirations/${inspirationId}/assets`,
        { method: 'POST', body: formData }
      );
      if (res.ok) {
        await loadInspirations();
      }
    } catch (error) {
      console.error('Failed to upload asset:', error);
    }
  }

  async function deleteInspirationAsset(inspirationId: string, assetId: string) {
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/inspirations/${inspirationId}/assets?assetId=${assetId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        await loadInspirations();
      }
    } catch (error) {
      console.error('Failed to delete asset:', error);
    }
  }

  if (loading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin h-8 w-8 border-2 border-violet-500 border-t-transparent rounded-full mx-auto" />
        <p className="mt-4 text-gray-400">Loading inspirations...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href={`/projects/${encodeURIComponent(projectName)}/brand-toolkit`}
          className="text-sm text-gray-400 hover:text-white flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Brand Toolkit
        </Link>
      </div>

      {/* Main Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Design Inspirations</h2>
          <button onClick={() => setShowInspirationModal(true)} className="btn btn-primary text-sm">+ Add Inspiration</button>
        </div>
        <p className="text-xs text-gray-500 mb-4">Add design references and specify which aspects to borrow from each</p>

        {inspirations.length === 0 ? (
          <div className="text-center py-12">
            <svg className="w-16 h-16 mx-auto mb-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-gray-500 mb-4">No inspirations added yet. Add design references to guide the AI.</p>
            <button onClick={() => setShowInspirationModal(true)} className="btn btn-secondary">Add Your First Inspiration</button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {inspirations.map((inspiration) => (
              <div
                key={inspiration.id}
                className={`p-4 rounded-lg border transition-colors cursor-pointer ${
                  selectedInspiration === inspiration.id
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-gray-700 hover:border-gray-600'
                }`}
                onClick={() => setSelectedInspiration(selectedInspiration === inspiration.id ? null : inspiration.id)}
              >
                {inspiration.assets.length > 0 ? (
                  <img
                    src={`/api/projects/${encodeURIComponent(projectName)}/assets/${inspiration.assets[0].filePath}`}
                    alt={inspiration.name}
                    className="w-full h-32 object-cover rounded-lg mb-3"
                  />
                ) : (
                  <div className="w-full h-32 bg-gray-800 rounded-lg mb-3 flex items-center justify-center">
                    <span className="text-gray-500">No image</span>
                  </div>
                )}
                <h3 className="font-medium mb-1">{inspiration.name}</h3>
                {inspiration.sourceUrl && (
                  <a
                    href={inspiration.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-violet-400 hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {new URL(inspiration.sourceUrl).hostname}
                  </a>
                )}
                <div className="flex flex-wrap gap-1 mt-2">
                  {inspiration.borrowableAspects
                    .filter(a => a.enabled)
                    .slice(0, 4)
                    .map((aspect) => (
                      <span key={aspect.aspect} className="text-xs px-1.5 py-0.5 bg-gray-700 rounded">
                        {ASPECT_LABELS[aspect.aspect]}
                      </span>
                    ))}
                  {inspiration.borrowableAspects.filter(a => a.enabled).length > 4 && (
                    <span className="text-xs text-gray-500">+{inspiration.borrowableAspects.filter(a => a.enabled).length - 4}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Inspiration Detail */}
      {selectedInspiration && (
        <InspirationDetail
          projectName={projectName}
          inspiration={inspirations.find(i => i.id === selectedInspiration)!}
          onUpdate={updateInspiration}
          onDelete={() => deleteInspiration(selectedInspiration)}
          onUploadAsset={(file, name) => uploadInspirationAsset(selectedInspiration, file, name)}
          onDeleteAsset={(assetId) => deleteInspirationAsset(selectedInspiration, assetId)}
        />
      )}

      {/* Modal */}
      {showInspirationModal && <InspirationModal onClose={() => setShowInspirationModal(false)} onCreate={createInspiration} />}
    </div>
  );
}

// =============================================================================
// Sub-components
// =============================================================================

function InspirationDetail({
  projectName,
  inspiration,
  onUpdate,
  onDelete,
  onUploadAsset,
  onDeleteAsset,
}: {
  projectName: string;
  inspiration: InspirationReference;
  onUpdate: (i: InspirationReference) => void;
  onDelete: () => void;
  onUploadAsset: (file: File, name: string) => void;
  onDeleteAsset: (assetId: string) => void;
}) {
  const [notes, setNotes] = useState(inspiration.notes);
  const [aspects, setAspects] = useState(inspiration.borrowableAspects);

  const toggleAspect = (aspect: BorrowableAspect) => {
    const updated = aspects.map(a => a.aspect === aspect ? { ...a, enabled: !a.enabled } : a);
    setAspects(updated);
  };

  const setPriority = (aspect: BorrowableAspect, priority: 'high' | 'medium' | 'low') => {
    const updated = aspects.map(a => a.aspect === aspect ? { ...a, priority } : a);
    setAspects(updated);
  };

  const handleSave = () => {
    onUpdate({ ...inspiration, notes, borrowableAspects: aspects });
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">{inspiration.name}</h2>
        <button onClick={onDelete} className="text-red-400 hover:text-red-300 text-sm">Delete</button>
      </div>

      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">What do you like about this design?</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="input w-full"
          placeholder="Describe what aspects of this design inspire you..."
        />
      </div>

      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">Borrowable Aspects</label>
        <p className="text-xs text-gray-500 mb-3">Select which design elements to learn from. Disabled aspects will be ignored.</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {aspects.map((aspect) => (
            <div
              key={aspect.aspect}
              className={`p-3 rounded-lg border transition-colors ${
                aspect.enabled ? 'border-violet-500 bg-violet-500/10' : 'border-gray-700 bg-gray-800/50'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">{ASPECT_LABELS[aspect.aspect]}</span>
                <button
                  onClick={() => toggleAspect(aspect.aspect)}
                  className={`w-10 h-5 rounded-full transition-colors ${aspect.enabled ? 'bg-violet-600' : 'bg-gray-600'}`}
                >
                  <span className={`block w-4 h-4 rounded-full bg-white transition-transform ${aspect.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>
              {aspect.enabled && (
                <select
                  value={aspect.priority}
                  onChange={(e) => setPriority(aspect.aspect, e.target.value as 'high' | 'medium' | 'low')}
                  className="input text-xs w-full"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low Priority</option>
                </select>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">Reference Images</label>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {inspiration.assets.map((asset) => (
            <div key={asset.id} className="group relative">
              <img
                src={`/api/projects/${encodeURIComponent(projectName)}/assets/${asset.filePath}`}
                alt={asset.name}
                className="w-full h-20 object-cover rounded-lg"
              />
              <button
                onClick={() => onDeleteAsset(asset.id)}
                className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 bg-red-500/80 text-white rounded p-1 text-xs"
              >
                &times;
              </button>
            </div>
          ))}
          <label className="h-20 border-2 border-dashed border-gray-700 rounded-lg flex items-center justify-center cursor-pointer hover:border-violet-500">
            <span className="text-xl">+</span>
            <input
              type="file"
              accept="image/*,.pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadAsset(file, file.name);
              }}
            />
          </label>
        </div>
      </div>

      <div className="flex justify-end">
        <button onClick={handleSave} className="btn btn-primary">Save Changes</button>
      </div>
    </div>
  );
}

function InspirationModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, sourceUrl: string, notes: string) => void }) {
  const [name, setName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreate(name, sourceUrl, notes);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="card max-w-md w-full mx-4">
        <div className="card-header">
          <h2 className="card-title">Add Inspiration</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Stripe Dashboard" className="input w-full" required />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">Source URL (optional)</label>
            <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://stripe.com" className="input w-full" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">What do you like about it?</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Clean layout, great use of whitespace..." rows={3} className="input w-full" />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
            <button type="submit" className="btn btn-primary">Add Inspiration</button>
          </div>
        </form>
      </div>
    </div>
  );
}
