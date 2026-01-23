'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { InspirationPreset, ColorRole } from '../../../lib/types/brand-kit';
import {
  GenerationSettings,
  type GenerationSettingsValue,
  type GenerationPresetId,
  GENERATION_PRESETS,
} from '../../components/brand-kit/GenerationSettings';

interface GeneratedPalette {
  colors: string[];
  score: number;
  roles?: ColorRole[];
}

interface PresetsData {
  presets: InspirationPreset[];
  modes: string[];
  temperatureRange: { min: number; max: number };
  colorCountRange: { min: number; max: number };
}

export default function InspirePage() {
  const router = useRouter();

  // State
  const [presets, setPresets] = useState<InspirationPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Generation settings (new unified state)
  const [settings, setSettings] = useState<GenerationSettingsValue>({
    preset: 'default',
    colorBias: null,
    contrastMatrix: null,
    mode: 'transformer',
    temperature: 1.2,
  });
  const [numColors, setNumColors] = useState(5);
  const [numResults, setNumResults] = useState(12);
  const [accessible, setAccessible] = useState(false);
  const [lockedColors, setLockedColors] = useState<(string | null)[]>([]);

  // Results
  const [palettes, setPalettes] = useState<GeneratedPalette[]>([]);
  const [selectedPalette, setSelectedPalette] = useState<GeneratedPalette | null>(null);
  const [favorites, setFavorites] = useState<GeneratedPalette[]>([]);

  // Brand kit creation
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [brandKitName, setBrandKitName] = useState('');
  const [creating, setCreating] = useState(false);

  // Load presets on mount
  useEffect(() => {
    loadPresets();
  }, []);

  // Update locked colors array when numColors changes
  useEffect(() => {
    setLockedColors(prev => {
      const newLocked = [...prev];
      while (newLocked.length < numColors) newLocked.push(null);
      return newLocked.slice(0, numColors);
    });
  }, [numColors]);

  const loadPresets = async () => {
    try {
      const res = await fetch('/api/brand-kits/inspire');
      const data: { success: boolean; data: PresetsData } = await res.json();
      if (data.success) {
        setPresets(data.data.presets);
      }
    } catch (err) {
      console.error('Failed to load presets:', err);
    } finally {
      setLoading(false);
    }
  };

  const generatePalettes = async () => {
    setGenerating(true);
    setError(null);

    try {
      // Build request body from new settings
      const requestBody: Record<string, unknown> = {
        mode: settings.mode,
        numColors,
        temperature: settings.temperature,
        numResults,
        accessible,
        lockedColors: lockedColors.some(c => c) ? lockedColors.map(c => c || '-') : undefined,
      };

      // Add preset-specific settings
      if (settings.preset && GENERATION_PRESETS[settings.preset]) {
        const presetConfig = GENERATION_PRESETS[settings.preset];
        if (presetConfig.adjacency) {
          requestBody.adjacency = presetConfig.adjacency;
        }
      }

      // Add color bias if selected
      if (settings.colorBias) {
        requestBody.colorBias = settings.colorBias;
      }

      // Add custom contrast matrix if set
      if (settings.contrastMatrix) {
        requestBody.adjacency = settings.contrastMatrix.matrix;
      }

      const res = await fetch('/api/brand-kits/inspire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await res.json();
      if (data.success) {
        setPalettes(data.data.palettes);
        if (data.data.palettes.length > 0) {
          setSelectedPalette(data.data.palettes[0]);
        }
      } else {
        setError(data.error || 'Failed to generate palettes');
      }
    } catch (err) {
      setError('Failed to generate palettes');
    } finally {
      setGenerating(false);
    }
  };

  const toggleFavorite = (palette: GeneratedPalette) => {
    const exists = favorites.some(f =>
      f.colors.join(',') === palette.colors.join(',')
    );
    if (exists) {
      setFavorites(favorites.filter(f =>
        f.colors.join(',') !== palette.colors.join(',')
      ));
    } else {
      setFavorites([...favorites, palette]);
    }
  };

  const isFavorite = (palette: GeneratedPalette) => {
    return favorites.some(f =>
      f.colors.join(',') === palette.colors.join(',')
    );
  };

  const lockColor = (index: number, color: string | null) => {
    const newLocked = [...lockedColors];
    newLocked[index] = color;
    setLockedColors(newLocked);
  };

  const createBrandKit = async () => {
    if (!selectedPalette || !brandKitName.trim()) return;

    setCreating(true);
    try {
      // Create brand kit
      const res = await fetch('/api/brand-kits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: brandKitName.trim(),
          source: 'inspired',
          colors: selectedPalette.colors.map((hex, i) => ({
            id: `color-${Date.now()}-${i}`,
            name: selectedPalette.roles?.[i] ? `${selectedPalette.roles[i].charAt(0).toUpperCase()}${selectedPalette.roles[i].slice(1)}` : `Color ${i + 1}`,
            hex,
            role: selectedPalette.roles?.[i] || 'primary',
            verified: true,
          })),
          metadata: {
            source: 'inspired',
            huemintSettings: {
              mode: settings.mode,
              temperature: settings.temperature.toString(),
              preset: settings.preset || undefined,
              colorBias: settings.colorBias || undefined,
            },
          },
        }),
      });

      const data = await res.json();
      if (data.success) {
        router.push(`/brand-kits/${data.data.id}`);
      } else {
        setError(data.error || 'Failed to create brand kit');
      }
    } catch (err) {
      setError('Failed to create brand kit');
    } finally {
      setCreating(false);
    }
  };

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
                <h1 className="text-2xl font-bold">Inspire</h1>
                <p className="text-gray-400 text-sm">
                  Generate beautiful color palettes with AI
                </p>
              </div>
            </div>
            {selectedPalette && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
              >
                Create Brand Kit
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Settings Panel */}
          <div className="space-y-6">
            {/* New Generation Settings Component */}
            <GenerationSettings
              value={settings}
              onChange={setSettings}
              numColors={numColors}
            />

            {/* Additional Settings */}
            <div className="bg-gray-800 rounded-xl p-6">
              <h2 className="text-lg font-semibold mb-4">Palette Options</h2>
              <div className="space-y-4">
                {/* Number of Colors */}
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Number of Colors: {numColors}
                  </label>
                  <input
                    type="range"
                    min={2}
                    max={12}
                    value={numColors}
                    onChange={(e) => setNumColors(parseInt(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>2</span>
                    <span>12</span>
                  </div>
                </div>

                {/* Results */}
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Results: {numResults}
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={settings.mode === 'diffusion' ? 5 : 50}
                    value={numResults}
                    onChange={(e) => setNumResults(parseInt(e.target.value))}
                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                  />
                </div>

                {/* Accessible */}
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessible}
                    onChange={(e) => setAccessible(e.target.checked)}
                    className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-500"
                  />
                  <span className="text-sm">WCAG Accessible Contrast</span>
                </label>
              </div>
            </div>

            {/* Locked Colors */}
            <div className="bg-gray-800 rounded-xl p-6">
              <h2 className="text-lg font-semibold mb-4">Lock Colors</h2>
              <p className="text-sm text-gray-400 mb-4">
                Lock specific colors to keep them in generated palettes
              </p>
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: numColors }).map((_, i) => (
                  <div key={i} className="relative">
                    <input
                      type="color"
                      value={lockedColors[i] || '#808080'}
                      onChange={(e) => lockColor(i, e.target.value)}
                      className={`w-10 h-10 rounded cursor-pointer ${
                        lockedColors[i] ? 'ring-2 ring-blue-500' : ''
                      }`}
                    />
                    {lockedColors[i] && (
                      <button
                        onClick={() => lockColor(i, null)}
                        className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-xs flex items-center justify-center"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Generate Button */}
            <button
              onClick={generatePalettes}
              disabled={generating}
              className="w-full py-4 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 disabled:from-gray-600 disabled:to-gray-600 rounded-xl font-bold text-lg"
            >
              {generating ? 'Generating...' : 'Generate Palettes'}
            </button>

            {error && (
              <div className="p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200 text-sm">
                {error}
              </div>
            )}
          </div>

          {/* Results Panel */}
          <div className="lg:col-span-2 space-y-6">
            {/* Selected Palette Preview */}
            {selectedPalette && (
              <div className="bg-gray-800 rounded-xl overflow-hidden">
                <div className="h-32 flex">
                  {selectedPalette.colors.map((color, i) => (
                    <div
                      key={i}
                      className="flex-1 flex items-end p-3"
                      style={{ backgroundColor: color }}
                    >
                      <span
                        className="text-xs font-mono"
                        style={{ color: isLightColor(color) ? '#000' : '#fff' }}
                      >
                        {color}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="p-4 flex items-center justify-between">
                  <div>
                    <div className="font-medium">Selected Palette</div>
                    <div className="text-sm text-gray-400">
                      Score: {selectedPalette.score.toFixed(3)}
                      {selectedPalette.roles && (
                        <span className="ml-2">
                          ({selectedPalette.roles.join(', ')})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggleFavorite(selectedPalette)}
                      className="p-2 hover:bg-gray-700 rounded-lg text-xl"
                    >
                      {isFavorite(selectedPalette) ? '⭐' : '☆'}
                    </button>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          selectedPalette.colors.join(', ')
                        );
                      }}
                      className="p-2 hover:bg-gray-700 rounded-lg"
                      title="Copy colors"
                    >
                      📋
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Palette Grid */}
            {palettes.length > 0 ? (
              <div>
                <h2 className="text-lg font-semibold mb-4">
                  Generated Palettes ({palettes.length})
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {palettes.map((palette, index) => (
                    <button
                      key={index}
                      onClick={() => setSelectedPalette(palette)}
                      className={`rounded-xl overflow-hidden transition-all ${
                        selectedPalette === palette
                          ? 'ring-2 ring-blue-500 scale-[1.02]'
                          : 'hover:scale-[1.01]'
                      }`}
                    >
                      <div className="h-16 flex">
                        {palette.colors.map((color, i) => (
                          <div
                            key={i}
                            className="flex-1"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <div className="bg-gray-800 p-2 flex items-center justify-between">
                        <span className="text-xs text-gray-400">
                          Score: {palette.score.toFixed(2)}
                        </span>
                        {isFavorite(palette) && (
                          <span className="text-yellow-500">⭐</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-20 bg-gray-800 rounded-xl">
                <div className="text-6xl mb-4">✨</div>
                <h2 className="text-xl font-semibold mb-2">Ready to Inspire</h2>
                <p className="text-gray-400">
                  Configure your settings and click Generate to create beautiful palettes
                </p>
              </div>
            )}

            {/* Favorites */}
            {favorites.length > 0 && (
              <div className="bg-gray-800 rounded-xl p-6">
                <h2 className="text-lg font-semibold mb-4">
                  Favorites ({favorites.length})
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {favorites.map((palette, index) => (
                    <button
                      key={index}
                      onClick={() => setSelectedPalette(palette)}
                      className="h-12 flex rounded-lg overflow-hidden hover:ring-2 hover:ring-blue-500"
                    >
                      {palette.colors.map((color, i) => (
                        <div
                          key={i}
                          className="flex-1"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Create Brand Kit Modal */}
      {showCreateModal && selectedPalette && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl max-w-md w-full">
            <div className="p-6 border-b border-gray-700">
              <h2 className="text-xl font-semibold">Create Brand Kit</h2>
            </div>
            <div className="p-6">
              {/* Preview */}
              <div className="h-16 flex rounded-lg overflow-hidden mb-6">
                {selectedPalette.colors.map((color, i) => (
                  <div
                    key={i}
                    className="flex-1"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>

              <label className="block text-sm font-medium text-gray-300 mb-2">
                Brand Kit Name
              </label>
              <input
                type="text"
                value={brandKitName}
                onChange={(e) => setBrandKitName(e.target.value)}
                placeholder="e.g., My New Brand"
                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                autoFocus
              />

              <p className="text-sm text-gray-400 mt-4">
                This will create a new brand kit with {selectedPalette.colors.length} colors.
                You can edit and add more details later.
              </p>
            </div>
            <div className="p-6 border-t border-gray-700 flex gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={createBrandKit}
                disabled={!brandKitName.trim() || creating}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-lg font-medium"
              >
                {creating ? 'Creating...' : 'Create Brand Kit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function isLightColor(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5;
}
