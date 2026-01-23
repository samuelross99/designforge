/**
 * DesignForge Brand Extractor
 *
 * Extracts brand elements including logos, favicons, and brand colors.
 *
 * @module designforge/lib/clone/extractors/brand-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
  resolveUrl,
} from './base-extractor';
import type { ExtractedBrand } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface LogoCandidate {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  score: number;
  type: 'primary' | 'dark' | 'light' | 'icon' | 'wordmark';
  context: string;
}

export interface BrandExtractionResult {
  /** Primary logo */
  logo?: {
    src: string;
    alt?: string;
    width?: number;
    height?: number;
    variants: Array<{
      src: string;
      type: 'primary' | 'dark' | 'light' | 'icon' | 'wordmark';
    }>;
  };
  /** Favicon */
  favicon?: string;
  /** Brand colors (from CSS extractor, refined) */
  colors: ExtractedBrand['colors'];
  /** Typography (from CSS extractor, refined) */
  typography: ExtractedBrand['typography'];
  /** CSS variables */
  cssVariables: Record<string, string>;
  /** Site name */
  siteName?: string;
}

export interface BrandExtractorOptions {
  /** Extract logo variants */
  extractLogoVariants?: boolean;
  /** Minimum logo score to consider */
  minLogoScore?: number;
}

// =============================================================================
// Brand Extractor
// =============================================================================

export class BrandExtractor extends BaseExtractor<BrandExtractionResult> {
  private extractOptions: BrandExtractorOptions;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: BrandExtractorOptions }>) {
    super({
      name: 'brand',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      extractLogoVariants: true,
      minLogoScore: 50,
      ...config?.extractOptions,
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<BrandExtractionResult> {
    const { client, baseUrl } = context;

    // Extract brand data in one evaluate call
    const rawData = await client.evaluate(() => {
      const result: {
        logos: Array<{
          src: string;
          alt: string;
          width: number | null;
          height: number | null;
          context: string;
          inHeader: boolean;
          hasLogoClass: boolean;
          isLink: boolean;
          linkHref: string | null;
        }>;
        favicons: string[];
        siteName: string | null;
        themeColor: string | null;
        cssVariables: Record<string, string>;
      } = {
        logos: [],
        favicons: [],
        siteName: null,
        themeColor: null,
        cssVariables: {},
      };

      // Extract logo candidates
      const logoSelectors = [
        'header img',
        'nav img',
        '.logo img',
        '#logo img',
        '[class*="logo"] img',
        'a[href="/"] img',
        'a[href="./"] img',
        '.brand img',
        '.navbar-brand img',
        '.site-logo img',
        'header svg',
        '.logo svg',
      ];

      const seenSrcs = new Set<string>();
      logoSelectors.forEach(selector => {
        document.querySelectorAll(selector).forEach(el => {
          let src = '';
          let width: number | null = null;
          let height: number | null = null;

          if (el instanceof HTMLImageElement) {
            src = el.src;
            width = el.naturalWidth || el.width;
            height = el.naturalHeight || el.height;
          } else if (el instanceof SVGElement) {
            // For SVGs, try to get the outerHTML or a data URL
            src = 'svg:inline';
          }

          if (src && !seenSrcs.has(src)) {
            seenSrcs.add(src);
            const parent = el.closest('a');
            const isInHeader = !!el.closest('header, nav, [role="banner"]');
            const hasLogoClass = el.className.toLowerCase().includes('logo') ||
                                 el.closest('[class*="logo"]') !== null;

            result.logos.push({
              src,
              alt: el instanceof HTMLImageElement ? el.alt : '',
              width,
              height,
              context: selector,
              inHeader: isInHeader,
              hasLogoClass,
              isLink: !!parent,
              linkHref: parent?.href || null,
            });
          }
        });
      });

      // Extract favicons
      document.querySelectorAll('link[rel*="icon"]').forEach(el => {
        const href = (el as HTMLLinkElement).href;
        if (href) {
          result.favicons.push(href);
        }
      });

      // Extract site name from meta tags
      const ogSiteName = document.querySelector('meta[property="og:site_name"]');
      const twitterSite = document.querySelector('meta[name="twitter:site"]');
      const appName = document.querySelector('meta[name="application-name"]');

      result.siteName = ogSiteName?.getAttribute('content') ||
                        twitterSite?.getAttribute('content') ||
                        appName?.getAttribute('content') ||
                        document.title.split(/[|\-–—]/)[0].trim();

      // Extract theme color
      const themeColorMeta = document.querySelector('meta[name="theme-color"]');
      result.themeColor = themeColorMeta?.getAttribute('content') || null;

      // Extract CSS variables related to brand
      const rootStyles = window.getComputedStyle(document.documentElement);
      const brandVarPatterns = [
        'primary', 'secondary', 'accent', 'brand',
        'color', 'bg', 'background', 'text',
      ];

      Array.from(document.styleSheets).forEach(sheet => {
        try {
          Array.from(sheet.cssRules || []).forEach(rule => {
            if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
              Array.from(rule.style).forEach(prop => {
                if (prop.startsWith('--')) {
                  const lower = prop.toLowerCase();
                  if (brandVarPatterns.some(p => lower.includes(p))) {
                    const value = rootStyles.getPropertyValue(prop).trim();
                    if (value) {
                      result.cssVariables[prop] = value;
                    }
                  }
                }
              });
            }
          });
        } catch {
          // Cross-origin stylesheet, skip
        }
      });

      return result;
    });

    // Score and rank logo candidates
    const logoScores = this.scoreLogo(rawData.logos);
    const primaryLogo = logoScores.find(l => l.score >= this.extractOptions.minLogoScore!);

    // Build logo result
    let logo: BrandExtractionResult['logo'];
    if (primaryLogo) {
      const variants = logoScores
        .filter(l => l.score >= this.extractOptions.minLogoScore! / 2)
        .map(l => ({
          src: resolveUrl(l.src, baseUrl),
          type: l.type,
        }));

      logo = {
        src: resolveUrl(primaryLogo.src, baseUrl),
        alt: primaryLogo.alt,
        width: primaryLogo.width || undefined,
        height: primaryLogo.height || undefined,
        variants,
      };
    }

    // Get favicon
    const favicon = rawData.favicons[0]
      ? resolveUrl(rawData.favicons[0], baseUrl)
      : undefined;

    // Extract color palette from CSS variables and theme color
    const colors = this.extractColors(rawData.cssVariables, rawData.themeColor);

    // Extract typography from CSS variables
    const typography = this.extractTypography(rawData.cssVariables);

    return {
      logo,
      favicon,
      colors,
      typography,
      cssVariables: rawData.cssVariables,
      siteName: rawData.siteName || undefined,
    };
  }

  /**
   * Score logo candidates to find the best match.
   */
  private scoreLogo(
    candidates: Array<{
      src: string;
      alt: string;
      width: number | null;
      height: number | null;
      context: string;
      inHeader: boolean;
      hasLogoClass: boolean;
      isLink: boolean;
      linkHref: string | null;
    }>
  ): LogoCandidate[] {
    return candidates.map(candidate => {
      let score = 0;
      let type: LogoCandidate['type'] = 'primary';

      // In header/nav: +30
      if (candidate.inHeader) score += 30;

      // Has "logo" in class: +25
      if (candidate.hasLogoClass) score += 25;

      // Links to homepage: +20
      if (candidate.isLink && (candidate.linkHref === '/' || candidate.linkHref?.endsWith('/'))) {
        score += 20;
      }

      // Has "logo" in alt: +15
      if (candidate.alt.toLowerCase().includes('logo')) score += 15;

      // Has reasonable dimensions: +10
      if (candidate.width && candidate.height) {
        const aspectRatio = candidate.width / candidate.height;
        if (aspectRatio >= 1 && aspectRatio <= 5) score += 10;
      }

      // Determine type from src/alt
      const srcLower = candidate.src.toLowerCase();
      const altLower = candidate.alt.toLowerCase();

      if (srcLower.includes('dark') || altLower.includes('dark')) {
        type = 'dark';
      } else if (srcLower.includes('light') || altLower.includes('light')) {
        type = 'light';
      } else if (srcLower.includes('icon') || (candidate.width && candidate.width < 50)) {
        type = 'icon';
      } else if (srcLower.includes('wordmark') || altLower.includes('wordmark')) {
        type = 'wordmark';
      }

      return {
        src: candidate.src,
        alt: candidate.alt,
        width: candidate.width || undefined,
        height: candidate.height || undefined,
        score,
        type,
        context: candidate.context,
      };
    }).sort((a, b) => b.score - a.score);
  }

  /**
   * Extract color palette from CSS variables.
   */
  private extractColors(
    cssVariables: Record<string, string>,
    themeColor: string | null
  ): ExtractedBrand['colors'] {
    const colors: ExtractedBrand['colors'] = {
      primary: [],
      secondary: [],
      accent: [],
      neutral: [],
      background: [],
      text: [],
    };

    // Add theme color as primary if available
    if (themeColor) {
      colors.primary.push(themeColor);
    }

    // Map CSS variables to color categories
    for (const [name, value] of Object.entries(cssVariables)) {
      const lower = name.toLowerCase();

      // Skip non-color values
      if (!this.isColorValue(value)) continue;

      if (lower.includes('primary')) {
        colors.primary.push(value);
      } else if (lower.includes('secondary')) {
        colors.secondary.push(value);
      } else if (lower.includes('accent')) {
        colors.accent.push(value);
      } else if (lower.includes('neutral') || lower.includes('gray') || lower.includes('grey')) {
        colors.neutral.push(value);
      } else if (lower.includes('background') || lower.includes('bg')) {
        colors.background.push(value);
      } else if (lower.includes('text') || lower.includes('foreground')) {
        colors.text.push(value);
      }
    }

    // Deduplicate
    for (const key of Object.keys(colors) as Array<keyof typeof colors>) {
      colors[key] = [...new Set(colors[key])];
    }

    return colors;
  }

  /**
   * Check if a value looks like a color.
   */
  private isColorValue(value: string): boolean {
    return (
      value.startsWith('#') ||
      value.startsWith('rgb') ||
      value.startsWith('hsl') ||
      /^[a-z]+$/i.test(value) // CSS color names
    );
  }

  /**
   * Extract typography from CSS variables.
   */
  private extractTypography(
    cssVariables: Record<string, string>
  ): ExtractedBrand['typography'] {
    const typography: ExtractedBrand['typography'] = {
      fonts: [],
      headings: {},
      body: {
        fontSize: '16px',
      },
    };

    // Look for font family variables
    const fontFamilies = new Map<string, Set<number>>();

    for (const [name, value] of Object.entries(cssVariables)) {
      const lower = name.toLowerCase();

      if (lower.includes('font-family') || lower.includes('fontfamily')) {
        const family = value.split(',')[0].trim().replace(/['"]/g, '');
        if (!fontFamilies.has(family)) {
          fontFamilies.set(family, new Set([400]));
        }
      }

      if (lower.includes('font-size') || lower.includes('fontsize')) {
        if (lower.includes('body') || lower.includes('base')) {
          typography.body = { fontSize: value };
        }
      }
    }

    // Convert to font definitions
    for (const [family, weights] of fontFamilies) {
      typography.fonts.push({
        family,
        weights: Array.from(weights),
        source: this.detectFontSource(family),
      });
    }

    return typography;
  }

  /**
   * Detect font source.
   */
  private detectFontSource(family: string): 'google' | 'custom' | 'system' {
    const systemFonts = [
      'arial', 'helvetica', 'times', 'georgia', 'verdana', 'tahoma',
      'system-ui', 'sans-serif', 'serif', 'monospace',
    ];

    if (systemFonts.some(sf => family.toLowerCase().includes(sf))) {
      return 'system';
    }

    const googleFonts = [
      'inter', 'open sans', 'lato', 'montserrat', 'poppins',
      'roboto', 'nunito', 'raleway', 'ubuntu', 'playfair',
    ];

    if (googleFonts.some(gf => family.toLowerCase().includes(gf))) {
      return 'google';
    }

    return 'custom';
  }
}

/**
 * Create a brand extractor with default options.
 */
export function createBrandExtractor(
  options?: BrandExtractorOptions
): BrandExtractor {
  return new BrandExtractor({
    extractOptions: options,
  });
}
