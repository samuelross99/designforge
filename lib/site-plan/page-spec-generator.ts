/**
 * DesignForge Page Spec Generator
 *
 * Generates detailed page specifications for each proposed route,
 * including sections, CTAs, content blocks, and SEO requirements.
 *
 * @module designforge/lib/site-plan/page-spec-generator
 */

import {
  ContentBlock,
  ContentBlockType,
  CTASpec,
  PageSpec,
  PageSpecSchema,
  RouteType,
  SEORequirements,
  Sitemap,
  SitemapPage,
  createContentBlock,
  createCTASpec,
} from '../types/site-plan';
import { PAGE_OBJECTIVES } from './sitemap-generator';

// ============================================================================
// Configuration Types
// ============================================================================

/**
 * Configuration for the page spec generator.
 */
export interface PageSpecGeneratorConfig {
  /** Site name for SEO templates */
  siteName?: string;
  /** Base URL for SEO */
  baseUrl?: string;
  /** Default Twitter handle */
  twitterHandle?: string;
  /** Brand keywords to include */
  brandKeywords?: string[];
  /** Custom section templates by route type */
  sectionTemplates?: Partial<Record<RouteType, ContentBlockType[]>>;
}

/**
 * Result of page spec generation.
 */
export interface PageSpecGenerationResult {
  /** Generated page specs */
  pageSpecs: PageSpec[];
  /** Generation timestamp */
  generatedAt: string;
  /** Total sections across all pages */
  totalSections: number;
  /** Total CTAs across all pages */
  totalCTAs: number;
}

// ============================================================================
// Default Section Templates
// ============================================================================

/**
 * Default section templates by route type.
 */
const DEFAULT_SECTION_TEMPLATES: Record<RouteType, ContentBlockType[]> = {
  landing: ['hero', 'features', 'testimonials', 'cta', 'faq'],
  content: ['hero', 'text', 'media', 'cta'],
  listing: ['hero', 'features', 'cta'],
  detail: ['hero', 'text', 'features', 'testimonials', 'cta'],
  form: ['hero', 'contact', 'faq'],
  utility: ['hero', 'text', 'cta'],
  api: [],
  static: [],
};

/**
 * Section configuration with default headings and guidelines.
 */
interface SectionConfig {
  type: ContentBlockType;
  heading: string;
  subheading?: string;
  guidelines: string;
  required: boolean;
}

/**
 * Get section configurations for a page type.
 */
function getSectionConfigs(
  pageType: RouteType,
  pageTitle: string,
  config?: PageSpecGeneratorConfig
): SectionConfig[] {
  const templateTypes =
    config?.sectionTemplates?.[pageType] || DEFAULT_SECTION_TEMPLATES[pageType] || [];

  return templateTypes.map((type, index) => {
    const sectionConfigs: Record<ContentBlockType, Omit<SectionConfig, 'type'>> = {
      hero: {
        heading: pageTitle,
        subheading: 'Main value proposition',
        guidelines: 'Hero section with compelling headline, subheadline, and primary CTA. Include background image or illustration.',
        required: true,
      },
      features: {
        heading: 'Key Features',
        guidelines: 'Grid of 3-6 feature cards with icons, titles, and brief descriptions.',
        required: index < 3,
      },
      testimonials: {
        heading: 'What Our Customers Say',
        guidelines: 'Customer testimonials with photos, names, titles, and quotes. Include 3+ testimonials.',
        required: false,
      },
      pricing: {
        heading: 'Pricing',
        guidelines: 'Pricing tiers with feature comparisons. Include free tier if applicable.',
        required: false,
      },
      cta: {
        heading: 'Get Started Today',
        guidelines: 'Call-to-action section with compelling copy and primary action button.',
        required: true,
      },
      faq: {
        heading: 'Frequently Asked Questions',
        guidelines: 'Accordion of common questions and answers. Include 5-10 FAQs.',
        required: false,
      },
      contact: {
        heading: 'Contact Us',
        guidelines: 'Contact form with name, email, message fields. Include alternative contact methods.',
        required: true,
      },
      text: {
        heading: 'About',
        guidelines: 'Rich text content section with headings, paragraphs, and optional media.',
        required: true,
      },
      media: {
        heading: 'Gallery',
        guidelines: 'Image or video gallery showcasing relevant content.',
        required: false,
      },
      stats: {
        heading: 'By the Numbers',
        guidelines: 'Key statistics and metrics with impactful numbers and labels.',
        required: false,
      },
      team: {
        heading: 'Our Team',
        guidelines: 'Team member grid with photos, names, titles, and optional bios.',
        required: false,
      },
      timeline: {
        heading: 'Our Process',
        guidelines: 'Step-by-step process or timeline showing how things work.',
        required: false,
      },
      comparison: {
        heading: 'Comparison',
        guidelines: 'Feature comparison table or side-by-side comparison.',
        required: false,
      },
      custom: {
        heading: 'Custom Section',
        guidelines: 'Custom section content as needed.',
        required: false,
      },
    };

    const sectionConfig = sectionConfigs[type];
    return {
      type,
      ...sectionConfig,
    };
  });
}

// ============================================================================
// CTA Generation
// ============================================================================

/**
 * Default CTAs by route type.
 */
const DEFAULT_CTAS: Record<RouteType, { primary: { text: string; target: string }; secondary?: { text: string; target: string } }> = {
  landing: {
    primary: { text: 'Get Started', target: '/signup' },
    secondary: { text: 'Learn More', target: '/about' },
  },
  content: {
    primary: { text: 'Contact Us', target: '/contact' },
    secondary: { text: 'View Services', target: '/services' },
  },
  listing: {
    primary: { text: 'View All', target: '#listing' },
    secondary: { text: 'Contact Us', target: '/contact' },
  },
  detail: {
    primary: { text: 'Get Quote', target: '/contact' },
    secondary: { text: 'View Similar', target: '/services' },
  },
  form: {
    primary: { text: 'Submit', target: '#form-submit' },
  },
  utility: {
    primary: { text: 'Go Home', target: '/' },
  },
  api: {
    primary: { text: 'View Docs', target: '/docs' },
  },
  static: {
    primary: { text: 'Go Home', target: '/' },
  },
};

/**
 * Sanitize a path to create a valid ID (no slashes, brackets, or dots).
 */
function sanitizePathForId(path: string): string {
  return path
    .replace(/\//g, '-')
    .replace(/\[/g, '')
    .replace(/\]/g, '')
    .replace(/\./g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '')
    .replace(/-+/g, '-') || 'root';
}

/**
 * Generate CTAs for a page.
 */
function generateCTAs(
  page: SitemapPage,
  pageType: RouteType
): { primary: CTASpec; secondary?: CTASpec } {
  const defaultCTA = DEFAULT_CTAS[pageType] || DEFAULT_CTAS.content;
  const objective = PAGE_OBJECTIVES[pageType];

  // Sanitize path for use in IDs
  const sanitizedPath = sanitizePathForId(page.path);

  // Create primary CTA based on page objective
  const primaryText = determineCTAText(page, pageType, objective.suggestedCTA);
  const primary = createCTASpec(
    `${sanitizedPath}-primary-cta`,
    primaryText,
    defaultCTA.primary.target,
    'primary'
  );

  // Create secondary CTA if available
  let secondary: CTASpec | undefined;
  if (defaultCTA.secondary) {
    secondary = createCTASpec(
      `${sanitizedPath}-secondary-cta`,
      defaultCTA.secondary.text,
      defaultCTA.secondary.target,
      'secondary'
    );
  }

  return { primary, secondary };
}

/**
 * Determine appropriate CTA text based on page context.
 */
function determineCTAText(page: SitemapPage, pageType: RouteType, suggestedCTA: string): string {
  // Use first option from suggested CTAs
  const suggestions = suggestedCTA.split(' / ');

  switch (pageType) {
    case 'landing':
      return suggestions[0] || 'Get Started';
    case 'content':
      return suggestions[0] || 'Learn More';
    case 'listing':
      return suggestions[0] || 'View Details';
    case 'detail':
      return suggestions[0] || 'Get Quote';
    case 'form':
      return suggestions[0] || 'Submit';
    case 'utility':
      return suggestions[0] || 'Continue';
    default:
      return suggestions[0] || 'Learn More';
  }
}

// ============================================================================
// SEO Generation
// ============================================================================

/**
 * Generate SEO requirements for a page.
 */
function generateSEORequirements(
  page: SitemapPage,
  pageType: RouteType,
  config?: PageSpecGeneratorConfig
): SEORequirements {
  const siteName = config?.siteName || 'Website';
  const baseKeywords = config?.brandKeywords || [];

  // Generate title template
  const titleTemplate = page.path === '/'
    ? `${siteName} - ${page.title}`
    : `${page.title} | ${siteName}`;

  // Generate description
  const description = page.description || generateDescription(page, pageType);

  // Generate keywords based on page type
  const pageKeywords = generateKeywords(page, pageType, baseKeywords);

  // Determine structured data types
  const structuredDataTypes = determineStructuredData(pageType, page.path);

  return {
    titleTemplate,
    description,
    keywords: pageKeywords.length > 0 ? pageKeywords : undefined,
    canonicalPattern: page.path,
    ogTitle: titleTemplate,
    ogDescription: description,
    twitterCard: 'summary_large_image',
    structuredDataTypes: structuredDataTypes.length > 0 ? structuredDataTypes : undefined,
  };
}

/**
 * Generate meta description for a page.
 */
function generateDescription(page: SitemapPage, pageType: RouteType): string {
  const objective = PAGE_OBJECTIVES[pageType];

  const templates: Record<RouteType, string> = {
    landing: `Welcome to ${page.title}. ${objective.primaryGoal.charAt(0).toUpperCase() + objective.primaryGoal.slice(1)}.`,
    content: `Learn about ${page.title.toLowerCase()}. Comprehensive information and resources.`,
    listing: `Browse our ${page.title.toLowerCase()}. Find exactly what you need.`,
    detail: `Detailed information about ${page.title.toLowerCase()}. ${objective.primaryGoal.charAt(0).toUpperCase() + objective.primaryGoal.slice(1)}.`,
    form: `${page.title}. Easy and secure submission process.`,
    utility: `${page.title}. Quick access to essential tools and resources.`,
    api: `API endpoint for ${page.title.toLowerCase()}.`,
    static: `${page.title}`,
  };

  return templates[pageType] || `${page.title} - Learn more about our offerings.`;
}

/**
 * Generate keywords for a page.
 */
function generateKeywords(page: SitemapPage, pageType: RouteType, baseKeywords: string[]): string[] {
  const keywords = new Set<string>(baseKeywords);

  // Add page title words as keywords
  page.title.toLowerCase().split(/\s+/).forEach((word) => {
    if (word.length > 3) keywords.add(word);
  });

  // Add type-specific keywords
  const typeKeywords: Record<RouteType, string[]> = {
    landing: ['home', 'welcome', 'start'],
    content: ['information', 'guide', 'learn'],
    listing: ['browse', 'find', 'search'],
    detail: ['details', 'specifications', 'info'],
    form: ['contact', 'submit', 'form'],
    utility: ['tools', 'account', 'settings'],
    api: ['api', 'developer', 'integration'],
    static: [],
  };

  typeKeywords[pageType]?.forEach((kw) => keywords.add(kw));

  return Array.from(keywords).slice(0, 10);
}

/**
 * Determine structured data types for a page.
 */
function determineStructuredData(pageType: RouteType, path: string): string[] {
  const types: string[] = [];

  // Add WebPage for all pages
  types.push('WebPage');

  // Add type-specific structured data
  switch (pageType) {
    case 'landing':
      types.push('Organization');
      break;
    case 'content':
      types.push('Article');
      if (path.includes('about')) types.push('AboutPage');
      if (path.includes('faq')) types.push('FAQPage');
      break;
    case 'listing':
      types.push('ItemList');
      if (path.includes('product')) types.push('ProductCollection');
      break;
    case 'detail':
      if (path.includes('product')) types.push('Product');
      if (path.includes('service')) types.push('Service');
      break;
    case 'form':
      types.push('ContactPage');
      break;
  }

  return types;
}

// ============================================================================
// Page Spec Generation
// ============================================================================

/**
 * Generate page purpose based on type and objectives.
 */
function generatePurpose(page: SitemapPage, pageType: RouteType): string {
  const objective = PAGE_OBJECTIVES[pageType];
  return `${page.title}: ${objective.primaryGoal}. Target metrics: ${objective.metrics.join(', ')}.`;
}

/**
 * Generate a single page spec from a sitemap page.
 */
export function generatePageSpec(
  page: SitemapPage,
  config?: PageSpecGeneratorConfig
): PageSpec {
  const pageType = page.type;

  // Generate sections
  const sectionConfigs = getSectionConfigs(pageType, page.title, config);
  const sections: ContentBlock[] = sectionConfigs.map((sc, index) =>
    createContentBlock(`${sanitizePathForId(page.path)}-section-${index}`, sc.type, index, {
      heading: sc.heading,
      subheading: sc.subheading,
      contentGuidelines: sc.guidelines,
      required: sc.required,
    })
  );

  // Generate CTAs
  const { primary: primaryCTA, secondary } = generateCTAs(page, pageType);
  const secondaryCTAs = secondary ? [secondary] : undefined;

  // Generate SEO requirements
  const seo = generateSEORequirements(page, pageType, config);

  // Generate purpose
  const purpose = generatePurpose(page, pageType);

  // Create page spec
  const pageSpec: PageSpec = {
    path: page.path,
    title: page.title,
    purpose,
    type: pageType,
    sections,
    primaryCTA,
    secondaryCTAs,
    seo,
    contentRequirements: generateContentRequirements(pageType, sections),
    designNotes: generateDesignNotes(pageType),
  };

  // Validate against schema
  return PageSpecSchema.parse(pageSpec);
}

/**
 * Generate content requirements summary.
 */
function generateContentRequirements(pageType: RouteType, sections: ContentBlock[]): string {
  const requirements: string[] = [];

  requirements.push(`Page type: ${pageType}`);
  requirements.push(`Total sections: ${sections.length}`);
  requirements.push(`Required sections: ${sections.filter((s) => s.required).length}`);

  // Add type-specific requirements
  switch (pageType) {
    case 'landing':
      requirements.push('Hero section with compelling value proposition');
      requirements.push('At least 3 feature highlights');
      requirements.push('Social proof (testimonials or logos)');
      break;
    case 'content':
      requirements.push('Clear hierarchical heading structure');
      requirements.push('Supporting images or media');
      requirements.push('Internal links to related content');
      break;
    case 'listing':
      requirements.push('Filterable/sortable list');
      requirements.push('Clear item cards with key info');
      requirements.push('Pagination or infinite scroll');
      break;
    case 'detail':
      requirements.push('Comprehensive information');
      requirements.push('High-quality images/media');
      requirements.push('Clear pricing or next steps');
      break;
    case 'form':
      requirements.push('Minimal required fields');
      requirements.push('Clear labels and validation');
      requirements.push('Privacy policy link');
      break;
  }

  return requirements.join('\n');
}

/**
 * Generate design notes based on page type.
 */
function generateDesignNotes(pageType: RouteType): string {
  const notes: Record<RouteType, string> = {
    landing: 'Use bold typography and ample whitespace. Hero should be above the fold. Mobile-first responsive design.',
    content: 'Readable typography with good line height. Break up long text with images and callouts.',
    listing: 'Grid or list layout with consistent card design. Clear visual hierarchy for filtering/sorting.',
    detail: 'Clean layout with clear sections. Sticky CTA on scroll. Image gallery if applicable.',
    form: 'Clear form layout with inline validation. Progress indicator for multi-step forms.',
    utility: 'Simple, functional design. Clear navigation back to main content.',
    api: 'N/A - API endpoint',
    static: 'N/A - Static asset',
  };

  return notes[pageType] || 'Follow brand guidelines and ensure accessibility.';
}

/**
 * Generate page specs for all pages in a sitemap.
 */
export function generatePageSpecs(
  sitemap: Sitemap,
  config?: PageSpecGeneratorConfig
): PageSpecGenerationResult {
  const pageSpecs: PageSpec[] = [];

  for (const page of sitemap.pages) {
    // Skip API and static routes
    if (page.type === 'api' || page.type === 'static') continue;

    const spec = generatePageSpec(page, config);
    pageSpecs.push(spec);
  }

  // Sort by path for deterministic output
  pageSpecs.sort((a, b) => a.path.localeCompare(b.path));

  // Calculate totals
  const totalSections = pageSpecs.reduce((sum, spec) => sum + spec.sections.length, 0);
  const totalCTAs = pageSpecs.reduce(
    (sum, spec) => sum + 1 + (spec.secondaryCTAs?.length || 0),
    0
  );

  return {
    pageSpecs,
    generatedAt: new Date().toISOString(),
    totalSections,
    totalCTAs,
  };
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Creates a page spec generator instance with cached configuration.
 */
export function createPageSpecGenerator(config?: PageSpecGeneratorConfig) {
  return {
    /**
     * Generate specs for all pages in a sitemap.
     */
    generate: (sitemap: Sitemap) => generatePageSpecs(sitemap, config),

    /**
     * Generate spec for a single page.
     */
    generateSingle: (page: SitemapPage) => generatePageSpec(page, config),

    /**
     * Get default section template for a route type.
     */
    getSectionTemplate: (type: RouteType) =>
      config?.sectionTemplates?.[type] || DEFAULT_SECTION_TEMPLATES[type] || [],

    /**
     * Get all default section templates.
     */
    getAllSectionTemplates: () => DEFAULT_SECTION_TEMPLATES,
  };
}

/**
 * Generates a markdown summary of page specs.
 */
export function summarizePageSpecs(result: PageSpecGenerationResult): string {
  const lines: string[] = [
    '# Page Specifications Summary',
    '',
    `**Total Pages:** ${result.pageSpecs.length}`,
    `**Total Sections:** ${result.totalSections}`,
    `**Total CTAs:** ${result.totalCTAs}`,
    `**Generated At:** ${result.generatedAt}`,
    '',
    '---',
    '',
  ];

  for (const spec of result.pageSpecs) {
    lines.push(`## ${spec.title} (${spec.path})`);
    lines.push('');
    lines.push(`**Type:** ${spec.type}`);
    lines.push(`**Purpose:** ${spec.purpose.split('.')[0]}.`);
    lines.push('');
    lines.push('### Sections');
    for (const section of spec.sections) {
      const requiredBadge = section.required ? ' (required)' : '';
      lines.push(`- **${section.heading || section.type}**${requiredBadge}: ${section.contentGuidelines?.split('.')[0] || 'Standard content'}`);
    }
    lines.push('');
    lines.push('### CTAs');
    lines.push(`- **Primary:** ${spec.primaryCTA.text} → ${spec.primaryCTA.target}`);
    if (spec.secondaryCTAs) {
      for (const cta of spec.secondaryCTAs) {
        lines.push(`- **Secondary:** ${cta.text} → ${cta.target}`);
      }
    }
    lines.push('');
    lines.push('### SEO');
    lines.push(`- **Title:** ${spec.seo.titleTemplate}`);
    lines.push(`- **Description:** ${spec.seo.description.substring(0, 100)}...`);
    if (spec.seo.structuredDataTypes) {
      lines.push(`- **Structured Data:** ${spec.seo.structuredDataTypes.join(', ')}`);
    }
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
