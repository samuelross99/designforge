/**
 * Dashboard and Run Types
 *
 * Centralized type definitions for the dashboard UI, runs management,
 * and settings configuration.
 *
 * @module designforge/lib/types/dashboard
 */

/**
 * Issue severity counts for a review run
 */
export interface IssueCount {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

/**
 * A design review run instance
 */
export interface Run {
  id: string;
  status: RunStatus;
  mode: ReviewMode | string;
  targetUrl: string;
  codebasePath?: string;
  projectName?: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  issueCount: IssueCount;
}

/**
 * Possible run statuses
 */
export type RunStatus = 'pending' | 'running' | 'paused' | 'success' | 'failed' | 'cancelled';

/**
 * Available review modes
 */
export type ReviewMode = 'smoke' | 'review' | 'audit';

/**
 * Environment types for review runs
 */
export type Environment = 'local' | 'staging' | 'production';

/**
 * Codebase information returned from validation
 */
export interface CodebaseInfo {
  path: string;
  exists: boolean;
  isGitRepo: boolean;
  packageJson?: {
    name: string;
    version: string;
  };
  framework?: string;
  fileCount?: number;
  directories?: string[];
}

/**
 * Default review settings
 */
export interface ReviewDefaults {
  targetUrl: string;
  mode: ReviewMode;
  codebasePath: string;
  projectName: string;
  codeAwareness: boolean;
  environment: Environment;
}

/**
 * Application settings structure
 */
export interface AppSettings {
  defaults: ReviewDefaults;
  // Extend with other settings as needed
}

/**
 * Brand information within a knowledge base
 */
export interface ProjectBrand {
  name: string;
  colors: unknown[];
  typography: unknown[];
  constraints: string[];
}

/**
 * Project knowledge base configuration
 */
export interface ProjectKnowledgeBase {
  id: string;
  projectName: string;
  brand?: ProjectBrand;
  inspirations: unknown[];
}

/**
 * Filter options for run status
 */
export type FilterStatus = 'all' | RunStatus;

/**
 * Filter options for run mode
 */
export type FilterMode = 'all' | ReviewMode;

/**
 * Research phase mode configuration
 */
export type ResearchMode = 'automatic' | 'manual' | 'none';

/**
 * Utility function to format relative time
 */
export function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

/**
 * Utility function to format duration in milliseconds
 */
export function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}
