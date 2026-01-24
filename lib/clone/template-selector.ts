/**
 * DesignForge Template Selector
 *
 * Selects template features based on site analysis results.
 * Uses detection rules to automatically recommend features.
 *
 * @module designforge/lib/clone/template-selector
 */

import type {
  SiteAnalysis,
  TemplateFeature,
  TemplateSelectionConfig,
  TemplateSelectionResult,
  FeatureDetectionRule,
  FeatureRecommendation,
  FeaturePriority,
} from '../types/template';

// =============================================================================
// Detection Rules
// =============================================================================

/**
 * Rules for automatically detecting when features should be included.
 * Each rule checks the site analysis and returns whether the feature applies.
 */
const DETECTION_RULES: FeatureDetectionRule[] = [
  // Priority Features
  {
    feature: 'blog-cms',
    detect: (analysis) =>
      (analysis.pageBreakdown['blog-list'] || 0) > 0 ||
      (analysis.pageBreakdown['blog-article'] || 0) > 0,
    priority: 'required',
    reason: (analysis) => {
      const blogList = analysis.pageBreakdown['blog-list'] || 0;
      const blogArticle = analysis.pageBreakdown['blog-article'] || 0;
      const total = blogList + blogArticle;
      return `Found ${total} blog-related page${total === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'portfolio',
    detect: (analysis) =>
      analysis.siteType === 'portfolio' ||
      (analysis.pageBreakdown['portfolio'] || 0) > 0 ||
      (analysis.pageBreakdown['case-study'] || 0) > 0,
    priority: 'required',
    reason: (analysis) => {
      if (analysis.siteType === 'portfolio') {
        return 'Site classified as portfolio type';
      }
      const portfolio = analysis.pageBreakdown['portfolio'] || 0;
      const caseStudy = analysis.pageBreakdown['case-study'] || 0;
      const total = portfolio + caseStudy;
      return `Found ${total} portfolio-related page${total === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'document-upload',
    detect: (analysis) =>
      analysis.detectedFeatures.includes('document-upload') ||
      (analysis.pageBreakdown['resources'] || 0) > 0 ||
      (analysis.pageBreakdown['downloads'] || 0) > 0,
    priority: 'recommended',
    reason: (analysis) => {
      if (analysis.detectedFeatures.includes('document-upload')) {
        return 'Document download functionality detected';
      }
      const resources = analysis.pageBreakdown['resources'] || 0;
      const downloads = analysis.pageBreakdown['downloads'] || 0;
      const total = resources + downloads;
      return `Found ${total} resource/download page${total === 1 ? '' : 's'}`;
    },
  },

  // Additional Features
  {
    feature: 'ecommerce',
    detect: (analysis) =>
      (analysis.pageBreakdown['product-list'] || 0) > 0 ||
      (analysis.pageBreakdown['product-detail'] || 0) > 0 ||
      (analysis.pageBreakdown['checkout'] || 0) > 0,
    priority: 'required',
    reason: (analysis) => {
      const productList = analysis.pageBreakdown['product-list'] || 0;
      const productDetail = analysis.pageBreakdown['product-detail'] || 0;
      const checkout = analysis.pageBreakdown['checkout'] || 0;
      const total = productList + productDetail + checkout;
      return `Found ${total} e-commerce page${total === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'auth',
    detect: (analysis) =>
      (analysis.pageBreakdown['signin'] || 0) > 0 ||
      (analysis.pageBreakdown['signup'] || 0) > 0 ||
      (analysis.pageBreakdown['profile'] || 0) > 0,
    priority: 'recommended',
    reason: (analysis) => {
      const signin = analysis.pageBreakdown['signin'] || 0;
      const signup = analysis.pageBreakdown['signup'] || 0;
      const profile = analysis.pageBreakdown['profile'] || 0;
      const total = signin + signup + profile;
      return `Found ${total} authentication page${total === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'dashboard',
    detect: (analysis) =>
      analysis.siteType === 'saas' ||
      (analysis.pageBreakdown['dashboard'] || 0) > 0,
    priority: 'recommended',
    reason: (analysis) => {
      if (analysis.siteType === 'saas') {
        return 'Site classified as SaaS application';
      }
      const dashboards = analysis.pageBreakdown['dashboard'] || 0;
      return `Found ${dashboards} dashboard page${dashboards === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'directory',
    detect: (analysis) =>
      analysis.siteType === 'directory' ||
      (analysis.pageBreakdown['listing'] || 0) >= 2,
    priority: 'recommended',
    reason: (analysis) => {
      if (analysis.siteType === 'directory') {
        return 'Site classified as directory type';
      }
      const listings = analysis.pageBreakdown['listing'] || 0;
      return `Found ${listings} listing page${listings === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'forms',
    detect: (analysis) =>
      (analysis.pageBreakdown['contact'] || 0) > 0 ||
      analysis.detectedFeatures.includes('forms'),
    priority: 'optional',
    reason: (analysis) => {
      const contact = analysis.pageBreakdown['contact'] || 0;
      if (contact > 0) {
        return `Found ${contact} contact page${contact === 1 ? '' : 's'}`;
      }
      return 'Form functionality detected';
    },
  },
  {
    feature: 'docs',
    detect: (analysis) =>
      analysis.siteType === 'documentation' ||
      (analysis.pageBreakdown['documentation'] || 0) > 0,
    priority: 'required',
    reason: (analysis) => {
      if (analysis.siteType === 'documentation') {
        return 'Site classified as documentation type';
      }
      const docs = analysis.pageBreakdown['documentation'] || 0;
      return `Found ${docs} documentation page${docs === 1 ? '' : 's'}`;
    },
  },
  {
    feature: 'search',
    detect: (analysis) =>
      analysis.detectedFeatures.includes('search'),
    priority: 'optional',
    reason: () => 'Search functionality detected',
  },
  {
    feature: 'comments',
    detect: (analysis) =>
      analysis.detectedFeatures.includes('comments'),
    priority: 'optional',
    reason: () => 'Comment system detected',
  },

  // UI Enhancement Features
  {
    feature: 'carousel',
    detect: (analysis) => {
      // Cast to string[] to allow checking for detected UI patterns
      // that may not be formal TemplateFeature values
      const features = analysis.detectedFeatures as string[];
      return (
        features.includes('carousel') ||
        features.includes('testimonials') ||
        features.includes('slider')
      );
    },
    priority: 'recommended',
    reason: (analysis) => {
      const features = analysis.detectedFeatures as string[];
      if (features.includes('testimonials')) {
        return 'Testimonials section detected - carousel recommended';
      }
      if (features.includes('slider')) {
        return 'Slider/carousel functionality detected';
      }
      return 'Carousel functionality detected';
    },
  },
  {
    feature: 'project-filter',
    detect: (analysis) =>
      analysis.siteType === 'portfolio' &&
      ((analysis.pageBreakdown['portfolio'] || 0) > 0 ||
       (analysis.pageBreakdown['project-listing'] || 0) > 0),
    priority: 'recommended',
    reason: (analysis) => {
      const portfolio = analysis.pageBreakdown['portfolio'] || 0;
      const projectListing = analysis.pageBreakdown['project-listing'] || 0;
      const total = portfolio + projectListing;
      return `Portfolio site with ${total} project page${total === 1 ? '' : 's'} - filters recommended`;
    },
  },
];

/**
 * Feature dependencies - some features require others.
 */
const FEATURE_DEPENDENCIES: Partial<Record<TemplateFeature, TemplateFeature[]>> = {
  // Comments typically need auth
  'comments': ['auth'],
  // Dashboard typically needs auth
  'dashboard': ['auth'],
  // Project filter requires portfolio base
  'project-filter': ['portfolio'],
};

/**
 * Feature conflicts - some features shouldn't be combined.
 */
const FEATURE_CONFLICTS: Partial<Record<TemplateFeature, TemplateFeature[]>> = {
  // No current conflicts, but structure is ready
};

// =============================================================================
// Template Selector Class
// =============================================================================

/**
 * Selects template features based on site analysis.
 */
export class TemplateSelector {
  private minConfidence: number;

  constructor(minConfidence: number = 0.5) {
    this.minConfidence = minConfidence;
  }

  /**
   * Select features based on site analysis.
   */
  select(config: TemplateSelectionConfig): TemplateSelectionResult {
    const { analysis, includeFeatures, excludeFeatures, requiredOnly } = config;
    const selectedFeatures = new Set<TemplateFeature>();
    const excludedFeatures: Array<{ feature: TemplateFeature; reason: string }> = [];

    // Start with features already in recommendations
    for (const rec of analysis.recommendations) {
      if (this.shouldIncludeRecommendation(rec, requiredOnly)) {
        selectedFeatures.add(rec.feature);
      }
    }

    // Apply detection rules for any missed features
    for (const rule of DETECTION_RULES) {
      if (selectedFeatures.has(rule.feature)) continue;

      if (rule.detect(analysis)) {
        if (!requiredOnly || rule.priority === 'required') {
          selectedFeatures.add(rule.feature);
        }
      }
    }

    // Add explicitly included features
    if (includeFeatures) {
      for (const feature of includeFeatures) {
        selectedFeatures.add(feature);
      }
    }

    // Remove excluded features
    if (excludeFeatures) {
      for (const feature of excludeFeatures) {
        if (selectedFeatures.has(feature)) {
          selectedFeatures.delete(feature);
          excludedFeatures.push({
            feature,
            reason: 'Explicitly excluded',
          });
        }
      }
    }

    // Resolve dependencies
    this.resolveDependencies(selectedFeatures);

    // Check for conflicts
    this.resolveConflicts(selectedFeatures, excludedFeatures);

    return {
      baseTemplate: 'nextjs-clone',
      features: Array.from(selectedFeatures),
      analysis,
      excluded: excludedFeatures.length > 0 ? excludedFeatures : undefined,
    };
  }

  /**
   * Check if a recommendation should be included.
   */
  private shouldIncludeRecommendation(
    rec: FeatureRecommendation,
    requiredOnly?: boolean
  ): boolean {
    if (requiredOnly) {
      return rec.priority === 'required';
    }

    // Include required and recommended by default
    return rec.priority === 'required' || rec.priority === 'recommended';
  }

  /**
   * Add dependencies for selected features.
   */
  private resolveDependencies(features: Set<TemplateFeature>): void {
    for (const feature of Array.from(features)) {
      const deps = FEATURE_DEPENDENCIES[feature];
      if (deps) {
        for (const dep of deps) {
          features.add(dep);
        }
      }
    }
  }

  /**
   * Resolve conflicts between features.
   */
  private resolveConflicts(
    features: Set<TemplateFeature>,
    excluded: Array<{ feature: TemplateFeature; reason: string }>
  ): void {
    for (const feature of Array.from(features)) {
      const conflicts = FEATURE_CONFLICTS[feature];
      if (conflicts) {
        for (const conflict of conflicts) {
          if (features.has(conflict)) {
            // Remove the conflicting feature (keep the first one encountered)
            features.delete(conflict);
            excluded.push({
              feature: conflict,
              reason: `Conflicts with ${feature}`,
            });
          }
        }
      }
    }
  }

  /**
   * Get all available features.
   */
  getAvailableFeatures(): TemplateFeature[] {
    return DETECTION_RULES.map((rule) => rule.feature);
  }

  /**
   * Get detection rules for a specific feature.
   */
  getFeatureRule(feature: TemplateFeature): FeatureDetectionRule | undefined {
    return DETECTION_RULES.find((rule) => rule.feature === feature);
  }

  /**
   * Manually run detection for a feature.
   */
  detectFeature(
    feature: TemplateFeature,
    analysis: SiteAnalysis
  ): { detected: boolean; reason?: string; priority?: FeaturePriority } {
    const rule = this.getFeatureRule(feature);
    if (!rule) {
      return { detected: false };
    }

    const detected = rule.detect(analysis);
    return {
      detected,
      reason: detected ? rule.reason(analysis) : undefined,
      priority: detected ? rule.priority : undefined,
    };
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create a template selector instance.
 */
export function createTemplateSelector(minConfidence?: number): TemplateSelector {
  return new TemplateSelector(minConfidence);
}

/**
 * Quick function to select features from an analysis.
 */
export function selectTemplateFeatures(
  analysis: SiteAnalysis,
  options?: Partial<TemplateSelectionConfig>
): TemplateSelectionResult {
  const selector = new TemplateSelector();
  return selector.select({
    analysis,
    ...options,
  });
}

// =============================================================================
// Exports
// =============================================================================

export { DETECTION_RULES, FEATURE_DEPENDENCIES, FEATURE_CONFLICTS };
