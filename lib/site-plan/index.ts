/**
 * DesignForge Site Improvement Plan Module
 *
 * Provides utilities for route discovery, sitemap generation,
 * page spec generation, and asset brief generation.
 *
 * @module designforge/lib/site-plan
 */

// Route scanner
export {
  inferRouteType,
  extractPathParams,
  isDynamicRoute,
  generateRouteName,
  scanAppRouter,
  scanPagesRouter,
  scanRoutes,
  createRouteInventory,
  createRouteScanner,
  parseRouteEntry,
  parseRouteInventory,
  type RouteScannerConfig,
  type RouteScanResult,
} from './route-scanner';

// Content analyzer
export {
  analyzeContent,
  createContentAnalyzer,
  summarizeAnalysis,
  type ContentAnalyzerConfig,
  type ContentAnalysisResult,
  type ContentSource,
  type SEOMetadata,
  type VoiceCharacteristic,
  type ContentSnippet,
  type BrandVoiceAnalysis,
} from './content-analyzer';

// Sitemap generator
export {
  generateCurrentSitemap,
  generateProposedSitemap,
  generateSitemaps,
  createSitemapGenerator,
  summarizeProposedChanges,
  PAGE_OBJECTIVES,
  type SitemapGeneratorConfig,
  type PageObjective,
  type ProposedChange,
  type SitemapGenerationResult,
} from './sitemap-generator';

// Page spec generator
export {
  generatePageSpec,
  generatePageSpecs,
  createPageSpecGenerator,
  summarizePageSpecs,
  type PageSpecGeneratorConfig,
  type PageSpecGenerationResult,
} from './page-spec-generator';

// Asset brief generator
export {
  detectAssetRequirements,
  generateAssetSpec,
  generateAssetBriefs,
  createAssetBriefGenerator,
  summarizeAssetBriefs,
  type AssetBriefGeneratorConfig,
  type AssetRequirement,
  type AssetBriefGenerationResult,
} from './asset-brief-generator';

// Plan assembler
export {
  assemblePlan,
  writePlan,
  assembleAndWritePlan,
  createPlanAssembler,
  summarizePlan,
  validatePlanCompleteness,
  type PlanAssemblerConfig,
  type PlanAssemblyInput,
  type PlanAssemblyResult,
} from './plan-assembler';
