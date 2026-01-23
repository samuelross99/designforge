/**
 * Saved Analyses Manager for DesignForge
 *
 * Manages persistence of competitor analyses and design inspiration collections
 * for reuse across multiple runs without re-running the analysis process.
 *
 * @module designforge/lib/server/saved-analyses-manager
 */

import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import type {
  SavedAnalysesStorage,
  SavedCompetitorAnalysis,
  SavedCompetitorAnalysisSummary,
  SavedCompetitorAnalysisMetadata,
  SavedInspiration,
  SavedInspirationSummary,
  SavedInspirationMetadata,
  SaveCompetitorAnalysisRequest,
  SaveInspirationRequest,
  UpdateSavedAnalysisRequest,
  SavedAnalysisFilterOptions,
} from '../types/saved-analyses';
import { DEFAULT_SAVED_ANALYSES_STORAGE } from '../types/saved-analyses';
import type { RunCompetitorState } from '../types/competitor-analysis';
import type { RunInspirationState, DetailedPageType } from '../types/inspiration-discovery';

/**
 * Manages saved competitor analyses and design inspiration collections.
 */
class SavedAnalysesManager {
  private storage: SavedAnalysesStorage;
  private outputDir: string;
  private storageFilePath: string;

  constructor(outputDir: string = 'qa') {
    this.outputDir = outputDir;
    this.storageFilePath = path.join(outputDir, 'saved-analyses.json');
    this.storage = this.loadFromDisk();
  }

  // ============================================================================
  // Persistence
  // ============================================================================

  /**
   * Load saved analyses from disk.
   */
  private loadFromDisk(): SavedAnalysesStorage {
    try {
      if (fs.existsSync(this.storageFilePath)) {
        const data = JSON.parse(fs.readFileSync(this.storageFilePath, 'utf-8'));
        console.log(
          `[SavedAnalysesManager] Loaded ${data.competitorAnalyses?.length || 0} competitor analyses and ${data.inspirations?.length || 0} inspirations`
        );
        return {
          version: data.version || '1.0.0',
          updatedAt: data.updatedAt || new Date().toISOString(),
          competitorAnalyses: data.competitorAnalyses || [],
          inspirations: data.inspirations || [],
        };
      }
    } catch (error) {
      console.error('[SavedAnalysesManager] Failed to load saved analyses:', error);
    }
    return { ...DEFAULT_SAVED_ANALYSES_STORAGE };
  }

  /**
   * Persist saved analyses to disk.
   */
  private saveToDisk(): void {
    try {
      const dir = path.dirname(this.storageFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      this.storage.updatedAt = new Date().toISOString();
      fs.writeFileSync(this.storageFilePath, JSON.stringify(this.storage, null, 2));
    } catch (error) {
      console.error('[SavedAnalysesManager] Failed to save analyses:', error);
      throw error;
    }
  }

  // ============================================================================
  // Competitor Analysis Operations
  // ============================================================================

  /**
   * Save a competitor analysis from a run.
   */
  saveCompetitorAnalysis(
    state: RunCompetitorState,
    request: SaveCompetitorAnalysisRequest,
    sourceRunId?: string
  ): SavedCompetitorAnalysisMetadata {
    const now = new Date().toISOString();

    // Calculate total pages analyzed
    const totalPagesAnalyzed = Object.values(state.knowledgeBases).reduce(
      (total, kb) => total + (kb.pages?.length || 0),
      0
    );

    // Get competitor names
    const competitorNames = state.competitors
      .filter((c) => c.status === 'completed')
      .map((c) => c.name);

    const metadata: SavedCompetitorAnalysisMetadata = {
      id: uuidv4(),
      name: request.name,
      description: request.description,
      industry: state.settings.industry,
      market: state.settings.market,
      competitorCount: competitorNames.length,
      totalPagesAnalyzed,
      competitorNames,
      createdAt: now,
      updatedAt: now,
      sourceRunId,
      tags: request.tags,
    };

    const savedAnalysis: SavedCompetitorAnalysis = {
      metadata,
      state,
    };

    this.storage.competitorAnalyses.push(savedAnalysis);
    this.saveToDisk();

    console.log(
      `[SavedAnalysesManager] Saved competitor analysis "${request.name}" with ${competitorNames.length} competitors`
    );

    return metadata;
  }

  /**
   * List all saved competitor analyses.
   */
  listCompetitorAnalyses(
    filter?: SavedAnalysisFilterOptions
  ): SavedCompetitorAnalysisSummary[] {
    let analyses = this.storage.competitorAnalyses.map((a) => ({
      id: a.metadata.id,
      name: a.metadata.name,
      description: a.metadata.description,
      industry: a.metadata.industry,
      competitorCount: a.metadata.competitorCount,
      competitorNames: a.metadata.competitorNames,
      createdAt: a.metadata.createdAt,
      updatedAt: a.metadata.updatedAt,
      tags: a.metadata.tags,
    }));

    if (filter) {
      // Filter by industry
      if (filter.industry) {
        analyses = analyses.filter(
          (a) => a.industry.toLowerCase() === filter.industry!.toLowerCase()
        );
      }

      // Filter by tags
      if (filter.tags && filter.tags.length > 0) {
        analyses = analyses.filter((a) =>
          filter.tags!.some((tag) => a.tags?.includes(tag))
        );
      }

      // Filter by search term
      if (filter.search) {
        const searchLower = filter.search.toLowerCase();
        analyses = analyses.filter(
          (a) =>
            a.name.toLowerCase().includes(searchLower) ||
            a.description?.toLowerCase().includes(searchLower) ||
            a.competitorNames.some((n) => n.toLowerCase().includes(searchLower))
        );
      }

      // Sort
      const sortBy = filter.sortBy || 'updatedAt';
      const sortOrder = filter.sortOrder || 'desc';
      analyses.sort((a, b) => {
        let aVal: any;
        let bVal: any;

        switch (sortBy) {
          case 'name':
            aVal = a.name.toLowerCase();
            bVal = b.name.toLowerCase();
            break;
          case 'competitorCount':
            aVal = a.competitorCount;
            bVal = b.competitorCount;
            break;
          case 'createdAt':
            aVal = new Date(a.createdAt).getTime();
            bVal = new Date(b.createdAt).getTime();
            break;
          case 'updatedAt':
          default:
            aVal = new Date(a.updatedAt).getTime();
            bVal = new Date(b.updatedAt).getTime();
            break;
        }

        if (sortOrder === 'asc') {
          return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
        } else {
          return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
        }
      });
    }

    return analyses;
  }

  /**
   * Get a saved competitor analysis by ID.
   */
  getCompetitorAnalysis(id: string): SavedCompetitorAnalysis | undefined {
    return this.storage.competitorAnalyses.find((a) => a.metadata.id === id);
  }

  /**
   * Update a saved competitor analysis metadata.
   */
  updateCompetitorAnalysis(
    id: string,
    updates: UpdateSavedAnalysisRequest
  ): SavedCompetitorAnalysisMetadata | undefined {
    const analysis = this.storage.competitorAnalyses.find(
      (a) => a.metadata.id === id
    );
    if (!analysis) return undefined;

    if (updates.name !== undefined) {
      analysis.metadata.name = updates.name;
    }
    if (updates.description !== undefined) {
      analysis.metadata.description = updates.description;
    }
    if (updates.tags !== undefined) {
      analysis.metadata.tags = updates.tags;
    }
    analysis.metadata.updatedAt = new Date().toISOString();

    this.saveToDisk();
    return analysis.metadata;
  }

  /**
   * Delete a saved competitor analysis.
   */
  deleteCompetitorAnalysis(id: string): boolean {
    const index = this.storage.competitorAnalyses.findIndex(
      (a) => a.metadata.id === id
    );
    if (index === -1) return false;

    this.storage.competitorAnalyses.splice(index, 1);
    this.saveToDisk();
    console.log(`[SavedAnalysesManager] Deleted competitor analysis ${id}`);
    return true;
  }

  /**
   * Load a saved competitor analysis state (for applying to a run).
   */
  loadCompetitorAnalysisState(id: string): RunCompetitorState | undefined {
    const analysis = this.getCompetitorAnalysis(id);
    return analysis?.state;
  }

  // ============================================================================
  // Design Inspiration Operations
  // ============================================================================

  /**
   * Save a design inspiration collection from a run.
   */
  saveInspiration(
    state: RunInspirationState,
    request: SaveInspirationRequest,
    sourceRunId?: string
  ): SavedInspirationMetadata {
    const now = new Date().toISOString();

    // Get unique page types
    const pageTypes = Array.from(
      new Set(state.pageTypes.map((pt) => pt.pageType))
    ) as DetailedPageType[];

    // Get site names from approved inspirations
    const siteNames = Array.from(
      new Set(
        state.inspirations
          .filter((i) => i.status === 'approved')
          .map((i) => i.siteName)
      )
    );

    const metadata: SavedInspirationMetadata = {
      id: uuidv4(),
      name: request.name,
      description: request.description,
      primaryPageType: request.primaryPageType || pageTypes[0],
      pageTypes,
      industry: state.settings.industry,
      tone: state.settings.tone,
      inspirationCount: state.inspirations.filter((i) => i.status === 'approved')
        .length,
      siteNames,
      createdAt: now,
      updatedAt: now,
      sourceRunId,
      tags: request.tags,
    };

    const savedInspiration: SavedInspiration = {
      metadata,
      state,
    };

    this.storage.inspirations.push(savedInspiration);
    this.saveToDisk();

    console.log(
      `[SavedAnalysesManager] Saved inspiration collection "${request.name}" with ${metadata.inspirationCount} inspirations`
    );

    return metadata;
  }

  /**
   * List all saved design inspirations.
   */
  listInspirations(filter?: SavedAnalysisFilterOptions): SavedInspirationSummary[] {
    let inspirations = this.storage.inspirations.map((i) => ({
      id: i.metadata.id,
      name: i.metadata.name,
      description: i.metadata.description,
      primaryPageType: i.metadata.primaryPageType,
      pageTypes: i.metadata.pageTypes,
      industry: i.metadata.industry,
      tone: i.metadata.tone,
      inspirationCount: i.metadata.inspirationCount,
      siteNames: i.metadata.siteNames,
      createdAt: i.metadata.createdAt,
      updatedAt: i.metadata.updatedAt,
      tags: i.metadata.tags,
    }));

    if (filter) {
      // Filter by industry
      if (filter.industry) {
        inspirations = inspirations.filter(
          (i) => i.industry.toLowerCase() === filter.industry!.toLowerCase()
        );
      }

      // Filter by tags
      if (filter.tags && filter.tags.length > 0) {
        inspirations = inspirations.filter((i) =>
          filter.tags!.some((tag) => i.tags?.includes(tag))
        );
      }

      // Filter by page types
      if (filter.pageTypes && filter.pageTypes.length > 0) {
        inspirations = inspirations.filter((i) =>
          filter.pageTypes!.some((pt) => i.pageTypes.includes(pt))
        );
      }

      // Filter by search term
      if (filter.search) {
        const searchLower = filter.search.toLowerCase();
        inspirations = inspirations.filter(
          (i) =>
            i.name.toLowerCase().includes(searchLower) ||
            i.description?.toLowerCase().includes(searchLower) ||
            i.siteNames.some((n) => n.toLowerCase().includes(searchLower))
        );
      }

      // Sort
      const sortBy = filter.sortBy || 'updatedAt';
      const sortOrder = filter.sortOrder || 'desc';
      inspirations.sort((a, b) => {
        let aVal: any;
        let bVal: any;

        switch (sortBy) {
          case 'name':
            aVal = a.name.toLowerCase();
            bVal = b.name.toLowerCase();
            break;
          case 'inspirationCount':
            aVal = a.inspirationCount;
            bVal = b.inspirationCount;
            break;
          case 'createdAt':
            aVal = new Date(a.createdAt).getTime();
            bVal = new Date(b.createdAt).getTime();
            break;
          case 'updatedAt':
          default:
            aVal = new Date(a.updatedAt).getTime();
            bVal = new Date(b.updatedAt).getTime();
            break;
        }

        if (sortOrder === 'asc') {
          return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
        } else {
          return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
        }
      });
    }

    return inspirations;
  }

  /**
   * Get a saved design inspiration by ID.
   */
  getInspiration(id: string): SavedInspiration | undefined {
    return this.storage.inspirations.find((i) => i.metadata.id === id);
  }

  /**
   * Update a saved inspiration metadata.
   */
  updateInspiration(
    id: string,
    updates: UpdateSavedAnalysisRequest
  ): SavedInspirationMetadata | undefined {
    const inspiration = this.storage.inspirations.find(
      (i) => i.metadata.id === id
    );
    if (!inspiration) return undefined;

    if (updates.name !== undefined) {
      inspiration.metadata.name = updates.name;
    }
    if (updates.description !== undefined) {
      inspiration.metadata.description = updates.description;
    }
    if (updates.tags !== undefined) {
      inspiration.metadata.tags = updates.tags;
    }
    inspiration.metadata.updatedAt = new Date().toISOString();

    this.saveToDisk();
    return inspiration.metadata;
  }

  /**
   * Delete a saved inspiration.
   */
  deleteInspiration(id: string): boolean {
    const index = this.storage.inspirations.findIndex(
      (i) => i.metadata.id === id
    );
    if (index === -1) return false;

    this.storage.inspirations.splice(index, 1);
    this.saveToDisk();
    console.log(`[SavedAnalysesManager] Deleted inspiration collection ${id}`);
    return true;
  }

  /**
   * Load a saved inspiration state (for applying to a run).
   */
  loadInspirationState(id: string): RunInspirationState | undefined {
    const inspiration = this.getInspiration(id);
    return inspiration?.state;
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Get counts of saved items.
   */
  getCounts(): { competitorAnalyses: number; inspirations: number } {
    return {
      competitorAnalyses: this.storage.competitorAnalyses.length,
      inspirations: this.storage.inspirations.length,
    };
  }

  /**
   * Get all unique industries across saved analyses.
   */
  getUniqueIndustries(): string[] {
    const industries = new Set<string>();

    for (const analysis of this.storage.competitorAnalyses) {
      if (analysis.metadata.industry) {
        industries.add(analysis.metadata.industry);
      }
    }

    for (const inspiration of this.storage.inspirations) {
      if (inspiration.metadata.industry) {
        industries.add(inspiration.metadata.industry);
      }
    }

    return Array.from(industries).sort();
  }

  /**
   * Get all unique tags across saved analyses.
   */
  getUniqueTags(): string[] {
    const tags = new Set<string>();

    for (const analysis of this.storage.competitorAnalyses) {
      for (const tag of analysis.metadata.tags || []) {
        tags.add(tag);
      }
    }

    for (const inspiration of this.storage.inspirations) {
      for (const tag of inspiration.metadata.tags || []) {
        tags.add(tag);
      }
    }

    return Array.from(tags).sort();
  }
}

// Singleton instance
export const savedAnalysesManager = new SavedAnalysesManager();

export { SavedAnalysesManager };
