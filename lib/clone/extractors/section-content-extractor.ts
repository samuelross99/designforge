/**
 * DesignForge Section Content Extractor
 *
 * Extracts structured section content (hero, stats, features, testimonials, footer)
 * from web pages for use in page generation.
 *
 * @module designforge/lib/clone/extractors/section-content-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
  cleanText,
  resolveUrl,
} from './base-extractor';
import type {
  PageContent,
  StructuredSection,
  HeroSection,
  StatsSection,
  FeaturesSection,
  TestimonialsSection,
  FooterSection,
  CTASection,
  ContentSection,
  GenericSection,
  SectionCTA,
  SectionImage,
  StatItem,
  FeatureItem,
  TestimonialItem,
  FooterColumn,
  SocialLink,
  SectionVisualProperties,
  SectionOverlay,
} from '../../types/section-content';
import {
  getLuminanceFromColor,
  isDarkLuminance,
  parseColor,
} from './theme-detector';

// =============================================================================
// Types
// =============================================================================

export interface SectionContentOptions {
  /** Extract hero section */
  extractHero?: boolean;
  /** Extract stats section */
  extractStats?: boolean;
  /** Extract features section */
  extractFeatures?: boolean;
  /** Extract testimonials section */
  extractTestimonials?: boolean;
  /** Extract footer section */
  extractFooter?: boolean;
  /** Extract CTA sections */
  extractCTA?: boolean;
  /** Maximum sections to extract */
  maxSections?: number;
}

/**
 * Raw visual properties extracted from the page (before URL resolution).
 */
export interface RawVisualProperties {
  backgroundImage?: { src: string; alt: string };
  backgroundColor?: string;
  backgroundGradient?: string;
  overlay?: { color: string; opacity: number };
  textColor?: 'light' | 'dark';
  customTextColor?: string;
  fullBleed?: boolean;
}

/**
 * Helper code to extract visual properties from an element.
 * This code runs in the browser context via evaluate().
 */
export const EXTRACT_VISUAL_PROPERTIES_CODE = `
function extractVisualProperties(element) {
  const computed = window.getComputedStyle(element);
  const result = {};

  // Extract background image
  const bgImage = computed.backgroundImage;
  if (bgImage && bgImage !== 'none') {
    const urlMatch = bgImage.match(/url\\(["']?([^"')]+)["']?\\)/);
    if (urlMatch && urlMatch[1]) {
      result.backgroundImage = { src: urlMatch[1], alt: '' };
    }
  }

  // Extract background color
  const bgColor = computed.backgroundColor;
  if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
    result.backgroundColor = bgColor;
  }

  // Extract background gradient (linear-gradient, radial-gradient)
  if (bgImage && (bgImage.includes('linear-gradient') || bgImage.includes('radial-gradient'))) {
    result.backgroundGradient = bgImage;
  }

  // Detect overlay elements
  const overlaySelectors = [
    ':scope > [class*="overlay"]',
    ':scope > div[class*="bg-black"]',
    ':scope > div[class*="bg-opacity"]',
    ':scope::before',
    ':scope > .absolute.inset-0',
  ];

  for (const sel of overlaySelectors) {
    try {
      const overlayEl = element.querySelector(sel.replace(':scope', ''));
      if (overlayEl) {
        const overlayBg = window.getComputedStyle(overlayEl).backgroundColor;
        const rgba = overlayBg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
        if (rgba) {
          const opacity = rgba[4] ? parseFloat(rgba[4]) : 1;
          // Only consider it an overlay if it has some transparency
          if (opacity < 1) {
            result.overlay = {
              color: 'rgb(' + rgba[1] + ',' + rgba[2] + ',' + rgba[3] + ')',
              opacity: opacity
            };
            break;
          }
        }
      }
    } catch (e) {
      // Invalid selector or pseudo-element not accessible
    }
  }

  // Determine text color based on background luminance
  if (result.backgroundColor || result.backgroundImage) {
    // Check text color directly
    const textEl = element.querySelector('h1, h2, h3, p, span');
    if (textEl) {
      const textColor = window.getComputedStyle(textEl).color;
      const rgba = textColor.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
      if (rgba) {
        const r = parseInt(rgba[1]);
        const g = parseInt(rgba[2]);
        const b = parseInt(rgba[3]);
        const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        result.textColor = luminance > 0.6 ? 'light' : 'dark';
        result.customTextColor = textColor;
      }
    }
  }

  // Check if section is full-bleed (edge-to-edge)
  const rect = element.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  result.fullBleed = Math.abs(rect.left) < 5 && Math.abs(rect.width - viewportWidth) < 10;

  return result;
}
`;

// Re-export PageContent for convenience
export type { PageContent } from '../../types/section-content';

// =============================================================================
// Section Content Extractor
// =============================================================================

export class SectionContentExtractor extends BaseExtractor<PageContent> {
  private extractOptions: SectionContentOptions;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: SectionContentOptions }>) {
    super({
      name: 'section-content',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      extractHero: true,
      extractStats: true,
      extractFeatures: true,
      extractTestimonials: true,
      extractFooter: true,
      extractCTA: true,
      maxSections: 20,
      ...config?.extractOptions,
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<PageContent> {
    const { client, baseUrl } = context;
    const sections: StructuredSection[] = [];

    // Extract hero section (usually first large section with h1)
    if (this.extractOptions.extractHero) {
      try {
        const hero = await this.extractHeroSection(client, baseUrl);
        if (hero) {
          sections.push(hero);
        }
      } catch (error) {
        warnings.push(`Failed to extract hero section: ${error}`);
      }
    }

    // Extract stats section (numbers with labels)
    if (this.extractOptions.extractStats) {
      try {
        const stats = await this.extractStatsSection(client);
        if (stats) {
          sections.push(stats);
        }
      } catch (error) {
        warnings.push(`Failed to extract stats section: ${error}`);
      }
    }

    // Extract features sections
    if (this.extractOptions.extractFeatures) {
      try {
        const features = await this.extractFeaturesSections(client, baseUrl);
        sections.push(...features);
      } catch (error) {
        warnings.push(`Failed to extract features sections: ${error}`);
      }
    }

    // Extract content sections (text-heavy sections like "About", "Our Approach")
    try {
      const contentSections = await this.extractContentSections(client, baseUrl);
      sections.push(...contentSections);
    } catch (error) {
      warnings.push(`Failed to extract content sections: ${error}`);
    }

    // Extract testimonials section
    if (this.extractOptions.extractTestimonials) {
      try {
        const testimonials = await this.extractTestimonialsSection(client, baseUrl);
        if (testimonials) {
          sections.push(testimonials);
        }
      } catch (error) {
        warnings.push(`Failed to extract testimonials section: ${error}`);
      }
    }

    // Extract CTA sections
    if (this.extractOptions.extractCTA) {
      try {
        const ctaSections = await this.extractCTASections(client, baseUrl);
        sections.push(...ctaSections);
      } catch (error) {
        warnings.push(`Failed to extract CTA sections: ${error}`);
      }
    }

    // Extract footer section (always last)
    let footer: FooterSection | undefined;
    if (this.extractOptions.extractFooter) {
      try {
        footer = await this.extractFooterSection(client, baseUrl);
      } catch (error) {
        warnings.push(`Failed to extract footer section: ${error}`);
      }
    }

    // Extract contact info from header/topbar (WordPress pattern - email often in header)
    // Merge with footer contact if footer doesn't have email
    if (footer && (!footer.contact?.email || !footer.contact?.phone)) {
      try {
        const headerContact = await this.extractHeaderContact(client);
        if (headerContact) {
          footer.contact = {
            ...footer.contact,
            email: footer.contact?.email || headerContact.email,
            phone: footer.contact?.phone || headerContact.phone,
            address: footer.contact?.address || headerContact.location,
          };
        }
      } catch (error) {
        warnings.push(`Failed to extract header contact: ${error}`);
      }
    }

    // Limit sections if needed
    const limitedSections = sections.slice(0, this.extractOptions.maxSections);
    if (sections.length > this.extractOptions.maxSections!) {
      warnings.push(`Truncated sections from ${sections.length} to ${this.extractOptions.maxSections}`);
    }

    return {
      sections: limitedSections,
      footer,
    };
  }

  /**
   * Normalize text by collapsing whitespace and newlines.
   */
  private normalizeText(text: string): string {
    return text
      .replace(/\s+/g, ' ')  // Collapse all whitespace to single spaces
      .trim();
  }

  /**
   * Process raw visual properties into typed SectionVisualProperties.
   * Resolves image URLs and validates values.
   */
  private processVisualProperties(
    raw: RawVisualProperties | undefined,
    baseUrl: string
  ): Partial<SectionVisualProperties> {
    if (!raw) return {};

    const result: Partial<SectionVisualProperties> = {};

    // Process background image
    if (raw.backgroundImage?.src) {
      result.backgroundImage = {
        src: resolveUrl(raw.backgroundImage.src, baseUrl),
        alt: raw.backgroundImage.alt || '',
      };
    }

    // Process background color
    if (raw.backgroundColor) {
      result.backgroundColor = raw.backgroundColor;

      // Determine text color if not already set
      if (!raw.textColor) {
        const luminance = getLuminanceFromColor(raw.backgroundColor);
        result.textColor = isDarkLuminance(luminance) ? 'light' : 'dark';
      }
    }

    // Process gradient
    if (raw.backgroundGradient) {
      result.backgroundGradient = raw.backgroundGradient;
    }

    // Process overlay
    if (raw.overlay && raw.overlay.opacity > 0) {
      result.overlay = {
        color: raw.overlay.color,
        opacity: raw.overlay.opacity,
      };
    }

    // Process text color
    if (raw.textColor) {
      result.textColor = raw.textColor;
    }

    // Process custom text color
    if (raw.customTextColor) {
      result.customTextColor = raw.customTextColor;
    }

    // Process full bleed
    if (raw.fullBleed) {
      result.fullBleed = raw.fullBleed;
    }

    return result;
  }

  /**
   * Extract the hero section from the page.
   * Looks for the first large section with h1, background image/video, and CTA buttons.
   */
  private async extractHeroSection(
    client: any,
    baseUrl: string
  ): Promise<HeroSection | null> {
    const result = await client.evaluate(() => {
      // Helper to normalize text inside the evaluate
      const normalizeText = (text: string): string => {
        return text.replace(/\s+/g, ' ').trim();
      };

      // Common hero section selectors - expanded for page builders
      const heroSelectors = [
        'section[class*="hero"]',
        'div[class*="hero"]',
        '[class*="banner"]:not(header [class*="banner"])',
        // Elementor
        '.elementor-section:first-of-type',
        '.elementor-top-section:first-of-type',
        '[data-elementor-type="wp-page"] > .elementor-section:first-child',
        // WordPress page builders
        '.wp-block-cover:first-of-type',
        '.fl-builder-content > .fl-row:first-child',
        // Generic
        'header + section',
        'header + div[class*="section"]',
        'main > section:first-of-type',
        'main > div[class*="section"]:first-of-type',
        '[data-section="hero"]',
        // Full-width sections that might be heroes
        '[class*="full-width"]:first-of-type',
        '[class*="fullwidth"]:first-of-type',
      ];

      let heroEl: Element | null = null;

      // Try each selector
      for (const selector of heroSelectors) {
        try {
          const el = document.querySelector(selector);
          if (el) {
            // Verify it's actually a hero-like section (has h1 or large text)
            const hasH1 = el.querySelector('h1');
            const hasLargeHeading = el.querySelector('[class*="heading"], [class*="title"]');
            const isLargeSection = el.getBoundingClientRect().height > 300;

            if (hasH1 || (hasLargeHeading && isLargeSection)) {
              heroEl = el;
              break;
            }
          }
        } catch (e) {
          // Invalid selector, continue
        }
      }

      // Fallback: find section containing h1
      if (!heroEl) {
        const h1 = document.querySelector('main h1, article h1, body h1');
        if (h1) {
          heroEl = h1.closest('section') || h1.closest('[class*="section"]') || h1.parentElement?.closest('div[class]') || null;
        }
      }

      if (!heroEl) return null;

      // Extract title (h1 or first large heading)
      const h1 = heroEl.querySelector('h1') || heroEl.querySelector('[class*="heading"]:first-of-type, [class*="title"]:first-of-type');
      const rawTitle = (h1 as HTMLElement)?.innerText || '';
      const title = normalizeText(rawTitle);

      if (!title) return null;

      // Extract subtitle using multiple strategies
      let subtitle = '';

      // Helper to detect navigation-like text
      const isNavigationText = (text: string): boolean => {
        const lower = text.toLowerCase();
        // Common nav keywords
        const navKeywords = ['home', 'about', 'contact', 'services', 'products', 'blog', 'news', 'careers', 'team', 'portfolio', 'faq', 'menu'];
        const navWordCount = navKeywords.filter(kw => lower.includes(kw)).length;
        // If text contains 3+ nav keywords, it's likely navigation
        if (navWordCount >= 3) return true;
        // If text is very short with multiple capitalized words (like "ABOUT DIVISIONS PROJECTS")
        const words = text.split(/\s+/);
        const capsWords = words.filter(w => w === w.toUpperCase() && w.length > 2);
        if (capsWords.length >= 3 && words.length <= 8) return true;
        return false;
      };

      // Strategy 1: Immediate siblings (most reliable)
      const siblingSelectors = [
        'h1 + p', 'h1 + h2', 'h1 + div > p', 'h1 + span',
        'h1 + div > span', 'h1 ~ p:first-of-type',
      ];
      for (const selector of siblingSelectors) {
        try {
          const el = heroEl.querySelector(selector);
          if (el) {
            const text = normalizeText((el as HTMLElement).innerText || '');
            if (text && text.length > 15 && text.length < 250 && text !== title && !isNavigationText(text)) {
              subtitle = text;
              break;
            }
          }
        } catch (e) {
          // Invalid selector
        }
      }

      // Strategy 2: Class-based search (expanded for page builders)
      if (!subtitle) {
        const classSelectors = [
          '.subtitle', '[class*="subtitle"]', '[class*="tagline"]',
          '[class*="hero-text"]', '[class*="hero__text"]', '[class*="hero-description"]',
          '[class*="description"]:not(meta)', '[class*="subheading"]',
          '.hero p', '.hero-content p', '.hero-section p',
          // Elementor/page builders
          '.elementor-heading-title + .elementor-widget-text-editor',
          '.elementor-widget-heading + .elementor-widget-text-editor p',
          '[class*="elementor-heading"]', '[class*="elementor-text"]',
          // WordPress
          '.wp-block-paragraph', '.entry-content p:first-of-type',
        ];
        for (const selector of classSelectors) {
          try {
            const el = heroEl.querySelector(selector);
            if (el && el !== h1) {
              const text = normalizeText((el as HTMLElement).innerText || '');
              if (text && text.length > 15 && text.length < 250 && text !== title && !isNavigationText(text)) {
                subtitle = text;
                break;
              }
            }
          } catch (e) {
            // Invalid selector
          }
        }
      }

      // Strategy 3: Parent container search (NEW - for complex DOM structures)
      if (!subtitle && h1) {
        const parent = h1.parentElement;
        if (parent) {
          // Look for text in sibling elements of h1
          for (const child of Array.from(parent.children)) {
            if (child === h1) continue;
            const text = normalizeText((child as HTMLElement).innerText || '');
            if (text && text.length > 15 && text.length < 250 && text !== title && !isNavigationText(text)) {
              // Skip if it looks like navigation, button, or CTA
              if (child.closest('nav, button')) continue;
              if (child.tagName === 'A' || child.tagName === 'BUTTON') continue;
              if (child.className.toLowerCase().includes('btn') ||
                  child.className.toLowerCase().includes('button') ||
                  child.className.toLowerCase().includes('cta')) continue;
              subtitle = text;
              break;
            }
          }
        }

        // Also check grandparent for deeper nesting
        if (!subtitle) {
          const grandparent = h1.parentElement?.parentElement;
          if (grandparent && grandparent !== heroEl) {
            for (const child of Array.from(grandparent.children)) {
              if (child.contains(h1)) continue;
              const text = normalizeText((child as HTMLElement).innerText || '');
              if (text && text.length > 20 && text.length < 200 && text !== title && !isNavigationText(text)) {
                if (child.closest('nav, button, a')) continue;
                if (child.tagName === 'A' || child.tagName === 'BUTTON') continue;
                subtitle = text;
                break;
              }
            }
          }
        }
      }

      // Strategy 4: Any prominent text in hero after h1 (NEW - last resort)
      if (!subtitle) {
        const allTextEls = heroEl.querySelectorAll('p, h2, h3, span, div');
        let foundH1 = false;
        for (const el of Array.from(allTextEls)) {
          if (el === h1 || el.contains(h1) || (h1 && h1.contains(el))) {
            foundH1 = true;
            continue;
          }
          if (!foundH1) continue; // Only look after h1

          const text = normalizeText((el as HTMLElement).innerText || '');
          if (text && text.length > 20 && text.length < 200 && text !== title && !isNavigationText(text)) {
            // Skip buttons/links/CTAs
            if (el.closest('a, button') || el.tagName === 'A' || el.tagName === 'BUTTON') continue;
            const classes = el.className.toLowerCase();
            if (classes.includes('btn') || classes.includes('button') || classes.includes('cta')) continue;
            // Skip if nested too deep (more than 3 levels from hero)
            let depth = 0;
            let parent: Element | null = el;
            while (parent && parent !== heroEl && depth < 4) {
              parent = parent.parentElement;
              depth++;
            }
            if (depth >= 4) continue;
            subtitle = text;
            break;
          }
        }
      }

      // Strategy 5: Check adjacent cover/content blocks (WordPress pattern)
      // WordPress often puts hero subtitle in a separate cover block sibling
      if (!subtitle) {
        const heroParent = heroEl.parentElement;
        if (heroParent) {
          const siblings = Array.from(heroParent.children);
          const heroIndex = siblings.indexOf(heroEl);

          // Check next 1-2 siblings for subtitle-like content
          for (let i = heroIndex + 1; i < Math.min(heroIndex + 3, siblings.length); i++) {
            const sibling = siblings[i] as HTMLElement;
            if (!sibling) continue;

            // Skip if it's navigation, footer, or has multiple cards (features section)
            if (sibling.closest('nav, footer')) continue;
            if (sibling.querySelectorAll('[class*="card"], [class*="feature"], [class*="slide"]').length >= 2) continue;

            // Look for prominent text in cover blocks or simple sections
            const coverSelectors = [
              '.wp-block-cover__inner-container h2',
              '.wp-block-cover__inner-container p',
              '.wp-block-group h2',
              '.wp-block-group p',
              '[class*="cover"] h2',
              '[class*="cover"] p',
              '[class*="banner"] h2',
              '[class*="banner"] p',
              'h2:first-of-type',
              'p:first-of-type',
            ];

            for (const sel of coverSelectors) {
              try {
                const el = sibling.querySelector(sel);
                if (el) {
                  const text = normalizeText((el as HTMLElement).innerText || '');
                  if (text && text.length > 20 && text.length < 300 && text !== title && !isNavigationText(text)) {
                    subtitle = text;
                    break;
                  }
                }
              } catch (e) {
                // Invalid selector
              }
            }
            if (subtitle) break;
          }
        }
      }

      // Extract CTAs (buttons/links) - expanded for page builders
      const ctaSelectors = [
        'a[class*="btn"]', 'a[class*="button"]', 'button',
        'a[class*="cta"]', 'a[class*="action"]',
        // Elementor
        '.elementor-button', '.elementor-widget-button a',
        // WordPress
        '.wp-block-button a', '.wp-block-button__link',
        // Generic styled links
        'a[class*="link"][class*="primary"]',
        'a[class*="link"][class*="secondary"]',
      ];
      const ctaElements = heroEl.querySelectorAll(ctaSelectors.join(', '));
      const ctas: Array<{ text: string; href: string; variant: string }> = [];

      const seenCtas = new Set<string>();
      ctaElements.forEach((el, i) => {
        const text = normalizeText((el as HTMLElement).innerText || '');
        const href = el.getAttribute('href') || '#';
        // Skip if already seen, empty, too long, or navigation-like
        if (!text || text.length > 50 || seenCtas.has(text.toLowerCase())) return;
        if (['home', 'about', 'contact', 'menu'].includes(text.toLowerCase())) return;

        seenCtas.add(text.toLowerCase());
        ctas.push({
          text,
          href,
          variant: ctas.length === 0 ? 'primary' : 'secondary',
        });
      });

      // Extract background image - check multiple elements for page builders
      let backgroundImage: { src: string; alt: string } | null = null;

      // Check the hero element itself
      const bgStyle = getComputedStyle(heroEl).backgroundImage;
      if (bgStyle && bgStyle !== 'none') {
        const match = bgStyle.match(/url\(['"]?([^'"]+)['"]?\)/);
        if (match) {
          backgroundImage = { src: match[1], alt: 'Hero background' };
        }
      }

      // Check child elements for background images (common in page builders)
      if (!backgroundImage) {
        const bgContainers = heroEl.querySelectorAll(
          '[class*="background"], [class*="bg-"], [data-bg], .elementor-background-overlay'
        );
        for (const container of Array.from(bgContainers)) {
          const style = getComputedStyle(container);
          if (style.backgroundImage && style.backgroundImage !== 'none') {
            const match = style.backgroundImage.match(/url\(['"]?([^'"]+)['"]?\)/);
            if (match) {
              backgroundImage = { src: match[1], alt: 'Hero background' };
              break;
            }
          }
        }
      }

      // Check for data attributes used by lazy loaders
      if (!backgroundImage) {
        const lazyBgEl = heroEl.querySelector('[data-bg], [data-background], [data-src]');
        if (lazyBgEl) {
          const bgUrl = lazyBgEl.getAttribute('data-bg') ||
                        lazyBgEl.getAttribute('data-background') ||
                        lazyBgEl.getAttribute('data-src');
          if (bgUrl) {
            backgroundImage = { src: bgUrl, alt: 'Hero background' };
          }
        }
      }

      // Also check for img as background
      if (!backgroundImage) {
        const bgImg = heroEl.querySelector('img[class*="bg"], img[class*="background"], .hero-image img');
        if (bgImg) {
          backgroundImage = {
            src: bgImg.getAttribute('src') || '',
            alt: bgImg.getAttribute('alt') || 'Hero image',
          };
        }
      }

      // Extract background video
      let backgroundVideo = '';
      const video = heroEl.querySelector('video source, video[src]');
      if (video) {
        backgroundVideo = video.getAttribute('src') || (video as HTMLSourceElement).src || '';
      }

      // Also check for embedded video (e.g., YouTube)
      const iframe = heroEl.querySelector('iframe[src*="youtube"], iframe[src*="vimeo"]');
      if (iframe && !backgroundVideo) {
        backgroundVideo = iframe.getAttribute('src') || '';
      }

      // Extract hero image (foreground)
      let heroImage: { src: string; alt: string } | null = null;
      const heroImg = heroEl.querySelector('img:not([class*="bg"]):not([class*="background"])');
      if (heroImg) {
        const heroImgSrc = heroImg.getAttribute('src') || '';
        // Don't use same image as background
        if (heroImgSrc && heroImgSrc !== backgroundImage?.src) {
          heroImage = {
            src: heroImgSrc,
            alt: heroImg.getAttribute('alt') || 'Hero image',
          };
        }
      }

      // Extract visual properties for theme-aware rendering
      const visualProps: any = {};

      // Background color
      const heroBgColor = getComputedStyle(heroEl).backgroundColor;
      if (heroBgColor && heroBgColor !== 'rgba(0, 0, 0, 0)' && heroBgColor !== 'transparent') {
        visualProps.backgroundColor = heroBgColor;
      }

      // Detect overlay
      const overlaySelectors = [
        '[class*="overlay"]',
        'div[class*="bg-black"]',
        '.absolute.inset-0',
      ];
      for (const sel of overlaySelectors) {
        try {
          const overlayEl = heroEl.querySelector(sel);
          if (overlayEl) {
            const overlayBg = getComputedStyle(overlayEl).backgroundColor;
            const rgba = overlayBg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
            if (rgba) {
              const opacity = rgba[4] ? parseFloat(rgba[4]) : 1;
              if (opacity < 1 && opacity > 0) {
                visualProps.overlay = {
                  color: `rgb(${rgba[1]},${rgba[2]},${rgba[3]})`,
                  opacity: opacity
                };
                break;
              }
            }
          }
        } catch (e) {
          // Invalid selector
        }
      }

      // Determine text color based on actual text or background
      const textEl = heroEl.querySelector('h1, h2, p');
      if (textEl) {
        const textColor = getComputedStyle(textEl).color;
        const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgba) {
          const r = parseInt(rgba[1]);
          const g = parseInt(rgba[2]);
          const b = parseInt(rgba[3]);
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
          visualProps.customTextColor = textColor;
        }
      }

      // Check if full-bleed
      const rect = heroEl.getBoundingClientRect();
      const viewportWidth = window.innerWidth;
      visualProps.fullBleed = Math.abs(rect.left) < 5 && Math.abs(rect.width - viewportWidth) < 10;

      return {
        title,
        subtitle,
        ctas,
        backgroundImage,
        backgroundVideo,
        heroImage,
        visualProps,
      };
    });

    if (!result || !result.title) return null;

    const section: HeroSection = {
      type: 'hero',
      title: result.title,
    };

    if (result.subtitle) {
      section.subtitle = result.subtitle;
    }

    if (result.ctas && result.ctas.length > 0) {
      section.cta = {
        text: result.ctas[0].text,
        href: resolveUrl(result.ctas[0].href, baseUrl),
        variant: result.ctas[0].variant as SectionCTA['variant'],
      };

      if (result.ctas.length > 1) {
        section.secondaryCta = {
          text: result.ctas[1].text,
          href: resolveUrl(result.ctas[1].href, baseUrl),
          variant: 'secondary',
        };
      }
    }

    if (result.backgroundImage?.src) {
      section.backgroundImage = {
        src: resolveUrl(result.backgroundImage.src, baseUrl),
        alt: result.backgroundImage.alt,
      };
    }

    if (result.backgroundVideo) {
      section.backgroundVideo = resolveUrl(result.backgroundVideo, baseUrl);
    }

    if (result.heroImage?.src) {
      section.heroImage = {
        src: resolveUrl(result.heroImage.src, baseUrl),
        alt: result.heroImage.alt,
      };
    }

    // Add visual properties for theme-aware rendering
    if (result.visualProps) {
      const vp = result.visualProps;
      if (vp.backgroundColor) {
        section.backgroundColor = vp.backgroundColor;
      }
      if (vp.overlay) {
        section.overlay = vp.overlay;
      }
      if (vp.textColor) {
        section.textColor = vp.textColor;
      }
      if (vp.customTextColor) {
        section.customTextColor = vp.customTextColor;
      }
      if (vp.fullBleed) {
        section.fullBleed = vp.fullBleed;
      }
    }

    return section;
  }

  /**
   * Extract stats section from the page.
   * Looks for number patterns with labels (e.g., "50+ Years", "8 Countries").
   */
  private async extractStatsSection(client: any): Promise<StatsSection | null> {
    const result = await client.evaluate(() => {
      // Find elements that look like stats (numbers with text)
      const statSelectors = [
        '[class*="stat"]',
        '[class*="counter"]',
        '[class*="number"]',
        '[class*="metric"]',
        '.elementor-counter',
      ];

      // Also look for sections with multiple number-containing elements
      const sections = document.querySelectorAll('section, div[class]');
      let statsSection: Element | null = null;

      for (const section of Array.from(sections)) {
        // Look for patterns like "50+" or "1000" followed by text
        const text = (section as HTMLElement).innerText || '';
        const numberMatches = text.match(/\d+[+%]?\s*\n?\s*[A-Za-z]/g);

        if (numberMatches && numberMatches.length >= 2) {
          // Check if this section has structured stat items
          const statItems = section.querySelectorAll('[class*="stat"], [class*="counter"], [class*="number"], .elementor-counter');
          if (statItems.length >= 2) {
            statsSection = section;
            break;
          }
        }
      }

      if (!statsSection) return null;

      // Extract individual stat items
      const items: Array<{ value: string; label: string; suffix?: string }> = [];

      // Try to find structured stat items
      const statElements = statsSection.querySelectorAll(
        '[class*="stat"], [class*="counter"], [class*="number"], .elementor-counter-number'
      );

      if (statElements.length >= 2) {
        statElements.forEach((el) => {
          const parent = el.closest('[class*="stat"], [class*="counter"], .elementor-counter') || el.parentElement;
          if (!parent) return;

          // Extract number
          const numberEl = parent.querySelector('[class*="number"], .elementor-counter-number, strong, b, span[class*="value"]');
          const labelEl = parent.querySelector('[class*="label"], [class*="title"], .elementor-counter-title, p, span:not([class*="number"])');

          const value = numberEl?.textContent?.trim() || el.textContent?.trim() || '';
          const label = labelEl?.textContent?.trim() || '';

          // Parse value and suffix
          const match = value.match(/^(\d+)([+%KMB]*)$/);
          if (match && label) {
            items.push({
              value: match[1],
              label,
              suffix: match[2] || undefined,
            });
          } else if (value && label) {
            items.push({ value, label });
          }
        });
      }

      // Fallback: parse text content
      if (items.length < 2) {
        const text = (statsSection as HTMLElement).innerText || '';
        const lines = text.split('\n').map(l => l.trim()).filter(l => l);

        for (let i = 0; i < lines.length - 1; i++) {
          const line = lines[i];
          const nextLine = lines[i + 1];

          // Check if current line is a number
          const match = line.match(/^(\d+)([+%KMB]*)$/);
          if (match && nextLine && !nextLine.match(/^\d/)) {
            items.push({
              value: match[1],
              label: nextLine,
              suffix: match[2] || undefined,
            });
            i++; // Skip next line
          }
        }
      }

      if (items.length < 2) return null;

      // Extract section title if present
      const titleEl = statsSection.querySelector('h2, h3, [class*="title"]');
      const title = titleEl?.textContent?.trim();

      // Extract visual properties
      const visualProps: any = {};
      const bgColor = getComputedStyle(statsSection).backgroundColor;
      if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
        visualProps.backgroundColor = bgColor;
      }

      // Determine text color
      const firstText = statsSection.querySelector('h2, h3, p, [class*="label"]');
      if (firstText) {
        const textColor = getComputedStyle(firstText).color;
        const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgba) {
          const r = parseInt(rgba[1]);
          const g = parseInt(rgba[2]);
          const b = parseInt(rgba[3]);
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
          visualProps.customTextColor = textColor;
        }
      }

      return { title, items, visualProps };
    });

    if (!result || result.items.length < 2) return null;

    const section: StatsSection = {
      type: 'stats',
      items: result.items.map((item: any) => ({
        value: item.value,
        label: item.label,
        suffix: item.suffix,
      })),
    };

    if (result.title) {
      section.title = result.title;
    }

    // Add visual properties
    if (result.visualProps) {
      const vp = result.visualProps;
      if (vp.backgroundColor) {
        section.backgroundColor = vp.backgroundColor;
      }
      if (vp.textColor) {
        section.textColor = vp.textColor;
      }
      if (vp.customTextColor) {
        section.customTextColor = vp.customTextColor;
      }
    }

    return section;
  }

  /**
   * Extract features sections from the page.
   * Looks for grids of items with icons/images and descriptions.
   */
  private async extractFeaturesSections(
    client: any,
    baseUrl: string
  ): Promise<FeaturesSection[]> {
    const result = await client.evaluate(() => {
      // Helper to normalize text
      const normalizeText = (text: string): string => {
        return text.replace(/\s+/g, ' ').trim();
      };

      const sections: Array<{
        title?: string;
        subtitle?: string;
        items: Array<{
          title: string;
          description: string;
          icon?: string;
          image?: { src: string; alt: string };
          href?: string;
        }>;
        layout: string;
        visualProps?: {
          backgroundColor?: string;
          backgroundImage?: { src: string; alt: string };
          textColor?: 'light' | 'dark';
          customTextColor?: string;
        };
      }> = [];

      // Extended card selectors for page builders
      const cardSelectors = [
        // Generic
        '[class*="card"]', '[class*="feature"]', '[class*="service"]',
        '[class*="item"]:not(li)', '[class*="box"]:not(input)',
        // Division/department showcases (common in corporate sites)
        '[class*="division"]', '[class*="department"]', '[class*="sector"]',
        '[class*="brand"]', '[class*="company"]', '[class*="business-unit"]',
        // Elementor
        '.elementor-widget-icon-box', '.elementor-widget-image-box',
        '.elementor-widget-flip-box', '.elementor-column',
        // WordPress
        '.wp-block-column', '.fl-col',
        // Grid items
        '[class*="grid"] > div', '[class*="grid"] > article',
        '[class*="col-"]', '[class*="column"]',
        // Slider/carousel items
        '.swiper-slide', '.slick-slide', '.owl-item',
        '[class*="slider"] > div', '[class*="carousel"] > div',
        '[class*="slide"]:not([class*="slider"])',
        '.glide__slide', '.flickity-cell',
        // Smart Slider / SA Slider items (WordPress)
        '.sa_hover_container', '[class*="sa_slide"]', '[class*="smart-slider"]',
        // Link blocks (common for division links)
        'a[class*="block"]', 'a[class*="card"]', 'a[class*="link-box"]',
      ].join(', ');

      // Find all potential section containers (skip header/footer)
      const sectionSelectors = [
        'main section', 'main > div[class*="section"]',
        'article section', '#content section',
        // Elementor sections (not the first one which is likely hero)
        '.elementor-section:not(:first-child)',
        '.elementor-top-section:not(:first-child)',
        // Slider/carousel containers
        '[class*="slider-section"]', '[class*="carousel-section"]',
        '.swiper-container', '.swiper', '.slick-slider', '.owl-carousel',
        '[class*="slider"]:not([class*="slide"]):not(input)',
        '[class*="carousel"]:not([class*="item"])',
        // Division/showcase sections
        '[class*="divisions"]', '[class*="brands"]', '[class*="companies"]',
        '[class*="services-section"]', '[class*="showcase"]',
        // Generic sections
        'section:not(header section):not(footer section)',
        'div[class*="section"]:not(header *):not(footer *)',
      ];

      const allSections = document.querySelectorAll(sectionSelectors.join(', '));

      for (const section of Array.from(allSections)) {
        // Skip if this looks like header, footer, or nav
        const classes = section.className.toLowerCase();
        if (classes.includes('header') || classes.includes('footer') ||
            classes.includes('nav') || classes.includes('menu') ||
            classes.includes('hero')) {
          continue;
        }

        // Look for repeated card-like structures
        const cards = section.querySelectorAll(cardSelectors);

        // Need at least 2 similar items (reduced from 3 for better detection)
        if (cards.length >= 2) {
          const items: Array<{
            title: string;
            description: string;
            icon?: string;
            image?: { src: string; alt: string };
            href?: string;
          }> = [];

          cards.forEach((card) => {
            // Skip if card is too small (likely not a real content card)
            const rect = card.getBoundingClientRect();
            if (rect.width < 100 || rect.height < 50) return;

            // Check if card itself is an anchor element
            const isAnchorCard = card.tagName.toLowerCase() === 'a';

            // Find title - try multiple selectors
            const titleSelectors = [
              'h2', 'h3', 'h4', 'h5', 'h6',
              '[class*="title"]', '[class*="heading"]', '[class*="name"]',
              '.elementor-heading-title', '.elementor-icon-box-title',
              // Overlay text (common in slider cards)
              '[class*="overlay"] span', '[class*="overlay"] div',
              '[class*="caption"]', '[class*="label"]',
              'strong:first-child', 'b:first-child',
              // Spans with specific styling
              'span[class*="text"]', 'span[class*="name"]',
            ];
            let titleEl: Element | null = null;
            for (const sel of titleSelectors) {
              titleEl = card.querySelector(sel);
              if (titleEl && titleEl.textContent?.trim()) break;
              titleEl = null;
            }

            // Find description
            const descSelectors = [
              'p:not([class*="title"])', '[class*="desc"]', '[class*="content"]',
              '[class*="text"]:not([class*="title"])', '[class*="excerpt"]',
              '.elementor-icon-box-description', '.elementor-widget-text-editor',
              '[class*="subtitle"]', '[class*="tagline"]',
            ];
            let descEl: Element | null = null;
            for (const sel of descSelectors) {
              descEl = card.querySelector(sel);
              if (descEl && descEl !== titleEl && descEl.textContent?.trim()) break;
              descEl = null;
            }

            const iconEl = card.querySelector('i, svg, [class*="icon"], .elementor-icon');
            const imgEl = card.querySelector('img:not([class*="icon"])');

            // For anchor cards, the card itself is the link
            const linkEl = isAnchorCard ? card : card.querySelector('a[href]');

            let title = normalizeText(titleEl?.textContent || '');
            let description = normalizeText(descEl?.textContent || '');

            // Fallback: try to get title from image alt text
            if (!title && imgEl) {
              const altText = imgEl.getAttribute('alt');
              if (altText && altText.length > 2 && altText.length < 50) {
                title = normalizeText(altText);
              }
            }

            // Fallback: try to get title from link text or aria-label
            if (!title && linkEl) {
              const ariaLabel = linkEl.getAttribute('aria-label');
              const linkTitle = linkEl.getAttribute('title');
              if (ariaLabel && ariaLabel.length > 2 && ariaLabel.length < 50) {
                title = normalizeText(ariaLabel);
              } else if (linkTitle && linkTitle.length > 2 && linkTitle.length < 50) {
                title = normalizeText(linkTitle);
              } else if (isAnchorCard) {
                // For anchor cards, try direct text content (excluding nested elements)
                const directText = Array.from(card.childNodes)
                  .filter(node => node.nodeType === Node.TEXT_NODE)
                  .map(node => node.textContent?.trim())
                  .filter(Boolean)
                  .join(' ');
                if (directText && directText.length > 2 && directText.length < 50) {
                  title = normalizeText(directText);
                }
              }
            }

            // Semantic swap: if title looks like a tagline and description looks like a brand name, swap
            // This fixes cases where taglines are in title position and company names in description
            if (title && description) {
              const titleWords = title.split(/\s+/).length;
              const descWords = description.split(/\s+/).length;
              const titleLower = title.toLowerCase();
              const descTrimmed = description.trim();

              // Check if description looks like a brand/company name:
              // - 1-4 words
              // - Contains proper nouns (capitalized/all-caps words)
              // - Common company name patterns
              const isPascalCase = /^[A-Z][a-zA-Z]*(\s+[A-Z][a-zA-Z]*)*$/.test(descTrimmed);
              const hasAllCapsWord = /\b[A-Z]{2,}\b/.test(descTrimmed); // Words like "SFTP", "ESSE"
              const endsWithCompanySuffix = /\b(Services|Solutions|Group|Corp|Inc|Ltd|Underground|Civils)\b/i.test(descTrimmed);
              const isBrandNamePattern = descWords <= 4 && (isPascalCase || hasAllCapsWord || endsWithCompanySuffix);

              // Check if title looks like a tagline (descriptive phrase)
              const titleIsTagline =
                // Long taglines with helper words
                (titleWords >= 5 && (
                  titleLower.includes('helping') ||
                  titleLower.includes('we\'re') ||
                  titleLower.includes('we are') ||
                  titleLower.includes('your') ||
                  titleLower.includes('the best')
                )) ||
                // Short taglines with common tagline words
                (titleWords <= 4 && (
                  titleLower.includes('everything') ||
                  titleLower.includes('brilliantly') ||
                  titleLower.includes('reliable') ||
                  titleLower.includes('trusted') ||
                  titleLower.includes('leading') ||
                  titleLower.includes('premier') ||
                  titleLower.includes('excellence')
                )) ||
                // Title is all lowercase words (common for taglines)
                (titleWords >= 2 && title === title.toLowerCase().replace(/^\w/, c => c.toUpperCase()));

              // Swap if description is clearly a brand name or title is clearly a tagline
              const shouldSwap = isBrandNamePattern && (titleIsTagline || titleWords > descWords);

              if (shouldSwap) {
                // Swap: description becomes title, title becomes description
                const temp = title;
                title = description;
                description = temp;
              }
            }

            if (title || description) {
              const item: any = {
                title: title || 'Feature',
                description: description || '',
              };

              if (iconEl) {
                item.icon = iconEl.className || iconEl.outerHTML.slice(0, 100);
              }

              if (imgEl) {
                item.image = {
                  src: imgEl.getAttribute('src') || '',
                  alt: imgEl.getAttribute('alt') || title,
                };
              }

              if (linkEl) {
                item.href = linkEl.getAttribute('href');
              }

              items.push(item);
            }
          });

          // Deduplicate items within this section (sliders often have cloned slides)
          const seenItemKeys = new Set<string>();
          const uniqueItems = items.filter((item) => {
            // Create a key from title + href for uniqueness
            const key = `${item.title}|${item.href || ''}`;
            if (seenItemKeys.has(key)) {
              return false;
            }
            seenItemKeys.add(key);
            return true;
          });

          if (uniqueItems.length >= 2) {
            // Extract section title with expanded selectors
            const titleSelectors = [
              ':scope > h2', ':scope > [class*="title"] h2', ':scope > div > h2',
              ':scope > header h2', ':scope h2:first-of-type',
              '.elementor-heading-title', '[class*="section-title"]',
            ];
            let sectionTitle = '';
            for (const sel of titleSelectors) {
              try {
                const titleEl = section.querySelector(sel);
                if (titleEl) {
                  sectionTitle = normalizeText(titleEl.textContent || '');
                  // Make sure it's not one of the item titles or descriptions (swapped content)
                  const isItemContent = uniqueItems.some(item =>
                    item.title === sectionTitle || item.description === sectionTitle
                  );
                  if (!isItemContent) {
                    break;
                  }
                  sectionTitle = '';
                }
              } catch (e) {
                // Invalid selector
              }
            }

            const subtitleSelectors = [
              ':scope > p', ':scope > [class*="subtitle"]', ':scope > [class*="description"]',
              ':scope > div > p:first-of-type', '.section-subtitle',
            ];
            let sectionSubtitle = '';
            for (const sel of subtitleSelectors) {
              try {
                const subtitleEl = section.querySelector(sel);
                if (subtitleEl) {
                  sectionSubtitle = normalizeText(subtitleEl.textContent || '');
                  if (sectionSubtitle && sectionSubtitle !== sectionTitle && sectionSubtitle.length < 200) {
                    break;
                  }
                  sectionSubtitle = '';
                }
              } catch (e) {
                // Invalid selector
              }
            }

            // Extract visual properties
            const visualProps: any = {};
            const sectionBgColor = getComputedStyle(section).backgroundColor;
            if (sectionBgColor && sectionBgColor !== 'rgba(0, 0, 0, 0)' && sectionBgColor !== 'transparent') {
              visualProps.backgroundColor = sectionBgColor;
            }

            // Check for background image
            const sectionBgImage = getComputedStyle(section).backgroundImage;
            if (sectionBgImage && sectionBgImage !== 'none' && !sectionBgImage.includes('gradient')) {
              const match = sectionBgImage.match(/url\(['"]?([^'"]+)['"]?\)/);
              if (match) {
                visualProps.backgroundImage = { src: match[1], alt: '' };
              }
            }

            // Determine text color
            const firstTextEl = section.querySelector('h2, h3, p');
            if (firstTextEl) {
              const textColor = getComputedStyle(firstTextEl).color;
              const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
              if (rgba) {
                const r = parseInt(rgba[1]);
                const g = parseInt(rgba[2]);
                const b = parseInt(rgba[3]);
                const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
                visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
                visualProps.customTextColor = textColor;
              }
            }

            sections.push({
              title: sectionTitle || undefined,
              subtitle: sectionSubtitle || undefined,
              items: uniqueItems,
              layout: uniqueItems.length <= 3 ? 'icons' : 'grid',
              visualProps,
            });
          }
        }
      }

      // Deduplicate by comparing item titles
      const unique: typeof sections = [];
      const seenItems = new Set<string>();

      for (const section of sections) {
        // Create key from sorted item titles for better deduplication
        const key = section.items.map(i => i.title).sort().join('|');
        if (!seenItems.has(key) && section.items.length > 0) {
          seenItems.add(key);
          unique.push(section);
        }
      }

      return unique.slice(0, 5); // Max 5 feature sections
    });

    return result.map((section: any): FeaturesSection => {
      const featuresSection: FeaturesSection = {
        type: 'features',
        title: section.title,
        subtitle: section.subtitle,
        items: section.items.map((item: any): FeatureItem => ({
          title: item.title,
          description: item.description,
          icon: item.icon,
          image: item.image ? {
            src: resolveUrl(item.image.src, baseUrl),
            alt: item.image.alt,
          } : undefined,
          href: item.href ? resolveUrl(item.href, baseUrl) : undefined,
        })),
        layout: section.layout as FeaturesSection['layout'],
      };

      // Add visual properties
      if (section.visualProps) {
        const vp = section.visualProps;
        if (vp.backgroundColor) {
          featuresSection.backgroundColor = vp.backgroundColor;
        }
        if (vp.backgroundImage?.src) {
          featuresSection.backgroundImage = {
            src: resolveUrl(vp.backgroundImage.src, baseUrl),
            alt: vp.backgroundImage.alt || '',
          };
        }
        if (vp.textColor) {
          featuresSection.textColor = vp.textColor;
        }
        if (vp.customTextColor) {
          featuresSection.customTextColor = vp.customTextColor;
        }
      }

      return featuresSection;
    });
  }

  /**
   * Extract content sections from the page.
   * Looks for text-heavy sections with headings and paragraphs (like "About" or "Our Approach").
   * These are distinct from feature grids - they're primarily prose content.
   */
  private async extractContentSections(
    client: any,
    baseUrl: string
  ): Promise<ContentSection[]> {
    const result = await client.evaluate(() => {
      const normalizeText = (text: string): string => {
        return text.replace(/\s+/g, ' ').trim();
      };

      const sections: Array<{
        title: string;
        content: Array<{
          type: 'paragraph' | 'heading' | 'list' | 'quote';
          text?: string;
          items?: string[];
        }>;
        backgroundColor?: string;
        visualProps?: {
          backgroundColor?: string;
          backgroundImage?: { src: string; alt: string };
          textColor?: 'light' | 'dark';
          customTextColor?: string;
        };
      }> = [];

      // Find all potential content sections (exclude hero, features, testimonials)
      // Note: Avoiding :has() for broader browser compatibility
      const sectionSelectors = [
        'section:not([class*="hero"]):not([class*="testimonial"]):not([class*="feature"])',
        '[class*="section"]:not([class*="hero"]):not([class*="testimonial"]):not([class*="feature"])',
        '[class*="content-block"]',
        '[class*="about"]',
        '[class*="approach"]',
        '[class*="story"]',
        '[class*="mission"]',
        '[class*="vision"]',
        '[class*="values"]',
        // WordPress blocks - cover blocks often contain important content sections
        '.wp-block-cover',
        '.wp-block-group',
        '.wp-block-media-text',
        // Elementor/page builder
        '.elementor-section:not([class*="hero"])',
        '[data-elementor-type="section"]',
      ];

      const sectionEls = document.querySelectorAll(sectionSelectors.join(', '));
      const processedTitles = new Set<string>();

      for (const section of Array.from(sectionEls)) {
        // Skip header/footer/nav
        if (section.closest('header, footer, nav, [role="navigation"]')) continue;

        // Skip sections that contain h1 (likely hero sections)
        if (section.querySelector('h1')) continue;

        // Skip if it looks like a testimonials or features section
        const sectionClasses = section.className.toLowerCase();
        if (sectionClasses.includes('testimonial') ||
            sectionClasses.includes('feature') ||
            sectionClasses.includes('stat') ||
            sectionClasses.includes('counter') ||
            sectionClasses.includes('team') ||
            sectionClasses.includes('client') ||
            sectionClasses.includes('logo')) {
          continue;
        }

        // Look for section heading (h2 or h3)
        const heading = section.querySelector('h2, h3');
        if (!heading) continue;

        const headingText = normalizeText(heading.textContent || '');
        if (!headingText || headingText.length < 5) continue;

        // Skip duplicates
        if (processedTitles.has(headingText.toLowerCase())) continue;

        // Skip generic headings that are likely navigation or footer
        const genericHeadings = ['menu', 'navigation', 'links', 'footer', 'copyright'];
        if (genericHeadings.some(g => headingText.toLowerCase().includes(g))) continue;

        // Gather content blocks
        const contentBlocks: Array<{
          type: 'paragraph' | 'heading' | 'list' | 'quote';
          text?: string;
          items?: string[];
        }> = [];

        let totalTextLength = 0;
        let hasSubheading = false;

        // Check for secondary headings (h2 after the first, h3, h4)
        // These are often important content even without paragraphs
        const allHeadings = section.querySelectorAll('h2, h3, h4');
        let isFirst = true;
        for (const h of Array.from(allHeadings)) {
          if (isFirst) {
            isFirst = false;
            continue; // Skip the section title
          }
          const text = normalizeText(h.textContent || '');
          // Capture meaningful headings (like "Nothing is impossible...")
          if (text && text.length > 20 && text.length < 200 && text !== headingText) {
            contentBlocks.push({
              type: 'heading',
              text,
            });
            totalTextLength += text.length;
            hasSubheading = true;
          }
        }

        // Gather paragraph content
        const paragraphs = section.querySelectorAll('p');
        for (const p of Array.from(paragraphs)) {
          const text = normalizeText(p.textContent || '');
          // Minimum length to avoid nav items, short captions
          if (text && text.length > 40) {
            contentBlocks.push({
              type: 'paragraph',
              text,
            });
            totalTextLength += text.length;
          }
        }

        // Also check for lists
        const lists = section.querySelectorAll('ul:not([class*="nav"]):not([class*="menu"]), ol');
        for (const list of Array.from(lists)) {
          const items: string[] = [];
          const listItems = list.querySelectorAll('li');
          for (const li of Array.from(listItems)) {
            const text = normalizeText(li.textContent || '');
            if (text && text.length > 10 && text.length < 200) {
              items.push(text);
            }
          }
          if (items.length >= 2) {
            contentBlocks.push({
              type: 'list',
              items,
            });
            totalTextLength += items.join(' ').length;
          }
        }

        // Check for blockquotes
        const quotes = section.querySelectorAll('blockquote');
        for (const quote of Array.from(quotes)) {
          const text = normalizeText(quote.textContent || '');
          if (text && text.length > 20) {
            contentBlocks.push({
              type: 'quote',
              text,
            });
            totalTextLength += text.length;
          }
        }

        // Include if has meaningful content:
        // - At least 100 chars of prose content, OR
        // - Has a meaningful subheading (even short titles like "The Corica Way to mine")
        if ((contentBlocks.length > 0 && totalTextLength >= 100) ||
            (hasSubheading && totalTextLength >= 15)) {
          processedTitles.add(headingText.toLowerCase());

          // Extract visual properties
          const bgColor = window.getComputedStyle(section).backgroundColor;
          const visualProps: any = {};

          if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
            visualProps.backgroundColor = bgColor;
          }

          // Check for background image
          const bgImage = getComputedStyle(section).backgroundImage;
          if (bgImage && bgImage !== 'none' && !bgImage.includes('gradient')) {
            const match = bgImage.match(/url\(['"]?([^'"]+)['"]?\)/);
            if (match) {
              visualProps.backgroundImage = { src: match[1], alt: '' };
            }
          }

          // Determine text color
          const firstText = section.querySelector('h2, h3, p');
          if (firstText) {
            const textColor = getComputedStyle(firstText).color;
            const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (rgba) {
              const r = parseInt(rgba[1]);
              const g = parseInt(rgba[2]);
              const b = parseInt(rgba[3]);
              const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
              visualProps.customTextColor = textColor;
            }
          }

          sections.push({
            title: headingText,
            content: contentBlocks,
            visualProps,
          });
        }
      }

      return sections.slice(0, 5); // Max 5 content sections
    });

    // Map to ContentSection type
    return result.map((section: any): ContentSection => {
      const contentSection: ContentSection = {
        type: 'content',
        title: section.title,
        content: section.content,
      };

      // Add visual properties
      if (section.visualProps) {
        const vp = section.visualProps;
        if (vp.backgroundColor) {
          contentSection.backgroundColor = vp.backgroundColor;
        }
        if (vp.backgroundImage?.src) {
          contentSection.backgroundImage = {
            src: resolveUrl(vp.backgroundImage.src, baseUrl),
            alt: vp.backgroundImage.alt || '',
          };
        }
        if (vp.textColor) {
          contentSection.textColor = vp.textColor;
        }
        if (vp.customTextColor) {
          contentSection.customTextColor = vp.customTextColor;
        }
      }

      return contentSection;
    });
  }

  /**
   * Extract testimonials section from the page.
   * Looks for quotes with attribution, often in carousels.
   * More strict detection to avoid false positives.
   */
  private async extractTestimonialsSection(
    client: any,
    baseUrl: string
  ): Promise<TestimonialsSection | null> {
    const result = await client.evaluate(() => {
      const normalizeText = (text: string): string => {
        return text.replace(/\s+/g, ' ').trim();
      };

      // Find testimonial sections - more specific selectors
      const sectionSelectors = [
        'section[class*="testimonial"]',
        'div[class*="testimonial"]:not([class*="item"])',
        'section[class*="review"]',
        'section[class*="quote"]',
        '[class*="testimonials-section"]',
        '[class*="reviews-section"]',
        '[data-section="testimonials"]',
      ];

      let section: Element | null = null;

      for (const selector of sectionSelectors) {
        try {
          const el = document.querySelector(selector);
          if (el) {
            // Verify it looks like testimonials (has blockquote or multiple similar items with text)
            const hasBlockquote = el.querySelector('blockquote');
            const hasQuoteClass = el.querySelector('[class*="quote-text"], [class*="testimonial-text"]');
            const hasQuoteIcon = el.querySelector('[class*="quote-icon"], .fa-quote');

            if (hasBlockquote || hasQuoteClass || hasQuoteIcon) {
              section = el;
              break;
            }
          }
        } catch (e) {
          // Invalid selector
        }
      }

      // If no explicit testimonial section found, don't try to guess
      // (reduces false positives)
      if (!section) return null;

      const items: Array<{
        quote: string;
        author: string;
        role?: string;
        company?: string;
        avatar?: { src: string; alt: string };
      }> = [];

      // Find individual testimonial items - more specific selectors
      const itemSelectors = [
        '[class*="testimonial-item"]', '[class*="testimonial-card"]',
        '[class*="review-item"]', '[class*="review-card"]',
        '.testimonial', '.review',
        '[class*="slide"]:has(blockquote)', '.owl-item', '.slick-slide',
        // Elementor
        '.elementor-testimonial', '.elementor-widget-testimonial-carousel',
      ].join(', ');

      const testimonialItems = section.querySelectorAll(itemSelectors);

      // Fallback: if no items found, check for blockquotes directly
      const itemsToProcess = testimonialItems.length > 0
        ? testimonialItems
        : section.querySelectorAll('blockquote');

      const processedQuotes = new Set<string>();

      itemsToProcess.forEach((item) => {
        // Find quote text - prioritize blockquote
        const quoteSelectors = [
          'blockquote', '[class*="quote-text"]', '[class*="testimonial-text"]',
          '[class*="content"]:not([class*="meta"])', 'q',
        ];
        let quoteEl: Element | null = null;
        for (const sel of quoteSelectors) {
          quoteEl = item.querySelector(sel);
          if (quoteEl) break;
        }
        // If item itself is blockquote
        if (!quoteEl && item.tagName.toLowerCase() === 'blockquote') {
          quoteEl = item;
        }

        // Find author
        const authorSelectors = [
          '[class*="author"]', '[class*="name"]:not([class*="company"])',
          'cite', '.testimonial-name', 'strong:last-of-type',
        ];
        let authorEl: Element | null = null;
        for (const sel of authorSelectors) {
          authorEl = item.querySelector(sel);
          if (authorEl) break;
        }

        const roleEl = item.querySelector('[class*="role"], [class*="title"], [class*="position"], [class*="job"]');
        const companyEl = item.querySelector('[class*="company"], [class*="org"], [class*="business"]');
        const avatarEl = item.querySelector('img[class*="avatar"], img[class*="photo"], img[class*="profile"]');

        const quote = normalizeText(quoteEl?.textContent || '');
        const author = normalizeText(authorEl?.textContent || '');

        // Stricter validation for testimonials:
        // 1. Quote must be at least 30 chars (short quotes are usually not testimonials)
        // 2. Quote must be under 500 chars (too long suggests it's not a testimonial)
        // 3. Must not be already processed
        // 4. Should look like natural language (has spaces, not just a title)
        const wordCount = quote.split(' ').length;
        if (!quote || quote.length < 30 || quote.length > 500 ||
            processedQuotes.has(quote) || wordCount < 5) {
          return;
        }

        processedQuotes.add(quote);

        const testimonial: any = {
          quote,
          author: author || 'Customer',
        };

        if (roleEl) {
          const role = normalizeText(roleEl.textContent || '');
          if (role && role !== author && role.length < 100) {
            testimonial.role = role;
          }
        }

        if (companyEl) {
          const company = normalizeText(companyEl.textContent || '');
          if (company && company !== author && company.length < 100) {
            testimonial.company = company;
          }
        }

        if (avatarEl) {
          const src = avatarEl.getAttribute('src') || '';
          if (src && !src.includes('placeholder')) {
            testimonial.avatar = {
              src,
              alt: avatarEl.getAttribute('alt') || author,
            };
          }
        }

        items.push(testimonial);
      });

      // Only return if we found actual testimonials
      if (items.length === 0) return null;

      // Extract section title - look for h2 that's not inside testimonial items
      const titleSelectors = [
        ':scope > h2', ':scope > div > h2', ':scope > header h2',
        ':scope > [class*="title"] h2', 'h2:first-of-type',
      ];
      let sectionTitle = '';
      for (const sel of titleSelectors) {
        try {
          const titleEl = section.querySelector(sel);
          if (titleEl) {
            sectionTitle = normalizeText(titleEl.textContent || '');
            break;
          }
        } catch (e) {
          // Invalid selector
        }
      }

      // Extract visual properties
      const visualProps: any = {};
      const bgColor = getComputedStyle(section).backgroundColor;
      if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
        visualProps.backgroundColor = bgColor;
      }

      // Determine text color
      const firstText = section.querySelector('h2, h3, p, blockquote');
      if (firstText) {
        const textColor = getComputedStyle(firstText).color;
        const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgba) {
          const r = parseInt(rgba[1]);
          const g = parseInt(rgba[2]);
          const b = parseInt(rgba[3]);
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
          visualProps.customTextColor = textColor;
        }
      }

      return {
        title: sectionTitle || undefined,
        items,
        visualProps,
      };
    });

    if (!result || result.items.length === 0) return null;

    const testimonialsSection: TestimonialsSection = {
      type: 'testimonials',
      title: result.title,
      items: result.items.map((item: any): TestimonialItem => ({
        quote: item.quote,
        author: item.author,
        role: item.role,
        company: item.company,
        avatar: item.avatar ? {
          src: resolveUrl(item.avatar.src, baseUrl),
          alt: item.avatar.alt,
        } : undefined,
      })),
    };

    // Add visual properties
    if (result.visualProps) {
      const vp = result.visualProps;
      if (vp.backgroundColor) {
        testimonialsSection.backgroundColor = vp.backgroundColor;
      }
      if (vp.textColor) {
        testimonialsSection.textColor = vp.textColor;
      }
      if (vp.customTextColor) {
        testimonialsSection.customTextColor = vp.customTextColor;
      }
    }

    return testimonialsSection;
  }

  /**
   * Extract CTA sections from the page.
   * Looks for call-to-action banners/sections.
   */
  private async extractCTASections(client: any, baseUrl: string): Promise<CTASection[]> {
    const result = await client.evaluate(() => {
      const sections: Array<{
        title: string;
        subtitle?: string;
        cta: { text: string; href: string };
        secondaryCta?: { text: string; href: string };
        background?: string;
        visualProps?: {
          backgroundColor?: string;
          backgroundImage?: { src: string; alt: string };
          textColor?: 'light' | 'dark';
          customTextColor?: string;
        };
      }> = [];

      // Find CTA-like sections
      const ctaSections = document.querySelectorAll(
        'section[class*="cta"], [class*="call-to-action"], section[class*="banner"]:not([class*="hero"])'
      );

      ctaSections.forEach((section) => {
        const titleEl = section.querySelector('h2, h3, [class*="title"]');
        const subtitleEl = section.querySelector('p, [class*="subtitle"]');
        const ctaEls = section.querySelectorAll('a[class*="btn"], a[class*="button"], button');

        const title = titleEl?.textContent?.trim() || '';

        if (!title || ctaEls.length === 0) return;

        const ctas: Array<{ text: string; href: string }> = [];
        ctaEls.forEach((el) => {
          const text = (el as HTMLElement).innerText?.trim();
          const href = el.getAttribute('href') || '#';
          if (text && text.length < 50) {
            ctas.push({ text, href });
          }
        });

        if (ctas.length === 0) return;

        // Extract visual properties
        const visualProps: any = {};
        const bgColor = getComputedStyle(section).backgroundColor;
        if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
          visualProps.backgroundColor = bgColor;
        }

        // Check for background image
        const bgImage = getComputedStyle(section).backgroundImage;
        if (bgImage && bgImage !== 'none' && !bgImage.includes('gradient')) {
          const match = bgImage.match(/url\(['"]?([^'"]+)['"]?\)/);
          if (match) {
            visualProps.backgroundImage = { src: match[1], alt: '' };
          }
        }

        // Determine text color
        if (titleEl) {
          const textColor = getComputedStyle(titleEl).color;
          const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          if (rgba) {
            const r = parseInt(rgba[1]);
            const g = parseInt(rgba[2]);
            const b = parseInt(rgba[3]);
            const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
            visualProps.customTextColor = textColor;
          }
        }

        sections.push({
          title,
          subtitle: subtitleEl?.textContent?.trim(),
          cta: ctas[0],
          secondaryCta: ctas[1],
          visualProps,
        });
      });

      return sections.slice(0, 2); // Max 2 CTA sections
    });

    return result.map((section: any): CTASection => {
      const ctaSection: CTASection = {
        type: 'cta',
        title: section.title,
        subtitle: section.subtitle,
        cta: {
          text: section.cta.text,
          href: section.cta.href,
          variant: 'primary',
        },
        secondaryCta: section.secondaryCta ? {
          text: section.secondaryCta.text,
          href: section.secondaryCta.href,
          variant: 'secondary',
        } : undefined,
      };

      // Add visual properties
      if (section.visualProps) {
        const vp = section.visualProps;
        if (vp.backgroundColor) {
          ctaSection.backgroundColor = vp.backgroundColor;
          // Also set the legacy background field for backwards compatibility
          ctaSection.background = vp.backgroundColor;
        }
        if (vp.backgroundImage?.src) {
          ctaSection.backgroundImage = {
            src: resolveUrl(vp.backgroundImage.src, baseUrl),
            alt: vp.backgroundImage.alt || '',
          };
        }
        if (vp.textColor) {
          ctaSection.textColor = vp.textColor;
        }
        if (vp.customTextColor) {
          ctaSection.customTextColor = vp.customTextColor;
        }
      }

      return ctaSection;
    });
  }

  /**
   * Extract footer section from the page.
   * Looks for the footer element with link columns, social links, and copyright.
   */
  private async extractFooterSection(
    client: any,
    baseUrl: string
  ): Promise<FooterSection | undefined> {
    const result = await client.evaluate(() => {
      // Find footer element with expanded selectors for WordPress/theme builders
      let footer = document.querySelector('footer, [role="contentinfo"], [class*="footer"]');

      // Fallback: look for common WordPress footer patterns
      if (!footer) {
        footer = document.querySelector('[class*="site-info"], [class*="colophon"], #colophon, #footer-wrapper');
      }

      // Last resort: find the last major section of the page
      if (!footer) {
        const allSections = document.querySelectorAll('body > div, body > section');
        if (allSections.length > 0) {
          footer = allSections[allSections.length - 1];
        }
      }

      if (!footer) return null;

      // For logo extraction, also check parent/sibling containers
      // Sometimes the logo is in a wrapper that contains the footer
      const footerWrapper = footer.parentElement;
      const logoSearchArea = footerWrapper && footerWrapper !== document.body ? footerWrapper : footer;

      // Extract logo - prioritize company logo, skip only obvious design credit logos
      let logo: { src: string; alt: string } | null = null;

      // Simple check: skip only images that clearly link to design agencies
      const isDesignCreditImage = (img: Element): boolean => {
        const parentAnchor = img.closest('a');
        if (!parentAnchor) return false;

        const href = (parentAnchor.getAttribute('href') || '').toLowerCase();
        // Skip if linking to known design agency domains
        return href.includes('brandideology') ||
               href.includes('agency.') ||
               href.includes('webdesign') ||
               (href.includes('design') && !href.startsWith('/') && !href.includes(window.location.hostname));
      };

      // Strategy 1: Look for explicit logo image (class or src contains "logo")
      const explicitLogos = logoSearchArea.querySelectorAll('img[class*="logo"], img[src*="logo"], .logo img, [class*="logo"] img');
      for (const img of Array.from(explicitLogos)) {
        if (isDesignCreditImage(img)) continue;
        const src = img.getAttribute('src');
        if (src) {
          logo = { src, alt: img.getAttribute('alt') || 'Logo' };
          break;
        }
      }

      // Strategy 2: Look for SVG logos (often company logos)
      if (!logo) {
        const allImages = logoSearchArea.querySelectorAll('img');
        for (const img of Array.from(allImages)) {
          const src = img.getAttribute('src') || '';
          if (!src.toLowerCase().endsWith('.svg')) continue;
          if (isDesignCreditImage(img)) continue;
          logo = { src, alt: img.getAttribute('alt') || 'Logo' };
          break;
        }
      }

      // Strategy 3: First valid non-credit image (fallback)
      if (!logo) {
        const footerImages = logoSearchArea.querySelectorAll('img');
        for (const img of Array.from(footerImages)) {
          if (isDesignCreditImage(img)) continue;
          const src = img.getAttribute('src');
          if (src) {
            logo = { src, alt: img.getAttribute('alt') || 'Logo' };
            break;
          }
        }
      }

      // Extract tagline
      let tagline = '';
      const taglineEl = footer.querySelector('[class*="tagline"], [class*="slogan"], footer > p:first-of-type');
      if (taglineEl) {
        tagline = (taglineEl as HTMLElement).innerText?.trim() || '';
      }

      // Extract link columns
      const columns: Array<{ title: string; links: Array<{ label: string; href: string }> }> = [];
      const columnContainers = footer.querySelectorAll(
        '[class*="column"], [class*="col"], .widget, nav, ul[class*="menu"]'
      );

      columnContainers.forEach((container) => {
        const titleEl = container.querySelector('h3, h4, h5, [class*="title"], [class*="heading"]');
        const links = container.querySelectorAll('a');

        if (links.length > 0) {
          const columnLinks: Array<{ label: string; href: string }> = [];
          links.forEach((link) => {
            const label = link.textContent?.trim() || '';
            const href = link.getAttribute('href') || '';
            if (label && href && label.length < 50) {
              columnLinks.push({ label, href });
            }
          });

          if (columnLinks.length > 0) {
            columns.push({
              title: titleEl?.textContent?.trim() || 'Links',
              links: columnLinks,
            });
          }
        }
      });

      // Extract social links
      const social: Array<{ platform: string; href: string; icon?: string }> = [];
      const socialLinks = footer.querySelectorAll(
        'a[href*="facebook"], a[href*="twitter"], a[href*="linkedin"], a[href*="instagram"], a[href*="youtube"], [class*="social"] a'
      );

      socialLinks.forEach((link) => {
        const href = link.getAttribute('href') || '';
        let platform = 'social';

        if (href.includes('facebook')) platform = 'facebook';
        else if (href.includes('twitter') || href.includes('x.com')) platform = 'twitter';
        else if (href.includes('linkedin')) platform = 'linkedin';
        else if (href.includes('instagram')) platform = 'instagram';
        else if (href.includes('youtube')) platform = 'youtube';

        // Avoid duplicates
        if (!social.find(s => s.href === href)) {
          social.push({
            platform,
            href,
            icon: link.querySelector('i, svg')?.className,
          });
        }
      });

      // Extract copyright
      let copyright = '';
      const copyrightEl = footer.querySelector(
        '[class*="copyright"], [class*="copy"], footer p:last-of-type, small'
      );
      if (copyrightEl) {
        copyright = (copyrightEl as HTMLElement).innerText?.trim() || '';
      }

      // Extract contact info - uses both semantic HTML and pattern matching
      const contact: { address?: string; phone?: string; email?: string } = {};

      // Get footer text and HTML for pattern matching
      const footerText = (footer as HTMLElement).innerText || '';
      const footerHtml = footer.innerHTML || '';

      // Strategy 1: Semantic HTML (existing)
      const addressEl = footer.querySelector('address, [class*="address"], [class*="location"]');
      if (addressEl) {
        contact.address = (addressEl as HTMLElement).innerText?.trim();
      }

      const phoneLink = footer.querySelector('a[href^="tel:"]');
      if (phoneLink) {
        contact.phone = phoneLink.textContent?.trim() || phoneLink.getAttribute('href')?.replace('tel:', '');
      }

      const emailLink = footer.querySelector('a[href^="mailto:"]');
      if (emailLink) {
        contact.email = emailLink.textContent?.trim() || emailLink.getAttribute('href')?.replace('mailto:', '');
      }

      // Strategy 2: Pattern matching for plain text (NEW)

      // Email - check text and mailto links in HTML
      if (!contact.email) {
        const emailPattern = /[\w.-]+@[\w.-]+\.[a-z]{2,}/gi;
        const mailtoMatch = footerHtml.match(/mailto:([\w.-]+@[\w.-]+\.[a-z]{2,})/i);
        const textEmailMatch = footerText.match(emailPattern);
        if (mailtoMatch) {
          contact.email = mailtoMatch[1];
        } else if (textEmailMatch) {
          contact.email = textEmailMatch[0];
        }
      }

      // Phone - various international formats
      if (!contact.phone) {
        const phonePatterns = [
          // US/Canada: (123) 456-7890 or 123-456-7890 or +1 123 456 7890
          /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/,
          // International with country code: +XX XXX XXX XXXX
          /\+\d{1,3}[-.\s]?\d{2,4}[-.\s]?\d{2,4}[-.\s]?\d{2,4}/,
          // Generic: XXXX XXX XXX or similar patterns
          /\d{4}[-.\s]\d{3}[-.\s]\d{3}/,
        ];
        for (const pattern of phonePatterns) {
          const match = footerText.match(pattern);
          if (match) {
            contact.phone = match[0].trim();
            break;
          }
        }
      }

      // Location - pattern matching for common location patterns
      if (!contact.address) {
        const locationPatterns = [
          // "Located in City" or "Based in City, Country"
          /(?:located?\s+(?:in|at)|based\s+in|headquarters?:?|office:?|location:?)\s*([^.\n,]{3,50}(?:,\s*[^.\n]{2,30})?)/i,
          // "City, Country" with comma
          /(?:^|[•\-\n])\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?,\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/m,
          // "City Country" without comma (like "Abidjan Côte d'Ivoire")
          // Match city name followed by known country patterns
          /\b([A-Z][a-z]+(?:\s+[A-Z][a-zÀ-ÿ']+)*)\b/gm,
        ];

        // First try structured patterns
        for (let i = 0; i < locationPatterns.length - 1; i++) {
          const match = footerText.match(locationPatterns[i]);
          if (match && match[1]) {
            const location = match[1].trim();
            if (location.length >= 5 && location.length <= 80) {
              contact.address = location;
              break;
            }
          }
        }

        // Fallback: Look for lines that look like locations
        // Check for patterns like "City Country" or "City\nCountry" in footer
        if (!contact.address) {
          // Split by line breaks and look for location-like lines
          const lines = footerText.split(/[\n\r]+/).map(l => l.trim()).filter(l => l);

          // Common country/region indicators
          const locationIndicators = [
            'd\'ivoire', 'côte', 'africa', 'ghana', 'nigeria', 'kenya', 'south africa',
            'australia', 'usa', 'uk', 'canada', 'france', 'germany', 'spain', 'italy',
            'netherlands', 'belgium', 'switzerland', 'austria', 'singapore', 'dubai',
            'emirates', 'india', 'china', 'japan', 'brazil', 'mexico'
          ];

          for (const line of lines) {
            const lower = line.toLowerCase();
            // Skip lines that are clearly not locations
            if (lower.includes('©') || lower.includes('copyright') ||
                lower.includes('privacy') || lower.includes('terms') ||
                lower.includes('designed by') || lower.length < 5 || lower.length > 80) {
              continue;
            }

            // Check if line contains location indicator
            if (locationIndicators.some(ind => lower.includes(ind))) {
              contact.address = line;
              break;
            }
          }
        }
      }

      // Copyright - enhanced pattern matching
      if (!copyright) {
        const copyrightPatterns = [
          /(?:©|\(c\)|copyright)\s*(\d{4})?\s*([^.\n]*(?:all\s+rights\s+reserved)?)/i,
          /(\d{4})\s*[-–]\s*(\d{4})?\s*([^.\n]*)/i,  // 2020-2024 Company Name
        ];
        for (const pattern of copyrightPatterns) {
          const match = footerText.match(pattern);
          if (match) {
            copyright = match[0].trim();
            break;
          }
        }
      }

      // Extract visual properties
      const visualProps: any = {};
      const bgColor = getComputedStyle(footer).backgroundColor;
      if (bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
        visualProps.backgroundColor = bgColor;
      }

      // Determine text color
      const firstText = footer.querySelector('h2, h3, p, a');
      if (firstText) {
        const textColor = getComputedStyle(firstText).color;
        const rgba = textColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgba) {
          const r = parseInt(rgba[1]);
          const g = parseInt(rgba[2]);
          const b = parseInt(rgba[3]);
          const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          visualProps.textColor = luminance > 0.6 ? 'light' : 'dark';
          visualProps.customTextColor = textColor;
        }
      }

      return {
        logo,
        tagline,
        columns,
        social,
        copyright,
        contact: Object.keys(contact).length > 0 ? contact : undefined,
        visualProps,
      };
    });

    if (!result) return undefined;

    // Deduplicate columns by title
    const uniqueColumns = new Map<string, FooterColumn>();
    for (const col of result.columns) {
      if (!uniqueColumns.has(col.title)) {
        uniqueColumns.set(col.title, {
          title: col.title,
          links: col.links.map((link: any) => ({
            label: link.label,
            href: resolveUrl(link.href, baseUrl),
          })),
        });
      }
    }

    const footer: FooterSection = {
      type: 'footer',
      columns: Array.from(uniqueColumns.values()),
    };

    if (result.logo?.src) {
      footer.logo = {
        src: resolveUrl(result.logo.src, baseUrl),
        alt: result.logo.alt,
      };
    }

    if (result.tagline) {
      footer.tagline = result.tagline;
    }

    if (result.social && result.social.length > 0) {
      footer.social = result.social.map((s: any): SocialLink => ({
        platform: s.platform,
        href: s.href,
        icon: s.icon,
      }));
    }

    if (result.copyright) {
      footer.copyright = result.copyright;
    }

    if (result.contact) {
      footer.contact = result.contact;
    }

    // Add visual properties
    if (result.visualProps) {
      const vp = result.visualProps;
      if (vp.backgroundColor) {
        footer.backgroundColor = vp.backgroundColor;
      }
      if (vp.textColor) {
        footer.textColor = vp.textColor;
      }
      if (vp.customTextColor) {
        footer.customTextColor = vp.customTextColor;
      }
    }

    return footer;
  }

  /**
   * Extract contact info from header/topbar.
   * WordPress sites often put contact info in header bar, not footer.
   */
  private async extractHeaderContact(
    client: any
  ): Promise<{ email?: string; phone?: string; location?: string } | null> {
    const result = await client.evaluate(() => {
      const contact: { email?: string; phone?: string; location?: string } = {};

      // Search in multiple locations: header, topbar, contact elements, and mobile menu
      const searchAreas = [
        document.querySelector('header'),
        document.querySelector('[class*="header"]'),
        document.querySelector('[class*="topbar"]'),
        document.querySelector('[class*="top-bar"]'),
        document.querySelector('.pop-contact'),
        document.querySelector('[class*="contact-info"]'),
        document.querySelector('[class*="site-info"]'),
      ].filter(Boolean) as Element[];

      // If no specific areas found, search the whole page but exclude footer
      if (searchAreas.length === 0) {
        const body = document.body;
        if (body) searchAreas.push(body);
      }

      for (const area of searchAreas) {
        const text = area.textContent || '';
        const html = area.innerHTML || '';

        // Email - check mailto links first, then text patterns
        if (!contact.email) {
          const mailtoLink = area.querySelector('a[href^="mailto:"]');
          if (mailtoLink) {
            contact.email = mailtoLink.getAttribute('href')?.replace('mailto:', '') ||
                            mailtoLink.textContent?.trim();
          } else {
            const emailMatch = text.match(/[\w.-]+@[\w.-]+\.[a-z]{2,}/i) ||
                               html.match(/mailto:([\w.-]+@[\w.-]+\.[a-z]{2,})/i);
            if (emailMatch) {
              contact.email = emailMatch[1] || emailMatch[0];
            }
          }
        }

        // Phone - check tel links first
        if (!contact.phone) {
          const phoneLink = area.querySelector('a[href^="tel:"]');
          if (phoneLink) {
            contact.phone = phoneLink.getAttribute('href')?.replace('tel:', '') ||
                            phoneLink.textContent?.trim();
          } else {
            const phoneMatch = text.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/);
            if (phoneMatch) {
              contact.phone = phoneMatch[0];
            }
          }
        }

        // Location - look for location elements
        if (!contact.location) {
          const locationEl = area.querySelector('[class*="location"], [class*="address"]');
          if (locationEl) {
            contact.location = locationEl.textContent?.trim();
          }
        }

        // Stop if we found everything
        if (contact.email && contact.phone && contact.location) break;
      }

      return Object.keys(contact).length > 0 ? contact : null;
    });

    return result;
  }
}

/**
 * Create a section content extractor with default options.
 */
export function createSectionContentExtractor(
  options?: SectionContentOptions
): SectionContentExtractor {
  return new SectionContentExtractor({
    extractOptions: options,
  });
}
