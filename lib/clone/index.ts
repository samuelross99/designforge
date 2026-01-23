/**
 * DesignForge Clone Module
 *
 * Website cloning functionality for DesignForge.
 *
 * @module designforge/lib/clone
 */

// =============================================================================
// Clone Manager
// =============================================================================

export {
  CloneManager,
  getCloneManager,
  createCloneManager,
} from './clone-manager';

export type {
  CloneManagerConfig,
  CloneEventHandler,
} from './clone-manager';

// =============================================================================
// Extractors
// =============================================================================

export {
  // Base
  BaseExtractor,
  normalizePath,
  generatePageId,
  isInternalUrl,
  resolveUrl,
  cleanText,
  extractDomain,
  // HTML
  HTMLContentExtractor,
  createHTMLContentExtractor,
  // CSS
  CSSExtractor,
  createCSSExtractor,
  // Brand
  BrandExtractor,
  createBrandExtractor,
  // Metadata
  MetadataExtractor,
  createMetadataExtractor,
  toExtractedPageMetadata,
  // Orchestrator
  ExtractionOrchestrator,
  createExtractionOrchestrator,
  toExtractedPage,
  toExtractedBrand,
} from './extractors';

export type {
  ExtractionContext,
  ExtractionResult,
  ExtractorConfig,
  CopyBlock,
  PageSection,
  FormField,
  ExtractedForm,
  PageImage,
  HTMLContentResult,
  HTMLContentOptions,
  ColorPalette,
  TypographyStyle,
  FontDefinition,
  SpacingScale,
  CSSVariable,
  CSSExtractionResult,
  CSSExtractorOptions,
  LogoCandidate,
  BrandExtractionResult,
  BrandExtractorOptions,
  SEOMetadata,
  OpenGraphData,
  TwitterCardData,
  StructuredDataItem,
  MetadataExtractionResult,
  MetadataExtractorOptions,
  PageExtractionResult,
  SiteExtractionResult,
  ExtractionOrchestratorConfig,
  ExtractionEventType,
  ExtractionEvent,
  ExtractionEventHandler,
} from './extractors';

// =============================================================================
// Assets
// =============================================================================

export {
  // Downloader
  AssetDownloader,
  createAssetDownloader,
  // Deduplicator
  AssetDeduplicator,
  createAssetDeduplicator,
  // Reference Rewriter
  AssetReferenceRewriter,
  createAssetReferenceRewriter,
  nextjsPublicTransform,
  // Manager
  AssetManager,
  createAssetManager,
} from './assets';

export type {
  DownloadOptions,
  DownloadResult,
  AssetDownloaderConfig,
  DeduplicationEntry,
  DeduplicationManifest,
  DeduplicatorConfig,
  UrlMapping,
  RewriteOptions,
  RewriteResult,
  AssetManagerConfig,
  AssetCollectionResult,
  AssetDownloadProgress,
  AssetEventType,
  AssetEvent,
  AssetEventHandler,
} from './assets';

// =============================================================================
// Generators
// =============================================================================

export {
  // Tailwind
  TailwindGenerator,
  createTailwindGenerator,
  // Components
  ComponentExtractor,
  createComponentExtractor,
  // Pages
  PageGenerator,
  createPageGenerator,
  // Next.js
  NextJSGenerator,
  createNextJSGenerator,
} from './generators';

export type {
  TailwindConfig,
  TailwindGeneratorOptions,
  ComponentPattern,
  ComponentType,
  ComponentSample,
  ComponentProp,
  ComponentExtractionResult,
  GeneratedPage,
  PageGeneratorOptions,
  NextJSGeneratorConfig,
  GenerationProgress,
  GenerationEventType,
  GenerationEvent,
  GenerationEventHandler,
} from './generators';

// =============================================================================
// Migration
// =============================================================================

export {
  // Scaffolder
  ProjectScaffolder,
  createProjectScaffolder,
  // Orchestrator
  MigrationOrchestrator,
  createMigrationOrchestrator,
  migrateClone,
} from './migration';

export type {
  ScaffoldConfig,
  ScaffoldResult,
  MigrationConfig,
  MigrationResult,
  MigrationEventType,
  MigrationEvent,
  MigrationEventHandler,
} from './migration';

// =============================================================================
// Integration (DesignForge Run System)
// =============================================================================

export {
  // Converter
  convertCloneToDesigns,
  convertPageToDesign,
  // Importer
  importCloneToRun,
} from './integration';

export type {
  ConversionOptions,
  ConversionResult,
  ImportCloneOptions,
  ImportCloneResult,
} from './integration';
