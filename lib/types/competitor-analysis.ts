/**
 * Competitor Analysis System Types
 *
 * This module defines types for the competitor analysis system that crawls
 * competitor websites, captures screenshots, and extracts design/marketing
 * intelligence to establish industry benchmarks.
 */

import type { RouteType, DiscoveredLink } from '../crawl/link-crawler';
import type { DetailedPageType, DetectedFeature } from './inspiration-discovery';

// ============================================================================
// Competitor Mode & Settings
// ============================================================================

/**
 * Mode for the competitor analysis process.
 */
export type CompetitorMode = 'automatic' | 'manual' | 'none';

/**
 * Settings for the competitor analysis phase of a run.
 */
export interface CompetitorSettings {
  /** Analysis mode */
  mode: CompetitorMode;
  /** Maximum number of competitors to analyze (1-10) */
  maxCompetitors: number;
  /** How deep to crawl each competitor site (1-5) */
  crawlDepth: number;
  /** Maximum pages to capture per competitor */
  maxPagesPerCompetitor: number;
  /** Industry focus for competitor discovery */
  industry: string;
  /** Geographic market focus */
  market?: string;
  /** Minimum relevance score to include competitor (0-10) */
  minRelevanceScore: number;
  /** Auto-approve high-relevance discoveries (in automatic mode) */
  autoApproveThreshold: number;
  /** Viewport sizes for screenshots */
  screenshotViewports: ('desktop' | 'tablet' | 'mobile')[];
}

/**
 * Default competitor analysis settings.
 */
export const DEFAULT_COMPETITOR_SETTINGS: CompetitorSettings = {
  mode: 'manual',
  maxCompetitors: 5,
  crawlDepth: 3,
  maxPagesPerCompetitor: 20,
  industry: 'technology',
  minRelevanceScore: 6,
  autoApproveThreshold: 8,
  screenshotViewports: ['desktop', 'mobile'],
};

// ============================================================================
// Competitor Site Types
// ============================================================================

/**
 * Status of a competitor site in the analysis workflow.
 */
export type CompetitorSiteStatus =
  | 'pending'      // Discovered, awaiting approval
  | 'approved'     // User approved for analysis
  | 'rejected'     // User rejected
  | 'crawling'     // Currently being crawled
  | 'capturing'    // Screenshots being captured
  | 'analyzing'    // AI analysis in progress
  | 'completed'    // Analysis complete
  | 'failed';      // Error during processing

/**
 * A competitor website discovered or added for analysis.
 */
export interface CompetitorSite {
  /** Unique ID for this competitor */
  id: string;
  /** Base URL of the competitor site */
  url: string;
  /** Company/brand name */
  name: string;
  /** Brief description of the competitor */
  description?: string;
  /** Favicon URL if available */
  faviconUrl?: string;
  /** Processing status */
  status: CompetitorSiteStatus;
  /** How this competitor was added */
  addedBy: 'ai' | 'user';
  /** Relevance score from AI (0-10) */
  relevanceScore?: number;
  /** Why this competitor is relevant */
  relevanceReason?: string;
  /** When this was discovered/added */
  createdAt: string;
  /** When status was last updated */
  updatedAt: string;
  /** Error message if failed */
  error?: string;
}

// ============================================================================
// Competitor Page Analysis
// ============================================================================

/**
 * Screenshot captured for a competitor page.
 */
export interface CompetitorScreenshot {
  /** Viewport type */
  viewport: 'desktop' | 'tablet' | 'mobile';
  /** Viewport width */
  width: number;
  /** Viewport height */
  height: number;
  /** Path to the screenshot file */
  path: string;
  /** When captured */
  capturedAt: string;
}

/**
 * Hero section analysis.
 */
export interface HeroAnalysis {
  /** Type of hero section */
  type: 'full-screen' | 'split' | 'centered' | 'video-background' | 'slider' | 'minimal' | 'none';
  /** Has headline text */
  hasHeadline: boolean;
  /** Has subheadline */
  hasSubheadline: boolean;
  /** Number of CTA buttons */
  ctaCount: number;
  /** Has background image/video */
  hasMedia: boolean;
  /** Media type if present */
  mediaType?: 'image' | 'video' | 'animation' | 'illustration';
  /** Description of the hero approach */
  description: string;
}

/**
 * Navigation analysis.
 */
export interface NavigationAnalysis {
  /** Navigation pattern */
  type: 'horizontal' | 'vertical' | 'hamburger' | 'mega-menu' | 'sticky' | 'transparent';
  /** Position on page */
  position: 'top' | 'left' | 'right' | 'bottom';
  /** Number of primary navigation items */
  primaryItemCount: number;
  /** Has dropdown menus */
  hasDropdowns: boolean;
  /** Has search functionality */
  hasSearch: boolean;
  /** Has login/account button */
  hasAuth: boolean;
  /** Has CTA button in nav */
  hasCta: boolean;
  /** Notable features */
  features: string[];
}

/**
 * Typography analysis.
 */
export interface TypographyAnalysis {
  /** Primary heading font family */
  headingFont?: string;
  /** Body text font family */
  bodyFont?: string;
  /** Font pairing style */
  pairingStyle: 'serif-sans' | 'sans-sans' | 'serif-serif' | 'display-body' | 'monospace-accent';
  /** Heading sizes (relative) */
  headingSizeScale: 'compact' | 'moderate' | 'dramatic';
  /** Line heights */
  lineHeightStyle: 'tight' | 'normal' | 'relaxed';
  /** Text contrast approach */
  contrastApproach: 'high' | 'medium' | 'low';
}

/**
 * Color palette analysis.
 */
export interface ColorAnalysis {
  /** Primary brand colors (hex) */
  primaryColors: string[];
  /** Secondary/accent colors */
  accentColors: string[];
  /** Background colors */
  backgroundColors: string[];
  /** Text colors */
  textColors: string[];
  /** Overall palette style */
  paletteStyle: 'monochromatic' | 'complementary' | 'analogous' | 'triadic' | 'neutral' | 'vibrant';
  /** Uses gradients */
  usesGradients: boolean;
  /** Dark mode available */
  hasDarkMode: boolean;
}

/**
 * Call-to-action analysis.
 */
export interface CTAAnalysis {
  /** CTA text */
  text: string;
  /** Button style */
  style: 'solid' | 'outline' | 'ghost' | 'link' | 'gradient';
  /** Position on page */
  position: 'hero' | 'header' | 'section' | 'footer' | 'sticky' | 'floating';
  /** Visual prominence */
  prominence: 'primary' | 'secondary' | 'tertiary';
  /** Action type */
  actionType: 'signup' | 'demo' | 'trial' | 'contact' | 'download' | 'learn-more' | 'buy' | 'other';
}

/**
 * Media/imagery analysis.
 */
export interface MediaAnalysis {
  /** Types of images used */
  imageTypes: ('photos' | 'illustrations' | 'icons' | '3d' | 'screenshots' | 'abstract')[];
  /** Image style */
  imageStyle: 'realistic' | 'stylized' | 'minimalist' | 'corporate' | 'playful' | 'technical';
  /** Uses video content */
  hasVideo: boolean;
  /** Video types if present */
  videoTypes: ('hero-background' | 'explainer' | 'testimonial' | 'demo' | 'promotional')[];
  /** Uses animations */
  hasAnimations: boolean;
  /** Animation complexity */
  animationComplexity: 'none' | 'subtle' | 'moderate' | 'complex';
  /** Icon library style */
  iconStyle?: 'outlined' | 'filled' | 'duotone' | 'custom' | 'mixed';
}

/**
 * Social proof analysis.
 */
export interface SocialProofAnalysis {
  /** Has customer logos */
  hasLogos: boolean;
  /** Number of logos shown */
  logoCount: number;
  /** Has testimonials */
  hasTestimonials: boolean;
  /** Testimonial format */
  testimonialFormat?: 'quotes' | 'cards' | 'carousel' | 'video';
  /** Has case studies */
  hasCaseStudies: boolean;
  /** Has statistics/numbers */
  hasStats: boolean;
  /** Stats shown (e.g., "10K+ customers") */
  statsHighlights: string[];
  /** Has ratings/reviews */
  hasRatings: boolean;
  /** Has trust badges/certifications */
  hasTrustBadges: boolean;
}

/**
 * Footer analysis.
 */
export interface FooterAnalysis {
  /** Footer layout style */
  layoutStyle: 'minimal' | 'standard' | 'mega' | 'split' | 'centered';
  /** Number of link columns */
  columnCount: number;
  /** Has newsletter signup */
  hasNewsletter: boolean;
  /** Has social links */
  hasSocialLinks: boolean;
  /** Social platforms present */
  socialPlatforms: string[];
  /** Has contact info */
  hasContactInfo: boolean;
  /** Has legal links */
  hasLegalLinks: boolean;
}

/**
 * Special features detected on the page.
 */
export interface SpecialFeature {
  /** Feature name */
  name: string;
  /** Feature category */
  category: 'interactive' | 'content' | 'commerce' | 'engagement' | 'technical' | 'design';
  /** Brief description */
  description: string;
  /** Implementation complexity estimate */
  complexity: 'simple' | 'moderate' | 'complex';
  /** How common this feature is */
  prevalence: 'unique' | 'uncommon' | 'common' | 'standard';
}

/**
 * Complete analysis of a single competitor page.
 */
export interface CompetitorPageAnalysis {
  /** Hero section analysis */
  hero?: HeroAnalysis;
  /** Navigation analysis */
  navigation?: NavigationAnalysis;
  /** Typography analysis */
  typography?: TypographyAnalysis;
  /** Color palette analysis */
  colors?: ColorAnalysis;
  /** CTA patterns found */
  ctas: CTAAnalysis[];
  /** Media/imagery analysis */
  media?: MediaAnalysis;
  /** Social proof analysis */
  socialProof?: SocialProofAnalysis;
  /** Footer analysis */
  footer?: FooterAnalysis;
  /** Special features detected */
  specialFeatures: SpecialFeature[];
  /** Visual features detected */
  detectedFeatures: DetectedFeature[];
  /** Key messaging/value propositions found */
  valuePropositions: string[];
  /** Overall page quality score (0-10) */
  qualityScore: number;
  /** AI-generated summary of the page */
  summary: string;
  /** Strengths identified */
  strengths: string[];
  /** Weaknesses identified */
  weaknesses: string[];
}

/**
 * A page discovered and analyzed from a competitor site.
 */
export interface CompetitorPage {
  /** Unique ID for this page */
  id: string;
  /** Competitor site ID this belongs to */
  competitorId: string;
  /** Full URL of the page */
  url: string;
  /** URL path */
  path: string;
  /** Page title from HTML */
  title?: string;
  /** Meta description */
  metaDescription?: string;
  /** Inferred page type */
  pageType: DetailedPageType;
  /** Depth from homepage */
  depth: number;
  /** Captured screenshots */
  screenshots: CompetitorScreenshot[];
  /** AI-generated analysis */
  analysis?: CompetitorPageAnalysis;
  /** When this page was captured */
  capturedAt: string;
  /** When analysis was completed */
  analyzedAt?: string;
}

// ============================================================================
// Competitor Knowledge Base
// ============================================================================

/**
 * Overall summary of a competitor's approach.
 */
export interface CompetitorSummary {
  /** Brand positioning statement */
  positioning: string;
  /** Target audience description */
  targetAudience: string;
  /** Key differentiators */
  differentiators: string[];
  /** Messaging tone */
  messagingTone: 'professional' | 'casual' | 'technical' | 'playful' | 'luxury' | 'friendly';
  /** Design aesthetic */
  designAesthetic: 'minimal' | 'modern' | 'corporate' | 'playful' | 'luxurious' | 'technical' | 'bold';
  /** Tech stack hints (if detectable) */
  techStackHints: string[];
  /** Estimated company size */
  companySize?: 'startup' | 'small' | 'medium' | 'enterprise';
  /** Overall strengths */
  strengths: string[];
  /** Overall weaknesses */
  weaknesses: string[];
  /** Notable features across the site */
  notableFeatures: string[];
}

/**
 * Complete knowledge base for a single competitor.
 */
export interface CompetitorKnowledgeBase {
  /** Competitor site ID */
  siteId: string;
  /** Discovered sitemap */
  sitemap: DiscoveredLink[];
  /** Analyzed pages */
  pages: CompetitorPage[];
  /** Overall competitor summary */
  summary?: CompetitorSummary;
  /** Aggregated color palette across all pages */
  aggregatedColors?: ColorAnalysis;
  /** Aggregated typography across all pages */
  aggregatedTypography?: TypographyAnalysis;
  /** Common patterns found across pages */
  commonPatterns: string[];
  /** When the knowledge base was last updated */
  lastUpdatedAt: string;
}

// ============================================================================
// Industry Benchmark
// ============================================================================

/**
 * Aggregated benchmark data from all analyzed competitors.
 */
export interface IndustryBenchmark {
  /** Number of competitors analyzed */
  competitorsAnalyzed: number;
  /** Total pages analyzed across all competitors */
  pagesAnalyzed: number;

  /** Common hero section patterns */
  heroPatterns: {
    pattern: HeroAnalysis['type'];
    count: number;
    percentage: number;
  }[];

  /** Common navigation patterns */
  navigationPatterns: {
    pattern: NavigationAnalysis['type'];
    count: number;
    percentage: number;
  }[];

  /** Common color palette styles */
  colorStyles: {
    style: ColorAnalysis['paletteStyle'];
    count: number;
    percentage: number;
  }[];

  /** Most common features across competitors */
  commonFeatures: {
    feature: string;
    competitorsWithFeature: number;
    percentage: number;
  }[];

  /** Average metrics */
  averageMetrics: {
    ctasPerPage: number;
    imagesPerPage: number;
    navigationItems: number;
    footerColumns: number;
  };

  /** Industry-wide strengths */
  industryStrengths: string[];

  /** Common gaps/opportunities */
  gaps: string[];

  /** Recommendations for target site */
  recommendations: {
    category: 'must-have' | 'should-have' | 'differentiator';
    recommendation: string;
    rationale: string;
    competitors: string[]; // Which competitors do this well
  }[];

  /** When this benchmark was generated */
  generatedAt: string;
}

// ============================================================================
// Run Competitor State
// ============================================================================

/**
 * Status of the competitor analysis phase.
 */
export type CompetitorPhaseStatus =
  | 'pending'           // Not started
  | 'discovering'       // Finding competitors
  | 'awaiting_approval' // Manual mode - waiting for user
  | 'crawling'          // Crawling competitor sites
  | 'capturing'         // Taking screenshots
  | 'analyzing'         // AI analysis in progress
  | 'benchmarking'      // Generating industry benchmark
  | 'ready'             // Complete - ready for design phase
  | 'skipped';          // Mode was 'none'

/**
 * Complete state of competitor analysis for a run.
 */
export interface RunCompetitorState {
  /** Current settings */
  settings: CompetitorSettings;
  /** Overall phase status */
  status: CompetitorPhaseStatus;
  /** Discovered/added competitor sites */
  competitors: CompetitorSite[];
  /** Knowledge bases for each competitor (keyed by site ID) */
  knowledgeBases: Record<string, CompetitorKnowledgeBase>;
  /** Industry benchmark (generated after all analysis) */
  industryBenchmark?: IndustryBenchmark;
  /** Error message if something failed */
  error?: string;
  /** When analysis started */
  startedAt?: string;
  /** When the phase completed */
  completedAt?: string;
  /** Progress tracking */
  progress?: {
    /** Current stage */
    stage: 'discovering' | 'crawling' | 'capturing' | 'analyzing' | 'benchmarking';
    /** Current competitor being processed */
    currentCompetitor?: string;
    /** Competitors processed so far */
    competitorsProcessed: number;
    /** Total competitors to process */
    totalCompetitors: number;
    /** Pages processed for current competitor */
    pagesProcessed: number;
    /** Total pages for current competitor */
    totalPages: number;
  };
}

/**
 * Default initial state for competitor analysis.
 */
export const DEFAULT_COMPETITOR_STATE: RunCompetitorState = {
  settings: DEFAULT_COMPETITOR_SETTINGS,
  status: 'pending',
  competitors: [],
  knowledgeBases: {},
};

// ============================================================================
// API Request/Response Types
// ============================================================================

/**
 * Request to update competitor settings.
 */
export interface UpdateCompetitorSettingsRequest {
  mode?: CompetitorMode;
  maxCompetitors?: number;
  crawlDepth?: number;
  maxPagesPerCompetitor?: number;
  industry?: string;
  market?: string;
  minRelevanceScore?: number;
  autoApproveThreshold?: number;
  screenshotViewports?: ('desktop' | 'tablet' | 'mobile')[];
}

/**
 * Request to add a custom competitor URL.
 */
export interface AddCompetitorRequest {
  /** URL of the competitor site */
  url: string;
  /** Optional company name (auto-detected if not provided) */
  name?: string;
  /** Optional description */
  description?: string;
}

/**
 * Request more competitor suggestions.
 */
export interface RequestMoreCompetitorsRequest {
  /** How many more to find */
  count?: number;
  /** Optional industry focus override */
  industry?: string;
  /** Optional search keywords */
  keywords?: string[];
}

/**
 * Update status of a competitor site.
 */
export interface UpdateCompetitorStatusRequest {
  status: 'approved' | 'rejected';
}

// ============================================================================
// Orchestrator Input/Output Types
// ============================================================================

/**
 * Input for the CompetitorCrawlerOrchestrator.
 */
export interface CompetitorAnalysisInput {
  /** Run ID */
  runId: string;
  /** Target site URL (the site being redesigned) */
  targetSiteUrl: string;
  /** Target site name/brand */
  targetSiteName?: string;
  /** Settings for the analysis */
  settings: CompetitorSettings;
  /** Output directory for screenshots and data */
  outputDir: string;
  /** Pre-approved competitor URLs (for manual mode) */
  approvedCompetitors?: CompetitorSite[];
}

/**
 * Output from the CompetitorCrawlerOrchestrator.
 */
export interface CompetitorAnalysisOutput {
  /** Whether the orchestration succeeded */
  success: boolean;
  /** Discovered competitors */
  competitors: CompetitorSite[];
  /** Knowledge bases for each competitor */
  knowledgeBases: Record<string, CompetitorKnowledgeBase>;
  /** Industry benchmark */
  industryBenchmark?: IndustryBenchmark;
  /** Error message if failed */
  error?: string;
  /** Timing metadata */
  metadata?: {
    totalDurationMs: number;
    discoveryDurationMs: number;
    crawlingDurationMs: number;
    capturingDurationMs: number;
    analysisDurationMs: number;
    benchmarkingDurationMs: number;
    competitorsProcessed: number;
    totalPagesAnalyzed: number;
  };
}

/**
 * Input for the CompetitorDiscoveryAgent.
 */
export interface CompetitorDiscoveryInput {
  /** Target site URL */
  targetSiteUrl: string;
  /** Target site name/brand */
  targetSiteName?: string;
  /** Industry to focus on */
  industry: string;
  /** Geographic market */
  market?: string;
  /** Maximum competitors to find */
  maxResults: number;
  /** Existing competitors to avoid suggesting */
  existingCompetitors?: string[];
}

/**
 * Output from the CompetitorDiscoveryAgent.
 */
export interface CompetitorDiscoveryOutput {
  /** Discovered competitors */
  competitors: Array<{
    url: string;
    name: string;
    description: string;
    relevanceScore: number;
    relevanceReason: string;
  }>;
  /** Industry analysis */
  industryInsights?: {
    marketSize?: string;
    keyPlayers: string[];
    trends: string[];
  };
}

/**
 * Input for single page analysis.
 */
export interface PageAnalysisInput {
  /** Page URL */
  url: string;
  /** Path to desktop screenshot */
  desktopScreenshotPath: string;
  /** Path to mobile screenshot (optional) */
  mobileScreenshotPath?: string;
  /** Page type for context */
  pageType: DetailedPageType;
  /** Competitor name for context */
  competitorName: string;
}

/**
 * Output from single page analysis.
 */
export interface PageAnalysisOutput {
  analysis: CompetitorPageAnalysis;
  confidence: number;
}
