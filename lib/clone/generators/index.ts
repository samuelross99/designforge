/**
 * DesignForge Generators Module
 *
 * Code generation for website cloning.
 *
 * @module designforge/lib/clone/generators
 */

// =============================================================================
// Tailwind Generator
// =============================================================================

export {
  TailwindGenerator,
  createTailwindGenerator,
} from './tailwind-generator';

export type {
  TailwindConfig,
  TailwindGeneratorOptions,
} from './tailwind-generator';

// =============================================================================
// Component Extractor
// =============================================================================

export {
  ComponentExtractor,
  createComponentExtractor,
} from './component-extractor';

export type {
  ComponentPattern,
  ComponentType,
  ComponentSample,
  ComponentProp,
  ComponentExtractionResult,
} from './component-extractor';

// =============================================================================
// Page Generator
// =============================================================================

export {
  PageGenerator,
  createPageGenerator,
} from './page-generator';

export type {
  GeneratedPage,
  PageGeneratorOptions,
} from './page-generator';

// =============================================================================
// Next.js Generator
// =============================================================================

export {
  NextJSGenerator,
  createNextJSGenerator,
} from './nextjs-generator';

export type {
  NextJSGeneratorConfig,
  GenerationProgress,
  GenerationEventType,
  GenerationEvent,
  GenerationEventHandler,
} from './nextjs-generator';
