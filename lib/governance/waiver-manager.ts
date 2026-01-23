/**
 * DesignForge Waiver Manager
 *
 * Manages waivers for suppressing known issues from quality gates.
 * Supports loading/saving from JSON files and applying waivers during synthesis.
 *
 * @module designforge/lib/governance/waiver-manager
 */

import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import {
  type Waiver,
  type WaiverCollection,
  type WaiverScope,
  WaiverSchema,
  WaiverCollectionSchema,
  waiverApplies,
  createWaiver,
  createGlobalScope,
  createScopedWaiver,
} from '../types/governance';
import { type DetectedIssue } from '../types/checkers';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Configuration for WaiverManager.
 */
export const WaiverManagerConfigSchema = z.object({
  /** Path to waivers JSON file */
  filePath: z.string(),
  /** Whether to auto-save after mutations */
  autoSave: z.boolean().default(true),
  /** Whether to create file if it doesn't exist */
  createIfMissing: z.boolean().default(true),
});
export type WaiverManagerConfig = z.infer<typeof WaiverManagerConfigSchema>;

/**
 * Default waiver file name.
 */
export const DEFAULT_WAIVER_FILE = 'waivers.json';

// =============================================================================
// Waiver Application Result
// =============================================================================

/**
 * Result of applying waivers to an issue.
 */
export const WaiverApplicationResultSchema = z.object({
  /** The issue that was checked */
  issue: z.unknown(),
  /** Whether a waiver was applied */
  waived: z.boolean(),
  /** The waiver that was applied (if any) */
  waiver: WaiverSchema.optional(),
  /** Reason waiver was not applied (if not waived) */
  reason: z.string().optional(),
});
export type WaiverApplicationResult = z.infer<typeof WaiverApplicationResultSchema>;

/**
 * Result of batch waiver application.
 */
export const WaiverBatchResultSchema = z.object({
  /** Issues that were waived */
  waived: z.array(WaiverApplicationResultSchema),
  /** Issues that were not waived */
  notWaived: z.array(WaiverApplicationResultSchema),
  /** Expired waivers encountered */
  expiredWaivers: z.array(WaiverSchema),
  /** Summary counts */
  summary: z.object({
    total: z.number().int().nonnegative(),
    waivedCount: z.number().int().nonnegative(),
    notWaivedCount: z.number().int().nonnegative(),
    expiredWaiverCount: z.number().int().nonnegative(),
  }),
});
export type WaiverBatchResult = z.infer<typeof WaiverBatchResultSchema>;

// =============================================================================
// Expired Waiver Warning
// =============================================================================

/**
 * Warning about an expired waiver.
 */
export const ExpiredWaiverWarningSchema = z.object({
  /** The expired waiver */
  waiver: WaiverSchema,
  /** When the waiver expired */
  expiredAt: z.string().datetime(),
  /** How long ago it expired */
  expiredDaysAgo: z.number(),
  /** Issue that would have been waived */
  affectedIssue: z.unknown().optional(),
});
export type ExpiredWaiverWarning = z.infer<typeof ExpiredWaiverWarningSchema>;

// =============================================================================
// WaiverManager Class
// =============================================================================

/**
 * Manages waivers for suppressing known issues.
 */
export class WaiverManager {
  private config: WaiverManagerConfig;
  private collection: WaiverCollection;
  private loaded = false;

  constructor(config: Partial<WaiverManagerConfig> & { filePath: string }) {
    this.config = WaiverManagerConfigSchema.parse(config);
    this.collection = {
      version: 1,
      updatedAt: new Date().toISOString(),
      waivers: [],
    };
  }

  // ===========================================================================
  // Load/Save Operations
  // ===========================================================================

  /**
   * Load waivers from file.
   */
  async load(): Promise<WaiverCollection> {
    return this.loadSync();
  }

  /**
   * Load waivers from file synchronously.
   */
  loadSync(): WaiverCollection {
    const filePath = this.config.filePath;

    if (!fs.existsSync(filePath)) {
      if (this.config.createIfMissing) {
        this.collection = {
          version: 1,
          updatedAt: new Date().toISOString(),
          waivers: [],
        };
        this.saveSync();
      } else {
        throw new Error(`Waiver file not found: ${filePath}`);
      }
    } else {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(content);
      this.collection = WaiverCollectionSchema.parse(parsed);
    }

    this.loaded = true;
    return this.collection;
  }

  /**
   * Save waivers to file.
   */
  async save(): Promise<void> {
    return this.saveSync();
  }

  /**
   * Save waivers to file synchronously.
   */
  saveSync(): void {
    const filePath = this.config.filePath;
    const dir = path.dirname(filePath);

    // Ensure directory exists
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Update timestamp
    this.collection.updatedAt = new Date().toISOString();

    // Write file
    fs.writeFileSync(filePath, JSON.stringify(this.collection, null, 2));
  }

  /**
   * Ensure waivers are loaded.
   */
  private ensureLoaded(): void {
    if (!this.loaded) {
      this.loadSync();
    }
  }

  // ===========================================================================
  // Waiver CRUD Operations
  // ===========================================================================

  /**
   * Add a new waiver.
   */
  addWaiver(options: {
    stableId: string;
    reason: string;
    createdBy: string;
    scope?: WaiverScope;
    expiresAt?: string;
    ticketRef?: string;
    notes?: string;
  }): Waiver {
    this.ensureLoaded();

    const scope = options.scope || createGlobalScope();
    const waiver = createWaiver(
      options.stableId,
      options.reason,
      options.createdBy,
      scope,
      {
        expiresAt: options.expiresAt,
        ticketRef: options.ticketRef,
        notes: options.notes,
      }
    );

    this.collection.waivers.push(waiver);

    if (this.config.autoSave) {
      this.saveSync();
    }

    return waiver;
  }

  /**
   * Get a waiver by ID.
   */
  getWaiver(id: string): Waiver | undefined {
    this.ensureLoaded();
    return this.collection.waivers.find((w) => w.id === id);
  }

  /**
   * Get a waiver by stable ID.
   */
  getWaiverByStableId(stableId: string): Waiver | undefined {
    this.ensureLoaded();
    return this.collection.waivers.find(
      (w) => w.stableId === stableId && w.status === 'active'
    );
  }

  /**
   * Update a waiver.
   */
  updateWaiver(
    id: string,
    updates: Partial<Omit<Waiver, 'id' | 'createdAt' | 'createdBy'>>
  ): Waiver | undefined {
    this.ensureLoaded();

    const index = this.collection.waivers.findIndex((w) => w.id === id);
    if (index === -1) {
      return undefined;
    }

    const existing = this.collection.waivers[index];
    const updated = WaiverSchema.parse({
      ...existing,
      ...updates,
      id: existing.id,
      createdAt: existing.createdAt,
      createdBy: existing.createdBy,
    });

    this.collection.waivers[index] = updated;

    if (this.config.autoSave) {
      this.saveSync();
    }

    return updated;
  }

  /**
   * Revoke a waiver.
   */
  revokeWaiver(id: string): boolean {
    const updated = this.updateWaiver(id, { status: 'revoked' });
    return updated !== undefined;
  }

  /**
   * Delete a waiver permanently.
   */
  deleteWaiver(id: string): boolean {
    this.ensureLoaded();

    const index = this.collection.waivers.findIndex((w) => w.id === id);
    if (index === -1) {
      return false;
    }

    this.collection.waivers.splice(index, 1);

    if (this.config.autoSave) {
      this.saveSync();
    }

    return true;
  }

  /**
   * List all waivers.
   */
  listWaivers(options?: {
    status?: 'active' | 'expired' | 'revoked' | 'superseded';
    stableId?: string;
    includeExpired?: boolean;
  }): Waiver[] {
    this.ensureLoaded();

    let waivers = [...this.collection.waivers];

    // Filter by status
    if (options?.status) {
      waivers = waivers.filter((w) => w.status === options.status);
    }

    // Filter by stable ID
    if (options?.stableId) {
      waivers = waivers.filter((w) => w.stableId === options.stableId);
    }

    // Filter out expired unless explicitly included
    if (!options?.includeExpired && options?.status !== 'expired') {
      const now = new Date();
      waivers = waivers.filter(
        (w) => !w.expiresAt || new Date(w.expiresAt) >= now
      );
    }

    return waivers;
  }

  // ===========================================================================
  // Waiver Application
  // ===========================================================================

  /**
   * Check if an issue is waived.
   */
  isWaived(
    issue: DetectedIssue,
    context?: {
      route?: string;
      breakpoint?: string;
      pageType?: string;
      checker?: string;
    }
  ): WaiverApplicationResult {
    this.ensureLoaded();

    // Find matching waiver by stableId
    const waiver = this.collection.waivers.find(
      (w) =>
        w.stableId === issue.stableId ||
        w.stableId === issue.fingerprints.tier1 ||
        w.stableId === issue.fingerprints.tier2
    );

    if (!waiver) {
      return {
        issue,
        waived: false,
        reason: 'No matching waiver found',
      };
    }

    // Check if waiver is active and not expired
    const now = new Date();
    if (waiver.status !== 'active') {
      return {
        issue,
        waived: false,
        waiver,
        reason: `Waiver status is '${waiver.status}'`,
      };
    }

    if (waiver.expiresAt && new Date(waiver.expiresAt) < now) {
      return {
        issue,
        waived: false,
        waiver,
        reason: `Waiver expired on ${waiver.expiresAt}`,
      };
    }

    // Check if waiver applies to context
    const appliesContext = context
      ? waiverApplies(waiver, {
          route: context.route || issue.url,
          breakpoint: context.breakpoint || issue.breakpoint,
          pageType: context.pageType || issue.pageType,
          checker: context.checker || issue.checkerName,
        })
      : waiverApplies(waiver, {
          route: issue.url,
          breakpoint: issue.breakpoint,
          pageType: issue.pageType,
          checker: issue.checkerName,
        });

    if (!appliesContext) {
      return {
        issue,
        waived: false,
        waiver,
        reason: 'Waiver scope does not match issue context',
      };
    }

    return {
      issue,
      waived: true,
      waiver,
    };
  }

  /**
   * Apply waivers to a batch of issues.
   */
  applyWaivers(
    issues: DetectedIssue[],
    context?: {
      route?: string;
      breakpoint?: string;
      pageType?: string;
      checker?: string;
    }
  ): WaiverBatchResult {
    this.ensureLoaded();

    const waived: WaiverApplicationResult[] = [];
    const notWaived: WaiverApplicationResult[] = [];
    const expiredWaivers: Waiver[] = [];
    const seenExpiredIds = new Set<string>();

    for (const issue of issues) {
      const result = this.isWaived(issue, context);

      // Track expired waivers
      if (result.waiver && result.reason?.includes('expired')) {
        if (!seenExpiredIds.has(result.waiver.id)) {
          expiredWaivers.push(result.waiver);
          seenExpiredIds.add(result.waiver.id);
        }
      }

      if (result.waived) {
        waived.push(result);

        // Increment application count
        if (result.waiver) {
          const idx = this.collection.waivers.findIndex(
            (w) => w.id === result.waiver!.id
          );
          if (idx !== -1) {
            this.collection.waivers[idx].applicationCount++;
          }
        }
      } else {
        notWaived.push(result);
      }
    }

    // Save if any application counts changed
    if (this.config.autoSave && waived.length > 0) {
      this.saveSync();
    }

    return {
      waived,
      notWaived,
      expiredWaivers,
      summary: {
        total: issues.length,
        waivedCount: waived.length,
        notWaivedCount: notWaived.length,
        expiredWaiverCount: expiredWaivers.length,
      },
    };
  }

  /**
   * Get expired waiver warnings for issues.
   */
  getExpiredWaiverWarnings(issues: DetectedIssue[]): ExpiredWaiverWarning[] {
    this.ensureLoaded();

    const warnings: ExpiredWaiverWarning[] = [];
    const now = new Date();

    for (const waiver of this.collection.waivers) {
      if (!waiver.expiresAt) continue;

      const expiresAt = new Date(waiver.expiresAt);
      if (expiresAt >= now) continue;

      // Find affected issue
      const affectedIssue = issues.find(
        (issue) =>
          issue.stableId === waiver.stableId ||
          issue.fingerprints.tier1 === waiver.stableId ||
          issue.fingerprints.tier2 === waiver.stableId
      );

      if (affectedIssue) {
        const expiredDaysAgo = Math.floor(
          (now.getTime() - expiresAt.getTime()) / (1000 * 60 * 60 * 24)
        );

        warnings.push({
          waiver,
          expiredAt: waiver.expiresAt,
          expiredDaysAgo,
          affectedIssue,
        });
      }
    }

    return warnings;
  }

  /**
   * Filter issues to only those not waived.
   */
  filterUnwaivedIssues(issues: DetectedIssue[]): DetectedIssue[] {
    const result = this.applyWaivers(issues);
    return result.notWaived.map((r) => r.issue as DetectedIssue);
  }

  // ===========================================================================
  // Maintenance Operations
  // ===========================================================================

  /**
   * Mark expired waivers as expired status.
   */
  updateExpiredStatus(): number {
    this.ensureLoaded();

    const now = new Date();
    let count = 0;

    for (const waiver of this.collection.waivers) {
      if (
        waiver.status === 'active' &&
        waiver.expiresAt &&
        new Date(waiver.expiresAt) < now
      ) {
        waiver.status = 'expired';
        count++;
      }
    }

    if (this.config.autoSave && count > 0) {
      this.saveSync();
    }

    return count;
  }

  /**
   * Clean up old revoked/expired waivers.
   */
  cleanupOldWaivers(options?: { olderThanDays?: number }): number {
    this.ensureLoaded();

    const olderThanDays = options?.olderThanDays ?? 90;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const originalLength = this.collection.waivers.length;

    this.collection.waivers = this.collection.waivers.filter((w) => {
      // Keep active waivers
      if (w.status === 'active') return true;

      // Remove old expired/revoked waivers
      const createdAt = new Date(w.createdAt);
      return createdAt >= cutoff;
    });

    const removed = originalLength - this.collection.waivers.length;

    if (this.config.autoSave && removed > 0) {
      this.saveSync();
    }

    return removed;
  }

  /**
   * Get the waiver collection.
   */
  getCollection(): WaiverCollection {
    this.ensureLoaded();
    return this.collection;
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create a WaiverManager instance.
 */
export function createWaiverManager(
  filePath: string,
  options?: Partial<Omit<WaiverManagerConfig, 'filePath'>>
): WaiverManager {
  return new WaiverManager({ filePath, ...options });
}

/**
 * Create a WaiverManager with default path in a directory.
 */
export function createWaiverManagerInDir(
  dir: string,
  options?: Partial<Omit<WaiverManagerConfig, 'filePath'>>
): WaiverManager {
  const filePath = path.join(dir, DEFAULT_WAIVER_FILE);
  return createWaiverManager(filePath, options);
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Check if a waiver is expired.
 */
export function isWaiverExpired(waiver: Waiver): boolean {
  if (!waiver.expiresAt) return false;
  return new Date(waiver.expiresAt) < new Date();
}

/**
 * Get days until waiver expires.
 */
export function getDaysUntilExpiry(waiver: Waiver): number | null {
  if (!waiver.expiresAt) return null;

  const now = new Date();
  const expiresAt = new Date(waiver.expiresAt);
  const diff = expiresAt.getTime() - now.getTime();

  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/**
 * Create an expiry date from days from now.
 */
export function createExpiryDate(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString();
}

// Re-export helpers from governance types
export { createGlobalScope, createScopedWaiver, waiverApplies };
