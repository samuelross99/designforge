'use client';

import { useState } from 'react';

// Huemint-style presets with visual color swatches
export const GENERATION_PRESETS = {
  default: {
    id: 'default',
    name: 'Default',
    description: 'Balanced palette generation',
    colors: ['#3B82F6', '#1F2937'],
    adjacency: null,
  },
  highContrast: {
    id: 'highContrast',
    name: 'High Contrast',
    description: 'Maximum readability',
    colors: ['#3B82F6', '#111827'],
    adjacency: [
      [0, 90, 60, 40, 25],
      [0, 0, 80, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 55],
      [0, 0, 0, 0, 0],
    ],
  },
  brightLight: {
    id: 'brightLight',
    name: 'Bright & Light',
    description: 'Airy and cheerful',
    colors: ['#F472B6', '#93C5FD'],
    adjacency: [
      [0, 20, 30, 20, 15],
      [0, 0, 40, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 30],
      [0, 0, 0, 0, 0],
    ],
  },
  pastel: {
    id: 'pastel',
    name: 'Pastel',
    description: 'Soft and gentle',
    colors: ['#86EFAC', '#A5F3FC'],
    adjacency: [
      [0, 15, 25, 15, 10],
      [0, 0, 30, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 25],
      [0, 0, 0, 0, 0],
    ],
  },
  vibrant: {
    id: 'vibrant',
    name: 'Vibrant',
    description: 'Bold and energetic',
    colors: ['#60A5FA', '#34D399'],
    adjacency: [
      [0, 70, 50, 50, 40],
      [0, 0, 60, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 45],
      [0, 0, 0, 0, 0],
    ],
  },
  dark: {
    id: 'dark',
    name: 'Dark',
    description: 'Rich and moody',
    colors: ['#EF4444', '#14B8A6'],
    adjacency: [
      [0, 10, 80, 70, 50],
      [0, 0, 70, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 60],
      [0, 0, 0, 0, 0],
    ],
  },
  hyperColor: {
    id: 'hyperColor',
    name: 'Hyper Color',
    description: 'Maximum saturation',
    colors: ['#1F2937', '#FBBF24'],
    adjacency: [
      [0, 85, 70, 60, 45],
      [0, 0, 75, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 65],
      [0, 0, 0, 0, 0],
    ],
  },
} as const;

// Color bias options for Simple tab
export const COLOR_BIASES = [
  { id: 'red', name: 'Red', hue: '#EF4444', range: [350, 10] },
  { id: 'orange', name: 'Orange', hue: '#F97316', range: [15, 45] },
  { id: 'yellow', name: 'Yellow', hue: '#EAB308', range: [45, 65] },
  { id: 'green', name: 'Green', hue: '#22C55E', range: [90, 150] },
  { id: 'cyan', name: 'Cyan', hue: '#06B6D4', range: [170, 200] },
  { id: 'blue', name: 'Blue', hue: '#3B82F6', range: [210, 250] },
  { id: 'violet', name: 'Violet', hue: '#8B5CF6', range: [260, 290] },
  { id: 'pink', name: 'Pink', hue: '#EC4899', range: [320, 350] },
] as const;

export type GenerationPresetId = keyof typeof GENERATION_PRESETS;
export type ColorBiasId = (typeof COLOR_BIASES)[number]['id'];

export interface ContrastMatrix {
  matrix: number[][];
  size: number;
}

export interface GenerationSettingsValue {
  preset: GenerationPresetId | null;
  colorBias: ColorBiasId | null;
  contrastMatrix: ContrastMatrix | null;
  mode: 'transformer' | 'diffusion' | 'random';
  temperature: number;
}

interface GenerationSettingsProps {
  value: GenerationSettingsValue;
  onChange: (value: GenerationSettingsValue) => void;
  numColors: number;
}

type TabId = 'presets' | 'simple' | 'advanced';

export function GenerationSettings({
  value,
  onChange,
  numColors,
}: GenerationSettingsProps) {
  const [activeTab, setActiveTab] = useState<TabId>('presets');

  const handlePresetSelect = (presetId: GenerationPresetId | null) => {
    onChange({
      ...value,
      preset: presetId,
      colorBias: null, // Clear color bias when selecting preset
    });
  };

  const handleColorBiasSelect = (biasId: ColorBiasId | null) => {
    onChange({
      ...value,
      colorBias: biasId,
      preset: null, // Clear preset when selecting color bias
    });
  };

  const handleMatrixChange = (row: number, col: number, newValue: number) => {
    const currentMatrix = value.contrastMatrix?.matrix || createDefaultMatrix(numColors);
    const newMatrix = currentMatrix.map((r, i) =>
      r.map((c, j) => (i === row && j === col ? newValue : c))
    );
    onChange({
      ...value,
      contrastMatrix: { matrix: newMatrix, size: numColors },
      preset: null, // Clear preset when manually editing matrix
    });
  };

  const handleModeChange = (mode: GenerationSettingsValue['mode']) => {
    onChange({ ...value, mode });
  };

  const handleTemperatureChange = (temperature: number) => {
    onChange({ ...value, temperature });
  };

  return (
    <div className="bg-gray-800 rounded-xl overflow-hidden">
      {/* Tab Header */}
      <div className="flex border-b border-gray-700">
        {(['presets', 'simple', 'advanced'] as TabId[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'text-gray-400 hover:text-white hover:bg-gray-700'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="p-4">
        {activeTab === 'presets' && (
          <PresetsTab
            selectedPreset={value.preset}
            onSelect={handlePresetSelect}
          />
        )}

        {activeTab === 'simple' && (
          <SimpleTab
            selectedBias={value.colorBias}
            onSelect={handleColorBiasSelect}
          />
        )}

        {activeTab === 'advanced' && (
          <AdvancedTab
            matrix={value.contrastMatrix?.matrix || createDefaultMatrix(numColors)}
            numColors={numColors}
            onChange={handleMatrixChange}
          />
        )}
      </div>

      {/* Generation Options (always visible) */}
      <div className="p-4 border-t border-gray-700 space-y-4">
        {/* Mode Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            Generation Model
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'transformer', label: 'Transformer', badge: 'AI' },
              { id: 'diffusion', label: 'Diffusion', badge: 'AI' },
              { id: 'random', label: 'Random', badge: 'Fast' },
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => handleModeChange(mode.id as GenerationSettingsValue['mode'])}
                className={`p-2 rounded-lg text-sm transition-colors ${
                  value.mode === mode.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
                }`}
              >
                <div className="font-medium">{mode.label}</div>
                <div className={`text-xs ${value.mode === mode.id ? 'text-blue-200' : 'text-gray-500'}`}>
                  {mode.badge}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Creativity Slider */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <label className="text-sm font-medium text-gray-300">
              Creativity
            </label>
            <span className="text-sm text-gray-400 bg-gray-700 px-2 py-0.5 rounded">
              {value.temperature.toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.1}
            value={value.temperature}
            onChange={(e) => handleTemperatureChange(parseFloat(e.target.value))}
            className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
          <div className="flex justify-between text-xs text-gray-500 mt-1">
            <span>Conservative</span>
            <span>Creative</span>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Higher creativity produces more random and potentially unique results.
            Lower values generate more typical, balanced palettes.
          </p>
        </div>
      </div>
    </div>
  );
}

// Presets Tab Component
function PresetsTab({
  selectedPreset,
  onSelect,
}: {
  selectedPreset: GenerationPresetId | null;
  onSelect: (preset: GenerationPresetId | null) => void;
}) {
  return (
    <div className="space-y-2">
      {Object.entries(GENERATION_PRESETS).map(([id, preset]) => (
        <button
          key={id}
          onClick={() => onSelect(id as GenerationPresetId)}
          className={`w-full flex items-center gap-3 p-3 rounded-lg transition-colors ${
            selectedPreset === id
              ? 'bg-blue-600/20 border border-blue-500'
              : 'bg-gray-700 hover:bg-gray-600 border border-transparent'
          }`}
        >
          {/* Color Preview */}
          <div className="flex gap-1">
            {preset.colors.map((color, i) => (
              <div
                key={i}
                className="w-6 h-6 rounded"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>

          {/* Label */}
          <div className="flex-1 text-left">
            <div className="font-medium">{preset.name}</div>
            <div className="text-xs text-gray-400">{preset.description}</div>
          </div>

          {/* Selected Indicator */}
          {selectedPreset === id && (
            <div className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center">
              <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
          )}
        </button>
      ))}
    </div>
  );
}

// Simple Tab Component (Color Bias)
function SimpleTab({
  selectedBias,
  onSelect,
}: {
  selectedBias: ColorBiasId | null;
  onSelect: (bias: ColorBiasId | null) => void;
}) {
  return (
    <div>
      <p className="text-sm text-gray-400 mb-4">
        Bias generated palettes toward a specific color family
      </p>
      <div className="grid grid-cols-2 gap-2">
        {COLOR_BIASES.map((bias) => (
          <button
            key={bias.id}
            onClick={() => onSelect(selectedBias === bias.id ? null : bias.id)}
            className={`flex items-center gap-3 p-3 rounded-lg transition-colors ${
              selectedBias === bias.id
                ? 'bg-blue-600/20 border border-blue-500'
                : 'bg-gray-700 hover:bg-gray-600 border border-transparent'
            }`}
          >
            <div
              className="w-8 h-8 rounded-full"
              style={{ backgroundColor: bias.hue }}
            />
            <span className="font-medium">{bias.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Advanced Tab Component (Contrast Matrix)
function AdvancedTab({
  matrix,
  numColors,
  onChange,
}: {
  matrix: number[][];
  numColors: number;
  onChange: (row: number, col: number, value: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium">Target Contrast</h3>
        <button className="text-xs text-blue-400 hover:text-blue-300">
          color graph
        </button>
      </div>

      {/* Matrix Grid */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th className="w-8" />
              {Array.from({ length: numColors }).map((_, i) => (
                <th key={i} className="w-12 text-center text-xs text-gray-400 pb-2">
                  {i}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: numColors }).map((_, row) => (
              <tr key={row}>
                <td className="text-xs text-gray-400 pr-2">{row}</td>
                {Array.from({ length: numColors }).map((_, col) => (
                  <td key={col} className="p-0.5">
                    {col > row ? (
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={matrix[row]?.[col] || 0}
                        onChange={(e) => onChange(row, col, parseInt(e.target.value) || 0)}
                        className="w-12 h-8 text-center text-sm bg-gray-700 border border-gray-600 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    ) : (
                      <div className="w-12 h-8 bg-gray-800 rounded" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Help Text */}
      <div className="mt-4 text-xs text-gray-500 space-y-2">
        <p>
          This matrix defines the desired contrast between each color pair.
          Enter a number between 0-100:
        </p>
        <ul className="list-disc list-inside space-y-1">
          <li><span className="text-gray-400">0</span> = any contrast</li>
          <li><span className="text-gray-400">1</span> = no contrast (similar colors)</li>
          <li><span className="text-gray-400">100</span> = maximum contrast (black/white)</li>
        </ul>
        <p className="text-gray-400">
          For example, to ensure high contrast between background (0) and text (1),
          enter 80+ in row 0, column 1.
        </p>
      </div>
    </div>
  );
}

// Helper function to create default contrast matrix
function createDefaultMatrix(size: number): number[][] {
  const matrix: number[][] = [];
  for (let i = 0; i < size; i++) {
    matrix[i] = [];
    for (let j = 0; j < size; j++) {
      if (j > i) {
        // Default: high contrast for first color pair (background/foreground)
        if (i === 0 && j === 1) {
          matrix[i][j] = 80;
        } else if (i === 0) {
          matrix[i][j] = 60;
        } else {
          matrix[i][j] = 0;
        }
      } else {
        matrix[i][j] = 0;
      }
    }
  }
  return matrix;
}

export default GenerationSettings;
