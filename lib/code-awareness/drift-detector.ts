/**
 * DesignForge Design Drift Detector
 *
 * Analyzes computed styles to identify values that don't align with
 * design tokens or Tailwind scales.
 *
 * @module designforge/lib/code-awareness/drift-detector
 */

import {
  DriftFinding,
  DriftCategory,
  DriftSeverity,
  TokenSuggestion,
  DriftSummary,
  CodeContext,
} from '../types/code-awareness';
import { BoundingBox } from '../types/capture';

/**
 * Tailwind spacing scale (in pixels).
 */
const SPACING_SCALE: Record<string, number> = {
  '0': 0,
  'px': 1,
  '0.5': 2,
  '1': 4,
  '1.5': 6,
  '2': 8,
  '2.5': 10,
  '3': 12,
  '3.5': 14,
  '4': 16,
  '5': 20,
  '6': 24,
  '7': 28,
  '8': 32,
  '9': 36,
  '10': 40,
  '11': 44,
  '12': 48,
  '14': 56,
  '16': 64,
  '20': 80,
  '24': 96,
  '28': 112,
  '32': 128,
  '36': 144,
  '40': 160,
  '44': 176,
  '48': 192,
  '52': 208,
  '56': 224,
  '60': 240,
  '64': 256,
  '72': 288,
  '80': 320,
  '96': 384,
};

/**
 * Tailwind font size scale (in rem, converted to px at 16px base).
 */
const FONT_SIZE_SCALE: Record<string, number> = {
  'xs': 12,
  'sm': 14,
  'base': 16,
  'lg': 18,
  'xl': 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
  '6xl': 60,
  '7xl': 72,
  '8xl': 96,
  '9xl': 128,
};

/**
 * Tailwind font weight scale.
 */
const FONT_WEIGHT_SCALE: Record<string, number> = {
  'thin': 100,
  'extralight': 200,
  'light': 300,
  'normal': 400,
  'medium': 500,
  'semibold': 600,
  'bold': 700,
  'extrabold': 800,
  'black': 900,
};

/**
 * Tailwind border radius scale (in pixels).
 */
const BORDER_RADIUS_SCALE: Record<string, number> = {
  'none': 0,
  'sm': 2,
  'DEFAULT': 4,
  'md': 6,
  'lg': 8,
  'xl': 12,
  '2xl': 16,
  '3xl': 24,
  'full': 9999,
};

/**
 * Tailwind opacity scale.
 */
const OPACITY_SCALE: Record<string, number> = {
  '0': 0,
  '5': 5,
  '10': 10,
  '15': 15,
  '20': 20,
  '25': 25,
  '30': 30,
  '35': 35,
  '40': 40,
  '45': 45,
  '50': 50,
  '55': 55,
  '60': 60,
  '65': 65,
  '70': 70,
  '75': 75,
  '80': 80,
  '85': 85,
  '90': 90,
  '95': 95,
  '100': 100,
};

/**
 * Common shadow definitions (approximate pixel values for detection).
 */
const SHADOW_KEYWORDS = ['none', 'sm', 'DEFAULT', 'md', 'lg', 'xl', '2xl', 'inner'];

/**
 * CSS properties that represent spacing.
 */
const SPACING_PROPERTIES = [
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'gap',
  'row-gap',
  'column-gap',
  'top',
  'right',
  'bottom',
  'left',
];

/**
 * CSS properties that represent sizing.
 */
const SIZING_PROPERTIES = [
  'width',
  'height',
  'min-width',
  'min-height',
  'max-width',
  'max-height',
];

/**
 * Configuration for the drift detector.
 */
export interface DriftDetectorConfig {
  /** Custom spacing scale (extends defaults) */
  spacingScale?: Record<string, number>;
  /** Custom font size scale (extends defaults) */
  fontSizeScale?: Record<string, number>;
  /** Custom border radius scale (extends defaults) */
  borderRadiusScale?: Record<string, number>;
  /** Custom opacity scale (extends defaults) */
  opacityScale?: Record<string, number>;
  /** Custom colors to treat as valid (hex values) */
  validColors?: string[];
  /** Tolerance for numeric matching (default: 0.5) */
  tolerance?: number;
  /** Skip values from third-party components */
  skipThirdParty?: boolean;
}

/**
 * Element to analyze for drift.
 */
export interface ElementAnalysis {
  /** CSS selector for the element */
  selector: string;
  /** Computed styles for the element */
  computedStyles: Record<string, string>;
  /** Element bounding box */
  bounds?: BoundingBox;
  /** Code context if available */
  codeContext?: CodeContext;
  /** Whether this is a third-party component */
  isThirdParty?: boolean;
  /** Whether styles came from inline CSS */
  isInlineStyle?: boolean;
}

/**
 * Parse a CSS value to extract numeric value in pixels.
 */
function parsePixelValue(value: string): number | null {
  if (!value || value === 'auto' || value === 'none' || value === 'inherit') {
    return null;
  }

  // Remove whitespace
  const trimmed = value.trim();

  // Direct pixel value
  const pxMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*px$/i);
  if (pxMatch) {
    return parseFloat(pxMatch[1]);
  }

  // Rem value (assume 16px base)
  const remMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*rem$/i);
  if (remMatch) {
    return parseFloat(remMatch[1]) * 16;
  }

  // Em value (assume 16px base for simplicity)
  const emMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*em$/i);
  if (emMatch) {
    return parseFloat(emMatch[1]) * 16;
  }

  // Plain number (assume pixels)
  const numMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)$/);
  if (numMatch) {
    return parseFloat(numMatch[1]);
  }

  return null;
}

/**
 * Parse opacity from CSS value.
 */
function parseOpacity(value: string): number | null {
  const trimmed = value.trim();
  const num = parseFloat(trimmed);
  if (!isNaN(num) && num >= 0 && num <= 1) {
    return Math.round(num * 100);
  }
  return null;
}

/**
 * Find nearest token in a scale.
 */
function findNearestToken(
  value: number,
  scale: Record<string, number>,
  tolerance: number
): { token: string; scaleValue: number; similarity: number } | null {
  let nearest: { token: string; scaleValue: number; similarity: number } | null = null;
  let minDiff = Infinity;

  for (const [token, scaleValue] of Object.entries(scale)) {
    const diff = Math.abs(value - scaleValue);
    if (diff < minDiff) {
      minDiff = diff;
      // Calculate similarity (1 = exact match, 0 = very different)
      const maxVal = Math.max(Math.abs(value), Math.abs(scaleValue), 1);
      const similarity = Math.max(0, 1 - diff / maxVal);
      nearest = { token, scaleValue, similarity };
    }
  }

  // Only return if within tolerance
  if (nearest && minDiff <= tolerance * Math.max(Math.abs(value), 1)) {
    return nearest;
  }

  return nearest;
}

/**
 * Check if a value exactly matches a scale value.
 */
function isExactMatch(value: number, scale: Record<string, number>, tolerance: number): boolean {
  for (const scaleValue of Object.values(scale)) {
    if (Math.abs(value - scaleValue) <= tolerance) {
      return true;
    }
  }
  return false;
}

/**
 * Generate a unique ID for a drift finding.
 */
function generateId(selector: string, property: string, value: string): string {
  const hash = `${selector}:${property}:${value}`
    .split('')
    .reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0);
  return `drift-${Math.abs(hash).toString(16).slice(0, 8)}`;
}

/**
 * Determine severity based on drift distance.
 */
function determineSeverity(similarity: number, hasNearMatch: boolean): DriftSeverity {
  if (similarity >= 0.9) {
    return 'info';
  }
  if (similarity >= 0.6 || hasNearMatch) {
    return 'warning';
  }
  return 'error';
}

/**
 * Create a spacing suggestion.
 */
function createSpacingSuggestion(
  token: string,
  value: number,
  similarity: number,
  prefix: string
): TokenSuggestion {
  return {
    token,
    value: `${value}px`,
    similarity,
    tailwindClass: `${prefix}-${token}`,
  };
}

/**
 * Design Drift Detector class.
 */
export class DriftDetector {
  private spacingScale: Record<string, number>;
  private fontSizeScale: Record<string, number>;
  private borderRadiusScale: Record<string, number>;
  private opacityScale: Record<string, number>;
  private validColors: Set<string>;
  private tolerance: number;
  private skipThirdParty: boolean;

  constructor(config: DriftDetectorConfig = {}) {
    this.spacingScale = { ...SPACING_SCALE, ...config.spacingScale };
    this.fontSizeScale = { ...FONT_SIZE_SCALE, ...config.fontSizeScale };
    this.borderRadiusScale = { ...BORDER_RADIUS_SCALE, ...config.borderRadiusScale };
    this.opacityScale = { ...OPACITY_SCALE, ...config.opacityScale };
    this.validColors = new Set(config.validColors?.map(c => c.toLowerCase()) ?? []);
    this.tolerance = config.tolerance ?? 0.5;
    this.skipThirdParty = config.skipThirdParty ?? true;
  }

  /**
   * Analyze an element for design drift.
   */
  analyzeElement(element: ElementAnalysis): DriftFinding[] {
    if (this.skipThirdParty && element.isThirdParty) {
      return [];
    }

    const findings: DriftFinding[] = [];

    for (const [property, value] of Object.entries(element.computedStyles)) {
      const finding = this.checkProperty(property, value, element);
      if (finding) {
        findings.push(finding);
      }
    }

    return findings;
  }

  /**
   * Analyze multiple elements and produce a summary.
   */
  analyzeElements(
    elements: ElementAnalysis[],
    url: string,
    breakpoint: string
  ): DriftSummary {
    const allFindings: DriftFinding[] = [];

    for (const element of elements) {
      const findings = this.analyzeElement(element);
      allFindings.push(...findings);
    }

    // Calculate summary statistics
    const bySeverity = { info: 0, warning: 0, error: 0 };
    const byCategory: Record<string, number> = {};

    for (const finding of allFindings) {
      bySeverity[finding.severity]++;
      byCategory[finding.category] = (byCategory[finding.category] || 0) + 1;
    }

    return {
      url,
      breakpoint,
      totalFindings: allFindings.length,
      bySeverity,
      byCategory,
      findings: allFindings,
      analyzedAt: new Date().toISOString(),
    };
  }

  /**
   * Check a single CSS property for drift.
   */
  private checkProperty(
    property: string,
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const normalizedProperty = property.toLowerCase();

    // Check spacing
    if (SPACING_PROPERTIES.includes(normalizedProperty)) {
      return this.checkSpacing(normalizedProperty, value, element);
    }

    // Check sizing
    if (SIZING_PROPERTIES.includes(normalizedProperty)) {
      return this.checkSizing(normalizedProperty, value, element);
    }

    // Check font-size
    if (normalizedProperty === 'font-size') {
      return this.checkFontSize(value, element);
    }

    // Check font-weight
    if (normalizedProperty === 'font-weight') {
      return this.checkFontWeight(value, element);
    }

    // Check border-radius
    if (normalizedProperty.startsWith('border') && normalizedProperty.includes('radius')) {
      return this.checkBorderRadius(normalizedProperty, value, element);
    }

    // Check opacity
    if (normalizedProperty === 'opacity') {
      return this.checkOpacity(value, element);
    }

    // Check colors
    if (
      normalizedProperty.includes('color') ||
      normalizedProperty === 'background-color' ||
      normalizedProperty === 'border-color'
    ) {
      return this.checkColor(normalizedProperty, value, element);
    }

    // Check box-shadow
    if (normalizedProperty === 'box-shadow') {
      return this.checkShadow(value, element);
    }

    return null;
  }

  /**
   * Check spacing property for drift.
   */
  private checkSpacing(
    property: string,
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const pixelValue = parsePixelValue(value);
    if (pixelValue === null) {
      return null;
    }

    // Check if it matches the scale
    if (isExactMatch(pixelValue, this.spacingScale, this.tolerance)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(pixelValue, this.spacingScale, this.tolerance * 10);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      const prefix = this.getSpacingPrefix(property);
      suggestions.push(createSpacingSuggestion(nearest.token, nearest.scaleValue, nearest.similarity, prefix));
    }

    const severity = determineSeverity(nearest?.similarity ?? 0, !!nearest);

    return {
      id: generateId(element.selector, property, value),
      category: 'spacing',
      severity,
      cssProperty: property,
      actualValue: value,
      message: `${property}: ${value} is not a standard Tailwind spacing value. ${
        nearest ? `Nearest: ${nearest.scaleValue}px (${nearest.token})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check sizing property for drift.
   */
  private checkSizing(
    property: string,
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    // Allow percentage, auto, and special values
    if (value === 'auto' || value.endsWith('%') || value === 'fit-content' ||
        value === 'min-content' || value === 'max-content') {
      return null;
    }

    const pixelValue = parsePixelValue(value);
    if (pixelValue === null) {
      return null;
    }

    // Check if it matches the spacing scale
    if (isExactMatch(pixelValue, this.spacingScale, this.tolerance)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(pixelValue, this.spacingScale, this.tolerance * 10);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      const prefix = property.startsWith('min-') ? `min-${property.includes('width') ? 'w' : 'h'}` :
                     property.startsWith('max-') ? `max-${property.includes('width') ? 'w' : 'h'}` :
                     property === 'width' ? 'w' : 'h';
      suggestions.push(createSpacingSuggestion(nearest.token, nearest.scaleValue, nearest.similarity, prefix));
    }

    const severity = determineSeverity(nearest?.similarity ?? 0, !!nearest);

    return {
      id: generateId(element.selector, property, value),
      category: 'sizing',
      severity,
      cssProperty: property,
      actualValue: value,
      message: `${property}: ${value} is not a standard Tailwind sizing value. ${
        nearest ? `Nearest: ${nearest.scaleValue}px (${nearest.token})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check font-size for drift.
   */
  private checkFontSize(
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const pixelValue = parsePixelValue(value);
    if (pixelValue === null) {
      return null;
    }

    // Check if it matches the scale
    if (isExactMatch(pixelValue, this.fontSizeScale, this.tolerance)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(pixelValue, this.fontSizeScale, this.tolerance * 5);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      suggestions.push({
        token: nearest.token,
        value: `${nearest.scaleValue}px`,
        similarity: nearest.similarity,
        tailwindClass: `text-${nearest.token}`,
      });
    }

    const severity = determineSeverity(nearest?.similarity ?? 0, !!nearest);

    return {
      id: generateId(element.selector, 'font-size', value),
      category: 'typography',
      severity,
      cssProperty: 'font-size',
      actualValue: value,
      message: `font-size: ${value} is not a standard Tailwind font size. ${
        nearest ? `Nearest: ${nearest.scaleValue}px (text-${nearest.token})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check font-weight for drift.
   */
  private checkFontWeight(
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const numValue = parseInt(value, 10);
    if (isNaN(numValue)) {
      return null;
    }

    // Check if it matches the scale
    if (isExactMatch(numValue, FONT_WEIGHT_SCALE, 0)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(numValue, FONT_WEIGHT_SCALE, 100);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      suggestions.push({
        token: nearest.token,
        value: String(nearest.scaleValue),
        similarity: nearest.similarity,
        tailwindClass: `font-${nearest.token}`,
      });
    }

    return {
      id: generateId(element.selector, 'font-weight', value),
      category: 'typography',
      severity: 'info',
      cssProperty: 'font-weight',
      actualValue: value,
      message: `font-weight: ${value} is not a standard Tailwind font weight. ${
        nearest ? `Nearest: ${nearest.scaleValue} (font-${nearest.token})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check border-radius for drift.
   */
  private checkBorderRadius(
    property: string,
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const pixelValue = parsePixelValue(value);
    if (pixelValue === null) {
      return null;
    }

    // Check if it matches the scale
    if (isExactMatch(pixelValue, this.borderRadiusScale, this.tolerance)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(pixelValue, this.borderRadiusScale, this.tolerance * 5);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      const className = nearest.token === 'DEFAULT' ? 'rounded' : `rounded-${nearest.token}`;
      suggestions.push({
        token: nearest.token,
        value: `${nearest.scaleValue}px`,
        similarity: nearest.similarity,
        tailwindClass: className,
      });
    }

    const severity = determineSeverity(nearest?.similarity ?? 0, !!nearest);

    return {
      id: generateId(element.selector, property, value),
      category: 'radius',
      severity,
      cssProperty: property,
      actualValue: value,
      message: `${property}: ${value} is not a standard Tailwind border radius. ${
        nearest ? `Nearest: ${nearest.scaleValue}px (${nearest.token === 'DEFAULT' ? 'rounded' : `rounded-${nearest.token}`})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check opacity for drift.
   */
  private checkOpacity(
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    const opacityPercent = parseOpacity(value);
    if (opacityPercent === null) {
      return null;
    }

    // Check if it matches the scale
    if (isExactMatch(opacityPercent, this.opacityScale, 0)) {
      return null;
    }

    // Find nearest token
    const nearest = findNearestToken(opacityPercent, this.opacityScale, 5);
    const suggestions: TokenSuggestion[] = [];

    if (nearest) {
      suggestions.push({
        token: nearest.token,
        value: `${nearest.scaleValue / 100}`,
        similarity: nearest.similarity,
        tailwindClass: `opacity-${nearest.token}`,
      });
    }

    return {
      id: generateId(element.selector, 'opacity', value),
      category: 'opacity',
      severity: 'info',
      cssProperty: 'opacity',
      actualValue: value,
      message: `opacity: ${value} is not a standard Tailwind opacity value. ${
        nearest ? `Nearest: ${nearest.scaleValue / 100} (opacity-${nearest.token})` : 'No close match found.'
      }`,
      suggestions,
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check color for drift.
   */
  private checkColor(
    property: string,
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    // Skip transparent, currentColor, inherit, etc.
    const skipValues = ['transparent', 'currentcolor', 'inherit', 'initial', 'unset'];
    if (skipValues.includes(value.toLowerCase())) {
      return null;
    }

    // Skip CSS variables
    if (value.startsWith('var(')) {
      return null;
    }

    // Check if it's in valid colors
    if (this.validColors.has(value.toLowerCase())) {
      return null;
    }

    // For now, flag arbitrary hex/rgb colors that aren't in valid list
    const isArbitraryColor = /^(#[0-9a-f]{3,8}|rgb|rgba|hsl|hsla)\(/i.test(value) ||
                            /^#[0-9a-f]{3,8}$/i.test(value);

    if (!isArbitraryColor) {
      return null;
    }

    return {
      id: generateId(element.selector, property, value),
      category: 'color',
      severity: 'warning',
      cssProperty: property,
      actualValue: value,
      message: `${property}: ${value} appears to be an arbitrary color not from design tokens.`,
      suggestions: [],
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Check box-shadow for drift.
   */
  private checkShadow(
    value: string,
    element: ElementAnalysis
  ): DriftFinding | null {
    // Skip none
    if (value === 'none' || value === 'inherit') {
      return null;
    }

    // Skip CSS variables
    if (value.startsWith('var(')) {
      return null;
    }

    // Simple heuristic: if it looks like a complex custom shadow, flag it
    // This is a basic check - a real implementation would compare against Tailwind's shadow values

    return {
      id: generateId(element.selector, 'box-shadow', value),
      category: 'shadow',
      severity: 'info',
      cssProperty: 'box-shadow',
      actualValue: value,
      message: `box-shadow: "${value.slice(0, 50)}${value.length > 50 ? '...' : ''}" may not be a standard Tailwind shadow.`,
      suggestions: SHADOW_KEYWORDS.filter(k => k !== 'DEFAULT' && k !== 'inner').map(token => ({
        token,
        value: token,
        similarity: 0.5,
        tailwindClass: token === 'DEFAULT' ? 'shadow' : `shadow-${token}`,
      })).slice(0, 3),
      selector: element.selector,
      bounds: element.bounds,
      codeContext: element.codeContext,
      isThirdParty: element.isThirdParty ?? false,
      isInlineStyle: element.isInlineStyle ?? false,
    };
  }

  /**
   * Get the appropriate Tailwind prefix for a spacing property.
   */
  private getSpacingPrefix(property: string): string {
    const prefixMap: Record<string, string> = {
      'padding': 'p',
      'padding-top': 'pt',
      'padding-right': 'pr',
      'padding-bottom': 'pb',
      'padding-left': 'pl',
      'margin': 'm',
      'margin-top': 'mt',
      'margin-right': 'mr',
      'margin-bottom': 'mb',
      'margin-left': 'ml',
      'gap': 'gap',
      'row-gap': 'gap-y',
      'column-gap': 'gap-x',
      'top': 'top',
      'right': 'right',
      'bottom': 'bottom',
      'left': 'left',
    };
    return prefixMap[property] || property;
  }
}

/**
 * Create a DriftDetector instance.
 */
export function createDriftDetector(config?: DriftDetectorConfig): DriftDetector {
  return new DriftDetector(config);
}

/**
 * Default detector instance.
 */
export const defaultDetector = new DriftDetector();

/**
 * Analyze an element for drift using the default detector.
 */
export function detectDrift(element: ElementAnalysis): DriftFinding[] {
  return defaultDetector.analyzeElement(element);
}

/**
 * Analyze multiple elements using the default detector.
 */
export function detectDriftMultiple(
  elements: ElementAnalysis[],
  url: string,
  breakpoint: string
): DriftSummary {
  return defaultDetector.analyzeElements(elements, url, breakpoint);
}
