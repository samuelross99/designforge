/**
 * Huemint API Client
 *
 * Client for the Huemint color palette generation API.
 * Used in the "Inspire" brand kit workflow.
 *
 * API Documentation: https://huemint.com/about/
 *
 * @module designforge/lib/brand-kit/huemint-client
 */

import type {
  HuemintRequest,
  HuemintResponse,
  InspirationPreset,
  ColorRole,
} from '../types/brand-kit';
import {
  DEFAULT_INSPIRATION_PRESETS,
  generateAdjacencyMatrix,
} from '../types/brand-kit';

const HUEMINT_API_URL = 'https://api.huemint.com/color';

/**
 * Options for generating a color palette
 */
export interface GeneratePaletteOptions {
  /** Generation mode */
  mode?: 'transformer' | 'diffusion' | 'random';
  /** Number of colors (2-12) */
  numColors?: number;
  /** Temperature for diversity (0-2.4) */
  temperature?: number;
  /** Number of palettes to generate */
  numResults?: number;
  /** Locked colors (hex values) - positions without locks should be '-' */
  lockedColors?: (string | null)[];
  /** Custom adjacency matrix (flat array) */
  adjacency?: string[];
  /** Contrast level for auto-generated adjacency */
  contrastLevel?: 'low' | 'medium' | 'high';
  /** Use a preset configuration */
  preset?: string;
}

/**
 * Generated palette result
 */
export interface GeneratedPalette {
  /** Array of hex color values */
  colors: string[];
  /** Quality score from Huemint */
  score: number;
  /** Color role assignments (if preset was used) */
  roles?: ColorRole[];
}

/**
 * Generate color palettes using the Huemint API
 */
export async function generatePalettes(
  options: GeneratePaletteOptions = {}
): Promise<GeneratedPalette[]> {
  const {
    mode = 'transformer',
    numColors = 5,
    temperature = 1.0,
    numResults = 10,
    lockedColors,
    adjacency,
    contrastLevel = 'medium',
    preset,
  } = options;

  // Find preset if specified
  let presetConfig: InspirationPreset | undefined;
  if (preset) {
    presetConfig = DEFAULT_INSPIRATION_PRESETS.find(p => p.id === preset);
  }

  // Determine actual number of colors
  const actualNumColors = presetConfig?.colorCount || numColors;

  // Build palette array with locked colors or empty slots
  const palette: string[] = [];
  for (let i = 0; i < actualNumColors; i++) {
    if (lockedColors && lockedColors[i]) {
      palette.push(lockedColors[i]!);
    } else {
      palette.push('-');
    }
  }

  // Build adjacency matrix
  let finalAdjacency: string[];
  if (adjacency) {
    finalAdjacency = adjacency;
  } else if (presetConfig) {
    finalAdjacency = presetConfig.adjacency;
  } else {
    finalAdjacency = generateAdjacencyMatrix(actualNumColors, contrastLevel);
  }

  // Determine max results based on mode
  const maxResults = mode === 'diffusion' ? 5 : 50;
  const actualNumResults = Math.min(numResults, maxResults);

  // Build request
  const request: HuemintRequest = {
    mode,
    num_colors: actualNumColors,
    temperature: temperature.toString(),
    num_results: actualNumResults,
    adjacency: finalAdjacency,
    palette,
  };

  // Make API call
  const response = await fetch(HUEMINT_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    throw new Error(`Huemint API error: ${response.status} ${response.statusText}`);
  }

  const data: HuemintResponse = await response.json();

  // Map results to our format
  return data.results.map(result => ({
    colors: result.palette,
    score: result.score,
    roles: presetConfig?.roles,
  }));
}

/**
 * Generate a single palette with best score
 */
export async function generateBestPalette(
  options: GeneratePaletteOptions = {}
): Promise<GeneratedPalette> {
  const palettes = await generatePalettes({
    ...options,
    numResults: options.numResults || 20,
  });

  // For transformer mode, lower score is better (negative log likelihood)
  // For random/diffusion, also lower is better (difference from target)
  palettes.sort((a, b) => a.score - b.score);

  return palettes[0];
}

/**
 * Generate palettes using a preset
 */
export async function generateFromPreset(
  presetId: string,
  options: Omit<GeneratePaletteOptions, 'preset' | 'numColors' | 'adjacency'> = {}
): Promise<GeneratedPalette[]> {
  const preset = DEFAULT_INSPIRATION_PRESETS.find(p => p.id === presetId);
  if (!preset) {
    throw new Error(`Unknown preset: ${presetId}`);
  }

  // Use preset's recommended default temperature if not specified
  const temperature = options.temperature ?? preset.temperatureRange.default;

  return generatePalettes({
    ...options,
    preset: presetId,
    temperature,
  });
}

/**
 * Generate an accessible palette with WCAG-compliant contrast
 */
export async function generateAccessiblePalette(
  options: Omit<GeneratePaletteOptions, 'contrastLevel'> = {}
): Promise<GeneratedPalette[]> {
  // Use high contrast level for accessibility
  return generatePalettes({
    ...options,
    contrastLevel: 'high',
    temperature: options.temperature ?? 0.8, // Lower temperature for more stable results
  });
}

/**
 * Get all available presets
 */
export function getAvailablePresets(): InspirationPreset[] {
  return DEFAULT_INSPIRATION_PRESETS;
}

/**
 * Get a preset by ID
 */
export function getPreset(presetId: string): InspirationPreset | undefined {
  return DEFAULT_INSPIRATION_PRESETS.find(p => p.id === presetId);
}

/**
 * Convert hex color to RGB array
 */
function hexToRgb(hex: string): [number, number, number] {
  // Remove # if present and validate
  const cleanHex = hex.replace(/^#/, '');
  if (!/^[a-f\d]{6}$/i.test(cleanHex)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }

  return [
    parseInt(cleanHex.substring(0, 2), 16),
    parseInt(cleanHex.substring(2, 4), 16),
    parseInt(cleanHex.substring(4, 6), 16),
  ];
}

/**
 * Calculate contrast ratio between two colors (approximate)
 * Returns a value from 1 to 21 (WCAG scale)
 */
export function calculateContrastRatio(hex1: string, hex2: string): number {
  const getLuminance = (hex: string): number => {
    const rgb = hexToRgb(hex);
    const [r, g, b] = rgb.map(c => {
      const srgb = c / 255;
      return srgb <= 0.03928
        ? srgb / 12.92
        : Math.pow((srgb + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check if a color combination meets WCAG AA requirements
 */
export function meetsWCAGAA(hex1: string, hex2: string, largeText = false): boolean {
  const ratio = calculateContrastRatio(hex1, hex2);
  return largeText ? ratio >= 3 : ratio >= 4.5;
}

/**
 * Check if a color combination meets WCAG AAA requirements
 */
export function meetsWCAGAAA(hex1: string, hex2: string, largeText = false): boolean {
  const ratio = calculateContrastRatio(hex1, hex2);
  return largeText ? ratio >= 4.5 : ratio >= 7;
}

/**
 * Convert RGB to hex
 */
export function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => {
    const hex = Math.round(Math.max(0, Math.min(255, x))).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

/**
 * Adjust color brightness
 */
export function adjustBrightness(hex: string, percent: number): string {
  const rgb = hexToRgb(hex);
  const adjusted = rgb.map(c => Math.round(c + (255 - c) * (percent / 100)));
  return rgbToHex(adjusted[0], adjusted[1], adjusted[2]);
}

/**
 * Generate tints and shades for a color
 */
export function generateColorScale(hex: string, steps = 9): string[] {
  const scale: string[] = [];
  const stepSize = 100 / (steps + 1);

  // Generate tints (lighter)
  for (let i = steps - 1; i >= Math.floor(steps / 2); i--) {
    const percent = (steps - 1 - i) * stepSize;
    scale.push(adjustBrightness(hex, percent));
  }

  // Add the base color
  scale.push(hex);

  // Generate shades (darker)
  for (let i = Math.floor(steps / 2) - 1; i >= 0; i--) {
    const percent = -(Math.floor(steps / 2) - i) * stepSize;
    scale.push(adjustBrightness(hex, percent));
  }

  return scale;
}
