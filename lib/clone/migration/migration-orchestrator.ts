/**
 * DesignForge Migration Orchestrator
 *
 * Orchestrates the export of a clone to a standalone Next.js project.
 *
 * @module designforge/lib/clone/migration/migration-orchestrator
 */

import { join, resolve } from 'path';
import { existsSync } from 'fs';
import { mkdir, writeFile, readFile } from 'fs/promises';
import type { CloneState, GeneratedProject, ExtractedBrand } from '../../types/clone';
import { ProjectScaffolder, type ScaffoldConfig, type ScaffoldResult } from './project-scaffolder';

// =============================================================================
// Types
// =============================================================================

export interface MigrationConfig {
  /** Clone state to migrate */
  cloneState: CloneState;
  /** Project name (kebab-case) */
  projectName: string;
  /** Output directory (defaults to ../{projectName}) */
  outputDir?: string;
  /** Initialize git repository */
  initGit?: boolean;
  /** Generate README */
  includeReadme?: boolean;
  /** Include deployment configs (Vercel, etc.) */
  includeDeployment?: boolean;
  /** Post-migration hooks */
  postMigrationHooks?: Array<(result: MigrationResult) => Promise<void>>;
}

export interface MigrationResult {
  /** Whether migration succeeded */
  success: boolean;
  /** Output directory */
  outputDir: string;
  /** Project name */
  projectName: string;
  /** Source clone ID */
  cloneId: string;
  /** Source URL */
  sourceUrl: string;
  /** Statistics */
  stats: {
    filesCopied: number;
    totalSizeBytes: number;
    totalSizeMB: number;
    pagesCount: number;
    componentsCount: number;
    assetsCount: number;
  };
  /** Warnings */
  warnings: string[];
  /** Error message if failed */
  error?: string;
  /** Migration duration in ms */
  durationMs: number;
  /** Timestamp */
  timestamp: string;
}

export type MigrationEventType =
  | 'migration:started'
  | 'migration:progress'
  | 'migration:scaffolding'
  | 'migration:copying'
  | 'migration:finalizing'
  | 'migration:completed'
  | 'migration:failed';

export interface MigrationEvent {
  type: MigrationEventType;
  cloneId: string;
  projectName: string;
  timestamp: string;
  data?: {
    phase?: string;
    progress?: number;
    message?: string;
    error?: string;
  };
}

export type MigrationEventHandler = (event: MigrationEvent) => void;

// =============================================================================
// Migration Orchestrator
// =============================================================================

export class MigrationOrchestrator {
  private config: MigrationConfig;
  private eventHandlers: MigrationEventHandler[] = [];

  constructor(config: MigrationConfig) {
    this.config = config;
  }

  /**
   * Add an event handler.
   */
  on(handler: MigrationEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      const index = this.eventHandlers.indexOf(handler);
      if (index !== -1) {
        this.eventHandlers.splice(index, 1);
      }
    };
  }

  /**
   * Emit an event.
   */
  private emit(type: MigrationEventType, data?: MigrationEvent['data']): void {
    const event: MigrationEvent = {
      type,
      cloneId: this.config.cloneState.metadata.id,
      projectName: this.config.projectName,
      timestamp: new Date().toISOString(),
      data,
    };

    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[MigrationOrchestrator] Event handler error:', error);
      }
    }
  }

  /**
   * Execute the migration.
   */
  async migrate(): Promise<MigrationResult> {
    const startTime = Date.now();
    const warnings: string[] = [];

    const { cloneState, projectName } = this.config;
    const cloneId = cloneState.metadata.id;
    const sourceUrl = cloneState.metadata.sourceUrl;

    this.emit('migration:started', { message: 'Starting migration' });

    try {
      // Validate clone state
      if (cloneState.metadata.status !== 'ready') {
        throw new Error(`Clone is not ready. Current status: ${cloneState.metadata.status}`);
      }

      if (!cloneState.generatedProject) {
        throw new Error('No generated project found in clone state');
      }

      // Determine output directory
      const outputDir = this.config.outputDir || resolve('..', projectName);

      // Check if output already exists
      if (existsSync(outputDir)) {
        throw new Error(`Output directory already exists: ${outputDir}`);
      }

      // Get source directory
      const sourceDir = cloneState.generatedProject.directory;
      if (!existsSync(sourceDir)) {
        throw new Error(`Source directory not found: ${sourceDir}`);
      }

      this.emit('migration:scaffolding', { phase: 'Scaffolding project', progress: 10 });

      // Create scaffolder config
      const scaffoldConfig: ScaffoldConfig = {
        projectName,
        outputDir,
        sourceDir,
        initGit: this.config.initGit ?? true,
        includeReadme: this.config.includeReadme ?? true,
        includeDeployment: this.config.includeDeployment ?? true,
        brand: cloneState.brand,
        sourceUrl,
      };

      // Scaffold the project
      const scaffolder = new ProjectScaffolder(scaffoldConfig);
      this.emit('migration:copying', { phase: 'Copying files', progress: 30 });

      const scaffoldResult = await scaffolder.scaffold();

      if (!scaffoldResult.success) {
        throw new Error(scaffoldResult.error || 'Scaffolding failed');
      }

      warnings.push(...scaffoldResult.warnings);

      this.emit('migration:finalizing', { phase: 'Finalizing', progress: 80 });

      // Generate migration manifest
      await this.generateMigrationManifest(outputDir, cloneState, scaffoldResult);

      // Run post-migration hooks
      if (this.config.postMigrationHooks) {
        for (const hook of this.config.postMigrationHooks) {
          try {
            const result: MigrationResult = {
              success: true,
              outputDir,
              projectName,
              cloneId,
              sourceUrl,
              stats: {
                filesCopied: scaffoldResult.filesCopied,
                totalSizeBytes: scaffoldResult.totalSizeBytes,
                totalSizeMB: Math.round(scaffoldResult.totalSizeBytes / (1024 * 1024) * 100) / 100,
                pagesCount: cloneState.pages?.length || 0,
                componentsCount: cloneState.generatedProject.componentsExtracted || 0,
                assetsCount: cloneState.assetManifest?.totalAssets || 0,
              },
              warnings,
              durationMs: Date.now() - startTime,
              timestamp: new Date().toISOString(),
            };
            await hook(result);
          } catch (hookError) {
            warnings.push(`Post-migration hook failed: ${hookError instanceof Error ? hookError.message : String(hookError)}`);
          }
        }
      }

      const result: MigrationResult = {
        success: true,
        outputDir,
        projectName,
        cloneId,
        sourceUrl,
        stats: {
          filesCopied: scaffoldResult.filesCopied,
          totalSizeBytes: scaffoldResult.totalSizeBytes,
          totalSizeMB: Math.round(scaffoldResult.totalSizeBytes / (1024 * 1024) * 100) / 100,
          pagesCount: cloneState.pages?.length || 0,
          componentsCount: cloneState.generatedProject.componentsExtracted || 0,
          assetsCount: cloneState.assetManifest?.totalAssets || 0,
        },
        warnings,
        durationMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      };

      this.emit('migration:completed', { progress: 100, message: 'Migration complete' });

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.emit('migration:failed', { error: errorMessage });

      return {
        success: false,
        outputDir: this.config.outputDir || resolve('..', projectName),
        projectName,
        cloneId,
        sourceUrl,
        stats: {
          filesCopied: 0,
          totalSizeBytes: 0,
          totalSizeMB: 0,
          pagesCount: 0,
          componentsCount: 0,
          assetsCount: 0,
        },
        warnings,
        error: errorMessage,
        durationMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      };
    }
  }

  /**
   * Generate migration manifest.
   */
  private async generateMigrationManifest(
    outputDir: string,
    cloneState: CloneState,
    scaffoldResult: ScaffoldResult
  ): Promise<void> {
    const manifest = {
      version: '1.0.0',
      generatedWith: 'DesignForge',
      generatedAt: new Date().toISOString(),
      source: {
        cloneId: cloneState.metadata.id,
        sourceUrl: cloneState.metadata.sourceUrl,
        sourceDomain: cloneState.metadata.sourceDomain,
        clonedAt: cloneState.metadata.createdAt,
      },
      project: {
        name: this.config.projectName,
        framework: 'nextjs-app',
        typescript: true,
        tailwind: true,
      },
      stats: {
        pagesExtracted: cloneState.pages?.length || 0,
        componentsGenerated: cloneState.generatedProject?.componentsExtracted || 0,
        assetsDownloaded: cloneState.assetManifest?.totalAssets || 0,
        filesCopied: scaffoldResult.filesCopied,
        totalSizeBytes: scaffoldResult.totalSizeBytes,
      },
      brand: cloneState.brand ? {
        name: cloneState.brand.name,
        hasPrimaryColor: !!cloneState.brand.colors?.primary,
        hasSecondaryColor: !!cloneState.brand.colors?.secondary,
        hasLogo: !!cloneState.brand.logo,
      } : null,
    };

    await writeFile(
      join(outputDir, 'designforge-manifest.json'),
      JSON.stringify(manifest, null, 2)
    );
  }
}

/**
 * Create a migration orchestrator.
 */
export function createMigrationOrchestrator(config: MigrationConfig): MigrationOrchestrator {
  return new MigrationOrchestrator(config);
}

/**
 * Quick migration function.
 */
export async function migrateClone(
  cloneState: CloneState,
  projectName: string,
  options?: Partial<Omit<MigrationConfig, 'cloneState' | 'projectName'>>
): Promise<MigrationResult> {
  const orchestrator = new MigrationOrchestrator({
    cloneState,
    projectName,
    ...options,
  });

  return orchestrator.migrate();
}
