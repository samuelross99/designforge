/**
 * DesignForge Multi-Phase Review Types
 *
 * Type definitions for the enhanced multi-phase design review pipeline.
 * These types support two parallel tracks:
 *
 * ## Visual/UX Track (Phases 1-4)
 *   Phase 1: Per-page design & content review
 *   Phase 2: Site-wide context synthesis
 *   Phase 3: Per-page optimization reports
 *   Phase 4: Enhanced per-page design critique (A-Q sections)
 *
 * ## Copywriting Analysis Track (Phases 1C-4C)
 *   Phase 1C: Per-page copy element extraction and scoring
 *   Phase 2C: Site-wide messaging synthesis
 *   Phase 3C: Per-page copy recommendations with rewrites
 *   Phase 4C: Executive copywriting proposal
 *
 * @module designforge/lib/types/multi-phase-review
 */

import { z } from 'zod';
import { BreakpointSchema, SeveritySchema } from './config';
import {
  PageCopyAnalysisOutputSchema,
  SiteMessagingSynthesisOutputSchema,
  PageCopyRecommendationsOutputSchema,
  CopywritingProposalOutputSchema,
} from './copywriting';

// =============================================================================
// Shared Sub-Schemas
// =============================================================================

/**
 * Image information extracted from page content.
 */
export const ImageInfoSchema = z.object({
  /** Source URL or path */
  src: z.string(),
  /** Alt text content */
  alt: z.string().optional(),
  /** Perceived purpose of the image */
  purpose: z.enum(['hero', 'product', 'decorative', 'diagram', 'chart', 'icon', 'logo', 'avatar', 'background']),
  /** Approximate dimensions if discernible */
  dimensions: z.object({
    width: z.number().optional(),
    height: z.number().optional(),
  }).optional(),
  /** Quality assessment */
  quality: z.enum(['high', 'acceptable', 'low', 'pixelated']).optional(),
});
export type ImageInfo = z.infer<typeof ImageInfoSchema>;

/**
 * Link information extracted from page content.
 */
export const LinkInfoSchema = z.object({
  /** Link text or label */
  text: z.string(),
  /** Link destination */
  href: z.string(),
  /** Perceived purpose */
  purpose: z.enum(['navigation', 'cta', 'footer', 'inline', 'social', 'external']),
  /** Whether link appears to be working */
  isValid: z.boolean().optional(),
});
export type LinkInfo = z.infer<typeof LinkInfoSchema>;

/**
 * Form information extracted from page content.
 */
export const FormInfoSchema = z.object({
  /** Form purpose description */
  purpose: z.string(),
  /** Number of form fields */
  fieldCount: z.number().int().nonnegative(),
  /** Field types identified */
  fieldTypes: z.array(z.string()),
  /** Whether form has validation visible */
  hasValidation: z.boolean().optional(),
  /** Whether form has clear submit action */
  hasSubmitCta: z.boolean().optional(),
});
export type FormInfo = z.infer<typeof FormInfoSchema>;

/**
 * Media information (video/audio) extracted from page content.
 */
export const MediaInfoSchema = z.object({
  /** Media type */
  type: z.enum(['video', 'audio', 'embed', 'iframe']),
  /** Media source or description */
  source: z.string().optional(),
  /** Whether it has controls */
  hasControls: z.boolean().optional(),
  /** Whether it autoplays */
  autoplay: z.boolean().optional(),
});
export type MediaInfo = z.infer<typeof MediaInfoSchema>;

/**
 * Typography information.
 */
export const TypographyInfoSchema = z.object({
  /** Primary heading font */
  headingFont: z.string().optional(),
  /** Body text font */
  bodyFont: z.string().optional(),
  /** Font sizes observed */
  fontSizes: z.array(z.string()).optional(),
  /** Line heights observed */
  lineHeights: z.array(z.string()).optional(),
  /** Overall readability assessment */
  readability: z.enum(['excellent', 'good', 'acceptable', 'poor']).optional(),
});
export type TypographyInfo = z.infer<typeof TypographyInfoSchema>;

// =============================================================================
// Phase 1: Page Review Output
// =============================================================================

/**
 * Content inventory from page analysis.
 */
export const ContentInventorySchema = z.object({
  /** All headings found (with levels) */
  headings: z.array(z.object({
    level: z.number().int().min(1).max(6),
    text: z.string(),
  })),
  /** Number of paragraphs */
  paragraphCount: z.number().int().nonnegative(),
  /** Estimated word count */
  estimatedWordCount: z.number().int().nonnegative().optional(),
  /** Images found */
  images: z.array(ImageInfoSchema),
  /** Links found */
  links: z.array(LinkInfoSchema),
  /** Forms found */
  forms: z.array(FormInfoSchema),
  /** Media elements found */
  media: z.array(MediaInfoSchema),
});
export type ContentInventory = z.infer<typeof ContentInventorySchema>;

/**
 * UI/UX observations from page analysis.
 */
export const UIObservationsSchema = z.object({
  /** Layout type description */
  layoutType: z.string(),
  /** Visual hierarchy description */
  visualHierarchy: z.string(),
  /** Colors observed */
  colorUsage: z.array(z.string()),
  /** Typography information */
  typography: TypographyInfoSchema,
  /** Spacing assessment */
  spacing: z.string(),
  /** Navigation type if present */
  navigationType: z.string().optional(),
  /** Footer presence and type */
  footerType: z.string().optional(),
});
export type UIObservations = z.infer<typeof UIObservationsSchema>;

/**
 * Initial quality assessment.
 */
export const QualityAssessmentSchema = z.object({
  /** What the page does well */
  strengths: z.array(z.string()),
  /** Concerns or issues noticed */
  concerns: z.array(z.string()),
  /** Opportunities for improvement */
  opportunities: z.array(z.string()),
});
export type QualityAssessment = z.infer<typeof QualityAssessmentSchema>;

/**
 * Phase 1: Per-page review output.
 * Comprehensive inventory of what is on a page.
 */
export const PageReviewOutputSchema = z.object({
  /** Unique page identifier (url + breakpoint) */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint this review is for */
  breakpoint: BreakpointSchema,
  /** Path to screenshot file */
  screenshotPath: z.string(),
  /** Timestamp of review */
  timestamp: z.string().datetime(),

  /** Content inventory */
  content: ContentInventorySchema,

  /** UI/UX observations */
  ui: UIObservationsSchema,

  /** Initial quality assessment */
  quality: QualityAssessmentSchema,

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type PageReviewOutput = z.infer<typeof PageReviewOutputSchema>;

// =============================================================================
// Phase 2: Site Context Output
// =============================================================================

/**
 * Navigation map for the site.
 */
export const NavigationMapSchema = z.object({
  /** Primary navigation items */
  primaryNav: z.array(z.object({
    label: z.string(),
    url: z.string(),
    children: z.array(z.object({
      label: z.string(),
      url: z.string(),
    })).optional(),
  })),
  /** Footer navigation items */
  footerNav: z.array(z.object({
    label: z.string(),
    url: z.string(),
  })).optional(),
  /** Utility navigation (login, cart, etc.) */
  utilityNav: z.array(z.object({
    label: z.string(),
    url: z.string(),
    purpose: z.string(),
  })).optional(),
});
export type NavigationMap = z.infer<typeof NavigationMapSchema>;

/**
 * User journey mapping.
 */
export const UserJourneySchema = z.object({
  /** Journey name */
  name: z.string(),
  /** Journey description */
  description: z.string(),
  /** Steps in the journey */
  steps: z.array(z.object({
    page: z.string(),
    action: z.string(),
    nextPage: z.string().optional(),
  })),
  /** Friction points identified */
  frictionPoints: z.array(z.string()).optional(),
});
export type UserJourney = z.infer<typeof UserJourneySchema>;

/**
 * Cross-page issue identified during synthesis.
 */
export const CrossPageIssueSchema = z.object({
  /** Issue type */
  type: z.enum(['inconsistency', 'navigation', 'branding', 'content', 'accessibility', 'performance']),
  /** Issue description */
  description: z.string(),
  /** Pages affected */
  affectedPages: z.array(z.string()),
  /** Severity */
  severity: SeveritySchema,
  /** Suggested fix */
  suggestedFix: z.string().optional(),
});
export type CrossPageIssue = z.infer<typeof CrossPageIssueSchema>;

/**
 * Phase 2: Site-wide context synthesis output.
 * Aggregates all page reviews into holistic site understanding.
 */
export const SiteContextOutputSchema = z.object({
  /** Timestamp of synthesis */
  timestamp: z.string().datetime(),
  /** Number of pages analyzed */
  pagesAnalyzed: z.number().int().positive(),
  /** Base URL of site */
  baseUrl: z.string(),

  /** Site structure analysis */
  siteStructure: z.object({
    /** Navigation hierarchy */
    navigation: NavigationMapSchema,
    /** Information architecture description */
    informationArchitecture: z.string(),
    /** Identified user journeys */
    userJourneys: z.array(UserJourneySchema),
  }),

  /** Brand consistency analysis */
  brandConsistency: z.object({
    /** Color palette identified */
    colorPalette: z.array(z.string()),
    /** Typography system description */
    typographySystem: z.string(),
    /** Visual language description */
    visualLanguage: z.string(),
    /** Tone of voice */
    tone: z.string(),
    /** Consistency score (0-100) */
    consistencyScore: z.number().min(0).max(100).optional(),
  }),

  /** Content strategy analysis */
  contentStrategy: z.object({
    /** Core messaging themes */
    messagingThemes: z.array(z.string()),
    /** CTA patterns used */
    ctaPatterns: z.array(z.string()),
    /** Proof points (testimonials, stats, logos) */
    proofPoints: z.array(z.object({
      type: z.string(), // Flexible: testimonial, statistic, logo, certification, award, case-study, partnership, metric, social-proof, etc.
      description: z.string(),
      page: z.string(),
    })),
  }),

  /** Cross-page issues identified */
  crossPageIssues: z.array(CrossPageIssueSchema),

  /** Overall site assessment */
  overallAssessment: z.string(),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type SiteContextOutput = z.infer<typeof SiteContextOutputSchema>;

// =============================================================================
// Phase 3: Page Optimization Output
// =============================================================================

/**
 * Detailed strength with evidence.
 */
export const DetailedStrengthSchema = z.object({
  /** Strength title */
  title: z.string(),
  /** Detailed description */
  description: z.string(),
  /** Supporting evidence from page */
  evidence: z.array(z.string()),
  /** How this supports business goals */
  businessImpact: z.string().optional(),
});
export type DetailedStrength = z.infer<typeof DetailedStrengthSchema>;

/**
 * Detailed weakness with evidence.
 */
export const DetailedWeaknessSchema = z.object({
  /** Weakness title */
  title: z.string(),
  /** Detailed description */
  description: z.string(),
  /** Supporting evidence from page */
  evidence: z.array(z.string()),
  /** Business impact of not fixing */
  businessImpact: z.string().optional(),
  /** Related site context (from Phase 2) */
  siteContextRelevance: z.string().optional(),
});
export type DetailedWeakness = z.infer<typeof DetailedWeaknessSchema>;

/**
 * Optimization opportunity.
 */
export const OpportunitySchema = z.object({
  /** Opportunity title */
  title: z.string(),
  /** Detailed description */
  description: z.string(),
  /** Expected impact */
  expectedImpact: z.enum(['high', 'medium', 'low']),
  /** Implementation effort */
  effort: z.enum(['quick-win', 'moderate', 'significant']),
  /** Specific recommendations */
  recommendations: z.array(z.string()),
  /** Related elements on page */
  relatedElements: z.array(z.string()).optional(),
});
export type Opportunity = z.infer<typeof OpportunitySchema>;

/**
 * Phase 3: Per-page optimization report.
 * Actionable recommendations using site context.
 */
export const PageOptimizationOutputSchema = z.object({
  /** Unique page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint this optimization is for */
  breakpoint: BreakpointSchema,
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),

  /** Page purpose statement */
  purpose: z.string(),
  /** Target audience description */
  targetAudience: z.string(),
  /** Conversion goals for this page */
  conversionGoals: z.array(z.string()),

  /** Detailed strengths */
  strengths: z.array(DetailedStrengthSchema),
  /** Detailed weaknesses */
  weaknesses: z.array(DetailedWeaknessSchema),

  /** Optimization opportunities */
  optimizationOpportunities: z.array(OpportunitySchema),

  /** Priority score (0-100) for cross-page comparison */
  priorityScore: z.number().min(0).max(100),

  /** Quick wins (< 1 hour fixes) */
  quickWins: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type PageOptimizationOutput = z.infer<typeof PageOptimizationOutputSchema>;

// =============================================================================
// Phase 4: Enhanced Design Critique Output (Sections A-Q)
// =============================================================================

/**
 * Section A: Page Summary
 */
export const PageSummarySchema = z.object({
  /** Is purpose obvious within 5 seconds? */
  purposeClarity: z.enum(['clear', 'somewhat-clear', 'unclear']),
  /** Primary action visitors should take */
  primaryAction: z.string(),
  /** Target audience description */
  targetAudience: z.string(),
  /** Purpose statement */
  purposeStatement: z.string(),
  /** Suggestions for improvement */
  suggestions: z.array(z.string()),
});
export type PageSummary = z.infer<typeof PageSummarySchema>;

/**
 * Section B: Visual Hierarchy + Layout Rhythm
 */
export const VisualHierarchyAnalysisSchema = z.object({
  /** Eye-flow path description */
  eyeFlowPath: z.string(),
  /** Anchor points (2-3 strongest) */
  anchorPoints: z.array(z.object({
    element: z.string(),
    strength: z.enum(['strong', 'moderate', 'weak']),
    description: z.string(),
  })),
  /** Cognitive load breaks (whitespace/dividers) */
  cognitiveLoadBreaks: z.array(z.string()),
  /** Overall rating */
  rating: z.enum(['pass', 'flagged']),
  /** Specific suggestions */
  suggestions: z.array(z.string()),
});
export type VisualHierarchyAnalysis = z.infer<typeof VisualHierarchyAnalysisSchema>;

/**
 * Section C: Card Density Audit
 */
export const CardDensityAuditSchema = z.object({
  /** Number of card components */
  cardCount: z.number().int().nonnegative(),
  /** Density verdict */
  densityVerdict: z.enum(['optimal', 'moderate', 'dense', 'over-dense']),
  /** Card types identified */
  cardTypes: z.array(z.string()),
  /** Recommended consolidation pattern */
  recommendedPattern: z.string().nullish(),
  /** Specific suggestions */
  suggestions: z.array(z.string()),
});
export type CardDensityAudit = z.infer<typeof CardDensityAuditSchema>;

/**
 * Section D: Whitespace + Spacing System
 */
export const WhitespaceAnalysisSchema = z.object({
  /** Current spacing system assessment */
  spacingSystem: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Breathing room assessment */
  breathingRoom: z.enum(['generous', 'adequate', 'cramped']),
  /** Spacing scale identified */
  spacingScale: z.array(z.string()).optional(),
  /** Specific improvements needed */
  improvements: z.array(z.string()),
});
export type WhitespaceAnalysis = z.infer<typeof WhitespaceAnalysisSchema>;

/**
 * Section E: Typography + Readability
 */
export const TypographyAnalysisSchema = z.object({
  /** Font hierarchy assessment */
  fontHierarchy: z.object({
    isWellDefined: z.boolean(),
    levels: z.number().int().optional(),
    description: z.string(),
  }),
  /** Readability score factors */
  readability: z.object({
    contrastScore: z.enum(['excellent', 'good', 'acceptable', 'poor']),
    lineLengthScore: z.enum(['optimal', 'acceptable', 'too-long', 'too-short']),
    fontSizeScore: z.enum(['appropriate', 'too-small', 'too-large', 'inconsistent']),
  }),
  /** Specific improvements needed */
  improvements: z.array(z.string()),
});
export type TypographyAnalysis = z.infer<typeof TypographyAnalysisSchema>;

/**
 * Section F: Navigation + CTA Hierarchy
 */
export const NavigationAnalysisSchema = z.object({
  /** Primary CTA identification */
  primaryCta: z.object({
    text: z.string(),
    visibility: z.enum(['prominent', 'visible', 'subtle', 'hidden']),
    clarity: z.enum(['clear', 'somewhat-clear', 'unclear']),
  }).optional(),
  /** Secondary CTAs */
  secondaryCtAs: z.array(z.object({
    text: z.string(),
    purpose: z.string(),
  })),
  /** Navigation findability */
  navigationFindability: z.enum(['excellent', 'good', 'acceptable', 'poor']),
  /** Recommended improvements */
  improvements: z.array(z.string()),
});
export type NavigationAnalysis = z.infer<typeof NavigationAnalysisSchema>;

/**
 * Section G: Credibility + Proof Placement
 */
export const CredibilityAnalysisSchema = z.object({
  /** Trust signals inventory */
  trustSignals: z.array(z.object({
    type: z.enum(['logo', 'testimonial', 'statistic', 'certification', 'award', 'guarantee', 'social-proof']),
    description: z.string(),
    placement: z.string(),
    effectiveness: z.enum(['effective', 'moderate', 'weak']),
  })),
  /** Placement effectiveness */
  overallPlacementEffectiveness: z.enum(['excellent', 'good', 'acceptable', 'poor']),
  /** Missing credibility elements */
  missingElements: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type CredibilityAnalysis = z.infer<typeof CredibilityAnalysisSchema>;

/**
 * Section H: Images Review
 */
export const ImageReviewOutputSchema = z.object({
  /** Images analyzed */
  images: z.array(z.object({
    /** Description/identifier */
    description: z.string(),
    /** Purpose category */
    purpose: z.string(), // Flexible: hero, product, decorative, diagram, chart, icon, avatar, background, etc.
    /** Quality assessment */
    quality: z.object({
      resolution: z.string(), // Flexible: high, acceptable, low, pixelated, etc.
      compressionArtifacts: z.boolean(),
      appropriateSize: z.boolean(),
    }),
    /** Relevance to page message */
    relevance: z.string(), // Flexible: highly-relevant, relevant, somewhat-relevant, irrelevant, etc.
    /** Accessibility estimate */
    accessibilityEstimate: z.object({
      hasAlt: z.string(), // Flexible: likely, unlikely, unknown, partial, etc.
      altQuality: z.string().optional(), // Flexible: descriptive, generic, missing, unknown, partial, etc.
    }),
    /** Optimization potential */
    optimizationPotential: z.string(), // Flexible: high, medium, low, none, etc.
    /** Specific issues */
    issues: z.array(z.string()),
  })),
  /** Overall image strategy assessment */
  overallAssessment: z.string(),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type ImageReviewOutput = z.infer<typeof ImageReviewOutputSchema>;

/**
 * Section I: Charts Review
 */
export const ChartReviewOutputSchema = z.object({
  /** Charts analyzed */
  charts: z.array(z.object({
    /** Description */
    description: z.string(),
    /** Chart type */
    chartType: z.string(),
    /** Type appropriateness */
    typeAppropriateness: z.string(), // Flexible: appropriate, acceptable, questionable, inappropriate, etc.
    /** Label clarity */
    labelClarity: z.string(), // Flexible: clear, acceptable, unclear, etc.
    /** Color accessibility */
    colorAccessibility: z.string(), // Flexible: accessible, moderate, poor, etc.
    /** Data-ink ratio */
    dataInkRatio: z.string(), // Flexible: efficient, moderate, cluttered, etc.
    /** Interaction patterns (if interactive) */
    interactionPatterns: z.array(z.string()).optional(),
    /** Issues identified */
    issues: z.array(z.string()),
  })),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type ChartReviewOutput = z.infer<typeof ChartReviewOutputSchema>;

/**
 * Section J: Tables Review
 */
export const TableReviewOutputSchema = z.object({
  /** Tables analyzed */
  tables: z.array(z.object({
    /** Description */
    description: z.string(),
    /** Column appropriateness */
    columnAppropriateness: z.enum(['appropriate', 'acceptable', 'needs-review']),
    /** Sorting/filtering capability */
    hasInteractivity: z.boolean().optional(),
    /** Mobile responsiveness */
    mobileResponsiveness: z.enum(['responsive', 'partially-responsive', 'not-responsive', 'unknown']),
    /** Pagination/virtualization */
    handlesLargeData: z.boolean().optional(),
    /** Accessibility (headers, scope) */
    accessibility: z.enum(['accessible', 'moderate', 'poor', 'unknown']),
    /** Issues identified */
    issues: z.array(z.string()),
  })),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type TableReviewOutput = z.infer<typeof TableReviewOutputSchema>;

/**
 * Section K-O: Dashboard Analysis (optional)
 */
export const DashboardAnalysisSchema = z.object({
  /** Is this page a dashboard? */
  isDashboard: z.boolean(),
  /** KPI visibility and priority */
  kpiAnalysis: z.object({
    kpisIdentified: z.array(z.string()),
    visibility: z.enum(['prominent', 'visible', 'buried']),
    prioritization: z.enum(['clear', 'unclear', 'missing']),
  }).optional(),
  /** Filter placement and usability */
  filterAnalysis: z.object({
    filtersPresent: z.boolean(),
    placement: z.enum(['intuitive', 'acceptable', 'confusing']).optional(),
    usability: z.enum(['easy', 'moderate', 'difficult']).optional(),
  }).optional(),
  /** Drill-down capability */
  drillDownCapability: z.enum(['comprehensive', 'partial', 'none', 'unknown']).optional(),
  /** Data density assessment */
  dataDensity: z.enum(['optimal', 'moderate', 'dense', 'overwhelming']).optional(),
  /** Action integration */
  actionIntegration: z.object({
    hasActions: z.boolean(),
    actionClarity: z.enum(['clear', 'moderate', 'unclear']).optional(),
  }).optional(),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type DashboardAnalysis = z.infer<typeof DashboardAnalysisSchema>;

/**
 * Section P: Responsive Design
 */
export const ResponsiveAnalysisSchema = z.object({
  /** Breakpoint appropriateness */
  breakpointAppropriateness: z.enum(['appropriate', 'acceptable', 'needs-work']),
  /** Content reflow quality */
  contentReflowQuality: z.enum(['excellent', 'good', 'acceptable', 'poor']),
  /** Touch target sizing */
  touchTargetSizing: z.enum(['adequate', 'mostly-adequate', 'inadequate']),
  /** Mobile-specific issues */
  mobileSpecificIssues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type ResponsiveAnalysis = z.infer<typeof ResponsiveAnalysisSchema>;

/**
 * Section Q: Accessibility Quick Check
 */
export const AccessibilityAnalysisSchema = z.object({
  /** Color contrast issues */
  colorContrastIssues: z.array(z.string()),
  /** Focus indicator issues */
  focusIndicatorIssues: z.array(z.string()),
  /** Screen reader compatibility concerns */
  screenReaderConcerns: z.array(z.string()),
  /** Keyboard navigation gaps */
  keyboardNavigationGaps: z.array(z.string()),
  /** ARIA usage assessment */
  ariaUsage: z.enum(['proper', 'needs-improvement', 'missing', 'unknown']),
  /** Overall accessibility estimate */
  overallEstimate: z.enum(['likely-accessible', 'needs-review', 'likely-issues']),
  /** Priority suggestions */
  prioritySuggestions: z.array(z.string()),
});
export type AccessibilityAnalysis = z.infer<typeof AccessibilityAnalysisSchema>;

/**
 * Priority item for implementation.
 */
export const PrioritySchema = z.object({
  /** Priority rank */
  rank: z.number().int().min(1),
  /** Priority title */
  title: z.string(),
  /** Description */
  description: z.string(),
  /** Section this priority comes from */
  fromSection: z.string(),
  /** Expected impact */
  impact: z.enum(['high', 'medium', 'low']),
  /** Implementation effort */
  effort: z.enum(['quick-win', 'moderate', 'significant']),
});
export type Priority = z.infer<typeof PrioritySchema>;

/**
 * Phase 4: Enhanced design critique output with all sections (A-Q).
 */
export const EnhancedDesignCritiqueOutputSchema = z.object({
  /** Unique page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint this critique is for */
  breakpoint: BreakpointSchema,
  /** Timestamp of critique */
  timestamp: z.string().datetime(),

  /** All critique sections */
  sections: z.object({
    /** A: Page Summary */
    A_pageSummary: PageSummarySchema,
    /** B: Visual Hierarchy + Layout Rhythm */
    B_visualHierarchy: VisualHierarchyAnalysisSchema,
    /** C: Card Density Audit */
    C_cardDensity: CardDensityAuditSchema,
    /** D: Whitespace + Spacing System */
    D_whitespace: WhitespaceAnalysisSchema,
    /** E: Typography + Readability */
    E_typography: TypographyAnalysisSchema,
    /** F: Navigation + CTA Hierarchy */
    F_navigation: NavigationAnalysisSchema,
    /** G: Credibility + Proof Placement */
    G_credibility: CredibilityAnalysisSchema,
    /** H: Images Review */
    H_images: ImageReviewOutputSchema,
    /** I: Charts Review (if applicable) - nullish allows both null and undefined from LLM */
    I_charts: ChartReviewOutputSchema.nullish(),
    /** J: Tables Review (if applicable) - nullish allows both null and undefined from LLM */
    J_tables: TableReviewOutputSchema.nullish(),
    /** K-O: Dashboard Analysis (if applicable) - nullish allows both null and undefined from LLM */
    K_dashboards: DashboardAnalysisSchema.nullish(),
    /** P: Responsive Design */
    P_responsive: ResponsiveAnalysisSchema,
    /** Q: Accessibility Quick Check */
    Q_accessibility: AccessibilityAnalysisSchema,
  }),

  /** Overall score (0-100) */
  overallScore: z.number().min(0).max(100),

  /** Top priorities for implementation */
  topPriorities: z.array(PrioritySchema),

  /** Quick wins (< 1 hour fixes) */
  quickWins: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type EnhancedDesignCritiqueOutput = z.infer<typeof EnhancedDesignCritiqueOutputSchema>;

// =============================================================================
// Multi-Phase Review Result (Aggregated)
// =============================================================================

/**
 * Complete result from multi-phase review pipeline.
 */
export const MultiPhaseReviewResultSchema = z.object({
  /** Run identifier */
  runId: z.string(),
  /** Timestamp of review start */
  startedAt: z.string().datetime(),
  /** Timestamp of review completion */
  completedAt: z.string().datetime(),
  /** Total duration in milliseconds */
  totalDurationMs: z.number().nonnegative(),

  /** Phase 1: All page reviews */
  pageReviews: z.array(PageReviewOutputSchema),

  /** Phase 2: Site context synthesis */
  siteContext: SiteContextOutputSchema,

  /** Phase 3: All page optimizations */
  pageOptimizations: z.array(PageOptimizationOutputSchema),

  /** Phase 4: All enhanced critiques */
  enhancedCritiques: z.array(EnhancedDesignCritiqueOutputSchema),

  // =========================================================================
  // Copywriting Analysis Track (Phases 1C - 4C)
  // =========================================================================

  /** Phase 1C: All page copy analyses (optional if copy analysis disabled) */
  pageCopyAnalyses: z.array(PageCopyAnalysisOutputSchema).optional(),

  /** Phase 2C: Site messaging synthesis (optional if copy analysis disabled) */
  siteMessaging: SiteMessagingSynthesisOutputSchema.optional(),

  /** Phase 3C: All copy recommendations (optional if copy analysis disabled) */
  copyRecommendations: z.array(PageCopyRecommendationsOutputSchema).optional(),

  /** Phase 4C: Copywriting proposal (optional if copy analysis disabled) */
  copywritingProposal: CopywritingProposalOutputSchema.optional(),

  /** Output directory for all artifacts */
  outputDir: z.string(),
});
export type MultiPhaseReviewResult = z.infer<typeof MultiPhaseReviewResultSchema>;

// =============================================================================
// Phase Configuration
// =============================================================================

/**
 * Configuration for which phases to run.
 */
export const MultiPhaseReviewConfigSchema = z.object({
  /** Enable multi-phase review */
  enabled: z.boolean().default(true),
  /** Concurrent page reviews (Phase 1, 3, 4) */
  parallelPageReviews: z.number().int().min(1).max(10).default(3),
  /** Phases to skip (visual/UX track) */
  skipPhases: z.array(z.enum(['page-review', 'site-context', 'optimization', 'enhanced-critique'])).optional(),
  /** Critique depth */
  critiqueDepth: z.enum(['quick', 'standard', 'comprehensive']).default('standard'),
  /** Remove Top 5 limit on synthesis */
  unlimitedRecommendations: z.boolean().default(true),

  // =========================================================================
  // Copywriting Analysis Track Configuration
  // =========================================================================

  /** Enable copy analysis track (runs parallel to visual/UX track) */
  copyAnalysis: z.boolean().default(true),
  /** Copy analysis phases to skip */
  skipCopyPhases: z.array(z.enum(['page-copy', 'site-messaging', 'copy-recommendations', 'copywriting-proposal'])).optional(),
  /** Target audience description for copy analysis */
  targetAudience: z.string().optional(),
  /** Industry/vertical for contextual recommendations */
  industry: z.string().optional(),
  /** Business type (B2B, B2C, etc.) */
  businessType: z.string().optional(),
  /** Brand name for personalized proposals */
  brandName: z.string().optional(),
});
export type MultiPhaseReviewConfig = z.infer<typeof MultiPhaseReviewConfigSchema>;
