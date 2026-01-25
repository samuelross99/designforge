/**
 * DesignForge Style Token Mapper
 *
 * Maps extracted CSS values to Tailwind utilities and custom classes.
 * Enables pixel-perfect cloning by intelligently handling non-standard values.
 *
 * @module designforge/lib/clone/generators/style-token-mapper
 */

import type { CSSExtractionResult, TypographyStyle } from '../extractors';
import type {
  StyleTokens,
  TypographyTokens,
  SectionTokens,
  ElementStyleToken,
  CustomCSSClass,
  TailwindExtensions,
  StyleTokenMapperOptions,
  FALLBACK_TYPOGRAPHY,
  FALLBACK_SECTIONS,
} from '../../types/style-tokens';

// =============================================================================
// Tailwind Standard Values
// =============================================================================

/**
 * Standard Tailwind font size scale (px values).
 */
const TAILWIND_FONT_SIZES: Record<number, string> = {
  12: 'text-xs',
  14: 'text-sm',
  16: 'text-base',
  18: 'text-lg',
  20: 'text-xl',
  24: 'text-2xl',
  30: 'text-3xl',
  36: 'text-4xl',
  48: 'text-5xl',
  60: 'text-6xl',
  72: 'text-7xl',
  96: 'text-8xl',
  128: 'text-9xl',
};

/**
 * Standard Tailwind font weights.
 */
const TAILWIND_FONT_WEIGHTS: Record<string, string> = {
  '100': 'font-thin',
  '200': 'font-extralight',
  '300': 'font-light',
  '400': 'font-normal',
  '500': 'font-medium',
  '600': 'font-semibold',
  '700': 'font-bold',
  '800': 'font-extrabold',
  '900': 'font-black',
};

/**
 * Standard Tailwind line heights.
 */
const TAILWIND_LINE_HEIGHTS: Record<string, string> = {
  '1': 'leading-none',
  '1.25': 'leading-tight',
  '1.375': 'leading-snug',
  '1.5': 'leading-normal',
  '1.625': 'leading-relaxed',
  '2': 'leading-loose',
};

/**
 * Standard Tailwind letter spacing.
 */
const TAILWIND_LETTER_SPACING: Record<string, string> = {
  '-0.05em': 'tracking-tighter',
  '-0.025em': 'tracking-tight',
  '0': 'tracking-normal',
  '0.025em': 'tracking-wide',
  '0.05em': 'tracking-wider',
  '0.1em': 'tracking-widest',
};

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Parse a CSS value to pixels.
 */
function parsePixels(value: string): number | null {
  if (!value) return null;
  const match = value.match(/^([\d.]+)(px)?$/);
  if (match) {
    return parseFloat(match[1]);
  }
  return null;
}

/**
 * Parse a line-height value to a ratio.
 */
function parseLineHeight(lineHeight: string, fontSize?: string): number | null {
  if (!lineHeight) return null;

  // Already a ratio
  const ratioMatch = lineHeight.match(/^([\d.]+)$/);
  if (ratioMatch) {
    return parseFloat(ratioMatch[1]);
  }

  // Pixel value - convert to ratio if we have font size
  const pxValue = parsePixels(lineHeight);
  if (pxValue !== null && fontSize) {
    const fontPx = parsePixels(fontSize);
    if (fontPx !== null && fontPx > 0) {
      return pxValue / fontPx;
    }
  }

  return null;
}

/**
 * Find the closest Tailwind font size class.
 */
function findClosestFontSize(
  px: number,
  threshold: number
): { className: string; exact: boolean } | null {
  const sizes = Object.keys(TAILWIND_FONT_SIZES).map(Number).sort((a, b) => a - b);

  // Find exact match
  if (TAILWIND_FONT_SIZES[px]) {
    return { className: TAILWIND_FONT_SIZES[px], exact: true };
  }

  // Find closest within threshold
  let closest: number | null = null;
  let closestDiff = Infinity;

  for (const size of sizes) {
    const diff = Math.abs(size - px);
    if (diff < closestDiff && diff <= threshold) {
      closest = size;
      closestDiff = diff;
    }
  }

  if (closest !== null) {
    return { className: TAILWIND_FONT_SIZES[closest], exact: false };
  }

  return null;
}

/**
 * Find the closest Tailwind line-height class.
 */
function findClosestLineHeight(ratio: number): string | null {
  const values = Object.keys(TAILWIND_LINE_HEIGHTS).map(Number);
  let closest: string | null = null;
  let closestDiff = Infinity;

  for (const value of values) {
    const diff = Math.abs(value - ratio);
    if (diff < closestDiff && diff <= 0.15) {
      closest = String(value);
      closestDiff = diff;
    }
  }

  return closest ? TAILWIND_LINE_HEIGHTS[closest] : null;
}

/**
 * Generate a safe CSS class name from a value.
 */
function generateClassName(prefix: string, value: string): string {
  // Remove px, convert to kebab-case
  const clean = value
    .replace(/px$/, '')
    .replace(/[^a-zA-Z0-9]/g, '-')
    .toLowerCase();
  return `${prefix}-${clean}`;
}

// =============================================================================
// StyleTokenMapper
// =============================================================================

export class StyleTokenMapper {
  private options: Required<StyleTokenMapperOptions>;
  private customClassCounter = 0;

  constructor(options?: StyleTokenMapperOptions) {
    this.options = {
      preferCustomClasses: true,
      matchThreshold: 4,
      includeRawValues: true,
      generateResponsiveVariants: true,
      cssVarPrefix: 'site',
      ...options,
    };
  }

  /**
   * Map extracted CSS to style tokens.
   */
  mapToTokens(cssResult: CSSExtractionResult): StyleTokens {
    const customClasses: CustomCSSClass[] = [];
    const tailwindExtensions: TailwindExtensions = {
      fontSize: {},
      spacing: {},
    };

    // Map typography tokens
    const typography = this.mapTypography(cssResult, customClasses, tailwindExtensions);

    // Map section tokens (using computed styles)
    const sections = this.mapSections(cssResult, customClasses);

    return {
      typography,
      sections,
      customClasses,
      tailwindExtensions,
    };
  }

  /**
   * Map typography styles to tokens.
   */
  private mapTypography(
    cssResult: CSSExtractionResult,
    customClasses: CustomCSSClass[],
    tailwindExtensions: TailwindExtensions
  ): TypographyTokens {
    const { headings, body } = cssResult.typography;

    const typography: TypographyTokens = {
      h1: this.mapElementStyle('h1', headings.h1, customClasses, tailwindExtensions),
      h2: this.mapElementStyle('h2', headings.h2, customClasses, tailwindExtensions),
      h3: this.mapElementStyle('h3', headings.h3, customClasses, tailwindExtensions),
      h4: this.mapElementStyle('h4', headings.h4, customClasses, tailwindExtensions),
      h5: this.mapElementStyle('h5', headings.h5, customClasses, tailwindExtensions),
      h6: this.mapElementStyle('h6', headings.h6, customClasses, tailwindExtensions),
      body: this.mapElementStyle('body', body, customClasses, tailwindExtensions),
    };

    return typography;
  }

  /**
   * Map a single element's style to a token.
   */
  private mapElementStyle(
    element: string,
    style: TypographyStyle | undefined,
    customClasses: CustomCSSClass[],
    tailwindExtensions: TailwindExtensions
  ): ElementStyleToken {
    if (!style) {
      // Return a minimal fallback
      return { className: '' };
    }

    const classes: string[] = [];
    const cssProps: string[] = [];
    let needsCustomClass = false;

    // Font size
    if (style.fontSize) {
      const fontSizeResult = this.mapFontSize(style.fontSize, element, tailwindExtensions);
      if (fontSizeResult.className) {
        classes.push(fontSizeResult.className);
      }
      if (fontSizeResult.needsCustom) {
        needsCustomClass = true;
        cssProps.push(`font-size: ${style.fontSize}`);
      }
    }

    // Font weight
    if (style.fontWeight) {
      const weightClass = TAILWIND_FONT_WEIGHTS[style.fontWeight];
      if (weightClass) {
        classes.push(weightClass);
      } else {
        needsCustomClass = true;
        cssProps.push(`font-weight: ${style.fontWeight}`);
      }
    }

    // Line height
    if (style.lineHeight) {
      const lineHeightResult = this.mapLineHeight(style.lineHeight, style.fontSize);
      if (lineHeightResult.className) {
        classes.push(lineHeightResult.className);
      }
      if (lineHeightResult.needsCustom) {
        needsCustomClass = true;
        cssProps.push(`line-height: ${style.lineHeight}`);
      }
    }

    // Letter spacing
    if (style.letterSpacing && style.letterSpacing !== 'normal') {
      const trackingClass = TAILWIND_LETTER_SPACING[style.letterSpacing];
      if (trackingClass) {
        classes.push(trackingClass);
      } else if (style.letterSpacing !== '0px') {
        needsCustomClass = true;
        cssProps.push(`letter-spacing: ${style.letterSpacing}`);
      }
    }

    // Font family - add if not a common system font
    if (style.fontFamily && this.isCustomFont(style.fontFamily)) {
      // Use CSS variable for font family
      const fontVar = element === 'body' ? 'var(--font-body)' : 'var(--font-heading)';
      classes.push(element === 'body' ? 'font-body' : 'font-heading');
    }

    // Create custom class if needed
    if (needsCustomClass && cssProps.length > 0 && this.options.preferCustomClasses) {
      const customClassName = `text-${element}`;
      customClasses.push({
        name: customClassName,
        css: cssProps.join(';\n  ') + ';',
        category: 'typography',
      });
      classes.push(customClassName);
    }

    const token: ElementStyleToken = {
      className: classes.join(' '),
    };

    if (this.options.includeRawValues) {
      token.raw = {
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        fontFamily: style.fontFamily,
      };
    }

    return token;
  }

  /**
   * Map font size to Tailwind class or custom.
   */
  private mapFontSize(
    fontSize: string,
    element: string,
    tailwindExtensions: TailwindExtensions
  ): { className: string; needsCustom: boolean } {
    const px = parsePixels(fontSize);
    if (px === null) {
      return { className: '', needsCustom: false };
    }

    // For pixel-perfect cloning, only use Tailwind classes for EXACT matches
    // Close matches (within threshold) aren't good enough for visual accuracy
    const exactMatch = findClosestFontSize(px, 0);
    if (exactMatch?.exact) {
      return { className: exactMatch.className, needsCustom: false };
    }

    // Create a custom font size name based on the element
    const customName = element;

    // Add to Tailwind extensions
    if (tailwindExtensions.fontSize) {
      tailwindExtensions.fontSize[customName] = [
        fontSize,
        { lineHeight: '1.2' }, // Default line height for headings
      ];
    }

    return { className: `text-${customName}`, needsCustom: true };
  }

  /**
   * Map line height to Tailwind class or custom.
   */
  private mapLineHeight(
    lineHeight: string,
    fontSize?: string
  ): { className: string; needsCustom: boolean } {
    const ratio = parseLineHeight(lineHeight, fontSize);
    if (ratio === null) {
      return { className: '', needsCustom: false };
    }

    const match = findClosestLineHeight(ratio);
    if (match) {
      return { className: match, needsCustom: false };
    }

    return { className: '', needsCustom: true };
  }

  /**
   * Check if a font family is a custom (non-system) font.
   */
  private isCustomFont(fontFamily: string): boolean {
    const systemFonts = [
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'Roboto',
      'Helvetica',
      'Arial',
      'sans-serif',
      'serif',
      'monospace',
    ];

    const firstFont = fontFamily.split(',')[0].trim().replace(/['"]/g, '').toLowerCase();
    return !systemFonts.some(sf => firstFont.includes(sf.toLowerCase()));
  }

  /**
   * Map section styles to tokens.
   */
  private mapSections(
    cssResult: CSSExtractionResult,
    customClasses: CustomCSSClass[]
  ): SectionTokens {
    // Use computed styles to extract section-level styling
    const sections: SectionTokens = {};

    // Extract hero section styles from computed styles
    const headerStyles = cssResult.computedStyles['header'];
    const mainStyles = cssResult.computedStyles['main'];

    // Default section tokens with extracted spacing if available
    const defaultPadding = this.extractSpacingClasses(cssResult.spacing);

    sections.hero = {
      container: 'container-page',
      padding: defaultPadding || 'py-20 md:py-32',
      background: 'bg-primary-600',
    };

    sections.features = {
      container: 'container-page',
      padding: 'py-16 md:py-24',
      background: '',
      gap: 'gap-8',
    };

    sections.cta = {
      container: 'container-page',
      padding: 'py-16 md:py-24',
      background: 'bg-primary-600',
    };

    sections.testimonials = {
      container: 'container-page',
      padding: 'py-16 md:py-24',
      background: 'bg-gray-50',
      gap: 'gap-8',
    };

    sections.stats = {
      container: 'container-page',
      padding: 'py-16',
      background: 'bg-gray-50',
      gap: 'gap-8',
    };

    sections.content = {
      container: 'container-page',
      padding: 'py-16',
      background: '',
    };

    return sections;
  }

  /**
   * Extract spacing classes from the spacing scale.
   */
  private extractSpacingClasses(spacing: Record<string, string>): string | null {
    // Look for common section padding values
    const values = Object.values(spacing);

    // Find the largest padding value for hero sections
    let maxPadding = 0;
    for (const value of values) {
      const px = parsePixels(value);
      if (px !== null && px > maxPadding && px <= 200) {
        maxPadding = px;
      }
    }

    if (maxPadding >= 80) {
      // Large padding - likely hero
      return `py-${Math.round(maxPadding / 4)} md:py-${Math.round(maxPadding / 4) + 8}`;
    }

    return null;
  }
}

/**
 * Create a StyleTokenMapper instance.
 */
export function createStyleTokenMapper(
  options?: StyleTokenMapperOptions
): StyleTokenMapper {
  return new StyleTokenMapper(options);
}
