/**
 * DesignForge Site Improvement Plan Schemas
 *
 * Defines types for route inventory, sitemap, page specs, and asset specs.
 *
 * IMPORTANT: Gemini is used ONLY for generating assets (images/videos) when explicitly
 * instructed by a plan step. Gemini is NOT used for analysis, critique, or planning.
 * All analysis is done by Claude agents.
 *
 * @module designforge/lib/types/site-plan
 */

import { z } from 'zod';

// ============================================================================
// Route Inventory Types
// ============================================================================

/**
 * Route type classification for categorizing pages.
 */
export const RouteTypeSchema = z.enum([
  'landing',      // Landing/home pages
  'content',      // Content/article pages
  'listing',      // List/index pages
  'detail',       // Detail/item pages
  'form',         // Form/input pages
  'utility',      // Utility pages (404, auth, etc.)
  'api',          // API routes (excluded from visual audits)
  'static',       // Static asset routes
]);
export type RouteType = z.infer<typeof RouteTypeSchema>;

/**
 * Route discovery source - how the route was found.
 */
export const RouteSourceSchema = z.enum([
  'filesystem',   // Scanned from app/pages directory
  'config',       // Defined in config file
  'sitemap',      // Found in existing sitemap.xml
  'manual',       // Manually specified
]);
export type RouteSource = z.infer<typeof RouteSourceSchema>;

/**
 * A discovered or defined route in the project.
 */
export const RouteEntrySchema = z.object({
  /** Route path (e.g., '/', '/about', '/blog/[slug]') */
  path: z.string().min(1),
  /** Human-readable name */
  name: z.string().optional(),
  /** Route type classification */
  type: RouteTypeSchema,
  /** How this route was discovered */
  source: RouteSourceSchema,
  /** File path that defines this route (relative to project root) */
  filePath: z.string().optional(),
  /** Whether this route is dynamic (has path parameters) */
  isDynamic: z.boolean().default(false),
  /** Path parameters for dynamic routes */
  params: z.array(z.string()).optional(),
  /** SEO metadata hints */
  seoHints: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    canonical: z.string().optional(),
  }).optional(),
  /** Additional metadata */
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type RouteEntry = z.infer<typeof RouteEntrySchema>;

/**
 * Complete route inventory for a project.
 */
export const RouteInventorySchema = z.object({
  /** Schema version for forward compatibility */
  schemaVersion: z.number().int().positive().default(1),
  /** Project root path */
  projectRoot: z.string(),
  /** Routes discovered/defined */
  routes: z.array(RouteEntrySchema),
  /** Timestamp when inventory was generated */
  generatedAt: z.string().datetime(),
  /** Sources used for discovery */
  sources: z.array(RouteSourceSchema),
});
export type RouteInventory = z.infer<typeof RouteInventorySchema>;

// ============================================================================
// Sitemap Types
// ============================================================================

/**
 * A page entry in the sitemap with navigation context.
 */
export const SitemapPageSchema = z.object({
  /** Route path */
  path: z.string().min(1),
  /** Page title */
  title: z.string(),
  /** Short description */
  description: z.string().optional(),
  /** Parent path for hierarchy (null for root) */
  parentPath: z.string().nullable(),
  /** Navigation order within parent */
  order: z.number().int().min(0).default(0),
  /** Whether page appears in main navigation */
  inMainNav: z.boolean().default(false),
  /** Whether page appears in footer */
  inFooter: z.boolean().default(false),
  /** Route type */
  type: RouteTypeSchema,
  /** Priority for sitemap.xml (0.0-1.0) */
  priority: z.number().min(0).max(1).default(0.5),
  /** Change frequency hint */
  changeFrequency: z.enum(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']).optional(),
});
export type SitemapPage = z.infer<typeof SitemapPageSchema>;

/**
 * Sitemap representing site structure (current or proposed).
 */
export const SitemapSchema = z.object({
  /** Schema version */
  schemaVersion: z.number().int().positive().default(1),
  /** Sitemap type */
  type: z.enum(['current', 'proposed']),
  /** Base URL */
  baseUrl: z.string().url().optional(),
  /** Pages in the sitemap */
  pages: z.array(SitemapPageSchema),
  /** Generation timestamp */
  generatedAt: z.string().datetime(),
  /** Rationale for proposed changes (for proposed sitemaps) */
  rationale: z.string().optional(),
});
export type Sitemap = z.infer<typeof SitemapSchema>;

// ============================================================================
// Page Spec Types
// ============================================================================

/**
 * Content block type for page sections.
 */
export const ContentBlockTypeSchema = z.enum([
  'hero',           // Hero section
  'features',       // Feature grid/list
  'testimonials',   // Testimonial section
  'pricing',        // Pricing table
  'cta',            // Call-to-action section
  'faq',            // FAQ accordion
  'contact',        // Contact form
  'text',           // Rich text content
  'media',          // Image/video gallery
  'stats',          // Statistics/metrics
  'team',           // Team members
  'timeline',       // Timeline/process
  'comparison',     // Comparison table
  'custom',         // Custom section
]);
export type ContentBlockType = z.infer<typeof ContentBlockTypeSchema>;

/**
 * A content block/section within a page.
 */
export const ContentBlockSchema = z.object({
  /** Block identifier */
  id: z.string().min(1),
  /** Block type */
  type: ContentBlockTypeSchema,
  /** Section heading */
  heading: z.string().optional(),
  /** Section subheading */
  subheading: z.string().optional(),
  /** Content requirements/guidelines */
  contentGuidelines: z.string().optional(),
  /** Order within page */
  order: z.number().int().min(0),
  /** Whether block is required */
  required: z.boolean().default(true),
  /** Associated asset IDs */
  assetIds: z.array(z.string()).optional(),
});
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

/**
 * Call-to-action specification.
 */
export const CTASpecSchema = z.object({
  /** CTA identifier */
  id: z.string().min(1),
  /** CTA text */
  text: z.string(),
  /** Target URL or action */
  target: z.string(),
  /** CTA priority (primary, secondary, tertiary) */
  priority: z.enum(['primary', 'secondary', 'tertiary']),
  /** Placement hint */
  placement: z.string().optional(),
});
export type CTASpec = z.infer<typeof CTASpecSchema>;

/**
 * SEO requirements for a page.
 */
export const SEORequirementsSchema = z.object({
  /** Title tag template */
  titleTemplate: z.string(),
  /** Meta description */
  description: z.string(),
  /** Primary keywords */
  keywords: z.array(z.string()).optional(),
  /** Canonical URL pattern */
  canonicalPattern: z.string().optional(),
  /** Open Graph title */
  ogTitle: z.string().optional(),
  /** Open Graph description */
  ogDescription: z.string().optional(),
  /** Open Graph image asset ID */
  ogImageAssetId: z.string().optional(),
  /** Twitter card type */
  twitterCard: z.enum(['summary', 'summary_large_image', 'app', 'player']).optional(),
  /** Structured data types to include */
  structuredDataTypes: z.array(z.string()).optional(),
});
export type SEORequirements = z.infer<typeof SEORequirementsSchema>;

/**
 * Complete page specification.
 */
export const PageSpecSchema = z.object({
  /** Page route path */
  path: z.string().min(1),
  /** Page title */
  title: z.string(),
  /** Page purpose description */
  purpose: z.string(),
  /** Route type */
  type: RouteTypeSchema,
  /** Content blocks/sections */
  sections: z.array(ContentBlockSchema),
  /** Primary CTA (required) */
  primaryCTA: CTASpecSchema,
  /** Secondary CTAs */
  secondaryCTAs: z.array(CTASpecSchema).optional(),
  /** SEO requirements */
  seo: SEORequirementsSchema,
  /** Content requirements summary */
  contentRequirements: z.string().optional(),
  /** Design notes */
  designNotes: z.string().optional(),
  /** Associated asset IDs for the page */
  assetIds: z.array(z.string()).optional(),
  /** Dependencies on other pages */
  dependencies: z.array(z.string()).optional(),
});
export type PageSpec = z.infer<typeof PageSpecSchema>;

// ============================================================================
// Asset Spec Types
// ============================================================================

/**
 * Asset type classification.
 */
export const AssetTypeSchema = z.enum([
  'image',          // Static image
  'illustration',   // Custom illustration
  'icon',           // Icon/symbol
  'video',          // Video content
  'animation',      // Animated content (Lottie, etc.)
  'document',       // PDF or document
]);
export type AssetType = z.infer<typeof AssetTypeSchema>;

/**
 * Asset generation model hint.
 * IMPORTANT: This is a HINT only - Gemini is not called during analysis.
 * Asset generation happens ONLY when explicitly instructed.
 *
 * Model IDs (as of January 2026):
 * - Nano Banana: gemini-2.5-flash-image (fast, efficient)
 * - Nano Banana Pro: gemini-3-pro-image-preview (professional 4K, 14 ref images)
 * - Veo 3.1: veo-3.1-generate-preview (high-quality video with native audio)
 * - Veo 3.1 Fast: veo-3.1-fast-generate-preview (speed-optimized video)
 */
export const AssetModelHintSchema = z.enum([
  'nano-banana',        // Gemini 2.5 Flash Image - fast, efficient image generation
  'nano-banana-pro',    // Gemini 3 Pro Image - professional 4K images, identity consistency
  'veo-3.1',            // Veo 3.1 - high-quality video with native audio
  'veo-3.1-fast',       // Veo 3.1 Fast - speed-optimized video generation
  'manual',             // Manual creation required
  'stock',              // Stock asset recommended
  'existing',           // Use existing asset
  // Legacy aliases (deprecated, will be removed)
  'gemini-imagen',      // @deprecated Use 'nano-banana-pro' instead
  'gemini-veo',         // @deprecated Use 'veo-3.1' instead
]);
export type AssetModelHint = z.infer<typeof AssetModelHintSchema>;

/**
 * Image dimension constraints.
 */
export const ImageDimensionsSchema = z.object({
  /** Width in pixels */
  width: z.number().int().positive(),
  /** Height in pixels */
  height: z.number().int().positive(),
  /** Aspect ratio (e.g., '16:9', '1:1') */
  aspectRatio: z.string().optional(),
});
export type ImageDimensions = z.infer<typeof ImageDimensionsSchema>;

/**
 * Asset specification for generation or sourcing.
 *
 * IMPORTANT POLICY:
 * - generationPrompt is a STRING containing a prompt template
 * - Gemini is NOT called during analysis or planning
 * - Asset generation happens ONLY when explicitly requested
 * - No API keys are stored in asset specs
 */
export const AssetSpecSchema = z.object({
  /** Asset identifier */
  id: z.string().min(1),
  /** Asset type */
  type: AssetTypeSchema,
  /** Human-readable name */
  name: z.string(),
  /** Description of what the asset should show */
  description: z.string(),
  /**
   * Generation prompt template for AI models.
   * This is a STRING ONLY - no API calls are made during planning.
   * The prompt will be used later when asset generation is explicitly triggered.
   */
  generationPrompt: z.string().optional(),
  /**
   * Model hint for generation (not an API call - just a recommendation).
   * Actual model selection happens at generation time, not planning time.
   */
  modelHint: AssetModelHintSchema.default('manual'),
  /** Alt text for accessibility */
  altText: z.string(),
  /** Dimension constraints */
  dimensions: ImageDimensionsSchema.optional(),
  /** Style guidance */
  styleGuidance: z.string().optional(),
  /** Brand/theme constraints */
  brandConstraints: z.array(z.string()).optional(),
  /** Page paths where this asset is used */
  usedOnPages: z.array(z.string()),
  /** Priority for generation */
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  /** Existing asset path if reusing */
  existingPath: z.string().optional(),
  /** Stock asset suggestion if applicable */
  stockSuggestion: z.string().optional(),
});
export type AssetSpec = z.infer<typeof AssetSpecSchema>;

// ============================================================================
// Site Improvement Plan Types
// ============================================================================

/**
 * Complete site improvement plan combining all components.
 */
export const SiteImprovementPlanSchema = z.object({
  /** Schema version */
  schemaVersion: z.number().int().positive().default(1),
  /** Plan identifier */
  id: z.string().min(1),
  /** Plan title */
  title: z.string(),
  /** Plan description */
  description: z.string(),
  /** Route inventory */
  routeInventory: RouteInventorySchema,
  /** Current sitemap */
  currentSitemap: SitemapSchema,
  /** Proposed sitemap */
  proposedSitemap: SitemapSchema,
  /** Page specifications for proposed sitemap */
  pageSpecs: z.array(PageSpecSchema),
  /** Asset specifications */
  assetSpecs: z.array(AssetSpecSchema),
  /** Plan rationale summary */
  rationale: z.string(),
  /** Creation timestamp */
  createdAt: z.string().datetime(),
  /** Last updated timestamp */
  updatedAt: z.string().datetime(),
  /**
   * POLICY ENFORCEMENT FIELD
   * Must be 'prompts-only' to indicate Gemini is used ONLY for prompt generation.
   * No Gemini API calls are made during analysis.
   */
  geminiPolicy: z.literal('prompts-only'),
});
export type SiteImprovementPlan = z.infer<typeof SiteImprovementPlanSchema>;

// ============================================================================
// Validation Helpers
// ============================================================================

/**
 * Forbidden patterns that indicate API key storage attempts.
 * These patterns are rejected to enforce the "no API keys in specs" policy.
 */
const FORBIDDEN_FIELD_PATTERNS = [
  /api[_-]?key/i,
  /secret[_-]?key/i,
  /access[_-]?token/i,
  /bearer[_-]?token/i,
  /auth[_-]?token/i,
  /gemini[_-]?key/i,
  /google[_-]?key/i,
  /anthropic[_-]?key/i,
  /openai[_-]?key/i,
];

/**
 * Validates that an object doesn't contain forbidden field patterns.
 * @param obj - Object to validate
 * @returns True if object is safe, false if it contains forbidden patterns
 */
export function validateNoApiKeys(obj: unknown): boolean {
  if (obj === null || obj === undefined) return true;

  if (typeof obj === 'string') {
    // Check if the string looks like it's trying to store a key
    for (const pattern of FORBIDDEN_FIELD_PATTERNS) {
      if (pattern.test(obj)) {
        return false;
      }
    }
    return true;
  }

  if (typeof obj !== 'object') return true;

  if (Array.isArray(obj)) {
    return obj.every(validateNoApiKeys);
  }

  for (const [key, value] of Object.entries(obj)) {
    // Check field names
    for (const pattern of FORBIDDEN_FIELD_PATTERNS) {
      if (pattern.test(key)) {
        return false;
      }
    }
    // Recursively check values
    if (!validateNoApiKeys(value)) {
      return false;
    }
  }

  return true;
}

/**
 * Validates an AssetSpec and ensures it doesn't imply API calls.
 * @param spec - Asset spec to validate
 * @throws Error if spec contains forbidden patterns
 */
export function validateAssetSpec(spec: unknown): AssetSpec {
  const parsed = AssetSpecSchema.parse(spec);

  // Additional validation: ensure no API key patterns
  if (!validateNoApiKeys(parsed)) {
    throw new Error(
      'AssetSpec validation failed: Contains forbidden patterns that could imply API key storage. ' +
      'Asset specs should only contain prompts (strings) and model hints, not actual API credentials.'
    );
  }

  return parsed;
}

/**
 * Validates a SiteImprovementPlan and ensures compliance with policies.
 * @param plan - Plan to validate
 * @throws Error if plan violates policies
 */
export function validateSiteImprovementPlan(plan: unknown): SiteImprovementPlan {
  const parsed = SiteImprovementPlanSchema.parse(plan);

  // Ensure geminiPolicy is correct
  if (parsed.geminiPolicy !== 'prompts-only') {
    throw new Error(
      'SiteImprovementPlan must have geminiPolicy set to "prompts-only". ' +
      'Gemini is used only for generating assets when explicitly instructed.'
    );
  }

  // Validate no API keys in the plan
  if (!validateNoApiKeys(parsed)) {
    throw new Error(
      'SiteImprovementPlan validation failed: Contains patterns that could imply API key storage or direct API calls. ' +
      'Plans should only contain prompts and model hints.'
    );
  }

  // Validate all asset specs
  for (const assetSpec of parsed.assetSpecs) {
    validateAssetSpec(assetSpec);
  }

  return parsed;
}

// ============================================================================
// Sitemap Editor Types
// ============================================================================

/**
 * Type of user modification to the sitemap.
 */
export const SitemapModificationTypeSchema = z.enum([
  'add',      // User added a new page
  'remove',   // User removed a page
  'edit',     // User edited page properties
  'reorder',  // User changed page order/hierarchy
]);
export type SitemapModificationType = z.infer<typeof SitemapModificationTypeSchema>;

/**
 * A single user modification to the sitemap.
 */
export const SitemapUserModificationSchema = z.object({
  /** Unique ID for this modification */
  id: z.string().min(1),
  /** Type of modification */
  type: SitemapModificationTypeSchema,
  /** Path of the affected page */
  path: z.string().min(1),
  /** Original page data (for edit/remove) */
  originalData: SitemapPageSchema.optional(),
  /** New page data (for add/edit) */
  newData: SitemapPageSchema.partial().optional(),
  /** Timestamp when modification was made */
  timestamp: z.string().datetime(),
  /** Optional user note explaining the change */
  userNote: z.string().optional(),
});
export type SitemapUserModification = z.infer<typeof SitemapUserModificationSchema>;

/**
 * Status of the proposed sitemap review.
 */
export const SitemapReviewStatusSchema = z.enum([
  'pending',    // Not yet reviewed
  'reviewing',  // User is actively reviewing
  'approved',   // User approved the sitemap
  'modified',   // User made changes and approved
]);
export type SitemapReviewStatus = z.infer<typeof SitemapReviewStatusSchema>;

/**
 * Proposed sitemap with user edits tracking.
 */
export const ProposedSitemapWithEditsSchema = z.object({
  /** The original AI-proposed sitemap */
  original: SitemapSchema,
  /** The current sitemap (with user edits applied) */
  current: SitemapSchema,
  /** List of user modifications */
  userModifications: z.array(SitemapUserModificationSchema),
  /** Review status */
  status: SitemapReviewStatusSchema.default('pending'),
  /** When the sitemap was first generated */
  generatedAt: z.string().datetime(),
  /** When the sitemap was last modified by user */
  lastModifiedAt: z.string().datetime().optional(),
  /** When the sitemap was approved */
  approvedAt: z.string().datetime().optional(),
  /** Whether changes require plan regeneration */
  requiresRegeneration: z.boolean().default(false),
});
export type ProposedSitemapWithEdits = z.infer<typeof ProposedSitemapWithEditsSchema>;

/**
 * Summary of sitemap changes for display.
 */
export const SitemapChangesSummarySchema = z.object({
  /** Number of pages added */
  pagesAdded: z.number().int().min(0),
  /** Number of pages removed */
  pagesRemoved: z.number().int().min(0),
  /** Number of pages edited */
  pagesEdited: z.number().int().min(0),
  /** Number of pages reordered */
  pagesReordered: z.number().int().min(0),
  /** Total original pages */
  originalPageCount: z.number().int().min(0),
  /** Total current pages */
  currentPageCount: z.number().int().min(0),
  /** Whether there are any changes */
  hasChanges: z.boolean(),
});
export type SitemapChangesSummary = z.infer<typeof SitemapChangesSummarySchema>;

/**
 * Input for adding a new page to the sitemap.
 */
export const AddPageInputSchema = z.object({
  /** Page path (required) */
  path: z.string().min(1).regex(/^\//, 'Path must start with /'),
  /** Page title */
  title: z.string().min(1),
  /** Page type */
  type: RouteTypeSchema,
  /** Parent page path (null for top-level) */
  parentPath: z.string().nullable().default(null),
  /** Description */
  description: z.string().optional(),
  /** Include in main navigation */
  inMainNav: z.boolean().default(false),
  /** Include in footer */
  inFooter: z.boolean().default(false),
  /** Priority (0-1) */
  priority: z.number().min(0).max(1).default(0.5),
  /** User note */
  userNote: z.string().optional(),
});
export type AddPageInput = z.infer<typeof AddPageInputSchema>;

/**
 * Input for editing an existing page.
 */
export const EditPageInputSchema = z.object({
  /** Path of the page to edit */
  path: z.string().min(1),
  /** Updated fields */
  updates: SitemapPageSchema.partial().omit({ path: true }),
  /** User note */
  userNote: z.string().optional(),
});
export type EditPageInput = z.infer<typeof EditPageInputSchema>;

/**
 * Input for removing a page.
 */
export const RemovePageInputSchema = z.object({
  /** Path of the page to remove */
  path: z.string().min(1),
  /** User note explaining removal */
  userNote: z.string().optional(),
});
export type RemovePageInput = z.infer<typeof RemovePageInputSchema>;

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Creates a route entry with sensible defaults.
 */
export function createRouteEntry(
  path: string,
  type: RouteType,
  source: RouteSource,
  options?: Partial<RouteEntry>
): RouteEntry {
  return RouteEntrySchema.parse({
    path,
    type,
    source,
    ...options,
  });
}

/**
 * Creates a sitemap page entry.
 */
export function createSitemapPage(
  path: string,
  title: string,
  type: RouteType,
  options?: Partial<SitemapPage>
): SitemapPage {
  return SitemapPageSchema.parse({
    path,
    title,
    parentPath: null,
    type,
    ...options,
  });
}

/**
 * Creates a content block for a page spec.
 */
export function createContentBlock(
  id: string,
  type: ContentBlockType,
  order: number,
  options?: Partial<ContentBlock>
): ContentBlock {
  return ContentBlockSchema.parse({
    id,
    type,
    order,
    ...options,
  });
}

/**
 * Creates a CTA specification.
 */
export function createCTASpec(
  id: string,
  text: string,
  target: string,
  priority: 'primary' | 'secondary' | 'tertiary'
): CTASpec {
  return CTASpecSchema.parse({
    id,
    text,
    target,
    priority,
  });
}

/**
 * Creates an asset spec with PROMPT ONLY (no API call).
 */
export function createAssetSpec(
  id: string,
  type: AssetType,
  name: string,
  description: string,
  altText: string,
  usedOnPages: string[],
  options?: Partial<Omit<AssetSpec, 'id' | 'type' | 'name' | 'description' | 'altText' | 'usedOnPages'>>
): AssetSpec {
  return validateAssetSpec({
    id,
    type,
    name,
    description,
    altText,
    usedOnPages,
    modelHint: 'manual', // Safe default
    ...options,
  });
}

// ============================================================================
// Sitemap Editor Factory Functions
// ============================================================================

/**
 * Creates a sitemap user modification record.
 */
export function createSitemapModification(
  type: SitemapModificationType,
  path: string,
  options?: {
    originalData?: SitemapPage;
    newData?: Partial<SitemapPage>;
    userNote?: string;
  }
): SitemapUserModification {
  return SitemapUserModificationSchema.parse({
    id: `mod-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    type,
    path,
    timestamp: new Date().toISOString(),
    ...options,
  });
}

/**
 * Creates a proposed sitemap with edits container.
 */
export function createProposedSitemapWithEdits(
  proposedSitemap: Sitemap
): ProposedSitemapWithEdits {
  return ProposedSitemapWithEditsSchema.parse({
    original: proposedSitemap,
    current: { ...proposedSitemap },
    userModifications: [],
    status: 'pending',
    generatedAt: new Date().toISOString(),
    requiresRegeneration: false,
  });
}

/**
 * Calculates a summary of sitemap changes.
 */
export function calculateSitemapChangesSummary(
  sitemapWithEdits: ProposedSitemapWithEdits
): SitemapChangesSummary {
  const modifications = sitemapWithEdits.userModifications;

  return SitemapChangesSummarySchema.parse({
    pagesAdded: modifications.filter(m => m.type === 'add').length,
    pagesRemoved: modifications.filter(m => m.type === 'remove').length,
    pagesEdited: modifications.filter(m => m.type === 'edit').length,
    pagesReordered: modifications.filter(m => m.type === 'reorder').length,
    originalPageCount: sitemapWithEdits.original.pages.length,
    currentPageCount: sitemapWithEdits.current.pages.length,
    hasChanges: modifications.length > 0,
  });
}
