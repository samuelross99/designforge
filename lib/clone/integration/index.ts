/**
 * DesignForge Clone Integration Module
 *
 * Integrates the clone system with DesignForge runs.
 *
 * @module designforge/lib/clone/integration
 */

export {
  convertCloneToDesigns,
  convertPageToDesign,
  type ConversionOptions,
  type ConversionResult,
} from './clone-to-design-converter';

export {
  importCloneToRun,
  type ImportCloneOptions,
  type ImportCloneResult,
} from './clone-run-importer';
