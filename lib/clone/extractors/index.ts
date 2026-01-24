/**
 * DesignForge Extractors Module
 *
 * Content extraction for website cloning.
 *
 * @module designforge/lib/clone/extractors
 */

// =============================================================================
// Base Extractor
// =============================================================================

export {
  BaseExtractor,
  normalizePath,
  generatePageId,
  isInternalUrl,
  resolveUrl,
  cleanText,
  extractDomain,
} from './base-extractor';

export type {
  ExtractionContext,
  ExtractionResult,
  ExtractorConfig,
} from './base-extractor';

// =============================================================================
// HTML Content Extractor
// =============================================================================

export {
  HTMLContentExtractor,
  createHTMLContentExtractor,
} from './html-content-extractor';

export type {
  CopyBlock,
  PageSection,
  FormField,
  ExtractedForm,
  PageImage,
  HTMLContentResult,
  HTMLContentOptions,
} from './html-content-extractor';

// =============================================================================
// CSS Extractor
// =============================================================================

export {
  CSSExtractor,
  createCSSExtractor,
} from './css-extractor';

export type {
  ColorPalette,
  TypographyStyle,
  FontDefinition,
  SpacingScale,
  CSSVariable,
  CSSExtractionResult,
  CSSExtractorOptions,
} from './css-extractor';

// =============================================================================
// Brand Extractor
// =============================================================================

export {
  BrandExtractor,
  createBrandExtractor,
} from './brand-extractor';

export type {
  LogoCandidate,
  BrandExtractionResult,
  BrandExtractorOptions,
} from './brand-extractor';

// =============================================================================
// Metadata Extractor
// =============================================================================

export {
  MetadataExtractor,
  createMetadataExtractor,
  toExtractedPageMetadata,
} from './metadata-extractor';

export type {
  SEOMetadata,
  OpenGraphData,
  TwitterCardData,
  StructuredDataItem,
  MetadataExtractionResult,
  MetadataExtractorOptions,
} from './metadata-extractor';

// =============================================================================
// Navigation Extractor
// =============================================================================

export {
  NavigationExtractor,
  createNavigationExtractor,
} from './navigation-extractor';

export type {
  NavigationExtractionResult,
  NavigationExtractorOptions,
} from './navigation-extractor';

// =============================================================================
// Section Content Extractor
// =============================================================================

export {
  SectionContentExtractor,
  createSectionContentExtractor,
} from './section-content-extractor';

export type {
  SectionContentOptions,
  PageContent,
} from './section-content-extractor';

// =============================================================================
// Extraction Orchestrator
// =============================================================================

export {
  ExtractionOrchestrator,
  createExtractionOrchestrator,
  toExtractedPage,
  toExtractedBrand,
} from './extraction-orchestrator';

export type {
  PageExtractionResult,
  SiteExtractionResult,
  ExtractionOrchestratorConfig,
  ExtractionEventType,
  ExtractionEvent,
  ExtractionEventHandler,
} from './extraction-orchestrator';
