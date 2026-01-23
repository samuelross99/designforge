/**
 * DesignForge HTML Content Extractor
 *
 * Extracts DOM structure, text content, copy blocks, and forms from pages.
 *
 * @module designforge/lib/clone/extractors/html-content-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
  cleanText,
  resolveUrl,
} from './base-extractor';
import type { ExtractedPage } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface CopyBlock {
  id: string;
  type: 'heading' | 'paragraph' | 'list' | 'quote' | 'cta' | 'label';
  content: string;
  element?: string;
  selector?: string;
}

export interface PageSection {
  id: string;
  type: string;
  selector?: string;
  content?: string;
  children?: PageSection[];
}

export interface FormField {
  name: string;
  type: string;
  label?: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface ExtractedForm {
  action: string;
  method: string;
  fields: FormField[];
}

export interface PageImage {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  localPath?: string;
}

export interface HTMLContentResult {
  /** Page title */
  title: string;
  /** Page type */
  type: ExtractedPage['type'];
  /** Raw HTML */
  html: string;
  /** Plain text content */
  text: string;
  /** Copy blocks */
  copyBlocks: CopyBlock[];
  /** Page sections */
  sections: PageSection[];
  /** Forms */
  forms: ExtractedForm[];
  /** Images */
  images: PageImage[];
}

export interface HTMLContentOptions {
  /** Extract copy blocks */
  extractCopyBlocks?: boolean;
  /** Extract sections */
  extractSections?: boolean;
  /** Extract forms */
  extractForms?: boolean;
  /** Extract images */
  extractImages?: boolean;
  /** Maximum text length to extract */
  maxTextLength?: number;
}

// =============================================================================
// HTML Content Extractor
// =============================================================================

export class HTMLContentExtractor extends BaseExtractor<HTMLContentResult> {
  private extractOptions: HTMLContentOptions;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: HTMLContentOptions }>) {
    super({
      name: 'html-content',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      extractCopyBlocks: true,
      extractSections: true,
      extractForms: true,
      extractImages: true,
      maxTextLength: 100000,
      ...config?.extractOptions,
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<HTMLContentResult> {
    const { client, baseUrl } = context;

    // Get basic content from browser client
    const extracted = await client.extract();
    const html = await client.html();
    const text = await client.text();

    // Determine page type
    const pageType = this.determinePageType(context.path, html, extracted);

    // Extract copy blocks
    const copyBlocks = this.extractOptions.extractCopyBlocks
      ? await this.extractCopyBlocks(client)
      : [];

    // Extract sections
    const sections = this.extractOptions.extractSections
      ? await this.extractSections(client)
      : [];

    // Extract forms
    const forms = this.extractOptions.extractForms
      ? this.extractForms(extracted.forms)
      : [];

    // Extract images
    const images = this.extractOptions.extractImages
      ? this.extractImages(extracted.images, baseUrl)
      : [];

    // Truncate text if needed
    const trimmedText = text.length > this.extractOptions.maxTextLength!
      ? text.slice(0, this.extractOptions.maxTextLength!) + '...'
      : text;

    if (text.length > this.extractOptions.maxTextLength!) {
      warnings.push(`Text content truncated from ${text.length} to ${this.extractOptions.maxTextLength} characters`);
    }

    return {
      title: extracted.metadata.title || 'Untitled',
      type: pageType,
      html,
      text: trimmedText,
      copyBlocks,
      sections,
      forms,
      images,
    };
  }

  /**
   * Determine the page type based on URL path and content.
   */
  private determinePageType(
    path: string,
    html: string,
    extracted: { forms: Array<{ action: string }> }
  ): ExtractedPage['type'] {
    const lowerPath = path.toLowerCase();
    const lowerHtml = html.toLowerCase();

    // Check path patterns
    if (path === '/' || path === '') {
      return 'landing';
    }

    if (lowerPath.includes('/blog') || lowerPath.includes('/news') || lowerPath.includes('/article')) {
      // Check if it's a listing or single post
      if (lowerPath.match(/\/blog\/?$/) || lowerPath.match(/\/news\/?$/)) {
        return 'listing';
      }
      return 'blog';
    }

    if (lowerPath.includes('/product') || lowerPath.includes('/item')) {
      return 'detail';
    }

    if (lowerPath.includes('/contact') || lowerPath.includes('/signup') || lowerPath.includes('/register')) {
      return 'form';
    }

    if (lowerPath.includes('/login') || lowerPath.includes('/signin')) {
      return 'form';
    }

    if (lowerPath.includes('/cart') || lowerPath.includes('/checkout')) {
      return 'utility';
    }

    if (lowerPath.includes('/search') || lowerPath.includes('/results')) {
      return 'listing';
    }

    if (lowerPath.includes('/category') || lowerPath.includes('/tag')) {
      return 'listing';
    }

    // Check content patterns
    if (extracted.forms.length > 0) {
      const hasSignificantForm = extracted.forms.some(f =>
        f.action.includes('contact') ||
        f.action.includes('subscribe') ||
        f.action.includes('signup')
      );
      if (hasSignificantForm) {
        return 'form';
      }
    }

    // Check for listing indicators
    if (lowerHtml.includes('class="product-grid"') ||
        lowerHtml.includes('class="item-list"') ||
        lowerHtml.includes('class="post-list"')) {
      return 'listing';
    }

    // Check for hero section (landing indicator)
    if (lowerHtml.includes('class="hero"') || lowerHtml.includes('id="hero"')) {
      return 'landing';
    }

    // Default to content page
    return 'content';
  }

  /**
   * Extract copy blocks from the page.
   */
  private async extractCopyBlocks(client: any): Promise<CopyBlock[]> {
    const blocks: CopyBlock[] = [];
    let blockId = 0;

    try {
      const result = await client.evaluate(() => {
        const blocks: Array<{
          type: string;
          content: string;
          element: string;
          selector: string;
        }> = [];

        // Extract headings
        document.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((el, i) => {
          const text = (el as HTMLElement).innerText?.trim();
          if (text && text.length > 0) {
            blocks.push({
              type: 'heading',
              content: text,
              element: el.tagName.toLowerCase(),
              selector: `${el.tagName.toLowerCase()}:nth-of-type(${i + 1})`,
            });
          }
        });

        // Extract paragraphs
        document.querySelectorAll('p').forEach((el, i) => {
          const text = (el as HTMLElement).innerText?.trim();
          if (text && text.length > 20) {
            blocks.push({
              type: 'paragraph',
              content: text,
              element: 'p',
              selector: `p:nth-of-type(${i + 1})`,
            });
          }
        });

        // Extract lists
        document.querySelectorAll('ul, ol').forEach((el, i) => {
          const items = Array.from(el.querySelectorAll('li'))
            .map(li => (li as HTMLElement).innerText?.trim())
            .filter(t => t && t.length > 0);
          if (items.length > 0) {
            blocks.push({
              type: 'list',
              content: items.join('\n'),
              element: el.tagName.toLowerCase(),
              selector: `${el.tagName.toLowerCase()}:nth-of-type(${i + 1})`,
            });
          }
        });

        // Extract blockquotes
        document.querySelectorAll('blockquote').forEach((el, i) => {
          const text = (el as HTMLElement).innerText?.trim();
          if (text && text.length > 0) {
            blocks.push({
              type: 'quote',
              content: text,
              element: 'blockquote',
              selector: `blockquote:nth-of-type(${i + 1})`,
            });
          }
        });

        // Extract CTAs (buttons and links with CTA-like text)
        document.querySelectorAll('button, a.btn, a.button, [class*="cta"], [class*="CTA"]').forEach((el, i) => {
          const text = (el as HTMLElement).innerText?.trim();
          if (text && text.length > 0 && text.length < 50) {
            blocks.push({
              type: 'cta',
              content: text,
              element: el.tagName.toLowerCase(),
              selector: `[data-cta]:nth-of-type(${i + 1})`,
            });
          }
        });

        // Extract labels
        document.querySelectorAll('label').forEach((el, i) => {
          const text = (el as HTMLElement).innerText?.trim();
          if (text && text.length > 0) {
            blocks.push({
              type: 'label',
              content: text,
              element: 'label',
              selector: `label:nth-of-type(${i + 1})`,
            });
          }
        });

        return blocks;
      });

      for (const block of result) {
        blocks.push({
          id: `block-${++blockId}`,
          type: block.type as CopyBlock['type'],
          content: cleanText(block.content),
          element: block.element,
          selector: block.selector,
        });
      }
    } catch (error) {
      console.warn('[HTMLContentExtractor] Failed to extract copy blocks:', error);
    }

    return blocks;
  }

  /**
   * Extract page sections.
   */
  private async extractSections(client: any): Promise<PageSection[]> {
    const sections: PageSection[] = [];
    let sectionId = 0;

    try {
      const result = await client.evaluate(() => {
        const sections: Array<{
          type: string;
          selector: string;
          content: string;
        }> = [];

        // Look for semantic sections
        const sectionElements = document.querySelectorAll(
          'header, nav, main, section, article, aside, footer, [role="banner"], [role="navigation"], [role="main"], [role="contentinfo"]'
        );

        sectionElements.forEach((el, i) => {
          const tag = el.tagName.toLowerCase();
          const role = el.getAttribute('role');
          const className = el.className;
          const id = el.id;

          let type = role || tag;
          if (className) {
            // Try to infer type from class names
            const classLower = className.toLowerCase();
            if (classLower.includes('hero')) type = 'hero';
            else if (classLower.includes('feature')) type = 'features';
            else if (classLower.includes('testimonial')) type = 'testimonials';
            else if (classLower.includes('pricing')) type = 'pricing';
            else if (classLower.includes('faq')) type = 'faq';
            else if (classLower.includes('cta')) type = 'cta';
            else if (classLower.includes('contact')) type = 'contact';
            else if (classLower.includes('about')) type = 'about';
            else if (classLower.includes('team')) type = 'team';
          }

          const selector = id ? `#${id}` : `${tag}:nth-of-type(${i + 1})`;
          const content = (el as HTMLElement).innerText?.slice(0, 500) || '';

          sections.push({ type, selector, content });
        });

        return sections;
      });

      for (const section of result) {
        sections.push({
          id: `section-${++sectionId}`,
          type: section.type,
          selector: section.selector,
          content: cleanText(section.content),
        });
      }
    } catch (error) {
      console.warn('[HTMLContentExtractor] Failed to extract sections:', error);
    }

    return sections;
  }

  /**
   * Transform extracted forms to our format.
   */
  private extractForms(forms: Array<{
    action: string;
    method: string;
    fields: Array<{
      name: string;
      type: string;
      label?: string;
      placeholder?: string;
      required?: boolean;
      options?: string[];
    }>;
  }>): ExtractedForm[] {
    return forms.map(form => ({
      action: form.action,
      method: form.method.toUpperCase(),
      fields: form.fields.map(field => ({
        name: field.name,
        type: field.type,
        label: field.label,
        placeholder: field.placeholder,
        required: field.required,
        options: field.options,
      })),
    }));
  }

  /**
   * Transform extracted images to our format.
   */
  private extractImages(
    images: Array<{
      src: string;
      alt?: string;
      width?: number;
      height?: number;
    }>,
    baseUrl: string
  ): PageImage[] {
    return images.map(img => ({
      src: resolveUrl(img.src, baseUrl),
      alt: img.alt,
      width: img.width,
      height: img.height,
    }));
  }
}

/**
 * Create an HTML content extractor with default options.
 */
export function createHTMLContentExtractor(
  options?: HTMLContentOptions
): HTMLContentExtractor {
  return new HTMLContentExtractor({
    extractOptions: options,
  });
}
