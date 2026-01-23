/**
 * Saved Analyses Library Types
 *
 * Types for persisting and reusing competitor analyses and design inspirations
 * across multiple runs without re-running the analysis process.
 */

import type { RunCompetitorState, IndustryBenchmark } from './competitor-analysis';
import type { RunInspirationState, DetailedPageType } from './inspiration-discovery';

// ============================================================================
// Saved Competitor Analysis
// ============================================================================

/**
 * Metadata for a saved competitor analysis.
 */
export interface SavedCompetitorAnalysisMetadata {
  /** Unique ID for this saved analysis */
  id: string;
  /** User-friendly name for this analysis */
  name: string;
  /** Description of what this analysis covers */
  description?: string;
  /** Industry this analysis is for */
  industry: string;
  /** Market/region this analysis covers */
  market?: string;
  /** Number of competitors in this analysis */
  competitorCount: number;
  /** Total pages analyzed across all competitors */
  totalPagesAnalyzed: number;
  /** Names of the competitors included */
  competitorNames: string[];
  /** When this analysis was created */
  createdAt: string;
  /** When this analysis was last updated */
  updatedAt: string;
  /** The run ID this was originally created from (if any) */
  sourceRunId?: string;
  /** Tags for organization/filtering */
  tags?: string[];
}

/**
 * A complete saved competitor analysis.
 */
export interface SavedCompetitorAnalysis {
  /** Metadata about this saved analysis */
  metadata: SavedCompetitorAnalysisMetadata;
  /** The full competitor state data */
  state: RunCompetitorState;
}

/**
 * Summary view of saved competitor analyses for listing.
 */
export interface SavedCompetitorAnalysisSummary {
  id: string;
  name: string;
  description?: string;
  industry: string;
  competitorCount: number;
  competitorNames: string[];
  createdAt: string;
  updatedAt: string;
  tags?: string[];
}

// ============================================================================
// Saved Design Inspiration
// ============================================================================

/**
 * Metadata for a saved design inspiration collection.
 */
export interface SavedInspirationMetadata {
  /** Unique ID for this saved collection */
  id: string;
  /** User-friendly name for this collection */
  name: string;
  /** Description of what this collection covers */
  description?: string;
  /** Primary page type this collection is for */
  primaryPageType?: DetailedPageType;
  /** All page types covered in this collection */
  pageTypes: DetailedPageType[];
  /** Industry focus */
  industry: string;
  /** Design tone */
  tone: string;
  /** Number of inspirations in this collection */
  inspirationCount: number;
  /** Names of the reference sites included */
  siteNames: string[];
  /** When this collection was created */
  createdAt: string;
  /** When this collection was last updated */
  updatedAt: string;
  /** The run ID this was originally created from (if any) */
  sourceRunId?: string;
  /** Tags for organization/filtering */
  tags?: string[];
}

/**
 * A complete saved design inspiration collection.
 */
export interface SavedInspiration {
  /** Metadata about this saved collection */
  metadata: SavedInspirationMetadata;
  /** The full inspiration state data */
  state: RunInspirationState;
}

/**
 * Summary view of saved inspirations for listing.
 */
export interface SavedInspirationSummary {
  id: string;
  name: string;
  description?: string;
  primaryPageType?: DetailedPageType;
  pageTypes: DetailedPageType[];
  industry: string;
  tone: string;
  inspirationCount: number;
  siteNames: string[];
  createdAt: string;
  updatedAt: string;
  tags?: string[];
}

// ============================================================================
// Storage Types
// ============================================================================

/**
 * Root structure for the saved analyses storage file.
 */
export interface SavedAnalysesStorage {
  /** Version for migration support */
  version: string;
  /** When this storage was last updated */
  updatedAt: string;
  /** Saved competitor analyses */
  competitorAnalyses: SavedCompetitorAnalysis[];
  /** Saved design inspirations */
  inspirations: SavedInspiration[];
}

/**
 * Default empty storage structure.
 */
export const DEFAULT_SAVED_ANALYSES_STORAGE: SavedAnalysesStorage = {
  version: '1.0.0',
  updatedAt: new Date().toISOString(),
  competitorAnalyses: [],
  inspirations: [],
};

// ============================================================================
// API Request/Response Types
// ============================================================================

/**
 * Request to save a competitor analysis.
 */
export interface SaveCompetitorAnalysisRequest {
  /** Name for the saved analysis */
  name: string;
  /** Optional description */
  description?: string;
  /** Optional tags */
  tags?: string[];
}

/**
 * Request to save a design inspiration collection.
 */
export interface SaveInspirationRequest {
  /** Name for the saved collection */
  name: string;
  /** Optional description */
  description?: string;
  /** Optional primary page type */
  primaryPageType?: DetailedPageType;
  /** Optional tags */
  tags?: string[];
}

/**
 * Request to load a saved analysis into a run.
 */
export interface LoadSavedAnalysisRequest {
  /** ID of the saved analysis to load */
  savedAnalysisId: string;
}

/**
 * Response after loading a saved analysis.
 */
export interface LoadSavedAnalysisResponse {
  success: boolean;
  message: string;
  /** The loaded state (competitor or inspiration) */
  state?: RunCompetitorState | RunInspirationState;
}

/**
 * Request to update a saved analysis.
 */
export interface UpdateSavedAnalysisRequest {
  /** New name (optional) */
  name?: string;
  /** New description (optional) */
  description?: string;
  /** New tags (optional) */
  tags?: string[];
}

/**
 * Filter options for listing saved analyses.
 */
export interface SavedAnalysisFilterOptions {
  /** Filter by industry */
  industry?: string;
  /** Filter by tags (any match) */
  tags?: string[];
  /** Filter by page types (for inspirations) */
  pageTypes?: DetailedPageType[];
  /** Search term for name/description */
  search?: string;
  /** Sort by field */
  sortBy?: 'name' | 'createdAt' | 'updatedAt' | 'competitorCount' | 'inspirationCount';
  /** Sort direction */
  sortOrder?: 'asc' | 'desc';
}
