/**
 * DesignForge Metadata Extractor
 *
 * Extracts SEO metadata, Open Graph, Twitter Cards, and structured data.
 *
 * @module designforge/lib/clone/extractors/metadata-extractor
 */

import {
  BaseExtractor,
  type ExtractionContext,
  type ExtractorConfig,
  resolveUrl,
} from './base-extractor';
import type { ExtractedPage } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface SEOMetadata {
  title?: string;
  description?: string;
  keywords?: string[];
  canonical?: string;
  robots?: string;
  author?: string;
  viewport?: string;
  charset?: string;
}

export interface OpenGraphData {
  title?: string;
  description?: string;
  type?: string;
  url?: string;
  image?: string;
  siteName?: string;
  locale?: string;
  [key: string]: string | undefined;
}

export interface TwitterCardData {
  card?: string;
  site?: string;
  creator?: string;
  title?: string;
  description?: string;
  image?: string;
  [key: string]: string | undefined;
}

export interface StructuredDataItem {
  '@context'?: string;
  '@type': string;
  [key: string]: unknown;
}

export interface MetadataExtractionResult {
  /** SEO metadata */
  seo: SEOMetadata;
  /** Open Graph data */
  openGraph: OpenGraphData;
  /** Twitter Card data */
  twitter: TwitterCardData;
  /** JSON-LD structured data */
  structuredData: StructuredDataItem[];
  /** All link elements */
  links: Array<{
    rel: string;
    href: string;
    type?: string;
    hreflang?: string;
  }>;
  /** Alternate language versions */
  alternates: Array<{
    hreflang: string;
    href: string;
  }>;
}

export interface MetadataExtractorOptions {
  /** Extract SEO meta tags */
  extractSEO?: boolean;
  /** Extract Open Graph */
  extractOpenGraph?: boolean;
  /** Extract Twitter Cards */
  extractTwitter?: boolean;
  /** Extract structured data */
  extractStructuredData?: boolean;
}

// =============================================================================
// Metadata Extractor
// =============================================================================

export class MetadataExtractor extends BaseExtractor<MetadataExtractionResult> {
  private extractOptions: MetadataExtractorOptions;

  constructor(config?: Partial<ExtractorConfig & { extractOptions?: MetadataExtractorOptions }>) {
    super({
      name: 'metadata',
      enabled: true,
      ...config,
    });
    this.extractOptions = {
      extractSEO: true,
      extractOpenGraph: true,
      extractTwitter: true,
      extractStructuredData: true,
      ...config?.extractOptions,
    };
  }

  protected async doExtract(
    context: ExtractionContext,
    warnings: string[]
  ): Promise<MetadataExtractionResult> {
    const { client, baseUrl } = context;

    // Extract all metadata in one evaluate call
    const rawData = await client.evaluate(() => {
      const result: {
        title: string;
        metaTags: Array<{ name?: string; property?: string; content?: string; charset?: string; httpEquiv?: string }>;
        linkTags: Array<{ rel: string; href: string; type?: string; hreflang?: string }>;
        jsonLd: string[];
      } = {
        title: document.title,
        metaTags: [],
        linkTags: [],
        jsonLd: [],
      };

      // Extract meta tags
      document.querySelectorAll('meta').forEach(meta => {
        const tag: typeof result.metaTags[0] = {};

        if (meta.name) tag.name = meta.name;
        if (meta.getAttribute('property')) tag.property = meta.getAttribute('property')!;
        if (meta.content) tag.content = meta.content;
        if (meta.getAttribute('charset')) tag.charset = meta.getAttribute('charset')!;
        if (meta.httpEquiv) tag.httpEquiv = meta.httpEquiv;

        if (Object.keys(tag).length > 0) {
          result.metaTags.push(tag);
        }
      });

      // Extract link tags
      document.querySelectorAll('link').forEach(link => {
        if (link.rel && link.href) {
          result.linkTags.push({
            rel: link.rel,
            href: link.href,
            type: link.type || undefined,
            hreflang: link.hreflang || undefined,
          });
        }
      });

      // Extract JSON-LD structured data
      document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
        if (script.textContent) {
          result.jsonLd.push(script.textContent);
        }
      });

      return result;
    });

    // Process SEO metadata
    const seo = this.extractOptions.extractSEO
      ? this.processSEO(rawData.title, rawData.metaTags)
      : {};

    // Process Open Graph
    const openGraph = this.extractOptions.extractOpenGraph
      ? this.processOpenGraph(rawData.metaTags, baseUrl)
      : {};

    // Process Twitter Cards
    const twitter = this.extractOptions.extractTwitter
      ? this.processTwitter(rawData.metaTags, baseUrl)
      : {};

    // Process structured data
    const structuredData = this.extractOptions.extractStructuredData
      ? this.processStructuredData(rawData.jsonLd, warnings)
      : [];

    // Process link tags
    const links = rawData.linkTags.map(link => ({
      rel: link.rel,
      href: resolveUrl(link.href, baseUrl),
      type: link.type,
      hreflang: link.hreflang,
    }));

    // Extract alternate language versions
    const alternates = rawData.linkTags
      .filter(link => link.rel === 'alternate' && link.hreflang)
      .map(link => ({
        hreflang: link.hreflang!,
        href: resolveUrl(link.href, baseUrl),
      }));

    return {
      seo,
      openGraph,
      twitter,
      structuredData,
      links,
      alternates,
    };
  }

  /**
   * Process SEO metadata from meta tags.
   */
  private processSEO(
    title: string,
    metaTags: Array<{ name?: string; property?: string; content?: string; charset?: string; httpEquiv?: string }>
  ): SEOMetadata {
    const seo: SEOMetadata = {
      title,
    };

    for (const meta of metaTags) {
      const name = meta.name?.toLowerCase();
      const content = meta.content;

      if (meta.charset) {
        seo.charset = meta.charset;
        continue;
      }

      if (!name || !content) continue;

      switch (name) {
        case 'description':
          seo.description = content;
          break;
        case 'keywords':
          seo.keywords = content.split(',').map(k => k.trim()).filter(k => k.length > 0);
          break;
        case 'robots':
          seo.robots = content;
          break;
        case 'author':
          seo.author = content;
          break;
        case 'viewport':
          seo.viewport = content;
          break;
      }
    }

    return seo;
  }

  /**
   * Process Open Graph metadata.
   */
  private processOpenGraph(
    metaTags: Array<{ name?: string; property?: string; content?: string }>,
    baseUrl: string
  ): OpenGraphData {
    const og: OpenGraphData = {};

    for (const meta of metaTags) {
      const property = meta.property?.toLowerCase();
      const content = meta.content;

      if (!property?.startsWith('og:') || !content) continue;

      const key = property.replace('og:', '');

      switch (key) {
        case 'title':
          og.title = content;
          break;
        case 'description':
          og.description = content;
          break;
        case 'type':
          og.type = content;
          break;
        case 'url':
          og.url = resolveUrl(content, baseUrl);
          break;
        case 'image':
          og.image = resolveUrl(content, baseUrl);
          break;
        case 'site_name':
          og.siteName = content;
          break;
        case 'locale':
          og.locale = content;
          break;
        default:
          og[key] = content;
      }
    }

    return og;
  }

  /**
   * Process Twitter Card metadata.
   */
  private processTwitter(
    metaTags: Array<{ name?: string; property?: string; content?: string }>,
    baseUrl: string
  ): TwitterCardData {
    const twitter: TwitterCardData = {};

    for (const meta of metaTags) {
      const name = meta.name?.toLowerCase();
      const content = meta.content;

      if (!name?.startsWith('twitter:') || !content) continue;

      const key = name.replace('twitter:', '');

      switch (key) {
        case 'card':
          twitter.card = content;
          break;
        case 'site':
          twitter.site = content;
          break;
        case 'creator':
          twitter.creator = content;
          break;
        case 'title':
          twitter.title = content;
          break;
        case 'description':
          twitter.description = content;
          break;
        case 'image':
          twitter.image = resolveUrl(content, baseUrl);
          break;
        default:
          twitter[key] = content;
      }
    }

    return twitter;
  }

  /**
   * Process JSON-LD structured data.
   */
  private processStructuredData(
    jsonLdScripts: string[],
    warnings: string[]
  ): StructuredDataItem[] {
    const items: StructuredDataItem[] = [];

    for (const script of jsonLdScripts) {
      try {
        const parsed = JSON.parse(script);

        // Handle arrays of items
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item['@type']) {
              items.push(item);
            }
          }
        } else if (parsed['@graph']) {
          // Handle @graph format
          for (const item of parsed['@graph']) {
            if (item['@type']) {
              items.push(item);
            }
          }
        } else if (parsed['@type']) {
          items.push(parsed);
        }
      } catch (error) {
        warnings.push(`Failed to parse JSON-LD: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    return items;
  }
}

/**
 * Create a metadata extractor with default options.
 */
export function createMetadataExtractor(
  options?: MetadataExtractorOptions
): MetadataExtractor {
  return new MetadataExtractor({
    extractOptions: options,
  });
}

/**
 * Extract page metadata for the ExtractedPage type.
 */
export function toExtractedPageMetadata(
  result: MetadataExtractionResult
): ExtractedPage['metadata'] {
  return {
    title: result.seo.title,
    description: result.seo.description,
    keywords: result.seo.keywords,
    canonical: result.seo.canonical,
    robots: result.seo.robots,
    openGraph: result.openGraph as Record<string, string>,
    twitter: result.twitter as Record<string, string>,
    structuredData: result.structuredData,
  };
}
