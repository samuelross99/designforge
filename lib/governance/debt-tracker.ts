/**
 * DesignForge Known Debt Tracker
 *
 * Tracks known design debt items, generates summaries, and identifies overdue items.
 *
 * @module designforge/lib/governance/debt-tracker
 */

import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import {
  type KnownDebt,
  type KnownDebtCollection,
  type DebtSummary,
  type DebtSeverity,
  type DebtCategory,
  type DebtPriority,
  KnownDebtSchema,
  KnownDebtCollectionSchema,
  createKnownDebt,
  calculateDebtSummary,
} from '../types/governance';
import { type DetectedIssue } from '../types/checkers';

// =============================================================================
// Configuration
// =============================================================================

/**
 * Configuration for DebtTracker.
 */
export const DebtTrackerConfigSchema = z.object({
  /** Path to debt JSON file */
  filePath: z.string(),
  /** Whether to auto-save after mutations */
  autoSave: z.boolean().default(true),
  /** Whether to create file if it doesn't exist */
  createIfMissing: z.boolean().default(true),
});
export type DebtTrackerConfig = z.infer<typeof DebtTrackerConfigSchema>;

/**
 * Default debt file name.
 */
export const DEFAULT_DEBT_FILE = 'known-debt.json';

// =============================================================================
// Debt Query Options
// =============================================================================

/**
 * Options for querying debt entries.
 */
export const DebtQueryOptionsSchema = z.object({
  /** Filter by severity */
  severity: z.array(z.string()).optional(),
  /** Filter by category */
  category: z.array(z.string()).optional(),
  /** Filter by priority */
  priority: z.array(z.string()).optional(),
  /** Filter by status */
  status: z.array(z.string()).optional(),
  /** Only include overdue items */
  overdueOnly: z.boolean().optional(),
  /** Only include items with ticket refs */
  withTicketOnly: z.boolean().optional(),
  /** Filter by affected route */
  route: z.string().optional(),
  /** Filter by affected breakpoint */
  breakpoint: z.string().optional(),
});
export type DebtQueryOptions = z.infer<typeof DebtQueryOptionsSchema>;

// =============================================================================
// Debt Report
// =============================================================================

/**
 * Debt report for PR comments or summaries.
 */
export const DebtReportSchema = z.object({
  /** Report generation timestamp */
  generatedAt: z.string().datetime(),
  /** Total debt count */
  total: z.number().int().nonnegative(),
  /** Summary by severity */
  bySeverity: z.record(z.string(), z.number().int().nonnegative()),
  /** Summary by category */
  byCategory: z.record(z.string(), z.number().int().nonnegative()),
  /** Summary by priority */
  byPriority: z.record(z.string(), z.number().int().nonnegative()),
  /** Overdue items */
  overdue: z.array(KnownDebtSchema),
  /** High priority items (P0, P1) */
  highPriority: z.array(KnownDebtSchema),
  /** Recently added items (last 7 days) */
  recentlyAdded: z.array(KnownDebtSchema),
  /** Markdown formatted report */
  markdown: z.string(),
});
export type DebtReport = z.infer<typeof DebtReportSchema>;

// =============================================================================
// DebtTracker Class
// =============================================================================

/**
 * Tracks known design debt items.
 */
export class DebtTracker {
  private config: DebtTrackerConfig;
  private collection: KnownDebtCollection;
  private loaded = false;

  constructor(config: Partial<DebtTrackerConfig> & { filePath: string }) {
    this.config = DebtTrackerConfigSchema.parse(config);
    this.collection = {
      version: 1,
      updatedAt: new Date().toISOString(),
      entries: [],
    };
  }

  // ===========================================================================
  // Load/Save Operations
  // ===========================================================================

  /**
   * Load debt entries from file.
   */
  async load(): Promise<KnownDebtCollection> {
    return this.loadSync();
  }

  /**
   * Load debt entries from file synchronously.
   */
  loadSync(): KnownDebtCollection {
    const filePath = this.config.filePath;

    if (!fs.existsSync(filePath)) {
      if (this.config.createIfMissing) {
        this.collection = {
          version: 1,
          updatedAt: new Date().toISOString(),
          entries: [],
        };
        this.saveSync();
      } else {
        throw new Error(`Debt file not found: ${filePath}`);
      }
    } else {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(content);
      this.collection = KnownDebtCollectionSchema.parse(parsed);
    }

    this.loaded = true;
    return this.collection;
  }

  /**
   * Save debt entries to file.
   */
  async save(): Promise<void> {
    return this.saveSync();
  }

  /**
   * Save debt entries to file synchronously.
   */
  saveSync(): void {
    const filePath = this.config.filePath;
    const dir = path.dirname(filePath);

    // Ensure directory exists
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Update timestamp and summary
    this.collection.updatedAt = new Date().toISOString();
    this.collection.summary = calculateDebtSummary(this.collection.entries);

    // Write file
    fs.writeFileSync(filePath, JSON.stringify(this.collection, null, 2));
  }

  /**
   * Ensure collection is loaded.
   */
  private ensureLoaded(): void {
    if (!this.loaded) {
      this.loadSync();
    }
  }

  // ===========================================================================
  // Debt CRUD Operations
  // ===========================================================================

  /**
   * Add a new known debt entry.
   */
  addDebt(options: {
    stableId: string;
    title: string;
    severity: DebtSeverity;
    category: DebtCategory;
    description?: string;
    priority?: DebtPriority;
    affectedRoutes?: string[];
    affectedBreakpoints?: string[];
    identifiedBy?: string;
    targetFixDate?: string;
    ticketRef?: string;
  }): KnownDebt {
    this.ensureLoaded();

    const debt = createKnownDebt(
      options.stableId,
      options.title,
      options.severity,
      options.category,
      {
        description: options.description,
        priority: options.priority,
        affectedRoutes: options.affectedRoutes,
        affectedBreakpoints: options.affectedBreakpoints,
        identifiedBy: options.identifiedBy,
        targetFixDate: options.targetFixDate,
        ticketRef: options.ticketRef,
      }
    );

    this.collection.entries.push(debt);

    if (this.config.autoSave) {
      this.saveSync();
    }

    return debt;
  }

  /**
   * Add debt from a detected issue.
   */
  addDebtFromIssue(
    issue: DetectedIssue,
    options?: {
      title?: string;
      priority?: DebtPriority;
      targetFixDate?: string;
      ticketRef?: string;
      identifiedBy?: string;
    }
  ): KnownDebt {
    // Map issue category to debt category
    const categoryMap: Record<string, DebtCategory> = {
      accessibility: 'accessibility',
      contrast: 'contrast',
      interaction: 'touch-target',
      responsive: 'responsiveness',
      visual: 'visual-regression',
      typography: 'typography',
      spacing: 'layout',
      performance: 'performance',
      seo: 'seo',
      console: 'console-errors',
    };

    const category = categoryMap[issue.category] || 'other';

    return this.addDebt({
      stableId: issue.stableId,
      title: options?.title || issue.message,
      severity: issue.severity,
      category,
      description: issue.evidence?.htmlSnippet,
      priority: options?.priority,
      affectedRoutes: issue.url ? [issue.url] : [],
      affectedBreakpoints: issue.breakpoint ? [issue.breakpoint] : [],
      identifiedBy: options?.identifiedBy,
      targetFixDate: options?.targetFixDate,
      ticketRef: options?.ticketRef,
    });
  }

  /**
   * Get a debt entry by ID.
   */
  getDebt(id: string): KnownDebt | undefined {
    this.ensureLoaded();
    return this.collection.entries.find((d) => d.id === id);
  }

  /**
   * Get a debt entry by stable ID.
   */
  getDebtByStableId(stableId: string): KnownDebt | undefined {
    this.ensureLoaded();
    return this.collection.entries.find(
      (d) => d.stableId === stableId && d.status !== 'fixed' && d.status !== 'wont-fix'
    );
  }

  /**
   * Update a debt entry.
   */
  updateDebt(
    id: string,
    updates: Partial<Omit<KnownDebt, 'id' | 'identifiedAt'>>
  ): KnownDebt | undefined {
    this.ensureLoaded();

    const index = this.collection.entries.findIndex((d) => d.id === id);
    if (index === -1) {
      return undefined;
    }

    const existing = this.collection.entries[index];
    const updated = KnownDebtSchema.parse({
      ...existing,
      ...updates,
      id: existing.id,
      identifiedAt: existing.identifiedAt,
      statusChangedAt:
        updates.status && updates.status !== existing.status
          ? new Date().toISOString()
          : existing.statusChangedAt,
    });

    this.collection.entries[index] = updated;

    if (this.config.autoSave) {
      this.saveSync();
    }

    return updated;
  }

  /**
   * Mark a debt entry as fixed.
   */
  markFixed(id: string): boolean {
    const updated = this.updateDebt(id, { status: 'fixed' });
    return updated !== undefined;
  }

  /**
   * Mark a debt entry as won't fix.
   */
  markWontFix(id: string): boolean {
    const updated = this.updateDebt(id, { status: 'wont-fix' });
    return updated !== undefined;
  }

  /**
   * Add a note to a debt entry.
   */
  addNote(id: string, content: string, author: string): boolean {
    this.ensureLoaded();

    const debt = this.getDebt(id);
    if (!debt) return false;

    debt.notes.push({
      content,
      author,
      timestamp: new Date().toISOString(),
    });

    if (this.config.autoSave) {
      this.saveSync();
    }

    return true;
  }

  /**
   * Increment detection count for a debt entry.
   */
  incrementDetectionCount(stableId: string): boolean {
    this.ensureLoaded();

    const debt = this.getDebtByStableId(stableId);
    if (!debt) return false;

    debt.detectionCount++;

    if (this.config.autoSave) {
      this.saveSync();
    }

    return true;
  }

  /**
   * Delete a debt entry.
   */
  deleteDebt(id: string): boolean {
    this.ensureLoaded();

    const index = this.collection.entries.findIndex((d) => d.id === id);
    if (index === -1) {
      return false;
    }

    this.collection.entries.splice(index, 1);

    if (this.config.autoSave) {
      this.saveSync();
    }

    return true;
  }

  // ===========================================================================
  // Query Operations
  // ===========================================================================

  /**
   * List all debt entries with optional filtering.
   */
  listDebt(options?: DebtQueryOptions): KnownDebt[] {
    this.ensureLoaded();

    let entries = [...this.collection.entries];
    const now = new Date();

    // Filter by severity
    if (options?.severity && options.severity.length > 0) {
      entries = entries.filter((d) => options.severity!.includes(d.severity));
    }

    // Filter by category
    if (options?.category && options.category.length > 0) {
      entries = entries.filter((d) => options.category!.includes(d.category));
    }

    // Filter by priority
    if (options?.priority && options.priority.length > 0) {
      entries = entries.filter((d) => options.priority!.includes(d.priority));
    }

    // Filter by status
    if (options?.status && options.status.length > 0) {
      entries = entries.filter((d) => options.status!.includes(d.status));
    } else {
      // Default: exclude fixed and wont-fix
      entries = entries.filter(
        (d) => d.status !== 'fixed' && d.status !== 'wont-fix'
      );
    }

    // Filter overdue only
    if (options?.overdueOnly) {
      entries = entries.filter(
        (d) => d.targetFixDate && new Date(d.targetFixDate) < now
      );
    }

    // Filter with ticket only
    if (options?.withTicketOnly) {
      entries = entries.filter((d) => d.ticketRef);
    }

    // Filter by route
    if (options?.route) {
      entries = entries.filter((d) =>
        d.affectedRoutes.some((r) => r.includes(options.route!))
      );
    }

    // Filter by breakpoint
    if (options?.breakpoint) {
      entries = entries.filter((d) =>
        d.affectedBreakpoints.includes(options.breakpoint!)
      );
    }

    return entries;
  }

  /**
   * Get count of debt entries.
   */
  getCount(options?: DebtQueryOptions): number {
    return this.listDebt(options).length;
  }

  /**
   * Get overdue debt entries.
   */
  getOverdue(): KnownDebt[] {
    return this.listDebt({ overdueOnly: true });
  }

  /**
   * Get high priority debt entries (P0 and P1).
   */
  getHighPriority(): KnownDebt[] {
    return this.listDebt({ priority: ['p0', 'p1'] });
  }

  /**
   * Get debt by severity.
   */
  getBySeverity(severity: DebtSeverity): KnownDebt[] {
    return this.listDebt({ severity: [severity] });
  }

  /**
   * Get debt by category.
   */
  getByCategory(category: DebtCategory): KnownDebt[] {
    return this.listDebt({ category: [category] });
  }

  /**
   * Check if an issue is known debt.
   */
  isKnownDebt(issue: DetectedIssue): boolean {
    return this.getDebtByStableId(issue.stableId) !== undefined;
  }

  // ===========================================================================
  // Summary and Reporting
  // ===========================================================================

  /**
   * Get debt summary.
   */
  getSummary(): DebtSummary {
    this.ensureLoaded();
    return calculateDebtSummary(this.collection.entries);
  }

  /**
   * Generate a debt report.
   */
  generateReport(): DebtReport {
    this.ensureLoaded();

    const now = new Date();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const activeEntries = this.listDebt();
    const overdue = this.getOverdue();
    const highPriority = this.getHighPriority();
    const recentlyAdded = activeEntries.filter(
      (d) => new Date(d.identifiedAt) >= sevenDaysAgo
    );

    const summary = this.getSummary();

    // Generate markdown report
    const markdown = this.generateMarkdownReport({
      summary,
      overdue,
      highPriority,
      recentlyAdded,
    });

    return {
      generatedAt: now.toISOString(),
      total: summary.total,
      bySeverity: summary.bySeverity,
      byCategory: summary.byCategory,
      byPriority: summary.byPriority,
      overdue,
      highPriority,
      recentlyAdded,
      markdown,
    };
  }

  /**
   * Generate markdown formatted report.
   */
  private generateMarkdownReport(data: {
    summary: DebtSummary;
    overdue: KnownDebt[];
    highPriority: KnownDebt[];
    recentlyAdded: KnownDebt[];
  }): string {
    const lines: string[] = [];
    const { summary, overdue, highPriority, recentlyAdded } = data;

    lines.push('## Known Design Debt Report');
    lines.push('');
    lines.push(`**Total Active Debt:** ${summary.total}`);
    lines.push(`**Overdue Items:** ${summary.overdueCount}`);
    lines.push('');

    // By Severity
    lines.push('### By Severity');
    lines.push('');
    lines.push('| Severity | Count |');
    lines.push('|----------|-------|');
    for (const [sev, count] of Object.entries(summary.bySeverity)) {
      if (count > 0) {
        lines.push(`| ${sev} | ${count} |`);
      }
    }
    lines.push('');

    // By Priority
    lines.push('### By Priority');
    lines.push('');
    lines.push('| Priority | Count |');
    lines.push('|----------|-------|');
    for (const [pri, count] of Object.entries(summary.byPriority)) {
      if (count > 0) {
        lines.push(`| ${pri} | ${count} |`);
      }
    }
    lines.push('');

    // Overdue Items
    if (overdue.length > 0) {
      lines.push('### Overdue Items');
      lines.push('');
      for (const item of overdue.slice(0, 5)) {
        const ticketInfo = item.ticketRef ? ` (${item.ticketRef})` : '';
        lines.push(`- **${item.title}**${ticketInfo}`);
        lines.push(`  - Target: ${item.targetFixDate}`);
        lines.push(`  - Severity: ${item.severity}, Priority: ${item.priority}`);
      }
      if (overdue.length > 5) {
        lines.push(`- ... and ${overdue.length - 5} more`);
      }
      lines.push('');
    }

    // High Priority Items
    if (highPriority.length > 0) {
      lines.push('### High Priority (P0/P1)');
      lines.push('');
      for (const item of highPriority.slice(0, 5)) {
        const ticketInfo = item.ticketRef ? ` (${item.ticketRef})` : '';
        lines.push(`- **${item.title}**${ticketInfo}`);
        lines.push(`  - Severity: ${item.severity}, Priority: ${item.priority}`);
      }
      if (highPriority.length > 5) {
        lines.push(`- ... and ${highPriority.length - 5} more`);
      }
      lines.push('');
    }

    // Recently Added
    if (recentlyAdded.length > 0) {
      lines.push('### Recently Added (Last 7 Days)');
      lines.push('');
      for (const item of recentlyAdded.slice(0, 5)) {
        lines.push(`- **${item.title}**`);
        lines.push(`  - Added: ${new Date(item.identifiedAt).toLocaleDateString()}`);
      }
      if (recentlyAdded.length > 5) {
        lines.push(`- ... and ${recentlyAdded.length - 5} more`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Get the debt collection.
   */
  getCollection(): KnownDebtCollection {
    this.ensureLoaded();
    return this.collection;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a DebtTracker instance.
 */
export function createDebtTracker(
  filePath: string,
  options?: Partial<Omit<DebtTrackerConfig, 'filePath'>>
): DebtTracker {
  return new DebtTracker({ filePath, ...options });
}

/**
 * Create a DebtTracker with default path in a directory.
 */
export function createDebtTrackerInDir(
  dir: string,
  options?: Partial<Omit<DebtTrackerConfig, 'filePath'>>
): DebtTracker {
  const filePath = path.join(dir, DEFAULT_DEBT_FILE);
  return createDebtTracker(filePath, options);
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Check if a debt entry is overdue.
 */
export function isDebtOverdue(debt: KnownDebt): boolean {
  if (!debt.targetFixDate) return false;
  return new Date(debt.targetFixDate) < new Date();
}

/**
 * Get days until target fix date.
 */
export function getDaysUntilTargetFix(debt: KnownDebt): number | null {
  if (!debt.targetFixDate) return null;

  const now = new Date();
  const target = new Date(debt.targetFixDate);
  const diff = target.getTime() - now.getTime();

  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/**
 * Create a target fix date from days from now.
 */
export function createTargetFixDate(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString();
}

/**
 * Map issue severity to debt priority.
 */
export function severityToPriority(severity: string): DebtPriority {
  switch (severity) {
    case 'critical':
      return 'p0';
    case 'high':
      return 'p1';
    case 'medium':
      return 'p2';
    case 'low':
      return 'p3';
    default:
      return 'p4';
  }
}
