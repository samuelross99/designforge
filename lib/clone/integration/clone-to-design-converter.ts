/**
 * DesignForge Clone to Design Converter
 *
 * Converts extracted clone data to PageDesignSpec format for use
 * in the DesignForge run system.
 *
 * @module designforge/lib/clone/integration/clone-to-design-converter
 */

import { nanoid } from 'nanoid';
import type {
  CloneState,
  ExtractedPage,
  ExtractedBrand,
} from '../../types/clone';
import type {
  PageDesignSpec,
  SectionSpec,
  LayoutSpec,
  ColorDefinition,
  FontSpec,
  TypographySpec,
  ContentSpec,
  UISpec,
  UXSpec,
  AnimationSpec,
} from '../../types/page-designer';

// =============================================================================
// Types
// =============================================================================

export interface ConversionOptions {
  /** Include extracted copy as content */
  includeCopy?: boolean;
  /** Include extracted images */
  includeImages?: boolean;
  /** Include extracted forms */
  includeForms?: boolean;
  /** Generate placeholder sections for missing content */
  generatePlaceholders?: boolean;
  /** Run ID to associate designs with */
  runId?: string;
}

export interface ConversionResult {
  /** Converted page designs */
  pageDesigns: PageDesignSpec[];
  /** Conversion warnings */
  warnings: string[];
  /** Conversion statistics */
  stats: {
    pagesConverted: number;
    sectionsGenerated: number;
    copyBlocksIncluded: number;
    imagesIncluded: number;
  };
}

// =============================================================================
// Converter
// =============================================================================

/**
 * Convert a clone state to PageDesignSpec array.
 */
export function convertCloneToDesigns(
  cloneState: CloneState,
  options: ConversionOptions = {}
): ConversionResult {
  const {
    includeCopy = true,
    includeImages = true,
    includeForms = true,
    generatePlaceholders = true,
    runId,
  } = options;

  const warnings: string[] = [];
  const pageDesigns: PageDesignSpec[] = [];
  let sectionsGenerated = 0;
  let copyBlocksIncluded = 0;
  let imagesIncluded = 0;

  for (const page of cloneState.pages) {
    try {
      const design = convertPageToDesign(
        page,
        cloneState.brand,
        {
          includeCopy,
          includeImages,
          includeForms,
          generatePlaceholders,
        },
        runId
      );

      pageDesigns.push(design);
      sectionsGenerated += design.layout.sections.length;
      copyBlocksIncluded += design.content.copy?.length || 0;
      imagesIncluded += design.content.images?.length || 0;
    } catch (error) {
      warnings.push(
        `Failed to convert page ${page.path}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  return {
    pageDesigns,
    warnings,
    stats: {
      pagesConverted: pageDesigns.length,
      sectionsGenerated,
      copyBlocksIncluded,
      imagesIncluded,
    },
  };
}

/**
 * Convert a single extracted page to PageDesignSpec.
 */
export function convertPageToDesign(
  page: ExtractedPage,
  brand?: ExtractedBrand,
  options: ConversionOptions = {},
  runId?: string
): PageDesignSpec {
  const {
    includeCopy = true,
    includeImages = true,
    includeForms = true,
    generatePlaceholders = true,
  } = options;

  const id = `design-${page.id}`;
  const now = new Date().toISOString();

  // Build layout from extracted sections
  const layout = buildLayoutSpec(page, generatePlaceholders);

  // Build UI spec from brand
  const ui = buildUISpec(brand);

  // Build UX spec from page type and forms
  const ux = buildUXSpec(page, includeForms);

  // Build animation spec with defaults
  const animation = buildAnimationSpec();

  // Build content spec from extracted content
  const content = buildContentSpec(page, includeCopy, includeImages);

  // Map page type to route type
  const pageType = mapPageType(page.type);

  const design: PageDesignSpec = {
    id,
    sitemapPagePath: page.path,
    runId: runId || 'clone-import',

    // Page info
    title: page.title,
    description: page.metadata?.description,
    pageType: pageType as 'landing' | 'content' | 'listing' | 'detail' | 'form' | 'utility' | 'blog' | 'custom',
    purpose: `Cloned from ${page.url}`,

    // Core specs
    layout,
    ui,
    ux,
    animation,
    content,

    // Metadata
    status: 'draft',
    version: 1,
    versionHistory: [],
    feedback: [],

    // Timestamps
    generatedAt: now,
    lastModifiedAt: now,

    // Generation context
    generatedBy: 'clone-converter',
    sourcePhases: ['clone-extraction'],

    // Rationale
    rationale: `Design generated from cloned page: ${page.url}`,
  };

  return design;
}

// =============================================================================
// Layout Builder
// =============================================================================

function buildLayoutSpec(page: ExtractedPage, generatePlaceholders: boolean): LayoutSpec {
  const sections: SectionSpec[] = [];

  // Convert extracted sections to SectionSpec
  if (page.sections && page.sections.length > 0) {
    for (let i = 0; i < page.sections.length; i++) {
      const extracted = page.sections[i];
      const section: SectionSpec = {
        id: extracted.id || `section-${i}`,
        type: mapSectionType(extracted.type),
        name: extracted.type || `Section ${i + 1}`,
        order: i,
        fullWidth: false,
        alignment: 'center',
        componentIds: [],
      };
      sections.push(section);
    }
  } else if (generatePlaceholders) {
    // Generate placeholder sections based on page type
    const placeholders = getPlaceholderSections(page.type);
    sections.push(...placeholders);
  }

  // Determine layout type based on page structure
  const layoutType = determineLayoutType(page, sections);

  return {
    type: layoutType,
    sections,
    breakpoints: getDefaultBreakpoints(),
    grid: {
      type: 'css-grid',
      columns: 12,
      gutter: '1rem',
      maxWidth: '1280px',
    },
    container: {
      maxWidth: '1280px',
      padding: '1rem',
      centered: true,
    },
    rationale: `Layout generated from cloned page: ${page.url}`,
  };
}

function mapSectionType(type: string): SectionSpec['type'] {
  const typeMap: Record<string, SectionSpec['type']> = {
    hero: 'hero',
    header: 'header',
    navigation: 'navigation',
    nav: 'navigation',
    features: 'features',
    feature: 'features',
    benefits: 'benefits',
    benefit: 'benefits',
    testimonials: 'testimonials',
    testimonial: 'testimonials',
    pricing: 'pricing',
    cta: 'cta',
    'call-to-action': 'cta',
    faq: 'faq',
    contact: 'contact',
    form: 'contact',
    footer: 'footer',
    text: 'text',
    content: 'text',
    media: 'media',
    gallery: 'media',
    stats: 'stats',
    statistics: 'stats',
    team: 'team',
    timeline: 'timeline',
    comparison: 'comparison',
    logos: 'logos',
    'logo-cloud': 'logos',
    newsletter: 'newsletter',
    'social-proof': 'social-proof',
    'case-study': 'case-study',
    blog: 'blog-preview',
    sidebar: 'sidebar',
  };

  const normalized = type.toLowerCase().replace(/[^a-z]/g, '-');
  return typeMap[normalized] || 'custom';
}

function determineLayoutType(
  page: ExtractedPage,
  sections: SectionSpec[]
): LayoutSpec['type'] {
  // Check for sidebar
  const hasSidebar = sections.some(s => s.type === 'sidebar');
  if (hasSidebar) {
    return 'two-column';
  }

  // Check for hero sections pattern
  const hasHero = sections.some(s => s.type === 'hero');
  if (hasHero && sections.length > 3) {
    return 'hero-sections';
  }

  // Check for dashboard page type
  if (page.type === 'utility' || page.type === 'listing') {
    return 'dashboard';
  }

  // Check for grid pattern (features, team, etc.)
  const gridSections = sections.filter(s =>
    ['features', 'team', 'logos', 'testimonials'].includes(s.type)
  );
  if (gridSections.length > sections.length / 2) {
    return 'grid';
  }

  return 'single-column';
}

function getPlaceholderSections(pageType: ExtractedPage['type']): SectionSpec[] {
  const sectionTemplates: Record<string, SectionSpec['type'][]> = {
    landing: ['header', 'hero', 'features', 'benefits', 'testimonials', 'cta', 'footer'],
    content: ['header', 'text', 'footer'],
    listing: ['header', 'navigation', 'custom', 'footer'],
    detail: ['header', 'hero', 'text', 'cta', 'footer'],
    form: ['header', 'contact', 'footer'],
    utility: ['header', 'custom', 'footer'],
    blog: ['header', 'text', 'sidebar', 'footer'],
    unknown: ['header', 'custom', 'footer'],
  };

  const types = sectionTemplates[pageType] || sectionTemplates.unknown;

  return types.map((type, i) => ({
    id: `placeholder-${i}`,
    type,
    name: type.charAt(0).toUpperCase() + type.slice(1).replace('-', ' '),
    order: i,
    fullWidth: type === 'hero',
    alignment: 'center' as const,
    componentIds: [],
    designNotes: `Placeholder section for ${type}`,
  }));
}

function getDefaultBreakpoints(): LayoutSpec['breakpoints'] {
  return [
    { name: 'mobile', minWidth: 0, maxWidth: 639, columns: 4, gutter: '0.5rem' },
    { name: 'tablet', minWidth: 640, maxWidth: 1023, columns: 8, gutter: '1rem' },
    { name: 'desktop', minWidth: 1024, maxWidth: 1279, columns: 12, gutter: '1rem' },
    { name: 'wide', minWidth: 1280, columns: 12, gutter: '1.5rem' },
  ];
}

// =============================================================================
// UI Builder
// =============================================================================

function buildUISpec(brand?: ExtractedBrand): UISpec {
  const colors = buildColorPalette(brand);
  const typography = buildTypography(brand);

  return {
    colors,
    typography,
    spacing: buildSpacingScale(brand),
    components: [],
    effects: {
      shadows: brand?.shadows || {},
      borders: {
        radius: brand?.borderRadius || { sm: '0.25rem', md: '0.5rem', lg: '1rem' },
        width: { sm: '1px', md: '2px', lg: '4px' },
      },
    },
  };
}

function buildColorPalette(brand?: ExtractedBrand): UISpec['colors'] {
  const defaultColors: ColorDefinition[] = [
    { name: 'primary', hex: '#3B82F6', purpose: 'primary' },
    { name: 'secondary', hex: '#10B981', purpose: 'secondary' },
    { name: 'background', hex: '#FFFFFF', purpose: 'background' },
    { name: 'text', hex: '#1F2937', purpose: 'text-primary' },
  ];

  if (!brand?.colors) {
    return {
      primary: defaultColors.filter(c => c.purpose === 'primary'),
      neutrals: [
        { name: 'white', hex: '#FFFFFF', purpose: 'background' },
        { name: 'gray-100', hex: '#F3F4F6', purpose: 'surface' },
        { name: 'gray-900', hex: '#111827', purpose: 'text-primary' },
      ],
      semantic: [
        { name: 'success', hex: '#10B981', purpose: 'success' },
        { name: 'warning', hex: '#F59E0B', purpose: 'warning' },
        { name: 'error', hex: '#EF4444', purpose: 'error' },
      ],
      mode: 'light',
    };
  }

  return {
    primary: brand.colors.primary.map((hex, i) => ({
      name: `primary-${i}`,
      hex,
      purpose: i === 0 ? 'primary' : 'custom',
    } as ColorDefinition)),
    neutrals: [
      ...brand.colors.neutral.map((hex, i) => ({
        name: `neutral-${i}`,
        hex,
        purpose: i === 0 ? 'background' : 'surface',
      } as ColorDefinition)),
      ...brand.colors.text.map((hex, i) => ({
        name: `text-${i}`,
        hex,
        purpose: i === 0 ? 'text-primary' : 'text-secondary',
      } as ColorDefinition)),
    ],
    semantic: [
      { name: 'success', hex: '#10B981', purpose: 'success' },
      { name: 'warning', hex: '#F59E0B', purpose: 'warning' },
      { name: 'error', hex: '#EF4444', purpose: 'error' },
    ],
    accents: brand.colors.accent.map((hex, i) => ({
      name: `accent-${i}`,
      hex,
      purpose: 'accent',
    } as ColorDefinition)),
    mode: 'light',
  };
}

function buildTypography(brand?: ExtractedBrand): TypographySpec {
  const defaultFont: FontSpec = {
    family: 'Inter',
    category: 'sans-serif',
    weights: [400, 500, 600, 700],
    source: 'google-fonts',
    fallbacks: ['system-ui', 'sans-serif'],
  };

  if (!brand?.typography?.fonts || brand.typography.fonts.length === 0) {
    return {
      headingFont: defaultFont,
      bodyFont: defaultFont,
      scale: getDefaultTypeScale(),
      baseSize: '16px',
      scaleRatio: 1.25,
    };
  }

  const fonts = brand.typography.fonts;
  const headingFont = fonts[0];
  const bodyFont = fonts.length > 1 ? fonts[1] : fonts[0];

  return {
    headingFont: {
      family: headingFont.family,
      category: 'sans-serif',
      weights: headingFont.weights,
      source: headingFont.source || 'custom',
      url: headingFont.url,
      fallbacks: ['system-ui', 'sans-serif'],
    },
    bodyFont: {
      family: bodyFont.family,
      category: 'sans-serif',
      weights: bodyFont.weights,
      source: bodyFont.source || 'custom',
      url: bodyFont.url,
      fallbacks: ['system-ui', 'sans-serif'],
    },
    scale: getDefaultTypeScale(),
    baseSize: brand.typography.body?.fontSize || '16px',
    scaleRatio: 1.25,
  };
}

function getDefaultTypeScale(): TypographySpec['scale'] {
  return [
    { name: 'h1', fontSize: '3rem', lineHeight: '1.2', fontWeight: 700, fontFamily: 'heading' },
    { name: 'h2', fontSize: '2.25rem', lineHeight: '1.3', fontWeight: 600, fontFamily: 'heading' },
    { name: 'h3', fontSize: '1.875rem', lineHeight: '1.4', fontWeight: 600, fontFamily: 'heading' },
    { name: 'h4', fontSize: '1.5rem', lineHeight: '1.4', fontWeight: 600, fontFamily: 'heading' },
    { name: 'h5', fontSize: '1.25rem', lineHeight: '1.5', fontWeight: 600, fontFamily: 'heading' },
    { name: 'h6', fontSize: '1.125rem', lineHeight: '1.5', fontWeight: 600, fontFamily: 'heading' },
    { name: 'body', fontSize: '1rem', lineHeight: '1.6', fontWeight: 400, fontFamily: 'body' },
    { name: 'small', fontSize: '0.875rem', lineHeight: '1.5', fontWeight: 400, fontFamily: 'body' },
    { name: 'caption', fontSize: '0.75rem', lineHeight: '1.4', fontWeight: 400, fontFamily: 'body' },
  ];
}

function buildSpacingScale(brand?: ExtractedBrand): UISpec['spacing'] {
  if (brand?.spacing) {
    return brand.spacing;
  }

  return {
    xs: '0.25rem',
    sm: '0.5rem',
    md: '1rem',
    lg: '1.5rem',
    xl: '2rem',
    '2xl': '3rem',
    '3xl': '4rem',
  };
}

// =============================================================================
// UX Builder
// =============================================================================

function buildUXSpec(page: ExtractedPage, includeForms: boolean): UXSpec {
  const interactions: UXSpec['interactions'] = [];
  const flows: UXSpec['flows'] = [];

  // Add form interactions if present
  if (includeForms && page.forms && page.forms.length > 0) {
    for (const form of page.forms) {
      interactions.push({
        id: `form-${nanoid(6)}`,
        type: 'form-submit',
        trigger: 'submit',
        target: form.action,
        feedback: 'Show success message',
      });
    }
  }

  // Add default scroll behavior
  interactions.push({
    id: 'scroll-to-top',
    type: 'scroll',
    trigger: 'click',
    target: '#top',
  });

  return {
    interactions,
    flows,
    navigation: {
      type: 'sticky-header',
      mobilePattern: 'hamburger',
    },
    accessibility: {
      skipLinks: true,
      ariaLabels: true,
      focusManagement: true,
      reducedMotion: true,
    },
  };
}

// =============================================================================
// Animation Builder
// =============================================================================

function buildAnimationSpec(): AnimationSpec {
  return {
    pageTransitions: {
      enter: { type: 'fade', duration: 300, easing: 'ease-out' },
      exit: { type: 'fade', duration: 200, easing: 'ease-in' },
    },
    scrollAnimations: [
      {
        id: 'fade-up-on-scroll',
        type: 'fade-up',
        trigger: 'scroll-into-view',
        threshold: 0.2,
        duration: 500,
        stagger: 100,
      },
    ],
    microInteractions: [
      {
        id: 'button-hover',
        type: 'hover',
        target: 'button',
        effect: 'scale',
        scale: 1.02,
        duration: 150,
      },
    ],
    preferences: {
      respectReducedMotion: true,
      defaultDuration: 300,
      defaultEasing: 'ease-out',
    },
  };
}

// =============================================================================
// Content Builder
// =============================================================================

function buildContentSpec(
  page: ExtractedPage,
  includeCopy: boolean,
  includeImages: boolean
): ContentSpec {
  const copy: ContentSpec['copy'] = [];
  const images: ContentSpec['images'] = [];

  // Convert copy blocks
  if (includeCopy && page.copyBlocks) {
    for (const block of page.copyBlocks) {
      copy.push({
        id: block.id,
        type: mapCopyType(block.type),
        content: block.content,
        sectionId: block.selector,
      });
    }
  }

  // Convert images
  if (includeImages && page.images) {
    for (const img of page.images) {
      images.push({
        id: `img-${nanoid(6)}`,
        src: img.localPath || img.src,
        alt: img.alt || '',
        width: img.width,
        height: img.height,
        type: 'photo',
      });
    }
  }

  return {
    copy,
    images,
    videos: [],
    icons: [],
  };
}

function mapCopyType(type: string): 'heading' | 'subheading' | 'body' | 'cta' | 'caption' | 'quote' | 'list-item' {
  const typeMap: Record<string, ContentSpec['copy'][0]['type']> = {
    heading: 'heading',
    paragraph: 'body',
    list: 'list-item',
    quote: 'quote',
    cta: 'cta',
    label: 'caption',
  };
  return typeMap[type] || 'body';
}

// =============================================================================
// Page Type Mapping
// =============================================================================

function mapPageType(type: ExtractedPage['type']): string {
  const typeMap: Record<string, string> = {
    landing: 'landing',
    content: 'content',
    listing: 'listing',
    detail: 'detail',
    form: 'contact',
    utility: 'utility',
    blog: 'blog-post',
    unknown: 'custom',
  };
  return typeMap[type] || 'custom';
}
