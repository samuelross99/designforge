'use client';

import { useState, useEffect, useCallback, useRef, DragEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type {
  ProjectKnowledgeBase,
  BrandGuidelines,
  BrandColor,
  BrandTypography,
  BrandAsset,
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

export default function KnowledgeBasePage() {
  const params = useParams();
  const router = useRouter();
  const projectName = decodeURIComponent(params.name as string);

  const [kb, setKB] = useState<ProjectKnowledgeBase | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'brand' | 'inspiration'>('brand');

  // Brand state
  const [brandName, setBrandName] = useState('');
  const [brandDescription, setBrandDescription] = useState('');
  const [colors, setColors] = useState<BrandColor[]>([]);
  const [typography, setTypography] = useState<BrandTypography[]>([]);
  const [tone, setTone] = useState<string[]>([]);
  const [constraints, setConstraints] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<string[]>([]);
  const [brandAssets, setBrandAssets] = useState<BrandAsset[]>([]);

  // Inspiration state
  const [inspirations, setInspirations] = useState<InspirationReference[]>([]);
  const [selectedInspiration, setSelectedInspiration] = useState<string | null>(null);

  // Modals
  const [showColorModal, setShowColorModal] = useState(false);
  const [showTypographyModal, setShowTypographyModal] = useState(false);
  const [showInspirationModal, setShowInspirationModal] = useState(false);
  const [showExtractModal, setShowExtractModal] = useState(false);

  // Extraction state
  const [extracting, setExtracting] = useState(false);
  const [extractionResult, setExtractionResult] = useState<{
    extracted: any;
    brand: any;
    colorsCount: number;
    typographyCount: number;
    constraintsCount: number;
    preferencesCount: number;
  } | null>(null);

  // Load knowledge base
  useEffect(() => {
    loadKnowledgeBase();
  }, [projectName]);

  async function loadKnowledgeBase() {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          setKB(data.data);
          // Populate brand state
          if (data.data.brand) {
            setBrandName(data.data.brand.name || '');
            setBrandDescription(data.data.brand.description || '');
            setColors(data.data.brand.colors || []);
            setTypography(data.data.brand.typography || []);
            setTone(data.data.brand.tone || []);
            setConstraints(data.data.brand.constraints || []);
            setPreferences(data.data.brand.preferences || []);
            setBrandAssets(data.data.brand.assets || []);
          }
          setInspirations(data.data.inspirations || []);
        }
      }
    } catch (error) {
      console.error('Failed to load knowledge base:', error);
    } finally {
      setLoading(false);
    }
  }

  async function saveBrand() {
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/brand`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: brandName || projectName,
          description: brandDescription,
          colors,
          typography,
          tone,
          constraints,
          preferences,
        }),
      });
      if (res.ok) {
        await loadKnowledgeBase();
      }
    } catch (error) {
      console.error('Failed to save brand:', error);
    } finally {
      setSaving(false);
    }
  }

  async function uploadBrandAsset(file: File, name: string, type: BrandAsset['type'], usage: string) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', name);
    formData.append('type', type);
    formData.append('usage', usage);

    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/brand`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        await loadKnowledgeBase();
      }
    } catch (error) {
      console.error('Failed to upload asset:', error);
    }
  }

  async function uploadMultipleBrandAssets(files: File[]) {
    // Filter for valid file types
    const validExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.pdf', '.docx', '.doc'];
    const validFiles = files.filter(file => {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      return validExtensions.includes(ext);
    });

    if (validFiles.length === 0) return;

    // Upload files sequentially to avoid overwhelming the server
    for (const file of validFiles) {
      await uploadBrandAsset(file, file.name, 'image', '');
    }
  }

  async function deleteBrandAsset(assetId: string) {
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/brand?assetId=${assetId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        await loadKnowledgeBase();
      }
    } catch (error) {
      console.error('Failed to delete asset:', error);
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
        await loadKnowledgeBase();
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
        await loadKnowledgeBase();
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
        await loadKnowledgeBase();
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
        await loadKnowledgeBase();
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
        await loadKnowledgeBase();
      }
    } catch (error) {
      console.error('Failed to delete asset:', error);
    }
  }

  async function extractBrandFromFile(file: File, mergeMode: 'replace' | 'merge') {
    setExtracting(true);
    setExtractionResult(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mergeMode', mergeMode);

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base/extract`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (data.success) {
        setExtractionResult(data.data);
        // Reload knowledge base to get the updated brand
        await loadKnowledgeBase();
        setShowExtractModal(false);
      } else {
        throw new Error(data.error || 'Extraction failed');
      }
    } catch (error) {
      console.error('Failed to extract brand:', error);
      alert(error instanceof Error ? error.message : 'Failed to extract brand guidelines');
    } finally {
      setExtracting(false);
    }
  }

  async function extractBrandFromUrl(url: string, mergeMode: 'replace' | 'merge') {
    setExtracting(true);
    setExtractionResult(null);
    try {
      const formData = new FormData();
      formData.append('url', url);
      formData.append('mergeMode', mergeMode);

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base/extract`, {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (data.success) {
        setExtractionResult(data.data);
        // Reload knowledge base to get the updated brand
        await loadKnowledgeBase();
        setShowExtractModal(false);
      } else {
        throw new Error(data.error || 'Extraction failed');
      }
    } catch (error) {
      console.error('Failed to extract brand:', error);
      alert(error instanceof Error ? error.message : 'Failed to extract brand guidelines');
    } finally {
      setExtracting(false);
    }
  }

  // Helper to generate unique IDs
  const generateId = () => `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

  // Color management
  const addColor = (color: Omit<BrandColor, 'id'>) => {
    setColors([...colors, { ...color, id: generateId() }]);
  };

  const removeColor = (id: string) => {
    setColors(colors.filter(c => c.id !== id));
  };

  // Typography management
  const addTypography = (typo: Omit<BrandTypography, 'id'>) => {
    setTypography([...typography, { ...typo, id: generateId() }]);
  };

  const removeTypography = (id: string) => {
    setTypography(typography.filter(t => t.id !== id));
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12">
          <div className="animate-spin h-8 w-8 border-2 border-violet-500 border-t-transparent rounded-full mx-auto" />
          <p className="mt-4 text-gray-400">Loading knowledge base...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-gray-400 mb-2">
          <a href="/" className="hover:text-white">Dashboard</a>
          <span>/</span>
          <span>Projects</span>
          <span>/</span>
          <span className="text-white">{projectName}</span>
        </div>
        <h1 className="text-3xl font-bold mb-2">Brand Toolkit</h1>
        <p className="text-gray-400">
          Configure brand guidelines, colors, typography and design inspiration for {projectName}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 mb-6 border-b border-gray-800">
        <button
          onClick={() => setActiveTab('brand')}
          className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'brand'
              ? 'border-violet-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Brand Guidelines
        </button>
        <button
          onClick={() => setActiveTab('inspiration')}
          className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'inspiration'
              ? 'border-violet-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Inspiration Library ({inspirations.length})
        </button>
      </div>

      {/* Brand Guidelines Tab */}
      {activeTab === 'brand' && (
        <div className="space-y-6">
          {/* Brand Extraction Banner */}
          <div className="card bg-gradient-to-r from-violet-600/20 to-purple-600/20 border-violet-500/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg bg-violet-500/20 flex items-center justify-center">
                  <svg className="w-6 h-6 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-white">Extract from Brand Guidelines</h3>
                  <p className="text-sm text-gray-400">
                    Upload a PDF or provide a URL to automatically extract colors, typography, and brand rules
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowExtractModal(true)}
                className="btn btn-primary"
                disabled={extracting}
              >
                {extracting ? (
                  <>
                    <span className="animate-spin mr-2">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    </span>
                    Extracting...
                  </>
                ) : (
                  'Extract Brand'
                )}
              </button>
            </div>

            {/* Extraction Result Summary */}
            {extractionResult && (
              <div className="mt-4 pt-4 border-t border-violet-500/30">
                <div className="flex items-center gap-2 text-sm text-green-400 mb-2">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Successfully extracted brand guidelines!
                </div>
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="px-2 py-1 bg-violet-500/20 rounded">
                    {extractionResult.colorsCount} colors
                  </span>
                  <span className="px-2 py-1 bg-violet-500/20 rounded">
                    {extractionResult.typographyCount} typography styles
                  </span>
                  <span className="px-2 py-1 bg-violet-500/20 rounded">
                    {extractionResult.constraintsCount} constraints
                  </span>
                  <span className="px-2 py-1 bg-violet-500/20 rounded">
                    {extractionResult.preferencesCount} preferences
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Basic Info */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Brand Identity</h2>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Brand Name
                  </label>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder={projectName}
                    className="input w-full"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Description
                  </label>
                  <input
                    type="text"
                    value={brandDescription}
                    onChange={(e) => setBrandDescription(e.target.value)}
                    placeholder="Brief brand description"
                    className="input w-full"
                  />
                </div>
              </div>

              {/* Tone/Voice */}
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Brand Tone/Voice
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {tone.map((t, i) => (
                    <span
                      key={i}
                      className="badge bg-violet-500/20 text-violet-300 flex items-center gap-1"
                    >
                      {t}
                      <button
                        onClick={() => setTone(tone.filter((_, j) => j !== i))}
                        className="ml-1 hover:text-white"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Add tone (press Enter)"
                  className="input w-full max-w-xs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.currentTarget.value) {
                      setTone([...tone, e.currentTarget.value]);
                      e.currentTarget.value = '';
                    }
                  }}
                />
                <p className="text-xs text-gray-500 mt-1">
                  e.g., professional, friendly, innovative, trustworthy
                </p>
              </div>
            </div>
          </div>

          {/* Color Palette */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Color Palette</h2>
              <button
                onClick={() => setShowColorModal(true)}
                className="btn btn-secondary text-sm"
              >
                + Add Color
              </button>
            </div>
            {colors.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                No colors defined. Add your brand colors to guide AI recommendations.
              </p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {colors.map((color) => (
                  <div key={color.id} className="group relative">
                    <div
                      className="h-20 rounded-lg mb-2 border border-gray-700"
                      style={{ backgroundColor: color.hex }}
                    />
                    <p className="text-sm font-medium truncate">{color.name}</p>
                    <p className="text-xs text-gray-500">{color.hex}</p>
                    <p className="text-xs text-gray-500 truncate">{color.usage}</p>
                    <button
                      onClick={() => removeColor(color.id)}
                      className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 bg-red-500/80 text-white rounded p-1 text-xs"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Typography */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Typography</h2>
              <button
                onClick={() => setShowTypographyModal(true)}
                className="btn btn-secondary text-sm"
              >
                + Add Font
              </button>
            </div>
            {typography.length === 0 ? (
              <p className="text-gray-500 text-center py-8">
                No typography defined. Add your font families and scales.
              </p>
            ) : (
              <div className="space-y-3">
                {typography.map((typo) => (
                  <div
                    key={typo.id}
                    className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg group"
                  >
                    <div>
                      <span className="badge bg-gray-600 text-gray-300 mr-2">{typo.role}</span>
                      <span className="font-medium">{typo.fontFamily}</span>
                      <span className="text-gray-500 ml-2">
                        {typo.weight} / {typo.size}
                      </span>
                    </div>
                    <button
                      onClick={() => removeTypography(typo.id)}
                      className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Constraints & Preferences */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Hard Constraints</h2>
              </div>
              <p className="text-xs text-gray-500 mb-3">
                Rules the AI must follow (e.g., &quot;Never use red for CTAs&quot;)
              </p>
              <div className="space-y-2 mb-3">
                {constraints.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 bg-red-500/10 rounded border border-red-500/30">
                    <span className="flex-1 text-sm">{c}</span>
                    <button
                      onClick={() => setConstraints(constraints.filter((_, j) => j !== i))}
                      className="text-red-400 hover:text-red-300"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
              <input
                type="text"
                placeholder="Add constraint (press Enter)"
                className="input w-full"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.currentTarget.value) {
                    setConstraints([...constraints, e.currentTarget.value]);
                    e.currentTarget.value = '';
                  }
                }}
              />
            </div>

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Soft Preferences</h2>
              </div>
              <p className="text-xs text-gray-500 mb-3">
                Guidelines the AI should prefer (e.g., &quot;Prefer rounded corners&quot;)
              </p>
              <div className="space-y-2 mb-3">
                {preferences.map((p, i) => (
                  <div key={i} className="flex items-center gap-2 p-2 bg-blue-500/10 rounded border border-blue-500/30">
                    <span className="flex-1 text-sm">{p}</span>
                    <button
                      onClick={() => setPreferences(preferences.filter((_, j) => j !== i))}
                      className="text-blue-400 hover:text-blue-300"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
              <input
                type="text"
                placeholder="Add preference (press Enter)"
                className="input w-full"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.currentTarget.value) {
                    setPreferences([...preferences, e.currentTarget.value]);
                    e.currentTarget.value = '';
                  }
                }}
              />
            </div>
          </div>

          {/* Brand Assets */}
          <BrandAssetsDropZone
            projectName={projectName}
            assets={brandAssets}
            onUploadFiles={uploadMultipleBrandAssets}
            onDeleteAsset={deleteBrandAsset}
          />

          {/* Save Button */}
          <div className="flex justify-end">
            <button
              onClick={saveBrand}
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? 'Saving...' : 'Save Brand Guidelines'}
            </button>
          </div>
        </div>
      )}

      {/* Inspiration Tab */}
      {activeTab === 'inspiration' && (
        <div className="space-y-6">
          {/* Inspiration Grid */}
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Design Inspirations</h2>
              <button
                onClick={() => setShowInspirationModal(true)}
                className="btn btn-primary text-sm"
              >
                + Add Inspiration
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-4">
              Add design references and specify which aspects to borrow from each
            </p>

            {inspirations.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500 mb-4">
                  No inspirations added yet. Add design references to guide the AI.
                </p>
                <button
                  onClick={() => setShowInspirationModal(true)}
                  className="btn btn-secondary"
                >
                  Add Your First Inspiration
                </button>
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
                    onClick={() => setSelectedInspiration(
                      selectedInspiration === inspiration.id ? null : inspiration.id
                    )}
                  >
                    {/* Thumbnail */}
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

                    {/* Active aspects preview */}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {inspiration.borrowableAspects
                        .filter(a => a.enabled)
                        .slice(0, 4)
                        .map((aspect) => (
                          <span
                            key={aspect.aspect}
                            className="text-xs px-1.5 py-0.5 bg-gray-700 rounded"
                          >
                            {ASPECT_LABELS[aspect.aspect]}
                          </span>
                        ))}
                      {inspiration.borrowableAspects.filter(a => a.enabled).length > 4 && (
                        <span className="text-xs text-gray-500">
                          +{inspiration.borrowableAspects.filter(a => a.enabled).length - 4}
                        </span>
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
        </div>
      )}

      {/* Color Modal */}
      {showColorModal && (
        <ColorModal
          onClose={() => setShowColorModal(false)}
          onAdd={addColor}
        />
      )}

      {/* Typography Modal */}
      {showTypographyModal && (
        <TypographyModal
          onClose={() => setShowTypographyModal(false)}
          onAdd={addTypography}
        />
      )}

      {/* Inspiration Modal */}
      {showInspirationModal && (
        <InspirationModal
          onClose={() => setShowInspirationModal(false)}
          onCreate={createInspiration}
        />
      )}

      {/* Brand Extractor Modal */}
      {showExtractModal && (
        <BrandExtractorModal
          onClose={() => setShowExtractModal(false)}
          onExtractFile={extractBrandFromFile}
          onExtractUrl={extractBrandFromUrl}
          extracting={extracting}
          hasExistingBrand={!!kb?.brand && (colors.length > 0 || typography.length > 0)}
        />
      )}
    </div>
  );
}

// ============================================================================
// Sub-components
// ============================================================================

function BrandAssetsDropZone({
  projectName,
  assets,
  onUploadFiles,
  onDeleteAsset,
}: {
  projectName: string;
  assets: BrandAsset[];
  onUploadFiles: (files: File[]) => Promise<void>;
  onDeleteAsset: (assetId: string) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const items = e.dataTransfer.items;
    const files: File[] = [];

    // Handle both files and folders
    const processEntry = async (entry: FileSystemEntry): Promise<void> => {
      if (entry.isFile) {
        const fileEntry = entry as FileSystemFileEntry;
        const file = await new Promise<File>((resolve) => {
          fileEntry.file(resolve);
        });
        files.push(file);
      } else if (entry.isDirectory) {
        const dirEntry = entry as FileSystemDirectoryEntry;
        const reader = dirEntry.createReader();
        const entries = await new Promise<FileSystemEntry[]>((resolve) => {
          reader.readEntries(resolve);
        });
        for (const childEntry of entries) {
          await processEntry(childEntry);
        }
      }
    };

    // Process all dropped items
    const entries: FileSystemEntry[] = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i].webkitGetAsEntry();
      if (entry) {
        entries.push(entry);
      }
    }

    for (const entry of entries) {
      await processEntry(entry);
    }

    if (files.length > 0) {
      setIsUploading(true);
      setUploadProgress(`Uploading ${files.length} file(s)...`);
      try {
        await onUploadFiles(files);
      } finally {
        setIsUploading(false);
        setUploadProgress('');
      }
    }
  }, [onUploadFiles]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    setIsUploading(true);
    setUploadProgress(`Uploading ${files.length} file(s)...`);
    try {
      await onUploadFiles(files);
    } finally {
      setIsUploading(false);
      setUploadProgress('');
      // Reset input
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">Brand Assets</h2>
        <div className="flex gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn btn-secondary text-sm"
            disabled={isUploading}
          >
            + Files
          </button>
          <button
            onClick={() => folderInputRef.current?.click()}
            className="btn btn-secondary text-sm"
            disabled={isUploading}
          >
            + Folder
          </button>
        </div>
      </div>

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.pdf,.docx,.doc"
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />
      <input
        ref={folderInputRef}
        type="file"
        // @ts-ignore - webkitdirectory is not in TypeScript types
        webkitdirectory=""
        // @ts-ignore
        directory=""
        multiple
        className="hidden"
        onChange={handleFileSelect}
      />

      {/* Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-6 mb-4 transition-colors ${
          isDragging
            ? 'border-violet-500 bg-violet-500/10'
            : 'border-gray-700 hover:border-gray-600'
        }`}
      >
        {isUploading ? (
          <div className="text-center py-4">
            <div className="animate-spin h-8 w-8 border-2 border-violet-500 border-t-transparent rounded-full mx-auto mb-2" />
            <p className="text-gray-400">{uploadProgress}</p>
          </div>
        ) : (
          <div className="text-center py-4">
            <svg className="w-12 h-12 mx-auto mb-3 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="text-gray-400 mb-1">
              <span className="font-medium text-white">Drop files or folders here</span>
            </p>
            <p className="text-sm text-gray-500">
              or click the buttons above to select files/folders
            </p>
            <p className="text-xs text-gray-600 mt-2">
              Supports: PNG, JPG, GIF, SVG, WebP, PDF, DOCX
            </p>
          </div>
        )}
      </div>

      {/* Assets Grid */}
      {assets.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {assets.map((asset) => (
            <div key={asset.id} className="group relative">
              {asset.mimeType.startsWith('image/') ? (
                <img
                  src={`/api/projects/${encodeURIComponent(projectName)}/assets/${asset.filePath}`}
                  alt={asset.name}
                  className="w-full h-24 object-contain bg-gray-800 rounded-lg"
                />
              ) : (
                <div className="w-full h-24 bg-gray-800 rounded-lg flex items-center justify-center">
                  <span className="text-2xl">📄</span>
                </div>
              )}
              <p className="text-xs truncate mt-1">{asset.name}</p>
              <button
                onClick={() => onDeleteAsset(asset.id)}
                className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 bg-red-500/80 text-white rounded p-1 text-xs"
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}

      {assets.length === 0 && !isUploading && (
        <p className="text-gray-500 text-center py-4">
          No assets uploaded yet. Drag & drop files or folders to upload.
        </p>
      )}
    </div>
  );
}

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
    const updated = aspects.map(a =>
      a.aspect === aspect ? { ...a, enabled: !a.enabled } : a
    );
    setAspects(updated);
  };

  const setPriority = (aspect: BorrowableAspect, priority: 'high' | 'medium' | 'low') => {
    const updated = aspects.map(a =>
      a.aspect === aspect ? { ...a, priority } : a
    );
    setAspects(updated);
  };

  const handleSave = () => {
    onUpdate({ ...inspiration, notes, borrowableAspects: aspects });
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">{inspiration.name}</h2>
        <button onClick={onDelete} className="text-red-400 hover:text-red-300 text-sm">
          Delete
        </button>
      </div>

      {/* Notes */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">
          What do you like about this design?
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="input w-full"
          placeholder="Describe what aspects of this design inspire you..."
        />
      </div>

      {/* Borrowable Aspects */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">
          Borrowable Aspects
        </label>
        <p className="text-xs text-gray-500 mb-3">
          Select which design elements to learn from. Disabled aspects will be ignored.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {aspects.map((aspect) => (
            <div
              key={aspect.aspect}
              className={`p-3 rounded-lg border transition-colors ${
                aspect.enabled
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-gray-700 bg-gray-800/50'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">{ASPECT_LABELS[aspect.aspect]}</span>
                <button
                  onClick={() => toggleAspect(aspect.aspect)}
                  className={`w-10 h-5 rounded-full transition-colors ${
                    aspect.enabled ? 'bg-violet-600' : 'bg-gray-600'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      aspect.enabled ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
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

      {/* Assets */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-400 mb-2">
          Reference Images
        </label>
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
        <button onClick={handleSave} className="btn btn-primary">
          Save Changes
        </button>
      </div>
    </div>
  );
}

function ColorModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (color: Omit<BrandColor, 'id'>) => void;
}) {
  const [name, setName] = useState('');
  const [hex, setHex] = useState('#6366f1');
  const [usage, setUsage] = useState('');
  const [role, setRole] = useState<BrandColor['role']>('primary');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdd({ name, hex, usage, role });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="card max-w-md w-full mx-4">
        <div className="card-header">
          <h2 className="card-title">Add Color</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">Color Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Primary Blue"
              className="input w-full"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Hex Value</label>
              <div className="flex gap-2">
                <input
                  type="color"
                  value={hex}
                  onChange={(e) => setHex(e.target.value)}
                  className="w-12 h-10 rounded border border-gray-700"
                />
                <input
                  type="text"
                  value={hex}
                  onChange={(e) => setHex(e.target.value)}
                  className="input flex-1"
                  pattern="^#[0-9A-Fa-f]{6}$"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as BrandColor['role'])}
                className="input w-full"
              >
                <option value="primary">Primary</option>
                <option value="secondary">Secondary</option>
                <option value="accent">Accent</option>
                <option value="neutral">Neutral</option>
                <option value="semantic">Semantic</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">Usage</label>
            <input
              type="text"
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
              placeholder="Main CTAs, headers"
              className="input w-full"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Color
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TypographyModal({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (typo: Omit<BrandTypography, 'id'>) => void;
}) {
  const [role, setRole] = useState('h1');
  const [fontFamily, setFontFamily] = useState('');
  const [weight, setWeight] = useState('400');
  const [size, setSize] = useState('16px');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdd({ role, fontFamily, weight, size });
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="card max-w-md w-full mx-4">
        <div className="card-header">
          <h2 className="card-title">Add Typography</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white">&times;</button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="input w-full"
              >
                <option value="h1">Heading 1</option>
                <option value="h2">Heading 2</option>
                <option value="h3">Heading 3</option>
                <option value="h4">Heading 4</option>
                <option value="body">Body</option>
                <option value="caption">Caption</option>
                <option value="button">Button</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Font Family</label>
              <input
                type="text"
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                placeholder="Inter, sans-serif"
                className="input w-full"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Weight</label>
              <select
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="input w-full"
              >
                <option value="300">Light (300)</option>
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">Semi-Bold (600)</option>
                <option value="700">Bold (700)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">Size</label>
              <input
                type="text"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder="16px"
                className="input w-full"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Typography
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InspirationModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string, sourceUrl: string, notes: string) => void;
}) {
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
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Stripe Dashboard"
              className="input w-full"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">Source URL (optional)</label>
            <input
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://stripe.com"
              className="input w-full"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-400 mb-2">What do you like about it?</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Clean layout, great use of whitespace..."
              rows={3}
              className="input w-full"
            />
          </div>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Inspiration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BrandExtractorModal({
  onClose,
  onExtractFile,
  onExtractUrl,
  extracting,
  hasExistingBrand,
}: {
  onClose: () => void;
  onExtractFile: (file: File, mergeMode: 'replace' | 'merge') => void;
  onExtractUrl: (url: string, mergeMode: 'replace' | 'merge') => void;
  extracting: boolean;
  hasExistingBrand: boolean;
}) {
  const [mode, setMode] = useState<'file' | 'url'>('file');
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [mergeMode, setMergeMode] = useState<'replace' | 'merge'>('replace');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'file' && file) {
      onExtractFile(file, mergeMode);
    } else if (mode === 'url' && url) {
      onExtractUrl(url, mergeMode);
    }
  };

  const handleFileDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && (droppedFile.type === 'application/pdf' || droppedFile.name.endsWith('.pdf'))) {
      setFile(droppedFile);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="card max-w-lg w-full mx-4">
        <div className="card-header">
          <h2 className="card-title">Extract Brand Guidelines</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white" disabled={extracting}>
            &times;
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setMode('file')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
              mode === 'file'
                ? 'bg-violet-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-white'
            }`}
            disabled={extracting}
          >
            Upload PDF
          </button>
          <button
            onClick={() => setMode('url')}
            className={`flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-colors ${
              mode === 'url'
                ? 'bg-violet-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:text-white'
            }`}
            disabled={extracting}
          >
            From URL
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'file' ? (
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Brand Guidelines PDF
              </label>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                  file
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-gray-700 hover:border-gray-500'
                }`}
              >
                {file ? (
                  <div className="flex items-center justify-center gap-3">
                    <svg className="w-8 h-8 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    <div className="text-left">
                      <p className="font-medium text-white">{file.name}</p>
                      <p className="text-xs text-gray-500">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFile(null);
                      }}
                      className="ml-2 text-gray-400 hover:text-red-400"
                    >
                      &times;
                    </button>
                  </div>
                ) : (
                  <>
                    <svg className="w-10 h-10 mx-auto mb-2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                    <p className="text-gray-400">
                      <span className="text-violet-400 font-medium">Click to upload</span> or drag and drop
                    </p>
                    <p className="text-xs text-gray-500 mt-1">PDF files only</p>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const selectedFile = e.target.files?.[0];
                  if (selectedFile) setFile(selectedFile);
                }}
              />
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Brand Guidelines URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://company.com/brand-guidelines"
                className="input w-full"
                required={mode === 'url'}
                disabled={extracting}
              />
              <p className="text-xs text-gray-500 mt-1">
                Enter the URL of a brand guidelines page
              </p>
            </div>
          )}

          {/* Merge Mode */}
          {hasExistingBrand && (
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                How to handle existing brand data?
              </label>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mergeMode"
                    value="replace"
                    checked={mergeMode === 'replace'}
                    onChange={() => setMergeMode('replace')}
                    className="text-violet-500"
                    disabled={extracting}
                  />
                  <span className="text-sm">Replace existing</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="mergeMode"
                    value="merge"
                    checked={mergeMode === 'merge'}
                    onChange={() => setMergeMode('merge')}
                    className="text-violet-500"
                    disabled={extracting}
                  />
                  <span className="text-sm">Merge with existing</span>
                </label>
              </div>
            </div>
          )}

          {/* Extraction Info */}
          <div className="bg-gray-800/50 rounded-lg p-4 text-sm">
            <h4 className="font-medium text-white mb-2">What will be extracted:</h4>
            <ul className="space-y-1 text-gray-400">
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Color palette (hex, RGB, CMYK, Pantone)
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Typography (fonts, sizes, weights)
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Brand rules and constraints
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Tone and voice guidelines
              </li>
            </ul>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
              disabled={extracting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={extracting || (mode === 'file' && !file) || (mode === 'url' && !url)}
            >
              {extracting ? (
                <>
                  <span className="animate-spin mr-2">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  </span>
                  Analyzing...
                </>
              ) : (
                'Extract Brand Guidelines'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
