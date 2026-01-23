/**
 * DesignForge Clone Types
 *
 * Types for the website cloning feature.
 *
 * @module designforge/lib/types/clone
 */

import { z } from 'zod';

// =============================================================================
// Clone Status
// =============================================================================

export const CloneStatusSchema = z.enum([
  'pending',
  'crawling',
  'extracting',
  'downloading-assets',
  'generating',
  'verifying',
  'ready',
  'failed',
]);
export type CloneStatus = z.infer<typeof CloneStatusSchema>;

// =============================================================================
// Clone Configuration
// =============================================================================

export const CloneConfigSchema = z.object({
  /** Source URL to clone */
  sourceUrl: z.string().url(),
  /** Maximum pages to crawl (default: 50) */
  maxPages: z.number().int().min(1).max(500).default(50),
  /** Maximum crawl depth (default: 3) */
  maxDepth: z.number().int().min(1).max(10).default(3),

  // Asset handling
  /** Download assets */
  downloadAssets: z.boolean().default(true),
  /** Asset types to download */
  assetTypes: z.array(z.enum(['image', 'font', 'document', 'video', 'audio'])).default(['image', 'font']),
  /** Maximum asset size in bytes (default: 10MB) */
  maxAssetSize: z.number().int().positive().default(10 * 1024 * 1024),
  /** Optimize downloaded images */
  optimizeImages: z.boolean().default(true),

  // Content extraction
  /** Extract copy/text content */
  extractCopy: z.boolean().default(true),
  /** Extract CSS styles */
  extractStyles: z.boolean().default(true),
  /** Extract form structures */
  extractForms: z.boolean().default(true),
  /** Extract SEO metadata */
  extractMetadata: z.boolean().default(true),

  // Generation
  /** Target framework for code generation */
  targetFramework: z.enum(['nextjs-app']).default('nextjs-app'),
  /** Use TypeScript */
  typescript: z.boolean().default(true),
  /** Use Tailwind CSS */
  tailwind: z.boolean().default(true),

  // Verification
  /** Screenshot comparison threshold (0-100, default: 85) */
  verificationThreshold: z.number().min(0).max(100).default(85),
  /** Enable visual verification */
  enableVerification: z.boolean().default(true),
});
export type CloneConfig = z.infer<typeof CloneConfigSchema>;

// =============================================================================
// Clone Progress
// =============================================================================

export const CloneProgressSchema = z.object({
  /** Current status */
  status: CloneStatusSchema,
  /** Current phase */
  phase: z.string(),
  /** Progress percentage (0-100) */
  progress: z.number().min(0).max(100),
  /** Current task description */
  message: z.string(),
  /** Pages discovered */
  pagesDiscovered: z.number().int().nonnegative().default(0),
  /** Pages processed */
  pagesProcessed: z.number().int().nonnegative().default(0),
  /** Assets downloaded */
  assetsDownloaded: z.number().int().nonnegative().default(0),
  /** Assets total */
  assetsTotal: z.number().int().nonnegative().default(0),
  /** Error message if failed */
  error: z.string().optional(),
});
export type CloneProgress = z.infer<typeof CloneProgressSchema>;

// =============================================================================
// Extracted Page
// =============================================================================

export const ExtractedPageSchema = z.object({
  /** Page ID */
  id: z.string(),
  /** Page URL */
  url: z.string().url(),
  /** Page path */
  path: z.string(),
  /** Page title */
  title: z.string(),
  /** Page type */
  type: z.enum(['landing', 'content', 'listing', 'detail', 'form', 'utility', 'blog', 'unknown']),
  /** Depth from root */
  depth: z.number().int().nonnegative(),

  // Content
  /** HTML content */
  html: z.string().optional(),
  /** Plain text content */
  text: z.string().optional(),
  /** Copy blocks */
  copyBlocks: z.array(z.object({
    id: z.string(),
    type: z.enum(['heading', 'paragraph', 'list', 'quote', 'cta', 'label']),
    content: z.string(),
    element: z.string().optional(),
    selector: z.string().optional(),
  })).optional(),

  // Structure
  /** Page sections */
  sections: z.array(z.object({
    id: z.string(),
    type: z.string(),
    selector: z.string().optional(),
    content: z.string().optional(),
    children: z.array(z.any()).optional(),
  })).optional(),

  // Forms
  /** Form structures */
  forms: z.array(z.object({
    action: z.string(),
    method: z.string(),
    fields: z.array(z.object({
      name: z.string(),
      type: z.string(),
      label: z.string().optional(),
      placeholder: z.string().optional(),
      required: z.boolean().optional(),
      options: z.array(z.string()).optional(),
    })),
  })).optional(),

  // Assets
  /** Images on page */
  images: z.array(z.object({
    src: z.string(),
    alt: z.string().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    localPath: z.string().optional(),
  })).optional(),

  // Metadata
  /** SEO metadata */
  metadata: z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    keywords: z.array(z.string()).optional(),
    canonical: z.string().optional(),
    robots: z.string().optional(),
    openGraph: z.record(z.string()).optional(),
    twitter: z.record(z.string()).optional(),
    structuredData: z.array(z.any()).optional(),
  }).optional(),

  /** Extraction timestamp */
  extractedAt: z.string().datetime(),
});
export type ExtractedPage = z.infer<typeof ExtractedPageSchema>;

// =============================================================================
// Extracted Brand
// =============================================================================

export const ExtractedBrandSchema = z.object({
  /** Primary colors */
  colors: z.object({
    primary: z.array(z.string()),
    secondary: z.array(z.string()),
    accent: z.array(z.string()),
    neutral: z.array(z.string()),
    background: z.array(z.string()),
    text: z.array(z.string()),
  }),

  /** Typography */
  typography: z.object({
    /** Font families */
    fonts: z.array(z.object({
      family: z.string(),
      weights: z.array(z.number()),
      source: z.enum(['google', 'custom', 'system']).optional(),
      url: z.string().optional(),
    })),
    /** Heading styles */
    headings: z.record(z.object({
      fontFamily: z.string().optional(),
      fontSize: z.string(),
      fontWeight: z.string().optional(),
      lineHeight: z.string().optional(),
      letterSpacing: z.string().optional(),
    })).optional(),
    /** Body text style */
    body: z.object({
      fontFamily: z.string().optional(),
      fontSize: z.string(),
      fontWeight: z.string().optional(),
      lineHeight: z.string().optional(),
    }).optional(),
  }),

  /** Logo */
  logo: z.object({
    src: z.string(),
    alt: z.string().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    localPath: z.string().optional(),
    variants: z.array(z.object({
      src: z.string(),
      type: z.enum(['primary', 'dark', 'light', 'icon', 'wordmark']),
    })).optional(),
  }).optional(),

  /** Favicon */
  favicon: z.string().optional(),

  /** CSS Variables */
  cssVariables: z.record(z.string()),

  /** Spacing scale */
  spacing: z.record(z.string()).optional(),

  /** Border radius */
  borderRadius: z.record(z.string()).optional(),

  /** Shadows */
  shadows: z.record(z.string()).optional(),
});
export type ExtractedBrand = z.infer<typeof ExtractedBrandSchema>;

// =============================================================================
// Downloaded Asset
// =============================================================================

export const DownloadedAssetSchema = z.object({
  /** Asset ID (content hash) */
  id: z.string(),
  /** Original URL */
  originalUrl: z.string(),
  /** Asset type */
  type: z.enum(['image', 'font', 'document', 'video', 'audio', 'other']),
  /** Local file path */
  localPath: z.string(),
  /** File size in bytes */
  sizeBytes: z.number().int().nonnegative(),
  /** MIME type */
  mimeType: z.string().optional(),
  /** Content hash (SHA-256) */
  contentHash: z.string(),
  /** Pages referencing this asset */
  referencedBy: z.array(z.string()),
  /** Download timestamp */
  downloadedAt: z.string().datetime(),
  /** Whether optimized */
  optimized: z.boolean().default(false),
  /** Original size before optimization */
  originalSizeBytes: z.number().int().nonnegative().optional(),
});
export type DownloadedAsset = z.infer<typeof DownloadedAssetSchema>;

// =============================================================================
// Asset Manifest
// =============================================================================

export const AssetManifestSchema = z.object({
  /** Clone ID */
  cloneId: z.string(),
  /** Total assets */
  totalAssets: z.number().int().nonnegative(),
  /** Total size in bytes */
  totalSizeBytes: z.number().int().nonnegative(),
  /** Assets by type */
  byType: z.record(z.number().int().nonnegative()),
  /** All assets */
  assets: z.array(DownloadedAssetSchema),
  /** URL to local path mapping */
  urlMapping: z.record(z.string()),
  /** Generated at */
  generatedAt: z.string().datetime(),
});
export type AssetManifest = z.infer<typeof AssetManifestSchema>;

// =============================================================================
// Clone Metadata
// =============================================================================

export const CloneMetadataSchema = z.object({
  /** Clone ID */
  id: z.string(),
  /** Clone configuration */
  config: CloneConfigSchema,
  /** Clone status */
  status: CloneStatusSchema,
  /** Progress */
  progress: CloneProgressSchema,

  // Source information
  /** Source URL */
  sourceUrl: z.string().url(),
  /** Source domain */
  sourceDomain: z.string(),
  /** Site name (from meta or title) */
  siteName: z.string().optional(),

  // Statistics
  /** Total pages extracted */
  totalPages: z.number().int().nonnegative().default(0),
  /** Total assets downloaded */
  totalAssets: z.number().int().nonnegative().default(0),
  /** Total size in bytes */
  totalSizeBytes: z.number().int().nonnegative().default(0),

  // Verification
  /** Verification passed */
  verificationPassed: z.boolean().optional(),
  /** Average similarity score */
  averageSimilarity: z.number().min(0).max(100).optional(),

  // Timestamps
  /** Created timestamp */
  createdAt: z.string().datetime(),
  /** Started timestamp */
  startedAt: z.string().datetime().optional(),
  /** Completed timestamp */
  completedAt: z.string().datetime().optional(),
  /** Last updated timestamp */
  updatedAt: z.string().datetime(),

  // Error
  /** Error message if failed */
  error: z.string().optional(),
});
export type CloneMetadata = z.infer<typeof CloneMetadataSchema>;

// =============================================================================
// Generated Project
// =============================================================================

export const GeneratedProjectSchema = z.object({
  /** Project name */
  name: z.string(),
  /** Project directory */
  directory: z.string(),
  /** Framework */
  framework: z.enum(['nextjs-app']),
  /** TypeScript */
  typescript: z.boolean(),
  /** Tailwind CSS */
  tailwind: z.boolean(),

  // Files
  /** Generated files */
  files: z.array(z.object({
    path: z.string(),
    type: z.enum(['page', 'component', 'layout', 'style', 'config', 'asset', 'other']),
    sizeBytes: z.number().int().nonnegative(),
  })),

  // Statistics
  /** Total files */
  totalFiles: z.number().int().nonnegative(),
  /** Total size in bytes */
  totalSizeBytes: z.number().int().nonnegative(),
  /** Pages generated */
  pagesGenerated: z.number().int().nonnegative(),
  /** Components extracted */
  componentsExtracted: z.number().int().nonnegative(),

  // Timestamps
  /** Generated at */
  generatedAt: z.string().datetime(),
});
export type GeneratedProject = z.infer<typeof GeneratedProjectSchema>;

// =============================================================================
// Clone State
// =============================================================================

export interface CloneState {
  /** Clone metadata */
  metadata: CloneMetadata;
  /** Extracted pages */
  pages: ExtractedPage[];
  /** Extracted brand */
  brand?: ExtractedBrand;
  /** Asset manifest */
  assetManifest?: AssetManifest;
  /** Generated project info */
  generatedProject?: GeneratedProject;
  /** Verification report */
  verificationReport?: {
    passed: boolean;
    averageSimilarity: number;
    results: Array<{
      pageId: string;
      breakpoint: string;
      similarity: number;
      passed: boolean;
    }>;
  };
}

// =============================================================================
// Clone Events
// =============================================================================

export type CloneEventType =
  | 'clone:created'
  | 'clone:started'
  | 'clone:progress'
  | 'clone:page-extracted'
  | 'clone:asset-downloaded'
  | 'clone:generation-started'
  | 'clone:generation-complete'
  | 'clone:verification-started'
  | 'clone:verification-complete'
  | 'clone:complete'
  | 'clone:failed'
  | 'clone:error';

export interface CloneEvent {
  type: CloneEventType;
  cloneId: string;
  timestamp: string;
  data?: unknown;
}
