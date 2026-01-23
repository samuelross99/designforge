/**
 * DesignForge Plan Assembler
 *
 * Combines route inventory, sitemap, page specs, and asset specs into
 * a unified Site Improvement Plan. Outputs both JSON and Markdown formats.
 *
 * IMPORTANT: This module does NOT call any AI APIs. It only assembles
 * and formats data produced by other modules.
 *
 * @module designforge/lib/site-plan/plan-assembler
 */

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { z } from 'zod';
import {
  type RouteInventory,
  type Sitemap,
  type PageSpec,
  type AssetSpec,
  type SiteImprovementPlan,
  SiteImprovementPlanSchema,
  validateSiteImprovementPlan,
} from '../types/site-plan';

// ============================================================================
// Types
// ============================================================================

/**
 * Configuration for plan assembly.
 */
export const PlanAssemblerConfigSchema = z.object({
  /** Output directory for plan files */
  outputDir: z.string().default('qa'),
  /** Plan title */
  title: z.string().default('Site Improvement Plan'),
  /** Plan description */
  description: z.string().optional(),
  /** Include asset generation prompts in markdown output */
  includePromptsInMarkdown: z.boolean().default(false),
  /** Maximum items to show per section in markdown */
  markdownMaxItems: z.number().int().positive().default(20),
});
export type PlanAssemblerConfig = z.infer<typeof PlanAssemblerConfigSchema>;

/**
 * Input data for plan assembly.
 */
export interface PlanAssemblyInput {
  /** Route inventory */
  routeInventory: RouteInventory;
  /** Current sitemap */
  currentSitemap: Sitemap;
  /** Proposed sitemap */
  proposedSitemap: Sitemap;
  /** Page specifications */
  pageSpecs: PageSpec[];
  /** Asset specifications */
  assetSpecs: AssetSpec[];
  /** Plan rationale */
  rationale?: string;
}

/**
 * Result of plan assembly.
 */
export interface PlanAssemblyResult {
  /** The assembled plan */
  plan: SiteImprovementPlan;
  /** Path to JSON output file */
  jsonPath: string;
  /** Path to Markdown output file */
  markdownPath: string;
  /** Assembly statistics */
  stats: {
    routeCount: number;
    currentPageCount: number;
    proposedPageCount: number;
    pageSpecCount: number;
    assetSpecCount: number;
    newPages: number;
    removedPages: number;
    changedPages: number;
  };
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Generates a deterministic plan ID from input data.
 */
function generatePlanId(input: PlanAssemblyInput): string {
  const timestamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0];
  const routeHash = input.routeInventory.routes.length.toString(16).padStart(2, '0');
  const pageHash = input.pageSpecs.length.toString(16).padStart(2, '0');
  const assetHash = input.assetSpecs.length.toString(16).padStart(2, '0');
  return `plan-${timestamp}-${routeHash}${pageHash}${assetHash}`;
}

/**
 * Generates default rationale from input data.
 */
function generateDefaultRationale(input: PlanAssemblyInput): string {
  const currentPaths = new Set(input.currentSitemap.pages.map(p => p.path));
  const proposedPaths = new Set(input.proposedSitemap.pages.map(p => p.path));

  const newPages = [...proposedPaths].filter(p => !currentPaths.has(p));
  const removedPages = [...currentPaths].filter(p => !proposedPaths.has(p));

  const parts: string[] = [
    `This plan proposes updates to ${proposedPaths.size} pages based on analysis of ${input.routeInventory.routes.length} discovered routes.`,
  ];

  if (newPages.length > 0) {
    parts.push(`${newPages.length} new page(s) are recommended: ${newPages.slice(0, 3).join(', ')}${newPages.length > 3 ? '...' : ''}.`);
  }

  if (removedPages.length > 0) {
    parts.push(`${removedPages.length} page(s) may be consolidated or removed: ${removedPages.slice(0, 3).join(', ')}${removedPages.length > 3 ? '...' : ''}.`);
  }

  if (input.assetSpecs.length > 0) {
    const criticalAssets = input.assetSpecs.filter(a => a.priority === 'critical').length;
    const highAssets = input.assetSpecs.filter(a => a.priority === 'high').length;
    parts.push(`${input.assetSpecs.length} asset(s) identified (${criticalAssets} critical, ${highAssets} high priority).`);
  }

  return parts.join(' ');
}

/**
 * Calculates assembly statistics.
 */
function calculateStats(input: PlanAssemblyInput): PlanAssemblyResult['stats'] {
  const currentPaths = new Set(input.currentSitemap.pages.map(p => p.path));
  const proposedPaths = new Set(input.proposedSitemap.pages.map(p => p.path));

  const newPages = [...proposedPaths].filter(p => !currentPaths.has(p)).length;
  const removedPages = [...currentPaths].filter(p => !proposedPaths.has(p)).length;

  // Pages that exist in both but may have changed
  const commonPaths = [...proposedPaths].filter(p => currentPaths.has(p));
  let changedPages = 0;

  for (const path of commonPaths) {
    const current = input.currentSitemap.pages.find(p => p.path === path);
    const proposed = input.proposedSitemap.pages.find(p => p.path === path);

    if (current && proposed) {
      // Check for changes (title, order, nav placement)
      if (
        current.title !== proposed.title ||
        current.order !== proposed.order ||
        current.inMainNav !== proposed.inMainNav ||
        current.inFooter !== proposed.inFooter
      ) {
        changedPages++;
      }
    }
  }

  return {
    routeCount: input.routeInventory.routes.length,
    currentPageCount: input.currentSitemap.pages.length,
    proposedPageCount: input.proposedSitemap.pages.length,
    pageSpecCount: input.pageSpecs.length,
    assetSpecCount: input.assetSpecs.length,
    newPages,
    removedPages,
    changedPages,
  };
}

/**
 * Ensures output directory exists.
 */
async function ensureDir(dir: string): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
  } catch {
    // Directory may already exist
  }
}

// ============================================================================
// Markdown Generation
// ============================================================================

/**
 * Generates markdown content for the plan.
 */
function generateMarkdown(
  plan: SiteImprovementPlan,
  stats: PlanAssemblyResult['stats'],
  config: PlanAssemblerConfig
): string {
  const lines: string[] = [];

  // Header
  lines.push(`# ${plan.title}`);
  lines.push('');
  lines.push(`*Generated: ${plan.createdAt}*`);
  lines.push('');
  lines.push(`> ${plan.description}`);
  lines.push('');

  // Executive Summary
  lines.push('## Executive Summary');
  lines.push('');
  lines.push('| Metric | Count |');
  lines.push('|--------|-------|');
  lines.push(`| Routes Discovered | ${stats.routeCount} |`);
  lines.push(`| Current Pages | ${stats.currentPageCount} |`);
  lines.push(`| Proposed Pages | ${stats.proposedPageCount} |`);
  lines.push(`| Page Specs | ${stats.pageSpecCount} |`);
  lines.push(`| Assets Required | ${stats.assetSpecCount} |`);
  lines.push(`| New Pages | ${stats.newPages} |`);
  lines.push(`| Removed Pages | ${stats.removedPages} |`);
  lines.push(`| Changed Pages | ${stats.changedPages} |`);
  lines.push('');

  // Rationale
  lines.push('## Rationale');
  lines.push('');
  lines.push(plan.rationale);
  lines.push('');

  // Route Inventory
  lines.push('## Route Inventory');
  lines.push('');
  lines.push(`Found **${plan.routeInventory.routes.length}** routes from sources: ${plan.routeInventory.sources.join(', ')}`);
  lines.push('');

  if (plan.routeInventory.routes.length > 0) {
    lines.push('| Path | Type | Source | Dynamic |');
    lines.push('|------|------|--------|---------|');

    const routesToShow = plan.routeInventory.routes.slice(0, config.markdownMaxItems);
    for (const route of routesToShow) {
      lines.push(`| \`${route.path}\` | ${route.type} | ${route.source} | ${route.isDynamic ? 'Yes' : 'No'} |`);
    }

    if (plan.routeInventory.routes.length > config.markdownMaxItems) {
      lines.push(`| ... | ... | ... | ... |`);
      lines.push(`| *${plan.routeInventory.routes.length - config.markdownMaxItems} more routes* | | | |`);
    }
    lines.push('');
  }

  // Proposed Sitemap Changes
  lines.push('## Proposed Sitemap');
  lines.push('');

  if (plan.proposedSitemap.rationale) {
    lines.push(`> ${plan.proposedSitemap.rationale}`);
    lines.push('');
  }

  // Group pages by parent
  const rootPages = plan.proposedSitemap.pages.filter(p => !p.parentPath);
  const childMap = new Map<string, typeof plan.proposedSitemap.pages>();

  for (const page of plan.proposedSitemap.pages) {
    if (page.parentPath) {
      const children = childMap.get(page.parentPath) || [];
      children.push(page);
      childMap.set(page.parentPath, children);
    }
  }

  // Sort root pages by order
  rootPages.sort((a, b) => a.order - b.order);

  for (const root of rootPages.slice(0, config.markdownMaxItems)) {
    const navIcon = root.inMainNav ? '📍' : '';
    const footerIcon = root.inFooter ? '🦶' : '';
    lines.push(`- **${root.title}** (\`${root.path}\`) ${navIcon}${footerIcon}`);

    const children = childMap.get(root.path) || [];
    children.sort((a, b) => a.order - b.order);

    for (const child of children.slice(0, 5)) {
      const childNavIcon = child.inMainNav ? '📍' : '';
      const childFooterIcon = child.inFooter ? '🦶' : '';
      lines.push(`  - ${child.title} (\`${child.path}\`) ${childNavIcon}${childFooterIcon}`);
    }

    if (children.length > 5) {
      lines.push(`  - *... and ${children.length - 5} more*`);
    }
  }

  if (rootPages.length > config.markdownMaxItems) {
    lines.push(`- *... and ${rootPages.length - config.markdownMaxItems} more root pages*`);
  }

  lines.push('');
  lines.push('*Legend: 📍 = In main nav, 🦶 = In footer*');
  lines.push('');

  // Page Specs
  lines.push('## Page Specifications');
  lines.push('');

  const sortedSpecs = [...plan.pageSpecs].sort((a, b) => a.path.localeCompare(b.path));

  for (const spec of sortedSpecs.slice(0, config.markdownMaxItems)) {
    lines.push(`### ${spec.title}`);
    lines.push('');
    lines.push(`**Path:** \`${spec.path}\`  `);
    lines.push(`**Type:** ${spec.type}  `);
    lines.push(`**Purpose:** ${spec.purpose}`);
    lines.push('');

    // Sections
    if (spec.sections.length > 0) {
      lines.push('**Sections:**');
      for (const section of spec.sections) {
        lines.push(`${section.order + 1}. ${section.type}${section.heading ? `: ${section.heading}` : ''}`);
      }
      lines.push('');
    }

    // CTAs
    lines.push(`**Primary CTA:** "${spec.primaryCTA.text}" → \`${spec.primaryCTA.target}\``);
    if (spec.secondaryCTAs && spec.secondaryCTAs.length > 0) {
      lines.push(`**Secondary CTAs:** ${spec.secondaryCTAs.map(c => `"${c.text}"`).join(', ')}`);
    }
    lines.push('');

    // SEO
    lines.push(`**SEO Title:** ${spec.seo.titleTemplate}`);
    lines.push(`**SEO Description:** ${spec.seo.description}`);
    lines.push('');

    lines.push('---');
    lines.push('');
  }

  if (plan.pageSpecs.length > config.markdownMaxItems) {
    lines.push(`*... and ${plan.pageSpecs.length - config.markdownMaxItems} more page specs (see JSON for complete list)*`);
    lines.push('');
  }

  // Asset Briefs
  lines.push('## Asset Requirements');
  lines.push('');

  if (plan.assetSpecs.length === 0) {
    lines.push('*No asset requirements identified.*');
    lines.push('');
  } else {
    // Group by priority
    const byPriority = {
      critical: plan.assetSpecs.filter(a => a.priority === 'critical'),
      high: plan.assetSpecs.filter(a => a.priority === 'high'),
      medium: plan.assetSpecs.filter(a => a.priority === 'medium'),
      low: plan.assetSpecs.filter(a => a.priority === 'low'),
    };

    for (const [priority, assets] of Object.entries(byPriority)) {
      if (assets.length > 0) {
        lines.push(`### ${priority.charAt(0).toUpperCase() + priority.slice(1)} Priority (${assets.length})`);
        lines.push('');

        for (const asset of assets.slice(0, Math.min(10, config.markdownMaxItems))) {
          lines.push(`#### ${asset.name}`);
          lines.push('');
          lines.push(`- **ID:** \`${asset.id}\``);
          lines.push(`- **Type:** ${asset.type}`);
          lines.push(`- **Description:** ${asset.description}`);
          lines.push(`- **Alt Text:** ${asset.altText}`);

          if (asset.dimensions) {
            lines.push(`- **Dimensions:** ${asset.dimensions.width}×${asset.dimensions.height}${asset.dimensions.aspectRatio ? ` (${asset.dimensions.aspectRatio})` : ''}`);
          }

          lines.push(`- **Model Hint:** ${asset.modelHint}`);
          lines.push(`- **Used On:** ${asset.usedOnPages.join(', ')}`);

          if (config.includePromptsInMarkdown && asset.generationPrompt) {
            lines.push('');
            lines.push('**Generation Prompt:**');
            lines.push('```');
            lines.push(asset.generationPrompt);
            lines.push('```');
          }

          lines.push('');
        }

        if (assets.length > 10) {
          lines.push(`*... and ${assets.length - 10} more ${priority} priority assets*`);
          lines.push('');
        }
      }
    }
  }

  // Policy Notice
  lines.push('## Policy Notice');
  lines.push('');
  lines.push('> **Gemini Policy:** `prompts-only`');
  lines.push('>');
  lines.push('> This plan contains generation prompts for assets but does NOT make any');
  lines.push('> AI API calls during analysis or planning. Asset generation is only');
  lines.push('> triggered when explicitly instructed by the implementation process.');
  lines.push('');

  // Footer
  lines.push('---');
  lines.push('');
  lines.push(`*Plan ID: ${plan.id}*  `);
  lines.push(`*Schema Version: ${plan.schemaVersion}*  `);
  lines.push(`*Last Updated: ${plan.updatedAt}*`);

  return lines.join('\n');
}

// ============================================================================
// Core Functions
// ============================================================================

/**
 * Assembles a site improvement plan from component data.
 *
 * @param input - Component data to assemble
 * @param config - Assembly configuration
 * @returns Assembled plan (not yet written to disk)
 */
export function assemblePlan(
  input: PlanAssemblyInput,
  config?: Partial<PlanAssemblerConfig>
): SiteImprovementPlan {
  const resolvedConfig = PlanAssemblerConfigSchema.parse(config || {});

  const now = new Date().toISOString();
  const planId = generatePlanId(input);
  const rationale = input.rationale || generateDefaultRationale(input);

  // Sort page specs by path for deterministic output
  const sortedPageSpecs = [...input.pageSpecs].sort((a, b) => a.path.localeCompare(b.path));

  // Sort asset specs by priority then ID for deterministic output
  const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
  const sortedAssetSpecs = [...input.assetSpecs].sort((a, b) => {
    const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
    if (priorityDiff !== 0) return priorityDiff;
    return a.id.localeCompare(b.id);
  });

  const plan: SiteImprovementPlan = {
    schemaVersion: 1,
    id: planId,
    title: resolvedConfig.title,
    description: resolvedConfig.description || `Site improvement plan with ${sortedPageSpecs.length} page specifications and ${sortedAssetSpecs.length} asset requirements.`,
    routeInventory: input.routeInventory,
    currentSitemap: input.currentSitemap,
    proposedSitemap: input.proposedSitemap,
    pageSpecs: sortedPageSpecs,
    assetSpecs: sortedAssetSpecs,
    rationale,
    createdAt: now,
    updatedAt: now,
    geminiPolicy: 'prompts-only',
  };

  // Validate the assembled plan
  return validateSiteImprovementPlan(plan);
}

/**
 * Writes a plan to both JSON and Markdown files.
 *
 * @param plan - Plan to write
 * @param outputDir - Output directory
 * @param config - Assembly configuration
 * @returns Paths to written files
 */
export async function writePlan(
  plan: SiteImprovementPlan,
  outputDir: string,
  config?: Partial<PlanAssemblerConfig>
): Promise<{ jsonPath: string; markdownPath: string }> {
  const resolvedConfig = PlanAssemblerConfigSchema.parse(config || {});

  // Ensure output directory exists
  await ensureDir(outputDir);

  const jsonPath = join(outputDir, 'site-improvement-plan.json');
  const markdownPath = join(outputDir, 'site-improvement-plan.md');

  // Calculate stats for markdown
  const stats = calculateStats({
    routeInventory: plan.routeInventory,
    currentSitemap: plan.currentSitemap,
    proposedSitemap: plan.proposedSitemap,
    pageSpecs: plan.pageSpecs,
    assetSpecs: plan.assetSpecs,
  });

  // Write JSON
  const jsonContent = JSON.stringify(plan, null, 2);
  await writeFile(jsonPath, jsonContent, 'utf-8');

  // Write Markdown
  const markdownContent = generateMarkdown(plan, stats, resolvedConfig);
  await writeFile(markdownPath, markdownContent, 'utf-8');

  return { jsonPath, markdownPath };
}

/**
 * Assembles and writes a complete site improvement plan.
 *
 * @param input - Component data to assemble
 * @param config - Assembly configuration
 * @returns Assembly result with plan and file paths
 */
export async function assembleAndWritePlan(
  input: PlanAssemblyInput,
  config?: Partial<PlanAssemblerConfig>
): Promise<PlanAssemblyResult> {
  const resolvedConfig = PlanAssemblerConfigSchema.parse(config || {});

  // Assemble the plan
  const plan = assemblePlan(input, resolvedConfig);

  // Calculate stats
  const stats = calculateStats(input);

  // Write files
  const { jsonPath, markdownPath } = await writePlan(plan, resolvedConfig.outputDir, resolvedConfig);

  return {
    plan,
    jsonPath,
    markdownPath,
    stats,
  };
}

/**
 * Creates a plan assembler with cached configuration.
 *
 * @param config - Assembler configuration
 * @returns Assembler instance with bound configuration
 */
export function createPlanAssembler(config?: Partial<PlanAssemblerConfig>) {
  const resolvedConfig = PlanAssemblerConfigSchema.parse(config || {});

  return {
    /**
     * Assembles a plan from input data.
     */
    assemble(input: PlanAssemblyInput): SiteImprovementPlan {
      return assemblePlan(input, resolvedConfig);
    },

    /**
     * Writes a plan to disk.
     */
    async write(plan: SiteImprovementPlan): Promise<{ jsonPath: string; markdownPath: string }> {
      return writePlan(plan, resolvedConfig.outputDir, resolvedConfig);
    },

    /**
     * Assembles and writes a plan in one operation.
     */
    async assembleAndWrite(input: PlanAssemblyInput): Promise<PlanAssemblyResult> {
      return assembleAndWritePlan(input, resolvedConfig);
    },

    /**
     * Returns the current configuration.
     */
    getConfig(): PlanAssemblerConfig {
      return { ...resolvedConfig };
    },
  };
}

/**
 * Generates a summary of the plan for logging/display.
 *
 * @param plan - Plan to summarize
 * @returns Human-readable summary string
 */
export function summarizePlan(plan: SiteImprovementPlan): string {
  const stats = calculateStats({
    routeInventory: plan.routeInventory,
    currentSitemap: plan.currentSitemap,
    proposedSitemap: plan.proposedSitemap,
    pageSpecs: plan.pageSpecs,
    assetSpecs: plan.assetSpecs,
  });

  const lines: string[] = [
    `Plan: ${plan.title} (${plan.id})`,
    '',
    'Statistics:',
    `  Routes: ${stats.routeCount}`,
    `  Current Pages: ${stats.currentPageCount}`,
    `  Proposed Pages: ${stats.proposedPageCount}`,
    `  Page Specs: ${stats.pageSpecCount}`,
    `  Assets: ${stats.assetSpecCount}`,
    '',
    'Changes:',
    `  New Pages: ${stats.newPages}`,
    `  Removed Pages: ${stats.removedPages}`,
    `  Changed Pages: ${stats.changedPages}`,
    '',
    `Gemini Policy: ${plan.geminiPolicy}`,
  ];

  return lines.join('\n');
}

/**
 * Validates that a plan references all pages in the proposed sitemap.
 *
 * @param plan - Plan to validate
 * @returns Validation result with any missing pages
 */
export function validatePlanCompleteness(plan: SiteImprovementPlan): {
  isComplete: boolean;
  missingPageSpecs: string[];
  extraPageSpecs: string[];
} {
  const proposedPaths = new Set(plan.proposedSitemap.pages.map(p => p.path));
  const specPaths = new Set(plan.pageSpecs.map(s => s.path));

  const missingPageSpecs = [...proposedPaths].filter(p => !specPaths.has(p));
  const extraPageSpecs = [...specPaths].filter(p => !proposedPaths.has(p));

  return {
    isComplete: missingPageSpecs.length === 0 && extraPageSpecs.length === 0,
    missingPageSpecs,
    extraPageSpecs,
  };
}
