/**
 * DesignForge Tailwind Generator
 *
 * Generates Tailwind CSS configuration from extracted styles.
 *
 * @module designforge/lib/clone/generators/tailwind-generator
 */

import type { CSSExtractionResult } from '../extractors';
import type { ExtractedBrand } from '../../types/clone';
import type { TailwindExtensions } from '../../types/style-tokens';

// =============================================================================
// Types
// =============================================================================

export interface TailwindConfig {
  /** Theme extensions */
  theme: {
    extend: {
      colors?: Record<string, Record<string, string> | string>;
      fontFamily?: Record<string, string[]>;
      fontSize?: Record<string, [string, { lineHeight?: string; letterSpacing?: string }]>;
      spacing?: Record<string, string>;
      borderRadius?: Record<string, string>;
      boxShadow?: Record<string, string>;
    };
  };
  /** Content paths */
  content: string[];
  /** Plugins */
  plugins: string[];
}

export interface TailwindGeneratorOptions {
  /** Include extended colors */
  includeColors?: boolean;
  /** Include custom fonts */
  includeFonts?: boolean;
  /** Include spacing scale */
  includeSpacing?: boolean;
  /** Include shadows */
  includeShadows?: boolean;
  /** Use CSS variables */
  useCssVariables?: boolean;
}

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Generate color scale from a base color.
 */
function generateColorScale(baseColor: string): Record<string, string> {
  // Simple scale generation - could be enhanced with proper color math
  return {
    '50': adjustLightness(baseColor, 0.95),
    '100': adjustLightness(baseColor, 0.9),
    '200': adjustLightness(baseColor, 0.8),
    '300': adjustLightness(baseColor, 0.7),
    '400': adjustLightness(baseColor, 0.6),
    '500': baseColor,
    '600': adjustLightness(baseColor, 0.4),
    '700': adjustLightness(baseColor, 0.3),
    '800': adjustLightness(baseColor, 0.2),
    '900': adjustLightness(baseColor, 0.1),
    '950': adjustLightness(baseColor, 0.05),
  };
}

/**
 * Adjust lightness of a hex color (simplified).
 */
function adjustLightness(hex: string, factor: number): string {
  if (!hex.startsWith('#')) return hex;

  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  const newR = Math.round(r + (255 - r) * factor);
  const newG = Math.round(g + (255 - g) * factor);
  const newB = Math.round(b + (255 - b) * factor);

  return `#${newR.toString(16).padStart(2, '0')}${newG.toString(16).padStart(2, '0')}${newB.toString(16).padStart(2, '0')}`;
}

// =============================================================================
// Tailwind Generator
// =============================================================================

export class TailwindGenerator {
  private options: Required<TailwindGeneratorOptions>;

  constructor(options?: TailwindGeneratorOptions) {
    this.options = {
      includeColors: true,
      includeFonts: true,
      includeSpacing: true,
      includeShadows: true,
      useCssVariables: true,
      ...options,
    };
  }

  /**
   * Generate Tailwind config from extracted styles.
   */
  generate(
    cssResult?: CSSExtractionResult,
    brand?: ExtractedBrand
  ): TailwindConfig {
    const config: TailwindConfig = {
      theme: {
        extend: {},
      },
      content: [
        './app/**/*.{js,ts,jsx,tsx,mdx}',
        './components/**/*.{js,ts,jsx,tsx,mdx}',
      ],
      plugins: [],
    };

    // Generate colors
    if (this.options.includeColors) {
      config.theme.extend.colors = this.generateColors(brand?.colors, cssResult);
    }

    // Generate fonts
    if (this.options.includeFonts) {
      config.theme.extend.fontFamily = this.generateFonts(
        brand?.typography || cssResult?.typography
      );
      config.theme.extend.fontSize = this.generateFontSizes(cssResult?.typography);
    }

    // Generate spacing
    if (this.options.includeSpacing && cssResult?.spacing) {
      config.theme.extend.spacing = this.generateSpacing(cssResult.spacing);
    }

    // Generate border radius
    if (cssResult?.borderRadius) {
      config.theme.extend.borderRadius = cssResult.borderRadius;
    }

    // Generate shadows
    if (this.options.includeShadows && cssResult?.shadows) {
      config.theme.extend.boxShadow = cssResult.shadows;
    }

    return config;
  }

  /**
   * Generate color configuration.
   */
  private generateColors(
    brandColors?: ExtractedBrand['colors'],
    cssResult?: CSSExtractionResult
  ): Record<string, Record<string, string> | string> {
    const colors: Record<string, Record<string, string> | string> = {};

    const source = brandColors || cssResult?.colors;
    if (!source) return colors;

    // Primary color
    if (source.primary.length > 0) {
      if (this.options.useCssVariables) {
        colors.primary = {
          DEFAULT: 'var(--color-primary)',
          ...Object.fromEntries(
            Object.entries(generateColorScale(source.primary[0])).map(
              ([key, value]) => [key, `var(--color-primary-${key}, ${value})`]
            )
          ),
        };
      } else {
        colors.primary = generateColorScale(source.primary[0]);
      }
    }

    // Secondary color
    if (source.secondary.length > 0) {
      if (this.options.useCssVariables) {
        colors.secondary = {
          DEFAULT: 'var(--color-secondary)',
          ...Object.fromEntries(
            Object.entries(generateColorScale(source.secondary[0])).map(
              ([key, value]) => [key, `var(--color-secondary-${key}, ${value})`]
            )
          ),
        };
      } else {
        colors.secondary = generateColorScale(source.secondary[0]);
      }
    }

    // Accent color
    if (source.accent.length > 0) {
      if (this.options.useCssVariables) {
        colors.accent = {
          DEFAULT: 'var(--color-accent)',
          ...Object.fromEntries(
            Object.entries(generateColorScale(source.accent[0])).map(
              ([key, value]) => [key, `var(--color-accent-${key}, ${value})`]
            )
          ),
        };
      } else {
        colors.accent = generateColorScale(source.accent[0]);
      }
    }

    // Background and foreground
    if (source.background.length > 0) {
      colors.background = this.options.useCssVariables
        ? 'var(--color-background)'
        : source.background[0];
    }

    if (source.text.length > 0) {
      colors.foreground = this.options.useCssVariables
        ? 'var(--color-foreground)'
        : source.text[0];
    }

    return colors;
  }

  /**
   * Generate font family configuration.
   */
  private generateFonts(
    typography?: CSSExtractionResult['typography'] | ExtractedBrand['typography']
  ): Record<string, string[]> {
    const fonts: Record<string, string[]> = {};

    if (!typography?.fonts) return fonts;

    // Group fonts by purpose
    const fontList = typography.fonts;
    let headingFont: string | undefined;
    let bodyFont: string | undefined;

    // Try to identify heading and body fonts from CSS
    if ('headings' in typography && typography.headings) {
      const h1Style = typography.headings['h1'];
      if (h1Style?.fontFamily) {
        headingFont = h1Style.fontFamily.split(',')[0].trim().replace(/['"]/g, '');
      }
    }

    if ('body' in typography && typography.body?.fontFamily) {
      bodyFont = typography.body.fontFamily.split(',')[0].trim().replace(/['"]/g, '');
    }

    // Use first fonts if not identified
    if (!headingFont && fontList.length > 0) {
      headingFont = fontList[0].family;
    }
    if (!bodyFont && fontList.length > 1) {
      bodyFont = fontList[1].family;
    } else if (!bodyFont && fontList.length > 0) {
      bodyFont = fontList[0].family;
    }

    if (headingFont) {
      fonts.heading = [headingFont, 'system-ui', 'sans-serif'];
    }

    if (bodyFont) {
      fonts.body = [bodyFont, 'system-ui', 'sans-serif'];
      fonts.sans = [bodyFont, 'system-ui', 'sans-serif'];
    }

    return fonts;
  }

  /**
   * Generate font size configuration.
   */
  private generateFontSizes(
    typography?: CSSExtractionResult['typography']
  ): Record<string, [string, { lineHeight?: string; letterSpacing?: string }]> {
    const sizes: Record<string, [string, { lineHeight?: string; letterSpacing?: string }]> = {};

    if (!typography?.headings) return sizes;

    // Map heading styles
    for (const [tag, style] of Object.entries(typography.headings)) {
      sizes[tag] = [
        style.fontSize,
        {
          lineHeight: style.lineHeight,
          letterSpacing: style.letterSpacing,
        },
      ];
    }

    // Add body size
    if (typography.body) {
      sizes.body = [
        typography.body.fontSize,
        {
          lineHeight: typography.body.lineHeight,
        },
      ];
    }

    return sizes;
  }

  /**
   * Generate spacing configuration.
   */
  private generateSpacing(
    spacing: Record<string, string>
  ): Record<string, string> {
    // Tailwind uses a numeric scale, so we'll create custom names
    const result: Record<string, string> = {};

    for (const [key, value] of Object.entries(spacing)) {
      // Use the key as-is if it's reasonable
      const cleanKey = key.replace(/\s+/g, '-').toLowerCase();
      result[cleanKey] = value;
    }

    return result;
  }

  /**
   * Generate the Tailwind config file content.
   */
  generateConfigFile(
    cssResult?: CSSExtractionResult,
    brand?: ExtractedBrand,
    styleExtensions?: TailwindExtensions
  ): string {
    const config = this.generate(cssResult, brand);

    // Merge style token extensions
    if (styleExtensions) {
      this.mergeExtensions(config.theme.extend, styleExtensions);
    }

    return `import type { Config } from 'tailwindcss';

const config: Config = {
  content: ${JSON.stringify(config.content, null, 2).replace(/\n/g, '\n  ')},
  theme: {
    extend: ${JSON.stringify(config.theme.extend, null, 6).replace(/\n/g, '\n    ')},
  },
  plugins: [${config.plugins.join(', ')}],
};

export default config;
`;
  }

  /**
   * Merge style token extensions into config.
   */
  private mergeExtensions(
    extend: TailwindConfig['theme']['extend'],
    styleExtensions: TailwindExtensions
  ): void {
    // Merge font sizes
    if (styleExtensions.fontSize) {
      extend.fontSize = {
        ...extend.fontSize,
        ...styleExtensions.fontSize,
      };
    }

    // Merge spacing
    if (styleExtensions.spacing) {
      extend.spacing = {
        ...extend.spacing,
        ...styleExtensions.spacing,
      };
    }
  }

  /**
   * Generate CSS variables from brand/styles.
   */
  generateCssVariables(
    cssResult?: CSSExtractionResult,
    brand?: ExtractedBrand
  ): string {
    const lines: string[] = [':root {'];

    const colors = brand?.colors || cssResult?.colors;
    if (colors) {
      // Primary
      if (colors.primary.length > 0) {
        lines.push(`  --color-primary: ${colors.primary[0]};`);
        const scale = generateColorScale(colors.primary[0]);
        for (const [key, value] of Object.entries(scale)) {
          lines.push(`  --color-primary-${key}: ${value};`);
        }
      }

      // Secondary
      if (colors.secondary.length > 0) {
        lines.push(`  --color-secondary: ${colors.secondary[0]};`);
        const scale = generateColorScale(colors.secondary[0]);
        for (const [key, value] of Object.entries(scale)) {
          lines.push(`  --color-secondary-${key}: ${value};`);
        }
      }

      // Accent
      if (colors.accent.length > 0) {
        lines.push(`  --color-accent: ${colors.accent[0]};`);
        const scale = generateColorScale(colors.accent[0]);
        for (const [key, value] of Object.entries(scale)) {
          lines.push(`  --color-accent-${key}: ${value};`);
        }
      }

      // Background and foreground
      if (colors.background.length > 0) {
        lines.push(`  --color-background: ${colors.background[0]};`);
      }
      if (colors.text.length > 0) {
        lines.push(`  --color-foreground: ${colors.text[0]};`);
      }
    }

    // Add original CSS variables
    const cssVars = brand?.cssVariables || {};
    for (const [name, value] of Object.entries(cssVars)) {
      if (!name.startsWith('--')) continue;
      lines.push(`  ${name}: ${value};`);
    }

    lines.push('}');
    return lines.join('\n');
  }
}

/**
 * Create a Tailwind generator.
 */
export function createTailwindGenerator(
  options?: TailwindGeneratorOptions
): TailwindGenerator {
  return new TailwindGenerator(options);
}
