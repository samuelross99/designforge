/**
 * DesignForge Page Generator
 *
 * Generates Next.js page components from extracted page data.
 *
 * @module designforge/lib/clone/generators/page-generator
 */

import type { ExtractedPage, ContentProcessingLimits, AssetManifest } from '../../types/clone';
import type { PageExtractionResult, HTMLContentResult } from '../extractors';
import type { ComponentPattern } from './component-extractor';
import type { PageContent } from '../../types/section-content';
import type { StyleTokens } from '../../types/style-tokens';
import { getContentLimits } from '../utils/limits';
import { PageContentBuilder } from './page-content-builder';
import { AssetPathResolver } from './asset-path-resolver';

// =============================================================================
// Types
// =============================================================================

export interface GeneratedPage {
  /** Page ID */
  pageId: string;
  /** File path (relative to app directory) */
  filePath: string;
  /** Page content */
  content: string;
  /** Page type */
  type: ExtractedPage['type'];
  /** Imports needed */
  imports: string[];
  /** Components used */
  componentsUsed: string[];
  /** Metadata */
  metadata?: {
    title?: string;
    description?: string;
  };
}

export interface PageGeneratorOptions {
  /** Use TypeScript */
  typescript?: boolean;
  /** App Router directory structure */
  appRouter?: boolean;
  /** Include metadata export */
  includeMetadata?: boolean;
  /** Available component patterns */
  componentPatterns?: ComponentPattern[];
  /** Content processing limits */
  contentLimits?: ContentProcessingLimits;
  /** Asset manifest for resolving image paths */
  assetManifest?: AssetManifest;
  /** Style tokens for pixel-perfect typography */
  styleTokens?: StyleTokens;
}

// =============================================================================
// Page Templates
// =============================================================================

const PAGE_TEMPLATE_TS = `import type { Metadata } from 'next';
{{imports}}

{{metadata}}
export default function {{pageName}}Page() {
  return (
    <main>
{{content}}
    </main>
  );
}
`;

const METADATA_TEMPLATE = `export const metadata: Metadata = {
  title: '{{title}}',
  description: '{{description}}',
};
`;

// =============================================================================
// Section Templates
// =============================================================================

const SECTION_TEMPLATES: Record<string, string> = {
  hero: `      <section className="relative py-20 px-4 bg-gradient-to-b from-primary-50 to-white">
        <div className="container mx-auto max-w-6xl text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
            {{title}}
          </h1>
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            {{subtitle}}
          </p>
          <a
            href="{{ctaHref}}"
            className="inline-block bg-primary-600 text-white px-8 py-3 rounded-lg font-medium hover:bg-primary-700 transition-colors"
          >
            {{ctaText}}
          </a>
        </div>
      </section>`,

  features: `      <section className="py-16 px-4 bg-white">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-3xl font-bold text-center mb-12">{{title}}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
{{featureItems}}
          </div>
        </div>
      </section>`,

  testimonials: `      <section className="py-16 px-4 bg-gray-50">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-3xl font-bold text-center mb-12">{{title}}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
{{testimonialItems}}
          </div>
        </div>
      </section>`,

  cta: `      <section className="py-16 px-4 bg-primary-600 text-white">
        <div className="container mx-auto max-w-4xl text-center">
          <h2 className="text-3xl font-bold mb-4">{{title}}</h2>
          <p className="text-xl mb-8 opacity-90">{{description}}</p>
          <a
            href="{{ctaHref}}"
            className="inline-block bg-white text-primary-600 px-8 py-3 rounded-lg font-medium hover:bg-gray-100 transition-colors"
          >
            {{ctaText}}
          </a>
        </div>
      </section>`,

  content: `      <section className="py-12 px-4">
        <div className="container mx-auto max-w-4xl prose prose-lg">
{{content}}
        </div>
      </section>`,

  generic: `      <section className="py-12 px-4">
        <div className="container mx-auto max-w-6xl">
{{content}}
        </div>
      </section>`,
};

// =============================================================================
// Page Generator
// =============================================================================

export class PageGenerator {
  private options: Required<Omit<PageGeneratorOptions, 'contentLimits' | 'assetManifest' | 'styleTokens'>> & { contentLimits?: ContentProcessingLimits; assetManifest?: AssetManifest; styleTokens?: StyleTokens };
  private componentMap: Map<string, ComponentPattern>;
  private limits: Required<ContentProcessingLimits>;
  private contentBuilder: PageContentBuilder;

  constructor(options?: PageGeneratorOptions) {
    this.options = {
      typescript: true,
      appRouter: true,
      includeMetadata: true,
      componentPatterns: [],
      contentLimits: options?.contentLimits,
      assetManifest: options?.assetManifest,
      styleTokens: options?.styleTokens,
      ...options,
    };

    this.limits = getContentLimits(options?.contentLimits);

    this.componentMap = new Map(
      this.options.componentPatterns.map(p => [p.type, p])
    );

    // Create content builder with asset resolver and style tokens
    const assetResolver = new AssetPathResolver(this.options.assetManifest);
    this.contentBuilder = new PageContentBuilder(assetResolver, {
      indent: '      ',
      useTailwind: true,
      includeComments: true,
      styleTokens: this.options.styleTokens,
    });
  }

  /**
   * Generate a page from extraction result.
   */
  generate(result: PageExtractionResult): GeneratedPage {
    const htmlContent = result.htmlContent?.data;
    const metadata = result.metadata?.data;
    const sectionContent = result.sectionContent?.data as PageContent | undefined;

    // Generate file path
    const filePath = this.generateFilePath(result.path);

    // Generate page name
    const pageName = this.generatePageName(result.path);

    // Collect imports
    const imports: string[] = [];
    const componentsUsed: string[] = [];

    // Generate page content - prefer structured section content
    let content: string;
    if (sectionContent && sectionContent.sections && sectionContent.sections.length > 0) {
      // Use the new PageContentBuilder with structured sections
      content = this.contentBuilder.buildPageContent(sectionContent);
    } else {
      // Fall back to legacy HTML content generation
      content = this.generatePageContent(
        htmlContent,
        imports,
        componentsUsed
      );
    }

    // Generate metadata
    let metadataBlock = '';
    if (this.options.includeMetadata && metadata?.seo) {
      metadataBlock = METADATA_TEMPLATE
        .replace('{{title}}', this.escapeString(metadata.seo.title || pageName))
        .replace('{{description}}', this.escapeString(metadata.seo.description || ''));
    }

    // Build final page content
    const pageContent = PAGE_TEMPLATE_TS
      .replace('{{imports}}', imports.length > 0 ? imports.join('\n') + '\n' : '')
      .replace('{{metadata}}', metadataBlock ? metadataBlock + '\n' : '')
      .replace('{{pageName}}', pageName)
      .replace('{{content}}', content);

    return {
      pageId: result.pageId,
      filePath,
      content: pageContent,
      type: htmlContent?.type || 'unknown',
      imports,
      componentsUsed,
      metadata: metadata?.seo ? {
        title: metadata.seo.title,
        description: metadata.seo.description,
      } : undefined,
    };
  }

  /**
   * Generate file path from URL path.
   */
  private generateFilePath(urlPath: string): string {
    // Convert URL path to App Router file path
    const cleanPath = urlPath === '/' ? '' : urlPath.replace(/^\//, '').replace(/\/$/, '');

    if (cleanPath === '') {
      return 'page.tsx';
    }

    // Handle dynamic segments
    const segments = cleanPath.split('/').map(segment => {
      // Check for dynamic patterns
      if (segment.match(/^\d+$/) || segment.match(/^[a-f0-9-]{36}$/i)) {
        return '[id]';
      }
      return segment;
    });

    return `${segments.join('/')}/page.tsx`;
  }

  /**
   * Generate a page name from URL path.
   */
  private generatePageName(urlPath: string): string {
    if (urlPath === '/') return 'Home';

    const segments = urlPath
      .replace(/^\//, '')
      .replace(/\/$/, '')
      .split('/');

    const lastSegment = segments[segments.length - 1];

    return lastSegment
      .split(/[-_]/)
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join('');
  }

  /**
   * Generate page content from HTML data.
   */
  private generatePageContent(
    htmlContent: HTMLContentResult | undefined,
    imports: string[],
    componentsUsed: string[]
  ): string {
    if (!htmlContent) {
      return '      <p>Page content</p>';
    }

    const sections: string[] = [];

    // Process sections
    if (htmlContent.sections && htmlContent.sections.length > 0) {
      for (const section of htmlContent.sections) {
        const sectionContent = this.generateSectionContent(
          section,
          htmlContent,
          imports,
          componentsUsed
        );
        sections.push(sectionContent);
      }
    } else {
      // Fallback: generate from copy blocks
      const content = this.generateFromCopyBlocks(htmlContent.copyBlocks || []);
      sections.push(SECTION_TEMPLATES.content.replace('{{content}}', content));
    }

    return sections.join('\n\n');
  }

  /**
   * Generate content for a section.
   */
  private generateSectionContent(
    section: { id: string; type: string; content?: string },
    htmlContent: HTMLContentResult,
    imports: string[],
    componentsUsed: string[]
  ): string {
    const sectionType = section.type.toLowerCase();

    // Check for component pattern
    const componentPattern = this.findMatchingComponent(sectionType);
    if (componentPattern) {
      componentsUsed.push(componentPattern.name);
      // Use component if available
      if (!imports.some(i => i.includes(componentPattern.name))) {
        imports.push(`import { ${componentPattern.name} } from '@/components/${componentPattern.name}';`);
      }
      return `      <${componentPattern.name} />`;
    }

    // Use template based on type
    if (sectionType.includes('hero')) {
      return this.generateHeroSection(htmlContent);
    }

    if (sectionType.includes('feature')) {
      return this.generateFeaturesSection(htmlContent);
    }

    if (sectionType.includes('testimonial')) {
      return this.generateTestimonialsSection(htmlContent);
    }

    if (sectionType.includes('cta') || sectionType.includes('action')) {
      return this.generateCTASection(htmlContent);
    }

    // Generic section
    const content = section.content
      ? this.escapeJsx(section.content.slice(0, 500))
      : 'Section content';

    return SECTION_TEMPLATES.generic.replace(
      '{{content}}',
      `          <p>${content}</p>`
    );
  }

  /**
   * Find a matching component pattern.
   */
  private findMatchingComponent(sectionType: string): ComponentPattern | undefined {
    for (const [type, pattern] of this.componentMap) {
      if (sectionType.includes(type)) {
        return pattern;
      }
    }
    return undefined;
  }

  /**
   * Generate hero section.
   */
  private generateHeroSection(htmlContent: HTMLContentResult): string {
    const heading = htmlContent.copyBlocks?.find(b => b.type === 'heading');
    const paragraph = htmlContent.copyBlocks?.find(b => b.type === 'paragraph');
    const cta = htmlContent.copyBlocks?.find(b => b.type === 'cta');

    return SECTION_TEMPLATES.hero
      .replace('{{title}}', this.escapeJsx(heading?.content || 'Welcome'))
      .replace('{{subtitle}}', this.escapeJsx(paragraph?.content?.slice(0, 200) || 'Your description here'))
      .replace('{{ctaHref}}', '#')
      .replace('{{ctaText}}', this.escapeJsx(cta?.content || 'Get Started'));
  }

  /**
   * Generate features section.
   */
  private generateFeaturesSection(htmlContent: HTMLContentResult): string {
    const featureBlocks = htmlContent.copyBlocks?.filter(b =>
      b.type === 'paragraph' || b.type === 'heading'
    ).slice(0, this.limits.maxFeaturesPerSection) || [];

    const items = [];
    for (let i = 0; i < Math.min(3, Math.ceil(featureBlocks.length / 2)); i++) {
      const title = featureBlocks[i * 2];
      const desc = featureBlocks[i * 2 + 1];
      items.push(`            <div className="text-center p-6">
              <div className="w-16 h-16 mx-auto mb-4 bg-primary-100 rounded-full flex items-center justify-center">
                <span className="text-2xl">✨</span>
              </div>
              <h3 className="text-xl font-semibold mb-2">${this.escapeJsx(title?.content?.slice(0, 50) || 'Feature')}</h3>
              <p className="text-gray-600">${this.escapeJsx(desc?.content?.slice(0, 150) || 'Description')}</p>
            </div>`);
    }

    return SECTION_TEMPLATES.features
      .replace('{{title}}', 'Features')
      .replace('{{featureItems}}', items.join('\n'));
  }

  /**
   * Generate testimonials section.
   */
  private generateTestimonialsSection(htmlContent: HTMLContentResult): string {
    const quotes = htmlContent.copyBlocks?.filter(b => b.type === 'quote') || [];

    const items = quotes.slice(0, 2).map(quote => `            <div className="bg-white p-6 rounded-lg shadow-md">
              <p className="text-gray-600 mb-4 italic">&quot;${this.escapeJsx(quote.content.slice(0, 200))}&quot;</p>
              <div className="font-semibold">Customer Name</div>
              <div className="text-sm text-gray-500">Company</div>
            </div>`);

    if (items.length === 0) {
      items.push(`            <div className="bg-white p-6 rounded-lg shadow-md">
              <p className="text-gray-600 mb-4 italic">&quot;Great product!&quot;</p>
              <div className="font-semibold">Customer Name</div>
              <div className="text-sm text-gray-500">Company</div>
            </div>`);
    }

    return SECTION_TEMPLATES.testimonials
      .replace('{{title}}', 'What Our Customers Say')
      .replace('{{testimonialItems}}', items.join('\n'));
  }

  /**
   * Generate CTA section.
   */
  private generateCTASection(htmlContent: HTMLContentResult): string {
    const heading = htmlContent.copyBlocks?.find(b => b.type === 'heading');
    const paragraph = htmlContent.copyBlocks?.find(b => b.type === 'paragraph');
    const cta = htmlContent.copyBlocks?.find(b => b.type === 'cta');

    return SECTION_TEMPLATES.cta
      .replace('{{title}}', this.escapeJsx(heading?.content?.slice(0, 100) || 'Ready to get started?'))
      .replace('{{description}}', this.escapeJsx(paragraph?.content?.slice(0, 200) || 'Join us today'))
      .replace('{{ctaHref}}', '#')
      .replace('{{ctaText}}', this.escapeJsx(cta?.content || 'Sign Up'));
  }

  /**
   * Generate content from copy blocks.
   */
  private generateFromCopyBlocks(copyBlocks: Array<{ type: string; content: string }>): string {
    const elements: string[] = [];

    for (const block of copyBlocks.slice(0, this.limits.maxCopyBlocksPerPage)) {
      const content = this.escapeJsx(block.content);

      switch (block.type) {
        case 'heading':
          elements.push(`          <h2>${content}</h2>`);
          break;
        case 'paragraph':
          elements.push(`          <p>${content}</p>`);
          break;
        case 'list':
          const items = content.split('\n').map(item => `            <li>${item}</li>`).join('\n');
          elements.push(`          <ul>\n${items}\n          </ul>`);
          break;
        case 'quote':
          elements.push(`          <blockquote>${content}</blockquote>`);
          break;
        default:
          elements.push(`          <p>${content}</p>`);
      }
    }

    return elements.join('\n');
  }

  /**
   * Escape string for use in template.
   */
  private escapeString(str: string): string {
    return str.replace(/'/g, "\\'").replace(/"/g, '\\"');
  }

  /**
   * Escape content for JSX.
   */
  private escapeJsx(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/{/g, '&#123;')
      .replace(/}/g, '&#125;');
  }
}

/**
 * Create a page generator.
 */
export function createPageGenerator(
  options?: PageGeneratorOptions
): PageGenerator {
  return new PageGenerator(options);
}
