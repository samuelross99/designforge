/**
 * DesignForge Artifact Manifest Generator
 *
 * Generates manifest.json with SHA-256 hashes and paths for all outputs.
 * Used for cache invalidation and artifact integrity verification.
 *
 * @module designforge/lib/reports/manifest-generator
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import {
  type ArtifactManifest,
  type ArtifactFile,
  ArtifactManifestSchema,
  REPORT_SCHEMA_VERSION,
} from '../types/reports';
import type { Breakpoint } from '../types/config';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Output directory for manifests.
 */
export const MANIFEST_OUTPUT_DIR = 'designforge/qa';

/**
 * Default manifest filename.
 */
export const MANIFEST_FILENAME = 'manifest.json';

/**
 * Artifact type to file extension mapping.
 */
export const ARTIFACT_EXTENSIONS: Record<string, ArtifactFile['type']> = {
  '.png': 'screenshot',
  '.jpg': 'screenshot',
  '.jpeg': 'screenshot',
  '.webp': 'screenshot',
  '.json': 'json-report',
  '.md': 'markdown-report',
  '.html': 'evidence-pack',
  '.log': 'console-log',
  '.har': 'network-log',
  '.dom': 'dom-snapshot',
  '.layout': 'layout-artifact',
};

/**
 * Configuration for the manifest generator.
 */
export interface ManifestGeneratorConfig {
  /** Output directory (default: designforge/qa) */
  outputDir?: string;
  /** Manifest filename (default: manifest.json) */
  filename?: string;
  /** Run identifier */
  runId?: string;
  /** Whether to compute file hashes (default: true) */
  computeHashes?: boolean;
  /** Base path for relative paths (default: process.cwd()) */
  basePath?: string;
}

/**
 * Input for a single artifact file.
 */
export interface ArtifactInput {
  /** Absolute or relative path to the file */
  path: string;
  /** Optional artifact type override */
  type?: ArtifactFile['type'];
  /** Optional display name */
  name?: string;
  /** Associated URL (for page-specific artifacts) */
  url?: string;
  /** Associated breakpoint */
  breakpoint?: Breakpoint;
}

/**
 * Page-specific screenshot artifacts.
 */
export interface PageScreenshots {
  /** Page URL */
  url: string;
  /** Breakpoint */
  breakpoint?: Breakpoint;
  /** Path to before screenshot */
  beforePath?: string;
  /** Path to after screenshot */
  afterPath?: string;
  /** Path to diff image */
  diffPath?: string;
}

/**
 * Result of generating a manifest.
 */
export interface ManifestResult {
  /** Whether generation succeeded */
  success: boolean;
  /** Path to the generated manifest */
  manifestPath: string;
  /** The generated manifest */
  manifest: ArtifactManifest | null;
  /** Number of artifacts processed */
  artifactCount: number;
  /** Total size in bytes */
  totalBytes: number;
  /** Any errors encountered */
  errors: string[];
}

// =============================================================================
// Manifest Generator Class
// =============================================================================

/**
 * Generates artifact manifests with file hashes and metadata.
 */
export class ManifestGenerator {
  private config: Required<ManifestGeneratorConfig>;

  constructor(config: ManifestGeneratorConfig = {}) {
    this.config = {
      outputDir: config.outputDir ?? MANIFEST_OUTPUT_DIR,
      filename: config.filename ?? MANIFEST_FILENAME,
      runId: config.runId ?? this.generateRunId(),
      computeHashes: config.computeHashes ?? true,
      basePath: config.basePath ?? process.cwd(),
    };
  }

  /**
   * Generate a manifest from a list of artifact paths.
   */
  generate(artifacts: ArtifactInput[]): ManifestResult {
    const errors: string[] = [];
    const processedArtifacts: ArtifactFile[] = [];
    let totalBytes = 0;
    const countsByType: Record<string, number> = {};

    for (const artifact of artifacts) {
      try {
        const processed = this.processArtifact(artifact);
        if (processed) {
          processedArtifacts.push(processed);
          totalBytes += processed.sizeBytes ?? 0;
          countsByType[processed.type] = (countsByType[processed.type] ?? 0) + 1;
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push(`Failed to process artifact ${artifact.path}: ${errorMessage}`);
      }
    }

    try {
      const manifest = ArtifactManifestSchema.parse({
        schemaVersion: REPORT_SCHEMA_VERSION,
        runId: this.config.runId,
        outputDir: this.config.outputDir,
        artifacts: processedArtifacts,
        totalSizeBytes: totalBytes,
        countsByType,
        generatedAt: new Date().toISOString(),
      });

      const manifestPath = this.writeManifest(manifest);

      return {
        success: true,
        manifestPath,
        manifest,
        artifactCount: processedArtifacts.length,
        totalBytes,
        errors,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      errors.push(`Failed to generate manifest: ${errorMessage}`);

      return {
        success: false,
        manifestPath: '',
        manifest: null,
        artifactCount: 0,
        totalBytes: 0,
        errors,
      };
    }
  }

  /**
   * Generate a manifest from page screenshots.
   */
  generateFromPageScreenshots(pages: PageScreenshots[]): ManifestResult {
    const artifacts: ArtifactInput[] = [];

    for (const page of pages) {
      if (page.beforePath) {
        artifacts.push({
          path: page.beforePath,
          type: 'screenshot',
          name: `Before: ${page.url}`,
          url: page.url,
          breakpoint: page.breakpoint,
        });
      }
      if (page.afterPath) {
        artifacts.push({
          path: page.afterPath,
          type: 'screenshot',
          name: `After: ${page.url}`,
          url: page.url,
          breakpoint: page.breakpoint,
        });
      }
      if (page.diffPath) {
        artifacts.push({
          path: page.diffPath,
          type: 'diff-image',
          name: `Diff: ${page.url}`,
          url: page.url,
          breakpoint: page.breakpoint,
        });
      }
    }

    return this.generate(artifacts);
  }

  /**
   * Generate a manifest by scanning a directory.
   */
  generateFromDirectory(dir: string, options?: { recursive?: boolean; include?: RegExp; exclude?: RegExp }): ManifestResult {
    const artifacts: ArtifactInput[] = [];
    const { recursive = true, include, exclude } = options ?? {};

    const scanDir = (dirPath: string): void => {
      if (!fs.existsSync(dirPath)) {
        return;
      }

      const entries = fs.readdirSync(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);

        if (entry.isDirectory() && recursive) {
          scanDir(fullPath);
        } else if (entry.isFile()) {
          // Apply filters
          if (include && !include.test(entry.name)) {
            continue;
          }
          if (exclude && exclude.test(entry.name)) {
            continue;
          }

          artifacts.push({ path: fullPath });
        }
      }
    };

    scanDir(dir);
    return this.generate(artifacts);
  }

  /**
   * Process a single artifact.
   */
  private processArtifact(artifact: ArtifactInput): ArtifactFile | null {
    const absolutePath = path.isAbsolute(artifact.path)
      ? artifact.path
      : path.resolve(this.config.basePath, artifact.path);

    if (!fs.existsSync(absolutePath)) {
      return null;
    }

    const stats = fs.statSync(absolutePath);
    const ext = path.extname(absolutePath).toLowerCase();
    const type = artifact.type ?? this.inferType(ext, absolutePath);
    const relativePath = path.relative(this.config.basePath, absolutePath);

    const result: ArtifactFile = {
      type,
      name: artifact.name ?? path.basename(absolutePath),
      path: relativePath.replace(/\\/g, '/'), // Normalize path separators
      sizeBytes: stats.size,
      createdAt: stats.mtime.toISOString(),
    };

    // Add optional fields
    if (artifact.url) {
      result.url = artifact.url;
    }
    if (artifact.breakpoint) {
      result.breakpoint = artifact.breakpoint;
    }

    // Add MIME type
    result.mimeType = this.getMimeType(ext);

    // Compute hash if enabled
    if (this.config.computeHashes) {
      result.hash = this.computeFileHash(absolutePath);
    }

    return result;
  }

  /**
   * Infer artifact type from file extension and path.
   */
  private inferType(ext: string, filePath: string): ArtifactFile['type'] {
    // Check for diff images by path pattern
    if (filePath.toLowerCase().includes('diff')) {
      if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
        return 'diff-image';
      }
    }

    // Check extension mapping
    if (ext in ARTIFACT_EXTENSIONS) {
      return ARTIFACT_EXTENSIONS[ext];
    }

    return 'other';
  }

  /**
   * Get MIME type for file extension.
   */
  private getMimeType(ext: string): string {
    const mimeTypes: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.json': 'application/json',
      '.md': 'text/markdown',
      '.html': 'text/html',
      '.txt': 'text/plain',
      '.log': 'text/plain',
      '.har': 'application/json',
    };

    return mimeTypes[ext] ?? 'application/octet-stream';
  }

  /**
   * Compute SHA-256 hash of a file.
   */
  private computeFileHash(filePath: string): string {
    const fileBuffer = fs.readFileSync(filePath);
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    return hashSum.digest('hex');
  }

  /**
   * Generate a unique run ID.
   */
  private generateRunId(): string {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(4).toString('hex');
    return `run-${timestamp}-${random}`;
  }

  /**
   * Write manifest to file.
   */
  private writeManifest(manifest: ArtifactManifest): string {
    const outputDir = path.resolve(this.config.outputDir);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    const manifestPath = path.join(outputDir, this.config.filename);
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');

    return path.relative(process.cwd(), manifestPath);
  }

  /**
   * Get the configured output directory.
   */
  getOutputDir(): string {
    return this.config.outputDir;
  }

  /**
   * Get the configured filename.
   */
  getFilename(): string {
    return this.config.filename;
  }

  /**
   * Get the run ID.
   */
  getRunId(): string {
    return this.config.runId;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a manifest generator with configuration.
 */
export function createManifestGenerator(config?: ManifestGeneratorConfig): ManifestGenerator {
  return new ManifestGenerator(config);
}

/**
 * Generate a manifest from artifact paths in one call.
 */
export function generateManifest(
  artifacts: ArtifactInput[],
  config?: ManifestGeneratorConfig
): ManifestResult {
  const generator = createManifestGenerator(config);
  return generator.generate(artifacts);
}

/**
 * Generate a manifest from page screenshots in one call.
 */
export function generateManifestFromPages(
  pages: PageScreenshots[],
  config?: ManifestGeneratorConfig
): ManifestResult {
  const generator = createManifestGenerator(config);
  return generator.generateFromPageScreenshots(pages);
}

/**
 * Generate a manifest by scanning a directory.
 */
export function generateManifestFromDirectory(
  dir: string,
  config?: ManifestGeneratorConfig,
  options?: { recursive?: boolean; include?: RegExp; exclude?: RegExp }
): ManifestResult {
  const generator = createManifestGenerator(config);
  return generator.generateFromDirectory(dir, options);
}

/**
 * Load an existing manifest from file.
 */
export function loadManifest(manifestPath: string): ArtifactManifest | null {
  try {
    const content = fs.readFileSync(manifestPath, 'utf-8');
    const parsed = JSON.parse(content);
    return ArtifactManifestSchema.parse(parsed);
  } catch {
    return null;
  }
}

/**
 * Verify a manifest's hashes match actual files.
 */
export function verifyManifest(
  manifest: ArtifactManifest,
  basePath: string = process.cwd()
): { valid: boolean; mismatches: string[]; missing: string[] } {
  const mismatches: string[] = [];
  const missing: string[] = [];

  for (const artifact of manifest.artifacts) {
    const absolutePath = path.resolve(basePath, artifact.path);

    if (!fs.existsSync(absolutePath)) {
      missing.push(artifact.path);
      continue;
    }

    if (artifact.hash) {
      const fileBuffer = fs.readFileSync(absolutePath);
      const hashSum = crypto.createHash('sha256');
      hashSum.update(fileBuffer);
      const actualHash = hashSum.digest('hex');

      if (actualHash !== artifact.hash) {
        mismatches.push(artifact.path);
      }
    }
  }

  return {
    valid: mismatches.length === 0 && missing.length === 0,
    mismatches,
    missing,
  };
}

/**
 * Get cache key from manifest (hash of all artifact hashes).
 */
export function getManifestCacheKey(manifest: ArtifactManifest): string {
  const hashes = manifest.artifacts
    .map((a) => a.hash ?? a.path)
    .sort()
    .join(':');

  const hashSum = crypto.createHash('sha256');
  hashSum.update(hashes);
  return hashSum.digest('hex').slice(0, 16);
}
