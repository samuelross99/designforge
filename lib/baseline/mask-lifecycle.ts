/**
 * DesignForge Mask Lifecycle Manager
 *
 * Manages the lifecycle of masks for excluding dynamic regions from visual comparison.
 * Masks flow through: proposed -> approved/rejected
 *
 * @module designforge/lib/baseline/mask-lifecycle
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname } from 'path';
import { existsSync } from 'fs';
import { z } from 'zod';
import { MaskSchema, type Mask, type MaskStatus } from '../types/capture';
import type { Breakpoint } from '../types/config';

/**
 * Schema for the masks JSON file.
 */
const MasksFileSchema = z.object({
  schemaVersion: z.number().default(1),
  masks: z.array(MaskSchema).default([]),
  updatedAt: z.string().datetime(),
});

type MasksFile = z.infer<typeof MasksFileSchema>;

/**
 * Filter options for querying masks.
 */
export interface MaskFilter {
  /** URL to match against urlPattern */
  url?: string;
  /** Breakpoint to match */
  breakpoint?: Breakpoint;
  /** Status to filter by */
  status?: MaskStatus;
  /** Include masks without urlPattern (applies to all URLs) */
  includeGlobal?: boolean;
}

/**
 * Options for proposing a new mask.
 */
export interface ProposeMaskOptions {
  /** CSS selector to match elements */
  selector?: string;
  /** Fixed bounding box (alternative to selector) */
  bounds?: { x: number; y: number; width: number; height: number };
  /** Human-readable description of why this mask exists */
  reason: string;
  /** URL pattern this mask applies to (glob) */
  urlPattern?: string;
  /** Breakpoint this mask applies to (or all if not specified) */
  breakpoint?: Breakpoint;
  /** Who proposed this mask */
  proposedBy?: 'human' | 'ai';
}

/**
 * Manages mask lifecycle: propose, approve, reject, load, save.
 */
export class MaskLifecycleManager {
  private masks: Mask[] = [];
  private filePath: string;
  private loaded = false;

  /**
   * Create a new MaskLifecycleManager.
   *
   * @param filePath - Path to the masks JSON file
   */
  constructor(filePath: string = 'designforge/artifacts/baseline/masks.json') {
    this.filePath = filePath;
  }

  /**
   * Load masks from the JSON file.
   * Creates the file with empty masks if it doesn't exist.
   */
  async loadMasks(): Promise<Mask[]> {
    try {
      if (!existsSync(this.filePath)) {
        // Create empty masks file
        await this.saveMasks();
        this.loaded = true;
        return this.masks;
      }

      const content = await readFile(this.filePath, 'utf-8');
      const data = JSON.parse(content);
      const validated = MasksFileSchema.parse(data);
      this.masks = validated.masks;
      this.loaded = true;
      return this.masks;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // File doesn't exist, start with empty masks
        this.masks = [];
        this.loaded = true;
        return this.masks;
      }
      throw error;
    }
  }

  /**
   * Save masks to the JSON file.
   */
  async saveMasks(): Promise<void> {
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      await mkdir(dir, { recursive: true });
    }

    const data: MasksFile = {
      schemaVersion: 1,
      masks: this.masks,
      updatedAt: new Date().toISOString(),
    };

    await writeFile(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  /**
   * Ensure masks are loaded before operations.
   */
  private async ensureLoaded(): Promise<void> {
    if (!this.loaded) {
      await this.loadMasks();
    }
  }

  /**
   * Generate a unique mask ID.
   */
  private generateId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 8);
    return `mask-${timestamp}-${random}`;
  }

  /**
   * Propose a new mask for review.
   *
   * @param options - Mask options
   * @returns The proposed mask
   */
  async proposeMask(options: ProposeMaskOptions): Promise<Mask> {
    await this.ensureLoaded();

    if (!options.selector && !options.bounds) {
      throw new Error('Either selector or bounds must be provided');
    }

    const now = new Date().toISOString();
    const mask: Mask = {
      id: this.generateId(),
      selector: options.selector,
      bounds: options.bounds,
      reason: options.reason,
      urlPattern: options.urlPattern,
      breakpoint: options.breakpoint,
      status: 'proposed',
      proposedBy: options.proposedBy ?? 'human',
      createdAt: now,
      updatedAt: now,
    };

    // Validate the mask
    MaskSchema.parse(mask);

    this.masks.push(mask);
    await this.saveMasks();

    return mask;
  }

  /**
   * Approve a proposed mask.
   *
   * @param id - Mask ID to approve
   * @returns The approved mask
   * @throws Error if mask not found or not in proposed status
   */
  async approveMask(id: string): Promise<Mask> {
    await this.ensureLoaded();

    const mask = this.masks.find((m) => m.id === id);
    if (!mask) {
      throw new Error(`Mask not found: ${id}`);
    }

    if (mask.status !== 'proposed') {
      throw new Error(`Cannot approve mask with status: ${mask.status}`);
    }

    mask.status = 'approved';
    mask.updatedAt = new Date().toISOString();

    await this.saveMasks();
    return mask;
  }

  /**
   * Reject a proposed mask.
   *
   * @param id - Mask ID to reject
   * @returns The rejected mask
   * @throws Error if mask not found or not in proposed status
   */
  async rejectMask(id: string): Promise<Mask> {
    await this.ensureLoaded();

    const mask = this.masks.find((m) => m.id === id);
    if (!mask) {
      throw new Error(`Mask not found: ${id}`);
    }

    if (mask.status !== 'proposed') {
      throw new Error(`Cannot reject mask with status: ${mask.status}`);
    }

    mask.status = 'rejected';
    mask.updatedAt = new Date().toISOString();

    await this.saveMasks();
    return mask;
  }

  /**
   * Get masks matching the filter criteria.
   *
   * @param filter - Filter options
   * @returns Matching masks
   */
  async getMasks(filter: MaskFilter = {}): Promise<Mask[]> {
    await this.ensureLoaded();

    return this.masks.filter((mask) => {
      // Filter by status
      if (filter.status !== undefined && mask.status !== filter.status) {
        return false;
      }

      // Filter by breakpoint
      if (filter.breakpoint !== undefined) {
        // Include masks that apply to all breakpoints (no breakpoint specified)
        // or masks that match the specific breakpoint
        if (mask.breakpoint !== undefined && mask.breakpoint !== filter.breakpoint) {
          return false;
        }
      }

      // Filter by URL
      if (filter.url !== undefined) {
        if (mask.urlPattern !== undefined) {
          // Mask has a specific URL pattern - it must match
          if (!this.matchesUrlPattern(filter.url, mask.urlPattern)) {
            return false;
          }
        } else {
          // Mask applies to all URLs (no urlPattern = global mask)
          // Include only if includeGlobal is true or undefined
          if (filter.includeGlobal === false) {
            return false;
          }
        }
      }

      return true;
    });
  }

  /**
   * Get approved masks matching the filter criteria.
   * Convenience method that sets status to 'approved'.
   *
   * @param filter - Filter options (status will be overridden to 'approved')
   * @returns Matching approved masks
   */
  async getApprovedMasks(filter: Omit<MaskFilter, 'status'> = {}): Promise<Mask[]> {
    return this.getMasks({ ...filter, status: 'approved', includeGlobal: true });
  }

  /**
   * Get a mask by ID.
   *
   * @param id - Mask ID
   * @returns The mask or undefined if not found
   */
  async getMaskById(id: string): Promise<Mask | undefined> {
    await this.ensureLoaded();
    return this.masks.find((m) => m.id === id);
  }

  /**
   * Get all masks.
   *
   * @returns All masks
   */
  async getAllMasks(): Promise<Mask[]> {
    await this.ensureLoaded();
    return [...this.masks];
  }

  /**
   * Delete a mask.
   *
   * @param id - Mask ID to delete
   * @returns True if deleted, false if not found
   */
  async deleteMask(id: string): Promise<boolean> {
    await this.ensureLoaded();

    const index = this.masks.findIndex((m) => m.id === id);
    if (index === -1) {
      return false;
    }

    this.masks.splice(index, 1);
    await this.saveMasks();
    return true;
  }

  /**
   * Check if a URL matches a glob-like pattern.
   * Supports * for single path segment and ** for multiple segments.
   */
  private matchesUrlPattern(url: string, pattern: string): boolean {
    // Convert glob pattern to regex
    const regexPattern = pattern
      // Escape special regex characters except * and **
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      // Replace ** with a placeholder
      .replace(/\*\*/g, '{{DOUBLE_STAR}}')
      // Replace * with a single path segment matcher
      .replace(/\*/g, '[^/]*')
      // Replace the placeholder with the multi-segment matcher
      .replace(/{{DOUBLE_STAR}}/g, '.*');

    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(url);
  }
}

/**
 * Create a new MaskLifecycleManager with default settings.
 *
 * @param filePath - Optional custom file path for masks JSON
 * @returns A new MaskLifecycleManager instance
 */
export function createMaskLifecycleManager(
  filePath?: string
): MaskLifecycleManager {
  return new MaskLifecycleManager(filePath);
}

/**
 * Default masks file path.
 */
export const DEFAULT_MASKS_FILE = 'designforge/artifacts/baseline/masks.json';
