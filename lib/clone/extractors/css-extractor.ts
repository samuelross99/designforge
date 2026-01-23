/**
 * DesignForge CSS Extractor
 *
 * Extracts CSS styles, colors, typography, and design tokens from pages.
 *
 * @module designforge/lib/clone/extractors/css-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
} from './base-extractor';

// =============================================================================
// Types
// =============================================================================

export interface ColorPalette {
  primary: string[];
  secondary: string[];
  accent: string[];
  neutral: string[];
  background: string[];
  text: string[];
}

export interface TypographyStyle {
  fontFamily?: string;
  fontSize: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
}

export interface FontDefinition {
  family: string;
  weights: number[];
  source?: 'google' | 'custom' | 'system';
  url?: string;
}

export interface SpacingScale {
  [key: string]: string;
}

export interface CSSVariable {
  name: string;
  value: string;
  category?: string;
}

export interface CSSExtractionResult {
  /** Extracted color palette */
  colors: ColorPalette;
  /** Typography definitions */
  typography: {
    fonts: FontDefinition[];
    headings: Record<string, TypographyStyle>;
    body: TypographyStyle;
  };
  /** CSS variables */
  cssVariables: CSSVariable[];
  /** Spacing scale */
  spacing: SpacingScale;
  /** Border radius values */
  borderRadius: Record<string, string>;
  /** Shadow definitions */
  shadows: Record<string, string>;
  /** Raw computed styles for key elements */
  computedStyles: Record<string, Record<string, string>>;
}

export interface CSSExtractorOptions {
  /** Extract colors */
  extractColors?: boolean;
  /** Extract typography */
  extractTypography?: boolean;
  /** Extract CSS variables */
  extractVariables?: boolean;
  /** Extract spacing */
  extractSpacing?: boolean;
}

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Convert RGB/RGBA to hex.
 */
function rgbToHex(color: string): string | null {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return null;
  const r = parseInt(match[1], 10);
  const g = parseInt(match[2], 10);
  const b = parseInt(match[3], 10);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Normalize color to hex format.
 */
function normalizeColor(color: string): string {
  if (!color || color === 'transparent' || color === 'inherit') {
    return '';
  }
  if (color.startsWith('#')) {
    return color.toLowerCase();
  }
  if (color.startsWith('rgb')) {
    return rgbToHex(color) || color;
  }
  return color;
}

/**
 * Check if color is light.
 */
function isLightColor(hex: string): boolean {
  if (!hex.startsWith('#')) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5;
}

/**
 * Categorize a color based on its properties.
 */
function categorizeColor(
  hex: string,
  context: 'background' | 'text' | 'border' | 'other'
): keyof ColorPalette {
  if (!hex || hex === '') return 'neutral';

  const isLight = isLightColor(hex);

  if (context === 'background') {
    return isLight ? 'background' : 'primary';
  }
  if (context === 'text') {
    return isLight ? 'neutral' : 'text';
  }

  // Analyze hue for accent/secondary
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  // Check for grays
  if (Math.abs(r - g) < 20 && Math.abs(g - b) < 20 && Math.abs(r - b) < 20) {
    return 'neutral';
  }

  // Saturated colors are likely accent/primary
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const saturation = max === 0 ? 0 : (max - min) / max;

  if (saturation > 0.5) {
    return 'accent';
  }

  return 'secondary';
}

// =============================================================================
// CSS Extractor
// =============================================================================

export class CSSExtractor extends BaseExtractor<CSSExtractionResult> {
  private extractOptions: CSSExtractorOptions;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: CSSExtractorOptions }>) {
    super({
      name: 'css',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      extractColors: true,
      extractTypography: true,
      extractVariables: true,
      extractSpacing: true,
      ...config?.extractOptions,
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<CSSExtractionResult> {
    const { client } = context;

    // Extract all CSS data in one evaluate call for efficiency
    const rawData = await client.evaluate(() => {
      const result: {
        colors: Array<{ color: string; context: string }>;
        fonts: Array<{ family: string; weight: string }>;
        headings: Record<string, Record<string, string>>;
        body: Record<string, string>;
        variables: Array<{ name: string; value: string }>;
        spacing: Array<{ key: string; value: string }>;
        borderRadius: Array<{ value: string }>;
        shadows: Array<{ value: string }>;
        computedStyles: Record<string, Record<string, string>>;
      } = {
        colors: [],
        fonts: [],
        headings: {},
        body: {},
        variables: [],
        spacing: [],
        borderRadius: [],
        shadows: [],
        computedStyles: {},
      };

      // Helper to get computed style
      const getComputed = (el: Element) => window.getComputedStyle(el);

      // Extract colors from various elements
      const colorElements = document.querySelectorAll(
        'body, header, nav, main, section, footer, h1, h2, h3, p, a, button, [class*="bg-"], [class*="text-"]'
      );

      const seenColors = new Set<string>();
      colorElements.forEach(el => {
        const computed = getComputed(el);
        const bg = computed.backgroundColor;
        const text = computed.color;
        const border = computed.borderColor;

        if (bg && bg !== 'rgba(0, 0, 0, 0)' && !seenColors.has(bg)) {
          seenColors.add(bg);
          result.colors.push({ color: bg, context: 'background' });
        }
        if (text && !seenColors.has(text)) {
          seenColors.add(text);
          result.colors.push({ color: text, context: 'text' });
        }
        if (border && border !== 'rgba(0, 0, 0, 0)' && !seenColors.has(border)) {
          seenColors.add(border);
          result.colors.push({ color: border, context: 'border' });
        }
      });

      // Extract fonts
      const fontElements = document.querySelectorAll('body, h1, h2, h3, h4, h5, h6, p, span, a');
      const seenFonts = new Set<string>();
      fontElements.forEach(el => {
        const computed = getComputed(el);
        const family = computed.fontFamily;
        const weight = computed.fontWeight;
        const key = `${family}:${weight}`;
        if (!seenFonts.has(key)) {
          seenFonts.add(key);
          result.fonts.push({ family, weight });
        }
      });

      // Extract heading styles
      ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].forEach(tag => {
        const el = document.querySelector(tag);
        if (el) {
          const computed = getComputed(el);
          result.headings[tag] = {
            fontFamily: computed.fontFamily,
            fontSize: computed.fontSize,
            fontWeight: computed.fontWeight,
            lineHeight: computed.lineHeight,
            letterSpacing: computed.letterSpacing,
          };
        }
      });

      // Extract body text style
      const bodyText = document.querySelector('p') || document.body;
      const bodyComputed = getComputed(bodyText);
      result.body = {
        fontFamily: bodyComputed.fontFamily,
        fontSize: bodyComputed.fontSize,
        fontWeight: bodyComputed.fontWeight,
        lineHeight: bodyComputed.lineHeight,
      };

      // Extract CSS variables from :root
      const rootStyles = getComputed(document.documentElement);
      const allProperties = Array.from(document.styleSheets)
        .flatMap(sheet => {
          try {
            return Array.from(sheet.cssRules || []);
          } catch {
            return [];
          }
        })
        .filter(rule => rule instanceof CSSStyleRule && rule.selectorText === ':root')
        .flatMap(rule => {
          const styleRule = rule as CSSStyleRule;
          return Array.from(styleRule.style).filter(prop => prop.startsWith('--'));
        });

      allProperties.forEach(prop => {
        const value = rootStyles.getPropertyValue(prop).trim();
        if (value) {
          result.variables.push({ name: prop, value });
        }
      });

      // Extract spacing from common elements
      const spacingElements = document.querySelectorAll('section, div, article, main');
      const seenSpacing = new Set<string>();
      spacingElements.forEach(el => {
        const computed = getComputed(el);
        ['padding', 'margin', 'gap'].forEach(prop => {
          const value = computed.getPropertyValue(prop);
          if (value && value !== '0px' && !seenSpacing.has(value)) {
            seenSpacing.add(value);
            result.spacing.push({ key: prop, value });
          }
        });
      });

      // Extract border radius
      const borderRadiusElements = document.querySelectorAll('button, [class*="rounded"], img, input');
      const seenRadius = new Set<string>();
      borderRadiusElements.forEach(el => {
        const computed = getComputed(el);
        const radius = computed.borderRadius;
        if (radius && radius !== '0px' && !seenRadius.has(radius)) {
          seenRadius.add(radius);
          result.borderRadius.push({ value: radius });
        }
      });

      // Extract shadows
      const shadowElements = document.querySelectorAll('[class*="shadow"], button, .card, article');
      const seenShadows = new Set<string>();
      shadowElements.forEach(el => {
        const computed = getComputed(el);
        const shadow = computed.boxShadow;
        if (shadow && shadow !== 'none' && !seenShadows.has(shadow)) {
          seenShadows.add(shadow);
          result.shadows.push({ value: shadow });
        }
      });

      // Get computed styles for key elements
      const keySelectors = ['body', 'header', 'nav', 'main', 'footer', 'h1', 'p', 'a', 'button'];
      keySelectors.forEach(selector => {
        const el = document.querySelector(selector);
        if (el) {
          const computed = getComputed(el);
          result.computedStyles[selector] = {
            color: computed.color,
            backgroundColor: computed.backgroundColor,
            fontFamily: computed.fontFamily,
            fontSize: computed.fontSize,
            fontWeight: computed.fontWeight,
            lineHeight: computed.lineHeight,
            padding: computed.padding,
            margin: computed.margin,
          };
        }
      });

      return result;
    });

    // Process colors into palette
    const colors = this.processColors(rawData.colors);

    // Process fonts
    const fonts = this.processFonts(rawData.fonts, warnings);

    // Process headings
    const headings: Record<string, TypographyStyle> = {};
    for (const [tag, style] of Object.entries(rawData.headings)) {
      headings[tag] = {
        fontFamily: this.cleanFontFamily(style.fontFamily),
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
      };
    }

    // Process body
    const body: TypographyStyle = {
      fontFamily: this.cleanFontFamily(rawData.body.fontFamily),
      fontSize: rawData.body.fontSize,
      fontWeight: rawData.body.fontWeight,
      lineHeight: rawData.body.lineHeight,
    };

    // Process CSS variables
    const cssVariables = rawData.variables.map(v => ({
      name: v.name,
      value: v.value,
      category: this.categorizeCSSVariable(v.name),
    }));

    // Process spacing
    const spacing = this.processSpacing(rawData.spacing);

    // Process border radius
    const borderRadius = this.processBorderRadius(rawData.borderRadius);

    // Process shadows
    const shadows = this.processShadows(rawData.shadows);

    return {
      colors,
      typography: { fonts, headings, body },
      cssVariables,
      spacing,
      borderRadius,
      shadows,
      computedStyles: rawData.computedStyles,
    };
  }

  /**
   * Process raw colors into a categorized palette.
   */
  private processColors(
    rawColors: Array<{ color: string; context: string }>
  ): ColorPalette {
    const palette: ColorPalette = {
      primary: [],
      secondary: [],
      accent: [],
      neutral: [],
      background: [],
      text: [],
    };

    const seen = new Set<string>();

    for (const { color, context } of rawColors) {
      const hex = normalizeColor(color);
      if (!hex || seen.has(hex)) continue;
      seen.add(hex);

      const category = categorizeColor(hex, context as any);
      if (palette[category].length < 5) {
        palette[category].push(hex);
      }
    }

    return palette;
  }

  /**
   * Process raw fonts into font definitions.
   */
  private processFonts(
    rawFonts: Array<{ family: string; weight: string }>,
    warnings: string[]
  ): FontDefinition[] {
    const fontMap = new Map<string, Set<number>>();

    for (const { family, weight } of rawFonts) {
      const cleaned = this.cleanFontFamily(family);
      if (!cleaned) continue;

      const primaryFont = cleaned.split(',')[0].trim().replace(/['"]/g, '');
      if (!fontMap.has(primaryFont)) {
        fontMap.set(primaryFont, new Set());
      }
      fontMap.get(primaryFont)!.add(parseInt(weight, 10) || 400);
    }

    const fonts: FontDefinition[] = [];
    for (const [family, weights] of fontMap) {
      const source = this.detectFontSource(family);
      fonts.push({
        family,
        weights: Array.from(weights).sort((a, b) => a - b),
        source,
      });
    }

    return fonts;
  }

  /**
   * Clean font family string.
   */
  private cleanFontFamily(family?: string): string {
    if (!family) return '';
    return family
      .split(',')
      .map(f => f.trim().replace(/['"]/g, ''))
      .filter(f => f.length > 0)
      .join(', ');
  }

  /**
   * Detect font source.
   */
  private detectFontSource(family: string): 'google' | 'custom' | 'system' {
    const systemFonts = [
      'Arial', 'Helvetica', 'Times', 'Times New Roman', 'Georgia',
      'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier', 'Courier New',
      'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI',
      'Roboto', 'sans-serif', 'serif', 'monospace',
    ];

    if (systemFonts.some(sf => family.toLowerCase().includes(sf.toLowerCase()))) {
      return 'system';
    }

    // Common Google Fonts
    const googleFonts = [
      'Inter', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Source Sans',
      'Nunito', 'Raleway', 'Ubuntu', 'Playfair Display', 'Merriweather',
    ];

    if (googleFonts.some(gf => family.toLowerCase().includes(gf.toLowerCase()))) {
      return 'google';
    }

    return 'custom';
  }

  /**
   * Categorize CSS variable by name.
   */
  private categorizeCSSVariable(name: string): string {
    const lower = name.toLowerCase();
    if (lower.includes('color') || lower.includes('bg')) return 'color';
    if (lower.includes('font') || lower.includes('text')) return 'typography';
    if (lower.includes('space') || lower.includes('gap') || lower.includes('padding') || lower.includes('margin')) return 'spacing';
    if (lower.includes('radius') || lower.includes('rounded')) return 'border';
    if (lower.includes('shadow')) return 'shadow';
    return 'other';
  }

  /**
   * Process spacing values into a scale.
   */
  private processSpacing(
    rawSpacing: Array<{ key: string; value: string }>
  ): SpacingScale {
    const scale: SpacingScale = {};
    const values = rawSpacing
      .map(s => s.value)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .sort((a, b) => parseFloat(a) - parseFloat(b));

    values.forEach((value, i) => {
      scale[`space-${i + 1}`] = value;
    });

    return scale;
  }

  /**
   * Process border radius values.
   */
  private processBorderRadius(
    rawRadius: Array<{ value: string }>
  ): Record<string, string> {
    const radius: Record<string, string> = {};
    const values = rawRadius
      .map(r => r.value)
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .sort((a, b) => parseFloat(a) - parseFloat(b));

    const names = ['sm', 'md', 'lg', 'xl', '2xl', 'full'];
    values.forEach((value, i) => {
      const name = names[i] || `radius-${i + 1}`;
      radius[name] = value;
    });

    return radius;
  }

  /**
   * Process shadow values.
   */
  private processShadows(
    rawShadows: Array<{ value: string }>
  ): Record<string, string> {
    const shadows: Record<string, string> = {};
    const values = rawShadows
      .map(s => s.value)
      .filter((v, i, arr) => arr.indexOf(v) === i);

    const names = ['sm', 'md', 'lg', 'xl', '2xl'];
    values.forEach((value, i) => {
      const name = names[i] || `shadow-${i + 1}`;
      shadows[name] = value;
    });

    return shadows;
  }
}

/**
 * Create a CSS extractor with default options.
 */
export function createCSSExtractor(
  options?: CSSExtractorOptions
): CSSExtractor {
  return new CSSExtractor({
    extractOptions: options,
  });
}
