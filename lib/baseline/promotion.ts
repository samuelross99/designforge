/**
 * DesignForge Promotion Manager
 *
 * Handles baseline version bumping and mask promotion.
 *
 * @module designforge/lib/baseline/promotion
 */

import { promises as fs } from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { inc as semverInc, valid as semverValid } from 'semver';
import { BaselineManifestSchema, type BaselineManifest } from '../types/baseline';
import type { Mask } from '../types/capture';

/**
 * Bump type for version increments.
 */
export type BumpType = 'major' | 'minor' | 'patch';

/**
 * Options for promoting a baseline.
 */
export interface PromoteOptions {
  /** Type of version bump */
  bumpType: BumpType;
  /** Who is approving this promotion */
  approver: string;
  /** Whether to commit changes with git */
  commit?: boolean;
  /** Custom commit message */
  message?: string;
  /** Approved masks to merge into baseline */
  approvedMasks?: Mask[];
}

/**
 * Result of a promotion operation.
 */
export interface PromoteResult {
  /** Previous version */
  previousVersion: string;
  /** New version */
  newVersion: string;
  /** Number of masks merged */
  masksMerged: number;
  /** Path to updated manifest */
  manifestPath: string;
  /** Git commit hash (if committed) */
  commitHash?: string;
  /** Timestamp of promotion */
  promotedAt: string;
}

/**
 * Manages baseline promotion: version bumping and mask merging.
 */
export class PromotionManager {
  private baselineDir: string;

  /**
   * Create a new PromotionManager.
   *
   * @param baselineDir - Path to baseline directory containing manifest.json
   */
  constructor(baselineDir: string) {
    this.baselineDir = baselineDir;
  }

  /**
   * Get the manifest file path.
   */
  private getManifestPath(): string {
    return path.join(this.baselineDir, 'manifest.json');
  }

  /**
   * Load the baseline manifest.
   */
  private async loadManifest(): Promise<BaselineManifest> {
    const manifestPath = this.getManifestPath();

    try {
      const content = await fs.readFile(manifestPath, 'utf-8');
      const data = JSON.parse(content);
      return BaselineManifestSchema.parse(data);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Baseline manifest not found at: ${manifestPath}`);
      }
      throw new Error(`Failed to load baseline manifest: ${error}`);
    }
  }

  /**
   * Save the baseline manifest.
   */
  private async saveManifest(manifest: BaselineManifest): Promise<void> {
    const manifestPath = this.getManifestPath();
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
  }

  /**
   * Bump the version using semver.
   */
  private bumpVersion(currentVersion: string, bumpType: BumpType): string {
    // Validate current version
    if (!semverValid(currentVersion)) {
      throw new Error(`Invalid semver version: ${currentVersion}`);
    }

    const newVersion = semverInc(currentVersion, bumpType);
    if (!newVersion) {
      throw new Error(`Failed to bump version: ${currentVersion} (${bumpType})`);
    }

    return newVersion;
  }

  /**
   * Merge approved masks into the manifest.
   * Adds new masks and updates existing ones by ID.
   */
  private mergeMasks(manifest: BaselineManifest, approvedMasks: Mask[]): number {
    let mergedCount = 0;

    for (const mask of approvedMasks) {
      // Only merge approved masks
      if (mask.status !== 'approved') {
        continue;
      }

      // Check if mask already exists in manifest
      const existingIndex = manifest.masks.findIndex((m) => m.id === mask.id);

      if (existingIndex >= 0) {
        // Update existing mask
        manifest.masks[existingIndex] = { ...mask };
      } else {
        // Add new mask
        manifest.masks.push({ ...mask });
      }

      mergedCount++;
    }

    return mergedCount;
  }

  /**
   * Commit baseline changes with git.
   * Uses execFileSync for safer command execution.
   */
  private commitChanges(message: string): string {
    try {
      // Stage the manifest file
      execFileSync('git', ['add', this.getManifestPath()], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      // Create the commit
      execFileSync('git', ['commit', '-m', message], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      // Get the commit hash
      const hash = execFileSync('git', ['rev-parse', 'HEAD'], {
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      }).trim();

      return hash;
    } catch (error) {
      throw new Error(`Failed to commit changes: ${error}`);
    }
  }

  /**
   * Promote the baseline by bumping version and merging approved masks.
   *
   * @param options - Promotion options
   * @returns Promotion result
   */
  async promote(options: PromoteOptions): Promise<PromoteResult> {
    const { bumpType, approver, commit = false, message, approvedMasks = [] } = options;

    // Load current manifest
    const manifest = await this.loadManifest();
    const previousVersion = manifest.version;

    // Bump version
    const newVersion = this.bumpVersion(previousVersion, bumpType);
    manifest.version = newVersion;

    // Merge approved masks
    const masksMerged = this.mergeMasks(manifest, approvedMasks);

    // Update timestamps and provenance
    const now = new Date().toISOString();
    manifest.updatedAt = now;
    manifest.updatedBy = approver;

    // Add promotion metadata
    if (!manifest.metadata) {
      manifest.metadata = {};
    }
    manifest.metadata.lastPromotion = {
      from: previousVersion,
      to: newVersion,
      by: approver,
      at: now,
      masksMerged,
    };

    // Save manifest
    await this.saveManifest(manifest);

    // Build result
    const result: PromoteResult = {
      previousVersion,
      newVersion,
      masksMerged,
      manifestPath: this.getManifestPath(),
      promotedAt: now,
    };

    // Commit if requested
    if (commit) {
      const commitMessage =
        message || `chore(designforge): promote baseline v${previousVersion} -> v${newVersion}`;
      result.commitHash = this.commitChanges(commitMessage);
    }

    return result;
  }

  /**
   * Get the current baseline version.
   */
  async getCurrentVersion(): Promise<string> {
    const manifest = await this.loadManifest();
    return manifest.version;
  }

  /**
   * Preview what a promotion would do without making changes.
   */
  async previewPromotion(options: Pick<PromoteOptions, 'bumpType' | 'approvedMasks'>): Promise<{
    currentVersion: string;
    newVersion: string;
    masksToMerge: number;
  }> {
    const manifest = await this.loadManifest();
    const newVersion = this.bumpVersion(manifest.version, options.bumpType);

    // Count approved masks
    const masksToMerge = (options.approvedMasks || []).filter(
      (m) => m.status === 'approved'
    ).length;

    return {
      currentVersion: manifest.version,
      newVersion,
      masksToMerge,
    };
  }
}

/**
 * Create a new PromotionManager.
 *
 * @param baselineDir - Path to baseline directory
 * @returns A new PromotionManager instance
 */
export function createPromotionManager(baselineDir: string): PromotionManager {
  return new PromotionManager(baselineDir);
}
