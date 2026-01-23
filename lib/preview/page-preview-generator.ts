/**
 * Page Preview Generator
 *
 * Converts PageDesignSpec into HTML preview pages that can be rendered
 * in the PagePreviewFrame component.
 *
 * @module designforge/lib/preview/page-preview-generator
 */

import type {
  PageDesignSpec,
  LayoutSpec,
  LayoutSection,
  UISpec,
  UXSpec,
  AnimationSpec,
  ContentSpec,
  CopyBlock,
  ImageAsset,
  ComponentSpec,
  ColorToken,
  TypeScaleEntry,
  FontSpec,
  BreakpointConfig,
} from '../types/page-designer';

// =============================================================================
// Types
// =============================================================================

export interface PreviewGeneratorOptions {
  /** Include CSS animations */
  includeAnimations?: boolean;
  /** Include interactive elements */
  includeInteractions?: boolean;
  /** Device viewport (mobile, tablet, desktop) */
  viewport?: 'mobile' | 'tablet' | 'desktop';
  /** Show grid overlay */
  showGrid?: boolean;
  /** Show section markers */
  showSectionMarkers?: boolean;
  /** Placeholder image service */
  placeholderImageUrl?: string;
  /** Base font size in pixels */
  baseFontSize?: number;
}

export interface GeneratedPreview {
  /** Full HTML document */
  html: string;
  /** CSS stylesheet content */
  css: string;
  /** JavaScript for interactions */
  js: string;
  /** Combined HTML document with embedded CSS/JS */
  fullDocument: string;
  /** Generation timestamp */
  generatedAt: string;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_OPTIONS: Required<PreviewGeneratorOptions> = {
  includeAnimations: true,
  includeInteractions: true,
  viewport: 'desktop',
  showGrid: false,
  showSectionMarkers: false,
  placeholderImageUrl: 'https://placehold.co',
  baseFontSize: 16,
};

// =============================================================================
// CSS Generation
// =============================================================================

/**
 * Generate CSS custom properties from UI spec
 */
function generateCSSVariables(ui: UISpec): string {
  const vars: string[] = [];

  // Colors
  if (ui.colorScheme) {
    ui.colorScheme.primary?.forEach((color, i) => {
      vars.push(`  --color-primary-${i}: ${color.value};`);
      if (color.name) vars.push(`  --color-${color.name.toLowerCase().replace(/\s+/g, '-')}: ${color.value};`);
    });
    ui.colorScheme.neutrals?.forEach((color, i) => {
      vars.push(`  --color-neutral-${i}: ${color.value};`);
    });
    ui.colorScheme.semantic?.forEach((color) => {
      vars.push(`  --color-${color.role || color.name?.toLowerCase()}: ${color.value};`);
    });
    if (ui.colorScheme.mode === 'dark') {
      vars.push(`  --bg-default: var(--color-neutral-9, #0a0a0a);`);
      vars.push(`  --text-default: var(--color-neutral-1, #fafafa);`);
    } else {
      vars.push(`  --bg-default: var(--color-neutral-0, #ffffff);`);
      vars.push(`  --text-default: var(--color-neutral-9, #0a0a0a);`);
    }
  }

  // Typography
  if (ui.typography) {
    vars.push(`  --font-heading: ${ui.typography.headingFont?.family || 'system-ui'}, ${ui.typography.headingFont?.fallbacks?.join(', ') || 'sans-serif'};`);
    vars.push(`  --font-body: ${ui.typography.bodyFont?.family || 'system-ui'}, ${ui.typography.bodyFont?.fallbacks?.join(', ') || 'sans-serif'};`);
    vars.push(`  --font-size-base: ${ui.typography.baseFontSize || '16px'};`);
    vars.push(`  --type-scale-ratio: ${ui.typography.scaleRatio || 1.25};`);

    ui.typography.scale?.forEach((entry) => {
      const sizeVar = `--font-size-${entry.name.toLowerCase().replace(/\s+/g, '-')}`;
      vars.push(`  ${sizeVar}: ${entry.size};`);
      if (entry.lineHeight) vars.push(`  ${sizeVar}-lh: ${entry.lineHeight};`);
    });
  }

  // Spacing
  if (ui.spacing) {
    vars.push(`  --space-unit: ${ui.spacing.baseUnit || '4px'};`);
    Object.entries(ui.spacing.scale || {}).forEach(([key, value]) => {
      vars.push(`  --space-${key}: ${value};`);
    });
    if (ui.spacing.tokens) {
      Object.entries(ui.spacing.tokens).forEach(([key, value]) => {
        const cssKey = key.replace(/([A-Z])/g, '-$1').toLowerCase();
        vars.push(`  --${cssKey}: ${value};`);
      });
    }
  }

  return `:root {\n${vars.join('\n')}\n}`;
}

/**
 * Generate base CSS styles
 */
function generateBaseCSS(ui: UISpec, options: Required<PreviewGeneratorOptions>): string {
  return `
/* Base Styles */
*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html {
  font-size: ${options.baseFontSize}px;
  scroll-behavior: smooth;
}

body {
  font-family: var(--font-body);
  font-size: var(--font-size-base);
  line-height: 1.6;
  color: var(--text-default);
  background-color: var(--bg-default);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

img, video {
  max-width: 100%;
  height: auto;
  display: block;
}

a {
  color: var(--color-primary-5, #6366f1);
  text-decoration: none;
  transition: color 0.2s ease;
}

a:hover {
  color: var(--color-primary-6, #4f46e5);
}

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-heading);
  font-weight: 600;
  line-height: 1.2;
  margin-bottom: 0.5em;
}

h1 { font-size: var(--font-size-h1, 3rem); }
h2 { font-size: var(--font-size-h2, 2.25rem); }
h3 { font-size: var(--font-size-h3, 1.5rem); }
h4 { font-size: var(--font-size-h4, 1.25rem); }
h5 { font-size: var(--font-size-h5, 1.125rem); }
h6 { font-size: var(--font-size-h6, 1rem); }

p {
  margin-bottom: 1em;
}

/* Container */
.container {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 0 var(--container-padding, 1rem);
}

/* Section base */
.section {
  padding: var(--section-gap, 4rem) 0;
}

/* Grid utilities */
.grid {
  display: grid;
  gap: var(--component-gap, 2rem);
}

.grid-2 { grid-template-columns: repeat(2, 1fr); }
.grid-3 { grid-template-columns: repeat(3, 1fr); }
.grid-4 { grid-template-columns: repeat(4, 1fr); }

@media (max-width: 1024px) {
  .grid-3, .grid-4 { grid-template-columns: repeat(2, 1fr); }
}

@media (max-width: 640px) {
  .grid-2, .grid-3, .grid-4 { grid-template-columns: 1fr; }
}

/* Flexbox utilities */
.flex { display: flex; }
.flex-col { flex-direction: column; }
.items-center { align-items: center; }
.justify-center { justify-content: center; }
.justify-between { justify-content: space-between; }
.gap-4 { gap: 1rem; }
.gap-8 { gap: 2rem; }

/* Text utilities */
.text-center { text-align: center; }
.text-left { text-align: left; }
.text-right { text-align: right; }
.text-muted { color: var(--color-neutral-5, #6b7280); }
.text-small { font-size: 0.875rem; }

/* Button styles */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--button-padding, 0.75rem 1.5rem);
  border-radius: 0.5rem;
  font-weight: 500;
  font-size: 0.875rem;
  line-height: 1;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
  text-decoration: none;
}

.btn-primary {
  background-color: var(--color-primary-5, #6366f1);
  color: white;
}

.btn-primary:hover {
  background-color: var(--color-primary-6, #4f46e5);
  transform: translateY(-1px);
}

.btn-secondary {
  background-color: transparent;
  border: 1px solid var(--color-neutral-3, #d1d5db);
  color: var(--text-default);
}

.btn-secondary:hover {
  border-color: var(--color-primary-5, #6366f1);
  color: var(--color-primary-5, #6366f1);
}

/* Card styles */
.card {
  background: var(--bg-default);
  border: 1px solid var(--color-neutral-2, #e5e7eb);
  border-radius: 0.75rem;
  padding: var(--card-padding, 1.5rem);
  transition: box-shadow 0.2s ease;
}

.card:hover {
  box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1);
}

/* Input styles */
.input {
  width: 100%;
  padding: var(--input-padding, 0.75rem 1rem);
  border: 1px solid var(--color-neutral-3, #d1d5db);
  border-radius: 0.5rem;
  font-size: 1rem;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.input:focus {
  outline: none;
  border-color: var(--color-primary-5, #6366f1);
  box-shadow: 0 0 0 3px var(--color-primary-1, #eef2ff);
}
`;
}

/**
 * Generate animation CSS
 */
function generateAnimationCSS(animation: AnimationSpec): string {
  if (!animation) return '';

  const styles: string[] = [];

  // Scroll animations
  animation.scrollAnimations?.forEach((anim) => {
    styles.push(`
/* Scroll Animation: ${anim.name || anim.trigger} */
[data-scroll-animate="${anim.trigger}"] {
  opacity: 0;
  transform: translateY(${anim.type === 'fade-in' || anim.type === 'slide-up' ? '20px' : '0'});
  transition: opacity ${anim.duration || 600}ms ${anim.easing || 'ease-out'},
              transform ${anim.duration || 600}ms ${anim.easing || 'ease-out'};
}

[data-scroll-animate="${anim.trigger}"].visible {
  opacity: 1;
  transform: translateY(0);
}
`);
  });

  // Micro-interactions
  animation.microInteractions?.forEach((micro) => {
    if (micro.trigger === 'hover') {
      styles.push(`
/* Micro-interaction: ${micro.type} on hover */
.micro-${micro.type} {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.micro-${micro.type}:hover {
  ${micro.type === 'scale-up' ? 'transform: scale(1.02);' : ''}
  ${micro.type === 'lift' ? 'transform: translateY(-2px); box-shadow: 0 4px 12px -2px rgba(0,0,0,0.15);' : ''}
}
`);
    }
  });

  // Loading states
  animation.loadingStates?.forEach((state) => {
    if (state.type === 'skeleton') {
      styles.push(`
/* Loading skeleton */
.skeleton {
  background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
  background-size: 200% 100%;
  animation: skeleton-loading 1.5s ease-in-out infinite;
  border-radius: 4px;
}

@keyframes skeleton-loading {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
`);
    }
    if (state.type === 'spinner') {
      styles.push(`
/* Loading spinner */
.spinner {
  width: 24px;
  height: 24px;
  border: 2px solid var(--color-neutral-2, #e5e7eb);
  border-top-color: var(--color-primary-5, #6366f1);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
`);
    }
  });

  return styles.join('\n');
}

/**
 * Generate responsive CSS
 */
function generateResponsiveCSS(breakpoints: BreakpointConfig[] | undefined): string {
  if (!breakpoints?.length) return '';

  const mobile = breakpoints.find(b => b.name === 'mobile');
  const tablet = breakpoints.find(b => b.name === 'tablet');

  return `
/* Responsive styles */
@media (max-width: ${tablet?.maxWidth || 1023}px) {
  .hide-tablet { display: none; }
  .container { padding: 0 1.5rem; }
  h1 { font-size: 2.25rem; }
  h2 { font-size: 1.75rem; }
}

@media (max-width: ${mobile?.maxWidth || 639}px) {
  .hide-mobile { display: none; }
  .container { padding: 0 1rem; }
  h1 { font-size: 1.875rem; }
  h2 { font-size: 1.5rem; }
  .section { padding: 2.5rem 0; }
}
`;
}

/**
 * Generate debug/overlay CSS
 */
function generateDebugCSS(options: Required<PreviewGeneratorOptions>): string {
  const styles: string[] = [];

  if (options.showGrid) {
    styles.push(`
/* Grid overlay */
body::before {
  content: '';
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  max-width: 1280px;
  height: 100%;
  background-image: repeating-linear-gradient(
    90deg,
    rgba(147, 51, 234, 0.05) 0px,
    rgba(147, 51, 234, 0.05) calc((100% - 11 * 20px) / 12),
    transparent calc((100% - 11 * 20px) / 12),
    transparent calc((100% - 11 * 20px) / 12 + 20px)
  );
  pointer-events: none;
  z-index: 9999;
}
`);
  }

  if (options.showSectionMarkers) {
    styles.push(`
/* Section markers */
.section {
  position: relative;
}

.section::before {
  content: attr(data-section-id);
  position: absolute;
  top: 0;
  left: 0;
  background: rgba(147, 51, 234, 0.9);
  color: white;
  padding: 2px 8px;
  font-size: 10px;
  font-family: monospace;
  z-index: 9999;
}
`);
  }

  return styles.join('\n');
}

// =============================================================================
// HTML Generation
// =============================================================================

/**
 * Generate placeholder image URL
 */
function getPlaceholderImage(
  width: number,
  height: number,
  text?: string,
  baseUrl: string = 'https://placehold.co'
): string {
  const label = text ? `?text=${encodeURIComponent(text)}` : '';
  return `${baseUrl}/${width}x${height}/1f2937/ffffff${label}`;
}

/**
 * Generate section HTML
 */
function generateSectionHTML(
  section: LayoutSection,
  content: ContentSpec,
  options: Required<PreviewGeneratorOptions>
): string {
  const sectionId = section.id || `section-${Math.random().toString(36).slice(2, 7)}`;
  const bgClass = section.style?.background ? `style="background: ${section.style.background};"` : '';

  // Find copy and images for this section
  const sectionCopy = content.copy?.filter(c => c.sectionId === section.id) || [];
  const sectionImages = content.images?.filter(i => i.sectionId === section.id) || [];

  // Generate content based on section type
  let innerContent = '';

  switch (section.type) {
    case 'hero':
      innerContent = generateHeroHTML(sectionCopy, sectionImages, options);
      break;
    case 'features':
    case 'feature-grid':
      innerContent = generateFeaturesHTML(sectionCopy, sectionImages, section.content, options);
      break;
    case 'testimonials':
      innerContent = generateTestimonialsHTML(sectionCopy, sectionImages, section.content, options);
      break;
    case 'cta':
      innerContent = generateCTAHTML(sectionCopy, options);
      break;
    case 'content':
    case 'rich-text':
      innerContent = generateContentHTML(sectionCopy, sectionImages, options);
      break;
    case 'pricing':
      innerContent = generatePricingHTML(sectionCopy, section.content, options);
      break;
    case 'contact':
    case 'form':
      innerContent = generateFormHTML(sectionCopy, options);
      break;
    case 'gallery':
      innerContent = generateGalleryHTML(sectionImages, options);
      break;
    case 'stats':
      innerContent = generateStatsHTML(sectionCopy, options);
      break;
    case 'team':
      innerContent = generateTeamHTML(sectionCopy, sectionImages, section.content, options);
      break;
    case 'faq':
      innerContent = generateFAQHTML(sectionCopy, section.content, options);
      break;
    default:
      innerContent = generateGenericSectionHTML(section, sectionCopy, sectionImages, options);
  }

  return `
<section id="${sectionId}" class="section section-${section.type}" data-section-id="${section.id || section.type}" ${bgClass}>
  <div class="container">
    ${innerContent}
  </div>
</section>`;
}

function generateHeroHTML(
  copy: CopyBlock[],
  images: ImageAsset[],
  options: Required<PreviewGeneratorOptions>
): string {
  const headline = copy.find(c => c.type === 'headline')?.text || 'Welcome to Our Site';
  const subheadline = copy.find(c => c.type === 'subheadline')?.text || '';
  const bodyCopy = copy.find(c => c.type === 'body')?.text || '';
  const ctaText = copy.find(c => c.type === 'cta')?.text || 'Get Started';
  const secondaryCta = copy.find(c => c.type === 'secondary-cta')?.text;
  const heroImage = images[0];

  const imageUrl = heroImage?.generatedUrl || heroImage?.sourceUrl ||
    getPlaceholderImage(1200, 800, 'Hero Image', options.placeholderImageUrl);

  return `
<div class="flex flex-col gap-8 items-center text-center" style="min-height: 70vh; padding: 4rem 0;" data-scroll-animate="hero">
  <div style="max-width: 800px;">
    <h1 style="font-size: 3.5rem; font-weight: 700; line-height: 1.1; margin-bottom: 1.5rem;">${headline}</h1>
    ${subheadline ? `<p style="font-size: 1.5rem; color: var(--color-neutral-5); margin-bottom: 1.5rem;">${subheadline}</p>` : ''}
    ${bodyCopy ? `<p style="font-size: 1.125rem; color: var(--color-neutral-6); margin-bottom: 2rem;">${bodyCopy}</p>` : ''}
    <div class="flex gap-4 justify-center">
      <a href="#" class="btn btn-primary">${ctaText}</a>
      ${secondaryCta ? `<a href="#" class="btn btn-secondary">${secondaryCta}</a>` : ''}
    </div>
  </div>
  <img src="${imageUrl}" alt="${heroImage?.alt || 'Hero image'}" style="border-radius: 1rem; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25); max-width: 100%;" loading="lazy" />
</div>`;
}

function generateFeaturesHTML(
  copy: CopyBlock[],
  images: ImageAsset[],
  content: any,
  options: Required<PreviewGeneratorOptions>
): string {
  const sectionTitle = copy.find(c => c.type === 'headline')?.text || 'Features';
  const sectionSubtitle = copy.find(c => c.type === 'subheadline')?.text || '';
  const features = content?.items || [];

  if (features.length === 0) {
    // Generate placeholder features
    return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
  ${sectionSubtitle ? `<p class="text-muted">${sectionSubtitle}</p>` : ''}
</div>
<div class="grid grid-3">
  ${[1, 2, 3].map(i => `
  <div class="card micro-lift" data-scroll-animate="feature-${i}">
    <div style="width: 48px; height: 48px; background: var(--color-primary-1, #eef2ff); border-radius: 0.75rem; margin-bottom: 1rem; display: flex; align-items: center; justify-content: center;">
      <span style="font-size: 1.5rem;">✨</span>
    </div>
    <h3 style="font-size: 1.25rem; margin-bottom: 0.5rem;">Feature ${i}</h3>
    <p class="text-muted">Description of feature ${i} goes here. Highlight the key benefits.</p>
  </div>
  `).join('')}
</div>`;
  }

  return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
  ${sectionSubtitle ? `<p class="text-muted">${sectionSubtitle}</p>` : ''}
</div>
<div class="grid grid-${Math.min(features.length, 4)}">
  ${features.map((f: any, i: number) => `
  <div class="card micro-lift" data-scroll-animate="feature-${i}">
    <div style="width: 48px; height: 48px; background: var(--color-primary-1, #eef2ff); border-radius: 0.75rem; margin-bottom: 1rem; display: flex; align-items: center; justify-content: center;">
      <span style="font-size: 1.5rem;">${f.icon || '✨'}</span>
    </div>
    <h3 style="font-size: 1.25rem; margin-bottom: 0.5rem;">${f.title || `Feature ${i + 1}`}</h3>
    <p class="text-muted">${f.description || 'Feature description'}</p>
  </div>
  `).join('')}
</div>`;
}

function generateTestimonialsHTML(
  copy: CopyBlock[],
  images: ImageAsset[],
  content: any,
  options: Required<PreviewGeneratorOptions>
): string {
  const sectionTitle = copy.find(c => c.type === 'headline')?.text || 'What Our Customers Say';
  const testimonials = content?.items || [];

  if (testimonials.length === 0) {
    return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
</div>
<div class="grid grid-3">
  ${[1, 2, 3].map(i => `
  <div class="card" data-scroll-animate="testimonial-${i}">
    <p style="font-style: italic; margin-bottom: 1.5rem;">"This product has transformed how we work. Highly recommended!"</p>
    <div class="flex items-center gap-4">
      <img src="${getPlaceholderImage(48, 48, '', options.placeholderImageUrl)}" alt="Customer ${i}" style="width: 48px; height: 48px; border-radius: 50%;" />
      <div>
        <div style="font-weight: 600;">Customer Name ${i}</div>
        <div class="text-small text-muted">Position, Company</div>
      </div>
    </div>
  </div>
  `).join('')}
</div>`;
  }

  return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
</div>
<div class="grid grid-${Math.min(testimonials.length, 3)}">
  ${testimonials.map((t: any, i: number) => `
  <div class="card" data-scroll-animate="testimonial-${i}">
    <p style="font-style: italic; margin-bottom: 1.5rem;">"${t.quote || 'Great experience!'}"</p>
    <div class="flex items-center gap-4">
      <img src="${t.avatar || getPlaceholderImage(48, 48, '', options.placeholderImageUrl)}" alt="${t.name || 'Customer'}" style="width: 48px; height: 48px; border-radius: 50%;" />
      <div>
        <div style="font-weight: 600;">${t.name || 'Customer Name'}</div>
        <div class="text-small text-muted">${t.title || ''} ${t.company ? `, ${t.company}` : ''}</div>
      </div>
    </div>
  </div>
  `).join('')}
</div>`;
}

function generateCTAHTML(copy: CopyBlock[], options: Required<PreviewGeneratorOptions>): string {
  const headline = copy.find(c => c.type === 'headline')?.text || 'Ready to Get Started?';
  const subheadline = copy.find(c => c.type === 'subheadline')?.text || 'Join thousands of satisfied customers today.';
  const ctaText = copy.find(c => c.type === 'cta')?.text || 'Start Free Trial';

  return `
<div style="background: var(--color-primary-5, #6366f1); color: white; padding: 4rem; border-radius: 1rem; text-align: center;" data-scroll-animate="cta">
  <h2 style="color: white; margin-bottom: 1rem;">${headline}</h2>
  <p style="color: rgba(255,255,255,0.8); margin-bottom: 2rem; font-size: 1.125rem;">${subheadline}</p>
  <a href="#" class="btn" style="background: white; color: var(--color-primary-6, #4f46e5);">${ctaText}</a>
</div>`;
}

function generateContentHTML(
  copy: CopyBlock[],
  images: ImageAsset[],
  options: Required<PreviewGeneratorOptions>
): string {
  const headline = copy.find(c => c.type === 'headline')?.text;
  const bodyBlocks = copy.filter(c => c.type === 'body');

  return `
<div style="max-width: 768px; margin: 0 auto;" data-scroll-animate="content">
  ${headline ? `<h2 style="margin-bottom: 2rem;">${headline}</h2>` : ''}
  ${bodyBlocks.map(b => `<p>${b.text}</p>`).join('')}
  ${images.length > 0 ? `
  <figure style="margin: 2rem 0;">
    <img src="${images[0].generatedUrl || images[0].sourceUrl || getPlaceholderImage(800, 450, 'Image', options.placeholderImageUrl)}" alt="${images[0].alt || 'Content image'}" style="border-radius: 0.5rem;" />
    ${images[0].caption ? `<figcaption class="text-small text-muted text-center" style="margin-top: 0.5rem;">${images[0].caption}</figcaption>` : ''}
  </figure>` : ''}
</div>`;
}

function generatePricingHTML(copy: CopyBlock[], content: any, options: Required<PreviewGeneratorOptions>): string {
  const sectionTitle = copy.find(c => c.type === 'headline')?.text || 'Pricing';
  const plans = content?.items || [];

  if (plans.length === 0) {
    return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
</div>
<div class="grid grid-3">
  ${['Basic', 'Pro', 'Enterprise'].map((name, i) => `
  <div class="card text-center ${i === 1 ? 'micro-lift' : ''}" style="${i === 1 ? 'border-color: var(--color-primary-5);' : ''}" data-scroll-animate="pricing-${i}">
    <h3>${name}</h3>
    <div style="font-size: 3rem; font-weight: 700; margin: 1rem 0;">$${(i + 1) * 29}</div>
    <p class="text-muted">per month</p>
    <ul style="text-align: left; margin: 1.5rem 0; list-style: none;">
      ${Array(3 + i).fill(0).map(() => `<li style="padding: 0.5rem 0; border-bottom: 1px solid var(--color-neutral-2);">✓ Feature included</li>`).join('')}
    </ul>
    <a href="#" class="btn ${i === 1 ? 'btn-primary' : 'btn-secondary'}" style="width: 100%;">Choose ${name}</a>
  </div>
  `).join('')}
</div>`;
  }

  return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${sectionTitle}</h2>
</div>
<div class="grid grid-${Math.min(plans.length, 4)}">
  ${plans.map((plan: any, i: number) => `
  <div class="card text-center ${plan.featured ? 'micro-lift' : ''}" style="${plan.featured ? 'border-color: var(--color-primary-5);' : ''}" data-scroll-animate="pricing-${i}">
    <h3>${plan.name || `Plan ${i + 1}`}</h3>
    <div style="font-size: 3rem; font-weight: 700; margin: 1rem 0;">${plan.price || '$0'}</div>
    <p class="text-muted">${plan.period || 'per month'}</p>
    ${plan.features?.length ? `
    <ul style="text-align: left; margin: 1.5rem 0; list-style: none;">
      ${plan.features.map((f: string) => `<li style="padding: 0.5rem 0; border-bottom: 1px solid var(--color-neutral-2);">✓ ${f}</li>`).join('')}
    </ul>` : ''}
    <a href="#" class="btn ${plan.featured ? 'btn-primary' : 'btn-secondary'}" style="width: 100%;">${plan.cta || 'Choose Plan'}</a>
  </div>
  `).join('')}
</div>`;
}

function generateFormHTML(copy: CopyBlock[], options: Required<PreviewGeneratorOptions>): string {
  const headline = copy.find(c => c.type === 'headline')?.text || 'Contact Us';
  const subheadline = copy.find(c => c.type === 'subheadline')?.text || "We'd love to hear from you.";

  return `
<div style="max-width: 600px; margin: 0 auto;" data-scroll-animate="form">
  <div class="text-center" style="margin-bottom: 2rem;">
    <h2>${headline}</h2>
    <p class="text-muted">${subheadline}</p>
  </div>
  <form class="flex flex-col gap-4">
    <div class="grid grid-2">
      <div>
        <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">First Name</label>
        <input type="text" class="input" placeholder="John" />
      </div>
      <div>
        <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Last Name</label>
        <input type="text" class="input" placeholder="Doe" />
      </div>
    </div>
    <div>
      <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Email</label>
      <input type="email" class="input" placeholder="john@example.com" />
    </div>
    <div>
      <label style="display: block; margin-bottom: 0.5rem; font-weight: 500;">Message</label>
      <textarea class="input" rows="4" placeholder="Your message..."></textarea>
    </div>
    <button type="submit" class="btn btn-primary">Send Message</button>
  </form>
</div>`;
}

function generateGalleryHTML(images: ImageAsset[], options: Required<PreviewGeneratorOptions>): string {
  const displayImages = images.length > 0 ? images : Array(6).fill(null).map((_, i) => ({
    id: `placeholder-${i}`,
    generatedUrl: getPlaceholderImage(400, 300, `Image ${i + 1}`, options.placeholderImageUrl),
    alt: `Gallery image ${i + 1}`,
  }));

  return `
<div class="grid grid-3">
  ${displayImages.map((img: any, i: number) => `
  <div class="card micro-lift" style="padding: 0; overflow: hidden;" data-scroll-animate="gallery-${i}">
    <img src="${img.generatedUrl || img.sourceUrl || getPlaceholderImage(400, 300, '', options.placeholderImageUrl)}" alt="${img.alt || `Image ${i + 1}`}" style="width: 100%; height: 200px; object-fit: cover;" loading="lazy" />
  </div>
  `).join('')}
</div>`;
}

function generateStatsHTML(copy: CopyBlock[], options: Required<PreviewGeneratorOptions>): string {
  const headline = copy.find(c => c.type === 'headline')?.text;
  const stats = copy.filter(c => c.type === 'stat');

  const displayStats = stats.length > 0 ? stats : [
    { text: '10K+', metadata: { label: 'Customers' } },
    { text: '99.9%', metadata: { label: 'Uptime' } },
    { text: '24/7', metadata: { label: 'Support' } },
    { text: '50+', metadata: { label: 'Countries' } },
  ];

  return `
${headline ? `<div class="text-center" style="margin-bottom: 3rem;"><h2>${headline}</h2></div>` : ''}
<div class="grid grid-4 text-center">
  ${displayStats.map((stat: any, i: number) => `
  <div data-scroll-animate="stat-${i}">
    <div style="font-size: 3rem; font-weight: 700; color: var(--color-primary-5);">${stat.text}</div>
    <div class="text-muted">${stat.metadata?.label || 'Stat'}</div>
  </div>
  `).join('')}
</div>`;
}

function generateTeamHTML(
  copy: CopyBlock[],
  images: ImageAsset[],
  content: any,
  options: Required<PreviewGeneratorOptions>
): string {
  const headline = copy.find(c => c.type === 'headline')?.text || 'Meet Our Team';
  const members = content?.items || [];

  if (members.length === 0) {
    return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${headline}</h2>
</div>
<div class="grid grid-4">
  ${[1, 2, 3, 4].map(i => `
  <div class="text-center" data-scroll-animate="team-${i}">
    <img src="${getPlaceholderImage(200, 200, '', options.placeholderImageUrl)}" alt="Team member ${i}" style="width: 150px; height: 150px; border-radius: 50%; margin: 0 auto 1rem;" />
    <h4>Team Member ${i}</h4>
    <p class="text-small text-muted">Role / Position</p>
  </div>
  `).join('')}
</div>`;
  }

  return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${headline}</h2>
</div>
<div class="grid grid-${Math.min(members.length, 4)}">
  ${members.map((member: any, i: number) => `
  <div class="text-center" data-scroll-animate="team-${i}">
    <img src="${member.avatar || getPlaceholderImage(200, 200, '', options.placeholderImageUrl)}" alt="${member.name || 'Team member'}" style="width: 150px; height: 150px; border-radius: 50%; margin: 0 auto 1rem; object-fit: cover;" />
    <h4>${member.name || `Team Member ${i + 1}`}</h4>
    <p class="text-small text-muted">${member.role || 'Role'}</p>
  </div>
  `).join('')}
</div>`;
}

function generateFAQHTML(copy: CopyBlock[], content: any, options: Required<PreviewGeneratorOptions>): string {
  const headline = copy.find(c => c.type === 'headline')?.text || 'Frequently Asked Questions';
  const faqs = content?.items || [];

  if (faqs.length === 0) {
    return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${headline}</h2>
</div>
<div style="max-width: 768px; margin: 0 auto;">
  ${[1, 2, 3, 4].map(i => `
  <details class="card" style="margin-bottom: 1rem; cursor: pointer;" data-scroll-animate="faq-${i}">
    <summary style="font-weight: 600; padding: 0.5rem 0;">Question ${i}: What is this about?</summary>
    <p style="margin-top: 1rem; color: var(--color-neutral-6);">This is the answer to question ${i}. It provides helpful information to our users.</p>
  </details>
  `).join('')}
</div>`;
  }

  return `
<div class="text-center" style="margin-bottom: 3rem;">
  <h2>${headline}</h2>
</div>
<div style="max-width: 768px; margin: 0 auto;">
  ${faqs.map((faq: any, i: number) => `
  <details class="card" style="margin-bottom: 1rem; cursor: pointer;" data-scroll-animate="faq-${i}">
    <summary style="font-weight: 600; padding: 0.5rem 0;">${faq.question || `Question ${i + 1}`}</summary>
    <p style="margin-top: 1rem; color: var(--color-neutral-6);">${faq.answer || 'Answer text'}</p>
  </details>
  `).join('')}
</div>`;
}

function generateGenericSectionHTML(
  section: LayoutSection,
  copy: CopyBlock[],
  images: ImageAsset[],
  options: Required<PreviewGeneratorOptions>
): string {
  const headline = copy.find(c => c.type === 'headline')?.text || section.type;
  const body = copy.find(c => c.type === 'body')?.text || '';

  return `
<div class="text-center" data-scroll-animate="${section.type}">
  <h2>${headline}</h2>
  ${body ? `<p class="text-muted" style="max-width: 600px; margin: 0 auto;">${body}</p>` : ''}
  ${images[0] ? `
  <img src="${images[0].generatedUrl || images[0].sourceUrl || getPlaceholderImage(800, 400, section.type, options.placeholderImageUrl)}" alt="${images[0].alt || section.type}" style="margin-top: 2rem; border-radius: 0.75rem;" />` : ''}
</div>`;
}

/**
 * Generate navigation HTML
 */
function generateNavHTML(ux: UXSpec, copy: CopyBlock[]): string {
  const brandName = copy.find(c => c.type === 'brand-name')?.text || 'Brand';
  const navItems = ux.navigation?.items || [];

  return `
<nav style="position: sticky; top: 0; background: var(--bg-default); border-bottom: 1px solid var(--color-neutral-2, #e5e7eb); z-index: 100;">
  <div class="container flex items-center justify-between" style="height: 64px;">
    <a href="/" style="font-weight: 700; font-size: 1.25rem; color: var(--text-default);">${brandName}</a>
    <div class="flex items-center gap-8 hide-mobile">
      ${navItems.slice(0, 5).map((item: any) => `
      <a href="${item.href || '#'}" style="font-size: 0.875rem;">${item.label}</a>
      `).join('')}
    </div>
    <div class="flex items-center gap-4">
      <a href="#" class="btn btn-primary text-small">Get Started</a>
    </div>
  </div>
</nav>`;
}

/**
 * Generate footer HTML
 */
function generateFooterHTML(copy: CopyBlock[]): string {
  const brandName = copy.find(c => c.type === 'brand-name')?.text || 'Brand';
  const copyright = copy.find(c => c.type === 'copyright')?.text || `© ${new Date().getFullYear()} ${brandName}. All rights reserved.`;

  return `
<footer style="background: var(--color-neutral-9, #0a0a0a); color: var(--color-neutral-4, #9ca3af); padding: 4rem 0 2rem;">
  <div class="container">
    <div class="grid grid-4" style="margin-bottom: 3rem;">
      <div>
        <div style="font-weight: 700; font-size: 1.25rem; color: white; margin-bottom: 1rem;">${brandName}</div>
        <p class="text-small">Building the future, one pixel at a time.</p>
      </div>
      ${['Product', 'Company', 'Resources'].map(section => `
      <div>
        <div style="font-weight: 600; color: white; margin-bottom: 1rem;">${section}</div>
        <ul style="list-style: none;">
          ${['Link 1', 'Link 2', 'Link 3'].map(link => `
          <li style="margin-bottom: 0.5rem;"><a href="#" style="color: var(--color-neutral-4); font-size: 0.875rem;">${link}</a></li>
          `).join('')}
        </ul>
      </div>
      `).join('')}
    </div>
    <div style="border-top: 1px solid var(--color-neutral-8, #1f2937); padding-top: 2rem; text-align: center;">
      <p class="text-small">${copyright}</p>
    </div>
  </div>
</footer>`;
}

// =============================================================================
// JavaScript Generation
// =============================================================================

/**
 * Generate interactive JavaScript
 */
function generateJS(animation: AnimationSpec, options: Required<PreviewGeneratorOptions>): string {
  if (!options.includeInteractions) return '';

  return `
// Scroll animation observer
document.addEventListener('DOMContentLoaded', function() {
  const animatedElements = document.querySelectorAll('[data-scroll-animate]');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        // Optionally unobserve after animating
        // observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
  });

  animatedElements.forEach(el => observer.observe(el));

  // Smooth scroll for anchor links
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      e.preventDefault();
      const target = document.querySelector(this.getAttribute('href'));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
});
`;
}

// =============================================================================
// Main Generator Function
// =============================================================================

/**
 * Generate a complete HTML preview from a PageDesignSpec
 */
export function generatePagePreview(
  design: PageDesignSpec,
  options: Partial<PreviewGeneratorOptions> = {}
): GeneratedPreview {
  const opts: Required<PreviewGeneratorOptions> = { ...DEFAULT_OPTIONS, ...options };

  // Generate CSS
  const cssVariables = generateCSSVariables(design.ui);
  const baseCSS = generateBaseCSS(design.ui, opts);
  const animationCSS = opts.includeAnimations ? generateAnimationCSS(design.animation) : '';
  const responsiveCSS = generateResponsiveCSS(design.layout.breakpoints);
  const debugCSS = generateDebugCSS(opts);

  const css = [cssVariables, baseCSS, animationCSS, responsiveCSS, debugCSS].join('\n\n');

  // Generate HTML sections
  const sections = design.layout.sections || [];
  const sectionsHTML = sections
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map(section => generateSectionHTML(section, design.content, opts))
    .join('\n');

  const navHTML = generateNavHTML(design.ux, design.content.copy || []);
  const footerHTML = generateFooterHTML(design.content.copy || []);

  const html = `
${navHTML}
<main>
${sectionsHTML}
</main>
${footerHTML}
`;

  // Generate JS
  const js = generateJS(design.animation, opts);

  // Combine into full document
  const fullDocument = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${design.title || design.pageName || 'Page Preview'}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=${design.ui.typography?.headingFont?.family?.replace(/\s+/g, '+') || 'Inter'}:wght@400;500;600;700&family=${design.ui.typography?.bodyFont?.family?.replace(/\s+/g, '+') || 'Inter'}:wght@400;500&display=swap" rel="stylesheet">
  <style>
${css}
  </style>
</head>
<body>
${html}
${opts.includeInteractions ? `<script>${js}</script>` : ''}
</body>
</html>`;

  return {
    html,
    css,
    js,
    fullDocument,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Generate preview for a specific viewport
 */
export function generateViewportPreview(
  design: PageDesignSpec,
  viewport: 'mobile' | 'tablet' | 'desktop'
): GeneratedPreview {
  return generatePagePreview(design, { viewport });
}

/**
 * Generate all viewport previews
 */
export function generateAllViewportPreviews(
  design: PageDesignSpec
): { mobile: GeneratedPreview; tablet: GeneratedPreview; desktop: GeneratedPreview } {
  return {
    mobile: generatePagePreview(design, { viewport: 'mobile' }),
    tablet: generatePagePreview(design, { viewport: 'tablet' }),
    desktop: generatePagePreview(design, { viewport: 'desktop' }),
  };
}
