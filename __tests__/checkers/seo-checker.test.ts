/**
 * DesignForge SEO Checker Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  SEOChecker,
  createSEOChecker,
  type SEOCheckerOptions,
} from '../../lib/checkers/seo-checker';
import { createCheckContext } from '../../lib/checkers/base-checker';
import type { EvidencePack, CaptureResult, StabilityMetadata } from '../../lib/types/capture';

describe('SEOChecker', () => {
  // Mock stability metadata
  const mockStability: StabilityMetadata = {
    animationsDisabled: true,
    transitionsDisabled: true,
    timeFrozen: false,
    fontsLoaded: true,
    imagesLoaded: true,
    networkIdle: true,
    stabilizationTimeMs: 500,
  };

  // Mock capture result
  const mockCapture: CaptureResult = {
    url: 'https://example.com/',
    path: '/',
    pageType: 'landing',
    breakpoint: 'desktop',
    viewportWidth: 1280,
    screenshot: {
      path: 'screenshots/home-desktop.png',
      hash: 'abc123',
      sizeBytes: 50000,
      createdAt: new Date().toISOString(),
      width: 1280,
      height: 2400,
      format: 'png',
      devicePixelRatio: 1,
    },
    stability: mockStability,
    capturedAt: new Date().toISOString(),
    durationMs: 2500,
  };

  // Mock evidence pack
  const mockEvidencePack: EvidencePack = {
    id: 'pack-123',
    schemaVersion: 1,
    environment: 'local',
    captures: [mockCapture],
    masks: [],
    totalDurationMs: 2500,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    artifactBaseDir: 'artifacts/test',
  };

  // Complete valid SEO data
  const validSEOData = {
    title: 'Example Page - Great Website',
    description: 'This is a comprehensive meta description that provides users and search engines with a good summary of what this page is about.',
    canonical: 'https://example.com/',
    ogTitle: 'Example Page',
    ogDescription: 'This is the OpenGraph description for social sharing.',
    ogImage: 'https://example.com/og-image.jpg',
    ogUrl: 'https://example.com/',
    ogType: 'website',
    twitterCard: 'summary_large_image',
    twitterTitle: 'Example Page',
    twitterDescription: 'Twitter description',
    twitterImage: 'https://example.com/twitter-image.jpg',
    jsonLd: ['{"@context":"https://schema.org","@type":"WebPage"}'],
    robots: 'index, follow',
    viewport: 'width=device-width, initial-scale=1',
    lang: 'en',
    hreflang: [],
  };

  let mockPage: Page;

  beforeEach(() => {
    mockPage = {
      evaluate: vi.fn().mockResolvedValue(validSEOData),
    } as unknown as Page;
  });

  describe('constructor', () => {
    it('creates checker with default options', () => {
      const checker = new SEOChecker();
      expect(checker.getName()).toBe('seo');
      expect(checker.getVersion()).toBe('1.0.0');
    });

    it('accepts custom options', () => {
      const checker = new SEOChecker({
        maxTitleLength: 70,
        requireCanonical: false,
      });
      expect(checker.getName()).toBe('seo');
    });
  });

  describe('createSEOChecker()', () => {
    it('creates checker instance', () => {
      const checker = createSEOChecker();
      expect(checker).toBeInstanceOf(SEOChecker);
    });
  });

  describe('check()', () => {
    it('returns no issues for valid SEO data', async () => {
      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    it('detects missing title', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const titleIssue = result.issues.find((i) => i.ruleId === 'seo-missing-title');
      expect(titleIssue).toBeDefined();
      expect(titleIssue?.severity).toBe('critical');
    });

    it('detects title too short', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: 'Short',
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const titleIssue = result.issues.find((i) => i.ruleId === 'seo-title-too-short');
      expect(titleIssue).toBeDefined();
      expect(titleIssue?.severity).toBe('medium');
      expect(titleIssue?.message).toContain('5 characters');
    });

    it('detects title too long', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: 'A'.repeat(70),
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const titleIssue = result.issues.find((i) => i.ruleId === 'seo-title-too-long');
      expect(titleIssue).toBeDefined();
      expect(titleIssue?.severity).toBe('low');
      expect(titleIssue?.message).toContain('70 characters');
    });

    it('detects missing meta description', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          description: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const descIssue = result.issues.find((i) => i.ruleId === 'seo-missing-description');
      expect(descIssue).toBeDefined();
      expect(descIssue?.severity).toBe('high');
    });

    it('detects description too short', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          description: 'Too short description.',
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const descIssue = result.issues.find((i) => i.ruleId === 'seo-description-too-short');
      expect(descIssue).toBeDefined();
      expect(descIssue?.severity).toBe('medium');
    });

    it('detects description too long', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          description: 'A'.repeat(200),
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const descIssue = result.issues.find((i) => i.ruleId === 'seo-description-too-long');
      expect(descIssue).toBeDefined();
      expect(descIssue?.severity).toBe('low');
    });

    it('detects missing canonical URL', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          canonical: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const canonicalIssue = result.issues.find((i) => i.ruleId === 'seo-missing-canonical');
      expect(canonicalIssue).toBeDefined();
      expect(canonicalIssue?.severity).toBe('medium');
    });

    it('respects requireCanonical option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          canonical: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ requireCanonical: false });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const canonicalIssue = result.issues.find((i) => i.ruleId === 'seo-missing-canonical');
      expect(canonicalIssue).toBeUndefined();
    });

    it('detects missing OpenGraph tags', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          ogTitle: null,
          ogDescription: null,
          ogImage: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const ogIssue = result.issues.find((i) => i.ruleId === 'seo-missing-opengraph');
      expect(ogIssue).toBeDefined();
      expect(ogIssue?.severity).toBe('medium');
      expect(ogIssue?.message).toContain('og:title');
      expect(ogIssue?.message).toContain('og:description');
      expect(ogIssue?.message).toContain('og:image');
    });

    it('respects requireOpenGraph option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          ogTitle: null,
          ogDescription: null,
          ogImage: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ requireOpenGraph: false });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const ogIssue = result.issues.find((i) => i.ruleId === 'seo-missing-opengraph');
      expect(ogIssue).toBeUndefined();
    });

    it('detects missing Twitter Card when OG tags also missing', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          ogTitle: null,
          ogDescription: null,
          twitterCard: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const twitterIssue = result.issues.find((i) => i.ruleId === 'seo-missing-twitter-card');
      expect(twitterIssue).toBeDefined();
      expect(twitterIssue?.severity).toBe('low');
    });

    it('does not report Twitter Card missing when OG tags present', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          twitterCard: null,
          // OG tags still present
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const twitterIssue = result.issues.find((i) => i.ruleId === 'seo-missing-twitter-card');
      expect(twitterIssue).toBeUndefined();
    });

    it('respects checkTwitterCards option', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          ogTitle: null,
          ogDescription: null,
          twitterCard: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ checkTwitterCards: false });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const twitterIssue = result.issues.find((i) => i.ruleId === 'seo-missing-twitter-card');
      expect(twitterIssue).toBeUndefined();
    });

    it('detects missing structured data when required', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          jsonLd: [],
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ requireStructuredData: true });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const jsonLdIssue = result.issues.find((i) => i.ruleId === 'seo-missing-structured-data');
      expect(jsonLdIssue).toBeDefined();
      expect(jsonLdIssue?.severity).toBe('medium');
    });

    it('detects invalid JSON-LD', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          jsonLd: ['invalid json {'],
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ requireStructuredData: true });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const jsonLdIssue = result.issues.find((i) => i.ruleId === 'seo-invalid-structured-data');
      expect(jsonLdIssue).toBeDefined();
      expect(jsonLdIssue?.severity).toBe('high');
    });

    it('does not check structured data by default', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          jsonLd: [],
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const jsonLdIssue = result.issues.find((i) => i.ruleId === 'seo-missing-structured-data');
      expect(jsonLdIssue).toBeUndefined();
    });

    it('detects missing viewport', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          viewport: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const viewportIssue = result.issues.find((i) => i.ruleId === 'seo-missing-viewport');
      expect(viewportIssue).toBeDefined();
      expect(viewportIssue?.severity).toBe('high');
    });

    it('detects missing lang attribute', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          lang: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const langIssue = result.issues.find((i) => i.ruleId === 'seo-missing-lang');
      expect(langIssue).toBeDefined();
      expect(langIssue?.severity).toBe('medium');
    });

    it('generates stable IDs', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.issues[0].stableId).toMatch(/^t2-[a-f0-9]{16}$/);
    });

    it('includes help URLs in issues', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: null,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.issues[0].helpUrl).toContain('google.com');
    });

    it('handles errors gracefully', async () => {
      mockPage = {
        evaluate: vi.fn().mockRejectedValue(new Error('Page crashed')),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Page crashed');
    });

    it('respects custom title length options', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: 'A'.repeat(55), // Would be valid with default max of 60
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ maxTitleLength: 50 });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const titleIssue = result.issues.find((i) => i.ruleId === 'seo-title-too-long');
      expect(titleIssue).toBeDefined();
    });

    it('respects custom description length options', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          description: 'A'.repeat(30), // Would be too short with default min of 50
        }),
      } as unknown as Page;

      const checker = new SEOChecker({ minDescriptionLength: 20 });
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      // Should be valid with min of 20
      const descIssue = result.issues.find((i) => i.ruleId === 'seo-description-too-short');
      expect(descIssue).toBeUndefined();
    });

    it('includes title value in evidence for title issues', async () => {
      const shortTitle = 'Short';
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          title: shortTitle,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const titleIssue = result.issues.find((i) => i.ruleId === 'seo-title-too-short');
      expect(titleIssue?.evidence?.additionalData?.titleValue).toBe(shortTitle);
    });

    it('includes description value in evidence for description issues', async () => {
      const shortDesc = 'Too short.';
      mockPage = {
        evaluate: vi.fn().mockResolvedValue({
          ...validSEOData,
          description: shortDesc,
        }),
      } as unknown as Page;

      const checker = new SEOChecker();
      const context = createCheckContext(mockPage, mockEvidencePack, mockCapture);

      const result = await checker.check(context);

      const descIssue = result.issues.find((i) => i.ruleId === 'seo-description-too-short');
      expect(descIssue?.evidence?.additionalData?.descriptionValue).toBe(shortDesc);
    });
  });
});
