/**
 * DesignForge Clone to Run Importer
 *
 * Imports a clone into a DesignForge run for review and design iteration.
 *
 * @module designforge/lib/clone/integration/clone-run-importer
 */

import type { CloneState } from '../../types/clone';
import type { RunConfig, KnowledgeBaseContext } from '../../server/types';
import type { PageDesignSpec } from '../../types/page-designer';
import { runManager } from '../../server/run-manager';
import { convertCloneToDesigns, type ConversionOptions } from './clone-to-design-converter';

// =============================================================================
// Types
// =============================================================================

export interface ImportCloneOptions {
  /** Clone state to import */
  cloneState: CloneState;
  /** Project name for the run */
  projectName?: string;
  /** Run mode (default: 'review') */
  mode?: 'smoke' | 'review' | 'audit';
  /** Conversion options */
  conversionOptions?: ConversionOptions;
  /** Skip design generation (just create run with KB) */
  skipDesignGeneration?: boolean;
  /** Additional knowledge base context */
  additionalContext?: Partial<KnowledgeBaseContext>;
}

export interface ImportCloneResult {
  /** Whether import succeeded */
  success: boolean;
  /** Created run ID */
  runId?: string;
  /** Number of page designs imported */
  pageDesignsCount: number;
  /** Import warnings */
  warnings: string[];
  /** Error message if failed */
  error?: string;
}

// =============================================================================
// Importer
// =============================================================================

/**
 * Import a clone into a DesignForge run.
 */
export async function importCloneToRun(
  options: ImportCloneOptions
): Promise<ImportCloneResult> {
  const {
    cloneState,
    projectName,
    mode = 'review',
    conversionOptions = {},
    skipDesignGeneration = false,
    additionalContext = {},
  } = options;

  const warnings: string[] = [];

  try {
    // Validate clone state
    if (!cloneState.metadata || !cloneState.pages) {
      return {
        success: false,
        pageDesignsCount: 0,
        warnings: [],
        error: 'Invalid clone state: missing metadata or pages',
      };
    }

    // Build knowledge base context from clone
    const knowledgeBaseContext = buildKnowledgeBaseFromClone(
      cloneState,
      additionalContext
    );

    // Create run configuration
    const runConfig: RunConfig = {
      targetUrl: cloneState.metadata.sourceUrl,
      projectName: projectName || cloneState.metadata.siteName || cloneState.metadata.sourceDomain,
      mode,
      environment: 'production',
      breakpoints: ['mobile', 'tablet', 'desktop'],
      useKnowledgeBase: true,
    };

    // Create the run
    const runId = runManager.createRun(runConfig, knowledgeBaseContext);

    // Convert and import page designs if not skipped
    let pageDesigns: PageDesignSpec[] = [];
    if (!skipDesignGeneration) {
      const conversionResult = convertCloneToDesigns(cloneState, {
        includeCopy: true,
        includeImages: true,
        includeForms: true,
        generatePlaceholders: true,
        runId,
        ...conversionOptions,
      });

      pageDesigns = conversionResult.pageDesigns;
      warnings.push(...conversionResult.warnings);

      // Set page designs on the run
      if (pageDesigns.length > 0) {
        runManager.setPageDesigns(runId, pageDesigns);
      }
    }

    // Store clone reference in run metadata
    const run = runManager.getRun(runId);
    if (run) {
      // Add clone metadata to run
      runManager.updateProgress(
        runId,
        0,
        'import',
        `Imported clone from ${cloneState.metadata.sourceUrl}`
      );
    }

    return {
      success: true,
      runId,
      pageDesignsCount: pageDesigns.length,
      warnings,
    };
  } catch (error) {
    return {
      success: false,
      pageDesignsCount: 0,
      warnings,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// =============================================================================
// Knowledge Base Builder
// =============================================================================

/**
 * Build knowledge base context from clone state.
 */
function buildKnowledgeBaseFromClone(
  cloneState: CloneState,
  additionalContext: Partial<KnowledgeBaseContext>
): KnowledgeBaseContext {
  const { metadata, brand } = cloneState;

  // Build brand context in the expected format
  const brandContext = brand ? {
    name: brand.logo?.alt || metadata.siteName || metadata.sourceDomain,
    colors: [
      ...brand.colors.primary.map((hex, i) => ({
        name: `primary-${i}`,
        hex,
        usage: i === 0 ? 'Primary brand color' : 'Primary variant',
      })),
      ...brand.colors.secondary.map((hex, i) => ({
        name: `secondary-${i}`,
        hex,
        usage: i === 0 ? 'Secondary brand color' : 'Secondary variant',
      })),
      ...brand.colors.accent.map((hex, i) => ({
        name: `accent-${i}`,
        hex,
        usage: 'Accent color',
      })),
    ],
    typography: brand.typography.fonts.map((font, i) => ({
      role: i === 0 ? 'heading' : 'body',
      fontFamily: font.family,
      weight: font.weights.includes(600) ? '600' : '400',
      size: i === 0 ? '1.5rem' : '1rem',
    })),
    tone: ['professional'],
    constraints: [],
    preferences: [],
    hasLogo: !!brand.logo,
    hasAssets: true,
  } : undefined;

  return {
    enabled: true,
    brand: brandContext,
    inspirations: [],
    ...additionalContext,
  };
}
