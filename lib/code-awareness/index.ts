/**
 * DesignForge Code-Awareness Module
 *
 * Provides build-time instrumentation and runtime correlation
 * between rendered DOM and source code.
 *
 * @module designforge/lib/code-awareness
 */

// Build-time instrumentation plugin
export {
  default as designforgeInstrumentationPlugin,
  createNextBabelConfig,
  INTEGRATION_DOCS,
  type InstrumentationPluginOptions,
} from './babel-plugin';

// Tailwind utility class mapper
export {
  TailwindMapper,
  createTailwindMapper,
  defaultMapper,
  mapTailwindClass,
  mapTailwindClasses,
  type TailwindMapperConfig,
} from './tailwind-mapper';

// Design drift detector
export {
  DriftDetector,
  createDriftDetector,
  defaultDetector,
  detectDrift,
  detectDriftMultiple,
  type DriftDetectorConfig,
  type ElementAnalysis,
} from './drift-detector';

// Source correlator (DOM → source code)
export {
  SourceCorrelator,
  createSourceCorrelator,
  defaultCorrelator,
  correlateElement,
  parseDataSource,
  extractTailwindClasses,
  isThirdPartyPath,
  extractLibraryName,
  generateSelector,
  type SourceCorrelatorConfig,
  type DOMElementInfo,
} from './source-correlator';
