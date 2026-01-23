/**
 * DesignForge SEO Checker
 *
 * Validates basic SEO requirements including meta tags, canonical URLs,
 * OpenGraph tags, and structured data (JSON-LD).
 *
 * @module designforge/lib/checkers/seo-checker
 */

import { BaseChecker, type RawIssue, type CheckContext, type BaseCheckerOptions } from './base-checker';
import type { Severity } from '../types/config';

/**
 * SEO data collected from the page
 */
interface SEOData {
  title: string | null;
  description: string | null;
  canonical: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  ogUrl: string | null;
  ogType: string | null;
  twitterCard: string | null;
  twitterTitle: string | null;
  twitterDescription: string | null;
  twitterImage: string | null;
  jsonLd: string[];
  robots: string | null;
  viewport: string | null;
  lang: string | null;
  hreflang: string[];
}

/**
 * Options for SEOChecker
 */
export interface SEOCheckerOptions extends Partial<BaseCheckerOptions> {
  /** Minimum title length (default: 10) */
  minTitleLength?: number;
  /** Maximum title length (default: 60) */
  maxTitleLength?: number;
  /** Minimum description length (default: 50) */
  minDescriptionLength?: number;
  /** Maximum description length (default: 160) */
  maxDescriptionLength?: number;
  /** Whether to require canonical URL (default: true) */
  requireCanonical?: boolean;
  /** Whether to require OpenGraph tags (default: true) */
  requireOpenGraph?: boolean;
  /** Whether to require structured data (default: false) */
  requireStructuredData?: boolean;
  /** Whether to check Twitter cards (default: true) */
  checkTwitterCards?: boolean;
}

/**
 * Default options
 */
const DEFAULT_OPTIONS: Required<Omit<SEOCheckerOptions, keyof BaseCheckerOptions>> = {
  minTitleLength: 10,
  maxTitleLength: 60,
  minDescriptionLength: 50,
  maxDescriptionLength: 160,
  requireCanonical: true,
  requireOpenGraph: true,
  requireStructuredData: false,
  checkTwitterCards: true,
};

/**
 * SEOChecker - Validates basic SEO requirements.
 */
export class SEOChecker extends BaseChecker {
  private readonly options: typeof DEFAULT_OPTIONS;

  constructor(options: SEOCheckerOptions = {}) {
    super({
      name: 'seo',
      version: '1.0.0',
      defaultCategory: 'seo',
      ...options,
    });
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  /**
   * Run SEO checks on the page.
   */
  protected async runCheck(context: CheckContext): Promise<RawIssue[]> {
    const { page } = context;

    // Collect SEO data from the page
    const seoData = await page.evaluate(() => {
      const getMeta = (name: string): string | null => {
        const el =
          document.querySelector(`meta[name="${name}"]`) ||
          document.querySelector(`meta[property="${name}"]`);
        return el?.getAttribute('content') || null;
      };

      const getLink = (rel: string): string | null => {
        const el = document.querySelector(`link[rel="${rel}"]`);
        return el?.getAttribute('href') || null;
      };

      // Collect all JSON-LD scripts
      const jsonLdScripts = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]')
      ).map((el) => el.textContent || '');

      // Collect hreflang links
      const hreflangLinks = Array.from(
        document.querySelectorAll('link[rel="alternate"][hreflang]')
      ).map((el) => el.getAttribute('hreflang') || '');

      return {
        title: document.title || null,
        description: getMeta('description'),
        canonical: getLink('canonical'),
        ogTitle: getMeta('og:title'),
        ogDescription: getMeta('og:description'),
        ogImage: getMeta('og:image'),
        ogUrl: getMeta('og:url'),
        ogType: getMeta('og:type'),
        twitterCard: getMeta('twitter:card'),
        twitterTitle: getMeta('twitter:title'),
        twitterDescription: getMeta('twitter:description'),
        twitterImage: getMeta('twitter:image'),
        jsonLd: jsonLdScripts,
        robots: getMeta('robots'),
        viewport: getMeta('viewport'),
        lang: document.documentElement.getAttribute('lang'),
        hreflang: hreflangLinks,
      } as SEOData;
    });

    const issues: RawIssue[] = [];

    // Check title
    this.checkTitle(seoData, issues);

    // Check meta description
    this.checkDescription(seoData, issues);

    // Check canonical
    if (this.options.requireCanonical) {
      this.checkCanonical(seoData, context.url, issues);
    }

    // Check OpenGraph
    if (this.options.requireOpenGraph) {
      this.checkOpenGraph(seoData, issues);
    }

    // Check Twitter cards
    if (this.options.checkTwitterCards) {
      this.checkTwitterCards(seoData, issues);
    }

    // Check structured data
    if (this.options.requireStructuredData) {
      this.checkStructuredData(seoData, issues);
    }

    // Check viewport
    this.checkViewport(seoData, issues);

    // Check language
    this.checkLanguage(seoData, issues);

    return issues;
  }

  private checkTitle(seoData: SEOData, issues: RawIssue[]): void {
    if (!seoData.title) {
      issues.push({
        ruleId: 'seo-missing-title',
        severity: 'critical',
        category: 'seo',
        message: 'Page is missing a title tag',
        help: 'Every page should have a unique, descriptive title tag. The title is displayed in search results and browser tabs.',
        helpUrl: 'https://developers.google.com/search/docs/appearance/title-link',
      });
      return;
    }

    const titleLength = seoData.title.length;

    if (titleLength < this.options.minTitleLength) {
      issues.push({
        ruleId: 'seo-title-too-short',
        severity: 'medium',
        category: 'seo',
        message: `Title is too short: ${titleLength} characters (recommended: ${this.options.minTitleLength}-${this.options.maxTitleLength})`,
        help: `The title should be at least ${this.options.minTitleLength} characters to provide enough context for search engines and users.`,
        helpUrl: 'https://developers.google.com/search/docs/appearance/title-link',
        titleValue: seoData.title,
        titleLength,
      });
    } else if (titleLength > this.options.maxTitleLength) {
      issues.push({
        ruleId: 'seo-title-too-long',
        severity: 'low',
        category: 'seo',
        message: `Title is too long: ${titleLength} characters (recommended: ${this.options.minTitleLength}-${this.options.maxTitleLength})`,
        help: `The title should be at most ${this.options.maxTitleLength} characters to avoid truncation in search results.`,
        helpUrl: 'https://developers.google.com/search/docs/appearance/title-link',
        titleValue: seoData.title,
        titleLength,
      });
    }
  }

  private checkDescription(seoData: SEOData, issues: RawIssue[]): void {
    if (!seoData.description) {
      issues.push({
        ruleId: 'seo-missing-description',
        severity: 'high',
        category: 'seo',
        message: 'Page is missing a meta description',
        help: 'A meta description provides a summary of the page content for search engines and appears in search results.',
        helpUrl: 'https://developers.google.com/search/docs/appearance/snippet',
      });
      return;
    }

    const descLength = seoData.description.length;

    if (descLength < this.options.minDescriptionLength) {
      issues.push({
        ruleId: 'seo-description-too-short',
        severity: 'medium',
        category: 'seo',
        message: `Meta description is too short: ${descLength} characters (recommended: ${this.options.minDescriptionLength}-${this.options.maxDescriptionLength})`,
        help: `The meta description should be at least ${this.options.minDescriptionLength} characters to provide enough context.`,
        helpUrl: 'https://developers.google.com/search/docs/appearance/snippet',
        descriptionValue: seoData.description,
        descriptionLength: descLength,
      });
    } else if (descLength > this.options.maxDescriptionLength) {
      issues.push({
        ruleId: 'seo-description-too-long',
        severity: 'low',
        category: 'seo',
        message: `Meta description is too long: ${descLength} characters (recommended: ${this.options.minDescriptionLength}-${this.options.maxDescriptionLength})`,
        help: `The meta description should be at most ${this.options.maxDescriptionLength} characters to avoid truncation.`,
        helpUrl: 'https://developers.google.com/search/docs/appearance/snippet',
        descriptionValue: seoData.description,
        descriptionLength: descLength,
      });
    }
  }

  private checkCanonical(seoData: SEOData, pageUrl: string, issues: RawIssue[]): void {
    if (!seoData.canonical) {
      issues.push({
        ruleId: 'seo-missing-canonical',
        severity: 'medium',
        category: 'seo',
        message: 'Page is missing a canonical URL',
        help: 'A canonical URL tells search engines which version of a page is the preferred one, preventing duplicate content issues.',
        helpUrl: 'https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls',
        pageUrl,
      });
    }
  }

  private checkOpenGraph(seoData: SEOData, issues: RawIssue[]): void {
    const missingOgTags: string[] = [];

    if (!seoData.ogTitle) missingOgTags.push('og:title');
    if (!seoData.ogDescription) missingOgTags.push('og:description');
    if (!seoData.ogImage) missingOgTags.push('og:image');

    if (missingOgTags.length > 0) {
      issues.push({
        ruleId: 'seo-missing-opengraph',
        severity: 'medium',
        category: 'seo',
        message: `Missing OpenGraph tags: ${missingOgTags.join(', ')}`,
        help: 'OpenGraph tags control how your page appears when shared on social media platforms like Facebook and LinkedIn.',
        helpUrl: 'https://ogp.me/',
        missingTags: missingOgTags,
        presentOgTags: {
          title: seoData.ogTitle,
          description: seoData.ogDescription,
          image: seoData.ogImage,
          url: seoData.ogUrl,
          type: seoData.ogType,
        },
      });
    }
  }

  private checkTwitterCards(seoData: SEOData, issues: RawIssue[]): void {
    if (!seoData.twitterCard) {
      // Only warn if OG tags are also missing
      if (!seoData.ogTitle && !seoData.ogDescription) {
        issues.push({
          ruleId: 'seo-missing-twitter-card',
          severity: 'low',
          category: 'seo',
          message: 'Missing Twitter Card meta tags',
          help: 'Twitter Card tags control how your page appears when shared on Twitter. Without them, Twitter will try to use OpenGraph tags as fallback.',
          helpUrl: 'https://developer.twitter.com/en/docs/twitter-for-websites/cards/overview/markup',
          presentTwitterTags: {
            card: seoData.twitterCard,
            title: seoData.twitterTitle,
            description: seoData.twitterDescription,
            image: seoData.twitterImage,
          },
        });
      }
    }
  }

  private checkStructuredData(seoData: SEOData, issues: RawIssue[]): void {
    if (seoData.jsonLd.length === 0) {
      issues.push({
        ruleId: 'seo-missing-structured-data',
        severity: 'medium',
        category: 'seo',
        message: 'Page has no structured data (JSON-LD)',
        help: 'Structured data helps search engines understand your content and can enable rich results in search.',
        helpUrl: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data',
      });
    } else {
      // Validate JSON-LD is parseable
      for (let i = 0; i < seoData.jsonLd.length; i++) {
        try {
          JSON.parse(seoData.jsonLd[i]);
        } catch {
          issues.push({
            ruleId: 'seo-invalid-structured-data',
            severity: 'high',
            category: 'seo',
            message: `Invalid JSON-LD structured data (script ${i + 1})`,
            help: 'The JSON-LD script contains invalid JSON that search engines cannot parse.',
            helpUrl: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data',
            jsonLdContent: seoData.jsonLd[i].substring(0, 200),
          });
        }
      }
    }
  }

  private checkViewport(seoData: SEOData, issues: RawIssue[]): void {
    if (!seoData.viewport) {
      issues.push({
        ruleId: 'seo-missing-viewport',
        severity: 'high',
        category: 'seo',
        message: 'Page is missing a viewport meta tag',
        help: 'The viewport meta tag is essential for mobile-friendly pages and affects mobile search rankings.',
        helpUrl: 'https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing',
      });
    }
  }

  private checkLanguage(seoData: SEOData, issues: RawIssue[]): void {
    if (!seoData.lang) {
      issues.push({
        ruleId: 'seo-missing-lang',
        severity: 'medium',
        category: 'seo',
        message: 'HTML element is missing lang attribute',
        help: 'The lang attribute helps search engines and screen readers understand the language of the page content.',
        helpUrl: 'https://www.w3.org/International/questions/qa-html-language-declarations',
      });
    }
  }
}

/**
 * Create a SEOChecker instance.
 */
export function createSEOChecker(options?: SEOCheckerOptions): SEOChecker {
  return new SEOChecker(options);
}

/**
 * Default SEOChecker instance.
 */
export const defaultSEOChecker = createSEOChecker();
