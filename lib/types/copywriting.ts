/**
 * DesignForge Copywriting Analysis Types
 *
 * Type definitions for the copywriting analysis pipeline that runs
 * parallel to the visual/UX review. These types support:
 *   Phase 1C: Per-page copy analysis
 *   Phase 2C: Site-wide messaging synthesis
 *   Phase 3C: Per-page copy recommendations
 *   Phase 4C: Final copywriting proposal
 *
 * @module designforge/lib/types/copywriting
 */

import { z } from 'zod';
import { BreakpointSchema, SeveritySchema } from './config';

// =============================================================================
// Shared Enums and Base Types
// =============================================================================

/**
 * Clarity assessment levels for copy elements.
 */
export const ClarityLevelSchema = z.enum(['clear', 'somewhat-clear', 'unclear']);
export type ClarityLevel = z.infer<typeof ClarityLevelSchema>;

/**
 * Effectiveness assessment levels.
 */
export const EffectivenessLevelSchema = z.enum(['strong', 'moderate', 'weak', 'missing']);
export type EffectivenessLevel = z.infer<typeof EffectivenessLevelSchema>;

/**
 * Visibility assessment for UI copy elements.
 */
export const VisibilityLevelSchema = z.enum(['prominent', 'visible', 'subtle', 'hidden']);
export type VisibilityLevel = z.infer<typeof VisibilityLevelSchema>;

/**
 * Tone categories for voice analysis.
 */
export const ToneCategorySchema = z.enum([
  'formal',
  'conversational',
  'technical',
  'playful',
  'authoritative',
  'empathetic',
  'urgent',
  'neutral',
]);
export type ToneCategory = z.infer<typeof ToneCategorySchema>;

/**
 * Impact levels for recommendations.
 */
export const ImpactLevelSchema = z.enum(['high', 'medium', 'low']);
export type ImpactLevel = z.infer<typeof ImpactLevelSchema>;

/**
 * Effort levels for implementation.
 */
export const EffortLevelSchema = z.enum(['quick-win', 'moderate', 'significant']);
export type EffortLevel = z.infer<typeof EffortLevelSchema>;

/**
 * Priority levels for tasks.
 */
export const PriorityLevelSchema = z.enum(['P0', 'P1', 'P2', 'P3']);
export type PriorityLevel = z.infer<typeof PriorityLevelSchema>;

// =============================================================================
// Phase 1C: Page Copy Analysis - Sub-Schemas
// =============================================================================

/**
 * Headline analysis result.
 */
export const HeadlineAnalysisSchema = z.object({
  /** The actual headline text */
  text: z.string(),
  /** Heading level (H1, H2, etc.) */
  level: z.number().int().min(1).max(6),
  /** Is the headline clear within 5 seconds? */
  clarity: ClarityLevelSchema,
  /** Does it communicate a benefit? */
  benefitFocus: EffectivenessLevelSchema,
  /** Does it create emotional resonance? */
  emotionalResonance: EffectivenessLevelSchema,
  /** Is there urgency present? */
  urgencyPresent: z.boolean(),
  /** Is it specific (not generic)? */
  specificity: z.enum(['specific', 'somewhat-specific', 'generic']),
  /** Character count */
  characterCount: z.number().int().nonnegative(),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Improvement suggestions */
  suggestions: z.array(z.string()),
});
export type HeadlineAnalysis = z.infer<typeof HeadlineAnalysisSchema>;

/**
 * Value proposition analysis.
 */
export const ValuePropositionAnalysisSchema = z.object({
  /** Was a clear value proposition detected? */
  detected: z.boolean(),
  /** The value proposition statement (if found) */
  statement: z.string().optional(),
  /** How clear is the value proposition? */
  clarity: ClarityLevelSchema,
  /** Is it unique or could it apply to any competitor? */
  uniqueness: z.enum(['unique', 'differentiated', 'generic', 'commodity']),
  /** Where is it placed on the page? */
  placement: z.enum(['above-fold', 'below-fold', 'buried', 'not-found']),
  /** Does it address a specific pain point? */
  painPointAddressed: z.boolean(),
  /** Does it promise a specific outcome? */
  outcomePromised: z.boolean(),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Improvement suggestions */
  suggestions: z.array(z.string()),
});
export type ValuePropositionAnalysis = z.infer<typeof ValuePropositionAnalysisSchema>;

/**
 * Individual CTA analysis.
 */
export const CTAItemAnalysisSchema = z.object({
  /** The CTA text */
  text: z.string(),
  /** CTA type/priority */
  type: z.enum(['primary', 'secondary', 'tertiary', 'inline']),
  /** Visibility on page */
  visibility: VisibilityLevelSchema,
  /** Clarity of action */
  clarity: ClarityLevelSchema,
  /** Does it use strong action verbs? */
  actionVerb: z.string().optional(),
  /** Is the action verb strong? */
  actionVerbStrength: EffectivenessLevelSchema,
  /** Does it include a benefit? (e.g., "Start Free Trial" vs "Sign Up") */
  benefitIncluded: z.boolean(),
  /** Benefit statement if present */
  benefitStatement: z.string().optional(),
  /** Does it create urgency? */
  urgencyPresent: z.boolean(),
  /** Urgency words used */
  urgencyWords: z.array(z.string()),
  /** Is the destination clear? */
  destinationClarity: ClarityLevelSchema,
  /** Issues identified */
  issues: z.array(z.string()),
  /** Improvement suggestions */
  suggestions: z.array(z.string()),
});
export type CTAItemAnalysis = z.infer<typeof CTAItemAnalysisSchema>;

/**
 * Overall CTA hierarchy analysis.
 */
export const CTAHierarchyAnalysisSchema = z.object({
  /** All CTAs found on the page */
  ctas: z.array(CTAItemAnalysisSchema),
  /** Is there a clear primary CTA? */
  hasClearPrimary: z.boolean(),
  /** Primary CTA index (if identified) */
  primaryIndex: z.number().int().nonnegative().optional(),
  /** Is the CTA hierarchy clear? */
  hierarchyClarity: ClarityLevelSchema,
  /** Number of CTAs competing for attention */
  competingCtaCount: z.number().int().nonnegative(),
  /** Overall CTA effectiveness score (0-100) */
  effectivenessScore: z.number().min(0).max(100),
  /** Overall issues */
  issues: z.array(z.string()),
  /** Overall suggestions */
  suggestions: z.array(z.string()),
});
export type CTAHierarchyAnalysis = z.infer<typeof CTAHierarchyAnalysisSchema>;

/**
 * Tone and voice analysis.
 */
export const ToneVoiceAnalysisSchema = z.object({
  /** Primary tone detected */
  primaryTone: ToneCategorySchema,
  /** Secondary tones present */
  secondaryTones: z.array(ToneCategorySchema),
  /** Is the tone consistent throughout the page? */
  consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Is it appropriate for the target audience? */
  audienceMatch: z.enum(['appropriate', 'somewhat-appropriate', 'mismatch']),
  /** Formality level (1-10, 1=casual, 10=formal) */
  formalityLevel: z.number().min(1).max(10),
  /** Sample phrases demonstrating tone */
  toneSamples: z.array(z.object({
    text: z.string(),
    tone: ToneCategorySchema,
  })),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type ToneVoiceAnalysis = z.infer<typeof ToneVoiceAnalysisSchema>;

/**
 * Individual social proof element.
 */
export const SocialProofItemSchema = z.object({
  /** Type of social proof */
  type: z.enum([
    'testimonial',
    'review',
    'case-study',
    'statistic',
    'client-logo',
    'certification',
    'award',
    'media-mention',
    'user-count',
    'endorsement',
  ]),
  /** The content/text */
  content: z.string(),
  /** Placement on page */
  placement: z.string(),
  /** Is it specific (names, numbers) or vague? */
  specificity: z.enum(['specific', 'somewhat-specific', 'vague']),
  /** Is attribution present? */
  hasAttribution: z.boolean(),
  /** Credibility assessment */
  credibility: EffectivenessLevelSchema,
  /** Relevance to page goal */
  relevance: EffectivenessLevelSchema,
});
export type SocialProofItem = z.infer<typeof SocialProofItemSchema>;

/**
 * Social proof analysis.
 */
export const SocialProofAnalysisSchema = z.object({
  /** All social proof elements found */
  items: z.array(SocialProofItemSchema),
  /** Is there sufficient social proof? */
  sufficiency: z.enum(['abundant', 'adequate', 'insufficient', 'none']),
  /** Is it strategically placed? */
  placementQuality: EffectivenessLevelSchema,
  /** Diversity of proof types */
  diversity: z.enum(['diverse', 'limited', 'single-type', 'none']),
  /** Issues identified */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type SocialProofAnalysis = z.infer<typeof SocialProofAnalysisSchema>;

/**
 * Objection handler identification.
 */
export const ObjectionHandlerSchema = z.object({
  /** The objection being addressed */
  objection: z.string(),
  /** How it's addressed */
  response: z.string(),
  /** Effectiveness of the response */
  effectiveness: EffectivenessLevelSchema,
  /** Placement on page */
  placement: z.string(),
});
export type ObjectionHandler = z.infer<typeof ObjectionHandlerSchema>;

/**
 * Persuasion elements analysis.
 */
export const PersuasionElementsAnalysisSchema = z.object({
  /** Social proof analysis */
  socialProof: SocialProofAnalysisSchema,
  /** Objection handlers found */
  objectionHandlers: z.array(ObjectionHandlerSchema),
  /** Benefit statements (outcome-focused) */
  benefitStatements: z.array(z.string()),
  /** Feature statements (what it does) */
  featureStatements: z.array(z.string()),
  /** Benefit-to-feature ratio (higher is better) */
  benefitToFeatureRatio: z.number().nonnegative(),
  /** Emotional triggers used */
  emotionalTriggers: z.array(z.object({
    trigger: z.string(),
    emotion: z.string(),
    text: z.string(),
  })),
  /** Logical arguments present */
  logicalArguments: z.array(z.string()),
  /** Scarcity/urgency elements */
  scarcityElements: z.array(z.string()),
  /** Authority markers */
  authorityMarkers: z.array(z.string()),
  /** Overall persuasion score (0-100) */
  persuasionScore: z.number().min(0).max(100),
  /** Issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type PersuasionElementsAnalysis = z.infer<typeof PersuasionElementsAnalysisSchema>;

/**
 * Readability analysis.
 */
export const ReadabilityAnalysisSchema = z.object({
  /** Estimated reading grade level (Flesch-Kincaid) */
  readingLevel: z.number().min(1).max(20).optional(),
  /** Reading level assessment */
  readingLevelAssessment: z.enum(['appropriate', 'too-simple', 'too-complex']),
  /** Average sentence length */
  averageSentenceLength: z.number().nonnegative().optional(),
  /** Sentence length assessment */
  sentenceLengthAssessment: z.enum(['optimal', 'acceptable', 'too-long', 'too-short']),
  /** Use of jargon */
  jargonLevel: z.enum(['none', 'minimal', 'moderate', 'heavy']),
  /** Jargon examples found */
  jargonExamples: z.array(z.string()),
  /** Scannability assessment */
  scannability: z.object({
    hasBulletPoints: z.boolean(),
    hasNumberedLists: z.boolean(),
    hasSubheadings: z.boolean(),
    hasBoldText: z.boolean(),
    hasShortParagraphs: z.boolean(),
    score: z.enum(['excellent', 'good', 'acceptable', 'poor']),
  }),
  /** Issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type ReadabilityAnalysis = z.infer<typeof ReadabilityAnalysisSchema>;

/**
 * Content gap identification.
 */
export const ContentGapSchema = z.object({
  /** What's missing */
  gap: z.string(),
  /** Why it matters */
  importance: z.string(),
  /** Impact if not addressed */
  impact: ImpactLevelSchema,
  /** Suggested content to add */
  suggestion: z.string(),
  /** Where to add it */
  placement: z.string(),
});
export type ContentGap = z.infer<typeof ContentGapSchema>;

/**
 * Content gaps analysis.
 */
export const ContentGapsAnalysisSchema = z.object({
  /** Identified content gaps */
  gaps: z.array(ContentGapSchema),
  /** Critical missing elements */
  criticalMissing: z.array(z.string()),
  /** Content completeness score (0-100) */
  completenessScore: z.number().min(0).max(100),
});
export type ContentGapsAnalysis = z.infer<typeof ContentGapsAnalysisSchema>;

/**
 * Copy issue with priority.
 */
export const CopyIssuePrioritySchema = z.object({
  /** Issue rank */
  rank: z.number().int().min(1),
  /** Issue title */
  title: z.string(),
  /** Detailed description */
  description: z.string(),
  /** Which section it came from */
  section: z.string(),
  /** Severity */
  severity: SeveritySchema,
  /** Expected impact if fixed */
  impact: ImpactLevelSchema,
  /** Effort to fix */
  effort: EffortLevelSchema,
});
export type CopyIssuePriority = z.infer<typeof CopyIssuePrioritySchema>;

// =============================================================================
// Phase 1C: Page Copy Analysis - Main Output
// =============================================================================

/**
 * Phase 1C: Complete page copy analysis output.
 */
export const PageCopyAnalysisOutputSchema = z.object({
  /** Unique page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint analyzed */
  breakpoint: BreakpointSchema,
  /** Timestamp of analysis */
  timestamp: z.string().datetime(),

  /** Headline analysis */
  headlineAnalysis: z.object({
    /** Primary headline (H1) */
    primary: HeadlineAnalysisSchema.optional(),
    /** Supporting headlines (H2-H6) */
    supporting: z.array(HeadlineAnalysisSchema),
    /** Overall headline effectiveness */
    overallEffectiveness: EffectivenessLevelSchema,
  }),

  /** Value proposition analysis */
  valueProposition: ValuePropositionAnalysisSchema,

  /** CTA hierarchy analysis */
  ctaAnalysis: CTAHierarchyAnalysisSchema,

  /** Tone and voice analysis */
  toneVoice: ToneVoiceAnalysisSchema,

  /** Persuasion elements analysis */
  persuasion: PersuasionElementsAnalysisSchema,

  /** Readability analysis */
  readability: ReadabilityAnalysisSchema,

  /** Content gaps analysis */
  contentGaps: ContentGapsAnalysisSchema,

  /** Overall copy score (0-100) */
  copyScore: z.number().min(0).max(100),

  /** Top copy issues prioritized */
  topIssues: z.array(CopyIssuePrioritySchema),

  /** Quick wins (< 1 hour to fix) */
  quickWins: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type PageCopyAnalysisOutput = z.infer<typeof PageCopyAnalysisOutputSchema>;

// =============================================================================
// Phase 2C: Site Messaging Synthesis - Sub-Schemas
// =============================================================================

/**
 * Core message consistency across site.
 */
export const CoreMessageConsistencySchema = z.object({
  /** Detected core message/tagline */
  coreMessage: z.string().optional(),
  /** Is it present across all key pages? */
  consistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent', 'not-detected']),
  /** Pages where it appears */
  presentOnPages: z.array(z.string()),
  /** Pages where it's missing */
  missingFromPages: z.array(z.string()),
  /** Variations found */
  variations: z.array(z.object({
    page: z.string(),
    version: z.string(),
  })),
  /** Issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type CoreMessageConsistency = z.infer<typeof CoreMessageConsistencySchema>;

/**
 * Customer journey stage.
 */
export const JourneyStageSchema = z.enum(['awareness', 'interest', 'consideration', 'decision', 'action', 'retention']);
export type JourneyStage = z.infer<typeof JourneyStageSchema>;

/**
 * Story arc analysis.
 */
export const StoryArcAnalysisSchema = z.object({
  /** Does the site tell a coherent story? */
  hasNarrativeFlow: z.boolean(),
  /** Journey stages covered */
  stagesCovered: z.array(z.object({
    stage: JourneyStageSchema,
    pages: z.array(z.string()),
    effectiveness: EffectivenessLevelSchema,
    contentQuality: z.string(),
  })),
  /** Stages with weak or missing content */
  weakStages: z.array(z.object({
    stage: JourneyStageSchema,
    issue: z.string(),
    suggestion: z.string(),
  })),
  /** Overall story coherence score (0-100) */
  coherenceScore: z.number().min(0).max(100),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type StoryArcAnalysis = z.infer<typeof StoryArcAnalysisSchema>;

/**
 * Audience persona journey mapping.
 */
export const AudienceJourneySchema = z.object({
  /** Persona name/description */
  persona: z.string(),
  /** Likely entry pages */
  entryPages: z.array(z.string()),
  /** Ideal navigation path */
  idealPath: z.array(z.string()),
  /** Questions this persona would have */
  questions: z.array(z.string()),
  /** Which questions are answered? */
  questionsAnswered: z.array(z.object({
    question: z.string(),
    answeredOn: z.string(),
    quality: EffectivenessLevelSchema,
  })),
  /** Content gaps for this persona */
  contentGaps: z.array(z.string()),
  /** Friction points in journey */
  frictionPoints: z.array(z.string()),
});
export type AudienceJourney = z.infer<typeof AudienceJourneySchema>;

/**
 * Cross-page consistency analysis.
 */
export const CrossPageConsistencySchema = z.object({
  /** Tone consistency across site */
  toneConsistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Tone variations found */
  toneVariations: z.array(z.object({
    pages: z.array(z.string()),
    tones: z.array(ToneCategorySchema),
    issue: z.string(),
  })),
  /** Terminology consistency */
  terminologyConsistency: z.enum(['consistent', 'mostly-consistent', 'inconsistent']),
  /** Terminology conflicts */
  terminologyConflicts: z.array(z.object({
    term1: z.string(),
    term2: z.string(),
    usedOn: z.array(z.string()),
    recommendation: z.string(),
  })),
  /** Brand voice score (0-100) */
  brandVoiceScore: z.number().min(0).max(100),
  /** Issues */
  issues: z.array(z.string()),
  /** Suggestions */
  suggestions: z.array(z.string()),
});
export type CrossPageConsistency = z.infer<typeof CrossPageConsistencySchema>;

/**
 * Content completeness assessment.
 */
export const ContentCompletenessSchema = z.object({
  /** Essential content elements */
  elements: z.object({
    hasValueProposition: z.boolean(),
    hasFeatures: z.boolean(),
    hasBenefits: z.boolean(),
    hasPricing: z.boolean(),
    hasTestimonials: z.boolean(),
    hasCaseStudies: z.boolean(),
    hasFAQ: z.boolean(),
    hasAbout: z.boolean(),
    hasContact: z.boolean(),
    hasPrivacyPolicy: z.boolean(),
    hasTerms: z.boolean(),
  }),
  /** Critical missing content */
  criticallyMissing: z.array(z.string()),
  /** Recommended additions */
  recommended: z.array(z.object({
    content: z.string(),
    priority: PriorityLevelSchema,
    reason: z.string(),
  })),
  /** Completeness score (0-100) */
  completenessScore: z.number().min(0).max(100),
});
export type ContentCompleteness = z.infer<typeof ContentCompletenessSchema>;

/**
 * Sitemap recommendation.
 */
export const SitemapRecommendationSchema = z.object({
  /** Recommendation type */
  type: z.enum(['add-page', 'remove-page', 'merge-pages', 'split-page', 'restructure']),
  /** Description */
  description: z.string(),
  /** Affected pages */
  affectedPages: z.array(z.string()),
  /** New page details (if adding) */
  newPage: z.object({
    suggestedPath: z.string(),
    purpose: z.string(),
    keyContent: z.array(z.string()),
    outline: z.string(),
  }).optional(),
  /** Priority */
  priority: PriorityLevelSchema,
  /** Reason */
  reason: z.string(),
  /** Expected impact */
  impact: ImpactLevelSchema,
});
export type SitemapRecommendation = z.infer<typeof SitemapRecommendationSchema>;

// =============================================================================
// Phase 2C: Site Messaging Synthesis - Main Output
// =============================================================================

/**
 * Phase 2C: Complete site messaging synthesis output.
 */
export const SiteMessagingSynthesisOutputSchema = z.object({
  /** Timestamp of synthesis */
  timestamp: z.string().datetime(),
  /** Number of pages analyzed */
  pagesAnalyzed: z.number().int().positive(),
  /** Base URL */
  baseUrl: z.string(),

  /** Core message consistency */
  coreMessage: CoreMessageConsistencySchema,

  /** Story arc analysis */
  storyArc: StoryArcAnalysisSchema,

  /** Audience journey mappings */
  audienceJourneys: z.array(AudienceJourneySchema),

  /** Cross-page consistency */
  consistency: CrossPageConsistencySchema,

  /** Content completeness */
  contentCompleteness: ContentCompletenessSchema,

  /** Sitemap recommendations */
  sitemapRecommendations: z.array(SitemapRecommendationSchema),

  /** Overall messaging score (0-100) */
  messagingScore: z.number().min(0).max(100),

  /** Top strategic gaps */
  topGaps: z.array(z.object({
    gap: z.string(),
    impact: ImpactLevelSchema,
    suggestion: z.string(),
  })),

  /** Strategic recommendations */
  strategicRecommendations: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type SiteMessagingSynthesisOutput = z.infer<typeof SiteMessagingSynthesisOutputSchema>;

// =============================================================================
// Phase 3C: Copy Recommendations - Sub-Schemas
// =============================================================================

/**
 * Headline rewrite recommendation.
 */
export const HeadlineRewriteSchema = z.object({
  /** Current headline */
  current: z.string(),
  /** Proposed headline */
  proposed: z.string(),
  /** Rationale for change */
  rationale: z.string(),
  /** Expected impact */
  impact: ImpactLevelSchema,
  /** Effort required */
  effort: EffortLevelSchema,
  /** A/B test worthy? */
  abTestWorthy: z.boolean(),
});
export type HeadlineRewrite = z.infer<typeof HeadlineRewriteSchema>;

/**
 * CTA rewrite recommendation.
 */
export const CTARewriteSchema = z.object({
  /** Current CTA text */
  current: z.string(),
  /** Proposed CTA text */
  proposed: z.string(),
  /** Placement recommendation */
  placement: z.enum(['keep', 'move-up', 'move-down', 'add-secondary', 'remove']),
  /** Rationale */
  rationale: z.string(),
  /** Expected impact */
  impact: ImpactLevelSchema,
});
export type CTARewrite = z.infer<typeof CTARewriteSchema>;

/**
 * Content addition recommendation.
 */
export const ContentAdditionSchema = z.object({
  /** Section to add to */
  section: z.string(),
  /** Type of content */
  contentType: z.enum([
    'headline',
    'subheadline',
    'value-prop',
    'benefit',
    'feature',
    'social-proof',
    'testimonial',
    'statistic',
    'faq-item',
    'objection-handler',
    'cta',
    'microcopy',
    'disclaimer',
  ]),
  /** Suggested content */
  suggestedContent: z.string(),
  /** Placement description */
  placement: z.string(),
  /** Priority */
  priority: PriorityLevelSchema,
  /** Rationale */
  rationale: z.string(),
  /** Expected impact */
  impact: ImpactLevelSchema,
});
export type ContentAddition = z.infer<typeof ContentAdditionSchema>;

/**
 * Content removal recommendation.
 */
export const ContentRemovalSchema = z.object({
  /** Content to remove */
  content: z.string(),
  /** Location */
  location: z.string(),
  /** Reason */
  reason: z.enum(['redundant', 'off-message', 'confusing', 'outdated', 'distracting', 'harmful']),
  /** Detailed rationale */
  rationale: z.string(),
});
export type ContentRemoval = z.infer<typeof ContentRemovalSchema>;

/**
 * Structural change recommendation.
 */
export const StructuralChangeSchema = z.object({
  /** Type of change */
  changeType: z.enum(['reorder', 'split-section', 'merge-sections', 'remove-section', 'add-section']),
  /** Description */
  description: z.string(),
  /** Current structure */
  currentStructure: z.string(),
  /** Proposed structure */
  proposedStructure: z.string(),
  /** Rationale */
  rationale: z.string(),
  /** Priority */
  priority: PriorityLevelSchema,
  /** Expected impact */
  impact: ImpactLevelSchema,
});
export type StructuralChange = z.infer<typeof StructuralChangeSchema>;

// =============================================================================
// Phase 3C: Copy Recommendations - Main Output
// =============================================================================

/**
 * Phase 3C: Complete page copy recommendations output.
 */
export const PageCopyRecommendationsOutputSchema = z.object({
  /** Page identifier */
  pageId: z.string(),
  /** Page URL */
  url: z.string(),
  /** Breakpoint */
  breakpoint: BreakpointSchema,
  /** Timestamp */
  timestamp: z.string().datetime(),

  /** Current copy score */
  currentScore: z.number().min(0).max(100),
  /** Projected score after changes */
  projectedScore: z.number().min(0).max(100),

  /** Headline recommendations */
  headlineRewrites: z.array(HeadlineRewriteSchema),

  /** CTA recommendations */
  ctaRewrites: z.array(CTARewriteSchema),

  /** Content additions */
  contentAdditions: z.array(ContentAdditionSchema),

  /** Content removals */
  contentRemovals: z.array(ContentRemovalSchema),

  /** Structural changes */
  structuralChanges: z.array(StructuralChangeSchema),

  /** Prioritized task list */
  prioritizedTasks: z.array(z.object({
    rank: z.number().int().min(1),
    task: z.string(),
    type: z.enum(['headline', 'cta', 'addition', 'removal', 'structural']),
    priority: PriorityLevelSchema,
    effort: EffortLevelSchema,
    impact: ImpactLevelSchema,
  })),

  /** Quick wins */
  quickWins: z.array(z.string()),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type PageCopyRecommendationsOutput = z.infer<typeof PageCopyRecommendationsOutputSchema>;

// =============================================================================
// Phase 4C: Copywriting Proposal - Sub-Schemas
// =============================================================================

/**
 * Proposed messaging framework.
 */
export const MessagingFrameworkSchema = z.object({
  /** Proposed tagline */
  tagline: z.string(),
  /** Proposed value proposition */
  valueProposition: z.string(),
  /** Key benefits (3-5) */
  keyBenefits: z.array(z.string()),
  /** Proof points */
  proofPoints: z.array(z.string()),
  /** Brand voice guide */
  brandVoice: z.object({
    /** Tone description */
    tone: z.string(),
    /** Personality traits */
    personality: z.array(z.string()),
    /** Words/phrases to use */
    doSay: z.array(z.string()),
    /** Words/phrases to avoid */
    dontSay: z.array(z.string()),
    /** Example sentences in brand voice */
    examples: z.array(z.string()),
  }),
});
export type MessagingFramework = z.infer<typeof MessagingFrameworkSchema>;

/**
 * Page-level change summary.
 */
export const PageChangeSummarySchema = z.object({
  /** Page URL */
  page: z.string(),
  /** Page type */
  pageType: z.string(),
  /** Current score */
  currentScore: z.number().min(0).max(100),
  /** Projected score */
  projectedScore: z.number().min(0).max(100),
  /** Score improvement */
  improvement: z.number(),
  /** Number of changes */
  changeCount: z.number().int().nonnegative(),
  /** Priority changes */
  priorityChanges: z.array(z.object({
    element: z.string(),
    current: z.string(),
    proposed: z.string(),
    priority: PriorityLevelSchema,
  })),
});
export type PageChangeSummary = z.infer<typeof PageChangeSummarySchema>;

/**
 * New page proposal.
 */
export const NewPageProposalSchema = z.object({
  /** Suggested URL path */
  path: z.string(),
  /** Page title */
  title: z.string(),
  /** Purpose/goal */
  purpose: z.string(),
  /** Target audience */
  targetAudience: z.string(),
  /** Key content sections */
  keyContent: z.array(z.string()),
  /** Content outline */
  outline: z.string(),
  /** Priority */
  priority: PriorityLevelSchema,
  /** Rationale */
  rationale: z.string(),
  /** Estimated effort */
  effort: EffortLevelSchema,
});
export type NewPageProposal = z.infer<typeof NewPageProposalSchema>;

/**
 * Implementation phase.
 */
export const ImplementationPhaseSchema = z.object({
  /** Phase name */
  name: z.string(),
  /** Phase number */
  phase: z.number().int().min(1),
  /** Estimated duration */
  duration: z.string(),
  /** Tasks in this phase */
  tasks: z.array(z.object({
    task: z.string(),
    page: z.string(),
    type: z.string(),
    effort: EffortLevelSchema,
    impact: ImpactLevelSchema,
    priority: PriorityLevelSchema,
  })),
  /** Success metrics */
  successMetrics: z.array(z.string()),
});
export type ImplementationPhase = z.infer<typeof ImplementationPhaseSchema>;

// =============================================================================
// Phase 4C: Copywriting Proposal - Main Output
// =============================================================================

/**
 * Phase 4C: Complete copywriting proposal output.
 */
export const CopywritingProposalOutputSchema = z.object({
  /** Timestamp */
  timestamp: z.string().datetime(),

  /** Executive summary */
  executiveSummary: z.string(),

  /** Current state scores */
  currentState: z.object({
    overallMessagingScore: z.number().min(0).max(100),
    pageScores: z.array(z.object({
      page: z.string(),
      score: z.number().min(0).max(100),
    })),
    topIssues: z.array(z.string()),
  }),

  /** Projected state after implementation */
  projectedState: z.object({
    overallMessagingScore: z.number().min(0).max(100),
    pageScores: z.array(z.object({
      page: z.string(),
      score: z.number().min(0).max(100),
    })),
    keyImprovements: z.array(z.string()),
  }),

  /** Proposed messaging framework */
  messagingFramework: MessagingFrameworkSchema,

  /** Page-by-page summaries */
  pageSummaries: z.array(PageChangeSummarySchema),

  /** New pages proposed */
  newPagesProposed: z.array(NewPageProposalSchema),

  /** Pages recommended for removal/merge */
  pagesToRemove: z.array(z.object({
    page: z.string(),
    reason: z.string(),
    alternative: z.string().optional(),
  })),

  /** Implementation phases */
  implementationPhases: z.array(ImplementationPhaseSchema),

  /** Total effort estimate */
  totalEffort: z.object({
    days: z.number().nonnegative(),
    phases: z.number().int().positive(),
    tasks: z.number().int().nonnegative(),
  }),

  /** Risk factors */
  risks: z.array(z.object({
    risk: z.string(),
    mitigation: z.string(),
    severity: SeveritySchema,
  })),

  /** Success metrics */
  successMetrics: z.array(z.object({
    metric: z.string(),
    baseline: z.string(),
    target: z.string(),
    measurementMethod: z.string(),
  })),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type CopywritingProposalOutput = z.infer<typeof CopywritingProposalOutputSchema>;

// =============================================================================
// Copy Analysis Track Configuration
// =============================================================================

/**
 * Configuration for the copy analysis track.
 */
export const CopyAnalysisConfigSchema = z.object({
  /** Enable copy analysis track */
  enabled: z.boolean().default(true),
  /** Concurrent page copy analyses */
  parallelPageAnalyses: z.number().int().min(1).max(10).default(3),
  /** Phases to skip */
  skipPhases: z.array(z.enum([
    'page-copy',
    'site-messaging',
    'copy-recommendations',
    'copywriting-proposal',
  ])).optional(),
  /** Analysis depth */
  analysisDepth: z.enum(['quick', 'standard', 'comprehensive']).default('standard'),
});
export type CopyAnalysisConfig = z.infer<typeof CopyAnalysisConfigSchema>;

// =============================================================================
// Copy Analysis Track Result (Aggregated)
// =============================================================================

/**
 * Complete result from copy analysis track.
 */
export const CopyAnalysisTrackResultSchema = z.object({
  /** Run identifier */
  runId: z.string(),
  /** Start timestamp */
  startedAt: z.string().datetime(),
  /** Completion timestamp */
  completedAt: z.string().datetime(),
  /** Total duration in milliseconds */
  totalDurationMs: z.number().nonnegative(),

  /** Phase 1C: All page copy analyses */
  pageCopyAnalyses: z.array(PageCopyAnalysisOutputSchema),

  /** Phase 2C: Site messaging synthesis */
  siteMessagingSynthesis: SiteMessagingSynthesisOutputSchema,

  /** Phase 3C: All page copy recommendations */
  pageCopyRecommendations: z.array(PageCopyRecommendationsOutputSchema),

  /** Phase 4C: Final copywriting proposal */
  copywritingProposal: CopywritingProposalOutputSchema,

  /** Overall copy score (0-100) */
  overallCopyScore: z.number().min(0).max(100),

  /** Output directory */
  outputDir: z.string(),
});
export type CopyAnalysisTrackResult = z.infer<typeof CopyAnalysisTrackResultSchema>;
