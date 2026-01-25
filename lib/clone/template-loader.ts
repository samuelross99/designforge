/**
 * DesignForge Template Loader
 *
 * Handles copying the Next.js template and injecting extracted content.
 * Supports smart template selection based on site analysis.
 *
 * @module designforge/lib/clone/template-loader
 */

import { join, dirname } from 'path';
import { mkdir, readFile, writeFile, readdir, stat, copyFile } from 'fs/promises';
import { existsSync } from 'fs';
import type { ExtractedBrand, AssetManifest, ExtractedNavigation } from '../types/clone';
import type { SiteExtractionResult } from './extractors';
import type {
  SiteAnalysis,
  TemplateFeature,
  TemplateSelectionResult,
  FeatureCompositionResult,
} from '../types/template';
import type { StyleTokens, CustomCSSClass } from '../types/style-tokens';
import { SiteTypeAnalyzer, createSiteTypeAnalyzer } from './site-type-analyzer';
import { TemplateSelector, createTemplateSelector } from './template-selector';
import { FeatureComposer, createFeatureComposer } from './generators/feature-composer';
import { PageContentBuilder } from './generators/page-content-builder';
import { AssetPathResolver } from './generators/asset-path-resolver';
import { StyleTokenMapper, createStyleTokenMapper } from './generators/style-token-mapper';
import { TailwindGenerator, createTailwindGenerator } from './generators/tailwind-generator';
import type { PageContent, FooterSection } from '../types/section-content';

// =============================================================================
// Types
// =============================================================================

export interface TemplateConfig {
  /** Project name */
  projectName: string;
  /** Output directory */
  outputDir: string;
  /** Site extraction result */
  siteExtraction: SiteExtractionResult;
  /** Extracted brand */
  brand?: ExtractedBrand;
  /** Asset manifest */
  assetManifest?: AssetManifest;
  /** Source URL */
  sourceUrl: string;
  /** Enable smart template selection */
  enableSmartSelection?: boolean;
  /** Features to explicitly include */
  includeFeatures?: TemplateFeature[];
  /** Features to explicitly exclude */
  excludeFeatures?: TemplateFeature[];
  /** Only include required features (skip recommended/optional) */
  requiredFeaturesOnly?: boolean;
  /** Pre-computed site analysis (skip AI analysis if provided) */
  siteAnalysis?: SiteAnalysis;
  /** Enable verbose logging */
  verbose?: boolean;
}

export interface TemplateVariables {
  PROJECT_NAME: string;
  SITE_NAME: string;
  SITE_DESCRIPTION: string;
  SOURCE_URL: string;
  GENERATED_DATE: string;

  // Colors
  PRIMARY_COLOR: string;
  PRIMARY_50: string;
  PRIMARY_100: string;
  PRIMARY_200: string;
  PRIMARY_300: string;
  PRIMARY_400: string;
  PRIMARY_500: string;
  PRIMARY_600: string;
  PRIMARY_700: string;
  PRIMARY_800: string;
  PRIMARY_900: string;
  PRIMARY_950: string;

  SECONDARY_COLOR: string;
  SECONDARY_50: string;
  SECONDARY_100: string;
  SECONDARY_200: string;
  SECONDARY_300: string;
  SECONDARY_400: string;
  SECONDARY_500: string;
  SECONDARY_600: string;
  SECONDARY_700: string;
  SECONDARY_800: string;
  SECONDARY_900: string;
  SECONDARY_950: string;

  ACCENT_COLOR: string;
  ACCENT_50: string;
  ACCENT_100: string;
  ACCENT_200: string;
  ACCENT_300: string;
  ACCENT_400: string;
  ACCENT_500: string;
  ACCENT_600: string;
  ACCENT_700: string;
  ACCENT_800: string;
  ACCENT_900: string;
  ACCENT_950: string;

  BACKGROUND_COLOR: string;
  FOREGROUND_COLOR: string;

  // Typography
  FONT_HEADING: string;
  FONT_BODY: string;

  // Dynamic content
  CUSTOM_CSS_VARIABLES: string;
  CUSTOM_STYLES: string;
  CUSTOM_TYPOGRAPHY_CLASSES: string;
  EXTEND_THEME: string;
  METADATA_EXTENSIONS: string;
  FONT_LINKS: string;
  FONT_IMPORTS: string;
  FONT_VARIABLE_CLASSES: string;
  BRAND_SECTION: string;
  PAGE_IMPORTS: string;
  PAGE_CONTENT: string;
  ADDITIONAL_EXPORTS: string;

  // Navigation
  NAV_ITEMS: string;
  CTA_TEXT: string;
  CTA_HREF: string;
  MOBILE_BG: string;
  IS_STICKY: string;
  LOGO_CONFIG: string;
  CTA_CONFIG: string;
  MOBILE_CONFIG: string;
  FOOTER_CONFIG: string;
}

export interface TemplateLoaderResult {
  outputDir: string;
  filesCreated: number;
  totalSizeBytes: number;
  /** Site analysis result (if smart selection was enabled) */
  siteAnalysis?: SiteAnalysis;
  /** Template selection result (if smart selection was enabled) */
  templateSelection?: TemplateSelectionResult;
  /** Feature composition result (if features were composed) */
  featureComposition?: FeatureCompositionResult;
}

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Generate a color scale from a base color.
 * Simple luminance-based scaling.
 */
function generateColorScale(baseColor: string): Record<string, string> {
  // If we have a hex color, generate a simple scale
  if (baseColor.startsWith('#')) {
    const hex = baseColor.slice(1);
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);

    // Generate scale by adjusting lightness
    const scale: Record<string, string> = {};
    const factors = {
      '50': 0.95,
      '100': 0.9,
      '200': 0.8,
      '300': 0.7,
      '400': 0.6,
      '500': 0.5,
      '600': 0.4,
      '700': 0.3,
      '800': 0.2,
      '900': 0.1,
      '950': 0.05,
    };

    for (const [key, factor] of Object.entries(factors)) {
      // Blend towards white for light values, towards black for dark values
      if (factor > 0.5) {
        const blend = (factor - 0.5) * 2;
        const nr = Math.round(r + (255 - r) * blend);
        const ng = Math.round(g + (255 - g) * blend);
        const nb = Math.round(b + (255 - b) * blend);
        scale[key] = `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
      } else {
        const blend = (0.5 - factor) * 2;
        const nr = Math.round(r * (1 - blend));
        const ng = Math.round(g * (1 - blend));
        const nb = Math.round(b * (1 - blend));
        scale[key] = `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
      }
    }

    return scale;
  }

  // Return neutral grays if we can't parse the color
  return {
    '50': '#fafafa',
    '100': '#f4f4f5',
    '200': '#e4e4e7',
    '300': '#d4d4d8',
    '400': '#a1a1aa',
    '500': '#71717a',
    '600': '#52525b',
    '700': '#3f3f46',
    '800': '#27272a',
    '900': '#18181b',
    '950': '#09090b',
  };
}

// =============================================================================
// Template Loader
// =============================================================================

export class TemplateLoader {
  private templateDir: string;
  private config: TemplateConfig;
  private filesCreated: number = 0;
  private totalSizeBytes: number = 0;

  // Smart selection components
  private analyzer: SiteTypeAnalyzer;
  private selector: TemplateSelector;
  private composer: FeatureComposer;

  // Style token components
  private styleTokenMapper: StyleTokenMapper;
  private tailwindGenerator: TailwindGenerator;
  private cachedStyleTokens?: StyleTokens;

  constructor(config: TemplateConfig) {
    this.config = config;
    // Template is in project root /templates/nextjs-clone
    this.templateDir = join(process.cwd(), 'templates', 'nextjs-clone');

    // Initialize smart selection components
    this.analyzer = createSiteTypeAnalyzer({ verbose: config.verbose });
    this.selector = createTemplateSelector();
    this.composer = createFeatureComposer({ verbose: config.verbose });

    // Initialize style token components
    this.styleTokenMapper = createStyleTokenMapper({
      preferCustomClasses: true,
      includeRawValues: config.verbose,
    });
    this.tailwindGenerator = createTailwindGenerator();
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(message: string): void {
    if (this.config.verbose) {
      console.log(`[TemplateLoader] ${message}`);
    }
  }

  /**
   * Build style tokens from CSS extraction data.
   */
  private buildStyleTokens(): StyleTokens | undefined {
    const cssResult = this.config.siteExtraction.combinedCSS;
    if (!cssResult) {
      this.log('No CSS extraction data available for style tokens');
      return undefined;
    }

    try {
      this.cachedStyleTokens = this.styleTokenMapper.mapToTokens(cssResult);
      this.log(`Built style tokens with ${this.cachedStyleTokens.customClasses.length} custom classes`);
      return this.cachedStyleTokens;
    } catch (error) {
      this.log(`Failed to build style tokens: ${error}`);
      return undefined;
    }
  }

  /**
   * Build next/font imports for extracted fonts.
   */
  private buildFontImports(): { imports: string; variableClasses: string } {
    const fonts = this.config.siteExtraction.combinedCSS?.typography?.fonts || [];
    const cssTypography = this.config.siteExtraction.combinedCSS?.typography;

    if (fonts.length === 0) {
      return { imports: '', variableClasses: '' };
    }

    const imports: string[] = [];
    const variableClasses: string[] = [];

    // Get heading and body font families from CSS extraction
    const headingFontFamily = cssTypography?.headings?.h1?.fontFamily;
    const bodyFontFamily = cssTypography?.body?.fontFamily;

    const headingFontName = headingFontFamily
      ? headingFontFamily.split(',')[0].trim().replace(/['"]/g, '')
      : fonts[0]?.family;
    const bodyFontName = bodyFontFamily
      ? bodyFontFamily.split(',')[0].trim().replace(/['"]/g, '')
      : (fonts[1]?.family || headingFontName);

    // Find and process heading font
    const headingFont = fonts.find(f => f.family === headingFontName);
    if (headingFont && this.isGoogleFont(headingFont.family)) {
      const importName = this.fontToImportName(headingFont.family);
      const varName = this.fontToVarName(headingFont.family);

      // Use extracted weights or sensible defaults for headings
      const weights = headingFont.weights.length > 0
        ? headingFont.weights.map(w => String(w))
        : ['400', '700'];

      imports.push(`import { ${importName} } from 'next/font/google';`);
      imports.push('');
      imports.push(`const ${varName} = ${importName}({`);
      imports.push(`  subsets: ['latin'],`);
      imports.push(`  weight: [${weights.map(w => `'${w}'`).join(', ')}],`);
      imports.push(`  variable: '--font-heading',`);
      imports.push(`  display: 'swap',`);
      imports.push(`});`);

      variableClasses.push(`\${${varName}.variable}`);
    }

    // Find and process body font (if different from heading)
    const bodyFont = fonts.find(f => f.family === bodyFontName);
    if (bodyFont && bodyFont.family !== headingFontName && this.isGoogleFont(bodyFont.family)) {
      const importName = this.fontToImportName(bodyFont.family);
      const varName = this.fontToVarName(bodyFont.family);

      // Use extracted weights or sensible defaults for body text
      const weights = bodyFont.weights.length > 0
        ? bodyFont.weights.map(w => String(w))
        : ['300', '400', '500'];

      imports.push('');
      imports.push(`import { ${importName} } from 'next/font/google';`);
      imports.push('');
      imports.push(`const ${varName} = ${importName}({`);
      imports.push(`  subsets: ['latin'],`);
      imports.push(`  weight: [${weights.map(w => `'${w}'`).join(', ')}],`);
      imports.push(`  variable: '--font-body',`);
      imports.push(`  display: 'swap',`);
      imports.push(`});`);

      variableClasses.push(`\${${varName}.variable}`);
    }

    // If no Google fonts were processed, return empty
    if (variableClasses.length === 0) {
      return { imports: '', variableClasses: '' };
    }

    return {
      imports: imports.join('\n'),
      variableClasses: variableClasses.join(' '),
    };
  }

  /**
   * Check if a font family is a known Google Font.
   */
  private isGoogleFont(family: string): boolean {
    const googleFonts = [
      // Popular sans-serif fonts
      'Inter', 'Open Sans', 'Lato', 'Montserrat', 'Poppins',
      'Source Sans Pro', 'Source Sans 3', 'Nunito', 'Raleway', 'Ubuntu',
      'Roboto', 'Oswald', 'Quicksand', 'Work Sans', 'Fira Sans',
      'PT Sans', 'Karla', 'Josefin Sans', 'Barlow', 'DM Sans',
      'Manrope', 'Plus Jakarta Sans', 'Space Grotesk', 'Sora', 'Outfit',
      'Lexend', 'Mulish', 'Nunito Sans', 'Rubik', 'Cabin',
      // Popular serif fonts
      'Playfair Display', 'Merriweather', 'Libre Baskerville',
      'Crimson Text', 'Lora', 'PT Serif', 'Roboto Slab', 'Source Serif Pro',
      'EB Garamond', 'Bitter', 'Noto Serif', 'Spectral', 'Cormorant',
      // Display fonts
      'Bebas Neue', 'Archivo Black', 'Anton', 'Righteous',
    ];

    // Normalize comparison: lowercase and remove non-alphanumeric
    const normalizedFamily = family.toLowerCase().replace(/[^a-z0-9]/g, '');
    return googleFonts.some(gf =>
      gf.toLowerCase().replace(/[^a-z0-9]/g, '') === normalizedFamily
    );
  }

  /**
   * Convert font family name to a valid JS variable name.
   */
  private fontToVarName(fontFamily: string): string {
    return fontFamily
      .replace(/[^a-zA-Z0-9]/g, '')
      .replace(/^(\d)/, '_$1')
      .toLowerCase();
  }

  /**
   * Convert font family name to next/font/google import name.
   */
  private fontToImportName(fontFamily: string): string {
    // Common Google Fonts import names
    const mappings: Record<string, string> = {
      'Inter': 'Inter',
      'Open Sans': 'Open_Sans',
      'Lato': 'Lato',
      'Montserrat': 'Montserrat',
      'Poppins': 'Poppins',
      'Source Sans Pro': 'Source_Sans_3',
      'Source Sans 3': 'Source_Sans_3',
      'Nunito': 'Nunito',
      'Raleway': 'Raleway',
      'Ubuntu': 'Ubuntu',
      'Playfair Display': 'Playfair_Display',
      'Merriweather': 'Merriweather',
      'Roboto': 'Roboto',
      'Roboto Slab': 'Roboto_Slab',
      'Work Sans': 'Work_Sans',
      'DM Sans': 'DM_Sans',
      'Space Grotesk': 'Space_Grotesk',
      'Outfit': 'Outfit',
      'Plus Jakarta Sans': 'Plus_Jakarta_Sans',
    };

    return mappings[fontFamily] || fontFamily.replace(/\s+/g, '_');
  }

  /**
   * Build custom typography CSS from style tokens.
   */
  private buildCustomTypographyCSS(styleTokens?: StyleTokens): string {
    if (!styleTokens?.customClasses || styleTokens.customClasses.length === 0) {
      return '/* No custom typography classes generated */';
    }

    const lines: string[] = [];

    // Group by category
    const typography = styleTokens.customClasses.filter(c => c.category === 'typography');
    const other = styleTokens.customClasses.filter(c => c.category !== 'typography');

    if (typography.length > 0) {
      lines.push('@layer components {');
      for (const cls of typography) {
        lines.push(`  .${cls.name} {`);
        lines.push(`    ${cls.css}`);
        lines.push('  }');
        lines.push('');
      }
      lines.push('}');
    }

    if (other.length > 0) {
      lines.push('');
      lines.push('/* Other custom classes */');
      for (const cls of other) {
        lines.push(`.${cls.name} {`);
        lines.push(`  ${cls.css}`);
        lines.push('}');
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /**
   * Build Tailwind theme extensions from style tokens.
   * This generates fontSize, spacing, etc. for custom values.
   */
  private buildThemeExtensions(styleTokens?: StyleTokens): string {
    if (!styleTokens?.tailwindExtensions) {
      return '';
    }

    const { fontSize, spacing } = styleTokens.tailwindExtensions;
    const parts: string[] = [];

    // Add custom font sizes
    if (fontSize && Object.keys(fontSize).length > 0) {
      const fontSizeEntries = Object.entries(fontSize)
        .map(([name, config]) => {
          if (Array.isArray(config)) {
            const [size, options] = config;
            const lineHeight = options?.lineHeight || '1.2';
            return `        ${name}: ['${size}', { lineHeight: '${lineHeight}' }],`;
          }
          return `        ${name}: '${config}',`;
        })
        .join('\n');
      parts.push(`      fontSize: {\n${fontSizeEntries}\n      },`);
    }

    // Add custom spacing
    if (spacing && Object.keys(spacing).length > 0) {
      const spacingEntries = Object.entries(spacing)
        .map(([name, value]) => `        ${name}: '${value}',`)
        .join('\n');
      parts.push(`      spacing: {\n${spacingEntries}\n      },`);
    }

    return parts.join('\n');
  }

  /**
   * Analyze site and select template features.
   * This can be called separately before load() if you want to inspect the analysis.
   */
  async analyzeAndSelectTemplate(): Promise<{
    analysis: SiteAnalysis;
    selection: TemplateSelectionResult;
  }> {
    this.log('Starting site analysis for smart template selection...');

    // Use pre-computed analysis if provided
    let analysis: SiteAnalysis;
    if (this.config.siteAnalysis) {
      this.log('Using pre-computed site analysis');
      analysis = this.config.siteAnalysis;
    } else {
      // Run AI analysis
      const analyzerResult = await this.analyzer.analyze({
        siteExtraction: this.config.siteExtraction,
        sourceUrl: this.config.sourceUrl,
      });

      if (analyzerResult.success && analyzerResult.analysis) {
        analysis = analyzerResult.analysis;
        this.log(`Site classified as: ${analysis.siteType} (confidence: ${(analysis.confidence * 100).toFixed(1)}%)`);
      } else {
        // Fall back to heuristic analysis
        this.log('AI analysis failed, using heuristic fallback');
        analysis = this.analyzer.analyzeWithHeuristics({
          siteExtraction: this.config.siteExtraction,
          sourceUrl: this.config.sourceUrl,
        });
      }
    }

    // Select features based on analysis
    const selection = this.selector.select({
      analysis,
      includeFeatures: this.config.includeFeatures,
      excludeFeatures: this.config.excludeFeatures,
      requiredOnly: this.config.requiredFeaturesOnly,
    });

    this.log(`Selected features: ${selection.features.join(', ') || 'none'}`);

    return { analysis, selection };
  }

  /**
   * Load template and create project with injected content.
   */
  async load(): Promise<TemplateLoaderResult> {
    // Ensure output directory exists
    await mkdir(this.config.outputDir, { recursive: true });

    // Build template variables
    const variables = this.buildVariables();

    // Copy and process template files
    await this.copyDirectory(this.templateDir, this.config.outputDir, variables);

    // Copy assets if available
    if (this.config.assetManifest) {
      await this.copyAssets();
    }

    // Smart template selection and feature composition
    let siteAnalysis: SiteAnalysis | undefined;
    let templateSelection: TemplateSelectionResult | undefined;
    let featureComposition: FeatureCompositionResult | undefined;

    if (this.config.enableSmartSelection) {
      const { analysis, selection } = await this.analyzeAndSelectTemplate();
      siteAnalysis = analysis;
      templateSelection = selection;

      // Compose selected features into the output
      if (selection.features.length > 0) {
        this.log(`Composing ${selection.features.length} features into template...`);

        featureComposition = await this.composer.compose({
          outputDir: this.config.outputDir,
          features: selection.features,
          variables: this.buildFeatureVariables(),
          conflictStrategy: 'skip', // Don't overwrite existing files
        });

        // Update counts
        this.filesCreated += featureComposition.filesCreated;
        this.totalSizeBytes += featureComposition.totalSizeBytes;

        this.log(`Feature composition complete: ${featureComposition.filesCreated} files created`);

        // Log any warnings
        if (featureComposition.warnings && featureComposition.warnings.length > 0) {
          for (const warning of featureComposition.warnings) {
            this.log(`Warning: ${warning}`);
          }
        }
      }
    }

    return {
      outputDir: this.config.outputDir,
      filesCreated: this.filesCreated,
      totalSizeBytes: this.totalSizeBytes,
      siteAnalysis,
      templateSelection,
      featureComposition,
    };
  }

  /**
   * Build variables for feature template substitution.
   */
  private buildFeatureVariables(): Record<string, string> {
    const { siteExtraction, brand, projectName, sourceUrl } = this.config;
    const navigation = siteExtraction.navigation;

    return {
      PROJECT_NAME: projectName,
      SITE_NAME: siteExtraction.siteName || projectName,
      SOURCE_URL: sourceUrl,
      PRIMARY_COLOR: brand?.colors?.primary?.[0] || '#6366f1',
      SECONDARY_COLOR: brand?.colors?.secondary?.[0] || '#64748b',
      // Navigation
      NAV_ITEMS: navigation?.mainNav ? JSON.stringify(navigation.mainNav, null, 2) : '[]',
      CTA_TEXT: navigation?.ctaButtons?.[0]?.label || '',
      CTA_HREF: navigation?.ctaButtons?.[0]?.href || '/contact',
      MOBILE_BG: navigation?.mobileConfig?.backgroundColor || '',
      IS_STICKY: String(navigation?.isSticky ?? true),
    };
  }

  /**
   * Build template variables from extraction data.
   */
  private buildVariables(): TemplateVariables {
    const { siteExtraction, brand, projectName, sourceUrl } = this.config;

    // Get primary color and generate scale
    const primaryColor = brand?.colors?.primary?.[0] || '#6366f1';
    const primaryScale = generateColorScale(primaryColor);

    // Get secondary color and generate scale
    const secondaryColor = brand?.colors?.secondary?.[0] || '#64748b';
    const secondaryScale = generateColorScale(secondaryColor);

    // Get accent color and generate scale
    const accentColor = brand?.colors?.accent?.[0] || '#f59e0b';
    const accentScale = generateColorScale(accentColor);

    // Background and foreground
    const backgroundColor = brand?.colors?.background?.[0] || '#ffffff';
    const foregroundColor = brand?.colors?.text?.[0] || '#1a1a1a';

    // Typography - prefer CSS extraction data over brand data
    const cssTypography = siteExtraction.combinedCSS?.typography;
    const fonts = cssTypography?.fonts || brand?.typography?.fonts || [];

    // Find heading font from CSS h1 style or font list
    const h1FontFamily = cssTypography?.headings?.h1?.fontFamily;
    const headingFont = h1FontFamily
      ? h1FontFamily.split(',')[0].trim().replace(/['"]/g, '')
      : fonts.find(f =>
          f.family.toLowerCase().includes('heading') ||
          f.source !== 'system'
        )?.family || 'system-ui';

    // Find body font from CSS body style or fallback to heading
    const bodyFontFamily = cssTypography?.body?.fontFamily;
    const bodyFont = bodyFontFamily
      ? bodyFontFamily.split(',')[0].trim().replace(/['"]/g, '')
      : fonts.find(f => !f.family.toLowerCase().includes('heading'))?.family || headingFont;

    // Cache style tokens early for use in placeholders
    this.buildStyleTokens();

    // Site info
    const siteName = siteExtraction.siteName || projectName;
    const siteDescription = siteExtraction.pages[0]?.metadata?.data?.seo?.description || '';

    // Build custom CSS variables from brand
    const customCssVars: string[] = [];
    if (brand?.cssVariables) {
      for (const [name, value] of Object.entries(brand.cssVariables)) {
        if (!name.includes('color') && !name.includes('font')) {
          customCssVars.push(`  ${name}: ${value};`);
        }
      }
    }

    // Build font links (legacy <link> approach, kept for fallback)
    const fontLinks: string[] = [];
    if (brand?.typography?.fonts) {
      const googleFonts = brand.typography.fonts.filter(f => f.source === 'google');
      if (googleFonts.length > 0) {
        const families = googleFonts.map(f => {
          const weights = f.weights.join(';');
          return `family=${encodeURIComponent(f.family)}:wght@${weights}`;
        }).join('&');
        fontLinks.push(`<link rel="preconnect" href="https://fonts.googleapis.com" />`);
        fontLinks.push(`<link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />`);
        fontLinks.push(`<link href="https://fonts.googleapis.com/css2?${families}&display=swap" rel="stylesheet" />`);
      }
    }

    // Build next/font imports
    const fontConfig = this.buildFontImports();

    // Build brand section for README
    const brandSection = this.buildBrandSection();

    return {
      PROJECT_NAME: projectName,
      SITE_NAME: siteName,
      SITE_DESCRIPTION: siteDescription,
      SOURCE_URL: sourceUrl,
      GENERATED_DATE: new Date().toISOString().split('T')[0],

      PRIMARY_COLOR: primaryColor,
      PRIMARY_50: primaryScale['50'],
      PRIMARY_100: primaryScale['100'],
      PRIMARY_200: primaryScale['200'],
      PRIMARY_300: primaryScale['300'],
      PRIMARY_400: primaryScale['400'],
      PRIMARY_500: primaryScale['500'],
      PRIMARY_600: primaryScale['600'],
      PRIMARY_700: primaryScale['700'],
      PRIMARY_800: primaryScale['800'],
      PRIMARY_900: primaryScale['900'],
      PRIMARY_950: primaryScale['950'],

      SECONDARY_COLOR: secondaryColor,
      SECONDARY_50: secondaryScale['50'],
      SECONDARY_100: secondaryScale['100'],
      SECONDARY_200: secondaryScale['200'],
      SECONDARY_300: secondaryScale['300'],
      SECONDARY_400: secondaryScale['400'],
      SECONDARY_500: secondaryScale['500'],
      SECONDARY_600: secondaryScale['600'],
      SECONDARY_700: secondaryScale['700'],
      SECONDARY_800: secondaryScale['800'],
      SECONDARY_900: secondaryScale['900'],
      SECONDARY_950: secondaryScale['950'],

      ACCENT_COLOR: accentColor,
      ACCENT_50: accentScale['50'],
      ACCENT_100: accentScale['100'],
      ACCENT_200: accentScale['200'],
      ACCENT_300: accentScale['300'],
      ACCENT_400: accentScale['400'],
      ACCENT_500: accentScale['500'],
      ACCENT_600: accentScale['600'],
      ACCENT_700: accentScale['700'],
      ACCENT_800: accentScale['800'],
      ACCENT_900: accentScale['900'],
      ACCENT_950: accentScale['950'],

      BACKGROUND_COLOR: backgroundColor,
      FOREGROUND_COLOR: foregroundColor,

      FONT_HEADING: headingFont,
      FONT_BODY: bodyFont,

      CUSTOM_CSS_VARIABLES: customCssVars.join('\n'),
      CUSTOM_STYLES: '',
      CUSTOM_TYPOGRAPHY_CLASSES: this.buildCustomTypographyCSS(this.cachedStyleTokens),
      EXTEND_THEME: this.buildThemeExtensions(this.cachedStyleTokens),
      METADATA_EXTENSIONS: '',
      FONT_LINKS: fontLinks.join('\n        '),
      FONT_IMPORTS: fontConfig.imports,
      FONT_VARIABLE_CLASSES: fontConfig.variableClasses,
      BRAND_SECTION: brandSection,
      PAGE_IMPORTS: '',
      PAGE_CONTENT: this.buildPageContent(),
      ADDITIONAL_EXPORTS: '',

      // Navigation
      NAV_ITEMS: this.buildNavItemsJson(),
      CTA_TEXT: this.getCTAText(),
      CTA_HREF: this.getCTAHref(),
      MOBILE_BG: this.getMobileBg(),
      IS_STICKY: String(this.getIsSticky()),
      LOGO_CONFIG: this.buildLogoConfig(),
      CTA_CONFIG: this.buildCTAConfig(),
      MOBILE_CONFIG: this.buildMobileConfig(),
      FOOTER_CONFIG: this.buildFooterConfig(),
    };
  }

  /**
   * Build navigation items JSON for templates.
   */
  private buildNavItemsJson(): string {
    const navigation = this.config.siteExtraction.navigation;
    if (!navigation?.mainNav || navigation.mainNav.length === 0) {
      return '[]';
    }
    return JSON.stringify(navigation.mainNav, null, 2);
  }

  /**
   * Get CTA text from navigation.
   */
  private getCTAText(): string {
    const navigation = this.config.siteExtraction.navigation;
    return navigation?.ctaButtons?.[0]?.label || '';
  }

  /**
   * Get CTA href from navigation.
   */
  private getCTAHref(): string {
    const navigation = this.config.siteExtraction.navigation;
    return navigation?.ctaButtons?.[0]?.href || '/contact';
  }

  /**
   * Get mobile menu background color.
   */
  private getMobileBg(): string {
    const navigation = this.config.siteExtraction.navigation;
    return navigation?.mobileConfig?.backgroundColor || '';
  }

  /**
   * Get whether header is sticky.
   */
  private getIsSticky(): boolean {
    const navigation = this.config.siteExtraction.navigation;
    return navigation?.isSticky ?? true;
  }

  /**
   * Build logo config JSON for site-config.
   */
  private buildLogoConfig(): string {
    const navigation = this.config.siteExtraction.navigation;
    const logo = navigation?.logo;

    if (!logo) {
      // Use site name as fallback
      const siteName = this.config.siteExtraction.siteName || this.config.projectName;
      return JSON.stringify({ text: siteName, href: '/' }, null, 2);
    }

    return JSON.stringify({
      src: logo.src,
      alt: logo.alt,
      text: logo.text,
      href: logo.href || '/',
    }, null, 2);
  }

  /**
   * Build CTA config JSON for site-config.
   */
  private buildCTAConfig(): string {
    const navigation = this.config.siteExtraction.navigation;
    const cta = navigation?.ctaButtons?.[0];

    if (!cta) {
      return 'undefined';
    }

    return JSON.stringify({
      text: cta.label,
      href: cta.href,
    }, null, 2);
  }

  /**
   * Build mobile config JSON for site-config.
   */
  private buildMobileConfig(): string {
    const navigation = this.config.siteExtraction.navigation;
    const mobileConfig = navigation?.mobileConfig;

    if (!mobileConfig || (!mobileConfig.backgroundColor && !mobileConfig.textColor)) {
      return 'undefined';
    }

    return JSON.stringify({
      backgroundColor: mobileConfig.backgroundColor,
      textColor: mobileConfig.textColor,
    }, null, 2);
  }

  /**
   * Build brand section for README.
   */
  private buildBrandSection(): string {
    const { brand } = this.config;
    if (!brand) return 'No brand data extracted.';

    const sections: string[] = [];

    if (brand.colors.primary.length > 0) {
      sections.push(`### Colors\n- Primary: ${brand.colors.primary.join(', ')}`);
      if (brand.colors.secondary.length > 0) {
        sections.push(`- Secondary: ${brand.colors.secondary.join(', ')}`);
      }
      if (brand.colors.accent.length > 0) {
        sections.push(`- Accent: ${brand.colors.accent.join(', ')}`);
      }
    }

    if (brand.typography.fonts.length > 0) {
      sections.push(`\n### Typography`);
      for (const font of brand.typography.fonts) {
        sections.push(`- ${font.family} (${font.weights.join(', ')})`);
      }
    }

    return sections.join('\n') || 'No brand data extracted.';
  }

  /**
   * Build page content JSX from extracted section content.
   */
  private buildPageContent(): string {
    // Get section content from the first page (homepage)
    const homePage = this.config.siteExtraction.pages?.[0];
    const sectionContent = homePage?.sectionContent;

    if (!sectionContent?.success || !sectionContent.data) {
      this.log('No section content available for page generation');
      return '      <p>Page content</p>';
    }

    const pageContent = sectionContent.data as PageContent;

    // Create asset resolver from manifest
    const assetResolver = new AssetPathResolver(this.config.assetManifest);

    // Get or build style tokens
    const styleTokens = this.cachedStyleTokens || this.buildStyleTokens();

    // Create page content builder with style tokens
    const builder = new PageContentBuilder(assetResolver, {
      indent: '      ',
      useTailwind: true,
      includeComments: true,
      styleTokens,
    });

    // Build JSX content
    const jsx = builder.buildPageContent(pageContent);

    this.log(`Built page content with ${pageContent.sections.length} sections`);

    return jsx;
  }

  /**
   * Build footer configuration from extracted footer section.
   */
  private buildFooterConfig(): string {
    // Get footer from first page's section content
    const homePage = this.config.siteExtraction.pages?.[0];
    const sectionContent = homePage?.sectionContent;

    if (!sectionContent?.success || !sectionContent.data) {
      return 'undefined';
    }

    const pageContent = sectionContent.data as PageContent;
    const footer = pageContent.footer;

    if (!footer) {
      return 'undefined';
    }

    // Build footer config object
    const config: Record<string, unknown> = {};

    if (footer.columns && footer.columns.length > 0) {
      config.sections = footer.columns.map(col => ({
        title: col.title,
        links: col.links,
      }));
    }

    if (footer.social && footer.social.length > 0) {
      config.socialLinks = footer.social.map(s => ({
        platform: s.platform,
        href: s.href,
      }));
    }

    if (footer.copyright) {
      config.copyright = footer.copyright;
    }

    return JSON.stringify(config, null, 2);
  }

  /**
   * Recursively copy directory with variable substitution.
   */
  private async copyDirectory(
    srcDir: string,
    destDir: string,
    variables: TemplateVariables
  ): Promise<void> {
    // Check if source exists
    if (!existsSync(srcDir)) {
      console.warn(`[TemplateLoader] Template directory not found: ${srcDir}`);
      return;
    }

    const entries = await readdir(srcDir);

    for (const entry of entries) {
      const srcPath = join(srcDir, entry);
      const destPath = join(destDir, entry);
      const stats = await stat(srcPath);

      if (stats.isDirectory()) {
        await mkdir(destPath, { recursive: true });
        await this.copyDirectory(srcPath, destPath, variables);
      } else {
        await this.processFile(srcPath, destPath, variables);
      }
    }
  }

  /**
   * Process a single file - copy with variable substitution for text files.
   */
  private async processFile(
    srcPath: string,
    destPath: string,
    variables: TemplateVariables
  ): Promise<void> {
    // Ensure destination directory exists
    await mkdir(dirname(destPath), { recursive: true });

    // Check if this is a text file that should be processed
    const textExtensions = ['.ts', '.tsx', '.js', '.jsx', '.json', '.css', '.md', '.html', '.gitignore'];
    const ext = srcPath.slice(srcPath.lastIndexOf('.'));
    const isTextFile = textExtensions.includes(ext) || srcPath.endsWith('.gitignore');

    if (isTextFile) {
      // Read, substitute, and write
      let content = await readFile(srcPath, 'utf-8');

      // Replace all template variables
      for (const [key, value] of Object.entries(variables)) {
        const pattern = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        content = content.replace(pattern, value);
      }

      await writeFile(destPath, content, 'utf-8');
      this.totalSizeBytes += Buffer.byteLength(content, 'utf-8');
    } else {
      // Binary file - just copy
      await copyFile(srcPath, destPath);
      const stats = await stat(srcPath);
      this.totalSizeBytes += stats.size;
    }

    this.filesCreated++;
  }

  /**
   * Copy assets from manifest to public directory.
   */
  private async copyAssets(): Promise<void> {
    if (!this.config.assetManifest) return;

    const imagesDir = join(this.config.outputDir, 'public', 'assets', 'images');
    const fontsDir = join(this.config.outputDir, 'public', 'assets', 'fonts');

    await mkdir(imagesDir, { recursive: true });
    await mkdir(fontsDir, { recursive: true });

    for (const asset of this.config.assetManifest.assets) {
      if (!existsSync(asset.localPath)) continue;

      const destDir = asset.type === 'font' ? fontsDir : imagesDir;
      const filename = asset.localPath.split(/[/\\]/).pop() || '';
      const destPath = join(destDir, filename);

      try {
        await copyFile(asset.localPath, destPath);
        const stats = await stat(asset.localPath);
        this.totalSizeBytes += stats.size;
        this.filesCreated++;
      } catch (error) {
        console.warn(`[TemplateLoader] Failed to copy asset: ${asset.localPath}`);
      }
    }
  }
}

/**
 * Create and load a template.
 */
export async function loadTemplate(config: TemplateConfig): Promise<TemplateLoaderResult> {
  const loader = new TemplateLoader(config);
  return loader.load();
}

/**
 * Create and load a template with smart feature selection.
 * This is a convenience function that enables smart selection by default.
 */
export async function loadTemplateWithSmartSelection(
  config: Omit<TemplateConfig, 'enableSmartSelection'>
): Promise<TemplateLoaderResult> {
  const loader = new TemplateLoader({
    ...config,
    enableSmartSelection: true,
  });
  return loader.load();
}

/**
 * Analyze a site and get template recommendations without loading.
 * Useful for previewing what features would be selected.
 */
export async function analyzeForTemplateSelection(
  siteExtraction: SiteExtractionResult,
  sourceUrl: string,
  options?: {
    includeFeatures?: TemplateFeature[];
    excludeFeatures?: TemplateFeature[];
    requiredOnly?: boolean;
    verbose?: boolean;
  }
): Promise<{
  analysis: SiteAnalysis;
  selection: TemplateSelectionResult;
}> {
  const loader = new TemplateLoader({
    projectName: 'analysis-only',
    outputDir: '/tmp/analysis-only',
    siteExtraction,
    sourceUrl,
    verbose: options?.verbose,
    includeFeatures: options?.includeFeatures,
    excludeFeatures: options?.excludeFeatures,
    requiredFeaturesOnly: options?.requiredOnly,
  });

  return loader.analyzeAndSelectTemplate();
}

// Re-export types for convenience
export type {
  SiteAnalysis,
  TemplateFeature,
  TemplateSelectionResult,
  FeatureCompositionResult,
} from '../types/template';
