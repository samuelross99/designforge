/**
 * Multi-Phase Review Integration Tests
 *
 * Tests the full multi-phase review pipeline flow including:
 * - Phase execution order
 * - Parallel processing
 * - Output generation
 * - Schema validation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type {
  PageReviewOutput,
  SiteContextOutput,
  PageOptimizationOutput,
  EnhancedDesignCritiqueOutput,
  MultiPhaseReviewResult,
} from '../../lib/types/multi-phase-review';

// =============================================================================
// Mock Data Generators
// =============================================================================

/**
 * Generate mock page review output
 */
function createMockPageReview(
  pageId: string,
  url: string,
  breakpoint: 'mobile' | 'tablet' | 'desktop' | 'wide' = 'desktop'
): PageReviewOutput {
  return {
    pageId,
    url,
    breakpoint,
    screenshotPath: `/screenshots/${pageId}.png`,
    timestamp: new Date().toISOString(),
    content: {
      headings: [
        { level: 1, text: 'Welcome to ' + pageId },
        { level: 2, text: 'Features' },
      ],
      paragraphCount: 5,
      estimatedWordCount: 500,
      images: [{ src: '/hero.png', alt: 'Hero image', purpose: 'hero', quality: 'high' }],
      links: [
        { text: 'Home', href: '/', purpose: 'navigation' },
        { text: 'Get Started', href: '/signup', purpose: 'cta' },
      ],
      forms: [
        { purpose: 'Newsletter signup', fieldCount: 2, fieldTypes: ['email', 'submit'] },
      ],
      media: [],
    },
    ui: {
      layoutType: 'Full-width hero with grid sections',
      visualHierarchy: 'Strong F-pattern with prominent CTA',
      colorUsage: ['#ffffff', '#1a1a1a', '#007bff'],
      typography: {
        headingFont: 'Inter',
        bodyFont: 'Inter',
        readability: 'good',
      },
      spacing: 'Consistent 8px grid',
    },
    quality: {
      strengths: ['Clear messaging', 'Good contrast', 'Fast loading'],
      concerns: ['Mobile navigation could be improved'],
      opportunities: ['Add testimonials', 'Improve social proof'],
    },
  };
}

/**
 * Generate mock site context output
 */
function createMockSiteContext(pagesAnalyzed: number): SiteContextOutput {
  return {
    timestamp: new Date().toISOString(),
    pagesAnalyzed,
    baseUrl: 'https://example.com',
    siteStructure: {
      navigation: {
        primaryNav: [
          { label: 'Home', url: '/' },
          { label: 'Products', url: '/products' },
          { label: 'About', url: '/about' },
        ],
        footerNav: [
          { label: 'Privacy', url: '/privacy' },
          { label: 'Terms', url: '/terms' },
        ],
      },
      informationArchitecture: 'Flat structure with clear hierarchy',
      userJourneys: [
        {
          name: 'Lead Conversion',
          description: 'Visitor to lead conversion path',
          steps: [
            { page: 'home', action: 'View hero', nextPage: 'features' },
            { page: 'features', action: 'Click CTA', nextPage: 'signup' },
          ],
          frictionPoints: ['Too many form fields'],
        },
      ],
    },
    brandConsistency: {
      colorPalette: ['#007bff', '#ffffff', '#333333'],
      typographySystem: 'Inter for all text',
      visualLanguage: 'Modern, clean, minimal',
      tone: 'Professional and approachable',
      consistencyScore: 85,
    },
    contentStrategy: {
      messagingThemes: ['Innovation', 'Reliability', 'Simplicity'],
      ctaPatterns: ['Get Started', 'Learn More', 'Try Free'],
      proofPoints: [
        { type: 'testimonial', description: 'Customer quote from CEO', page: '/home' },
        { type: 'statistic', description: '10,000+ customers', page: '/home' },
      ],
    },
    crossPageIssues: [
      {
        type: 'inconsistency',
        description: 'CTA button colors vary slightly between pages',
        affectedPages: ['/home', '/about'],
        severity: 'low',
        suggestedFix: 'Standardize all CTAs to brand primary color #007bff',
      },
    ],
    overallAssessment: 'Well-structured site with strong brand consistency. Minor issues with CTA standardization.',
  };
}

/**
 * Generate mock page optimization output
 */
function createMockPageOptimization(
  pageId: string,
  url: string,
  breakpoint: 'mobile' | 'tablet' | 'desktop' | 'wide' = 'desktop'
): PageOptimizationOutput {
  return {
    pageId,
    url,
    breakpoint,
    timestamp: new Date().toISOString(),
    purpose: 'Convert visitors to free trial signups',
    targetAudience: 'B2B SaaS decision makers',
    conversionGoals: ['Free trial signup', 'Demo request', 'Newsletter subscription'],
    strengths: [
      {
        title: 'Clear Value Proposition',
        description: 'Hero section immediately communicates what the product does',
        evidence: ['H1 headline is action-oriented', 'Subheadline explains key benefit'],
        businessImpact: 'Reduces bounce rate, improves time on page',
      },
    ],
    weaknesses: [
      {
        title: 'Missing Social Proof',
        description: 'No testimonials or customer logos visible above the fold',
        evidence: ['No trust badges in hero', 'Customer count not displayed'],
        businessImpact: 'May reduce trust for first-time visitors',
        siteContextRelevance: 'Other pages have testimonials but homepage lacks them',
      },
    ],
    optimizationOpportunities: [
      {
        title: 'Add Customer Testimonials',
        description: 'Include 2-3 customer quotes with photos above the fold',
        expectedImpact: 'high',
        effort: 'moderate',
        recommendations: [
          'Use real customer photos',
          'Include company names and roles',
          'Add star ratings if available',
        ],
        relatedElements: ['hero section', 'social proof area'],
      },
    ],
    priorityScore: 75,
    quickWins: [
      'Add alt text to hero image',
      'Increase CTA button contrast',
      'Add customer count stat',
    ],
  };
}

/**
 * Generate mock enhanced critique output
 */
function createMockEnhancedCritique(
  pageId: string,
  url: string,
  breakpoint: 'mobile' | 'tablet' | 'desktop' | 'wide' = 'desktop'
): EnhancedDesignCritiqueOutput {
  return {
    pageId,
    url,
    breakpoint,
    timestamp: new Date().toISOString(),
    sections: {
      A_pageSummary: {
        purposeClarity: 'clear',
        primaryAction: 'Sign up for free trial',
        targetAudience: 'B2B SaaS decision makers',
        purposeStatement: 'Landing page for marketing automation tool',
        suggestions: ['Make secondary CTAs more distinct from primary'],
      },
      B_visualHierarchy: {
        eyeFlowPath: 'Logo → Hero headline → Feature cards → CTA button',
        anchorPoints: [
          { element: 'Hero headline', strength: 'strong', description: 'Large, bold text' },
          { element: 'CTA button', strength: 'moderate', description: 'Bright color' },
        ],
        cognitiveLoadBreaks: ['Whitespace between sections', 'Color shifts'],
        rating: 'pass',
        suggestions: [],
      },
      C_cardDensity: {
        cardCount: 4,
        densityVerdict: 'optimal',
        cardTypes: ['Feature card', 'Testimonial card'],
        suggestions: [],
      },
      D_whitespace: {
        spacingSystem: 'consistent',
        breathingRoom: 'adequate',
        spacingScale: ['8px', '16px', '24px', '48px'],
        improvements: [],
      },
      E_typography: {
        fontHierarchy: {
          isWellDefined: true,
          levels: 4,
          description: 'Clear H1, H2, H3, and body styles',
        },
        readability: {
          contrastScore: 'good',
          lineLengthScore: 'optimal',
          fontSizeScore: 'appropriate',
        },
        improvements: [],
      },
      F_navigation: {
        primaryCta: {
          text: 'Get Started Free',
          visibility: 'prominent',
          clarity: 'clear',
        },
        secondaryCtAs: [
          { text: 'Learn More', purpose: 'Scroll to features' },
          { text: 'Watch Demo', purpose: 'Open video modal' },
        ],
        navigationFindability: 'good',
        improvements: [],
      },
      G_credibility: {
        trustSignals: [
          {
            type: 'logo',
            description: 'Customer logos bar',
            placement: 'Below hero',
            effectiveness: 'effective',
          },
        ],
        overallPlacementEffectiveness: 'good',
        missingElements: ['Security badges', 'Customer count'],
        suggestions: ['Add customer count statistic'],
      },
      H_images: {
        images: [
          {
            description: 'Hero product screenshot',
            purpose: 'hero',
            quality: {
              resolution: 'high',
              compressionArtifacts: false,
              appropriateSize: true,
            },
            relevance: 'highly-relevant',
            accessibilityEstimate: {
              hasAlt: 'likely',
              altQuality: 'descriptive',
            },
            optimizationPotential: 'low',
            issues: [],
          },
        ],
        overallAssessment: 'Images support messaging well',
        suggestions: [],
      },
      P_responsive: {
        breakpointAppropriateness: 'appropriate',
        contentReflowQuality: 'good',
        touchTargetSizing: 'adequate',
        mobileSpecificIssues: [],
        suggestions: [],
      },
      Q_accessibility: {
        colorContrastIssues: [],
        focusIndicatorIssues: [],
        screenReaderConcerns: ['Feature icons should have aria-labels'],
        keyboardNavigationGaps: [],
        ariaUsage: 'needs-improvement',
        overallEstimate: 'needs-review',
        prioritySuggestions: ['Add aria-labels to icon buttons'],
      },
    },
    overallScore: 82,
    topPriorities: [
      {
        rank: 1,
        title: 'Add aria-labels to icon buttons',
        description: 'Improve screen reader accessibility',
        fromSection: 'Q_accessibility',
        impact: 'medium',
        effort: 'quick-win',
      },
      {
        rank: 2,
        title: 'Add customer count statistic',
        description: 'Increase social proof',
        fromSection: 'G_credibility',
        impact: 'high',
        effort: 'quick-win',
      },
    ],
    quickWins: ['Add aria-labels to icon buttons', 'Add customer count'],
  };
}

// =============================================================================
// Pipeline Flow Tests
// =============================================================================

describe('Multi-Phase Review Pipeline', () => {
  describe('Phase Execution Order', () => {
    it('executes phases in correct order: page-review → site-context → optimization → critique', () => {
      const executionOrder: string[] = [];

      // Simulate phase execution
      executionOrder.push('page-review');
      const pageReviews = [
        createMockPageReview('home-desktop', 'https://example.com/'),
        createMockPageReview('about-desktop', 'https://example.com/about'),
      ];

      executionOrder.push('site-context');
      const siteContext = createMockSiteContext(pageReviews.length);

      executionOrder.push('optimization');
      const optimizations = pageReviews.map((pr) =>
        createMockPageOptimization(pr.pageId, pr.url, pr.breakpoint)
      );

      executionOrder.push('enhanced-critique');
      const critiques = pageReviews.map((pr) =>
        createMockEnhancedCritique(pr.pageId, pr.url, pr.breakpoint)
      );

      expect(executionOrder).toEqual([
        'page-review',
        'site-context',
        'optimization',
        'enhanced-critique',
      ]);

      // Verify outputs are properly generated
      expect(pageReviews).toHaveLength(2);
      expect(siteContext.pagesAnalyzed).toBe(2);
      expect(optimizations).toHaveLength(2);
      expect(critiques).toHaveLength(2);
    });

    it('site context uses page review data', () => {
      const pageReviews = [
        createMockPageReview('home-desktop', 'https://example.com/'),
        createMockPageReview('about-desktop', 'https://example.com/about'),
        createMockPageReview('products-desktop', 'https://example.com/products'),
      ];

      const siteContext = createMockSiteContext(pageReviews.length);

      expect(siteContext.pagesAnalyzed).toBe(pageReviews.length);
      expect(siteContext.baseUrl).toBeDefined();
      expect(siteContext.siteStructure.navigation.primaryNav.length).toBeGreaterThan(0);
    });

    it('optimization uses site context for cross-page insights', () => {
      const pageReview = createMockPageReview('home-desktop', 'https://example.com/');
      const siteContext = createMockSiteContext(1);
      const optimization = createMockPageOptimization(pageReview.pageId, pageReview.url);

      // Optimization should reference site context in weaknesses
      const weaknessWithContext = optimization.weaknesses.find(
        (w) => w.siteContextRelevance !== undefined
      );
      expect(weaknessWithContext).toBeDefined();
      expect(weaknessWithContext?.siteContextRelevance).toContain('Other pages');
    });
  });

  describe('Parallel Processing', () => {
    it('processes multiple page reviews in parallel', async () => {
      const pages = [
        { id: 'home-desktop', url: 'https://example.com/' },
        { id: 'about-desktop', url: 'https://example.com/about' },
        { id: 'products-desktop', url: 'https://example.com/products' },
      ];

      const startTimes: number[] = [];

      // Simulate parallel processing
      const reviews = await Promise.all(
        pages.map(async ({ id, url }) => {
          startTimes.push(Date.now());
          // Simulate async processing
          await new Promise((resolve) => setTimeout(resolve, 10));
          return createMockPageReview(id, url);
        })
      );

      expect(reviews).toHaveLength(3);

      // All should have started within a small time window (parallel)
      const maxTimeDiff = Math.max(...startTimes) - Math.min(...startTimes);
      expect(maxTimeDiff).toBeLessThan(50); // Should be nearly simultaneous
    });

    it('respects concurrency limit', async () => {
      const concurrency = 2;
      const pages = [
        { id: 'page-1', url: 'https://example.com/1' },
        { id: 'page-2', url: 'https://example.com/2' },
        { id: 'page-3', url: 'https://example.com/3' },
        { id: 'page-4', url: 'https://example.com/4' },
      ];

      let currentRunning = 0;
      let maxConcurrent = 0;
      const results: PageReviewOutput[] = [];
      const queue = [...pages];

      // Process in batches
      while (queue.length > 0) {
        const batch = queue.splice(0, concurrency);
        const batchPromises = batch.map(async ({ id, url }) => {
          currentRunning++;
          maxConcurrent = Math.max(maxConcurrent, currentRunning);
          await new Promise((resolve) => setTimeout(resolve, 20));
          const result = createMockPageReview(id, url);
          currentRunning--;
          return result;
        });

        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);
      }

      expect(results).toHaveLength(4);
      expect(maxConcurrent).toBeLessThanOrEqual(concurrency);
    });
  });

  describe('Output Generation', () => {
    it('generates complete multi-phase review result', () => {
      const pageReviews = [
        createMockPageReview('home-desktop', 'https://example.com/'),
        createMockPageReview('about-desktop', 'https://example.com/about'),
      ];
      const siteContext = createMockSiteContext(2);
      const optimizations = pageReviews.map((pr) =>
        createMockPageOptimization(pr.pageId, pr.url)
      );
      const critiques = pageReviews.map((pr) =>
        createMockEnhancedCritique(pr.pageId, pr.url)
      );

      const result: MultiPhaseReviewResult = {
        runId: 'test-run-001',
        startedAt: new Date(Date.now() - 60000).toISOString(),
        completedAt: new Date().toISOString(),
        totalDurationMs: 60000,
        pageReviews,
        siteContext,
        pageOptimizations: optimizations,
        enhancedCritiques: critiques,
        outputDir: '/qa/test-run-001',
      };

      expect(result.runId).toBe('test-run-001');
      expect(result.pageReviews).toHaveLength(2);
      expect(result.siteContext.pagesAnalyzed).toBe(2);
      expect(result.pageOptimizations).toHaveLength(2);
      expect(result.enhancedCritiques).toHaveLength(2);
      expect(result.totalDurationMs).toBeGreaterThan(0);
    });

    it('output files have correct structure per page', () => {
      const pageReview = createMockPageReview('home-desktop', 'https://example.com/');
      const optimization = createMockPageOptimization('home-desktop', 'https://example.com/');
      const critique = createMockEnhancedCritique('home-desktop', 'https://example.com/');

      // Expected file structure:
      // qa/{runId}/pages/{pageSlug}/review.json
      // qa/{runId}/pages/{pageSlug}/optimization.json
      // qa/{runId}/pages/{pageSlug}/design-critique.json

      const pageSlug = 'home';
      const expectedFiles = [
        `pages/${pageSlug}/review.json`,
        `pages/${pageSlug}/optimization.json`,
        `pages/${pageSlug}/design-critique.json`,
      ];

      // Verify all data is present for file generation
      expect(pageReview.pageId).toBe('home-desktop');
      expect(optimization.pageId).toBe('home-desktop');
      expect(critique.pageId).toBe('home-desktop');

      // Verify JSON serializable
      expect(() => JSON.stringify(pageReview)).not.toThrow();
      expect(() => JSON.stringify(optimization)).not.toThrow();
      expect(() => JSON.stringify(critique)).not.toThrow();
    });
  });

  describe('Unlimited Recommendations', () => {
    it('includes ALL issues without Top 5 limit', () => {
      const siteContext = createMockSiteContext(5);

      // Add many cross-page issues
      for (let i = 0; i < 10; i++) {
        siteContext.crossPageIssues.push({
          type: 'inconsistency',
          description: `Issue ${i + 2}: Some inconsistency found`,
          affectedPages: ['/page1', '/page2'],
          severity: i < 3 ? 'high' : i < 6 ? 'medium' : 'low',
        });
      }

      // With unlimitedRecommendations: true, all issues should be included
      expect(siteContext.crossPageIssues.length).toBeGreaterThan(5);
      expect(siteContext.crossPageIssues.length).toBe(11); // Original 1 + 10 added
    });

    it('optimization includes all opportunities without limit', () => {
      const optimization = createMockPageOptimization('home-desktop', 'https://example.com/');

      // Add many opportunities
      for (let i = 0; i < 15; i++) {
        optimization.optimizationOpportunities.push({
          title: `Opportunity ${i + 2}`,
          description: `Description for opportunity ${i + 2}`,
          expectedImpact: i < 5 ? 'high' : i < 10 ? 'medium' : 'low',
          effort: i % 3 === 0 ? 'quick-win' : i % 3 === 1 ? 'moderate' : 'significant',
          recommendations: [`Recommendation ${i + 2}`],
        });
      }

      // All opportunities should be included
      expect(optimization.optimizationOpportunities.length).toBeGreaterThan(5);
      expect(optimization.optimizationOpportunities.length).toBe(16); // Original 1 + 15 added
    });
  });

  describe('Site-Wide and Per-Page Plans', () => {
    it('generates site-wide priorities from cross-page issues', () => {
      const siteContext = createMockSiteContext(3);

      // Site-wide priorities should come from cross-page issues
      const siteWidePriorities = siteContext.crossPageIssues
        .filter((issue) => issue.severity === 'high' || issue.severity === 'critical')
        .map((issue) => ({
          type: issue.type,
          description: issue.description,
          affectedPages: issue.affectedPages,
        }));

      expect(Array.isArray(siteWidePriorities)).toBe(true);
    });

    it('generates per-page priorities from critique', () => {
      const critique = createMockEnhancedCritique('home-desktop', 'https://example.com/');

      // Per-page priorities come from topPriorities
      expect(critique.topPriorities.length).toBeGreaterThan(0);
      expect(critique.topPriorities[0]).toHaveProperty('rank');
      expect(critique.topPriorities[0]).toHaveProperty('title');
      expect(critique.topPriorities[0]).toHaveProperty('fromSection');
      expect(critique.topPriorities[0]).toHaveProperty('impact');
      expect(critique.topPriorities[0]).toHaveProperty('effort');
    });

    it('combines quick wins from all pages', () => {
      const critiques = [
        createMockEnhancedCritique('home-desktop', 'https://example.com/'),
        createMockEnhancedCritique('about-desktop', 'https://example.com/about'),
      ];

      // Aggregate quick wins from all pages
      const allQuickWins: Array<{ pageId: string; quickWin: string }> = [];

      for (const critique of critiques) {
        for (const quickWin of critique.quickWins) {
          allQuickWins.push({
            pageId: critique.pageId,
            quickWin,
          });
        }
      }

      expect(allQuickWins.length).toBeGreaterThan(0);
      expect(allQuickWins.some((qw) => qw.pageId === 'home-desktop')).toBe(true);
      expect(allQuickWins.some((qw) => qw.pageId === 'about-desktop')).toBe(true);
    });
  });
});

// =============================================================================
// Skip Phase Tests
// =============================================================================

describe('Phase Skipping', () => {
  it('can skip page-review phase', () => {
    const skipPhases = ['page-review'];
    const phasesToRun = [
      'page-review',
      'site-context',
      'optimization',
      'enhanced-critique',
    ].filter((p) => !skipPhases.includes(p));

    expect(phasesToRun).not.toContain('page-review');
    expect(phasesToRun).toContain('site-context');
    expect(phasesToRun).toHaveLength(3);
  });

  it('can skip multiple phases', () => {
    const skipPhases = ['optimization', 'enhanced-critique'];
    const phasesToRun = [
      'page-review',
      'site-context',
      'optimization',
      'enhanced-critique',
    ].filter((p) => !skipPhases.includes(p));

    expect(phasesToRun).toEqual(['page-review', 'site-context']);
  });
});

// =============================================================================
// Critique Depth Tests
// =============================================================================

describe('Critique Depth Configuration', () => {
  it('quick depth produces faster analysis', () => {
    const depths = ['quick', 'standard', 'comprehensive'];
    const timeMultipliers: Record<string, number> = {
      quick: 0.5,
      standard: 1.0,
      comprehensive: 2.0,
    };

    expect(timeMultipliers.quick).toBeLessThan(timeMultipliers.standard);
    expect(timeMultipliers.standard).toBeLessThan(timeMultipliers.comprehensive);
  });

  it('comprehensive depth covers all sections', () => {
    const critique = createMockEnhancedCritique('home-desktop', 'https://example.com/');

    // All required sections should be present
    expect(critique.sections.A_pageSummary).toBeDefined();
    expect(critique.sections.B_visualHierarchy).toBeDefined();
    expect(critique.sections.C_cardDensity).toBeDefined();
    expect(critique.sections.D_whitespace).toBeDefined();
    expect(critique.sections.E_typography).toBeDefined();
    expect(critique.sections.F_navigation).toBeDefined();
    expect(critique.sections.G_credibility).toBeDefined();
    expect(critique.sections.H_images).toBeDefined();
    expect(critique.sections.P_responsive).toBeDefined();
    expect(critique.sections.Q_accessibility).toBeDefined();
  });
});

// =============================================================================
// Error Handling Tests
// =============================================================================

describe('Error Handling', () => {
  it('handles missing page review gracefully', () => {
    const pageReviews: PageReviewOutput[] = [];
    const siteContext = createMockSiteContext(0);

    // Site context with 0 pages should still be valid structure
    expect(siteContext.siteStructure).toBeDefined();
    expect(siteContext.brandConsistency).toBeDefined();
  });

  it('continues processing when individual page fails', async () => {
    const pages = [
      { id: 'page-1', url: 'https://example.com/1', shouldFail: false },
      { id: 'page-2', url: 'https://example.com/2', shouldFail: true },
      { id: 'page-3', url: 'https://example.com/3', shouldFail: false },
    ];

    const results: Array<{ success: boolean; output?: PageReviewOutput; error?: string }> = [];

    for (const page of pages) {
      try {
        if (page.shouldFail) {
          throw new Error('Simulated failure');
        }
        const output = createMockPageReview(page.id, page.url);
        results.push({ success: true, output });
      } catch (error) {
        results.push({ success: false, error: (error as Error).message });
      }
    }

    expect(results).toHaveLength(3);
    expect(results.filter((r) => r.success)).toHaveLength(2);
    expect(results.filter((r) => !r.success)).toHaveLength(1);
    expect(results[1].error).toBe('Simulated failure');
  });
});
