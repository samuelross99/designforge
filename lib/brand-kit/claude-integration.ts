/**
 * Claude Code Integration for Brand Kit
 *
 * This module provides wrapper functions that expose the Huemint API
 * to Claude Code for intelligent color, gradient, and effect suggestions
 * during the design workflow phases.
 */

import {
  generatePalettes,
  meetsWCAGAA,
  meetsWCAGAAA,
  hexToRgb,
  type GeneratePaletteOptions,
} from './huemint-client';
import type { BrandKit, BrandKitColor } from '../types/brand-kit';

/**
 * Design workflow phases where brand kit updates can occur
 */
export type DesignPhase =
  | 'initial'
  | 'design_recommendations'
  | 'enhanced_recommendations'
  | 'designer'
  | 'review';

/**
 * Context for color suggestions
 */
export interface SuggestionContext {
  /** The current brand kit (if any) */
  brandKit?: BrandKit;
  /** Locked colors that should not change */
  lockedColors?: string[];
  /** The design phase we're in */
  phase: DesignPhase;
  /** What the colors will be used for */
  purpose?: string;
  /** Specific requirements or constraints */
  constraints?: string[];
  /** Accessibility requirements */
  accessibility?: 'AA' | 'AAA' | 'none';
}

/**
 * Color suggestion result
 */
export interface ColorSuggestion {
  hex: string;
  name: string;
  role: string;
  reasoning: string;
  wcagContrast?: {
    againstWhite: number;
    againstBlack: number;
    meetsAA: boolean;
    meetsAAA: boolean;
  };
}

/**
 * Gradient suggestion result
 */
export interface GradientSuggestion {
  colors: string[];
  angle: number;
  type: 'linear' | 'radial';
  css: string;
  reasoning: string;
}

/**
 * Effect suggestion result (shadows, overlays, etc.)
 */
export interface EffectSuggestion {
  type: 'shadow' | 'overlay' | 'border' | 'glow';
  css: string;
  reasoning: string;
}

/**
 * Palette update suggestion
 */
export interface PaletteUpdateSuggestion {
  current: BrandKitColor[];
  proposed: BrandKitColor[];
  changes: Array<{
    colorName: string;
    action: 'update' | 'add' | 'remove';
    reason: string;
  }>;
  reasoning: string;
}

/**
 * Suggest colors for a specific purpose using the brand kit context
 *
 * @example
 * ```typescript
 * const suggestions = await suggestColors({
 *   brandKit: currentBrandKit,
 *   phase: 'design_recommendations',
 *   purpose: 'error state indicator',
 *   accessibility: 'AA',
 * });
 * ```
 */
export async function suggestColors(
  context: SuggestionContext,
  options: {
    numSuggestions?: number;
    colorRole?: string;
    temperature?: number;
  } = {}
): Promise<ColorSuggestion[]> {
  const {
    numSuggestions = 3,
    colorRole = 'accent',
    temperature = 1.2,
  } = options;

  // Build locked colors from brand kit
  const lockedColors: string[] = [];
  if (context.brandKit?.colors) {
    // Lock primary and secondary colors by default
    const primaryColor = context.brandKit.colors.find(c => c.role === 'primary');
    const secondaryColor = context.brandKit.colors.find(c => c.role === 'secondary');

    if (primaryColor) lockedColors.push(primaryColor.hex);
    if (secondaryColor) lockedColors.push(secondaryColor.hex);
  }

  // Add any explicitly locked colors
  if (context.lockedColors) {
    lockedColors.push(...context.lockedColors);
  }

  // Generate palettes using Huemint
  const generateOptions: GeneratePaletteOptions = {
    mode: 'transformer',
    numColors: Math.max(lockedColors.length + 1, 5),
    temperature,
    numResults: numSuggestions * 2, // Generate extra to filter
    lockedColors: lockedColors.length > 0
      ? [...lockedColors, ...Array(Math.max(0, 5 - lockedColors.length)).fill('-')]
      : undefined,
  };

  // Adjust for accessibility requirements
  if (context.accessibility && context.accessibility !== 'none') {
    generateOptions.adjacency = createAccessibleAdjacency(5);
  }

  const palettes = await generatePalettes(generateOptions);

  // Extract unique new colors from generated palettes
  const newColors = new Set<string>();
  for (const palette of palettes) {
    for (const color of palette.colors) {
      if (!lockedColors.includes(color)) {
        newColors.add(color);
      }
    }
  }

  // Filter and score colors based on context
  const suggestions: ColorSuggestion[] = [];
  const colorArray = Array.from(newColors);

  for (const hex of colorArray.slice(0, numSuggestions * 2)) {
    const contrast = calculateContrastInfo(hex);

    // Check accessibility requirements
    if (context.accessibility === 'AA' && !contrast.meetsAA) continue;
    if (context.accessibility === 'AAA' && !contrast.meetsAAA) continue;

    suggestions.push({
      hex,
      name: generateColorName(hex, colorRole),
      role: colorRole,
      reasoning: generateColorReasoning(hex, context, colorRole),
      wcagContrast: contrast,
    });

    if (suggestions.length >= numSuggestions) break;
  }

  return suggestions;
}

/**
 * Suggest a gradient based on brand kit colors
 */
export async function suggestGradient(
  context: SuggestionContext,
  options: {
    numColors?: number;
    type?: 'linear' | 'radial';
    angle?: number;
  } = {}
): Promise<GradientSuggestion[]> {
  const {
    numColors = 3,
    type = 'linear',
    angle = 135,
  } = options;

  // Use brand kit colors as base if available
  const baseColors: string[] = [];
  if (context.brandKit?.colors) {
    const primary = context.brandKit.colors.find(c => c.role === 'primary');
    const secondary = context.brandKit.colors.find(c => c.role === 'secondary');
    const accent = context.brandKit.colors.find(c => c.role === 'accent');

    if (primary) baseColors.push(primary.hex);
    if (secondary) baseColors.push(secondary.hex);
    if (accent) baseColors.push(accent.hex);
  }

  // Generate complementary gradient colors
  const generateOptions: GeneratePaletteOptions = {
    mode: 'transformer',
    numColors: Math.max(numColors, 3),
    temperature: 1.0, // Lower temperature for more cohesive gradients
    numResults: 5,
    lockedColors: baseColors.length > 0
      ? [baseColors[0], ...Array(numColors - 1).fill('-')]
      : undefined,
  };

  const palettes = await generatePalettes(generateOptions);

  const suggestions: GradientSuggestion[] = [];

  for (const palette of palettes.slice(0, 3)) {
    const gradientColors = palette.colors.slice(0, numColors);
    const css = type === 'linear'
      ? `linear-gradient(${angle}deg, ${gradientColors.join(', ')})`
      : `radial-gradient(circle, ${gradientColors.join(', ')})`;

    suggestions.push({
      colors: gradientColors,
      angle,
      type,
      css,
      reasoning: `A ${gradientColors.length}-color ${type} gradient${context.brandKit ? ' based on your brand palette' : ''}. The colors transition smoothly for ${context.purpose || 'visual interest'}.`,
    });
  }

  return suggestions;
}

/**
 * Suggest effects (shadows, overlays) based on brand colors
 */
export async function suggestEffects(
  context: SuggestionContext,
  effectType: 'shadow' | 'overlay' | 'border' | 'glow'
): Promise<EffectSuggestion[]> {
  const suggestions: EffectSuggestion[] = [];

  // Get brand colors
  const primaryColor = context.brandKit?.colors.find(c => c.role === 'primary')?.hex || '#3B82F6';
  const rgb = hexToRgb(primaryColor);

  switch (effectType) {
    case 'shadow':
      suggestions.push(
        {
          type: 'shadow',
          css: `0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)`,
          reasoning: 'Subtle elevation shadow for cards and buttons',
        },
        {
          type: 'shadow',
          css: `0 10px 15px -3px rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.2)`,
          reasoning: 'Brand-tinted shadow for emphasis on interactive elements',
        },
        {
          type: 'shadow',
          css: `0 25px 50px -12px rgba(0, 0, 0, 0.25)`,
          reasoning: 'Deep shadow for modals and floating elements',
        }
      );
      break;

    case 'overlay':
      suggestions.push(
        {
          type: 'overlay',
          css: `linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.5))`,
          reasoning: 'Dark overlay for text on images',
        },
        {
          type: 'overlay',
          css: `linear-gradient(135deg, rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.8), transparent)`,
          reasoning: 'Brand-colored gradient overlay for hero sections',
        }
      );
      break;

    case 'border':
      suggestions.push(
        {
          type: 'border',
          css: `1px solid rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.2)`,
          reasoning: 'Subtle brand-tinted border for cards',
        },
        {
          type: 'border',
          css: `2px solid ${primaryColor}`,
          reasoning: 'Solid brand border for focus states and emphasis',
        }
      );
      break;

    case 'glow':
      suggestions.push(
        {
          type: 'glow',
          css: `0 0 20px rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.3)`,
          reasoning: 'Subtle brand glow for hover states',
        },
        {
          type: 'glow',
          css: `0 0 40px rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.5), 0 0 80px rgba(${rgb?.r || 0}, ${rgb?.g || 0}, ${rgb?.b || 0}, 0.3)`,
          reasoning: 'Intense brand glow for CTAs and hero elements',
        }
      );
      break;
  }

  return suggestions;
}

/**
 * Suggest updates to an existing brand kit palette
 * Used during review and enhanced recommendation phases
 */
export async function suggestPaletteUpdate(
  context: SuggestionContext & { brandKit: BrandKit }
): Promise<PaletteUpdateSuggestion> {
  const currentColors = context.brandKit.colors;

  // Generate complementary palettes based on existing brand colors
  const lockedPrimary = currentColors.find(c => c.role === 'primary')?.hex;
  const lockedSecondary = currentColors.find(c => c.role === 'secondary')?.hex;

  const palettes = await generatePalettes({
    mode: 'transformer',
    numColors: Math.max(currentColors.length, 5),
    temperature: 0.8, // Lower temperature to stay close to brand
    numResults: 3,
    lockedColors: lockedPrimary && lockedSecondary
      ? [lockedPrimary, lockedSecondary, '-', '-', '-']
      : undefined,
  });

  if (palettes.length === 0) {
    return {
      current: currentColors,
      proposed: currentColors,
      changes: [],
      reasoning: 'No changes suggested - current palette is well-balanced.',
    };
  }

  const bestPalette = palettes[0];
  const changes: PaletteUpdateSuggestion['changes'] = [];
  const proposed: BrandKitColor[] = [...currentColors];

  // Analyze which colors could be improved
  for (let i = 0; i < bestPalette.colors.length && i < currentColors.length; i++) {
    const currentColor = currentColors[i];
    const suggestedColor = bestPalette.colors[i];

    // Skip if color is locked (primary/secondary)
    if (currentColor.role === 'primary' || currentColor.role === 'secondary') {
      continue;
    }

    // Check if there's a significant difference
    const distance = colorDistance(currentColor.hex, suggestedColor);
    if (distance > 50) {
      changes.push({
        colorName: currentColor.name,
        action: 'update',
        reason: `Suggested ${suggestedColor} for better harmony with your primary colors`,
      });
      proposed[i] = {
        ...currentColor,
        hex: suggestedColor,
      };
    }
  }

  return {
    current: currentColors,
    proposed,
    changes,
    reasoning: changes.length > 0
      ? `Found ${changes.length} color(s) that could be improved for better palette harmony while maintaining your brand identity.`
      : 'Your current palette is well-balanced. No changes needed.',
  };
}

// Helper functions

function calculateContrastInfo(hex: string) {
  const rgb = hexToRgb(hex);
  if (!rgb) {
    return { againstWhite: 0, againstBlack: 0, meetsAA: false, meetsAAA: false };
  }

  const againstWhite = getContrastRatio(hex, '#FFFFFF');
  const againstBlack = getContrastRatio(hex, '#000000');

  return {
    againstWhite,
    againstBlack,
    meetsAA: meetsWCAGAA(hex, '#FFFFFF') || meetsWCAGAA(hex, '#000000'),
    meetsAAA: meetsWCAGAAA(hex, '#FFFFFF') || meetsWCAGAAA(hex, '#000000'),
  };
}

function getContrastRatio(hex1: string, hex2: string): number {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  if (!rgb1 || !rgb2) return 1;

  const l1 = getLuminance(rgb1);
  const l2 = getLuminance(rgb2);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
}

function getLuminance(rgb: { r: number; g: number; b: number }): number {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function colorDistance(hex1: string, hex2: string): number {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  if (!rgb1 || !rgb2) return 0;

  return Math.sqrt(
    Math.pow(rgb1.r - rgb2.r, 2) +
    Math.pow(rgb1.g - rgb2.g, 2) +
    Math.pow(rgb1.b - rgb2.b, 2)
  );
}

function createAccessibleAdjacency(size: number): number[][] {
  const matrix: number[][] = [];
  for (let i = 0; i < size; i++) {
    matrix[i] = [];
    for (let j = 0; j < size; j++) {
      if (j > i) {
        // High contrast between background (0) and text colors (1, 2)
        if (i === 0 && (j === 1 || j === 2)) {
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

function generateColorName(hex: string, role: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return `${role} color`;

  // Simple hue-based naming
  const { r, g, b } = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  let hue = 0;
  if (max !== min) {
    if (max === r) hue = ((g - b) / (max - min)) * 60;
    else if (max === g) hue = (2 + (b - r) / (max - min)) * 60;
    else hue = (4 + (r - g) / (max - min)) * 60;
  }
  if (hue < 0) hue += 360;

  const lightness = (max + min) / 2 / 255;

  let colorFamily = 'Gray';
  if (max - min > 20) {
    if (hue < 15 || hue >= 345) colorFamily = 'Red';
    else if (hue < 45) colorFamily = 'Orange';
    else if (hue < 75) colorFamily = 'Yellow';
    else if (hue < 165) colorFamily = 'Green';
    else if (hue < 195) colorFamily = 'Cyan';
    else if (hue < 255) colorFamily = 'Blue';
    else if (hue < 285) colorFamily = 'Purple';
    else colorFamily = 'Pink';
  }

  const prefix = lightness > 0.7 ? 'Light ' : lightness < 0.3 ? 'Dark ' : '';
  return `${prefix}${colorFamily} ${role.charAt(0).toUpperCase() + role.slice(1)}`;
}

function generateColorReasoning(hex: string, context: SuggestionContext, role: string): string {
  const contrast = calculateContrastInfo(hex);
  const parts: string[] = [];

  if (context.brandKit) {
    parts.push('Complements your existing brand colors');
  }

  if (context.accessibility && contrast.meetsAA) {
    parts.push('meets WCAG AA accessibility standards');
  }

  if (context.purpose) {
    parts.push(`suitable for ${context.purpose}`);
  }

  parts.push(`works well as a ${role} color`);

  return parts.join(', ') + '.';
}

export default {
  suggestColors,
  suggestGradient,
  suggestEffects,
  suggestPaletteUpdate,
};
