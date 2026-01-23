'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { BrandKit, BrandKitColor, BrandKitTypography, BrandKitAsset, ColorRole } from '../../../lib/types/brand-kit';

const COLOR_ROLES: { value: ColorRole; label: string }[] = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'accent', label: 'Accent' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'background', label: 'Background' },
  { value: 'surface', label: 'Surface' },
  { value: 'text', label: 'Text' },
  { value: 'semantic', label: 'Semantic' },
];

export default function BrandKitDetailPage() {
  const params = useParams();
  const router = useRouter();
  const brandKitId = params.id as string;

  // State
  const [brandKit, setBrandKit] = useState<BrandKit | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'colors' | 'typography' | 'assets' | 'settings'>('colors');

  // Edit state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [colors, setColors] = useState<BrandKitColor[]>([]);
  const [typography, setTypography] = useState<BrandKitTypography[]>([]);
  const [tone, setTone] = useState<string[]>([]);
  const [constraints, setConstraints] = useState<string[]>([]);
  const [preferences, setPreferences] = useState<string[]>([]);

  // Modals
  const [showColorModal, setShowColorModal] = useState(false);
  const [showTypographyModal, setShowTypographyModal] = useState(false);
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [editingColor, setEditingColor] = useState<BrandKitColor | null>(null);
  const [editingTypography, setEditingTypography] = useState<BrandKitTypography | null>(null);

  // Load brand kit
  useEffect(() => {
    loadBrandKit();
  }, [brandKitId]);

  const loadBrandKit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/brand-kits/${brandKitId}`);
      const data = await res.json();

      if (data.success) {
        setBrandKit(data.data);
        // Populate edit state
        setName(data.data.name);
        setDescription(data.data.description || '');
        setColors(data.data.colors || []);
        setTypography(data.data.typography || []);
        setTone(data.data.tone || []);
        setConstraints(data.data.constraints || []);
        setPreferences(data.data.preferences || []);
      } else {
        setError(data.error || 'Failed to load brand kit');
      }
    } catch (err) {
      setError('Failed to load brand kit');
    } finally {
      setLoading(false);
    }
  }, [brandKitId]);

  const saveBrandKit = async (saveVersion = false) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/brand-kits/${brandKitId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          colors,
          typography,
          tone,
          constraints,
          preferences,
          saveVersion,
          versionDescription: saveVersion ? 'Manual save' : undefined,
        }),
      });
      const data = await res.json();

      if (data.success) {
        setBrandKit(data.data);
      } else {
        alert(data.error || 'Failed to save');
      }
    } catch (err) {
      alert('Failed to save brand kit');
    } finally {
      setSaving(false);
    }
  };

  const addColor = (color: Omit<BrandKitColor, 'id'>) => {
    const newColor: BrandKitColor = {
      ...color,
      id: `color-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };
    setColors([...colors, newColor]);
    setShowColorModal(false);
  };

  const updateColor = (updatedColor: BrandKitColor) => {
    setColors(colors.map(c => c.id === updatedColor.id ? updatedColor : c));
    setEditingColor(null);
    setShowColorModal(false);
  };

  const deleteColor = (id: string) => {
    setColors(colors.filter(c => c.id !== id));
  };

  const addTypography = (typo: Omit<BrandKitTypography, 'id'>) => {
    const newTypo: BrandKitTypography = {
      ...typo,
      id: `typo-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };
    setTypography([...typography, newTypo]);
    setShowTypographyModal(false);
  };

  const updateTypography = (updatedTypo: BrandKitTypography) => {
    setTypography(typography.map(t => t.id === updatedTypo.id ? updatedTypo : t));
    setEditingTypography(null);
    setShowTypographyModal(false);
  };

  const deleteTypography = (id: string) => {
    setTypography(typography.filter(t => t.id !== id));
  };

  const uploadAsset = async (file: File, assetName: string, assetType: BrandKitAsset['type'], usage: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('name', assetName);
    formData.append('type', assetType);
    formData.append('usage', usage);

    try {
      const res = await fetch(`/api/brand-kits/${brandKitId}/assets`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (data.success) {
        loadBrandKit();
        setShowAssetModal(false);
      } else {
        alert(data.error || 'Failed to upload asset');
      }
    } catch (err) {
      alert('Failed to upload asset');
    }
  };

  const deleteAsset = async (assetId: string) => {
    if (!confirm('Delete this asset?')) return;

    try {
      const res = await fetch(`/api/brand-kits/${brandKitId}/assets?assetId=${assetId}`, {
        method: 'DELETE',
      });
      const data = await res.json();

      if (data.success) {
        loadBrandKit();
      } else {
        alert(data.error || 'Failed to delete asset');
      }
    } catch (err) {
      alert('Failed to delete asset');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (error || !brandKit) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center text-white">
        <div className="text-center">
          <p className="text-red-400 mb-4">{error || 'Brand kit not found'}</p>
          <button
            onClick={() => router.push('/brand-kits')}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg"
          >
            Back to Brand Kits
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/95 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => router.push('/brand-kits')}
                className="p-2 hover:bg-gray-800 rounded-lg text-gray-400"
              >
                ← Back
              </button>
              <div>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="text-2xl font-bold bg-transparent border-b border-transparent hover:border-gray-600 focus:border-blue-500 focus:outline-none"
                />
                <p className="text-gray-400 text-sm mt-1">
                  Version {brandKit.currentVersion} • {brandKit.metadata.source}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => saveBrandKit(true)}
                disabled={saving}
                className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
              >
                Save Version
              </button>
              <button
                onClick={() => saveBrandKit(false)}
                disabled={saving}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>

          {/* Color Preview Bar */}
          <div className="flex h-12 mt-4 rounded-lg overflow-hidden">
            {colors.length > 0 ? (
              colors.map((color) => (
                <div
                  key={color.id}
                  className="flex-1 flex items-center justify-center text-xs font-medium"
                  style={{
                    backgroundColor: color.hex,
                    color: isLightColor(color.hex) ? '#000' : '#fff',
                  }}
                >
                  {color.name}
                </div>
              ))
            ) : (
              <div className="flex-1 bg-gray-800 flex items-center justify-center text-gray-500">
                No colors defined
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="flex gap-1 mt-4">
            {(['colors', 'typography', 'assets', 'settings'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-2 rounded-t-lg font-medium capitalize transition-colors ${
                  activeTab === tab
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                }`}
              >
                {tab}
                {tab === 'colors' && colors.length > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 bg-gray-700 rounded text-xs">
                    {colors.length}
                  </span>
                )}
                {tab === 'typography' && typography.length > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 bg-gray-700 rounded text-xs">
                    {typography.length}
                  </span>
                )}
                {tab === 'assets' && brandKit.assets.length > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 bg-gray-700 rounded text-xs">
                    {brandKit.assets.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === 'colors' && (
          <ColorsTab
            colors={colors}
            onAdd={() => {
              setEditingColor(null);
              setShowColorModal(true);
            }}
            onEdit={(color) => {
              setEditingColor(color);
              setShowColorModal(true);
            }}
            onDelete={deleteColor}
          />
        )}

        {activeTab === 'typography' && (
          <TypographyTab
            typography={typography}
            onAdd={() => {
              setEditingTypography(null);
              setShowTypographyModal(true);
            }}
            onEdit={(typo) => {
              setEditingTypography(typo);
              setShowTypographyModal(true);
            }}
            onDelete={deleteTypography}
          />
        )}

        {activeTab === 'assets' && (
          <AssetsTab
            assets={brandKit.assets}
            brandKitId={brandKitId}
            onAdd={() => setShowAssetModal(true)}
            onDelete={deleteAsset}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            description={description}
            setDescription={setDescription}
            tone={tone}
            setTone={setTone}
            constraints={constraints}
            setConstraints={setConstraints}
            preferences={preferences}
            setPreferences={setPreferences}
            brandKit={brandKit}
          />
        )}
      </main>

      {/* Color Modal */}
      {showColorModal && (
        <ColorModal
          color={editingColor}
          onClose={() => {
            setShowColorModal(false);
            setEditingColor(null);
          }}
          onSave={(color) => {
            if (editingColor) {
              updateColor({ ...color, id: editingColor.id });
            } else {
              addColor(color);
            }
          }}
        />
      )}

      {/* Typography Modal */}
      {showTypographyModal && (
        <TypographyModal
          typography={editingTypography}
          onClose={() => {
            setShowTypographyModal(false);
            setEditingTypography(null);
          }}
          onSave={(typo) => {
            if (editingTypography) {
              updateTypography({ ...typo, id: editingTypography.id });
            } else {
              addTypography(typo);
            }
          }}
        />
      )}

      {/* Asset Upload Modal */}
      {showAssetModal && (
        <AssetModal
          onClose={() => setShowAssetModal(false)}
          onUpload={uploadAsset}
        />
      )}
    </div>
  );
}

// =============================================================================
// Helper Functions
// =============================================================================

function isLightColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5;
}

// =============================================================================
// Tab Components
// =============================================================================

interface ColorsTabProps {
  colors: BrandKitColor[];
  onAdd: () => void;
  onEdit: (color: BrandKitColor) => void;
  onDelete: (id: string) => void;
}

function ColorsTab({ colors, onAdd, onEdit, onDelete }: ColorsTabProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Color Palette</h2>
        <button
          onClick={onAdd}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
        >
          + Add Color
        </button>
      </div>

      {colors.length === 0 ? (
        <div className="text-center py-12 bg-gray-800 rounded-xl">
          <div className="text-4xl mb-3">🎨</div>
          <p className="text-gray-400">No colors defined yet</p>
          <button
            onClick={onAdd}
            className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Add Your First Color
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {colors.map((color) => (
            <div
              key={color.id}
              className="bg-gray-800 rounded-xl overflow-hidden group"
            >
              <div
                className="h-24 flex items-end justify-between p-3"
                style={{ backgroundColor: color.hex }}
              >
                <span
                  className="text-sm font-mono"
                  style={{ color: isLightColor(color.hex) ? '#000' : '#fff' }}
                >
                  {color.hex}
                </span>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => onEdit(color)}
                    className="p-1.5 bg-black/30 hover:bg-black/50 rounded"
                  >
                    ✏️
                  </button>
                  <button
                    onClick={() => onDelete(color.id)}
                    className="p-1.5 bg-black/30 hover:bg-black/50 rounded"
                  >
                    🗑️
                  </button>
                </div>
              </div>
              <div className="p-3">
                <h3 className="font-medium">{color.name}</h3>
                <p className="text-sm text-gray-400">{color.role}</p>
                {color.usage && (
                  <p className="text-xs text-gray-500 mt-1">{color.usage}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface TypographyTabProps {
  typography: BrandKitTypography[];
  onAdd: () => void;
  onEdit: (typo: BrandKitTypography) => void;
  onDelete: (id: string) => void;
}

function TypographyTab({ typography, onAdd, onEdit, onDelete }: TypographyTabProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Typography Scale</h2>
        <button
          onClick={onAdd}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
        >
          + Add Typography
        </button>
      </div>

      {typography.length === 0 ? (
        <div className="text-center py-12 bg-gray-800 rounded-xl">
          <div className="text-4xl mb-3">Aa</div>
          <p className="text-gray-400">No typography defined yet</p>
          <button
            onClick={onAdd}
            className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Add Your First Typography
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {typography.map((typo) => (
            <div
              key={typo.id}
              className="bg-gray-800 rounded-xl p-4 flex items-center justify-between group"
            >
              <div className="flex-1">
                <div
                  style={{
                    fontFamily: typo.fontFamily,
                    fontWeight: typo.weight,
                    fontSize: typo.size,
                    lineHeight: typo.lineHeight || 'normal',
                  }}
                >
                  {typo.role}: The quick brown fox jumps
                </div>
                <div className="text-sm text-gray-400 mt-2">
                  {typo.fontFamily} • {typo.weight} • {typo.size}
                  {typo.lineHeight && ` • ${typo.lineHeight}`}
                </div>
              </div>
              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => onEdit(typo)}
                  className="p-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
                >
                  ✏️
                </button>
                <button
                  onClick={() => onDelete(typo.id)}
                  className="p-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface AssetsTabProps {
  assets: BrandKitAsset[];
  brandKitId: string;
  onAdd: () => void;
  onDelete: (id: string) => void;
}

function AssetsTab({ assets, brandKitId, onAdd, onDelete }: AssetsTabProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Brand Assets</h2>
        <button
          onClick={onAdd}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
        >
          + Upload Asset
        </button>
      </div>

      {assets.length === 0 ? (
        <div className="text-center py-12 bg-gray-800 rounded-xl">
          <div className="text-4xl mb-3">📁</div>
          <p className="text-gray-400">No assets uploaded yet</p>
          <button
            onClick={onAdd}
            className="mt-4 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Upload Your First Asset
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className="bg-gray-800 rounded-xl overflow-hidden group"
            >
              <div className="h-32 bg-gray-700 flex items-center justify-center relative">
                {asset.mimeType.startsWith('image/') ? (
                  <img
                    src={`/api/brand-kits/${brandKitId}/assets/${asset.filePath.split('/').pop()}`}
                    alt={asset.name}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-4xl">
                    {asset.type === 'document' ? '📄' : asset.type === 'font' ? '🔤' : '📁'}
                  </div>
                )}
                <button
                  onClick={() => onDelete(asset.id)}
                  className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-red-600 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  🗑️
                </button>
              </div>
              <div className="p-3">
                <h3 className="font-medium truncate">{asset.name}</h3>
                <p className="text-sm text-gray-400">{asset.type}</p>
                {asset.usage && (
                  <p className="text-xs text-gray-500 mt-1 truncate">{asset.usage}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface SettingsTabProps {
  description: string;
  setDescription: (v: string) => void;
  tone: string[];
  setTone: (v: string[]) => void;
  constraints: string[];
  setConstraints: (v: string[]) => void;
  preferences: string[];
  setPreferences: (v: string[]) => void;
  brandKit: BrandKit;
}

function SettingsTab({
  description, setDescription,
  tone, setTone,
  constraints, setConstraints,
  preferences, setPreferences,
  brandKit,
}: SettingsTabProps) {
  const [newTone, setNewTone] = useState('');
  const [newConstraint, setNewConstraint] = useState('');
  const [newPreference, setNewPreference] = useState('');

  return (
    <div className="space-y-8">
      {/* Description */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Description</h2>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe this brand..."
          className="w-full h-24 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Tone */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Brand Tone & Voice</h2>
        <div className="flex flex-wrap gap-2 mb-3">
          {tone.map((t, i) => (
            <span
              key={i}
              className="px-3 py-1 bg-gray-800 rounded-full flex items-center gap-2"
            >
              {t}
              <button
                onClick={() => setTone(tone.filter((_, j) => j !== i))}
                className="text-gray-400 hover:text-red-400"
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newTone}
            onChange={(e) => setNewTone(e.target.value)}
            placeholder="Add tone keyword (e.g., professional, friendly)"
            className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newTone.trim()) {
                setTone([...tone, newTone.trim()]);
                setNewTone('');
              }
            }}
          />
          <button
            onClick={() => {
              if (newTone.trim()) {
                setTone([...tone, newTone.trim()]);
                setNewTone('');
              }
            }}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Add
          </button>
        </div>
      </div>

      {/* Constraints */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Constraints (Must Follow)</h2>
        <div className="space-y-2 mb-3">
          {constraints.map((c, i) => (
            <div
              key={i}
              className="flex items-center gap-2 p-3 bg-gray-800 rounded-lg"
            >
              <span className="text-red-400">⚠️</span>
              <span className="flex-1">{c}</span>
              <button
                onClick={() => setConstraints(constraints.filter((_, j) => j !== i))}
                className="text-gray-400 hover:text-red-400"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newConstraint}
            onChange={(e) => setNewConstraint(e.target.value)}
            placeholder="Add constraint (e.g., Never use red for CTAs)"
            className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newConstraint.trim()) {
                setConstraints([...constraints, newConstraint.trim()]);
                setNewConstraint('');
              }
            }}
          />
          <button
            onClick={() => {
              if (newConstraint.trim()) {
                setConstraints([...constraints, newConstraint.trim()]);
                setNewConstraint('');
              }
            }}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Add
          </button>
        </div>
      </div>

      {/* Preferences */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Preferences (Should Prefer)</h2>
        <div className="space-y-2 mb-3">
          {preferences.map((p, i) => (
            <div
              key={i}
              className="flex items-center gap-2 p-3 bg-gray-800 rounded-lg"
            >
              <span className="text-blue-400">💡</span>
              <span className="flex-1">{p}</span>
              <button
                onClick={() => setPreferences(preferences.filter((_, j) => j !== i))}
                className="text-gray-400 hover:text-red-400"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newPreference}
            onChange={(e) => setNewPreference(e.target.value)}
            placeholder="Add preference (e.g., Prefer rounded corners)"
            className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newPreference.trim()) {
                setPreferences([...preferences, newPreference.trim()]);
                setNewPreference('');
              }
            }}
          />
          <button
            onClick={() => {
              if (newPreference.trim()) {
                setPreferences([...preferences, newPreference.trim()]);
                setNewPreference('');
              }
            }}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Add
          </button>
        </div>
      </div>

      {/* Metadata */}
      <div className="pt-8 border-t border-gray-700">
        <h2 className="text-xl font-semibold mb-4">Brand Kit Info</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="p-4 bg-gray-800 rounded-lg">
            <p className="text-gray-400">Source</p>
            <p className="font-medium">{brandKit.metadata.source}</p>
          </div>
          <div className="p-4 bg-gray-800 rounded-lg">
            <p className="text-gray-400">Version</p>
            <p className="font-medium">{brandKit.currentVersion}</p>
          </div>
          <div className="p-4 bg-gray-800 rounded-lg">
            <p className="text-gray-400">Created</p>
            <p className="font-medium">{new Date(brandKit.createdAt).toLocaleDateString()}</p>
          </div>
          <div className="p-4 bg-gray-800 rounded-lg">
            <p className="text-gray-400">Versions Saved</p>
            <p className="font-medium">{brandKit.versions.length}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Modal Components
// =============================================================================

interface ColorModalProps {
  color: BrandKitColor | null;
  onClose: () => void;
  onSave: (color: Omit<BrandKitColor, 'id'>) => void;
}

function ColorModal({ color, onClose, onSave }: ColorModalProps) {
  const [name, setName] = useState(color?.name || '');
  const [hex, setHex] = useState(color?.hex || '#3B82F6');
  const [role, setRole] = useState<ColorRole>(color?.role || 'primary');
  const [usage, setUsage] = useState(color?.usage || '');

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-xl max-w-md w-full">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-semibold">
            {color ? 'Edit Color' : 'Add Color'}
          </h2>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Primary Blue"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Color</label>
            <div className="flex gap-3">
              <input
                type="color"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                className="w-12 h-10 rounded cursor-pointer"
              />
              <input
                type="text"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                placeholder="#3B82F6"
                className="flex-1 px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as ColorRole)}
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {COLOR_ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Usage (optional)</label>
            <input
              type="text"
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
              placeholder="e.g., Main CTAs, headers"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="p-6 border-t border-gray-700 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave({ name, hex, role, usage, verified: true })}
            disabled={!name.trim() || !hex}
            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-medium"
          >
            {color ? 'Update' : 'Add'} Color
          </button>
        </div>
      </div>
    </div>
  );
}

interface TypographyModalProps {
  typography: BrandKitTypography | null;
  onClose: () => void;
  onSave: (typo: Omit<BrandKitTypography, 'id'>) => void;
}

function TypographyModal({ typography, onClose, onSave }: TypographyModalProps) {
  const [role, setRole] = useState(typography?.role || 'body');
  const [fontFamily, setFontFamily] = useState(typography?.fontFamily || 'Inter');
  const [weight, setWeight] = useState(typography?.weight || '400');
  const [size, setSize] = useState(typography?.size || '16px');
  const [lineHeight, setLineHeight] = useState(typography?.lineHeight || '');
  const [usage, setUsage] = useState(typography?.usage || '');

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-xl max-w-md w-full">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-semibold">
            {typography ? 'Edit Typography' : 'Add Typography'}
          </h2>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Role</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g., h1, body, caption"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Font Family</label>
            <input
              type="text"
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              placeholder="e.g., Inter, Roboto"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Weight</label>
              <select
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="100">100 - Thin</option>
                <option value="200">200 - Extra Light</option>
                <option value="300">300 - Light</option>
                <option value="400">400 - Regular</option>
                <option value="500">500 - Medium</option>
                <option value="600">600 - Semi Bold</option>
                <option value="700">700 - Bold</option>
                <option value="800">800 - Extra Bold</option>
                <option value="900">900 - Black</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Size</label>
              <input
                type="text"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder="e.g., 16px, 1rem"
                className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Line Height (optional)</label>
            <input
              type="text"
              value={lineHeight}
              onChange={(e) => setLineHeight(e.target.value)}
              placeholder="e.g., 1.5, 24px"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="p-6 border-t border-gray-700 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={() => onSave({ role, fontFamily, weight, size, lineHeight: lineHeight || undefined, usage: usage || undefined, verified: true })}
            disabled={!role.trim() || !fontFamily.trim()}
            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-medium"
          >
            {typography ? 'Update' : 'Add'} Typography
          </button>
        </div>
      </div>
    </div>
  );
}

interface AssetModalProps {
  onClose: () => void;
  onUpload: (file: File, name: string, type: BrandKitAsset['type'], usage: string) => void;
}

function AssetModal({ onClose, onUpload }: AssetModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<BrandKitAsset['type']>('logo');
  const [usage, setUsage] = useState('');
  const [uploading, setUploading] = useState(false);

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    await onUpload(file, name || file.name, type, usage);
    setUploading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-xl max-w-md w-full">
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-semibold">Upload Asset</h2>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">File</label>
            <input
              type="file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setFile(f);
                  if (!name) setName(f.name.replace(/\.[^/.]+$/, ''));
                }
              }}
              accept="image/*,.pdf,.pptx,.docx,.svg,.eps,.ttf,.otf,.woff,.woff2"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Asset name"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as BrandKitAsset['type'])}
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="logo">Logo</option>
              <option value="icon">Icon</option>
              <option value="image">Image</option>
              <option value="document">Document</option>
              <option value="font">Font</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Usage (optional)</label>
            <input
              type="text"
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
              placeholder="e.g., Primary logo for light backgrounds"
              className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="p-6 border-t border-gray-700 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
          >
            Cancel
          </button>
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-medium"
          >
            {uploading ? 'Uploading...' : 'Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
