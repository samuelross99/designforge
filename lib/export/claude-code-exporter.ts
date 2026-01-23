/**
 * DesignForge Claude Code Exporter
 *
 * Phase 8.2 of the wrap-up pipeline.
 * Packages all design outputs into a comprehensive export package
 * that can be used by Claude Code to implement the design.
 *
 * The export includes:
 * - Design specifications (JSON + Markdown)
 * - Component specifications
 * - Copy content (per-page + global)
 * - Image requirements with generation prompts
 * - Video requirements with generation prompts
 * - CSS/Tailwind specifications
 * - Implementation task list
 * - Sitemap structure
 * - Brand tokens
 *
 * @module designforge/lib/export/claude-code-exporter
 */

import { writeFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import { z } from 'zod';
import type { DeveloperHandoffOutput } from '../agents/developer-handoff-agent';

// =============================================================================
// Export Package Types
// =============================================================================

/**
 * Export format options.
 */
export const ExportFormatSchema = z.enum([
  'json',           // Raw JSON export
  'markdown',       // Markdown documentation
  'combined',       // Both JSON and Markdown
]);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;

/**
 * Asset export specification.
 */
export const AssetExportSchema = z.object({
  /** Asset ID */
  id: z.string(),
  /** Asset type */
  type: z.enum(['image', 'video', 'icon', 'font', 'other']),
  /** File name */
  fileName: z.string(),
  /** Description */
  description: z.string(),
  /** Generation prompt (for AI-generated assets) */
  generationPrompt: z.string().optional(),
  /** Dimensions (for images/videos) */
  dimensions: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }).optional(),
  /** Duration (for videos) */
  duration: z.string().optional(),
  /** Format */
  format: z.string(),
  /** Alt text (for images) */
  altText: z.string().optional(),
  /** Where this asset is used */
  usedIn: z.array(z.string()),
});
export type AssetExport = z.infer<typeof AssetExportSchema>;

/**
 * Copy export specification.
 */
export const CopyExportSchema = z.object({
  /** Section/component ID */
  id: z.string(),
  /** Location (page or global) */
  location: z.string(),
  /** Copy type */
  type: z.enum(['heading', 'subheading', 'body', 'cta', 'label', 'placeholder', 'error', 'alt', 'meta', 'other']),
  /** Copy content */
  content: z.string(),
  /** Maximum length (if applicable) */
  maxLength: z.number().int().positive().optional(),
  /** Tone notes */
  toneNotes: z.string().optional(),
});
export type CopyExport = z.infer<typeof CopyExportSchema>;

/**
 * Component export specification.
 */
export const ComponentExportSchema = z.object({
  /** Component name */
  name: z.string(),
  /** File path */
  filePath: z.string(),
  /** Component category */
  category: z.string(),
  /** Props TypeScript interface */
  propsInterface: z.string(),
  /** Variants */
  variants: z.array(z.object({
    name: z.string(),
    props: z.record(z.string(), z.string()),
    tailwindClasses: z.string(),
  })),
  /** Base Tailwind classes */
  baseTailwindClasses: z.string(),
  /** Responsive classes */
  responsiveClasses: z.object({
    mobile: z.string(),
    tablet: z.string().optional(),
    desktop: z.string(),
  }),
  /** Example usage */
  exampleUsage: z.string(),
  /** Accessibility requirements */
  a11y: z.array(z.string()),
  /** Dependencies */
  dependencies: z.array(z.string()),
});
export type ComponentExport = z.infer<typeof ComponentExportSchema>;

/**
 * Page export specification.
 */
export const PageExportSchema = z.object({
  /** Page ID */
  id: z.string(),
  /** Route/URL */
  route: z.string(),
  /** Page title */
  title: z.string(),
  /** Meta description */
  metaDescription: z.string(),
  /** File path */
  filePath: z.string(),
  /** Layout template */
  layout: z.string(),
  /** Sections */
  sections: z.array(z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    order: z.number().int().nonnegative(),
    components: z.array(z.string()),
    tailwindClasses: z.string(),
    copy: z.array(z.string()), // CopyExport IDs
    assets: z.array(z.string()), // AssetExport IDs
  })),
  /** SEO requirements */
  seo: z.object({
    title: z.string(),
    description: z.string(),
    ogImage: z.string().optional(),
    structuredData: z.array(z.string()),
  }),
});
export type PageExport = z.infer<typeof PageExportSchema>;

/**
 * Design tokens export.
 */
export const DesignTokensExportSchema = z.object({
  /** Colors */
  colors: z.record(z.string(), z.object({
    value: z.string(),
    cssVariable: z.string(),
    tailwindClass: z.string().optional(),
    usage: z.string(),
  })),
  /** Typography */
  typography: z.record(z.string(), z.object({
    fontFamily: z.string(),
    fontSize: z.string(),
    fontWeight: z.string(),
    lineHeight: z.string(),
    cssVariable: z.string(),
    tailwindClass: z.string().optional(),
  })),
  /** Spacing */
  spacing: z.record(z.string(), z.object({
    value: z.string(),
    cssVariable: z.string(),
    tailwindClass: z.string().optional(),
  })),
  /** Border radius */
  borderRadius: z.record(z.string(), z.object({
    value: z.string(),
    cssVariable: z.string(),
    tailwindClass: z.string().optional(),
  })),
  /** Shadows */
  shadows: z.record(z.string(), z.object({
    value: z.string(),
    cssVariable: z.string(),
    tailwindClass: z.string().optional(),
  })),
  /** Breakpoints */
  breakpoints: z.record(z.string(), z.object({
    value: z.string(),
    tailwindPrefix: z.string(),
  })),
});
export type DesignTokensExport = z.infer<typeof DesignTokensExportSchema>;

/**
 * Implementation task export.
 */
export const ImplementationTaskExportSchema = z.object({
  /** Task ID */
  id: z.string(),
  /** Task number (for ordering) */
  number: z.number().int().positive(),
  /** Task title */
  title: z.string(),
  /** Task description */
  description: z.string(),
  /** Task type */
  type: z.enum(['setup', 'component', 'page', 'style', 'asset', 'integration', 'testing']),
  /** Files to create/modify */
  files: z.array(z.string()),
  /** Dependencies (other task IDs) */
  dependsOn: z.array(z.string()),
  /** Acceptance criteria */
  acceptanceCriteria: z.array(z.string()),
  /** Code guidance */
  codeGuidance: z.string().optional(),
  /** Estimated effort */
  effort: z.enum(['small', 'medium', 'large']),
});
export type ImplementationTaskExport = z.infer<typeof ImplementationTaskExportSchema>;

/**
 * Complete Claude Code export package.
 */
export const ClaudeCodeExportPackageSchema = z.object({
  /** Export metadata */
  metadata: z.object({
    /** Export ID */
    exportId: z.string(),
    /** Project name */
    projectName: z.string(),
    /** Export timestamp */
    exportedAt: z.string().datetime(),
    /** DesignForge version */
    designForgeVersion: z.string(),
    /** Target framework */
    framework: z.string(),
    /** Export format */
    format: ExportFormatSchema,
  }),

  /** Project overview */
  overview: z.object({
    /** Project description */
    description: z.string(),
    /** Target audience */
    targetAudience: z.string().optional(),
    /** Business goals */
    businessGoals: z.array(z.string()),
    /** Key features */
    keyFeatures: z.array(z.string()),
  }),

  /** Sitemap */
  sitemap: z.object({
    /** Pages in order */
    pages: z.array(z.object({
      route: z.string(),
      title: z.string(),
      type: z.string(),
      parentRoute: z.string().optional(),
    })),
  }),

  /** Design tokens */
  designTokens: DesignTokensExportSchema,

  /** Components */
  components: z.array(ComponentExportSchema),

  /** Pages */
  pages: z.array(PageExportSchema),

  /** Global copy */
  globalCopy: z.array(CopyExportSchema),

  /** Page-specific copy */
  pageCopy: z.record(z.string(), z.array(CopyExportSchema)),

  /** Assets */
  assets: z.array(AssetExportSchema),

  /** Implementation tasks */
  implementationTasks: z.array(ImplementationTaskExportSchema),

  /** Dependencies */
  dependencies: z.object({
    production: z.array(z.object({
      name: z.string(),
      version: z.string().optional(),
      reason: z.string(),
    })),
    development: z.array(z.object({
      name: z.string(),
      version: z.string().optional(),
      reason: z.string(),
    })),
  }),

  /** File structure */
  fileStructure: z.object({
    directories: z.array(z.object({
      path: z.string(),
      purpose: z.string(),
    })),
    files: z.array(z.object({
      path: z.string(),
      type: z.string(),
      description: z.string(),
    })),
  }),

  /** Tailwind config extensions */
  tailwindConfig: z.object({
    theme: z.object({
      extend: z.record(z.string(), z.unknown()),
    }),
  }),

  /** CSS custom properties */
  cssCustomProperties: z.string(),
});
export type ClaudeCodeExportPackage = z.infer<typeof ClaudeCodeExportPackageSchema>;

// =============================================================================
// Exporter Options
// =============================================================================

/**
 * Options for the Claude Code exporter.
 */
export interface ClaudeCodeExporterOptions {
  /** Output directory */
  outputDir: string;
  /** Export format */
  format?: ExportFormat;
  /** Project name */
  projectName: string;
  /** Target framework */
  framework: string;
  /** Include asset generation prompts */
  includeAssetPrompts?: boolean;
  /** Include code examples */
  includeCodeExamples?: boolean;
  /** Verbose logging */
  verbose?: boolean;
}

/**
 * Input for the Claude Code exporter.
 */
export interface ClaudeCodeExporterInput {
  /** Developer handoff output */
  developerHandoff: DeveloperHandoffOutput;
  /** Sitemap */
  sitemap?: unknown;
  /** Brand guidelines */
  brandGuidelines?: unknown;
  /** Page designs */
  pageDesigns?: unknown[];
  /** Project overview */
  projectOverview?: {
    description?: string;
    targetAudience?: string;
    businessGoals?: string[];
    keyFeatures?: string[];
  };
}

/**
 * Result of Claude Code export.
 */
export interface ClaudeCodeExporterResult {
  /** Whether export was successful */
  success: boolean;
  /** Export package */
  package?: ClaudeCodeExportPackage;
  /** Output file paths */
  outputFiles: string[];
  /** Error message if failed */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
}

// =============================================================================
// Claude Code Exporter Class
// =============================================================================

/**
 * Exports design outputs to a Claude Code-compatible format.
 */
export class ClaudeCodeExporter {
  private options: Required<ClaudeCodeExporterOptions>;

  constructor(options: ClaudeCodeExporterOptions) {
    this.options = {
      outputDir: options.outputDir,
      format: options.format ?? 'combined',
      projectName: options.projectName,
      framework: options.framework,
      includeAssetPrompts: options.includeAssetPrompts ?? true,
      includeCodeExamples: options.includeCodeExamples ?? true,
      verbose: options.verbose ?? false,
    };
  }

  /**
   * Log a message.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      console.log(`[ClaudeCodeExporter] [${level.toUpperCase()}] ${message}`);
    }
  }

  /**
   * Export the design to Claude Code format.
   */
  async export(input: ClaudeCodeExporterInput): Promise<ClaudeCodeExporterResult> {
    const startTime = Date.now();
    const outputFiles: string[] = [];

    this.log('info', `Starting export for ${this.options.projectName}`);

    try {
      // Build the export package
      const exportPackage = this.buildExportPackage(input);

      // Ensure output directory exists
      await mkdir(this.options.outputDir, { recursive: true });

      // Export based on format
      if (this.options.format === 'json' || this.options.format === 'combined') {
        const jsonPath = await this.exportJSON(exportPackage);
        outputFiles.push(jsonPath);
      }

      if (this.options.format === 'markdown' || this.options.format === 'combined') {
        const mdPaths = await this.exportMarkdown(exportPackage);
        outputFiles.push(...mdPaths);
      }

      const durationMs = Date.now() - startTime;
      this.log('info', `Export completed in ${durationMs}ms`);

      return {
        success: true,
        package: exportPackage,
        outputFiles,
        durationMs,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `Export failed: ${errorMessage}`);

      return {
        success: false,
        outputFiles,
        error: errorMessage,
        durationMs,
      };
    }
  }

  /**
   * Build the export package from inputs.
   */
  private buildExportPackage(input: ClaudeCodeExporterInput): ClaudeCodeExportPackage {
    const { developerHandoff, projectOverview } = input;

    // Build design tokens from handoff
    const designTokens = this.buildDesignTokens(developerHandoff);

    // Build components from handoff
    const components = this.buildComponents(developerHandoff);

    // Build pages from handoff
    const pages = this.buildPages(developerHandoff);

    // Build copy from handoff
    const { globalCopy, pageCopy } = this.buildCopy(developerHandoff);

    // Build assets from handoff
    const assets = this.buildAssets(developerHandoff);

    // Build implementation tasks
    const implementationTasks = this.buildImplementationTasks(developerHandoff);

    // Build sitemap
    const sitemap = this.buildSitemap(developerHandoff);

    // Build file structure
    const fileStructure = this.buildFileStructure(developerHandoff);

    // Build Tailwind config
    const tailwindConfig = this.buildTailwindConfig(developerHandoff);

    // Build CSS custom properties
    const cssCustomProperties = this.buildCSSCustomProperties(developerHandoff);

    return {
      metadata: {
        exportId: crypto.randomUUID(),
        projectName: this.options.projectName,
        exportedAt: new Date().toISOString(),
        designForgeVersion: '1.0.0',
        framework: this.options.framework,
        format: this.options.format,
      },
      overview: {
        description: projectOverview?.description || developerHandoff.summary,
        targetAudience: projectOverview?.targetAudience,
        businessGoals: projectOverview?.businessGoals || [],
        keyFeatures: projectOverview?.keyFeatures || [],
      },
      sitemap,
      designTokens,
      components,
      pages,
      globalCopy,
      pageCopy,
      assets,
      implementationTasks,
      dependencies: developerHandoff.dependencies,
      fileStructure,
      tailwindConfig,
      cssCustomProperties,
    };
  }

  /**
   * Build design tokens from developer handoff.
   */
  private buildDesignTokens(handoff: DeveloperHandoffOutput): DesignTokensExport {
    const tokens: DesignTokensExport = {
      colors: {},
      typography: {},
      spacing: {},
      borderRadius: {},
      shadows: {},
      breakpoints: {},
    };

    for (const token of handoff.designTokens) {
      switch (token.category) {
        case 'color':
          tokens.colors[token.name] = {
            value: token.value,
            cssVariable: token.cssVariable,
            tailwindClass: token.tailwindClass,
            usage: token.usage,
          };
          break;
        case 'typography':
          // Parse typography value (simplified)
          tokens.typography[token.name] = {
            fontFamily: token.value,
            fontSize: token.value,
            fontWeight: '400',
            lineHeight: '1.5',
            cssVariable: token.cssVariable,
            tailwindClass: token.tailwindClass,
          };
          break;
        case 'spacing':
          tokens.spacing[token.name] = {
            value: token.value,
            cssVariable: token.cssVariable,
            tailwindClass: token.tailwindClass,
          };
          break;
        case 'border-radius':
          tokens.borderRadius[token.name] = {
            value: token.value,
            cssVariable: token.cssVariable,
            tailwindClass: token.tailwindClass,
          };
          break;
        case 'shadow':
          tokens.shadows[token.name] = {
            value: token.value,
            cssVariable: token.cssVariable,
            tailwindClass: token.tailwindClass,
          };
          break;
        case 'breakpoint':
          tokens.breakpoints[token.name] = {
            value: token.value,
            tailwindPrefix: token.tailwindClass || token.name,
          };
          break;
      }
    }

    return tokens;
  }

  /**
   * Build components from developer handoff.
   */
  private buildComponents(handoff: DeveloperHandoffOutput): ComponentExport[] {
    return handoff.components.map((comp) => ({
      name: comp.name,
      filePath: comp.filePath,
      category: comp.category,
      propsInterface: this.buildPropsInterface(comp),
      variants: comp.variants.map((v) => ({
        name: v.name,
        props: v.props,
        tailwindClasses: v.tailwindClasses,
      })),
      baseTailwindClasses: comp.baseTailwindClasses,
      responsiveClasses: comp.responsiveBehavior,
      exampleUsage: comp.exampleUsage,
      a11y: [
        ...(comp.accessibility.role ? [`role="${comp.accessibility.role}"`] : []),
        ...comp.accessibility.ariaAttributes,
        ...comp.accessibility.keyboardInteraction,
        ...comp.accessibility.screenReaderConsiderations,
      ],
      dependencies: comp.dependencies,
    }));
  }

  /**
   * Build TypeScript props interface from component spec.
   */
  private buildPropsInterface(comp: DeveloperHandoffOutput['components'][0]): string {
    const lines = [`interface ${comp.name}Props {`];
    for (const prop of comp.props) {
      const optional = prop.required ? '' : '?';
      lines.push(`  /** ${prop.description} */`);
      lines.push(`  ${prop.name}${optional}: ${prop.type};`);
    }
    lines.push('}');
    return lines.join('\n');
  }

  /**
   * Build pages from developer handoff.
   */
  private buildPages(handoff: DeveloperHandoffOutput): PageExport[] {
    return handoff.pages.map((page) => ({
      id: page.pageId,
      route: page.route,
      title: page.title,
      metaDescription: page.metaDescription,
      filePath: page.filePath,
      layout: page.layoutTemplate,
      sections: page.sections.map((section) => ({
        id: section.id,
        name: section.name,
        type: section.type,
        order: section.order,
        components: section.components,
        tailwindClasses: section.layout.tailwindClasses,
        copy: [], // Will be populated by buildCopy
        assets: section.media.map((m) => m.description),
      })),
      seo: page.seoRequirements,
    }));
  }

  /**
   * Build copy exports from developer handoff.
   */
  private buildCopy(handoff: DeveloperHandoffOutput): {
    globalCopy: CopyExport[];
    pageCopy: Record<string, CopyExport[]>;
  } {
    const globalCopy: CopyExport[] = [];
    const pageCopy: Record<string, CopyExport[]> = {};

    // Global copy from handoff
    if (handoff.globalCopy) {
      globalCopy.push({
        id: 'site-name',
        location: 'global',
        type: 'heading',
        content: handoff.globalCopy.siteName,
      });

      if (handoff.globalCopy.tagline) {
        globalCopy.push({
          id: 'tagline',
          location: 'global',
          type: 'subheading',
          content: handoff.globalCopy.tagline,
        });
      }

      for (const navItem of handoff.globalCopy.navigation) {
        globalCopy.push({
          id: `nav-${navItem.label.toLowerCase().replace(/\s+/g, '-')}`,
          location: 'navigation',
          type: 'label',
          content: navItem.label,
        });
      }
    }

    // Page-specific copy
    for (const page of handoff.pages) {
      const pageId = page.pageId;
      pageCopy[pageId] = [];

      for (const section of page.sections) {
        if (section.copy.heading) {
          pageCopy[pageId].push({
            id: `${section.id}-heading`,
            location: `${pageId}/${section.id}`,
            type: 'heading',
            content: section.copy.heading,
          });
        }
        if (section.copy.subheading) {
          pageCopy[pageId].push({
            id: `${section.id}-subheading`,
            location: `${pageId}/${section.id}`,
            type: 'subheading',
            content: section.copy.subheading,
          });
        }
        if (section.copy.body) {
          pageCopy[pageId].push({
            id: `${section.id}-body`,
            location: `${pageId}/${section.id}`,
            type: 'body',
            content: section.copy.body,
          });
        }
        for (const cta of section.copy.ctas || []) {
          pageCopy[pageId].push({
            id: `${section.id}-cta-${cta.text.toLowerCase().replace(/\s+/g, '-')}`,
            location: `${pageId}/${section.id}`,
            type: 'cta',
            content: cta.text,
          });
        }
      }
    }

    return { globalCopy, pageCopy };
  }

  /**
   * Build assets from developer handoff.
   */
  private buildAssets(handoff: DeveloperHandoffOutput): AssetExport[] {
    const assets: AssetExport[] = [];

    // Images
    for (const img of handoff.assetRequirements.images) {
      assets.push({
        id: img.id,
        type: 'image',
        fileName: `${img.id}.${img.format}`,
        description: img.description,
        generationPrompt: this.options.includeAssetPrompts ? img.generationPrompt : undefined,
        dimensions: img.dimensions,
        format: img.format,
        altText: img.altText,
        usedIn: img.usedIn,
      });
    }

    // Videos
    for (const video of handoff.assetRequirements.videos) {
      assets.push({
        id: video.id,
        type: 'video',
        fileName: `${video.id}.mp4`,
        description: video.description,
        generationPrompt: this.options.includeAssetPrompts ? video.generationPrompt : undefined,
        duration: video.duration,
        format: 'mp4',
        usedIn: video.usedIn,
      });
    }

    // Icons
    for (const icon of handoff.assetRequirements.icons) {
      assets.push({
        id: icon.name,
        type: 'icon',
        fileName: `${icon.name}.svg`,
        description: `Icon: ${icon.name}`,
        format: 'svg',
        usedIn: icon.usedIn,
      });
    }

    return assets;
  }

  /**
   * Build implementation tasks from developer handoff.
   */
  private buildImplementationTasks(handoff: DeveloperHandoffOutput): ImplementationTaskExport[] {
    return handoff.implementationTasks.map((task, index) => ({
      id: task.id,
      number: index + 1,
      title: task.title,
      description: task.description,
      type: task.type,
      files: task.files,
      dependsOn: task.dependsOn,
      acceptanceCriteria: task.acceptanceCriteria,
      codeGuidance: this.options.includeCodeExamples ? task.codeGuidance : undefined,
      effort: task.effort,
    }));
  }

  /**
   * Build sitemap from developer handoff.
   */
  private buildSitemap(handoff: DeveloperHandoffOutput): ClaudeCodeExportPackage['sitemap'] {
    return {
      pages: handoff.pages.map((page) => ({
        route: page.route,
        title: page.title,
        type: page.pageType,
        parentRoute: page.route.includes('/') ? '/' + page.route.split('/').slice(0, -1).join('/') : undefined,
      })),
    };
  }

  /**
   * Build file structure from developer handoff.
   */
  private buildFileStructure(handoff: DeveloperHandoffOutput): ClaudeCodeExportPackage['fileStructure'] {
    return {
      directories: handoff.fileStructure.directories,
      files: handoff.fileStructure.files,
    };
  }

  /**
   * Build Tailwind config from developer handoff.
   */
  private buildTailwindConfig(handoff: DeveloperHandoffOutput): ClaudeCodeExportPackage['tailwindConfig'] {
    return {
      theme: {
        extend: handoff.cssSpecification.tailwindExtensions,
      },
    };
  }

  /**
   * Build CSS custom properties from developer handoff.
   */
  private buildCSSCustomProperties(handoff: DeveloperHandoffOutput): string {
    const lines = [':root {'];

    for (const prop of handoff.cssSpecification.customProperties) {
      lines.push(`  /* ${prop.description} */`);
      lines.push(`  ${prop.name}: ${prop.value};`);
    }

    lines.push('}');
    return lines.join('\n');
  }

  /**
   * Export package as JSON.
   */
  private async exportJSON(pkg: ClaudeCodeExportPackage): Promise<string> {
    const filePath = join(this.options.outputDir, 'claude-code-export.json');
    await writeFile(filePath, JSON.stringify(pkg, null, 2), 'utf-8');
    this.log('info', `Exported JSON to ${filePath}`);
    return filePath;
  }

  /**
   * Export package as Markdown documentation.
   */
  private async exportMarkdown(pkg: ClaudeCodeExportPackage): Promise<string[]> {
    const files: string[] = [];

    // Main README
    const readmePath = join(this.options.outputDir, 'IMPLEMENTATION.md');
    await writeFile(readmePath, this.generateMainReadme(pkg), 'utf-8');
    files.push(readmePath);

    // Components documentation
    const componentsPath = join(this.options.outputDir, 'COMPONENTS.md');
    await writeFile(componentsPath, this.generateComponentsDocs(pkg), 'utf-8');
    files.push(componentsPath);

    // Pages documentation
    const pagesPath = join(this.options.outputDir, 'PAGES.md');
    await writeFile(pagesPath, this.generatePagesDocs(pkg), 'utf-8');
    files.push(pagesPath);

    // Design tokens documentation
    const tokensPath = join(this.options.outputDir, 'DESIGN_TOKENS.md');
    await writeFile(tokensPath, this.generateTokensDocs(pkg), 'utf-8');
    files.push(tokensPath);

    // Copy documentation
    const copyPath = join(this.options.outputDir, 'COPY.md');
    await writeFile(copyPath, this.generateCopyDocs(pkg), 'utf-8');
    files.push(copyPath);

    // Assets documentation
    const assetsPath = join(this.options.outputDir, 'ASSETS.md');
    await writeFile(assetsPath, this.generateAssetsDocs(pkg), 'utf-8');
    files.push(assetsPath);

    this.log('info', `Exported ${files.length} Markdown files`);
    return files;
  }

  /**
   * Generate main README markdown.
   */
  private generateMainReadme(pkg: ClaudeCodeExportPackage): string {
    return `# ${pkg.metadata.projectName} - Implementation Guide

> Generated by DesignForge v${pkg.metadata.designForgeVersion}
> Export Date: ${pkg.metadata.exportedAt}
> Target Framework: ${pkg.metadata.framework}

## Overview

${pkg.overview.description}

${pkg.overview.targetAudience ? `**Target Audience:** ${pkg.overview.targetAudience}` : ''}

### Business Goals
${pkg.overview.businessGoals.map((g) => `- ${g}`).join('\n')}

### Key Features
${pkg.overview.keyFeatures.map((f) => `- ${f}`).join('\n')}

## Quick Start

### 1. Install Dependencies

\`\`\`bash
# Production dependencies
npm install ${pkg.dependencies.production.map((d) => d.name).join(' ')}

# Development dependencies
npm install -D ${pkg.dependencies.development.map((d) => d.name).join(' ')}
\`\`\`

### 2. Create Directory Structure

\`\`\`
${pkg.fileStructure.directories.map((d) => `${d.path}/ # ${d.purpose}`).join('\n')}
\`\`\`

### 3. Follow Implementation Tasks

See the implementation tasks below in recommended order.

## Sitemap

| Route | Title | Type |
|-------|-------|------|
${pkg.sitemap.pages.map((p) => `| ${p.route} | ${p.title} | ${p.type} |`).join('\n')}

## Implementation Tasks

${pkg.implementationTasks
  .map(
    (task) => `### ${task.number}. ${task.title}

**Type:** ${task.type} | **Effort:** ${task.effort}

${task.description}

**Files:**
${task.files.map((f) => `- \`${f}\``).join('\n')}

**Acceptance Criteria:**
${task.acceptanceCriteria.map((c) => `- [ ] ${c}`).join('\n')}

${task.codeGuidance ? `**Code Guidance:**\n\`\`\`typescript\n${task.codeGuidance}\n\`\`\`` : ''}

---
`
  )
  .join('\n')}

## Documentation

- [Components](./COMPONENTS.md) - Component specifications
- [Pages](./PAGES.md) - Page specifications
- [Design Tokens](./DESIGN_TOKENS.md) - Colors, typography, spacing
- [Copy](./COPY.md) - All copy content
- [Assets](./ASSETS.md) - Images, videos, icons

## Export Files

- \`claude-code-export.json\` - Complete JSON export
- \`IMPLEMENTATION.md\` - This file
- \`COMPONENTS.md\` - Component documentation
- \`PAGES.md\` - Page documentation
- \`DESIGN_TOKENS.md\` - Design tokens
- \`COPY.md\` - Copy content
- \`ASSETS.md\` - Asset requirements
`;
  }

  /**
   * Generate components documentation.
   */
  private generateComponentsDocs(pkg: ClaudeCodeExportPackage): string {
    return `# Components

${pkg.components
  .map(
    (comp) => `## ${comp.name}

**File:** \`${comp.filePath}\`
**Category:** ${comp.category}

### Props

\`\`\`typescript
${comp.propsInterface}
\`\`\`

### Tailwind Classes

**Base:** \`${comp.baseTailwindClasses}\`

**Responsive:**
- Mobile: \`${comp.responsiveClasses.mobile}\`
${comp.responsiveClasses.tablet ? `- Tablet: \`${comp.responsiveClasses.tablet}\`` : ''}
- Desktop: \`${comp.responsiveClasses.desktop}\`

### Variants

${comp.variants.map((v) => `- **${v.name}:** \`${v.tailwindClasses}\``).join('\n')}

### Accessibility

${comp.a11y.map((a) => `- ${a}`).join('\n')}

### Example Usage

\`\`\`tsx
${comp.exampleUsage}
\`\`\`

### Dependencies

${comp.dependencies.length > 0 ? comp.dependencies.map((d) => `- ${d}`).join('\n') : 'None'}

---
`
  )
  .join('\n')}
`;
  }

  /**
   * Generate pages documentation.
   */
  private generatePagesDocs(pkg: ClaudeCodeExportPackage): string {
    return `# Pages

${pkg.pages
  .map(
    (page) => `## ${page.title}

**Route:** \`${page.route}\`
**File:** \`${page.filePath}\`
**Layout:** ${page.layout}

### SEO

- **Title:** ${page.seo.title}
- **Description:** ${page.seo.description}
${page.seo.ogImage ? `- **OG Image:** ${page.seo.ogImage}` : ''}

### Sections

${page.sections
  .map(
    (s) => `#### ${s.order + 1}. ${s.name} (${s.type})

**Components:** ${s.components.join(', ')}

**Tailwind Classes:** \`${s.tailwindClasses}\`
`
  )
  .join('\n')}

---
`
  )
  .join('\n')}
`;
  }

  /**
   * Generate design tokens documentation.
   */
  private generateTokensDocs(pkg: ClaudeCodeExportPackage): string {
    const { designTokens } = pkg;

    return `# Design Tokens

## Colors

| Name | Value | CSS Variable | Tailwind | Usage |
|------|-------|--------------|----------|-------|
${Object.entries(designTokens.colors)
  .map(([name, c]) => `| ${name} | ${c.value} | ${c.cssVariable} | ${c.tailwindClass || '-'} | ${c.usage} |`)
  .join('\n')}

## Typography

| Name | Font | Size | Weight | Line Height | CSS Variable |
|------|------|------|--------|-------------|--------------|
${Object.entries(designTokens.typography)
  .map(([name, t]) => `| ${name} | ${t.fontFamily} | ${t.fontSize} | ${t.fontWeight} | ${t.lineHeight} | ${t.cssVariable} |`)
  .join('\n')}

## Spacing

| Name | Value | CSS Variable | Tailwind |
|------|-------|--------------|----------|
${Object.entries(designTokens.spacing)
  .map(([name, s]) => `| ${name} | ${s.value} | ${s.cssVariable} | ${s.tailwindClass || '-'} |`)
  .join('\n')}

## Border Radius

| Name | Value | CSS Variable | Tailwind |
|------|-------|--------------|----------|
${Object.entries(designTokens.borderRadius)
  .map(([name, r]) => `| ${name} | ${r.value} | ${r.cssVariable} | ${r.tailwindClass || '-'} |`)
  .join('\n')}

## Shadows

| Name | Value | CSS Variable | Tailwind |
|------|-------|--------------|----------|
${Object.entries(designTokens.shadows)
  .map(([name, s]) => `| ${name} | ${s.value} | ${s.cssVariable} | ${s.tailwindClass || '-'} |`)
  .join('\n')}

## Breakpoints

| Name | Value | Tailwind Prefix |
|------|-------|-----------------|
${Object.entries(designTokens.breakpoints)
  .map(([name, b]) => `| ${name} | ${b.value} | ${b.tailwindPrefix} |`)
  .join('\n')}

## CSS Custom Properties

\`\`\`css
${pkg.cssCustomProperties}
\`\`\`
`;
  }

  /**
   * Generate copy documentation.
   */
  private generateCopyDocs(pkg: ClaudeCodeExportPackage): string {
    return `# Copy Content

## Global Copy

| ID | Type | Content |
|----|------|---------|
${pkg.globalCopy.map((c) => `| ${c.id} | ${c.type} | ${c.content} |`).join('\n')}

## Page-Specific Copy

${Object.entries(pkg.pageCopy)
  .map(
    ([pageId, copies]) => `### ${pageId}

| ID | Location | Type | Content |
|----|----------|------|---------|
${copies.map((c) => `| ${c.id} | ${c.location} | ${c.type} | ${c.content} |`).join('\n')}
`
  )
  .join('\n')}
`;
  }

  /**
   * Generate assets documentation.
   */
  private generateAssetsDocs(pkg: ClaudeCodeExportPackage): string {
    const images = pkg.assets.filter((a) => a.type === 'image');
    const videos = pkg.assets.filter((a) => a.type === 'video');
    const icons = pkg.assets.filter((a) => a.type === 'icon');

    return `# Assets

## Images (${images.length})

| ID | File | Dimensions | Format | Description |
|----|------|------------|--------|-------------|
${images.map((i) => `| ${i.id} | ${i.fileName} | ${i.dimensions ? `${i.dimensions.width}x${i.dimensions.height}` : '-'} | ${i.format} | ${i.description} |`).join('\n')}

${
  this.options.includeAssetPrompts
    ? `### Image Generation Prompts

${images
  .filter((i) => i.generationPrompt)
  .map(
    (i) => `#### ${i.id}

**Dimensions:** ${i.dimensions ? `${i.dimensions.width}x${i.dimensions.height}` : 'Not specified'}
**Alt Text:** ${i.altText || 'Not specified'}

\`\`\`
${i.generationPrompt}
\`\`\`
`
  )
  .join('\n')}`
    : ''
}

## Videos (${videos.length})

| ID | File | Duration | Format | Description |
|----|------|----------|--------|-------------|
${videos.map((v) => `| ${v.id} | ${v.fileName} | ${v.duration || '-'} | ${v.format} | ${v.description} |`).join('\n')}

${
  this.options.includeAssetPrompts
    ? `### Video Generation Prompts

${videos
  .filter((v) => v.generationPrompt)
  .map(
    (v) => `#### ${v.id}

**Duration:** ${v.duration || 'Not specified'}

\`\`\`
${v.generationPrompt}
\`\`\`
`
  )
  .join('\n')}`
    : ''
}

## Icons (${icons.length})

| Name | Format | Used In |
|------|--------|---------|
${icons.map((i) => `| ${i.id} | ${i.format} | ${i.usedIn.join(', ')} |`).join('\n')}
`;
  }
}
