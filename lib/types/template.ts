/**
 * DesignForge Template Types
 *
 * Types for the smart template selection system that analyzes extracted
 * pages to detect site type and recommend template features.
 *
 * @module designforge/lib/types/template
 */

import { z } from 'zod';
import type { DetailedPageType, DetectedFeature } from './inspiration-discovery';

// =============================================================================
// Site Type Classification
// =============================================================================

/**
 * Overall site classification based on primary purpose.
 */
export const SiteTypeSchema = z.enum([
  'marketing',      // Landing page, company site
  'blog',           // Blog/publication
  'portfolio',      // Creative portfolio, showcase
  'ecommerce',      // Product listings, checkout
  'saas',           // Dashboard, app interface
  'documentation',  // Docs site
  'directory',      // Listings (jobs, real estate, etc.)
  'community',      // Forum, social features
  'corporate',      // Multi-page corporate site
]);
export type SiteType = z.infer<typeof SiteTypeSchema>;

// =============================================================================
// Template Features
// =============================================================================

/**
 * Template features that can be composed together.
 * Each feature represents a module that can be added to the base template.
 */
export const TemplateFeatureSchema = z.enum([
  // Priority features (implemented first)
  'blog-cms',         // Blog list, article pages, categories
  'portfolio',        // Project grid, case studies
  'document-upload',  // Document management with component blocks

  // Additional features (future implementation)
  'ecommerce',        // Product cards, cart, checkout
  'auth',             // Sign in/up, profile
  'dashboard',        // Charts, tables, metrics
  'directory',        // Filterable listings
  'forms',            // Contact, lead capture
  'docs',             // Sidebar nav, code blocks
  'search',           // Search functionality
  'comments',         // Comment system

  // UI enhancement features
  'carousel',         // Carousel/slider component for testimonials, images
  'project-filter',   // Filterable project grid with dropdown filters
]);
export type TemplateFeature = z.infer<typeof TemplateFeatureSchema>;

/**
 * Priority level for feature recommendations.
 */
export const FeaturePrioritySchema = z.enum([
  'required',     // Must be included based on detection
  'recommended',  // Strongly suggested
  'optional',     // Nice to have
]);
export type FeaturePriority = z.infer<typeof FeaturePrioritySchema>;

// =============================================================================
// Feature Recommendation
// =============================================================================

/**
 * A recommendation for including a template feature.
 */
export const FeatureRecommendationSchema = z.object({
  /** The feature being recommended */
  feature: TemplateFeatureSchema,
  /** Why this feature is recommended */
  reason: z.string(),
  /** Priority level */
  priority: FeaturePrioritySchema,
  /** Confidence score for this recommendation (0-1) */
  confidence: z.number().min(0).max(1).optional(),
});
export type FeatureRecommendation = z.infer<typeof FeatureRecommendationSchema>;

// =============================================================================
// Site Analysis Result
// =============================================================================

/**
 * Result of AI-powered site analysis.
 * Determines site type and recommends template features.
 */
export const SiteAnalysisSchema = z.object({
  /** Primary site type classification */
  siteType: SiteTypeSchema,
  /** Confidence score for site type (0-1) */
  confidence: z.number().min(0).max(1),
  /** Features detected from page analysis */
  detectedFeatures: z.array(TemplateFeatureSchema),
  /** Breakdown of page types found */
  pageBreakdown: z.record(z.string(), z.number()),
  /** AI reasoning for the classification */
  reasoning: z.string(),
  /** Feature recommendations with priorities */
  recommendations: z.array(FeatureRecommendationSchema),
  /** Analysis metadata */
  metadata: z.object({
    /** Total pages analyzed */
    pagesAnalyzed: z.number().int().nonnegative(),
    /** Analysis duration in milliseconds */
    durationMs: z.number().nonnegative(),
    /** Timestamp of analysis */
    analyzedAt: z.string(),
  }).optional(),
});
export type SiteAnalysis = z.infer<typeof SiteAnalysisSchema>;

// =============================================================================
// Template Selection Config
// =============================================================================

/**
 * Configuration for template selection and feature composition.
 */
export interface TemplateSelectionConfig {
  /** Site analysis result */
  analysis: SiteAnalysis;
  /** Features to include (override auto-detection) */
  includeFeatures?: TemplateFeature[];
  /** Features to exclude */
  excludeFeatures?: TemplateFeature[];
  /** Minimum confidence for auto-including features */
  minConfidence?: number;
  /** Only include 'required' priority features */
  requiredOnly?: boolean;
}

/**
 * Result of template selection.
 */
export interface TemplateSelectionResult {
  /** Base template to use */
  baseTemplate: 'nextjs-clone';
  /** Features to compose into the template */
  features: TemplateFeature[];
  /** Analysis that led to this selection */
  analysis: SiteAnalysis;
  /** Any features that were excluded and why */
  excluded?: Array<{
    feature: TemplateFeature;
    reason: string;
  }>;
}

// =============================================================================
// Feature Module Manifest
// =============================================================================

/**
 * Manifest for a feature module.
 * Describes what files and dependencies a feature provides.
 */
export interface FeatureModuleManifest {
  /** Feature identifier */
  feature: TemplateFeature;
  /** Human-readable name */
  name: string;
  /** Description of the feature */
  description: string;
  /** Directory containing the feature files */
  directory: string;
  /** Files included in this feature */
  files: Array<{
    /** Source path relative to feature directory */
    source: string;
    /** Destination path relative to project root */
    destination: string;
    /** File type for merge handling */
    type: 'page' | 'component' | 'lib' | 'style' | 'config';
  }>;
  /** Dependencies required by this feature */
  dependencies?: Record<string, string>;
  /** Dev dependencies required by this feature */
  devDependencies?: Record<string, string>;
  /** Features this feature depends on */
  requiresFeatures?: TemplateFeature[];
  /** Features this feature conflicts with */
  conflictsWith?: TemplateFeature[];
  /** Tailwind plugins required */
  tailwindPlugins?: string[];
  /** CSS variables to add */
  cssVariables?: Record<string, string>;
}

// =============================================================================
// Feature Composition Config
// =============================================================================

/**
 * Configuration for composing features into a template.
 */
export interface FeatureCompositionConfig {
  /** Output directory for composed template */
  outputDir: string;
  /** Features to compose */
  features: TemplateFeature[];
  /** Variables for template substitution */
  variables?: Record<string, string>;
  /** Conflict resolution strategy */
  conflictStrategy?: 'overwrite' | 'skip' | 'merge';
  /** Base template directory (optional, defaults to templates/nextjs-clone) */
  baseTemplateDir?: string;
  /** Pre-loaded feature module manifests (optional, will be loaded if not provided) */
  manifests?: FeatureModuleManifest[];
}

/**
 * Result of feature composition.
 */
export interface FeatureCompositionResult {
  /** Successfully composed features */
  composedFeatures: TemplateFeature[];
  /** Files created */
  filesCreated: number;
  /** Files modified */
  filesModified: number;
  /** Total size in bytes */
  totalSizeBytes: number;
  /** Any warnings during composition */
  warnings?: string[];
  /** Any errors (non-fatal) */
  errors?: string[];
}

// =============================================================================
// Detection Rules
// =============================================================================

/**
 * Rule for detecting when a feature should be included.
 * Used by the template selector to auto-detect features.
 */
export interface FeatureDetectionRule {
  /** Feature this rule detects */
  feature: TemplateFeature;
  /** Function to evaluate if feature should be included */
  detect: (analysis: SiteAnalysis) => boolean;
  /** Priority when detected */
  priority: FeaturePriority;
  /** Reason to include in recommendations */
  reason: (analysis: SiteAnalysis) => string;
}

// =============================================================================
// Extended Page Analysis Types
// =============================================================================

/**
 * Extended page type breakdown with counts.
 * Maps DetailedPageType to occurrence count.
 */
export type PageTypeBreakdown = Partial<Record<DetailedPageType, number>>;

/**
 * Extended feature detection with page-level details.
 */
export interface ExtendedFeatureDetection {
  /** The detected feature */
  feature: DetectedFeature | TemplateFeature;
  /** Pages where this feature was detected */
  pageIds: string[];
  /** Overall confidence across pages */
  confidence: number;
  /** Additional context */
  context?: string;
}

// =============================================================================
// Analyzer Input/Output Types
// =============================================================================

/**
 * Input for the site type analyzer.
 * Accepts the SiteExtractionResult from extraction-orchestrator.
 */
export interface SiteTypeAnalyzerInput {
  /** Site extraction result - accepts the actual SiteExtractionResult structure */
  siteExtraction: {
    pages: Array<{
      pageId?: string;
      url: string;
      path: string;
      success?: boolean;
      htmlContent?: {
        data?: {
          title?: string;
          sections?: Array<{
            type: string;
            content?: string;
          }>;
          forms?: Array<{
            action: string;
            fields: Array<{ name: string; type: string }>;
          }>;
        };
      };
      metadata?: {
        data?: {
          title?: string;
          seo?: {
            description?: string;
          };
        };
      };
    }>;
    siteName?: string;
    sourceDomain: string;
    sourceUrl?: string;
  };
  /** Source URL of the site */
  sourceUrl?: string;
  /** Optional page type classifications from PageTypeClassifier */
  pageTypeClassifications?: Array<{
    pageId: string;
    pageType: DetailedPageType;
    confidence: number;
    detectedFeatures: DetectedFeature[];
  }>;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Output from the site type analyzer.
 */
export interface SiteTypeAnalyzerOutput {
  /** Whether the analysis was successful */
  success: boolean;
  /** The site analysis result */
  analysis?: SiteAnalysis;
  /** Error message if failed */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
}
