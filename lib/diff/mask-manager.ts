/**
 * DesignForge Mask Manager
 *
 * Manages masks for excluding dynamic regions from visual comparison.
 * Supports loading, filtering, and resolving masks to bounding boxes.
 *
 * @module designforge/lib/diff/mask-manager
 */

import * as fs from 'fs';
import type { Mask, BoundingBox } from '../types/capture';
import type { Breakpoint } from '../types/config';
import { MaskSchema } from '../types/capture';
import { z } from 'zod';

/**
 * Schema for mask collection file.
 */
export const MaskCollectionSchema = z.object({
  version: z.literal(1).default(1),
  masks: z.array(MaskSchema),
  lastUpdated: z.string().datetime().optional(),
});
export type MaskCollection = z.infer<typeof MaskCollectionSchema>;

/**
 * Options for filtering masks.
 */
export interface MaskFilterOptions {
  /** URL to match against mask patterns */
  url?: string;
  /** Breakpoint to filter by */
  breakpoint?: Breakpoint;
  /** Only include approved masks (default: true) */
  approvedOnly?: boolean;
}

/**
 * Resolved mask with bounding box.
 */
export interface ResolvedMask {
  /** Original mask ID */
  id: string;
  /** Resolved bounding box */
  bounds: BoundingBox;
  /** Reason for the mask */
  reason: string;
}

/**
 * Match a URL against a glob-like pattern.
 * Supports * for single path segment and ** for multiple segments.
 */
function matchUrlPattern(url: string, pattern: string): boolean {
  if (!pattern) return true;

  // Convert glob pattern to regex
  const regexPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape special regex chars except * and ?
    .replace(/\*\*/g, '.*') // ** matches anything
    .replace(/\*/g, '[^/]*'); // * matches single path segment

  try {
    const regex = new RegExp(`^${regexPattern}$`);
    return regex.test(url);
  } catch {
    // Invalid pattern, fall back to exact match
    return url === pattern;
  }
}

/**
 * Mask Manager for loading and filtering masks.
 */
export class MaskManager {
  private masks: Mask[] = [];
  private resolvedBoundsCache: Map<string, BoundingBox | null> = new Map();

  constructor(initialMasks: Mask[] = []) {
    this.masks = initialMasks;
  }

  /**
   * Load masks from a JSON file.
   */
  static fromFile(filePath: string): MaskManager {
    if (!fs.existsSync(filePath)) {
      return new MaskManager([]);
    }

    const content = fs.readFileSync(filePath, 'utf-8');
    const data = JSON.parse(content);

    // Try parsing as collection first, then as array
    try {
      const collection = MaskCollectionSchema.parse(data);
      return new MaskManager(collection.masks);
    } catch {
      // Try as raw array
      const masks = z.array(MaskSchema).parse(data);
      return new MaskManager(masks);
    }
  }

  /**
   * Load masks from an evidence pack.
   */
  static fromEvidencePack(evidencePack: { masks?: Mask[] }): MaskManager {
    return new MaskManager(evidencePack.masks ?? []);
  }

  /**
   * Get all loaded masks.
   */
  getAllMasks(): Mask[] {
    return [...this.masks];
  }

  /**
   * Get masks filtered by options.
   */
  getMasks(options: MaskFilterOptions = {}): Mask[] {
    const { url, breakpoint, approvedOnly = true } = options;

    return this.masks.filter((mask) => {
      // Filter by approval status
      if (approvedOnly && mask.status !== 'approved') {
        return false;
      }

      // Filter by URL pattern
      if (url && mask.urlPattern && !matchUrlPattern(url, mask.urlPattern)) {
        return false;
      }

      // Filter by breakpoint
      if (breakpoint && mask.breakpoint && mask.breakpoint !== breakpoint) {
        return false;
      }

      return true;
    });
  }

  /**
   * Get approved masks as bounding boxes for pixel diff.
   * Masks without bounds (selector-only) will be skipped unless resolved.
   */
  getApprovedBounds(options: Omit<MaskFilterOptions, 'approvedOnly'> = {}): BoundingBox[] {
    const masks = this.getMasks({ ...options, approvedOnly: true });

    const bounds: BoundingBox[] = [];
    for (const mask of masks) {
      if (mask.bounds) {
        bounds.push(mask.bounds);
      } else if (mask.selector) {
        // Check cache for resolved selector bounds
        const cached = this.resolvedBoundsCache.get(mask.id);
        if (cached) {
          bounds.push(cached);
        }
        // If not cached and selector-only, skip (requires DOM resolution)
      }
    }

    return bounds;
  }

  /**
   * Cache resolved bounds for a selector-based mask.
   * Call this after capturing a page and resolving selectors to boxes.
   */
  cacheResolvedBounds(maskId: string, bounds: BoundingBox | null): void {
    this.resolvedBoundsCache.set(maskId, bounds);
  }

  /**
   * Get resolved masks with their bounding boxes.
   */
  getResolvedMasks(options: MaskFilterOptions = {}): ResolvedMask[] {
    const masks = this.getMasks(options);

    const resolved: ResolvedMask[] = [];
    for (const mask of masks) {
      let bounds: BoundingBox | null = null;

      if (mask.bounds) {
        bounds = mask.bounds;
      } else if (mask.selector) {
        bounds = this.resolvedBoundsCache.get(mask.id) ?? null;
      }

      if (bounds) {
        resolved.push({
          id: mask.id,
          bounds,
          reason: mask.reason,
        });
      }
    }

    return resolved;
  }

  /**
   * Add a mask to the collection.
   */
  addMask(mask: Mask): void {
    this.masks.push(mask);
  }

  /**
   * Remove a mask by ID.
   */
  removeMask(id: string): boolean {
    const initialLength = this.masks.length;
    this.masks = this.masks.filter((m) => m.id !== id);
    this.resolvedBoundsCache.delete(id);
    return this.masks.length < initialLength;
  }

  /**
   * Update a mask's status.
   */
  updateMaskStatus(id: string, status: 'proposed' | 'approved' | 'rejected'): boolean {
    const mask = this.masks.find((m) => m.id === id);
    if (mask) {
      mask.status = status;
      mask.updatedAt = new Date().toISOString();
      return true;
    }
    return false;
  }

  /**
   * Save masks to a JSON file.
   */
  saveToFile(filePath: string): void {
    const collection: MaskCollection = {
      version: 1,
      masks: this.masks,
      lastUpdated: new Date().toISOString(),
    };

    const dir = filePath.substring(0, filePath.lastIndexOf('/'));
    if (dir && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(filePath, JSON.stringify(collection, null, 2));
  }

  /**
   * Get count of masks by status.
   */
  getStatusCounts(): { proposed: number; approved: number; rejected: number } {
    const counts = { proposed: 0, approved: 0, rejected: 0 };
    for (const mask of this.masks) {
      counts[mask.status]++;
    }
    return counts;
  }

  /**
   * Get masks that need review (proposed status).
   */
  getMasksNeedingReview(): Mask[] {
    return this.masks.filter((m) => m.status === 'proposed');
  }
}

/**
 * Create a new mask with defaults.
 */
export function createMask(
  params: Pick<Mask, 'reason'> &
    Partial<Pick<Mask, 'id' | 'selector' | 'bounds' | 'urlPattern' | 'breakpoint' | 'status' | 'proposedBy'>>
): Mask {
  const now = new Date().toISOString();
  return {
    id: params.id ?? `mask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    selector: params.selector,
    bounds: params.bounds,
    reason: params.reason,
    urlPattern: params.urlPattern,
    breakpoint: params.breakpoint,
    status: params.status ?? 'proposed',
    proposedBy: params.proposedBy ?? 'human',
    createdAt: now,
    updatedAt: now,
  };
}
