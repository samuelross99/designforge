/**
 * DesignForge Brand Kit Types
 *
 * Zod schemas and TypeScript types for Brand Kit management.
 * Supports multiple creation workflows: file import, extraction, and AI inspiration.
 *
 * @module designforge/lib/types/brand-kit
 */

import { z } from 'zod';

// =============================================================================
// Enums and Basic Types
// =============================================================================

/**
 * Source type indicating how the brand kit was created.
 */
export const BrandKitSourceSchema = z.enum([
  'file',      // Imported from file (JSON, YAML, Figma tokens)
  'created',   // Created via extraction from documents/URLs
  'inspired',  // Generated via Huemint/AI inspiration
  'manual',    // Manually entered by user
]);
export type BrandKitSource = z.infer<typeof BrandKitSourceSchema>;

/**
 * Design workflow phases for brand kit evolution.
 * Allows Claude Code and users to track progress through the design process.
 */
export const DesignPhaseSchema = z.enum([
  'initial',                    // Initial creation/import
  'design_recommendations',     // Claude suggests initial improvements
  'enhanced_recommendations',   // Advanced suggestions (gradients, effects)
  'designer',                   // Full editing with Huemint regeneration
  'review',                     // Final review and comparison
]);
export type DesignPhase = z.infer<typeof DesignPhaseSchema>;

/**
 * Design phase metadata for tracking phase-specific changes.
 */
export const DesignPhaseRecordSchema = z.object({
  /** Phase identifier */
  phase: DesignPhaseSchema,
  /** When this phase was entered */
  enteredAt: z.string().datetime(),
  /** When this phase was completed (null if current) */
  completedAt: z.string().datetime().nullable(),
  /** Changes made during this phase */
  changes: z.array(z.object({
    type: z.enum(['color_added', 'color_modified', 'color_removed', 'typography_changed', 'tone_updated', 'constraint_added', 'ai_suggestion_applied']),
    description: z.string(),
    timestamp: z.string().datetime(),
    /** AI model if suggestion came from Claude */
    aiSource: z.string().optional(),
  })),
  /** Notes from user or AI about this phase */
  notes: z.string().optional(),
});
export type DesignPhaseRecord = z.infer<typeof DesignPhaseRecordSchema>;

/**
 * Color role in the brand palette.
 */
export const ColorRoleSchema = z.enum([
  'primary',
  'secondary',
  'accent',
  'neutral',
  'semantic',
  'background',
  'surface',
  'text',
]);
export type ColorRole = z.infer<typeof ColorRoleSchema>;

/**
 * Asset types supported in brand kits.
 */
export const BrandAssetTypeSchema = z.enum([
  'logo',
  'icon',
  'image',
  'document',
  'font',
]);
export type BrandAssetType = z.infer<typeof BrandAssetTypeSchema>;

/**
 * Extraction confidence level for auto-extracted elements.
 */
export const ExtractionConfidenceSchema = z.enum([
  'high',      // Very confident, clear source
  'medium',    // Reasonably confident
  'low',       // Uncertain, needs review
  'manual',    // Manually entered/verified
]);
export type ExtractionConfidence = z.infer<typeof ExtractionConfidenceSchema>;

// =============================================================================
// Brand Kit Color Types
// =============================================================================

/**
 * A color in the brand palette with extraction metadata.
 */
export const BrandKitColorSchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Display name (e.g., "Primary Blue") */
  name: z.string(),
  /** Hex color value */
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Invalid hex color'),
  /** Usage description */
  usage: z.string().optional(),
  /** Color role in the palette */
  role: ColorRoleSchema,
  /** Extraction confidence (if auto-extracted) */
  confidence: ExtractionConfidenceSchema.optional(),
  /** Source of this color (URL, document name, etc.) */
  source: z.string().optional(),
  /** Whether user has verified/approved this color */
  verified: z.boolean().default(false),
});
export type BrandKitColor = z.infer<typeof BrandKitColorSchema>;

// =============================================================================
// Brand Kit Typography Types
// =============================================================================

/**
 * Typography definition with extraction metadata.
 */
export const BrandKitTypographySchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Role in typography scale (e.g., "h1", "body", "caption") */
  role: z.string(),
  /** Font family name */
  fontFamily: z.string(),
  /** Font weight */
  weight: z.string(),
  /** Font size (with units) */
  size: z.string(),
  /** Line height */
  lineHeight: z.string().optional(),
  /** Letter spacing */
  letterSpacing: z.string().optional(),
  /** Usage notes */
  usage: z.string().optional(),
  /** Google Fonts URL if applicable */
  googleFontsUrl: z.string().url().optional(),
  /** Extraction confidence */
  confidence: ExtractionConfidenceSchema.optional(),
  /** Source of this typography info */
  source: z.string().optional(),
  /** Whether user has verified this */
  verified: z.boolean().default(false),
});
export type BrandKitTypography = z.infer<typeof BrandKitTypographySchema>;

// =============================================================================
// Brand Kit Asset Types
// =============================================================================

/**
 * Brand asset (logo, icon, image, document) with metadata.
 */
export const BrandKitAssetSchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Display name */
  name: z.string(),
  /** Asset type */
  type: BrandAssetTypeSchema,
  /** File path relative to brand kit directory */
  filePath: z.string(),
  /** Original filename */
  originalFilename: z.string(),
  /** MIME type */
  mimeType: z.string(),
  /** File size in bytes */
  fileSize: z.number().int().nonnegative(),
  /** Usage notes */
  usage: z.string().optional(),
  /** Variants (e.g., logo-dark, logo-light) */
  variants: z.array(z.string()).optional(),
  /** When this asset was uploaded */
  uploadedAt: z.string().datetime(),
});
export type BrandKitAsset = z.infer<typeof BrandKitAssetSchema>;

// =============================================================================
// Brand Kit Version and History
// =============================================================================

/**
 * A snapshot of the brand kit at a point in time.
 */
export const BrandKitVersionSchema = z.object({
  /** Version identifier */
  id: z.string(),
  /** Version number (e.g., "1.0", "1.1") */
  version: z.string(),
  /** Description of changes in this version */
  description: z.string().optional(),
  /** Design phase when this version was created */
  phase: DesignPhaseSchema.optional(),
  /** When this version was created */
  createdAt: z.string().datetime(),
  /** Who created this version (user or system) */
  createdBy: z.enum(['user', 'system', 'ai-refresh', 'claude-code']),
  /** Snapshot file path */
  snapshotPath: z.string(),
  /** Summary of colors at this version (for quick preview) */
  colorSnapshot: z.array(z.string()).optional(),
});
export type BrandKitVersion = z.infer<typeof BrandKitVersionSchema>;

// =============================================================================
// Extraction Metadata Types
// =============================================================================

/**
 * Information about an extraction source (URL or document).
 */
export const ExtractionSourceSchema = z.object({
  /** Source type */
  type: z.enum(['url', 'pdf', 'pptx', 'image', 'document']),
  /** Source location (URL or file path) */
  location: z.string(),
  /** Original filename if uploaded */
  filename: z.string().optional(),
  /** When this source was processed */
  processedAt: z.string().datetime(),
  /** Number of elements extracted from this source */
  elementsExtracted: z.number().int().nonnegative(),
});
export type ExtractionSource = z.infer<typeof ExtractionSourceSchema>;

/**
 * Metadata about the brand kit extraction/creation process.
 */
export const BrandKitMetadataSchema = z.object({
  /** How this brand kit was created */
  source: BrandKitSourceSchema,
  /** Sources used for extraction (if created from documents/URLs) */
  extractionSources: z.array(ExtractionSourceSchema).optional(),
  /** Import file format (if imported from file) */
  importFormat: z.enum(['json', 'yaml', 'figma-tokens', 'tailwind']).optional(),
  /** Original import file name */
  importFilename: z.string().optional(),
  /** Huemint settings (if generated via inspiration) */
  huemintSettings: z.object({
    mode: z.enum(['transformer', 'diffusion', 'random']),
    temperature: z.string(),
    preset: z.string().optional(),
  }).optional(),
  /** Overall extraction confidence score (0-100) */
  overallConfidence: z.number().min(0).max(100).optional(),
  /** AI model used for extraction/synthesis */
  aiModel: z.string().optional(),
});
export type BrandKitMetadata = z.infer<typeof BrandKitMetadataSchema>;

// =============================================================================
// Main Brand Kit Type
// =============================================================================

/**
 * Complete Brand Kit definition.
 */
export const BrandKitSchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Brand/kit name */
  name: z.string().min(1),
  /** Brand description */
  description: z.string().optional(),
  /** Color palette */
  colors: z.array(BrandKitColorSchema),
  /** Typography scale */
  typography: z.array(BrandKitTypographySchema),
  /** Brand tone/voice keywords */
  tone: z.array(z.string()),
  /** Brand assets (logos, etc.) */
  assets: z.array(BrandKitAssetSchema),
  /** Hard constraints - rules that must be followed */
  constraints: z.array(z.string()),
  /** Soft preferences - guidelines that should be preferred */
  preferences: z.array(z.string()),
  /** Creation/extraction metadata */
  metadata: BrandKitMetadataSchema,
  /** Version history */
  versions: z.array(BrandKitVersionSchema),
  /** Current version number */
  currentVersion: z.string(),
  /** Current design workflow phase */
  currentPhase: DesignPhaseSchema.default('initial'),
  /** History of design phases with changes */
  phaseHistory: z.array(DesignPhaseRecordSchema).default([]),
  /** Projects using this brand kit */
  linkedProjects: z.array(z.string()),
  /** Tags for organization */
  tags: z.array(z.string()),
  /** Whether this is a favorite/pinned kit */
  favorite: z.boolean().default(false),
  /** When the brand kit was created */
  createdAt: z.string().datetime(),
  /** When the brand kit was last updated */
  updatedAt: z.string().datetime(),
});
export type BrandKit = z.infer<typeof BrandKitSchema>;

// =============================================================================
// Huemint API Types
// =============================================================================

/**
 * Huemint API request parameters.
 */
export const HuemintRequestSchema = z.object({
  /** Generation mode */
  mode: z.enum(['transformer', 'diffusion', 'random']),
  /** Number of colors to generate (2-12) */
  num_colors: z.number().int().min(2).max(12),
  /** Temperature for diversity (0-2.4) */
  temperature: z.string(),
  /** Number of results to generate */
  num_results: z.number().int().min(1).max(50),
  /** Adjacency matrix as flat array (contrast requirements) */
  adjacency: z.array(z.string()),
  /** Palette with locked colors or "-" for unlocked */
  palette: z.array(z.string()),
});
export type HuemintRequest = z.infer<typeof HuemintRequestSchema>;

/**
 * Huemint API response.
 */
export const HuemintResponseSchema = z.object({
  results: z.array(z.object({
    palette: z.array(z.string()),
    score: z.number(),
  })),
});
export type HuemintResponse = z.infer<typeof HuemintResponseSchema>;

/**
 * Inspiration preset for quick palette generation.
 */
export const InspirationPresetSchema = z.object({
  /** Preset identifier */
  id: z.string(),
  /** Display name */
  name: z.string(),
  /** Description */
  description: z.string(),
  /** Number of colors in preset */
  colorCount: z.number().int().min(2).max(12),
  /** Default adjacency matrix */
  adjacency: z.array(z.string()),
  /** Color roles for the preset */
  roles: z.array(ColorRoleSchema),
  /** Recommended temperature range */
  temperatureRange: z.object({
    min: z.number(),
    max: z.number(),
    default: z.number(),
  }),
  /** Industry/style tags */
  tags: z.array(z.string()),
});
export type InspirationPreset = z.infer<typeof InspirationPresetSchema>;

// =============================================================================
// Extraction Review Types (for "Create" workflow)
// =============================================================================

/**
 * An extracted element pending user review.
 */
export const ExtractedElementSchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Element type */
  type: z.enum(['color', 'typography', 'asset', 'tone', 'constraint']),
  /** The extracted value */
  value: z.unknown(),
  /** Extraction confidence */
  confidence: ExtractionConfidenceSchema,
  /** Source this was extracted from */
  source: z.string(),
  /** Context/reason for extraction */
  context: z.string().optional(),
  /** Whether user has accepted this element */
  accepted: z.boolean().nullable().default(null),
  /** User notes/modifications */
  userNotes: z.string().optional(),
});
export type ExtractedElement = z.infer<typeof ExtractedElementSchema>;

/**
 * Extraction review session state.
 */
export const ExtractionReviewSessionSchema = z.object({
  /** Session identifier */
  id: z.string(),
  /** Target brand kit name */
  brandKitName: z.string(),
  /** Sources being processed */
  sources: z.array(ExtractionSourceSchema),
  /** Extracted elements pending review */
  elements: z.array(ExtractedElementSchema),
  /** Current status */
  status: z.enum(['processing', 'review', 'completed', 'cancelled']),
  /** Processing progress (0-100) */
  progress: z.number().min(0).max(100),
  /** Error message if failed */
  error: z.string().optional(),
  /** When session was created */
  createdAt: z.string().datetime(),
  /** When session was last updated */
  updatedAt: z.string().datetime(),
});
export type ExtractionReviewSession = z.infer<typeof ExtractionReviewSessionSchema>;

// =============================================================================
// Brand Kit List/Summary Types
// =============================================================================

/**
 * Lightweight brand kit summary for list views.
 */
export const BrandKitSummarySchema = z.object({
  /** Unique identifier */
  id: z.string(),
  /** Brand name */
  name: z.string(),
  /** Primary colors (first 3-5 for preview) */
  previewColors: z.array(z.string()),
  /** Primary font family */
  primaryFont: z.string().optional(),
  /** Number of colors */
  colorCount: z.number().int(),
  /** Has logo asset */
  hasLogo: z.boolean(),
  /** Source type */
  source: BrandKitSourceSchema,
  /** Number of linked projects */
  linkedProjectCount: z.number().int(),
  /** Is favorite */
  favorite: z.boolean(),
  /** Tags */
  tags: z.array(z.string()),
  /** Last updated */
  updatedAt: z.string().datetime(),
});
export type BrandKitSummary = z.infer<typeof BrandKitSummarySchema>;

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create an empty brand kit with defaults.
 */
export const createEmptyBrandKit = (name: string, source: BrandKitSource = 'manual'): BrandKit => {
  const now = new Date().toISOString();
  const id = `brand-kit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  return {
    id,
    name,
    colors: [],
    typography: [],
    tone: [],
    assets: [],
    constraints: [],
    preferences: [],
    metadata: {
      source,
    },
    versions: [],
    currentVersion: '1.0.0',
    currentPhase: 'initial',
    phaseHistory: [{
      phase: 'initial',
      enteredAt: now,
      completedAt: null,
      changes: [],
    }],
    linkedProjects: [],
    tags: [],
    favorite: false,
    createdAt: now,
    updatedAt: now,
  };
};

/**
 * Transition a brand kit to a new design phase.
 */
export const transitionToPhase = (
  brandKit: BrandKit,
  newPhase: DesignPhase,
  notes?: string
): BrandKit => {
  const now = new Date().toISOString();

  // Complete the current phase
  const updatedHistory = brandKit.phaseHistory.map((record, index) => {
    if (index === brandKit.phaseHistory.length - 1 && record.completedAt === null) {
      return { ...record, completedAt: now };
    }
    return record;
  });

  // Add new phase record
  updatedHistory.push({
    phase: newPhase,
    enteredAt: now,
    completedAt: null,
    changes: [],
    notes,
  });

  return {
    ...brandKit,
    currentPhase: newPhase,
    phaseHistory: updatedHistory,
    updatedAt: now,
  };
};

/**
 * Record a change in the current design phase.
 */
export const recordPhaseChange = (
  brandKit: BrandKit,
  changeType: DesignPhaseRecord['changes'][number]['type'],
  description: string,
  aiSource?: string
): BrandKit => {
  const now = new Date().toISOString();

  const updatedHistory = brandKit.phaseHistory.map((record, index) => {
    if (index === brandKit.phaseHistory.length - 1) {
      return {
        ...record,
        changes: [
          ...record.changes,
          {
            type: changeType,
            description,
            timestamp: now,
            ...(aiSource && { aiSource }),
          },
        ],
      };
    }
    return record;
  });

  return {
    ...brandKit,
    phaseHistory: updatedHistory,
    updatedAt: now,
  };
};

/**
 * Create a brand kit color entry.
 */
export const createBrandKitColor = (
  name: string,
  hex: string,
  role: ColorRole,
  options?: Partial<BrandKitColor>
): BrandKitColor => ({
  id: `color-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  name,
  hex,
  role,
  verified: false,
  ...options,
});

/**
 * Create a brand kit typography entry.
 */
export const createBrandKitTypography = (
  role: string,
  fontFamily: string,
  weight: string,
  size: string,
  options?: Partial<BrandKitTypography>
): BrandKitTypography => ({
  id: `typo-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  role,
  fontFamily,
  weight,
  size,
  verified: false,
  ...options,
});

/**
 * Generate adjacency matrix for Huemint based on color count and contrast requirements.
 */
export const generateAdjacencyMatrix = (
  colorCount: number,
  contrastLevel: 'low' | 'medium' | 'high' = 'medium'
): string[] => {
  const contrastValues = {
    low: { min: 20, max: 40 },
    medium: { min: 40, max: 65 },
    high: { min: 60, max: 85 },
  };
  const { min, max } = contrastValues[contrastLevel];

  const matrix: string[] = [];
  for (let i = 0; i < colorCount; i++) {
    for (let j = 0; j < colorCount; j++) {
      if (i === j) {
        matrix.push('0');
      } else {
        // Generate a contrast value within the range
        const contrast = Math.floor(min + Math.random() * (max - min));
        matrix.push(contrast.toString());
      }
    }
  }
  return matrix;
};

// =============================================================================
// Default Inspiration Presets
// =============================================================================

export const DEFAULT_INSPIRATION_PRESETS: InspirationPreset[] = [
  {
    id: 'corporate',
    name: 'Corporate',
    description: 'Professional and trustworthy palette for business applications',
    colorCount: 5,
    adjacency: ['0', '65', '45', '65', '45', '65', '0', '45', '55', '35', '45', '45', '0', '45', '55', '65', '55', '45', '0', '45', '45', '35', '55', '45', '0'],
    roles: ['primary', 'secondary', 'accent', 'neutral', 'background'],
    temperatureRange: { min: 0.5, max: 1.2, default: 0.8 },
    tags: ['business', 'professional', 'trustworthy'],
  },
  {
    id: 'playful',
    name: 'Playful',
    description: 'Vibrant and energetic palette for consumer apps',
    colorCount: 6,
    adjacency: ['0', '70', '60', '70', '50', '40', '70', '0', '55', '65', '45', '35', '60', '55', '0', '60', '50', '45', '70', '65', '60', '0', '55', '40', '50', '45', '50', '55', '0', '60', '40', '35', '45', '40', '60', '0'],
    roles: ['primary', 'secondary', 'accent', 'accent', 'neutral', 'background'],
    temperatureRange: { min: 1.0, max: 2.0, default: 1.5 },
    tags: ['fun', 'energetic', 'consumer'],
  },
  {
    id: 'luxury',
    name: 'Luxury',
    description: 'Sophisticated and elegant palette for premium brands',
    colorCount: 4,
    adjacency: ['0', '55', '40', '70', '55', '0', '50', '60', '40', '50', '0', '55', '70', '60', '55', '0'],
    roles: ['primary', 'accent', 'neutral', 'background'],
    temperatureRange: { min: 0.3, max: 1.0, default: 0.6 },
    tags: ['premium', 'elegant', 'sophisticated'],
  },
  {
    id: 'tech',
    name: 'Tech',
    description: 'Modern and innovative palette for technology products',
    colorCount: 5,
    adjacency: ['0', '60', '50', '65', '45', '60', '0', '45', '55', '40', '50', '45', '0', '50', '55', '65', '55', '50', '0', '50', '45', '40', '55', '50', '0'],
    roles: ['primary', 'secondary', 'accent', 'neutral', 'background'],
    temperatureRange: { min: 0.6, max: 1.4, default: 1.0 },
    tags: ['modern', 'innovative', 'technology'],
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Clean and simple palette with limited colors',
    colorCount: 3,
    adjacency: ['0', '70', '80', '70', '0', '60', '80', '60', '0'],
    roles: ['primary', 'neutral', 'background'],
    temperatureRange: { min: 0.2, max: 0.8, default: 0.5 },
    tags: ['clean', 'simple', 'minimal'],
  },
  {
    id: 'healthcare',
    name: 'Healthcare',
    description: 'Calm and trustworthy palette for healthcare applications',
    colorCount: 5,
    adjacency: ['0', '55', '45', '60', '50', '55', '0', '40', '50', '45', '45', '40', '0', '45', '55', '60', '50', '45', '0', '45', '50', '45', '55', '45', '0'],
    roles: ['primary', 'secondary', 'accent', 'neutral', 'background'],
    temperatureRange: { min: 0.4, max: 1.0, default: 0.7 },
    tags: ['healthcare', 'calm', 'trustworthy'],
  },
];
