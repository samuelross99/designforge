/**
 * Smart Inspiration Discovery System Types
 *
 * This module defines types for the per-run, per-page-type inspiration
 * discovery system that finds best-practice design references and
 * extracts borrowable design elements.
 */

import type { BorrowableAspect } from '../server/types';

// ============================================================================
// Page Type Detection
// ============================================================================

/**
 * Detected page types for captured screenshots.
 * More granular than the basic RouteType to enable precise inspiration matching.
 */
export type DetailedPageType =
  | 'landing'        // Hero + CTA focused homepage
  | 'dashboard'      // Data visualization, metrics, admin
  | 'blog-list'      // Blog/article listing page
  | 'blog-article'   // Individual blog post/article
  | 'pricing'        // Pricing plans comparison
  | 'signin'         // Login/authentication page
  | 'signup'         // Registration page
  | 'checkout'       // E-commerce checkout flow
  | 'product-list'   // Product catalog/listing
  | 'product-detail' // Individual product page
  | 'profile'        // User profile/account page
  | 'settings'       // App settings/preferences
  | 'contact'        // Contact form page
  | 'about'          // About us/company page
  | 'portfolio'      // Portfolio/showcase page
  | 'documentation'  // Docs/help content
  | 'error'          // 404/error pages
  | 'other';         // Unclassified

/**
 * Visual features detected on a page that help classify its type.
 */
export type DetectedFeature =
  | 'hero-section'
  | 'navigation-bar'
  | 'footer'
  | 'cta-buttons'
  | 'pricing-table'
  | 'testimonials'
  | 'feature-grid'
  | 'data-charts'
  | 'data-tables'
  | 'sidebar-nav'
  | 'card-layout'
  | 'form-fields'
  | 'image-gallery'
  | 'video-embed'
  | 'social-proof'
  | 'search-bar'
  | 'pagination'
  | 'breadcrumbs'
  | 'tabs'
  | 'accordion'
  | 'modal'
  | 'toast-notifications';

/**
 * Result of page type detection for a captured page.
 */
export interface DetectedPageType {
  /** Unique ID for this detection */
  id: string;
  /** Path of the captured page (e.g., "/", "/pricing") */
  pagePath: string;
  /** URL of the captured page */
  pageUrl: string;
  /** Screenshot path for this page */
  screenshotPath: string;
  /** Detected page type */
  pageType: DetailedPageType;
  /** Confidence score (0-1) for the detection */
  confidence: number;
  /** Alternative page types that might also apply */
  alternativeTypes?: { type: DetailedPageType; confidence: number }[];
  /** Visual features detected on the page */
  detectedFeatures: DetectedFeature[];
  /** AI reasoning for the classification */
  reasoning?: string;
  /** Timestamp of detection */
  detectedAt: string;
}

// ============================================================================
// Design Elements
// ============================================================================

/**
 * Categories for extractable design elements.
 */
export type DesignElementCategory =
  | 'layout'       // Grid, spacing, structure
  | 'typography'   // Fonts, hierarchy, readability
  | 'color'        // Palette, contrast, accents
  | 'spacing'      // Whitespace, margins, padding
  | 'navigation'   // Menu styles, breadcrumbs, tabs
  | 'cta'          // Call-to-action buttons, links
  | 'imagery'      // Photos, illustrations, icons
  | 'animation'    // Transitions, micro-interactions
  | 'form'         // Input styles, validation
  | 'card'         // Card components, containers
  | 'hero'         // Hero section patterns
  | 'footer'       // Footer layout, content
  | 'social-proof' // Testimonials, logos, stats
  | 'data-display'; // Tables, charts, metrics

/**
 * A specific design element extracted from a reference.
 */
export interface DesignElement {
  /** Unique ID for this element */
  id: string;
  /** Category of the design element */
  category: DesignElementCategory;
  /** Short title describing the element */
  title: string;
  /** Detailed description of what makes this element good */
  description: string;
  /** Why this would improve the target design */
  rationale: string;
  /** How relevant this is to the target page */
  relevance: 'high' | 'medium' | 'low';
  /** Maps to existing BorrowableAspect for KB integration */
  borrowableAspect?: BorrowableAspect;
  /** Optional region in the screenshot where this element appears */
  screenshotRegion?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Implementation hints for developers */
  implementationHints?: string[];
}

// ============================================================================
// Discovered Inspirations
// ============================================================================

/**
 * A design reference discovered by the AI or added by the user.
 */
export interface DiscoveredInspiration {
  /** Unique ID for this inspiration */
  id: string;
  /** Source URL of the reference page */
  sourceUrl: string;
  /** Name of the website/company */
  siteName: string;
  /** Page title or description */
  pageTitle?: string;
  /** Page type this reference is for */
  pageType: DetailedPageType;
  /** Path to the captured screenshot */
  screenshotPath?: string;
  /** Thumbnail path (smaller version) */
  thumbnailPath?: string;
  /** Extracted design elements */
  designElements: DesignElement[];
  /** Overall quality score from AI assessment (0-10) */
  qualityScore?: number;
  /** Why this reference was selected */
  selectionReason?: string;
  /** Approval status */
  status: 'pending' | 'approved' | 'rejected';
  /** How this reference was added */
  addedBy: 'ai' | 'user';
  /** For which captured page this inspiration was found */
  forPageId?: string;
  /** When this was discovered/added */
  createdAt: string;
  /** When status was last updated */
  updatedAt: string;
}

// ============================================================================
// Inspiration Settings
// ============================================================================

/**
 * Mode for the inspiration discovery process.
 */
export type InspirationMode = 'automatic' | 'manual' | 'none';

/**
 * Settings for the inspiration discovery phase of a run.
 */
export interface InspirationSettings {
  /** Discovery mode */
  mode: InspirationMode;
  /** Number of references to find per page type (1-5) */
  referencesPerPageType: number;
  /** Industry filter for reference search */
  industry: string;
  /** Design tone filter */
  tone: string;
  /** Minimum quality score threshold (0-10) */
  minQualityScore: number;
  /** Auto-approve high-confidence discoveries (in automatic mode) */
  autoApproveThreshold: number;
}

/**
 * Default inspiration settings.
 */
export const DEFAULT_INSPIRATION_SETTINGS: InspirationSettings = {
  mode: 'automatic',
  referencesPerPageType: 3,
  industry: 'technology',
  tone: 'professional',
  minQualityScore: 6,
  autoApproveThreshold: 8,
};

// ============================================================================
// Run Inspiration State
// ============================================================================

/**
 * Status of the inspiration discovery phase.
 */
export type InspirationPhaseStatus =
  | 'pending'           // Not started
  | 'detecting'         // Page type detection in progress
  | 'discovering'       // Finding references
  | 'extracting'        // Extracting design elements
  | 'awaiting_approval' // Manual mode - waiting for user
  | 'ready'             // Complete - ready for design phase
  | 'skipped';          // Mode was 'none'

/**
 * Complete state of inspiration discovery for a run.
 */
export interface RunInspirationState {
  /** Current settings */
  settings: InspirationSettings;
  /** Overall phase status */
  status: InspirationPhaseStatus;
  /** Detected page types for captured pages */
  pageTypes: DetectedPageType[];
  /** Discovered inspiration references */
  inspirations: DiscoveredInspiration[];
  /** Error message if something failed */
  error?: string;
  /** When detection started */
  startedAt?: string;
  /** When the phase completed */
  completedAt?: string;
  /** Progress tracking */
  progress?: {
    /** Current stage */
    stage: 'detecting' | 'discovering' | 'extracting';
    /** Items processed so far */
    processed: number;
    /** Total items to process */
    total: number;
    /** Current item being processed */
    currentItem?: string;
  };
}

/**
 * Default initial state for inspiration discovery.
 */
export const DEFAULT_INSPIRATION_STATE: RunInspirationState = {
  settings: DEFAULT_INSPIRATION_SETTINGS,
  status: 'pending',
  pageTypes: [],
  inspirations: [],
};

// ============================================================================
// API Request/Response Types
// ============================================================================

/**
 * Request to update inspiration settings.
 */
export interface UpdateInspirationSettingsRequest {
  mode?: InspirationMode;
  referencesPerPageType?: number;
  industry?: string;
  tone?: string;
  minQualityScore?: number;
  autoApproveThreshold?: number;
}

/**
 * Request to add a custom reference URL.
 */
export interface AddCustomReferenceRequest {
  /** URL to analyze */
  url: string;
  /** Optional page type (auto-detected if not provided) */
  pageType?: DetailedPageType;
  /** Which captured page this is for */
  forPageId?: string;
}

/**
 * Request more references for a specific page type.
 */
export interface RequestMoreReferencesRequest {
  /** Page type to find more references for */
  pageType: DetailedPageType;
  /** Which captured page this is for */
  forPageId?: string;
  /** How many more to find */
  count?: number;
}

/**
 * Update status of an inspiration.
 */
export interface UpdateInspirationStatusRequest {
  status: 'approved' | 'rejected';
}

// ============================================================================
// Orchestrator Input/Output Types
// ============================================================================

/**
 * Input for the SmartInspirationOrchestrator.
 */
export interface SmartInspirationInput {
  /** Run ID */
  runId: string;
  /** Target site URL */
  siteUrl: string;
  /** Captured screenshots with their URLs */
  screenshots: Array<{
    url: string;
    path: string;
    title?: string;
  }>;
  /** Settings for the discovery */
  settings: InspirationSettings;
  /** Output directory for screenshots */
  outputDir: string;
}

/**
 * Output from the SmartInspirationOrchestrator.
 */
export interface SmartInspirationOutput {
  /** Whether the orchestration succeeded */
  success: boolean;
  /** Detected page types */
  pageTypes: DetectedPageType[];
  /** Discovered inspirations */
  inspirations: DiscoveredInspiration[];
  /** Error message if failed */
  error?: string;
  /** Timing metadata */
  metadata?: {
    totalDurationMs: number;
    detectionDurationMs: number;
    discoveryDurationMs: number;
    extractionDurationMs: number;
    pagesProcessed: number;
    referencesFound: number;
    elementsExtracted: number;
  };
}

/**
 * Input for the PageTypeClassifier.
 */
export interface PageTypeClassifierInput {
  /** Path to the screenshot */
  screenshotPath: string;
  /** URL of the page */
  pageUrl: string;
  /** Page path (e.g., "/", "/pricing") */
  pagePath: string;
  /** Optional page title from HTML */
  pageTitle?: string;
}

/**
 * Output from the PageTypeClassifier.
 */
export interface PageTypeClassifierOutput {
  pageType: DetailedPageType;
  confidence: number;
  alternativeTypes: { type: DetailedPageType; confidence: number }[];
  detectedFeatures: DetectedFeature[];
  reasoning: string;
}

/**
 * Input for the DesignElementExtractor.
 */
export interface DesignElementExtractorInput {
  /** URL to analyze */
  url: string;
  /** Page type for context */
  pageType: DetailedPageType;
  /** Path to save the screenshot */
  screenshotOutputPath: string;
  /** Maximum elements to extract */
  maxElements?: number;
}

/**
 * Output from the DesignElementExtractor.
 */
export interface DesignElementExtractorOutput {
  /** Site/company name */
  siteName: string;
  /** Page title */
  pageTitle?: string;
  /** Path to captured screenshot */
  screenshotPath: string;
  /** Extracted design elements */
  designElements: DesignElement[];
  /** Overall quality score */
  qualityScore: number;
  /** Why this site was deemed high quality */
  qualityReasoning?: string;
}

// ============================================================================
// Gallery/Reference Source Types
// ============================================================================

/**
 * A curated gallery candidate for inspiration search.
 */
export interface GalleryCandidate {
  /** URL of the reference */
  url: string;
  /** Name of the site/project */
  name: string;
  /** Brief description */
  description?: string;
  /** Page types this reference is good for */
  pageTypes: DetailedPageType[];
  /** Industry/category */
  industry?: string;
  /** Design tone */
  tone?: string;
  /** Pre-computed quality score */
  qualityScore?: number;
  /** Source gallery (dribbble, awwwards, etc.) */
  source?: string;
  /** Tags for filtering */
  tags?: string[];
}

/**
 * Configuration for gallery search.
 */
export interface GallerySearchConfig {
  /** Industries to include */
  industries?: string[];
  /** Design tones to include */
  tones?: string[];
  /** Page types to find */
  pageTypes?: DetailedPageType[];
  /** Minimum quality score */
  minQualityScore?: number;
  /** Maximum results to return */
  maxResults?: number;
}
