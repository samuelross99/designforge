/**
 * Tests for DesignForge Multi-Phase Review Types
 *
 * Validates that all multi-phase review schemas work correctly
 * and properly accept/reject data across all phases.
 */

import { describe, it, expect } from 'vitest';
import {
  // Shared sub-schemas
  ImageInfoSchema,
  LinkInfoSchema,
  FormInfoSchema,
  MediaInfoSchema,
  TypographyInfoSchema,
  ContentInventorySchema,
  UIObservationsSchema,
  QualityAssessmentSchema,
  // Phase 1
  PageReviewOutputSchema,
  // Phase 2
  NavigationMapSchema,
  UserJourneySchema,
  CrossPageIssueSchema,
  SiteContextOutputSchema,
  // Phase 3
  DetailedStrengthSchema,
  DetailedWeaknessSchema,
  OpportunitySchema,
  PageOptimizationOutputSchema,
  // Phase 4: Section schemas
  PageSummarySchema,
  VisualHierarchyAnalysisSchema,
  CardDensityAuditSchema,
  WhitespaceAnalysisSchema,
  TypographyAnalysisSchema,
  NavigationAnalysisSchema,
  CredibilityAnalysisSchema,
  ImageReviewOutputSchema,
  ChartReviewOutputSchema,
  TableReviewOutputSchema,
  DashboardAnalysisSchema,
  ResponsiveAnalysisSchema,
  AccessibilityAnalysisSchema,
  PrioritySchema,
  EnhancedDesignCritiqueOutputSchema,
  // Aggregated result
  MultiPhaseReviewResultSchema,
  MultiPhaseReviewConfigSchema,
} from '../../lib/types/multi-phase-review';

// =============================================================================
// Shared Sub-Schema Tests
// =============================================================================

describe('Multi-Phase Review Shared Sub-Schemas', () => {
  describe('ImageInfoSchema', () => {
    it('accepts valid image info', () => {
      const result = ImageInfoSchema.safeParse({
        src: '/images/hero.png',
        alt: 'Hero image',
        purpose: 'hero',
        quality: 'high',
      });
      expect(result.success).toBe(true);
    });

    it('accepts image without optional fields', () => {
      const result = ImageInfoSchema.safeParse({
        src: '/images/icon.svg',
        purpose: 'icon',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid purpose', () => {
      const result = ImageInfoSchema.safeParse({
        src: '/images/photo.jpg',
        purpose: 'photo',
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid quality', () => {
      const result = ImageInfoSchema.safeParse({
        src: '/images/hero.png',
        purpose: 'hero',
        quality: 'medium',
      });
      expect(result.success).toBe(false);
    });

    it('accepts image with dimensions', () => {
      const result = ImageInfoSchema.safeParse({
        src: '/images/product.jpg',
        alt: 'Product photo',
        purpose: 'product',
        dimensions: { width: 800, height: 600 },
        quality: 'acceptable',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('LinkInfoSchema', () => {
    it('accepts valid link info', () => {
      const result = LinkInfoSchema.safeParse({
        text: 'Learn More',
        href: '/about',
        purpose: 'cta',
      });
      expect(result.success).toBe(true);
    });

    it('accepts link with validity check', () => {
      const result = LinkInfoSchema.safeParse({
        text: 'Home',
        href: '/',
        purpose: 'navigation',
        isValid: true,
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid purpose', () => {
      const result = LinkInfoSchema.safeParse({
        text: 'Click here',
        href: '/page',
        purpose: 'button',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('FormInfoSchema', () => {
    it('accepts valid form info', () => {
      const result = FormInfoSchema.safeParse({
        purpose: 'Contact form',
        fieldCount: 5,
        fieldTypes: ['text', 'email', 'textarea'],
        hasValidation: true,
        hasSubmitCta: true,
      });
      expect(result.success).toBe(true);
    });

    it('rejects negative field count', () => {
      const result = FormInfoSchema.safeParse({
        purpose: 'Search',
        fieldCount: -1,
        fieldTypes: ['search'],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('MediaInfoSchema', () => {
    it('accepts valid video info', () => {
      const result = MediaInfoSchema.safeParse({
        type: 'video',
        source: 'https://youtube.com/watch?v=abc',
        hasControls: true,
        autoplay: false,
      });
      expect(result.success).toBe(true);
    });

    it('accepts embedded iframe', () => {
      const result = MediaInfoSchema.safeParse({
        type: 'iframe',
        source: 'https://maps.google.com/embed',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('TypographyInfoSchema', () => {
    it('accepts full typography info', () => {
      const result = TypographyInfoSchema.safeParse({
        headingFont: 'Playfair Display',
        bodyFont: 'Inter',
        fontSizes: ['14px', '16px', '24px', '48px'],
        lineHeights: ['1.4', '1.6'],
        readability: 'good',
      });
      expect(result.success).toBe(true);
    });

    it('accepts minimal typography info', () => {
      const result = TypographyInfoSchema.safeParse({});
      expect(result.success).toBe(true);
    });
  });

  describe('ContentInventorySchema', () => {
    it('accepts valid content inventory', () => {
      const result = ContentInventorySchema.safeParse({
        headings: [
          { level: 1, text: 'Welcome' },
          { level: 2, text: 'Features' },
        ],
        paragraphCount: 5,
        estimatedWordCount: 500,
        images: [{ src: '/hero.png', purpose: 'hero' }],
        links: [{ text: 'Home', href: '/', purpose: 'navigation' }],
        forms: [],
        media: [],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid heading level', () => {
      const result = ContentInventorySchema.safeParse({
        headings: [{ level: 7, text: 'Invalid' }],
        paragraphCount: 0,
        images: [],
        links: [],
        forms: [],
        media: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('UIObservationsSchema', () => {
    it('accepts valid UI observations', () => {
      const result = UIObservationsSchema.safeParse({
        layoutType: 'grid-based with sidebar',
        visualHierarchy: 'Clear F-pattern with prominent hero',
        colorUsage: ['#ffffff', '#000000', '#007bff'],
        typography: {
          headingFont: 'Inter',
          readability: 'excellent',
        },
        spacing: 'Consistent 8px grid system',
        navigationType: 'Sticky top nav with dropdown',
        footerType: 'Four-column footer with sitemap',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('QualityAssessmentSchema', () => {
    it('accepts valid quality assessment', () => {
      const result = QualityAssessmentSchema.safeParse({
        strengths: ['Clear value proposition', 'Good contrast'],
        concerns: ['Mobile navigation could be improved'],
        opportunities: ['Add social proof', 'Optimize images'],
      });
      expect(result.success).toBe(true);
    });

    it('accepts empty arrays', () => {
      const result = QualityAssessmentSchema.safeParse({
        strengths: [],
        concerns: [],
        opportunities: [],
      });
      expect(result.success).toBe(true);
    });
  });
});

// =============================================================================
// Phase 1: Page Review Tests
// =============================================================================

describe('Phase 1: Page Review Types', () => {
  const validPageReview = {
    pageId: 'home-desktop',
    url: 'https://example.com/',
    breakpoint: 'desktop' as const,
    screenshotPath: '/screenshots/home-desktop.png',
    timestamp: '2025-01-10T12:00:00Z',
    content: {
      headings: [{ level: 1, text: 'Welcome' }],
      paragraphCount: 10,
      estimatedWordCount: 500,
      images: [{ src: '/hero.png', purpose: 'hero' as const }],
      links: [{ text: 'About', href: '/about', purpose: 'navigation' as const }],
      forms: [{ purpose: 'Newsletter signup', fieldCount: 2, fieldTypes: ['email', 'submit'] }],
      media: [],
    },
    ui: {
      layoutType: 'Full-width hero with grid sections',
      visualHierarchy: 'Strong F-pattern',
      colorUsage: ['#ffffff', '#1a1a1a'],
      typography: { readability: 'good' as const },
      spacing: 'Consistent',
    },
    quality: {
      strengths: ['Clear messaging'],
      concerns: ['Image load time'],
      opportunities: ['Add testimonials'],
    },
  };

  describe('PageReviewOutputSchema', () => {
    it('accepts valid page review', () => {
      const result = PageReviewOutputSchema.safeParse(validPageReview);
      expect(result.success).toBe(true);
    });

    it('accepts with optional rawResponse', () => {
      const result = PageReviewOutputSchema.safeParse({
        ...validPageReview,
        rawResponse: '{"parsed": "output"}',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid breakpoint', () => {
      const result = PageReviewOutputSchema.safeParse({
        ...validPageReview,
        breakpoint: 'huge-screen',
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid timestamp format', () => {
      const result = PageReviewOutputSchema.safeParse({
        ...validPageReview,
        timestamp: 'Jan 10, 2025',
      });
      expect(result.success).toBe(false);
    });

    it('rejects missing required fields', () => {
      const result = PageReviewOutputSchema.safeParse({
        pageId: 'test',
        url: 'https://example.com',
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 2: Site Context Tests
// =============================================================================

describe('Phase 2: Site Context Types', () => {
  describe('NavigationMapSchema', () => {
    it('accepts valid navigation map', () => {
      const result = NavigationMapSchema.safeParse({
        primaryNav: [
          { label: 'Home', url: '/' },
          { label: 'Products', url: '/products', children: [{ label: 'Widget', url: '/products/widget' }] },
        ],
        footerNav: [{ label: 'Privacy', url: '/privacy' }],
        utilityNav: [{ label: 'Login', url: '/login', purpose: 'authentication' }],
      });
      expect(result.success).toBe(true);
    });

    it('accepts minimal navigation', () => {
      const result = NavigationMapSchema.safeParse({
        primaryNav: [{ label: 'Home', url: '/' }],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('UserJourneySchema', () => {
    it('accepts valid user journey', () => {
      const result = UserJourneySchema.safeParse({
        name: 'Lead Conversion',
        description: 'Visitor to lead journey',
        steps: [
          { page: 'home', action: 'View hero', nextPage: 'features' },
          { page: 'features', action: 'Click CTA', nextPage: 'signup' },
          { page: 'signup', action: 'Submit form' },
        ],
        frictionPoints: ['Too many form fields', 'Unclear pricing'],
      });
      expect(result.success).toBe(true);
    });

    it('accepts journey without friction points', () => {
      const result = UserJourneySchema.safeParse({
        name: 'Browse Products',
        description: 'Product exploration',
        steps: [{ page: 'catalog', action: 'Browse' }],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('CrossPageIssueSchema', () => {
    it('accepts valid cross-page issue', () => {
      const result = CrossPageIssueSchema.safeParse({
        type: 'inconsistency',
        description: 'CTA button colors vary across pages',
        affectedPages: ['/home', '/about', '/products'],
        severity: 'medium',
        suggestedFix: 'Standardize CTA colors to brand blue',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid type', () => {
      const result = CrossPageIssueSchema.safeParse({
        type: 'design-flaw',
        description: 'Some issue',
        affectedPages: ['/home'],
        severity: 'high',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('SiteContextOutputSchema', () => {
    const validSiteContext = {
      timestamp: '2025-01-10T12:00:00Z',
      pagesAnalyzed: 5,
      baseUrl: 'https://example.com',
      siteStructure: {
        navigation: {
          primaryNav: [{ label: 'Home', url: '/' }],
        },
        informationArchitecture: 'Flat structure with 3 main sections',
        userJourneys: [
          {
            name: 'Conversion',
            description: 'Main conversion path',
            steps: [{ page: 'home', action: 'Click CTA' }],
          },
        ],
      },
      brandConsistency: {
        colorPalette: ['#007bff', '#ffffff', '#333333'],
        typographySystem: 'Inter for all text',
        visualLanguage: 'Modern, minimal',
        tone: 'Professional and approachable',
        consistencyScore: 85,
      },
      contentStrategy: {
        messagingThemes: ['Innovation', 'Reliability'],
        ctaPatterns: ['Get Started', 'Learn More'],
        proofPoints: [
          { type: 'testimonial' as const, description: 'Customer quote', page: '/home' },
        ],
      },
      crossPageIssues: [
        {
          type: 'branding' as const,
          description: 'Logo size varies',
          affectedPages: ['/home', '/about'],
          severity: 'low' as const,
        },
      ],
      overallAssessment: 'Well-structured site with consistent branding',
    };

    it('accepts valid site context', () => {
      const result = SiteContextOutputSchema.safeParse(validSiteContext);
      expect(result.success).toBe(true);
    });

    it('rejects zero pages analyzed', () => {
      const result = SiteContextOutputSchema.safeParse({
        ...validSiteContext,
        pagesAnalyzed: 0,
      });
      expect(result.success).toBe(false);
    });

    it('rejects consistency score over 100', () => {
      const result = SiteContextOutputSchema.safeParse({
        ...validSiteContext,
        brandConsistency: {
          ...validSiteContext.brandConsistency,
          consistencyScore: 150,
        },
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 3: Page Optimization Tests
// =============================================================================

describe('Phase 3: Page Optimization Types', () => {
  describe('DetailedStrengthSchema', () => {
    it('accepts valid strength', () => {
      const result = DetailedStrengthSchema.safeParse({
        title: 'Clear Value Proposition',
        description: 'The hero section immediately communicates what the product does',
        evidence: ['H1 headline is action-oriented', 'Subheadline explains benefits'],
        businessImpact: 'Reduces bounce rate, improves conversions',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('DetailedWeaknessSchema', () => {
    it('accepts valid weakness', () => {
      const result = DetailedWeaknessSchema.safeParse({
        title: 'Missing Social Proof',
        description: 'No testimonials or customer logos visible above the fold',
        evidence: ['No trust badges', 'No customer count'],
        businessImpact: 'May reduce trust for first-time visitors',
        siteContextRelevance: 'Other pages have testimonials but homepage lacks them',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('OpportunitySchema', () => {
    it('accepts valid opportunity', () => {
      const result = OpportunitySchema.safeParse({
        title: 'Add Customer Testimonials',
        description: 'Include 2-3 customer quotes with photos',
        expectedImpact: 'high',
        effort: 'moderate',
        recommendations: ['Use real customer photos', 'Include company names', 'Add star ratings'],
        relatedElements: ['hero section', 'social proof area'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid impact level', () => {
      const result = OpportunitySchema.safeParse({
        title: 'Some opportunity',
        description: 'Description',
        expectedImpact: 'critical',
        effort: 'quick-win',
        recommendations: ['Do something'],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('PageOptimizationOutputSchema', () => {
    const validOptimization = {
      pageId: 'home-desktop',
      url: 'https://example.com/',
      breakpoint: 'desktop' as const,
      timestamp: '2025-01-10T12:00:00Z',
      purpose: 'Convert visitors to free trial signups',
      targetAudience: 'B2B SaaS decision makers',
      conversionGoals: ['Free trial signup', 'Demo request'],
      strengths: [
        {
          title: 'Strong Headline',
          description: 'Clear, benefit-focused headline',
          evidence: ['Uses action words', 'Quantifies value'],
        },
      ],
      weaknesses: [
        {
          title: 'Weak CTA Visibility',
          description: 'Primary CTA blends with background',
          evidence: ['Low contrast ratio'],
        },
      ],
      optimizationOpportunities: [
        {
          title: 'Increase CTA Contrast',
          description: 'Make CTA button more prominent',
          expectedImpact: 'high' as const,
          effort: 'quick-win' as const,
          recommendations: ['Use brand primary color', 'Add subtle shadow'],
        },
      ],
      priorityScore: 75,
      quickWins: ['Increase CTA contrast', 'Add alt text to hero image'],
    };

    it('accepts valid optimization', () => {
      const result = PageOptimizationOutputSchema.safeParse(validOptimization);
      expect(result.success).toBe(true);
    });

    it('rejects priority score over 100', () => {
      const result = PageOptimizationOutputSchema.safeParse({
        ...validOptimization,
        priorityScore: 150,
      });
      expect(result.success).toBe(false);
    });

    it('rejects priority score below 0', () => {
      const result = PageOptimizationOutputSchema.safeParse({
        ...validOptimization,
        priorityScore: -10,
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 4: Enhanced Design Critique Tests (Sections A-Q)
// =============================================================================

describe('Phase 4: Enhanced Design Critique Section Types', () => {
  describe('Section A: PageSummarySchema', () => {
    it('accepts valid page summary', () => {
      const result = PageSummarySchema.safeParse({
        purposeClarity: 'clear',
        primaryAction: 'Sign up for free trial',
        targetAudience: 'Marketing professionals',
        purposeStatement: 'Landing page for marketing automation tool',
        suggestions: ['Make CTA more prominent'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid purpose clarity', () => {
      const result = PageSummarySchema.safeParse({
        purposeClarity: 'very-clear',
        primaryAction: 'Sign up',
        targetAudience: 'Everyone',
        purposeStatement: 'A page',
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('Section B: VisualHierarchyAnalysisSchema', () => {
    it('accepts valid visual hierarchy analysis', () => {
      const result = VisualHierarchyAnalysisSchema.safeParse({
        eyeFlowPath: 'Logo → Hero headline → Feature cards → CTA',
        anchorPoints: [
          { element: 'Hero headline', strength: 'strong', description: 'Large, bold text draws eye first' },
          { element: 'CTA button', strength: 'moderate', description: 'Bright color stands out' },
        ],
        cognitiveLoadBreaks: ['Whitespace between hero and features', 'Divider above footer'],
        rating: 'pass',
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section C: CardDensityAuditSchema', () => {
    it('accepts valid card density audit', () => {
      const result = CardDensityAuditSchema.safeParse({
        cardCount: 6,
        densityVerdict: 'moderate',
        cardTypes: ['Feature card', 'Testimonial card'],
        recommendedPattern: 'Consider using accordion for features',
        suggestions: ['Reduce to 4 cards above the fold'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects negative card count', () => {
      const result = CardDensityAuditSchema.safeParse({
        cardCount: -2,
        densityVerdict: 'optimal',
        cardTypes: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('Section D: WhitespaceAnalysisSchema', () => {
    it('accepts valid whitespace analysis', () => {
      const result = WhitespaceAnalysisSchema.safeParse({
        spacingSystem: 'consistent',
        breathingRoom: 'adequate',
        spacingScale: ['8px', '16px', '24px', '48px'],
        improvements: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section E: TypographyAnalysisSchema', () => {
    it('accepts valid typography analysis', () => {
      const result = TypographyAnalysisSchema.safeParse({
        fontHierarchy: {
          isWellDefined: true,
          levels: 4,
          description: 'Clear H1, H2, body, and caption styles',
        },
        readability: {
          contrastScore: 'good',
          lineLengthScore: 'optimal',
          fontSizeScore: 'appropriate',
        },
        improvements: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section F: NavigationAnalysisSchema', () => {
    it('accepts valid navigation analysis', () => {
      const result = NavigationAnalysisSchema.safeParse({
        primaryCta: {
          text: 'Start Free Trial',
          visibility: 'prominent',
          clarity: 'clear',
        },
        secondaryCtAs: [
          { text: 'Learn More', purpose: 'Navigate to features' },
        ],
        navigationFindability: 'good',
        improvements: [],
      });
      expect(result.success).toBe(true);
    });

    it('accepts without primary CTA', () => {
      const result = NavigationAnalysisSchema.safeParse({
        secondaryCtAs: [],
        navigationFindability: 'acceptable',
        improvements: ['Add a primary CTA'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section G: CredibilityAnalysisSchema', () => {
    it('accepts valid credibility analysis', () => {
      const result = CredibilityAnalysisSchema.safeParse({
        trustSignals: [
          {
            type: 'logo',
            description: 'Client logos bar',
            placement: 'Below hero',
            effectiveness: 'effective',
          },
          {
            type: 'testimonial',
            description: 'Customer quote with photo',
            placement: 'Mid-page',
            effectiveness: 'moderate',
          },
        ],
        overallPlacementEffectiveness: 'good',
        missingElements: ['Security badges', 'Awards'],
        suggestions: ['Add specific customer testimonials with photos'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section H: ImageReviewOutputSchema', () => {
    it('accepts valid image review', () => {
      const result = ImageReviewOutputSchema.safeParse({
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
        overallAssessment: 'Images are well-chosen and support messaging',
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section I: ChartReviewOutputSchema', () => {
    it('accepts valid chart review', () => {
      const result = ChartReviewOutputSchema.safeParse({
        charts: [
          {
            description: 'Revenue growth chart',
            chartType: 'bar',
            typeAppropriateness: 'appropriate',
            labelClarity: 'clear',
            colorAccessibility: 'accessible',
            dataInkRatio: 'efficient',
            interactionPatterns: ['hover tooltips'],
            issues: [],
          },
        ],
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section J: TableReviewOutputSchema', () => {
    it('accepts valid table review', () => {
      const result = TableReviewOutputSchema.safeParse({
        tables: [
          {
            description: 'Pricing comparison table',
            columnAppropriateness: 'appropriate',
            hasInteractivity: true,
            mobileResponsiveness: 'responsive',
            handlesLargeData: false,
            accessibility: 'accessible',
            issues: [],
          },
        ],
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section K-O: DashboardAnalysisSchema', () => {
    it('accepts dashboard analysis when applicable', () => {
      const result = DashboardAnalysisSchema.safeParse({
        isDashboard: true,
        kpiAnalysis: {
          kpisIdentified: ['Revenue', 'Users', 'Conversion Rate'],
          visibility: 'prominent',
          prioritization: 'clear',
        },
        filterAnalysis: {
          filtersPresent: true,
          placement: 'intuitive',
          usability: 'easy',
        },
        drillDownCapability: 'comprehensive',
        dataDensity: 'optimal',
        actionIntegration: {
          hasActions: true,
          actionClarity: 'clear',
        },
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });

    it('accepts non-dashboard page', () => {
      const result = DashboardAnalysisSchema.safeParse({
        isDashboard: false,
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section P: ResponsiveAnalysisSchema', () => {
    it('accepts valid responsive analysis', () => {
      const result = ResponsiveAnalysisSchema.safeParse({
        breakpointAppropriateness: 'appropriate',
        contentReflowQuality: 'good',
        touchTargetSizing: 'adequate',
        mobileSpecificIssues: ['Hamburger menu hidden on tablet'],
        suggestions: ['Increase touch targets on mobile'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('Section Q: AccessibilityAnalysisSchema', () => {
    it('accepts valid accessibility analysis', () => {
      const result = AccessibilityAnalysisSchema.safeParse({
        colorContrastIssues: ['Gray text on light gray background in footer'],
        focusIndicatorIssues: [],
        screenReaderConcerns: ['Feature icons may lack text alternatives'],
        keyboardNavigationGaps: ['Modal cannot be closed with Escape key'],
        ariaUsage: 'needs-improvement',
        overallEstimate: 'needs-review',
        prioritySuggestions: ['Add aria-labels to icon buttons', 'Fix footer contrast'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('PrioritySchema', () => {
    it('accepts valid priority', () => {
      const result = PrioritySchema.safeParse({
        rank: 1,
        title: 'Add customer testimonials',
        description: 'Include 2-3 customer quotes with photos',
        fromSection: 'G_credibility',
        impact: 'high',
        effort: 'moderate',
      });
      expect(result.success).toBe(true);
    });

    it('rejects rank below 1', () => {
      const result = PrioritySchema.safeParse({
        rank: 0,
        title: 'Something',
        description: 'Description',
        fromSection: 'A_pageSummary',
        impact: 'low',
        effort: 'quick-win',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('EnhancedDesignCritiqueOutputSchema', () => {
    const validCritique = {
      pageId: 'home-desktop',
      url: 'https://example.com/',
      breakpoint: 'desktop' as const,
      timestamp: '2025-01-10T12:00:00Z',
      sections: {
        A_pageSummary: {
          purposeClarity: 'clear' as const,
          primaryAction: 'Sign up',
          targetAudience: 'Developers',
          purposeStatement: 'Landing page for dev tool',
          suggestions: [],
        },
        B_visualHierarchy: {
          eyeFlowPath: 'Logo → Hero → CTA',
          anchorPoints: [{ element: 'Hero', strength: 'strong' as const, description: 'Bold text' }],
          cognitiveLoadBreaks: ['Whitespace'],
          rating: 'pass' as const,
          suggestions: [],
        },
        C_cardDensity: {
          cardCount: 4,
          densityVerdict: 'optimal' as const,
          cardTypes: ['Feature card'],
          suggestions: [],
        },
        D_whitespace: {
          spacingSystem: 'consistent' as const,
          breathingRoom: 'adequate' as const,
          improvements: [],
        },
        E_typography: {
          fontHierarchy: { isWellDefined: true, levels: 3, description: 'Clear hierarchy' },
          readability: {
            contrastScore: 'good' as const,
            lineLengthScore: 'optimal' as const,
            fontSizeScore: 'appropriate' as const,
          },
          improvements: [],
        },
        F_navigation: {
          primaryCta: { text: 'Get Started', visibility: 'prominent' as const, clarity: 'clear' as const },
          secondaryCtAs: [],
          navigationFindability: 'good' as const,
          improvements: [],
        },
        G_credibility: {
          trustSignals: [],
          overallPlacementEffectiveness: 'acceptable' as const,
          missingElements: ['Testimonials'],
          suggestions: ['Add testimonials'],
        },
        H_images: {
          images: [],
          overallAssessment: 'Minimal images',
          suggestions: [],
        },
        P_responsive: {
          breakpointAppropriateness: 'appropriate' as const,
          contentReflowQuality: 'good' as const,
          touchTargetSizing: 'adequate' as const,
          mobileSpecificIssues: [],
          suggestions: [],
        },
        Q_accessibility: {
          colorContrastIssues: [],
          focusIndicatorIssues: [],
          screenReaderConcerns: [],
          keyboardNavigationGaps: [],
          ariaUsage: 'proper' as const,
          overallEstimate: 'likely-accessible' as const,
          prioritySuggestions: [],
        },
      },
      overallScore: 82,
      topPriorities: [
        {
          rank: 1,
          title: 'Add testimonials',
          description: 'Include customer quotes',
          fromSection: 'G_credibility',
          impact: 'high' as const,
          effort: 'moderate' as const,
        },
      ],
      quickWins: ['Add aria-labels to icon buttons'],
    };

    it('accepts valid enhanced critique', () => {
      const result = EnhancedDesignCritiqueOutputSchema.safeParse(validCritique);
      expect(result.success).toBe(true);
    });

    it('accepts critique with optional sections', () => {
      const result = EnhancedDesignCritiqueOutputSchema.safeParse({
        ...validCritique,
        sections: {
          ...validCritique.sections,
          I_charts: {
            charts: [],
            suggestions: [],
          },
          J_tables: {
            tables: [],
            suggestions: [],
          },
          K_dashboards: {
            isDashboard: false,
            suggestions: [],
          },
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects overall score over 100', () => {
      const result = EnhancedDesignCritiqueOutputSchema.safeParse({
        ...validCritique,
        overallScore: 120,
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Aggregated Result Tests
// =============================================================================

describe('Multi-Phase Review Aggregated Result', () => {
  describe('MultiPhaseReviewConfigSchema', () => {
    it('accepts valid config with defaults', () => {
      const result = MultiPhaseReviewConfigSchema.safeParse({});
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.enabled).toBe(true);
        expect(result.data.parallelPageReviews).toBe(3);
        expect(result.data.critiqueDepth).toBe('standard');
        expect(result.data.unlimitedRecommendations).toBe(true);
      }
    });

    it('accepts custom config', () => {
      const result = MultiPhaseReviewConfigSchema.safeParse({
        enabled: true,
        parallelPageReviews: 5,
        skipPhases: ['optimization', 'enhanced-critique'],
        critiqueDepth: 'comprehensive',
        unlimitedRecommendations: false,
      });
      expect(result.success).toBe(true);
    });

    it('rejects parallelPageReviews over 10', () => {
      const result = MultiPhaseReviewConfigSchema.safeParse({
        parallelPageReviews: 15,
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid skip phase', () => {
      const result = MultiPhaseReviewConfigSchema.safeParse({
        skipPhases: ['vision-critique'],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('MultiPhaseReviewResultSchema', () => {
    // Creating minimal valid data for the full result would be very verbose
    // So we just test that the schema exists and has the right structure

    it('rejects missing required fields', () => {
      const result = MultiPhaseReviewResultSchema.safeParse({
        runId: 'run-001',
      });
      expect(result.success).toBe(false);
    });

    it('rejects negative duration', () => {
      const result = MultiPhaseReviewResultSchema.safeParse({
        runId: 'run-001',
        startedAt: '2025-01-10T12:00:00Z',
        completedAt: '2025-01-10T12:05:00Z',
        totalDurationMs: -1000,
        pageReviews: [],
        siteContext: {},
        pageOptimizations: [],
        enhancedCritiques: [],
        outputDir: '/output',
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Schema Interoperability Tests
// =============================================================================

describe('Multi-Phase Review Schema Interoperability', () => {
  it('PageReview content can be used to build SiteContext', () => {
    const pageContent = ContentInventorySchema.parse({
      headings: [{ level: 1, text: 'Welcome' }],
      paragraphCount: 5,
      images: [{ src: '/hero.png', purpose: 'hero' }],
      links: [{ text: 'About', href: '/about', purpose: 'navigation' }],
      forms: [],
      media: [],
    });

    // The links from PageReview can inform navigation in SiteContext
    expect(pageContent.links.length).toBeGreaterThan(0);
    expect(pageContent.links[0].purpose).toBe('navigation');
  });

  it('SiteContext crossPageIssues use the same severity as other types', () => {
    const issue = CrossPageIssueSchema.parse({
      type: 'inconsistency',
      description: 'Colors vary',
      affectedPages: ['/home', '/about'],
      severity: 'medium',
    });

    // Severity is compatible with the common SeveritySchema
    expect(['critical', 'high', 'medium', 'low', 'info']).toContain(issue.severity);
  });

  it('PageOptimization opportunities can inform EnhancedCritique priorities', () => {
    const opportunity = OpportunitySchema.parse({
      title: 'Add testimonials',
      description: 'Include customer quotes',
      expectedImpact: 'high',
      effort: 'moderate',
      recommendations: ['Use real photos'],
    });

    const priority = PrioritySchema.parse({
      rank: 1,
      title: opportunity.title,
      description: opportunity.description,
      fromSection: 'G_credibility',
      impact: opportunity.expectedImpact,
      effort: opportunity.effort,
    });

    expect(priority.title).toBe(opportunity.title);
    expect(priority.impact).toBe(opportunity.expectedImpact);
  });
});
