/**
 * Tests for DesignForge Copywriting Analysis Types
 *
 * Validates that all copywriting analysis schemas work correctly
 * and properly accept/reject data across all phases.
 */

import { describe, it, expect } from 'vitest';
import {
  // Shared enums
  ClarityLevelSchema,
  EffectivenessLevelSchema,
  VisibilityLevelSchema,
  ToneCategorySchema,
  ImpactLevelSchema,
  EffortLevelSchema,
  PriorityLevelSchema,
  // Phase 1C sub-schemas
  HeadlineAnalysisSchema,
  ValuePropositionAnalysisSchema,
  CTAItemAnalysisSchema,
  CTAHierarchyAnalysisSchema,
  ToneVoiceAnalysisSchema,
  SocialProofItemSchema,
  SocialProofAnalysisSchema,
  ObjectionHandlerSchema,
  PersuasionElementsAnalysisSchema,
  ReadabilityAnalysisSchema,
  ContentGapsAnalysisSchema,
  CopyIssuePrioritySchema,
  PageCopyAnalysisOutputSchema,
  // Phase 2C sub-schemas
  CoreMessageConsistencySchema,
  StoryArcAnalysisSchema,
  AudienceJourneySchema,
  CrossPageConsistencySchema,
  ContentCompletenessSchema,
  SitemapRecommendationSchema,
  SiteMessagingSynthesisOutputSchema,
  // Phase 3C sub-schemas
  HeadlineRewriteSchema,
  CTARewriteSchema,
  ContentAdditionSchema,
  ContentRemovalSchema,
  StructuralChangeSchema,
  PageCopyRecommendationsOutputSchema,
  // Phase 4C sub-schemas
  MessagingFrameworkSchema,
  PageChangeSummarySchema,
  NewPageProposalSchema,
  ImplementationPhaseSchema,
  CopywritingProposalOutputSchema,
} from '../../lib/types/copywriting';

// =============================================================================
// Shared Enum Tests
// =============================================================================

describe('Copywriting Shared Enums', () => {
  describe('ClarityLevelSchema', () => {
    it('accepts valid clarity levels', () => {
      expect(ClarityLevelSchema.safeParse('clear').success).toBe(true);
      expect(ClarityLevelSchema.safeParse('somewhat-clear').success).toBe(true);
      expect(ClarityLevelSchema.safeParse('unclear').success).toBe(true);
    });

    it('rejects invalid clarity level', () => {
      expect(ClarityLevelSchema.safeParse('very-clear').success).toBe(false);
    });
  });

  describe('ToneCategorySchema', () => {
    it('accepts all valid tone categories', () => {
      const validTones = ['formal', 'conversational', 'technical', 'playful', 'authoritative', 'empathetic', 'urgent', 'neutral'];
      for (const tone of validTones) {
        expect(ToneCategorySchema.safeParse(tone).success).toBe(true);
      }
    });

    it('rejects invalid tone', () => {
      expect(ToneCategorySchema.safeParse('friendly').success).toBe(false);
    });
  });

  describe('PriorityLevelSchema', () => {
    it('accepts P0-P3', () => {
      expect(PriorityLevelSchema.safeParse('P0').success).toBe(true);
      expect(PriorityLevelSchema.safeParse('P1').success).toBe(true);
      expect(PriorityLevelSchema.safeParse('P2').success).toBe(true);
      expect(PriorityLevelSchema.safeParse('P3').success).toBe(true);
    });

    it('rejects invalid priority', () => {
      expect(PriorityLevelSchema.safeParse('P4').success).toBe(false);
      expect(PriorityLevelSchema.safeParse('high').success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 1C: Page Copy Analysis Tests
// =============================================================================

describe('Phase 1C: Page Copy Analysis Types', () => {
  describe('HeadlineAnalysisSchema', () => {
    it('accepts valid headline analysis', () => {
      const result = HeadlineAnalysisSchema.safeParse({
        text: 'Cut Meeting Time in Half',
        level: 1,
        clarity: 'clear',
        benefitFocus: 'strong',
        emotionalResonance: 'moderate',
        urgencyPresent: false,
        specificity: 'specific',
        characterCount: 24,
        issues: [],
        suggestions: ['Consider adding a number for more specificity'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid heading level', () => {
      const result = HeadlineAnalysisSchema.safeParse({
        text: 'Test',
        level: 7,
        clarity: 'clear',
        benefitFocus: 'strong',
        emotionalResonance: 'moderate',
        urgencyPresent: false,
        specificity: 'specific',
        characterCount: 4,
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });

    it('rejects negative character count', () => {
      const result = HeadlineAnalysisSchema.safeParse({
        text: 'Test',
        level: 1,
        clarity: 'clear',
        benefitFocus: 'strong',
        emotionalResonance: 'moderate',
        urgencyPresent: false,
        specificity: 'specific',
        characterCount: -1,
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('ValuePropositionAnalysisSchema', () => {
    it('accepts valid value proposition', () => {
      const result = ValuePropositionAnalysisSchema.safeParse({
        detected: true,
        statement: 'We help teams save 10 hours per week with automated workflows',
        clarity: 'clear',
        uniqueness: 'differentiated',
        placement: 'above-fold',
        painPointAddressed: true,
        outcomePromised: true,
        issues: [],
        suggestions: ['Make the time savings more prominent'],
      });
      expect(result.success).toBe(true);
    });

    it('accepts undetected value proposition', () => {
      const result = ValuePropositionAnalysisSchema.safeParse({
        detected: false,
        clarity: 'unclear',
        uniqueness: 'generic',
        placement: 'not-found',
        painPointAddressed: false,
        outcomePromised: false,
        issues: ['No clear value proposition found'],
        suggestions: ['Add a value proposition above the fold'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('CTAItemAnalysisSchema', () => {
    it('accepts valid CTA analysis', () => {
      const result = CTAItemAnalysisSchema.safeParse({
        text: 'Start Your Free Trial',
        type: 'primary',
        visibility: 'prominent',
        clarity: 'clear',
        actionVerb: 'Start',
        actionVerbStrength: 'strong',
        benefitIncluded: true,
        benefitStatement: 'Free Trial',
        urgencyPresent: false,
        urgencyWords: [],
        destinationClarity: 'clear',
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid CTA type', () => {
      const result = CTAItemAnalysisSchema.safeParse({
        text: 'Click Here',
        type: 'main',
        visibility: 'visible',
        clarity: 'unclear',
        actionVerbStrength: 'weak',
        benefitIncluded: false,
        urgencyPresent: false,
        urgencyWords: [],
        destinationClarity: 'unclear',
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('ToneVoiceAnalysisSchema', () => {
    it('accepts valid tone analysis', () => {
      const result = ToneVoiceAnalysisSchema.safeParse({
        primaryTone: 'professional' as 'formal',
        secondaryTones: ['empathetic'],
        consistency: 'consistent',
        audienceMatch: 'appropriate',
        formalityLevel: 7,
        toneSamples: [
          { text: 'We understand your challenges', tone: 'empathetic' },
        ],
        issues: [],
        suggestions: [],
      });
      // Note: 'professional' is not valid, should use 'formal'
      expect(result.success).toBe(false);
    });

    it('accepts valid tone with formal', () => {
      const result = ToneVoiceAnalysisSchema.safeParse({
        primaryTone: 'formal',
        secondaryTones: ['empathetic'],
        consistency: 'consistent',
        audienceMatch: 'appropriate',
        formalityLevel: 7,
        toneSamples: [
          { text: 'We understand your challenges', tone: 'empathetic' },
        ],
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(true);
    });

    it('rejects formality level out of range', () => {
      const result = ToneVoiceAnalysisSchema.safeParse({
        primaryTone: 'formal',
        secondaryTones: [],
        consistency: 'consistent',
        audienceMatch: 'appropriate',
        formalityLevel: 15,
        toneSamples: [],
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('SocialProofItemSchema', () => {
    it('accepts valid testimonial', () => {
      const result = SocialProofItemSchema.safeParse({
        type: 'testimonial',
        content: 'This product changed our workflow completely!',
        placement: 'Mid-page, after features section',
        specificity: 'specific',
        hasAttribution: true,
        credibility: 'effective',
        relevance: 'strong',
      });
      expect(result.success).toBe(true);
    });

    it('accepts valid statistic', () => {
      const result = SocialProofItemSchema.safeParse({
        type: 'statistic',
        content: '50,000+ teams use our platform',
        placement: 'Hero section',
        specificity: 'specific',
        hasAttribution: false,
        credibility: 'moderate',
        relevance: 'strong',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('ReadabilityAnalysisSchema', () => {
    it('accepts valid readability analysis', () => {
      const result = ReadabilityAnalysisSchema.safeParse({
        fleschKincaidGrade: 8.5,
        avgSentenceLength: 15,
        avgWordLength: 5.2,
        passiveVoicePercentage: 10,
        jargonTerms: ['API', 'webhook'],
        complexSentences: ['The integration, which requires both authentication and authorization, enables seamless data flow.'],
        readabilityVerdict: 'good',
        issues: ['Some technical jargon may confuse non-technical readers'],
        suggestions: ['Add a glossary or tooltips for technical terms'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects negative grade level', () => {
      const result = ReadabilityAnalysisSchema.safeParse({
        fleschKincaidGrade: -2,
        avgSentenceLength: 10,
        avgWordLength: 4,
        passiveVoicePercentage: 5,
        jargonTerms: [],
        complexSentences: [],
        readabilityVerdict: 'excellent',
        issues: [],
        suggestions: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('PageCopyAnalysisOutputSchema', () => {
    const validPageCopyAnalysis = {
      pageId: 'home-desktop',
      url: 'https://example.com/',
      breakpoint: 'desktop' as const,
      timestamp: '2025-01-10T12:00:00Z',
      headlineAnalysis: {
        primary: {
          text: 'Build Better Products Faster',
          level: 1,
          clarity: 'clear' as const,
          benefitFocus: 'strong' as const,
          emotionalResonance: 'moderate' as const,
          urgencyPresent: false,
          specificity: 'somewhat-specific' as const,
          characterCount: 27,
          issues: [],
          suggestions: [],
        },
        supporting: [
          {
            text: 'Features',
            level: 2,
            clarity: 'clear' as const,
            benefitFocus: 'weak' as const,
            emotionalResonance: 'weak' as const,
            urgencyPresent: false,
            specificity: 'generic' as const,
            characterCount: 8,
            issues: ['Generic heading'],
            suggestions: ['Make it benefit-focused'],
          },
        ],
        overallEffectiveness: 'moderate' as const,
      },
      valueProposition: {
        detected: true,
        statement: 'Ship products 2x faster',
        clarity: 'clear' as const,
        uniqueness: 'differentiated' as const,
        placement: 'above-fold' as const,
        painPointAddressed: true,
        outcomePromised: true,
        issues: [],
        suggestions: [],
      },
      ctaAnalysis: {
        ctas: [
          {
            text: 'Get Started Free',
            type: 'primary' as const,
            visibility: 'prominent' as const,
            clarity: 'clear' as const,
            actionVerb: 'Get',
            actionVerbStrength: 'moderate' as const,
            benefitIncluded: true,
            benefitStatement: 'Free',
            urgencyPresent: false,
            urgencyWords: [],
            destinationClarity: 'clear' as const,
            issues: [],
            suggestions: [],
          },
        ],
        hasClearPrimary: true,
        primaryIndex: 0,
        hierarchyClarity: 'clear' as const,
        competingCtaCount: 0,
        effectivenessScore: 85,
        issues: [],
        suggestions: [],
      },
      toneVoice: {
        primaryTone: 'conversational' as const,
        secondaryTones: ['authoritative' as const],
        consistency: 'consistent' as const,
        audienceMatch: 'appropriate' as const,
        formalityLevel: 5,
        toneSamples: [],
        issues: [],
        suggestions: [],
      },
      persuasion: {
        socialProof: {
          items: [],
          sufficiency: 'insufficient' as const,
          placementQuality: 'weak' as const,
          diversity: 'none' as const,
          issues: ['No social proof found'],
          suggestions: ['Add testimonials'],
        },
        objectionHandlers: [],
        benefitStatements: ['Ship 2x faster'],
        featureStatements: ['Integrated CI/CD'],
        benefitToFeatureRatio: 1,
        emotionalTriggers: [],
        logicalArguments: [],
        scarcityElements: [],
        authorityMarkers: [],
        issues: ['Lacks social proof'],
        suggestions: ['Add customer testimonials'],
      },
      readability: {
        fleschKincaidGrade: 8,
        avgSentenceLength: 12,
        avgWordLength: 5,
        passiveVoicePercentage: 5,
        jargonTerms: [],
        complexSentences: [],
        readabilityVerdict: 'excellent' as const,
        issues: [],
        suggestions: [],
      },
      contentGaps: {
        missingElements: ['Social proof', 'Customer testimonials'],
        underutilizedAreas: ['Footer could have value proposition recap'],
        competitorAdvantages: [],
        audienceQuestions: ['How much does it cost?', 'Is there a free tier?'],
        issues: [],
        suggestions: ['Add pricing information above the fold'],
      },
      copyScore: 72,
      topIssues: [
        {
          issue: 'Missing social proof',
          severity: 'high' as const,
          impact: 'Reduces trust for new visitors',
          suggestedFix: 'Add 2-3 customer testimonials',
        },
      ],
      quickWins: ['Add social proof section', 'Make pricing visible'],
    };

    it('accepts valid page copy analysis', () => {
      const result = PageCopyAnalysisOutputSchema.safeParse(validPageCopyAnalysis);
      expect(result.success).toBe(true);
    });

    it('rejects copy score over 100', () => {
      const result = PageCopyAnalysisOutputSchema.safeParse({
        ...validPageCopyAnalysis,
        copyScore: 150,
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid timestamp', () => {
      const result = PageCopyAnalysisOutputSchema.safeParse({
        ...validPageCopyAnalysis,
        timestamp: 'Jan 10, 2025',
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 2C: Site Messaging Synthesis Tests
// =============================================================================

describe('Phase 2C: Site Messaging Synthesis Types', () => {
  describe('CoreMessageConsistencySchema', () => {
    it('accepts valid core message consistency', () => {
      const result = CoreMessageConsistencySchema.safeParse({
        coreMessage: 'Build better products faster',
        consistency: 'mostly-consistent',
        presentOnPages: ['/', '/features', '/pricing'],
        missingFromPages: ['/about'],
        variations: [
          { page: '/about', variation: 'Create amazing products' },
        ],
        issues: ['About page uses different wording'],
        suggestions: ['Align about page messaging with core value prop'],
      });
      expect(result.success).toBe(true);
    });

    it('accepts when no core message detected', () => {
      const result = CoreMessageConsistencySchema.safeParse({
        consistency: 'not-detected',
        presentOnPages: [],
        missingFromPages: ['/', '/features', '/pricing'],
        variations: [],
        issues: ['No consistent core message found across pages'],
        suggestions: ['Define a clear value proposition'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('AudienceJourneySchema', () => {
    it('accepts valid audience journey', () => {
      const result = AudienceJourneySchema.safeParse({
        audienceSegment: 'Enterprise decision-makers',
        entryPoint: '/',
        journeySteps: [
          { page: '/', action: 'Read hero, click Learn More' },
          { page: '/features', action: 'Review enterprise features' },
          { page: '/pricing', action: 'Check enterprise pricing' },
          { page: '/contact', action: 'Submit contact form' },
        ],
        messagingGaps: ['Enterprise benefits not prominent on homepage'],
        conversionBlockers: ['Pricing requires contacting sales'],
        suggestions: ['Add enterprise-specific landing page'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('ContentCompletenessSchema', () => {
    it('accepts valid content completeness', () => {
      const result = ContentCompletenessSchema.safeParse({
        hasAboutPage: true,
        hasPricingPage: true,
        hasContactPage: true,
        hasFaqPage: false,
        hasPrivacyPage: true,
        hasTermsPage: true,
        hasBlogOrResources: true,
        hasCaseStudies: false,
        hasTestimonialsPage: false,
        missingCriticalPages: ['FAQ page', 'Case studies'],
        missingContent: ['Customer success stories'],
        suggestions: ['Add FAQ to reduce support burden', 'Create case study section'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('SiteMessagingSynthesisOutputSchema', () => {
    const validSiteMessaging = {
      timestamp: '2025-01-10T12:00:00Z',
      pagesAnalyzed: 5,
      baseUrl: 'https://example.com',
      coreMessage: {
        coreMessage: 'Build better products faster',
        consistency: 'mostly-consistent' as const,
        presentOnPages: ['/', '/features'],
        missingFromPages: ['/about'],
        variations: [],
        issues: [],
        suggestions: [],
      },
      storyArc: {
        hasCoherentNarrative: true,
        narrativeSummary: 'Product helps teams ship faster',
        strengthsInStory: ['Clear problem statement'],
        gapsInStory: ['Missing customer success stories'],
        pageFlow: [
          { page: '/', role: 'Introduction' as const, contributes: true },
        ],
        suggestions: [],
      },
      audienceJourneys: [
        {
          audienceSegment: 'Developers',
          entryPoint: '/',
          journeySteps: [{ page: '/', action: 'Read hero' }],
          messagingGaps: [],
          conversionBlockers: [],
          suggestions: [],
        },
      ],
      consistency: {
        toneConsistency: 'consistent' as const,
        toneVariations: [],
        terminologyConsistency: 'consistent' as const,
        terminologyConflicts: [],
        brandVoiceScore: 85,
        issues: [],
        suggestions: [],
      },
      contentCompleteness: {
        hasAboutPage: true,
        hasPricingPage: true,
        hasContactPage: true,
        hasFaqPage: false,
        hasPrivacyPage: true,
        hasTermsPage: true,
        hasBlogOrResources: false,
        hasCaseStudies: false,
        hasTestimonialsPage: false,
        missingCriticalPages: ['FAQ'],
        missingContent: ['Blog'],
        suggestions: ['Add FAQ page'],
      },
      sitemapRecommendations: [],
      messagingScore: 78,
      topGaps: [
        { gap: 'Missing FAQ page', impact: 'medium' as const, suggestion: 'Add FAQ' },
      ],
      strategicRecommendations: ['Add FAQ page', 'Create blog for SEO'],
    };

    it('accepts valid site messaging synthesis', () => {
      const result = SiteMessagingSynthesisOutputSchema.safeParse(validSiteMessaging);
      expect(result.success).toBe(true);
    });

    it('rejects zero pages analyzed', () => {
      const result = SiteMessagingSynthesisOutputSchema.safeParse({
        ...validSiteMessaging,
        pagesAnalyzed: 0,
      });
      expect(result.success).toBe(false);
    });

    it('rejects messaging score over 100', () => {
      const result = SiteMessagingSynthesisOutputSchema.safeParse({
        ...validSiteMessaging,
        messagingScore: 120,
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 3C: Copy Recommendations Tests
// =============================================================================

describe('Phase 3C: Copy Recommendations Types', () => {
  describe('HeadlineRewriteSchema', () => {
    it('accepts valid headline rewrite', () => {
      const result = HeadlineRewriteSchema.safeParse({
        current: 'Welcome to Our Platform',
        proposed: 'Cut Meeting Time in Half, Starting Today',
        rationale: 'Current headline is generic; proposed is benefit-focused with specificity',
        impact: 'high',
        effort: 'quick-win',
        abTestWorthy: true,
      });
      expect(result.success).toBe(true);
    });
  });

  describe('CTARewriteSchema', () => {
    it('accepts valid CTA rewrite', () => {
      const result = CTARewriteSchema.safeParse({
        current: 'Submit',
        proposed: 'Get Your Free Report',
        placement: 'keep',
        rationale: 'Generic submit should be benefit-focused',
        impact: 'high',
      });
      expect(result.success).toBe(true);
    });

    it('accepts CTA with placement change', () => {
      const result = CTARewriteSchema.safeParse({
        current: 'Learn More',
        proposed: 'See How It Works',
        placement: 'move-up',
        rationale: 'CTA is buried, should be more prominent',
        impact: 'medium',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('ContentAdditionSchema', () => {
    it('accepts valid content addition', () => {
      const result = ContentAdditionSchema.safeParse({
        type: 'social-proof',
        location: 'Below hero section',
        content: 'Add customer testimonial carousel with 3 quotes',
        rationale: 'Missing social proof reduces trust',
        priority: 'P1',
        effort: 'moderate',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('PageCopyRecommendationsOutputSchema', () => {
    const validRecommendations = {
      pageId: 'home-desktop',
      url: 'https://example.com/',
      breakpoint: 'desktop' as const,
      timestamp: '2025-01-10T12:00:00Z',
      currentScore: 65,
      projectedScore: 82,
      headlineRewrites: [
        {
          current: 'Welcome',
          proposed: 'Save 10 Hours Every Week',
          rationale: 'Benefit-focused',
          impact: 'high' as const,
          effort: 'quick-win' as const,
          abTestWorthy: true,
        },
      ],
      ctaRewrites: [
        {
          current: 'Submit',
          proposed: 'Start Free Trial',
          placement: 'keep' as const,
          rationale: 'More action-oriented',
          impact: 'high' as const,
        },
      ],
      contentAdditions: [],
      contentRemovals: [],
      structuralChanges: [],
      prioritizedTasks: [
        {
          rank: 1,
          task: 'Rewrite homepage headline',
          type: 'headline' as const,
          priority: 'P0' as const,
          effort: 'quick-win' as const,
          impact: 'high' as const,
        },
      ],
      quickWins: ['Rewrite headline', 'Update CTA text'],
    };

    it('accepts valid recommendations', () => {
      const result = PageCopyRecommendationsOutputSchema.safeParse(validRecommendations);
      expect(result.success).toBe(true);
    });

    it('rejects projected score over 100', () => {
      const result = PageCopyRecommendationsOutputSchema.safeParse({
        ...validRecommendations,
        projectedScore: 150,
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Phase 4C: Copywriting Proposal Tests
// =============================================================================

describe('Phase 4C: Copywriting Proposal Types', () => {
  describe('MessagingFrameworkSchema', () => {
    it('accepts valid brand voice within messaging framework', () => {
      const result = MessagingFrameworkSchema.safeParse({
        tagline: 'Your success, simplified.',
        valueProposition: 'We help teams achieve more.',
        keyBenefits: ['Save time'],
        proofPoints: ['10,000+ users'],
        brandVoice: {
          tone: 'Professional yet approachable, confident but not arrogant',
          personality: ['Helpful', 'Expert', 'Friendly', 'Clear'],
          doSay: ['Achieve', 'Streamline', 'Empower', 'Transform'],
          dontSay: ['Synergy', 'Revolutionary', 'Best-in-class', 'Leverage'],
          examples: [
            'Let\'s get you set up in under 5 minutes.',
            'Your team deserves tools that work as hard as they do.',
          ],
        },
      });
      expect(result.success).toBe(true);
    });

    it('accepts messaging framework without brand voice', () => {
      const result = MessagingFrameworkSchema.safeParse({
        tagline: 'Your success, simplified.',
        valueProposition: 'We help teams achieve more.',
        keyBenefits: ['Save time'],
        proofPoints: ['10,000+ users'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('MessagingFrameworkSchema full', () => {
    it('accepts valid messaging framework', () => {
      const result = MessagingFrameworkSchema.safeParse({
        tagline: 'Your success, simplified.',
        valueProposition: 'We help teams achieve 10x productivity through automation.',
        keyBenefits: ['Save 10 hours/week', 'Reduce errors by 90%', 'Ship faster'],
        proofPoints: ['Trusted by 10,000+ teams', '4.9/5 rating on G2'],
        brandVoice: {
          tone: 'Professional and friendly',
          personality: ['Helpful', 'Expert'],
          doSay: ['Achieve', 'Transform'],
          dontSay: ['Synergy', 'Leverage'],
          examples: ['Get started in minutes.'],
        },
      });
      expect(result.success).toBe(true);
    });
  });

  describe('ImplementationPhaseSchema', () => {
    it('accepts valid implementation phase', () => {
      const result = ImplementationPhaseSchema.safeParse({
        name: 'Quick Wins',
        phase: 1,
        duration: '1 week',
        tasks: [
          {
            task: 'Rewrite homepage headline',
            page: '/',
            type: 'headline',
            effort: 'quick-win',
            impact: 'high',
            priority: 'P0',
          },
        ],
        successMetrics: ['Homepage copy score > 75', 'All P0 tasks complete'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects phase number below 1', () => {
      const result = ImplementationPhaseSchema.safeParse({
        name: 'Phase Zero',
        phase: 0,
        duration: '1 day',
        tasks: [],
        successMetrics: [],
      });
      expect(result.success).toBe(false);
    });
  });

  describe('CopywritingProposalOutputSchema', () => {
    const validProposal = {
      timestamp: '2025-01-10T12:00:00Z',
      executiveSummary: 'The website has good structure but weak copy. Implementing these recommendations will improve conversion.',
      currentState: {
        overallMessagingScore: 62,
        pageScores: [
          { page: '/', score: 65 },
          { page: '/about', score: 58 },
        ],
        topIssues: ['Weak value proposition', 'Missing social proof'],
      },
      projectedState: {
        overallMessagingScore: 82,
        pageScores: [
          { page: '/', score: 85 },
          { page: '/about', score: 78 },
        ],
        keyImprovements: ['Clear value proposition', 'Added testimonials'],
      },
      messagingFramework: {
        tagline: 'Your success, simplified.',
        valueProposition: 'We help teams save time.',
        keyBenefits: ['Save time', 'Reduce errors'],
        proofPoints: ['10,000+ users'],
        brandVoice: {
          tone: 'Professional',
          personality: ['Helpful'],
          doSay: ['Achieve'],
          dontSay: ['Synergy'],
          examples: ['Get started now.'],
        },
      },
      pageSummaries: [
        {
          page: '/',
          pageType: 'Homepage',
          currentScore: 65,
          projectedScore: 85,
          improvement: 20,
          changeCount: 5,
          priorityChanges: [
            {
              element: 'H1',
              current: 'Welcome',
              proposed: 'Save 10 Hours Every Week',
              priority: 'P0' as const,
            },
          ],
        },
      ],
      newPagesProposed: [],
      pagesToRemove: [],
      implementationPhases: [
        {
          name: 'Quick Wins',
          phase: 1,
          duration: '1 week',
          tasks: [
            {
              task: 'Rewrite headline',
              page: '/',
              type: 'headline',
              effort: 'quick-win',
              impact: 'high',
              priority: 'P0',
            },
          ],
          successMetrics: ['Copy score > 75'],
        },
      ],
      totalEffort: {
        days: 14,
        phases: 3,
        tasks: 25,
      },
      risks: [
        {
          risk: 'Brand voice changes need approval',
          mitigation: 'Review with stakeholders first',
          severity: 'minor' as const,
        },
      ],
      successMetrics: [
        {
          metric: 'Copy Score',
          baseline: '62',
          target: '82',
          measurementMethod: 'DesignForge analysis',
        },
      ],
    };

    it('accepts valid copywriting proposal', () => {
      const result = CopywritingProposalOutputSchema.safeParse(validProposal);
      expect(result.success).toBe(true);
    });

    it('rejects overall score over 100', () => {
      const result = CopywritingProposalOutputSchema.safeParse({
        ...validProposal,
        currentState: {
          ...validProposal.currentState,
          overallMessagingScore: 150,
        },
      });
      expect(result.success).toBe(false);
    });

    it('rejects negative days in total effort', () => {
      const result = CopywritingProposalOutputSchema.safeParse({
        ...validProposal,
        totalEffort: {
          days: -5,
          phases: 3,
          tasks: 25,
        },
      });
      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Schema Interoperability Tests
// =============================================================================

describe('Copywriting Schema Interoperability', () => {
  it('PageCopyAnalysis issues can inform CopyRecommendations', () => {
    const issue = CopyIssuePrioritySchema.parse({
      rank: 1,
      title: 'Generic headline',
      description: 'Headline does not communicate value',
      section: 'headlineAnalysis',
      severity: 'high',
      impact: 'high',
      effort: 'quick-win',
    });

    const rewrite = HeadlineRewriteSchema.parse({
      current: 'Welcome to Our Site',
      proposed: 'Save 10 Hours Every Week',
      rationale: issue.description,
      impact: 'high',
      effort: 'quick-win',
      abTestWorthy: true,
    });

    expect(rewrite.rationale).toBe(issue.description);
  });

  it('SiteMessaging gaps inform Proposal recommendations', () => {
    const gap = { gap: 'Missing FAQ page', impact: 'medium' as const, suggestion: 'Add FAQ' };

    const newPage = NewPageProposalSchema.parse({
      path: '/faq',
      title: 'Frequently Asked Questions',
      purpose: gap.suggestion,
      targetAudience: 'All visitors',
      keyContent: ['Common questions', 'Pricing questions', 'Support questions'],
      outline: '# FAQ\n\n## General\n\n## Pricing\n\n## Support',
      priority: 'P1',
      rationale: `Addresses gap: ${gap.gap}`,
      effort: 'moderate',
    });

    expect(newPage.rationale).toContain(gap.gap);
  });

  it('Recommendations can be aggregated into Proposal phases', () => {
    const task1 = {
      task: 'Rewrite homepage headline',
      page: '/',
      type: 'headline',
      effort: 'quick-win',
      impact: 'high',
      priority: 'P0',
    };

    const task2 = {
      task: 'Add social proof section',
      page: '/',
      type: 'addition',
      effort: 'moderate',
      impact: 'high',
      priority: 'P1',
    };

    const phase = ImplementationPhaseSchema.parse({
      name: 'Homepage Improvements',
      phase: 1,
      duration: '1 week',
      tasks: [task1, task2],
      successMetrics: ['Homepage score > 80'],
    });

    expect(phase.tasks).toHaveLength(2);
    expect(phase.tasks[0].priority).toBe('P0');
  });
});
