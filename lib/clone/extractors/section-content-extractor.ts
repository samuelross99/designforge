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
  GenericSection,
  SectionCTA,
  SectionImage,
  StatItem,
  FeatureItem,
  TestimonialItem,
  FooterColumn,
  SocialLink,
} from '../../types/section-content';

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
        const ctaSections = await this.extractCTASections(client);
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
   * Extract the hero section from the page.
   * Looks for the first large section with h1, background image/video, and CTA buttons.
   */
  private async extractHeroSection(
    client: any,
    baseUrl: string
  ): Promise<HeroSection | null> {
    const result = await client.evaluate(() => {
      // Common hero section selectors
      const heroSelectors = [
        'section[class*="hero"]',
        'div[class*="hero"]',
        '[class*="banner"]',
        '.elementor-section:first-of-type',
        'header + section',
        'main > section:first-of-type',
        '[data-section="hero"]',
      ];

      let heroEl: Element | null = null;

      // Try each selector
      for (const selector of heroSelectors) {
        const el = document.querySelector(selector);
        if (el) {
          heroEl = el;
          break;
        }
      }

      // Fallback: find section containing h1
      if (!heroEl) {
        const h1 = document.querySelector('main h1, article h1');
        if (h1) {
          heroEl = h1.closest('section') || h1.parentElement?.closest('div[class]');
        }
      }

      if (!heroEl) return null;

      // Extract title (h1)
      const h1 = heroEl.querySelector('h1');
      const title = h1?.innerText?.trim() || '';

      if (!title) return null;

      // Extract subtitle (usually p or h2 near h1)
      let subtitle = '';
      const subtitleEl = heroEl.querySelector('h1 + p, h1 + h2, .subtitle, [class*="subtitle"], [class*="tagline"]');
      if (subtitleEl) {
        subtitle = (subtitleEl as HTMLElement).innerText?.trim() || '';
      }

      // Extract CTAs (buttons/links)
      const ctaElements = heroEl.querySelectorAll('a[class*="btn"], a[class*="button"], button, a[class*="cta"]');
      const ctas: Array<{ text: string; href: string; variant: string }> = [];

      ctaElements.forEach((el, i) => {
        const text = (el as HTMLElement).innerText?.trim();
        const href = el.getAttribute('href') || '#';
        if (text && text.length < 50) {
          ctas.push({
            text,
            href,
            variant: i === 0 ? 'primary' : 'secondary',
          });
        }
      });

      // Extract background image
      let backgroundImage: { src: string; alt: string } | null = null;
      const bgStyle = getComputedStyle(heroEl).backgroundImage;
      if (bgStyle && bgStyle !== 'none') {
        const match = bgStyle.match(/url\(['"]?([^'"]+)['"]?\)/);
        if (match) {
          backgroundImage = { src: match[1], alt: 'Hero background' };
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

      return {
        title,
        subtitle,
        ctas,
        backgroundImage,
        backgroundVideo,
        heroImage,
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

      return { title, items };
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
      }> = [];

      // Find feature-like sections
      const featureSelectors = [
        'section[class*="feature"]',
        'section[class*="service"]',
        'div[class*="feature"]',
        '[class*="card-grid"]',
        '.elementor-section[class*="feature"]',
      ];

      const potentialSections = document.querySelectorAll(featureSelectors.join(', '));

      // Also check for sections with multiple similar child elements
      const allSections = document.querySelectorAll('section, div[class*="section"]');

      for (const section of Array.from(allSections)) {
        // Look for repeated card-like structures
        const cards = section.querySelectorAll(
          '[class*="card"], [class*="feature"], [class*="service"], [class*="item"], .elementor-widget-icon-box'
        );

        if (cards.length >= 3) {
          const items: Array<{
            title: string;
            description: string;
            icon?: string;
            image?: { src: string; alt: string };
            href?: string;
          }> = [];

          cards.forEach((card) => {
            const titleEl = card.querySelector('h3, h4, [class*="title"], [class*="heading"]');
            const descEl = card.querySelector('p, [class*="desc"], [class*="content"]');
            const iconEl = card.querySelector('i, svg, [class*="icon"]');
            const imgEl = card.querySelector('img');
            const linkEl = card.querySelector('a[href]');

            const title = titleEl?.textContent?.trim() || '';
            const description = descEl?.textContent?.trim() || '';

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

          if (items.length >= 3) {
            // Extract section title
            const titleEl = section.querySelector(':scope > h2, :scope > [class*="title"] > h2, :scope > div > h2');
            const subtitleEl = section.querySelector(':scope > p, :scope > [class*="subtitle"]');

            sections.push({
              title: titleEl?.textContent?.trim(),
              subtitle: subtitleEl?.textContent?.trim(),
              items,
              layout: cards.length <= 3 ? 'icons' : 'grid',
            });
          }
        }
      }

      // Deduplicate by comparing item titles
      const unique: typeof sections = [];
      const seenItems = new Set<string>();

      for (const section of sections) {
        const key = section.items.map(i => i.title).join('|');
        if (!seenItems.has(key)) {
          seenItems.add(key);
          unique.push(section);
        }
      }

      return unique.slice(0, 3); // Max 3 feature sections
    });

    return result.map((section: any): FeaturesSection => ({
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
    }));
  }

  /**
   * Extract testimonials section from the page.
   * Looks for quotes with attribution, often in carousels.
   */
  private async extractTestimonialsSection(
    client: any,
    baseUrl: string
  ): Promise<TestimonialsSection | null> {
    const result = await client.evaluate(() => {
      // Find testimonial sections
      const selectors = [
        'section[class*="testimonial"]',
        '[class*="testimonial"]',
        '[class*="review"]',
        '[class*="quote"]',
        '.owl-carousel',
        '.slick-slider',
        '[class*="carousel"]',
      ];

      let section: Element | null = null;

      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (el) {
          // Verify it contains quotes
          const hasQuotes = el.querySelector('blockquote, [class*="quote"], q');
          const hasText = (el.textContent?.length || 0) > 50;
          if (hasQuotes || hasText) {
            section = el;
            break;
          }
        }
      }

      if (!section) return null;

      const items: Array<{
        quote: string;
        author: string;
        role?: string;
        company?: string;
        avatar?: { src: string; alt: string };
      }> = [];

      // Find individual testimonial items
      const testimonialItems = section.querySelectorAll(
        '[class*="testimonial"], [class*="review"], [class*="item"], .owl-item, .slick-slide'
      );

      const processedQuotes = new Set<string>();

      testimonialItems.forEach((item) => {
        const quoteEl = item.querySelector('blockquote, [class*="quote"], p, [class*="content"]');
        const authorEl = item.querySelector('[class*="author"], [class*="name"], cite, strong');
        const roleEl = item.querySelector('[class*="role"], [class*="title"], [class*="position"]');
        const companyEl = item.querySelector('[class*="company"], [class*="org"]');
        const avatarEl = item.querySelector('img');

        const quote = quoteEl?.textContent?.trim() || '';
        const author = authorEl?.textContent?.trim() || '';

        // Skip if no quote or already processed
        if (!quote || quote.length < 20 || processedQuotes.has(quote)) return;
        processedQuotes.add(quote);

        const testimonial: any = {
          quote,
          author: author || 'Anonymous',
        };

        if (roleEl) {
          testimonial.role = roleEl.textContent?.trim();
        }

        if (companyEl) {
          testimonial.company = companyEl.textContent?.trim();
        }

        if (avatarEl) {
          testimonial.avatar = {
            src: avatarEl.getAttribute('src') || '',
            alt: avatarEl.getAttribute('alt') || author,
          };
        }

        items.push(testimonial);
      });

      if (items.length === 0) return null;

      // Extract section title
      const titleEl = section.querySelector('h2, [class*="title"]');

      return {
        title: titleEl?.textContent?.trim(),
        items,
      };
    });

    if (!result || result.items.length === 0) return null;

    return {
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
  }

  /**
   * Extract CTA sections from the page.
   * Looks for call-to-action banners/sections.
   */
  private async extractCTASections(client: any): Promise<CTASection[]> {
    const result = await client.evaluate(() => {
      const sections: Array<{
        title: string;
        subtitle?: string;
        cta: { text: string; href: string };
        secondaryCta?: { text: string; href: string };
        background?: string;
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

        const bgColor = getComputedStyle(section).backgroundColor;

        sections.push({
          title,
          subtitle: subtitleEl?.textContent?.trim(),
          cta: ctas[0],
          secondaryCta: ctas[1],
          background: bgColor !== 'rgba(0, 0, 0, 0)' ? bgColor : undefined,
        });
      });

      return sections.slice(0, 2); // Max 2 CTA sections
    });

    return result.map((section: any): CTASection => ({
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
      background: section.background,
    }));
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
      const footer = document.querySelector('footer, [role="contentinfo"], [class*="footer"]');
      if (!footer) return null;

      // Extract logo
      let logo: { src: string; alt: string } | null = null;
      const logoImg = footer.querySelector('img[class*="logo"], a img, .logo img');
      if (logoImg) {
        logo = {
          src: logoImg.getAttribute('src') || '',
          alt: logoImg.getAttribute('alt') || 'Logo',
        };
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

      // Extract contact info
      const contact: { address?: string; phone?: string; email?: string } = {};

      const addressEl = footer.querySelector('address, [class*="address"]');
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

      return {
        logo,
        tagline,
        columns,
        social,
        copyright,
        contact: Object.keys(contact).length > 0 ? contact : undefined,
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

    return footer;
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
