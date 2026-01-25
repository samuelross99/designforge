/**
 * DesignForge Feature Composer
 *
 * Composes selected feature modules into the base template.
 * Handles file copying, merging, and conflict resolution.
 *
 * @module designforge/lib/clone/generators/feature-composer
 */

import { join, dirname } from 'path';
import { mkdir, readFile, writeFile, copyFile, readdir, stat } from 'fs/promises';
import { existsSync } from 'fs';
import type {
  TemplateFeature,
  FeatureModuleManifest,
  FeatureCompositionConfig,
  FeatureCompositionResult,
} from '../../types/template';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for feature composition.
 */
export interface FeatureComposerOptions {
  /** Enable verbose logging */
  verbose?: boolean;
  /** Dry run - don't write files */
  dryRun?: boolean;
}

/**
 * Result of composing a single feature.
 */
interface SingleFeatureResult {
  feature: TemplateFeature;
  filesCreated: number;
  filesModified: number;
  sizeBytes: number;
  warnings: string[];
  errors: string[];
}

// =============================================================================
// Constants
// =============================================================================

const FEATURES_DIR = join(process.cwd(), 'templates', 'features');

// Files that should be merged rather than overwritten
const MERGE_FILES = [
  'package.json',
  'tailwind.config.ts',
  'app/globals.css',
  'components/index.ts',
];

// =============================================================================
// Feature Composer Class
// =============================================================================

/**
 * Composes feature modules into a base template.
 */
export class FeatureComposer {
  private options: Required<FeatureComposerOptions>;
  private manifests: Map<TemplateFeature, FeatureModuleManifest> = new Map();

  constructor(options: FeatureComposerOptions = {}) {
    this.options = {
      verbose: options.verbose ?? false,
      dryRun: options.dryRun ?? false,
    };
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(message: string): void {
    if (this.options.verbose) {
      console.log(`[FeatureComposer] ${message}`);
    }
  }

  /**
   * Load manifest for a feature.
   */
  async loadManifest(feature: TemplateFeature): Promise<FeatureModuleManifest | null> {
    // Check cache
    if (this.manifests.has(feature)) {
      return this.manifests.get(feature)!;
    }

    const manifestPath = join(FEATURES_DIR, feature, 'manifest.json');

    if (!existsSync(manifestPath)) {
      this.log(`Manifest not found for feature: ${feature}`);
      return null;
    }

    try {
      const content = await readFile(manifestPath, 'utf-8');
      const manifest = JSON.parse(content) as FeatureModuleManifest;
      manifest.directory = join(FEATURES_DIR, feature);
      this.manifests.set(feature, manifest);
      return manifest;
    } catch (error) {
      this.log(`Failed to load manifest for ${feature}: ${error}`);
      return null;
    }
  }

  /**
   * Compose features into the output directory.
   */
  async compose(config: FeatureCompositionConfig): Promise<FeatureCompositionResult> {
    const { outputDir, features, variables, conflictStrategy = 'skip' } = config;

    this.log(`Composing ${features.length} features into ${outputDir}`);

    const result: FeatureCompositionResult = {
      composedFeatures: [],
      filesCreated: 0,
      filesModified: 0,
      totalSizeBytes: 0,
      warnings: [],
      errors: [],
    };

    // Load all manifests first
    const manifests: FeatureModuleManifest[] = [];
    for (const feature of features) {
      const manifest = await this.loadManifest(feature);
      if (manifest) {
        manifests.push(manifest);
      } else {
        result.warnings?.push(`Feature ${feature} has no manifest, skipping`);
      }
    }

    // Check for missing dependencies
    const missingDeps = this.checkDependencies(manifests, features);
    if (missingDeps.length > 0) {
      for (const msg of missingDeps) {
        result.warnings?.push(msg);
      }
    }

    // Check for conflicts between features
    const conflicts = this.checkConflicts(manifests);
    if (conflicts.length > 0) {
      for (const conflict of conflicts) {
        result.warnings?.push(conflict);
      }
    }

    // Compose each feature
    for (const manifest of manifests) {
      const featureResult = await this.composeFeature(
        manifest,
        outputDir,
        variables,
        conflictStrategy
      );

      result.composedFeatures.push(manifest.feature);
      result.filesCreated += featureResult.filesCreated;
      result.filesModified += featureResult.filesModified;
      result.totalSizeBytes += featureResult.sizeBytes;
      result.warnings?.push(...featureResult.warnings);
      result.errors?.push(...featureResult.errors);
    }

    // Update package.json with dependencies
    await this.updatePackageJson(outputDir, manifests);

    // Update tailwind config with plugins
    await this.updateTailwindConfig(outputDir, manifests);

    this.log(`Composition complete: ${result.filesCreated} created, ${result.filesModified} modified`);

    return result;
  }

  /**
   * Compose a single feature into the output.
   */
  private async composeFeature(
    manifest: FeatureModuleManifest,
    outputDir: string,
    variables?: Record<string, string>,
    conflictStrategy: 'overwrite' | 'skip' | 'merge' = 'skip'
  ): Promise<SingleFeatureResult> {
    this.log(`Composing feature: ${manifest.feature}`);

    const result: SingleFeatureResult = {
      feature: manifest.feature,
      filesCreated: 0,
      filesModified: 0,
      sizeBytes: 0,
      warnings: [],
      errors: [],
    };

    for (const file of manifest.files) {
      const sourcePath = join(manifest.directory, file.source);
      const destPath = join(outputDir, file.destination);

      // Check if source exists
      if (!existsSync(sourcePath)) {
        result.warnings.push(`Source file not found: ${file.source}`);
        continue;
      }

      // Check if destination exists
      const destExists = existsSync(destPath);

      if (destExists) {
        if (conflictStrategy === 'skip') {
          result.warnings.push(`Skipped existing file: ${file.destination}`);
          continue;
        } else if (conflictStrategy === 'merge' && MERGE_FILES.includes(file.destination)) {
          // Handle merge
          await this.mergeFile(sourcePath, destPath, file.type);
          result.filesModified++;
          continue;
        }
        // Otherwise overwrite
      }

      // Ensure directory exists
      await mkdir(dirname(destPath), { recursive: true });

      // Copy file
      if (!this.options.dryRun) {
        await this.copyWithVariables(sourcePath, destPath, variables);
      }

      const stats = await stat(sourcePath);
      result.sizeBytes += stats.size;
      result.filesCreated++;

      this.log(`  Copied: ${file.source} -> ${file.destination}`);
    }

    return result;
  }

  /**
   * Copy a file with variable substitution.
   */
  private async copyWithVariables(
    sourcePath: string,
    destPath: string,
    variables?: Record<string, string>
  ): Promise<void> {
    // Check if it's a text file
    const textExtensions = ['.ts', '.tsx', '.js', '.jsx', '.json', '.css', '.md', '.html'];
    const ext = sourcePath.slice(sourcePath.lastIndexOf('.'));
    const isTextFile = textExtensions.includes(ext);

    if (isTextFile && variables && Object.keys(variables).length > 0) {
      let content = await readFile(sourcePath, 'utf-8');

      // Replace variables
      for (const [key, value] of Object.entries(variables)) {
        const pattern = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        content = content.replace(pattern, value);
      }

      await writeFile(destPath, content, 'utf-8');
    } else {
      await copyFile(sourcePath, destPath);
    }
  }

  /**
   * Merge a file (for package.json, tailwind config, etc.).
   */
  private async mergeFile(
    sourcePath: string,
    destPath: string,
    fileType: string
  ): Promise<void> {
    if (this.options.dryRun) return;

    const sourceContent = await readFile(sourcePath, 'utf-8');
    const destContent = await readFile(destPath, 'utf-8');

    let mergedContent: string;

    if (destPath.endsWith('package.json')) {
      mergedContent = this.mergePackageJson(sourceContent, destContent);
    } else if (destPath.endsWith('index.ts')) {
      mergedContent = this.mergeExports(sourceContent, destContent);
    } else if (destPath.endsWith('.css')) {
      mergedContent = this.mergeCss(sourceContent, destContent);
    } else {
      // Default: append source to dest
      mergedContent = destContent + '\n' + sourceContent;
    }

    await writeFile(destPath, mergedContent, 'utf-8');
  }

  /**
   * Merge package.json files.
   */
  private mergePackageJson(source: string, dest: string): string {
    const sourceJson = JSON.parse(source);
    const destJson = JSON.parse(dest);

    // Merge dependencies
    if (sourceJson.dependencies) {
      destJson.dependencies = {
        ...destJson.dependencies,
        ...sourceJson.dependencies,
      };
    }

    // Merge devDependencies
    if (sourceJson.devDependencies) {
      destJson.devDependencies = {
        ...destJson.devDependencies,
        ...sourceJson.devDependencies,
      };
    }

    return JSON.stringify(destJson, null, 2);
  }

  /**
   * Merge export statements.
   */
  private mergeExports(source: string, dest: string): string {
    // Extract export lines from source
    const sourceExports = source
      .split('\n')
      .filter((line) => line.startsWith('export'));

    // Add to dest if not already present
    const destLines = dest.split('\n');
    for (const exportLine of sourceExports) {
      if (!destLines.includes(exportLine)) {
        destLines.push(exportLine);
      }
    }

    return destLines.join('\n');
  }

  /**
   * Merge CSS files.
   */
  private mergeCss(source: string, dest: string): string {
    // Simple append for CSS
    return dest.trim() + '\n\n/* Feature styles */\n' + source.trim();
  }

  /**
   * Check for missing feature dependencies.
   */
  private checkDependencies(
    manifests: FeatureModuleManifest[],
    requestedFeatures: TemplateFeature[]
  ): string[] {
    const warnings: string[] = [];
    const featureSet = new Set(requestedFeatures);

    for (const manifest of manifests) {
      if (manifest.requiresFeatures) {
        for (const dep of manifest.requiresFeatures) {
          if (!featureSet.has(dep)) {
            warnings.push(
              `Feature ${manifest.feature} requires ${dep} which is not included`
            );
          }
        }
      }
    }

    return warnings;
  }

  /**
   * Check for conflicts between feature manifests.
   */
  private checkConflicts(manifests: FeatureModuleManifest[]): string[] {
    const conflicts: string[] = [];
    const destinationMap = new Map<string, TemplateFeature>();

    for (const manifest of manifests) {
      // Check file conflicts
      for (const file of manifest.files) {
        const existing = destinationMap.get(file.destination);
        if (existing) {
          conflicts.push(
            `File conflict: ${file.destination} is provided by both ${existing} and ${manifest.feature}`
          );
        } else {
          destinationMap.set(file.destination, manifest.feature);
        }
      }

      // Check feature conflicts
      if (manifest.conflictsWith) {
        for (const conflict of manifest.conflictsWith) {
          const conflicting = manifests.find((m) => m.feature === conflict);
          if (conflicting) {
            conflicts.push(
              `Feature conflict: ${manifest.feature} conflicts with ${conflict}`
            );
          }
        }
      }
    }

    return conflicts;
  }

  /**
   * Update package.json with feature dependencies.
   */
  private async updatePackageJson(
    outputDir: string,
    manifests: FeatureModuleManifest[]
  ): Promise<void> {
    const packagePath = join(outputDir, 'package.json');
    if (!existsSync(packagePath)) return;

    if (this.options.dryRun) return;

    const content = await readFile(packagePath, 'utf-8');
    const packageJson = JSON.parse(content);

    // Collect all dependencies from manifests
    for (const manifest of manifests) {
      if (manifest.dependencies) {
        packageJson.dependencies = {
          ...packageJson.dependencies,
          ...manifest.dependencies,
        };
      }
      if (manifest.devDependencies) {
        packageJson.devDependencies = {
          ...packageJson.devDependencies,
          ...manifest.devDependencies,
        };
      }
    }

    await writeFile(packagePath, JSON.stringify(packageJson, null, 2), 'utf-8');
    this.log('Updated package.json with feature dependencies');
  }

  /**
   * Update tailwind config with feature plugins.
   */
  private async updateTailwindConfig(
    outputDir: string,
    manifests: FeatureModuleManifest[]
  ): Promise<void> {
    const tailwindPath = join(outputDir, 'tailwind.config.ts');
    if (!existsSync(tailwindPath)) return;

    // Collect all plugins
    const plugins: string[] = [];
    for (const manifest of manifests) {
      if (manifest.tailwindPlugins) {
        plugins.push(...manifest.tailwindPlugins);
      }
    }

    if (plugins.length === 0) return;
    if (this.options.dryRun) return;

    let content = await readFile(tailwindPath, 'utf-8');

    // Add plugin imports
    const importStatements = plugins
      .map((plugin) => `import ${plugin.replace(/[^a-zA-Z]/g, '')} from '${plugin}';`)
      .join('\n');

    // Add to plugins array
    const pluginNames = plugins
      .map((plugin) => plugin.replace(/[^a-zA-Z]/g, ''))
      .join(', ');

    // Simple injection - look for plugins: [] and add
    if (content.includes('plugins: []')) {
      content = content.replace('plugins: []', `plugins: [${pluginNames}]`);
    } else if (content.includes('plugins: [')) {
      content = content.replace('plugins: [', `plugins: [${pluginNames}, `);
    }

    // Add imports at the top
    if (importStatements) {
      content = importStatements + '\n' + content;
    }

    await writeFile(tailwindPath, content, 'utf-8');
    this.log('Updated tailwind.config.ts with feature plugins');
  }

  /**
   * Get list of available features.
   */
  async getAvailableFeatures(): Promise<TemplateFeature[]> {
    const features: TemplateFeature[] = [];

    if (!existsSync(FEATURES_DIR)) {
      return features;
    }

    const entries = await readdir(FEATURES_DIR);

    for (const entry of entries) {
      const featurePath = join(FEATURES_DIR, entry);
      const stats = await stat(featurePath);

      if (stats.isDirectory()) {
        const manifestPath = join(featurePath, 'manifest.json');
        if (existsSync(manifestPath)) {
          features.push(entry as TemplateFeature);
        }
      }
    }

    return features;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a feature composer instance.
 */
export function createFeatureComposer(options?: FeatureComposerOptions): FeatureComposer {
  return new FeatureComposer(options);
}

/**
 * Quick function to compose features.
 */
export async function composeFeatures(
  config: FeatureCompositionConfig,
  options?: FeatureComposerOptions
): Promise<FeatureCompositionResult> {
  const composer = new FeatureComposer(options);
  return composer.compose(config);
}
