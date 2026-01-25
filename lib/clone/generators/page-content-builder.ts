/**
 * DesignForge Page Content Builder
 *
 * Transforms structured section content into JSX code for generated pages.
 *
 * @module designforge/lib/clone/generators/page-content-builder
 */

import type {
  PageContent,
  StructuredSection,
  HeroSection,
  StatsSection,
  FeaturesSection,
  TestimonialsSection,
  CTASection,
  ContentSection,
  FooterSection,
  GenericSection,
  SectionCTA,
  SectionImage,
  SectionVisualProperties,
  SectionOverlay,
} from '../../types/section-content';
import type { AssetPathResolver } from './asset-path-resolver';
import type {
  StyleTokens,
  ElementStyleToken,
  SectionStyleToken,
  TypographyTokens,
} from '../../types/style-tokens';
import { FALLBACK_TYPOGRAPHY, FALLBACK_SECTIONS } from '../../types/style-tokens';
import type { UrlConverter } from '../utils/url-converter';

// =============================================================================
// Types
// =============================================================================

export interface PageContentBuilderOptions {
  /** Indentation string (default: '      ' - 6 spaces) */
  indent?: string;
  /** Use Tailwind CSS classes */
  useTailwind?: boolean;
  /** Include section comments */
  includeComments?: boolean;
  /** Style tokens for pixel-perfect styling */
  styleTokens?: StyleTokens;
  /** URL converter for converting absolute URLs to relative paths */
  urlConverter?: UrlConverter;
  /** Whether the original site uses a dark theme (affects default styling) */
  isDarkTheme?: boolean;
}

// =============================================================================
// Page Content Builder
// =============================================================================

export class PageContentBuilder {
  private options: Required<Omit<PageContentBuilderOptions, 'styleTokens' | 'urlConverter' | 'isDarkTheme'>> & { styleTokens?: StyleTokens; urlConverter?: UrlConverter; isDarkTheme: boolean };
  private assetResolver?: AssetPathResolver;
  private urlConverter?: UrlConverter;

  constructor(
    assetResolver?: AssetPathResolver,
    options?: PageContentBuilderOptions
  ) {
    this.assetResolver = assetResolver;
    this.urlConverter = options?.urlConverter;
    this.options = {
      indent: '      ',
      useTailwind: true,
      includeComments: true,
      styleTokens: options?.styleTokens,
      urlConverter: options?.urlConverter,
      isDarkTheme: options?.isDarkTheme ?? false,
      ...options,
    };
  }

  /**
   * Get typography token for an element.
   */
  private getTypographyToken(element: keyof TypographyTokens): ElementStyleToken {
    const tokens = this.options.styleTokens?.typography;
    const token = tokens?.[element];
    if (token && token.className) {
      return token;
    }
    // Fall back to FALLBACK_TYPOGRAPHY, with empty token as final fallback
    const fallback = FALLBACK_TYPOGRAPHY[element as keyof typeof FALLBACK_TYPOGRAPHY];
    return fallback ?? { className: '' };
  }

  /**
   * Get section token for a section type.
   */
  private getSectionToken(sectionType: string): SectionStyleToken | undefined {
    const sections = this.options.styleTokens?.sections;
    if (sections && sectionType in sections) {
      return sections[sectionType as keyof typeof sections];
    }
    return FALLBACK_SECTIONS[sectionType as keyof typeof FALLBACK_SECTIONS];
  }

  /**
   * Build inline style attribute for section backgrounds.
   * Uses extracted visual properties when available.
   */
  private buildBackgroundStyle(section: SectionVisualProperties): string {
    // Background image takes priority
    if (section.backgroundImage?.src) {
      const imgSrc = this.resolveImagePath(section.backgroundImage);
      return ` style={{ backgroundImage: 'url(${this.escapeJsx(imgSrc)})', backgroundSize: 'cover', backgroundPosition: 'center' }}`;
    }
    // Then background gradient
    if (section.backgroundGradient) {
      return ` style={{ background: '${this.escapeJsx(section.backgroundGradient)}' }}`;
    }
    // Then background color
    if (section.backgroundColor) {
      return ` style={{ backgroundColor: '${this.escapeJsx(section.backgroundColor)}' }}`;
    }
    return '';
  }

  /**
   * Build overlay JSX for sections with dark overlays on images.
   */
  private buildOverlayJsx(overlay: SectionOverlay | undefined, indent: string): string {
    if (!overlay) return '';
    return `${indent}<div className="absolute inset-0" style={{ backgroundColor: '${this.escapeJsx(overlay.color)}', opacity: ${overlay.opacity} }} />\n`;
  }

  /**
   * Determine text color classes based on section visual properties.
   * Returns appropriate text color class for light/dark backgrounds.
   */
  private getTextColorClass(section: SectionVisualProperties, defaultClass: string = ''): string {
    // Use extracted textColor if available
    if (section.textColor === 'light') {
      return 'text-white';
    }
    if (section.textColor === 'dark') {
      return ''; // Use default/inherited color
    }
    // Use custom text color if specified
    if (section.customTextColor) {
      return ''; // Will be handled via inline style
    }
    // Fallback based on theme
    if (this.options.isDarkTheme && !section.backgroundColor) {
      return 'text-white';
    }
    return defaultClass;
  }

  /**
   * Build text color inline style if customTextColor is specified.
   */
  private getTextColorStyle(section: SectionVisualProperties): string {
    if (section.customTextColor) {
      return ` style={{ color: '${this.escapeJsx(section.customTextColor)}' }}`;
    }
    return '';
  }

  /**
   * Determine if section needs relative positioning (for overlays).
   */
  private needsRelativePosition(section: SectionVisualProperties): boolean {
    return !!(section.backgroundImage || section.overlay);
  }

  /**
   * Build complete page content JSX from PageContent.
   */
  buildPageContent(pageContent: PageContent): string {
    if (!pageContent.sections || pageContent.sections.length === 0) {
      return `${this.options.indent}<p>Page content</p>`;
    }

    const sections = pageContent.sections
      .map(section => this.buildSection(section))
      .filter(Boolean)
      .join('\n\n');

    return sections || `${this.options.indent}<p>Page content</p>`;
  }

  /**
   * Build JSX for a single section.
   */
  private buildSection(section: StructuredSection): string {
    const indent = this.options.indent;
    const comment = this.options.includeComments
      ? `${indent}{/* ${section.type.charAt(0).toUpperCase() + section.type.slice(1)} Section */}\n`
      : '';

    switch (section.type) {
      case 'hero':
        return comment + this.buildHeroSection(section);
      case 'stats':
        return comment + this.buildStatsSection(section);
      case 'features':
        return comment + this.buildFeaturesSection(section);
      case 'testimonials':
        return comment + this.buildTestimonialsSection(section);
      case 'cta':
        return comment + this.buildCTASection(section);
      case 'content':
        return comment + this.buildContentSection(section);
      case 'generic':
        return comment + this.buildGenericSection(section);
      default:
        return '';
    }
  }

  /**
   * Build hero section JSX.
   */
  private buildHeroSection(section: HeroSection): string {
    const indent = this.options.indent;

    // Use extracted visual properties
    const hasBackgroundImage = !!section.backgroundImage?.src;
    const hasBackgroundVideo = !!section.backgroundVideo;
    const hasVisualBackground = hasBackgroundImage || hasBackgroundVideo || section.backgroundColor || section.backgroundGradient;

    // Build background style from visual properties
    const bgStyle = this.buildBackgroundStyle(section);

    // Determine section classes based on visual properties
    const baseClasses = ['py-20', 'md:py-32'];
    if (hasVisualBackground || this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }
    if (hasBackgroundVideo) {
      baseClasses.push('overflow-hidden');
    }

    // Use extracted text color or determine from background
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    // Fallback background class if no extracted visual properties
    if (!hasVisualBackground && !this.options.isDarkTheme) {
      baseClasses.push('bg-primary-600');
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Background video
    if (hasBackgroundVideo) {
      jsx += `${indent}  <video\n`;
      jsx += `${indent}    autoPlay\n`;
      jsx += `${indent}    loop\n`;
      jsx += `${indent}    muted\n`;
      jsx += `${indent}    playsInline\n`;
      jsx += `${indent}    className="absolute inset-0 w-full h-full object-cover"\n`;
      jsx += `${indent}  >\n`;
      jsx += `${indent}    <source src="${this.escapeJsx(section.backgroundVideo!)}" type="video/mp4" />\n`;
      jsx += `${indent}  </video>\n`;
      // Use extracted overlay or default dark overlay for video
      if (section.overlay) {
        jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
      } else {
        jsx += `${indent}  <div className="absolute inset-0 bg-black/50" />\n`;
      }
    } else if (hasBackgroundImage) {
      // Use extracted overlay or default dark overlay for image
      if (section.overlay) {
        jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
      } else {
        jsx += `${indent}  <div className="absolute inset-0 bg-black/40" />\n`;
      }
    }

    jsx += `${indent}  <div className="container-page${this.needsRelativePosition(section) ? ' relative z-10' : ''}">\n`;

    // Determine content text color
    const contentTextClass = (hasBackgroundImage || hasBackgroundVideo || section.textColor === 'light')
      ? 'text-white'
      : textColorClass;
    const maxWidthClass = `max-w-3xl${contentTextClass ? ` ${contentTextClass}` : ''}`;
    jsx += `${indent}    <div className="${maxWidthClass}">\n`;

    // Title - use style tokens if available
    const h1Token = this.getTypographyToken('h1');
    jsx += `${indent}      <h1 className="${h1Token.className || 'text-4xl md:text-5xl lg:text-6xl font-bold'} mb-6">\n`;
    jsx += `${indent}        ${this.escapeJsx(section.title)}\n`;
    jsx += `${indent}      </h1>\n`;

    // Subtitle - use body or lead token
    if (section.subtitle) {
      const leadToken = this.options.styleTokens?.typography?.lead || { className: 'text-xl md:text-2xl' };
      jsx += `${indent}      <p className="${leadToken.className || 'text-xl md:text-2xl'} mb-8 opacity-90">\n`;
      jsx += `${indent}        ${this.escapeJsx(section.subtitle)}\n`;
      jsx += `${indent}      </p>\n`;
    }

    // CTAs
    if (section.cta || section.secondaryCta) {
      jsx += `${indent}      <div className="flex flex-wrap gap-4">\n`;
      if (section.cta) {
        jsx += this.buildCTAButton(section.cta, 'primary', indent + '        ');
      }
      if (section.secondaryCta) {
        jsx += this.buildCTAButton(section.secondaryCta, 'secondary', indent + '        ');
      }
      jsx += `${indent}      </div>\n`;
    }

    jsx += `${indent}    </div>\n`;

    // Hero image (foreground)
    if (section.heroImage) {
      const heroImgSrc = this.resolveImagePath(section.heroImage);
      jsx += `${indent}    <div className="mt-12 md:mt-0 md:absolute md:right-0 md:top-1/2 md:-translate-y-1/2 md:w-1/2">\n`;
      jsx += `${indent}      <img\n`;
      jsx += `${indent}        src="${this.escapeJsx(heroImgSrc)}"\n`;
      jsx += `${indent}        alt="${this.escapeJsx(section.heroImage.alt)}"\n`;
      jsx += `${indent}        className="w-full h-auto rounded-lg shadow-2xl"\n`;
      jsx += `${indent}      />\n`;
      jsx += `${indent}    </div>\n`;
    }

    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build stats section JSX.
   */
  private buildStatsSection(section: StatsSection): string {
    const indent = this.options.indent;

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);
    const hasVisualBackground = !!(section.backgroundColor || section.backgroundImage || section.backgroundGradient);

    // Build section classes
    const baseClasses = ['py-16'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    // Fallback background if no extracted visual properties
    if (!hasVisualBackground && !this.options.isDarkTheme) {
      baseClasses.push('bg-gray-50');
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page${section.overlay ? ' relative z-10' : ''}">\n`;

    // Title - use style tokens if available
    if (section.title) {
      const h2Token = this.getTypographyToken('h2');
      jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl font-bold'} text-center mb-12">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
      jsx += `${indent}    </h2>\n`;
    }

    // Stats grid
    const cols = section.items.length <= 3 ? section.items.length : 4;
    jsx += `${indent}    <div className="grid grid-cols-2 md:grid-cols-${cols} gap-8 text-center">\n`;

    // Determine stat value color based on theme/visual properties
    const statValueClass = section.textColor === 'light' || this.options.isDarkTheme
      ? 'text-white'
      : 'text-primary-600';
    const statLabelClass = section.textColor === 'light' || this.options.isDarkTheme
      ? 'text-white/80'
      : 'text-gray-600';

    for (const item of section.items) {
      jsx += `${indent}      <div>\n`;
      jsx += `${indent}        <div className="text-4xl md:text-5xl font-bold ${statValueClass} mb-2">\n`;
      jsx += `${indent}          ${this.escapeJsx(item.value)}${item.suffix ? this.escapeJsx(item.suffix) : ''}\n`;
      jsx += `${indent}        </div>\n`;
      jsx += `${indent}        <div className="${statLabelClass}">\n`;
      jsx += `${indent}          ${this.escapeJsx(item.label)}\n`;
      jsx += `${indent}        </div>\n`;
      jsx += `${indent}      </div>\n`;
    }

    jsx += `${indent}    </div>\n`;
    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build features section JSX.
   */
  private buildFeaturesSection(section: FeaturesSection): string {
    const indent = this.options.indent;
    const cols = section.items.length <= 3 ? section.items.length : 3;

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);
    const hasVisualBackground = !!(section.backgroundColor || section.backgroundImage || section.backgroundGradient);

    // Build section classes
    const baseClasses = ['py-16', 'md:py-24'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page${section.overlay ? ' relative z-10' : ''}">\n`;

    // Header - use style tokens if available
    if (section.title || section.subtitle) {
      jsx += `${indent}    <div className="text-center mb-12">\n`;
      if (section.title) {
        const h2Token = this.getTypographyToken('h2');
        jsx += `${indent}      <h2 className="${h2Token.className || 'text-3xl md:text-4xl font-bold'} mb-4">\n`;
        jsx += `${indent}        ${this.escapeJsx(section.title)}\n`;
        jsx += `${indent}      </h2>\n`;
      }
      if (section.subtitle) {
        const bodyToken = this.getTypographyToken('body');
        const subtitleClass = section.textColor === 'light' || this.options.isDarkTheme
          ? 'text-white/80'
          : 'text-gray-600';
        jsx += `${indent}      <p className="${bodyToken.className || 'text-xl'} ${subtitleClass} max-w-2xl mx-auto">\n`;
        jsx += `${indent}        ${this.escapeJsx(section.subtitle)}\n`;
        jsx += `${indent}      </p>\n`;
      }
      jsx += `${indent}    </div>\n`;
    }

    // Features grid
    jsx += `${indent}    <div className="grid md:grid-cols-${cols} gap-8">\n`;

    // Determine card styling based on theme
    const isDark = section.textColor === 'light' || this.options.isDarkTheme;
    const cardClasses = isDark
      ? 'p-6 rounded-lg bg-white/10 backdrop-blur-sm hover:bg-white/20 transition-colors'
      : 'p-6 rounded-lg border border-gray-100 hover:shadow-lg transition-shadow';
    const descClass = isDark ? 'text-white/80' : 'text-gray-600';
    const linkClass = isDark ? 'text-white font-medium' : 'text-primary-600 font-medium';

    for (const item of section.items) {
      jsx += `${indent}      <div className="${cardClasses}">\n`;

      // Icon or image
      if (item.image) {
        const imgSrc = this.resolveImagePath(item.image);
        jsx += `${indent}        <img\n`;
        jsx += `${indent}          src="${this.escapeJsx(imgSrc)}"\n`;
        jsx += `${indent}          alt="${this.escapeJsx(item.image.alt)}"\n`;
        jsx += `${indent}          className="w-16 h-16 object-contain mb-4"\n`;
        jsx += `${indent}        />\n`;
      } else if (item.icon) {
        const iconBgClass = isDark ? 'bg-white/20 text-white' : 'bg-primary-100 text-primary-600';
        jsx += `${indent}        <div className="w-12 h-12 ${iconBgClass} rounded-lg flex items-center justify-center mb-4">\n`;
        jsx += `${indent}          <span className="text-2xl">*</span>\n`;
        jsx += `${indent}        </div>\n`;
      }

      // Title - use style tokens if available
      const h3Token = this.getTypographyToken('h3');
      jsx += `${indent}        <h3 className="${h3Token.className || 'text-xl font-semibold'} mb-2">\n`;
      jsx += `${indent}          ${this.escapeJsx(item.title)}\n`;
      jsx += `${indent}        </h3>\n`;

      // Description - use body token
      if (item.description) {
        const bodyToken = this.getTypographyToken('body');
        jsx += `${indent}        <p className="${bodyToken.className || 'text-base'} ${descClass}">\n`;
        jsx += `${indent}          ${this.escapeJsx(item.description)}\n`;
        jsx += `${indent}        </p>\n`;
      }

      // Link - convert to relative path if internal
      if (item.href) {
        const href = this.urlConverter
          ? this.urlConverter.toRelative(item.href)
          : item.href;
        jsx += `${indent}        <a href="${this.escapeJsx(href)}" className="${linkClass} mt-4 inline-block hover:underline">\n`;
        jsx += `${indent}          Learn more &rarr;\n`;
        jsx += `${indent}        </a>\n`;
      }

      jsx += `${indent}      </div>\n`;
    }

    jsx += `${indent}    </div>\n`;
    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build testimonials section JSX.
   */
  private buildTestimonialsSection(section: TestimonialsSection): string {
    const indent = this.options.indent;

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);
    const hasVisualBackground = !!(section.backgroundColor || section.backgroundImage || section.backgroundGradient);

    // Build section classes
    const baseClasses = ['py-16', 'md:py-24'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    // Fallback background if no extracted visual properties
    if (!hasVisualBackground && !this.options.isDarkTheme) {
      baseClasses.push('bg-gray-50');
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page${section.overlay ? ' relative z-10' : ''}">\n`;

    // Title - use style tokens if available
    if (section.title) {
      const h2Token = this.getTypographyToken('h2');
      jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl md:text-4xl font-bold'} text-center mb-12">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
      jsx += `${indent}    </h2>\n`;
    }

    // Testimonials grid
    const cols = section.items.length === 1 ? 1 : section.items.length === 2 ? 2 : 3;
    jsx += `${indent}    <div className="grid md:grid-cols-${cols} gap-8">\n`;

    // Determine card styling based on theme
    const isDark = section.textColor === 'light' || this.options.isDarkTheme;
    const cardClasses = isDark
      ? 'bg-white/10 backdrop-blur-sm p-8 rounded-xl'
      : 'bg-white p-8 rounded-xl shadow-sm';
    const quoteClass = isDark ? 'text-white/90' : 'text-gray-700';
    const roleClass = isDark ? 'text-white/60' : 'text-gray-500';

    for (const item of section.items) {
      jsx += `${indent}      <div className="${cardClasses}">\n`;

      // Quote
      jsx += `${indent}        <blockquote className="${quoteClass} mb-6">\n`;
      jsx += `${indent}          &ldquo;${this.escapeJsx(item.quote)}&rdquo;\n`;
      jsx += `${indent}        </blockquote>\n`;

      // Author
      jsx += `${indent}        <div className="flex items-center gap-4">\n`;
      if (item.avatar) {
        const avatarSrc = this.resolveImagePath(item.avatar);
        jsx += `${indent}          <img\n`;
        jsx += `${indent}            src="${this.escapeJsx(avatarSrc)}"\n`;
        jsx += `${indent}            alt="${this.escapeJsx(item.avatar.alt)}"\n`;
        jsx += `${indent}            className="w-12 h-12 rounded-full object-cover"\n`;
        jsx += `${indent}          />\n`;
      }
      jsx += `${indent}          <div>\n`;
      jsx += `${indent}            <div className="font-semibold">${this.escapeJsx(item.author)}</div>\n`;
      if (item.role || item.company) {
        const roleText = [item.role, item.company].filter(Boolean).join(', ');
        jsx += `${indent}            <div className="text-sm ${roleClass}">${this.escapeJsx(roleText)}</div>\n`;
      }
      jsx += `${indent}          </div>\n`;
      jsx += `${indent}        </div>\n`;

      jsx += `${indent}      </div>\n`;
    }

    jsx += `${indent}    </div>\n`;
    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build CTA section JSX.
   */
  private buildCTASection(section: CTASection): string {
    const indent = this.options.indent;

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);
    const hasVisualBackground = !!(section.backgroundColor || section.backgroundImage || section.backgroundGradient);

    // Build section classes
    const baseClasses = ['py-16', 'md:py-24'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color or default to white for CTA sections
    const textColorClass = this.getTextColorClass(section, 'text-white');
    if (textColorClass) {
      baseClasses.push(textColorClass);
    } else if (!hasVisualBackground) {
      // Default CTA section has white text on primary background
      baseClasses.push('text-white');
    }

    // Fallback background if no extracted visual properties
    if (!hasVisualBackground && !this.options.isDarkTheme) {
      baseClasses.push('bg-primary-600');
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page text-center${section.overlay ? ' relative z-10' : ''}">\n`;

    // Title - use style tokens if available
    const h2Token = this.getTypographyToken('h2');
    jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl md:text-4xl font-bold'} mb-4">\n`;
    jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
    jsx += `${indent}    </h2>\n`;

    // Subtitle - use body token
    if (section.subtitle) {
      const bodyToken = this.getTypographyToken('body');
      jsx += `${indent}    <p className="${bodyToken.className || 'text-xl'} opacity-90 mb-8 max-w-2xl mx-auto">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.subtitle)}\n`;
      jsx += `${indent}    </p>\n`;
    }

    // CTAs
    jsx += `${indent}    <div className="flex flex-wrap justify-center gap-4">\n`;
    jsx += this.buildCTAButton(section.cta, 'primary-inverse', indent + '      ');
    if (section.secondaryCta) {
      jsx += this.buildCTAButton(section.secondaryCta, 'secondary-inverse', indent + '      ');
    }
    jsx += `${indent}    </div>\n`;

    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build content section JSX.
   */
  private buildContentSection(section: ContentSection): string {
    const indent = this.options.indent;
    const sectionToken = this.getSectionToken('content');

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);
    const hasVisualBackground = !!(section.backgroundColor || section.backgroundImage || section.backgroundGradient);

    // Build section classes
    const baseClasses = [sectionToken?.container || 'py-16 md:py-24'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page${section.overlay ? ' relative z-10' : ''}">\n`;

    // Title
    if (section.title) {
      const h2Token = this.getTypographyToken('h2');
      jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl md:text-4xl font-bold'} mb-6">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
      jsx += `${indent}    </h2>\n`;
    }

    // Content blocks
    if (section.content && section.content.length > 0) {
      // Determine prose styling based on theme
      const isDark = section.textColor === 'light' || this.options.isDarkTheme;
      const proseClasses = isDark
        ? 'prose prose-lg prose-invert max-w-none'
        : 'prose prose-lg max-w-none';

      jsx += `${indent}    <div className="${proseClasses}">\n`;

      for (const block of section.content) {
        switch (block.type) {
          case 'paragraph':
            if (block.text) {
              const bodyToken = this.getTypographyToken('body');
              jsx += `${indent}      <p className="${bodyToken.className || 'text-lg'} mb-4">${this.escapeJsx(block.text)}</p>\n`;
            }
            break;
          case 'heading':
            if (block.text) {
              const h3Token = this.getTypographyToken('h3');
              jsx += `${indent}      <h3 className="${h3Token.className || 'text-2xl font-semibold'} mb-4">${this.escapeJsx(block.text)}</h3>\n`;
            }
            break;
          case 'list':
            if (block.items && block.items.length > 0) {
              jsx += `${indent}      <ul className="list-disc list-inside mb-4">\n`;
              for (const item of block.items) {
                jsx += `${indent}        <li>${this.escapeJsx(item)}</li>\n`;
              }
              jsx += `${indent}      </ul>\n`;
            }
            break;
          case 'quote':
            if (block.text) {
              const borderClass = isDark ? 'border-white/50' : 'border-primary-500';
              jsx += `${indent}      <blockquote className="border-l-4 ${borderClass} pl-4 italic my-4">${this.escapeJsx(block.text)}</blockquote>\n`;
            }
            break;
          case 'image':
            if (block.image) {
              const src = this.resolveImagePath(block.image);
              jsx += `${indent}      <img src="${this.escapeJsx(src)}" alt="${this.escapeJsx(block.image.alt)}" className="rounded-lg my-4" />\n`;
            }
            break;
        }
      }

      jsx += `${indent}    </div>\n`;
    }

    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build generic section JSX (fallback).
   */
  private buildGenericSection(section: GenericSection): string {
    const indent = this.options.indent;

    if (!section.title && !section.text) {
      return '';
    }

    // Use extracted visual properties
    const bgStyle = this.buildBackgroundStyle(section);

    // Build section classes
    const baseClasses = ['py-16'];
    if (this.needsRelativePosition(section)) {
      baseClasses.push('relative');
    }

    // Use extracted text color
    const textColorClass = this.getTextColorClass(section);
    if (textColorClass) {
      baseClasses.push(textColorClass);
    }

    let jsx = `${indent}<section className="${baseClasses.join(' ')}"${bgStyle}>\n`;

    // Overlay if present
    if (section.overlay) {
      jsx += this.buildOverlayJsx(section.overlay, indent + '  ');
    }

    jsx += `${indent}  <div className="container-page${section.overlay ? ' relative z-10' : ''}">\n`;

    if (section.title) {
      const h2Token = this.getTypographyToken('h2');
      jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl font-bold'} mb-6">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
      jsx += `${indent}    </h2>\n`;
    }

    if (section.text) {
      // Determine prose styling based on theme
      const isDark = section.textColor === 'light' || this.options.isDarkTheme;
      const proseClasses = isDark ? 'prose prose-invert max-w-none' : 'prose max-w-none';
      jsx += `${indent}    <div className="${proseClasses}">\n`;
      jsx += `${indent}      <p>${this.escapeJsx(section.text)}</p>\n`;
      jsx += `${indent}    </div>\n`;
    }

    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build a CTA button.
   * Converts href to relative path if internal.
   */
  private buildCTAButton(
    cta: SectionCTA,
    variant: 'primary' | 'secondary' | 'primary-inverse' | 'secondary-inverse',
    indent: string
  ): string {
    const classes: Record<string, string> = {
      'primary': 'bg-white text-primary-600 hover:bg-gray-100',
      'secondary': 'border-2 border-white text-white hover:bg-white/10',
      'primary-inverse': 'bg-white text-primary-600 hover:bg-gray-100',
      'secondary-inverse': 'border-2 border-white text-white hover:bg-white/10',
    };

    const className = `inline-block px-6 py-3 rounded-lg font-semibold transition-colors ${classes[variant] || classes['primary']}`;

    // Convert href to relative path if URL converter is available
    const href = this.urlConverter
      ? this.urlConverter.toRelative(cta.href)
      : cta.href;

    return `${indent}<a href="${this.escapeJsx(href)}" className="${className}">\n` +
      `${indent}  ${this.escapeJsx(cta.text)}\n` +
      `${indent}</a>\n`;
  }

  /**
   * Resolve an image path using the asset resolver.
   */
  private resolveImagePath(image: SectionImage): string {
    if (this.assetResolver && image.src) {
      return this.assetResolver.resolve(image.src);
    }
    return image.localPath || image.src;
  }

  /**
   * Escape text for JSX output.
   */
  private escapeJsx(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/\{/g, '&#123;')
      .replace(/\}/g, '&#125;');
  }
}

/**
 * Create a page content builder.
 */
export function createPageContentBuilder(
  assetResolver?: AssetPathResolver,
  options?: PageContentBuilderOptions
): PageContentBuilder {
  return new PageContentBuilder(assetResolver, options);
}
