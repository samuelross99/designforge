/**
 * DesignForge Component Extractor
 *
 * Identifies reusable component patterns from extracted pages.
 *
 * @module designforge/lib/clone/generators/component-extractor
 */

import type { PageExtractionResult } from '../extractors';
import type { HTMLContentResult, PageSection, CopyBlock } from '../extractors';

// =============================================================================
// Types
// =============================================================================

export interface ComponentPattern {
  /** Pattern ID */
  id: string;
  /** Pattern name */
  name: string;
  /** Component type */
  type: ComponentType;
  /** How many times this pattern appears */
  frequency: number;
  /** Pages where this pattern appears */
  pages: string[];
  /** Sample content from the pattern */
  samples: ComponentSample[];
  /** Suggested props */
  props: ComponentProp[];
  /** Generated component code */
  code?: string;
}

export type ComponentType =
  | 'header'
  | 'footer'
  | 'hero'
  | 'navigation'
  | 'card'
  | 'feature'
  | 'testimonial'
  | 'cta'
  | 'pricing'
  | 'faq'
  | 'form'
  | 'gallery'
  | 'team'
  | 'contact'
  | 'section'
  | 'unknown';

export interface ComponentSample {
  /** Page ID where this sample was found */
  pageId: string;
  /** Section data */
  section?: PageSection;
  /** Copy blocks */
  copyBlocks?: CopyBlock[];
  /** Images */
  images?: Array<{ src: string; alt?: string }>;
}

export interface ComponentProp {
  /** Prop name */
  name: string;
  /** Prop type */
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  /** Whether prop is required */
  required: boolean;
  /** Description */
  description?: string;
  /** Sample values */
  samples?: unknown[];
}

export interface ComponentExtractionResult {
  /** Identified patterns */
  patterns: ComponentPattern[];
  /** Layout components (header, footer, nav) */
  layoutComponents: ComponentPattern[];
  /** Section components */
  sectionComponents: ComponentPattern[];
  /** Statistics */
  stats: {
    totalPatterns: number;
    uniqueTypes: number;
    averageFrequency: number;
  };
}

// =============================================================================
// Section Type Detection
// =============================================================================

const SECTION_TYPE_KEYWORDS: Record<ComponentType, string[]> = {
  header: ['header', 'banner', 'masthead'],
  footer: ['footer', 'foot', 'bottom'],
  hero: ['hero', 'jumbotron', 'banner', 'splash'],
  navigation: ['nav', 'navigation', 'menu', 'sidebar'],
  card: ['card', 'tile', 'item', 'box'],
  feature: ['feature', 'benefit', 'highlight', 'service'],
  testimonial: ['testimonial', 'review', 'quote', 'feedback'],
  cta: ['cta', 'call-to-action', 'action', 'signup'],
  pricing: ['pricing', 'price', 'plan', 'tier'],
  faq: ['faq', 'question', 'accordion', 'help'],
  form: ['form', 'contact', 'subscribe', 'signup'],
  gallery: ['gallery', 'portfolio', 'showcase', 'grid'],
  team: ['team', 'people', 'staff', 'member'],
  contact: ['contact', 'reach', 'address', 'location'],
  section: ['section', 'block', 'container'],
  unknown: [],
};

/**
 * Detect component type from section data.
 */
function detectComponentType(section: PageSection): ComponentType {
  const searchText = [
    section.type,
    section.selector || '',
    section.content?.slice(0, 200) || '',
  ].join(' ').toLowerCase();

  for (const [type, keywords] of Object.entries(SECTION_TYPE_KEYWORDS)) {
    if (type === 'unknown') continue;
    if (keywords.some(keyword => searchText.includes(keyword))) {
      return type as ComponentType;
    }
  }

  return 'section';
}

/**
 * Generate a component name from type and context.
 */
function generateComponentName(type: ComponentType, index: number): string {
  const baseName = type.charAt(0).toUpperCase() + type.slice(1);
  return index > 0 ? `${baseName}${index + 1}` : baseName;
}

// =============================================================================
// Component Extractor
// =============================================================================

export class ComponentExtractor {
  private patterns: Map<string, ComponentPattern> = new Map();
  private typeCounters: Map<ComponentType, number> = new Map();

  /**
   * Extract component patterns from pages.
   */
  extract(pages: PageExtractionResult[]): ComponentExtractionResult {
    this.patterns.clear();
    this.typeCounters.clear();

    // First pass: identify all sections
    for (const page of pages) {
      if (!page.success || !page.htmlContent?.data) continue;

      const htmlContent = page.htmlContent.data;

      // Extract sections
      if (htmlContent.sections) {
        for (const section of htmlContent.sections) {
          this.processSection(section, page.pageId, htmlContent);
        }
      }
    }

    // Second pass: merge similar patterns
    this.mergeSimilarPatterns();

    // Generate component code for patterns
    for (const pattern of this.patterns.values()) {
      pattern.code = this.generateComponentCode(pattern);
    }

    // Categorize patterns
    const layoutComponents = Array.from(this.patterns.values()).filter(p =>
      ['header', 'footer', 'navigation'].includes(p.type)
    );

    const sectionComponents = Array.from(this.patterns.values()).filter(p =>
      !['header', 'footer', 'navigation'].includes(p.type)
    );

    // Calculate stats
    const allPatterns = Array.from(this.patterns.values());
    const uniqueTypes = new Set(allPatterns.map(p => p.type)).size;
    const totalFrequency = allPatterns.reduce((sum, p) => sum + p.frequency, 0);

    return {
      patterns: allPatterns,
      layoutComponents,
      sectionComponents,
      stats: {
        totalPatterns: allPatterns.length,
        uniqueTypes,
        averageFrequency: allPatterns.length > 0
          ? totalFrequency / allPatterns.length
          : 0,
      },
    };
  }

  /**
   * Process a section and create/update pattern.
   */
  private processSection(
    section: PageSection,
    pageId: string,
    htmlContent: HTMLContentResult
  ): void {
    const type = detectComponentType(section);
    const patternId = this.generatePatternId(type, section);

    // Check if pattern exists
    let pattern = this.patterns.get(patternId);

    if (!pattern) {
      const counter = this.typeCounters.get(type) || 0;
      this.typeCounters.set(type, counter + 1);

      pattern = {
        id: patternId,
        name: generateComponentName(type, counter),
        type,
        frequency: 0,
        pages: [],
        samples: [],
        props: [],
      };
      this.patterns.set(patternId, pattern);
    }

    // Update pattern
    pattern.frequency++;

    if (!pattern.pages.includes(pageId)) {
      pattern.pages.push(pageId);
    }

    // Add sample (limit to 3)
    if (pattern.samples.length < 3) {
      const sample: ComponentSample = {
        pageId,
        section,
        copyBlocks: this.findRelatedCopyBlocks(section, htmlContent.copyBlocks || []),
        images: this.findRelatedImages(section, htmlContent.images || []),
      };
      pattern.samples.push(sample);
    }

    // Update props based on content
    this.updateProps(pattern);
  }

  /**
   * Generate a pattern ID for grouping similar sections.
   */
  private generatePatternId(type: ComponentType, section: PageSection): string {
    // Create a signature based on type and structure
    const signature = [
      type,
      section.type,
      section.selector?.split(/[.#\[\]]/)[0] || 'generic',
    ].join('-');

    return signature.toLowerCase().replace(/[^a-z0-9-]/g, '');
  }

  /**
   * Find copy blocks related to a section.
   */
  private findRelatedCopyBlocks(
    section: PageSection,
    copyBlocks: CopyBlock[]
  ): CopyBlock[] {
    // Simple heuristic: blocks that share content keywords
    if (!section.content) return [];

    const sectionWords = new Set(
      section.content.toLowerCase().split(/\s+/).filter(w => w.length > 3)
    );

    return copyBlocks.filter(block => {
      const blockWords = block.content.toLowerCase().split(/\s+/);
      return blockWords.some(w => sectionWords.has(w));
    }).slice(0, 5);
  }

  /**
   * Find images related to a section.
   */
  private findRelatedImages(
    section: PageSection,
    images: Array<{ src: string; alt?: string }>
  ): Array<{ src: string; alt?: string }> {
    // Return first few images as potential section images
    return images.slice(0, 3);
  }

  /**
   * Update props based on samples.
   */
  private updateProps(pattern: ComponentPattern): void {
    const propMap = new Map<string, ComponentProp>();

    // Add common props based on type
    switch (pattern.type) {
      case 'hero':
        propMap.set('title', { name: 'title', type: 'string', required: true });
        propMap.set('subtitle', { name: 'subtitle', type: 'string', required: false });
        propMap.set('ctaText', { name: 'ctaText', type: 'string', required: false });
        propMap.set('ctaHref', { name: 'ctaHref', type: 'string', required: false });
        propMap.set('backgroundImage', { name: 'backgroundImage', type: 'string', required: false });
        break;

      case 'card':
        propMap.set('title', { name: 'title', type: 'string', required: true });
        propMap.set('description', { name: 'description', type: 'string', required: false });
        propMap.set('image', { name: 'image', type: 'string', required: false });
        propMap.set('href', { name: 'href', type: 'string', required: false });
        break;

      case 'feature':
        propMap.set('title', { name: 'title', type: 'string', required: true });
        propMap.set('description', { name: 'description', type: 'string', required: true });
        propMap.set('icon', { name: 'icon', type: 'string', required: false });
        break;

      case 'testimonial':
        propMap.set('quote', { name: 'quote', type: 'string', required: true });
        propMap.set('author', { name: 'author', type: 'string', required: true });
        propMap.set('role', { name: 'role', type: 'string', required: false });
        propMap.set('image', { name: 'image', type: 'string', required: false });
        break;

      case 'cta':
        propMap.set('title', { name: 'title', type: 'string', required: true });
        propMap.set('description', { name: 'description', type: 'string', required: false });
        propMap.set('buttonText', { name: 'buttonText', type: 'string', required: true });
        propMap.set('buttonHref', { name: 'buttonHref', type: 'string', required: true });
        break;

      case 'header':
      case 'navigation':
        propMap.set('logo', { name: 'logo', type: 'string', required: false });
        propMap.set('links', { name: 'links', type: 'array', required: true, description: 'Navigation links' });
        break;

      case 'footer':
        propMap.set('logo', { name: 'logo', type: 'string', required: false });
        propMap.set('links', { name: 'links', type: 'array', required: false });
        propMap.set('socialLinks', { name: 'socialLinks', type: 'array', required: false });
        propMap.set('copyright', { name: 'copyright', type: 'string', required: false });
        break;

      default:
        propMap.set('children', { name: 'children', type: 'object', required: false });
    }

    pattern.props = Array.from(propMap.values());
  }

  /**
   * Merge similar patterns.
   */
  private mergeSimilarPatterns(): void {
    // Group patterns by type
    const byType = new Map<ComponentType, ComponentPattern[]>();

    for (const pattern of this.patterns.values()) {
      const group = byType.get(pattern.type) || [];
      group.push(pattern);
      byType.set(pattern.type, group);
    }

    // For layout components, keep only the most frequent one
    for (const layoutType of ['header', 'footer', 'navigation'] as ComponentType[]) {
      const patterns = byType.get(layoutType);
      if (patterns && patterns.length > 1) {
        // Sort by frequency and keep the best
        patterns.sort((a, b) => b.frequency - a.frequency);
        const best = patterns[0];

        // Merge others into best
        for (let i = 1; i < patterns.length; i++) {
          const other = patterns[i];
          best.frequency += other.frequency;
          best.pages.push(...other.pages.filter(p => !best.pages.includes(p)));
          best.samples.push(...other.samples.slice(0, 3 - best.samples.length));
          this.patterns.delete(other.id);
        }
      }
    }
  }

  /**
   * Generate React component code.
   */
  private generateComponentCode(pattern: ComponentPattern): string {
    const { name, type, props } = pattern;

    // Generate interface
    const propsInterface = props.length > 0
      ? `interface ${name}Props {\n${props.map(p =>
          `  ${p.name}${p.required ? '' : '?'}: ${this.getTypeScriptType(p.type)};`
        ).join('\n')}\n}`
      : '';

    // Generate component based on type
    let componentBody = '';

    switch (type) {
      case 'hero':
        componentBody = `
  return (
    <section className="relative py-20 px-4 bg-gradient-to-b from-primary-50 to-white">
      <div className="container mx-auto max-w-6xl text-center">
        <h1 className="text-4xl md:text-6xl font-bold text-gray-900 mb-6">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
            {subtitle}
          </p>
        )}
        {ctaText && ctaHref && (
          <a
            href={ctaHref}
            className="inline-block bg-primary-600 text-white px-8 py-3 rounded-lg font-medium hover:bg-primary-700 transition-colors"
          >
            {ctaText}
          </a>
        )}
      </div>
    </section>
  );`;
        break;

      case 'card':
        componentBody = `
  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition-shadow">
      {image && (
        <img src={image} alt={title} className="w-full h-48 object-cover" />
      )}
      <div className="p-6">
        <h3 className="text-xl font-semibold mb-2">{title}</h3>
        {description && (
          <p className="text-gray-600">{description}</p>
        )}
        {href && (
          <a href={href} className="text-primary-600 hover:underline mt-4 inline-block">
            Learn more →
          </a>
        )}
      </div>
    </div>
  );`;
        break;

      case 'feature':
        componentBody = `
  return (
    <div className="text-center p-6">
      {icon && (
        <div className="w-16 h-16 mx-auto mb-4 bg-primary-100 rounded-full flex items-center justify-center">
          <span className="text-2xl">{icon}</span>
        </div>
      )}
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  );`;
        break;

      default:
        componentBody = `
  return (
    <section className="py-12 px-4">
      <div className="container mx-auto max-w-6xl">
        {children}
      </div>
    </section>
  );`;
    }

    const propsArg = props.length > 0
      ? `{ ${props.map(p => p.name).join(', ')} }: ${name}Props`
      : '';

    return `${propsInterface ? propsInterface + '\n\n' : ''}export function ${name}(${propsArg}) {${componentBody}
}`;
  }

  /**
   * Get TypeScript type for prop type.
   */
  private getTypeScriptType(type: ComponentProp['type']): string {
    switch (type) {
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'array':
        return 'unknown[]';
      case 'object':
        return 'React.ReactNode';
      default:
        return 'unknown';
    }
  }
}

/**
 * Create a component extractor.
 */
export function createComponentExtractor(): ComponentExtractor {
  return new ComponentExtractor();
}
