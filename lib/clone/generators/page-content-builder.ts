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
  FooterSection,
  GenericSection,
  SectionCTA,
  SectionImage,
} from '../../types/section-content';
import type { AssetPathResolver } from './asset-path-resolver';
import type {
  StyleTokens,
  ElementStyleToken,
  SectionStyleToken,
  TypographyTokens,
} from '../../types/style-tokens';
import { FALLBACK_TYPOGRAPHY, FALLBACK_SECTIONS } from '../../types/style-tokens';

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
}

// =============================================================================
// Page Content Builder
// =============================================================================

export class PageContentBuilder {
  private options: Required<Omit<PageContentBuilderOptions, 'styleTokens'>> & { styleTokens?: StyleTokens };
  private assetResolver?: AssetPathResolver;

  constructor(
    assetResolver?: AssetPathResolver,
    options?: PageContentBuilderOptions
  ) {
    this.assetResolver = assetResolver;
    this.options = {
      indent: '      ',
      useTailwind: true,
      includeComments: true,
      styleTokens: options?.styleTokens,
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
    const bgImage = section.backgroundImage
      ? this.resolveImagePath(section.backgroundImage)
      : null;

    const bgStyle = bgImage
      ? ` style={{ backgroundImage: 'url(${this.escapeJsx(bgImage)})', backgroundSize: 'cover', backgroundPosition: 'center' }}`
      : '';

    const bgClass = section.backgroundVideo
      ? 'relative overflow-hidden'
      : bgImage
        ? 'relative bg-gray-900'
        : 'bg-primary-600';

    let jsx = `${indent}<section className="${bgClass} py-20 md:py-32"${bgStyle}>\n`;

    // Background video
    if (section.backgroundVideo) {
      jsx += `${indent}  <video\n`;
      jsx += `${indent}    autoPlay\n`;
      jsx += `${indent}    loop\n`;
      jsx += `${indent}    muted\n`;
      jsx += `${indent}    playsInline\n`;
      jsx += `${indent}    className="absolute inset-0 w-full h-full object-cover"\n`;
      jsx += `${indent}  >\n`;
      jsx += `${indent}    <source src="${this.escapeJsx(section.backgroundVideo)}" type="video/mp4" />\n`;
      jsx += `${indent}  </video>\n`;
      jsx += `${indent}  <div className="absolute inset-0 bg-black/50" />\n`;
    } else if (bgImage) {
      jsx += `${indent}  <div className="absolute inset-0 bg-black/40" />\n`;
    }

    jsx += `${indent}  <div className="container-page relative z-10">\n`;
    jsx += `${indent}    <div className="max-w-3xl${bgImage || section.backgroundVideo ? ' text-white' : ''}">\n`;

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

    let jsx = `${indent}<section className="py-16 bg-gray-50">\n`;
    jsx += `${indent}  <div className="container-page">\n`;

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

    for (const item of section.items) {
      jsx += `${indent}      <div>\n`;
      jsx += `${indent}        <div className="text-4xl md:text-5xl font-bold text-primary-600 mb-2">\n`;
      jsx += `${indent}          ${this.escapeJsx(item.value)}${item.suffix ? this.escapeJsx(item.suffix) : ''}\n`;
      jsx += `${indent}        </div>\n`;
      jsx += `${indent}        <div className="text-gray-600">\n`;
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

    let jsx = `${indent}<section className="py-16 md:py-24">\n`;
    jsx += `${indent}  <div className="container-page">\n`;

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
        jsx += `${indent}      <p className="${bodyToken.className || 'text-xl'} text-gray-600 max-w-2xl mx-auto">\n`;
        jsx += `${indent}        ${this.escapeJsx(section.subtitle)}\n`;
        jsx += `${indent}      </p>\n`;
      }
      jsx += `${indent}    </div>\n`;
    }

    // Features grid
    jsx += `${indent}    <div className="grid md:grid-cols-${cols} gap-8">\n`;

    for (const item of section.items) {
      jsx += `${indent}      <div className="p-6 rounded-lg border border-gray-100 hover:shadow-lg transition-shadow">\n`;

      // Icon or image
      if (item.image) {
        const imgSrc = this.resolveImagePath(item.image);
        jsx += `${indent}        <img\n`;
        jsx += `${indent}          src="${this.escapeJsx(imgSrc)}"\n`;
        jsx += `${indent}          alt="${this.escapeJsx(item.image.alt)}"\n`;
        jsx += `${indent}          className="w-16 h-16 object-contain mb-4"\n`;
        jsx += `${indent}        />\n`;
      } else if (item.icon) {
        jsx += `${indent}        <div className="w-12 h-12 bg-primary-100 text-primary-600 rounded-lg flex items-center justify-center mb-4">\n`;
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
        jsx += `${indent}        <p className="${bodyToken.className || 'text-base'} text-gray-600">\n`;
        jsx += `${indent}          ${this.escapeJsx(item.description)}\n`;
        jsx += `${indent}        </p>\n`;
      }

      // Link
      if (item.href) {
        jsx += `${indent}        <a href="${this.escapeJsx(item.href)}" className="text-primary-600 font-medium mt-4 inline-block hover:underline">\n`;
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

    let jsx = `${indent}<section className="py-16 md:py-24 bg-gray-50">\n`;
    jsx += `${indent}  <div className="container-page">\n`;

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

    for (const item of section.items) {
      jsx += `${indent}      <div className="bg-white p-8 rounded-xl shadow-sm">\n`;

      // Quote
      jsx += `${indent}        <blockquote className="text-gray-700 mb-6">\n`;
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
        jsx += `${indent}            <div className="text-sm text-gray-500">${this.escapeJsx(roleText)}</div>\n`;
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

    let jsx = `${indent}<section className="py-16 md:py-24 bg-primary-600 text-white">\n`;
    jsx += `${indent}  <div className="container-page text-center">\n`;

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
   * Build generic section JSX (fallback).
   */
  private buildGenericSection(section: GenericSection): string {
    const indent = this.options.indent;

    if (!section.title && !section.text) {
      return '';
    }

    let jsx = `${indent}<section className="py-16">\n`;
    jsx += `${indent}  <div className="container-page">\n`;

    if (section.title) {
      const h2Token = this.getTypographyToken('h2');
      jsx += `${indent}    <h2 className="${h2Token.className || 'text-3xl font-bold'} mb-6">\n`;
      jsx += `${indent}      ${this.escapeJsx(section.title)}\n`;
      jsx += `${indent}    </h2>\n`;
    }

    if (section.text) {
      jsx += `${indent}    <div className="prose max-w-none">\n`;
      jsx += `${indent}      <p>${this.escapeJsx(section.text)}</p>\n`;
      jsx += `${indent}    </div>\n`;
    }

    jsx += `${indent}  </div>\n`;
    jsx += `${indent}</section>`;

    return jsx;
  }

  /**
   * Build a CTA button.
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

    return `${indent}<a href="${this.escapeJsx(cta.href)}" className="${className}">\n` +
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
