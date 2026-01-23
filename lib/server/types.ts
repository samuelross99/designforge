/**
 * Server Types for DesignForge Dashboard
 *
 * Types for real-time progress tracking, plan management,
 * and Claude Code prompt generation.
 *
 * @module designforge/lib/server/types
 */

import type { RunInspirationState } from '../types/inspiration-discovery';
import type { RunCompetitorState } from '../types/competitor-analysis';

// =============================================================================
// Run Management
// =============================================================================

export type RunStatus =
  | 'pending'
  | 'running'
  | 'paused'
  | 'success'
  | 'failed'
  | 'cancelled';

export type PhaseStatus =
  | 'pending'
  | 'running'
  | 'success'
  | 'failed'
  | 'skipped';

export interface RunConfig {
  mode: 'smoke' | 'review' | 'audit';
  environment: 'local' | 'staging' | 'production';
  targetUrl: string;
  pages?: string[];
  breakpoints?: string[];

  // External codebase configuration (for standalone mode)
  codebasePath?: string; // Absolute path to target project root
  projectName?: string; // Display name for the project
  codeAwareness?: boolean; // Enable code-aware analysis

  // Knowledge Base configuration
  useKnowledgeBase?: boolean; // Enable knowledge base context for AI reviews
}

// =============================================================================
// Project Configuration (for standalone mode)
// =============================================================================

export interface ProjectConfig {
  id: string;
  name: string;
  codebasePath: string;
  targetUrl: string;
  description?: string;
  framework?: 'nextjs' | 'react' | 'vue' | 'angular' | 'svelte' | 'other';
  createdAt: string;
  lastReviewedAt?: string;
}

export interface CodebaseInfo {
  path: string;
  exists: boolean;
  isGitRepo: boolean;
  packageJson?: {
    name: string;
    version: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  framework?: string;
  fileCount?: number;
  directories?: string[];
}

export interface RunMetadata {
  id: string;
  config: RunConfig;
  status: RunStatus;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  phases: PhaseProgress[];
  issueCount: IssueCount;
  artifacts: ArtifactManifest;
  error?: string;
  /** Discovered links from crawl phase */
  discoveredLinks?: DiscoveredLinkInfo[];
  /** Crawl progress */
  crawlProgress?: CrawlProgress;
  /** Smart Inspiration Discovery state */
  inspirationState?: RunInspirationState;
  /** Competitor Analysis state */
  competitorState?: RunCompetitorState;
}

export interface PhaseDetail {
  type: 'screenshot' | 'check' | 'issue' | 'info';
  label: string;
  value?: string;
  status?: 'pass' | 'fail' | 'warning' | 'info';
  // Enhanced fields for screenshots
  thumbnailUrl?: string;
  fullUrl?: string;
  breakpoint?: string;
  page?: string;
  // Enhanced fields for issues
  issueId?: string;
  severity?: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category?: string;
  description?: string;
  element?: string;
  selector?: string;
  proposedFix?: {
    description: string;
    code?: string;
    impact?: string;
  };
}

/**
 * Extended phase type for the 9-phase workflow architecture.
 */
export type ExtendedPhaseType =
  // Original types
  | 'crawl'
  | 'capture'
  | 'checker'
  | 'ai-analysis'
  | 'synthesis'
  | 'report'
  | 'planning'
  | 'designer'
  | 'approval'
  | 'inspiration'
  // Phase 0: Setup
  | 'setup-config'
  | 'setup-brand'
  | 'setup-goals'
  | 'setup-inspirations'
  // Phase 1: Discovery
  | 'discovery-links'
  | 'discovery-screenshots'
  // Phase 2: Quality
  | 'quality-functional'
  | 'quality-accessibility'
  | 'quality-performance'
  | 'quality-responsive'
  // Phase 3: Analysis
  | 'analysis-design'
  | 'analysis-copy'
  | 'analysis-ux-flow'
  | 'analysis-context'
  | 'analysis-synthesis'
  // Phase 4: Preliminary Recommendations
  | 'prelim-issues'
  | 'prelim-global'
  // Phase 5: Research
  | 'research-inspiration'
  | 'research-competitor'
  // Phase 6: Enhanced Recommendations
  | 'enhanced-sitemap'
  | 'enhanced-design'
  | 'enhanced-copy'
  | 'enhanced-ux'
  | 'enhanced-other'
  // Phase 7: Designer
  | 'designer-sitemap'
  | 'designer-global'
  | 'designer-page'
  | 'designer-review'
  // Phase 8: Wrap-up
  | 'wrapup-report'
  | 'wrapup-export'
  | 'wrapup-ai-prompt'
  // Approval gates
  | 'approval-gate';

export interface PhaseProgress {
  id: string;
  name: string;
  type: ExtendedPhaseType;
  status: PhaseStatus;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  progress?: number; // 0-100
  message?: string;
  itemsTotal?: number;
  itemsComplete?: number;
  details?: PhaseDetail[];
  /** Parent workflow phase (0-8) */
  workflowPhase?: number;
  /** Sub-phases for nested progress tracking */
  subPhases?: PhaseProgress[];
  /** Whether this phase is running in parallel with others */
  isParallel?: boolean;
  /** Approval gate status (for approval phases) */
  approvalStatus?: 'pending' | 'approved' | 'rejected' | 'skipped';
  /** Designer iteration number (for designer phases) */
  iterationNumber?: number;
}

export interface IssueCount {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  new: number;
  regression: number;
  resolved: number;
}

export interface ArtifactManifest {
  screenshots: string[];
  reports: string[];
  diffs: string[];
  baselines: string[];
}

// =============================================================================
// Real-Time Events
// =============================================================================

export type EventType =
  | 'run:start'
  | 'run:progress'
  | 'run:complete'
  | 'run:paused'
  | 'run:resumed'
  | 'run:cancelled'
  | 'run:error'
  | 'phase:start'
  | 'phase:progress'
  | 'phase:complete'
  | 'phase:error'
  | 'issue:found'
  | 'screenshot:captured'
  | 'crawl:start'
  | 'crawl:link-found'
  | 'crawl:page-complete'
  | 'crawl:complete'
  | 'crawl:error'
  | 'task:start'
  | 'task:progress'
  | 'task:complete'
  // Smart Inspiration events
  | 'inspiration:update'
  | 'inspiration:page-detected'
  | 'inspiration:discovered'
  // Workflow phase events (9-phase architecture)
  | 'workflow:phase-start'
  | 'workflow:phase-complete'
  | 'workflow:phase-error'
  | 'workflow:parallel-start'
  | 'workflow:parallel-complete'
  // Approval gate events
  | 'approval:required'
  | 'approval:approved'
  | 'approval:rejected'
  | 'approval:skipped'
  // Research events
  | 'research:awaiting-input'
  | 'research:input-received'
  | 'research:auto-start'
  // Designer iteration events
  | 'designer:iteration-start'
  | 'designer:iteration-complete'
  | 'designer:awaiting-feedback'
  | 'designer:feedback-received'
  | 'designer:learning-updated'
  // Export events
  | 'export:start'
  | 'export:progress'
  | 'export:complete';

export interface BaseEvent {
  type: EventType;
  runId: string;
  timestamp: string;
}

export interface RunStartEvent extends BaseEvent {
  type: 'run:start';
  config: RunConfig;
}

export interface RunProgressEvent extends BaseEvent {
  type: 'run:progress';
  progress: number;
  currentPhase: string;
  message: string;
}

export interface RunCompleteEvent extends BaseEvent {
  type: 'run:complete';
  status: 'success' | 'failed';
  durationMs: number;
  issueCount: IssueCount;
}

export interface RunPausedEvent extends BaseEvent {
  type: 'run:paused';
  pausedAt: string;
  currentPhase?: string;
}

export interface RunResumedEvent extends BaseEvent {
  type: 'run:resumed';
  resumedAt: string;
  currentPhase?: string;
}

export interface RunCancelledEvent extends BaseEvent {
  type: 'run:cancelled';
  cancelledAt: string;
  currentPhase?: string;
  reason?: string;
}

export interface RunErrorEvent extends BaseEvent {
  type: 'run:error';
  error: string;
  phase?: string;
}

export interface PhaseStartEvent extends BaseEvent {
  type: 'phase:start';
  phaseId: string;
  phaseName: string;
}

export interface PhaseProgressEvent extends BaseEvent {
  type: 'phase:progress';
  phaseId: string;
  progress: number;
  message: string;
  itemsComplete?: number;
  itemsTotal?: number;
}

export interface PhaseCompleteEvent extends BaseEvent {
  type: 'phase:complete';
  phaseId: string;
  status: 'success' | 'failed' | 'skipped';
  durationMs: number;
}

export interface IssueFoundEvent extends BaseEvent {
  type: 'issue:found';
  issue: {
    id: string;
    severity: string;
    category: string;
    message: string;
    page: string;
  };
}

export interface ScreenshotCapturedEvent extends BaseEvent {
  type: 'screenshot:captured';
  path: string;
  page: string;
  breakpoint: string;
}

// =============================================================================
// Crawl Events
// =============================================================================

export interface CrawlProgress {
  /** Number of unique URLs discovered */
  discovered: number;
  /** Number of pages successfully crawled */
  crawled: number;
  /** Number of pages in queue */
  queued: number;
  /** Number of failed pages */
  failed: number;
  /** Currently crawling URL */
  currentUrl?: string;
}

export type RouteType = 'landing' | 'content' | 'listing' | 'detail' | 'form' | 'utility' | 'unknown';

export interface DiscoveredLinkInfo {
  /** Full URL */
  url: string;
  /** URL path (without base) */
  path: string;
  /** URL where this link was found */
  foundOn: string;
  /** Depth from start page */
  depth: number;
  /** Link text if available */
  linkText?: string;
  /** Inferred page type */
  inferredType?: RouteType;
  /** Whether this is a dynamic route pattern */
  isDynamic?: boolean;
  /** The pattern for dynamic routes */
  dynamicPattern?: string;
  /** Status of the link */
  status: 'discovered' | 'crawling' | 'crawled' | 'queued' | 'failed';
}

export interface CrawlStartEvent extends BaseEvent {
  type: 'crawl:start';
  baseUrl: string;
}

export interface CrawlLinkFoundEvent extends BaseEvent {
  type: 'crawl:link-found';
  link: DiscoveredLinkInfo;
  progress: CrawlProgress;
}

export interface CrawlPageCompleteEvent extends BaseEvent {
  type: 'crawl:page-complete';
  url: string;
  linksFound: number;
  progress: CrawlProgress;
}

export interface CrawlCompleteEvent extends BaseEvent {
  type: 'crawl:complete';
  progress: CrawlProgress;
  cancelled: boolean;
}

export interface CrawlErrorEvent extends BaseEvent {
  type: 'crawl:error';
  url: string;
  error: string;
}

// =============================================================================
// Task Events (for detailed real-time status)
// =============================================================================

export type TaskType =
  | 'page-review'
  | 'site-context'
  | 'optimization'
  | 'critique'
  | 'copy-analysis'
  | 'site-messaging'
  | 'copy-recommendation'
  | 'copy-proposal'
  | 'synthesis'
  | 'report-generation';

export interface TaskStartEvent extends BaseEvent {
  type: 'task:start';
  taskId: string;
  taskType: TaskType;
  phaseId: string;
  label: string;
  context?: {
    pageUrl?: string;
    pageName?: string;
    breakpoint?: string;
    itemIndex?: number;
    itemTotal?: number;
  };
}

export interface TaskProgressEvent extends BaseEvent {
  type: 'task:progress';
  taskId: string;
  taskType: TaskType;
  phaseId: string;
  progress: number;
  message: string;
  context?: {
    currentItem?: string;
    processedCount?: number;
    totalCount?: number;
  };
}

export interface TaskCompleteEvent extends BaseEvent {
  type: 'task:complete';
  taskId: string;
  taskType: TaskType;
  phaseId: string;
  status: 'success' | 'failed' | 'skipped';
  durationMs: number;
  result?: {
    issuesFound?: number;
    itemsProcessed?: number;
    outputFile?: string;
  };
}

// =============================================================================
// Workflow Phase Events (9-Phase Architecture)
// =============================================================================

export interface WorkflowPhaseStartEvent extends BaseEvent {
  type: 'workflow:phase-start';
  phaseNumber: number;
  phaseName: string;
  phaseId: string;
  isParallel: boolean;
  parallelWith?: string[];
}

export interface WorkflowPhaseCompleteEvent extends BaseEvent {
  type: 'workflow:phase-complete';
  phaseNumber: number;
  phaseName: string;
  phaseId: string;
  status: 'success' | 'failed' | 'skipped';
  durationMs: number;
  hasApprovalGate: boolean;
}

export interface WorkflowPhaseErrorEvent extends BaseEvent {
  type: 'workflow:phase-error';
  phaseNumber: number;
  phaseName: string;
  phaseId: string;
  error: string;
}

export interface WorkflowParallelStartEvent extends BaseEvent {
  type: 'workflow:parallel-start';
  phases: string[];
  phaseNumbers: number[];
}

export interface WorkflowParallelCompleteEvent extends BaseEvent {
  type: 'workflow:parallel-complete';
  phases: string[];
  results: Array<{
    phaseId: string;
    status: 'success' | 'failed' | 'skipped';
    durationMs: number;
  }>;
}

// =============================================================================
// Approval Gate Events
// =============================================================================

export interface ApprovalRequiredEvent extends BaseEvent {
  type: 'approval:required';
  gateId: string;
  gateName: string;
  itemsToApprove: number;
  summary: string;
}

export interface ApprovalApprovedEvent extends BaseEvent {
  type: 'approval:approved';
  gateId: string;
  gateName: string;
  feedback?: string;
  modifiedItems?: number;
}

export interface ApprovalRejectedEvent extends BaseEvent {
  type: 'approval:rejected';
  gateId: string;
  gateName: string;
  reason: string;
}

export interface ApprovalSkippedEvent extends BaseEvent {
  type: 'approval:skipped';
  gateId: string;
  gateName: string;
  reason: string;
}

// =============================================================================
// Research Events
// =============================================================================

export interface ResearchAwaitingInputEvent extends BaseEvent {
  type: 'research:awaiting-input';
  inputType: 'inspiration' | 'competitor' | 'both';
  message: string;
}

export interface ResearchInputReceivedEvent extends BaseEvent {
  type: 'research:input-received';
  inputType: 'inspiration' | 'competitor';
  itemCount: number;
}

export interface ResearchAutoStartEvent extends BaseEvent {
  type: 'research:auto-start';
  researchType: 'inspiration' | 'competitor';
  config: {
    maxItems: number;
    keywords?: string[];
    industry?: string;
  };
}

// =============================================================================
// Designer Iteration Events
// =============================================================================

export interface DesignerIterationStartEvent extends BaseEvent {
  type: 'designer:iteration-start';
  iterationNumber: number;
  subPhase: 'sitemap' | 'global' | 'page' | 'review';
  pageId?: string;
  pageName?: string;
}

export interface DesignerIterationCompleteEvent extends BaseEvent {
  type: 'designer:iteration-complete';
  iterationNumber: number;
  subPhase: 'sitemap' | 'global' | 'page' | 'review';
  pageId?: string;
  outputArtifact: string;
  durationMs: number;
}

export interface DesignerAwaitingFeedbackEvent extends BaseEvent {
  type: 'designer:awaiting-feedback';
  iterationNumber: number;
  subPhase: 'sitemap' | 'global' | 'page' | 'review';
  pageId?: string;
  outputArtifact: string;
}

export interface DesignerFeedbackReceivedEvent extends BaseEvent {
  type: 'designer:feedback-received';
  iterationNumber: number;
  subPhase: 'sitemap' | 'global' | 'page' | 'review';
  pageId?: string;
  approved: boolean;
  feedback?: string;
  requestedChanges?: string[];
}

export interface DesignerLearningUpdatedEvent extends BaseEvent {
  type: 'designer:learning-updated';
  totalIterations: number;
  newLearnings: {
    positives: string[];
    negatives: string[];
    preferences: Record<string, unknown>;
  };
}

// =============================================================================
// Export Events
// =============================================================================

export interface ExportStartEvent extends BaseEvent {
  type: 'export:start';
  exportType: 'claude-code' | 'report' | 'assets' | 'full';
  outputDir: string;
}

export interface ExportProgressEvent extends BaseEvent {
  type: 'export:progress';
  exportType: 'claude-code' | 'report' | 'assets' | 'full';
  progress: number;
  currentFile?: string;
  filesWritten: number;
  totalFiles: number;
}

export interface ExportCompleteEvent extends BaseEvent {
  type: 'export:complete';
  exportType: 'claude-code' | 'report' | 'assets' | 'full';
  outputDir: string;
  filesWritten: number;
  totalSizeBytes: number;
  durationMs: number;
}

export type DesignForgeEvent =
  | RunStartEvent
  | RunProgressEvent
  | RunCompleteEvent
  | RunPausedEvent
  | RunResumedEvent
  | RunCancelledEvent
  | RunErrorEvent
  | PhaseStartEvent
  | PhaseProgressEvent
  | PhaseCompleteEvent
  | IssueFoundEvent
  | ScreenshotCapturedEvent
  | CrawlStartEvent
  | CrawlLinkFoundEvent
  | CrawlPageCompleteEvent
  | CrawlCompleteEvent
  | CrawlErrorEvent
  | TaskStartEvent
  | TaskProgressEvent
  | TaskCompleteEvent
  // Workflow events
  | WorkflowPhaseStartEvent
  | WorkflowPhaseCompleteEvent
  | WorkflowPhaseErrorEvent
  | WorkflowParallelStartEvent
  | WorkflowParallelCompleteEvent
  // Approval events
  | ApprovalRequiredEvent
  | ApprovalApprovedEvent
  | ApprovalRejectedEvent
  | ApprovalSkippedEvent
  // Research events
  | ResearchAwaitingInputEvent
  | ResearchInputReceivedEvent
  | ResearchAutoStartEvent
  // Designer events
  | DesignerIterationStartEvent
  | DesignerIterationCompleteEvent
  | DesignerAwaitingFeedbackEvent
  | DesignerFeedbackReceivedEvent
  | DesignerLearningUpdatedEvent
  // Export events
  | ExportStartEvent
  | ExportProgressEvent
  | ExportCompleteEvent;

// =============================================================================
// Implementation Plan
// =============================================================================

export type PlanStatus = 'draft' | 'reviewing' | 'approved' | 'exported';
export type PlanItemStatus = 'pending' | 'accepted' | 'rejected' | 'modified';
export type EffortLevel = 'trivial' | 'small' | 'medium' | 'large';
export type PlanCategory =
  | 'visual'
  | 'copy'
  | 'accessibility'
  | 'performance'
  | 'seo'
  | 'responsive';

export interface ImplementationPlan {
  id: string;
  runId: string;
  createdAt: string;
  updatedAt: string;
  finalizedAt?: string;
  status: PlanStatus;
  items: PlanItem[];
  questions: UserQuestion[];
  summary: PlanSummary;
  feedback?: UserFeedback;
  regenerationCount?: number;
}

export interface PlanItem {
  id: string;
  category: PlanCategory;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  effort: EffortLevel;
  status: PlanItemStatus;

  // Evidence linking
  issueIds: string[];
  screenshotPaths: string[];
  pageUrl: string;
  breakpoint?: string;

  // Suggested fix
  suggestedFix: SuggestedFix;

  // User modifications
  userNote?: string;
  modifiedFix?: string;
  rejectionReason?: string;

  // Dependencies
  dependencies: string[]; // Other item IDs that must be done first
  dependents: string[]; // Items that depend on this one

  // Metadata
  estimatedMinutes?: number;
  tags: string[];
  originalItemId?: string; // For alternative items, references the original rejected item
}

export interface SuggestedFix {
  type: 'code' | 'content' | 'config' | 'manual';
  description: string;
  files?: FileChange[];
  codeSnippet?: string;
  beforeAfter?: {
    before: string;
    after: string;
  };
}

export interface FileChange {
  path: string;
  action: 'create' | 'modify' | 'delete';
  description: string;
  lineNumbers?: { start: number; end: number };
}

export interface UserQuestion {
  id: string;
  question: string;
  context: string;
  type: 'single-choice' | 'multiple-choice' | 'text' | 'confirm';
  options?: QuestionOption[];
  answer?: string | string[];
  relatedItemIds: string[];
  required: boolean;
  answeredAt?: string;
}

export interface QuestionOption {
  value: string;
  label: string;
  description?: string;
  impact?: string; // What happens if this is chosen
}

export interface PlanSummary {
  totalItems: number;
  acceptedCount: number;
  rejectedCount: number;
  pendingCount: number;
  modifiedCount: number;

  byCategory: Record<PlanCategory, number>;
  byEffort: Record<EffortLevel, number>;
  byPriority: Record<string, number>;

  estimatedTotalMinutes: number;
  questionsAnswered: number;
  questionsTotal: number;
}

export interface UserFeedback {
  generalNotes?: string;
  constraints: string[];
  preferences: string[];
  excludedPatterns: string[]; // Things to not suggest
}

// =============================================================================
// Claude Code Prompt Generation
// =============================================================================

export interface GeneratedPrompt {
  id: string;
  planId: string;
  createdAt: string;
  version: number;

  // Prompt content
  title: string;
  summary: string;
  context: PromptContext;
  sections: PromptSection[];
  constraints: string[];
  outputFormat: string;

  // Metadata
  tokenEstimate: number;
  fullMarkdown: string;
}

export interface PromptContext {
  siteName: string;
  siteUrl: string;
  analyzedPages: string[];
  reviewDate: string;
  totalIssuesFound: number;
  acceptedImprovements: number;
}

export interface PromptSection {
  title: string;
  category: PlanCategory;
  items: PromptItem[];
}

export interface PromptItem {
  title: string;
  priority: string;
  description: string;
  currentState?: string;
  suggestedFix: string;
  files?: string[];
  userNote?: string;
}

// =============================================================================
// API Types
// =============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface RunListItem {
  id: string;
  status: RunStatus;
  mode: string;
  targetUrl: string;
  codebasePath?: string;
  projectName?: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  issueCount: IssueCount;
}

export interface RunDetail extends RunMetadata {
  plan?: ImplementationPlan;
  prompts?: GeneratedPrompt[];
  /** Knowledge base context used for this run */
  knowledgeBaseContext?: KnowledgeBaseContext;
}

// =============================================================================
// WebSocket / SSE Types
// =============================================================================

export interface SSEMessage {
  id: string;
  event: EventType;
  data: DesignForgeEvent;
  retry?: number;
}

export interface WebSocketMessage {
  type: 'subscribe' | 'unsubscribe' | 'event';
  runId?: string;
  event?: DesignForgeEvent;
}

// =============================================================================
// Application Settings
// =============================================================================

export interface CrawlerSettings {
  /** Maximum depth to crawl (default: 3) */
  maxDepth: number;
  /** Maximum pages to crawl (default: 50) */
  maxPages: number;
  /** Number of concurrent pages (default: 3) */
  concurrency: number;
  /** Per-page timeout in milliseconds (default: 30000) */
  timeout: number;
  /** URL patterns to exclude (as strings for JSON serialization) */
  excludePatterns: string[];
  /** URL patterns to include - whitelist (as strings for JSON serialization) */
  includePatterns: string[];
}

export interface CaptureSettings {
  /** Breakpoints to capture */
  breakpoints: {
    name: string;
    width: number;
    enabled: boolean;
  }[];
  /** Capture light mode screenshots */
  captureLight: boolean;
  /** Capture dark mode screenshots */
  captureDark: boolean;
  /** Wait for fonts to load before capture */
  waitForFonts: boolean;
  /** Wait for images to load before capture */
  waitForImages: boolean;
  /** Additional wait time after load (ms) */
  additionalWaitMs: number;
  /** Full page screenshots vs viewport only */
  fullPage: boolean;
}

export interface ReviewSettings {
  /** Enable multi-phase AI review */
  multiPhaseReview: boolean;
  /** Enable copy/content analysis */
  copyAnalysis: boolean;
  /** Enable inspiration comparison */
  inspiration: boolean;
  /** Enabled checker types */
  enabledCheckers: string[];
}

export interface ReviewDefaults {
  /** Default target URL */
  targetUrl: string;
  /** Default review mode */
  mode: 'smoke' | 'review' | 'audit';
  /** Default codebase path (optional) */
  codebasePath: string;
  /** Default project name (optional) */
  projectName: string;
  /** Enable code-aware analysis by default */
  codeAwareness: boolean;
  /** Default environment */
  environment: 'local' | 'staging' | 'production';
}

// =============================================================================
// Workflow Settings (9-Phase Architecture)
// =============================================================================

/**
 * Research input mode for Phase 5.
 */
export type ResearchInputMode = 'automatic' | 'manual' | 'hybrid';

/**
 * Approval gate configuration.
 */
export interface ApprovalGateConfig {
  /** Gate identifier */
  gateId: 'after-enhanced-recommendations' | 'after-sitemap' | 'after-designer';
  /** Whether this gate is enabled */
  enabled: boolean;
  /** Whether approval can be auto-skipped after timeout */
  autoSkipAfterMs?: number;
  /** Default to auto-approve */
  autoApprove?: boolean;
}

/**
 * Designer iteration settings.
 */
export interface DesignerSettings {
  /** Maximum iterations per sub-phase before forcing completion */
  maxIterationsPerSubPhase: number;
  /** Maximum total iterations across all sub-phases */
  maxTotalIterations: number;
  /** Whether to show intermediate results during generation */
  showIntermediateResults: boolean;
  /** Auto-approve after this many iterations if no feedback */
  autoApproveAfterIterations?: number;
  /** Learning retention - how many past iterations to consider */
  learningRetentionCount: number;
}

/**
 * Export settings for Phase 8.
 */
export interface ExportSettings {
  /** Output directory for exports */
  outputDir: string;
  /** Include Claude Code implementation prompts */
  includeClaudeCodePrompts: boolean;
  /** Include asset generation prompts */
  includeAssetPrompts: boolean;
  /** Include testing instructions */
  includeTestingInstructions: boolean;
  /** Include deployment instructions */
  includeDeploymentInstructions: boolean;
  /** Framework to target (for code generation hints) */
  targetFramework: 'nextjs' | 'react' | 'vue' | 'angular' | 'svelte' | 'other';
  /** Styling approach to target */
  targetStyling: 'tailwind' | 'css-modules' | 'styled-components' | 'sass' | 'other';
}

/**
 * Complete workflow settings for the 9-phase architecture.
 */
export interface WorkflowSettings {
  /** Enable the full 9-phase workflow (vs. legacy mode) */
  enabled: boolean;
  /** Enable parallel phase execution where possible */
  parallelExecution: boolean;
  /** Research phase configuration */
  research: {
    /** Input mode for Smart Inspiration discovery */
    inspirationMode: ResearchInputMode;
    /** Input mode for Competitor Analysis */
    competitorMode: ResearchInputMode;
    /** Maximum inspirations to auto-discover */
    maxAutoInspirations: number;
    /** Maximum competitors to auto-analyze */
    maxAutoCompetitors: number;
    /** Default industry/niche for discovery */
    defaultIndustry?: string;
    /** Default inspiration keywords */
    defaultKeywords: string[];
  };
  /** Approval gate configurations */
  approvalGates: ApprovalGateConfig[];
  /** Designer phase settings */
  designer: DesignerSettings;
  /** Export phase settings */
  export: ExportSettings;
  /** Phases to skip (for debugging/testing) */
  skipPhases: number[];
  /** Enable verbose logging for workflow execution */
  verboseLogging: boolean;
}

export interface AppSettings {
  crawler: CrawlerSettings;
  capture: CaptureSettings;
  review: ReviewSettings;
  defaults: ReviewDefaults;
  /** Knowledge base settings */
  knowledgeBase?: KnowledgeBaseSettings;
  /** Workflow settings (9-phase architecture) */
  workflow?: WorkflowSettings;
  /** Settings version for migrations */
  version: string;
  /** Last updated timestamp */
  updatedAt: string;
}

export const DEFAULT_CRAWLER_SETTINGS: CrawlerSettings = {
  maxDepth: 3,
  maxPages: 50,
  concurrency: 3,
  timeout: 30000,
  excludePatterns: [
    '\\.pdf$',
    '\\.zip$',
    '\\.png$',
    '\\.jpg$',
    '\\.jpeg$',
    '\\.gif$',
    '\\.svg$',
    '\\.webp$',
    '\\.ico$',
    '\\.woff2?$',
    '\\.ttf$',
    '\\.eot$',
    '\\.mp[34]$',
    '\\.wav$',
    '\\.avi$',
    '^mailto:',
    '^tel:',
    '^javascript:',
    '^#',
  ],
  includePatterns: [],
};

export const DEFAULT_CAPTURE_SETTINGS: CaptureSettings = {
  breakpoints: [
    { name: 'mobile', width: 375, enabled: true },
    { name: 'tablet', width: 768, enabled: true },
    { name: 'desktop', width: 1280, enabled: true },
    { name: 'wide', width: 1920, enabled: false },
  ],
  captureLight: true,
  captureDark: false,
  waitForFonts: true,
  waitForImages: true,
  additionalWaitMs: 500,
  fullPage: true,
};

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = {
  multiPhaseReview: false,
  copyAnalysis: false,
  inspiration: false,
  enabledCheckers: ['axe', 'contrast', 'touch-target', 'heading', 'seo', 'console'],
};

export const DEFAULT_REVIEW_DEFAULTS: ReviewDefaults = {
  targetUrl: 'http://localhost:3000',
  mode: 'smoke',
  codebasePath: '',
  projectName: '',
  codeAwareness: false,
  environment: 'local',
};

export const DEFAULT_DESIGNER_SETTINGS: DesignerSettings = {
  maxIterationsPerSubPhase: 5,
  maxTotalIterations: 20,
  showIntermediateResults: true,
  autoApproveAfterIterations: undefined, // Disabled by default
  learningRetentionCount: 10,
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  outputDir: './designforge-export',
  includeClaudeCodePrompts: true,
  includeAssetPrompts: true,
  includeTestingInstructions: true,
  includeDeploymentInstructions: false,
  targetFramework: 'nextjs',
  targetStyling: 'tailwind',
};

export const DEFAULT_WORKFLOW_SETTINGS: WorkflowSettings = {
  enabled: false, // Disabled by default, user must opt-in to 9-phase workflow
  parallelExecution: true,
  research: {
    inspirationMode: 'manual',
    competitorMode: 'manual',
    maxAutoInspirations: 5,
    maxAutoCompetitors: 5,
    defaultKeywords: [],
  },
  approvalGates: [
    { gateId: 'after-enhanced-recommendations', enabled: true },
    { gateId: 'after-sitemap', enabled: true },
    { gateId: 'after-designer', enabled: true },
  ],
  designer: DEFAULT_DESIGNER_SETTINGS,
  export: DEFAULT_EXPORT_SETTINGS,
  skipPhases: [],
  verboseLogging: false,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  crawler: DEFAULT_CRAWLER_SETTINGS,
  capture: DEFAULT_CAPTURE_SETTINGS,
  review: DEFAULT_REVIEW_SETTINGS,
  defaults: DEFAULT_REVIEW_DEFAULTS,
  workflow: DEFAULT_WORKFLOW_SETTINGS,
  version: '1.1.0', // Version bump for new workflow settings
  updatedAt: new Date().toISOString(),
};

// =============================================================================
// Knowledge Base - Brand Guidelines & Inspiration
// =============================================================================

/**
 * Borrowable design aspects from inspiration references.
 * Users can selectively enable which aspects to learn from.
 */
export type BorrowableAspect =
  | 'colors'
  | 'typography'
  | 'layout'
  | 'imagery'
  | 'header'
  | 'footer'
  | 'navigation'
  | 'cards'
  | 'buttons'
  | 'forms'
  | 'effects'
  | 'whitespace'
  | 'icons'
  | 'animations';

export const ALL_BORROWABLE_ASPECTS: BorrowableAspect[] = [
  'colors',
  'typography',
  'layout',
  'imagery',
  'header',
  'footer',
  'navigation',
  'cards',
  'buttons',
  'forms',
  'effects',
  'whitespace',
  'icons',
  'animations',
];

/**
 * A color in the brand palette
 */
export interface BrandColor {
  /** Unique identifier */
  id: string;
  /** Display name (e.g., "Primary Blue") */
  name: string;
  /** Hex color value */
  hex: string;
  /** Usage description (e.g., "Main CTAs, headers") */
  usage: string;
  /** Color role in the palette */
  role: 'primary' | 'secondary' | 'accent' | 'neutral' | 'semantic';
}

/**
 * Typography definition in the brand
 */
export interface BrandTypography {
  /** Unique identifier */
  id: string;
  /** Role in typography scale (e.g., "h1", "body", "caption") */
  role: string;
  /** Font family name */
  fontFamily: string;
  /** Font weight */
  weight: string;
  /** Font size (with units) */
  size: string;
  /** Line height */
  lineHeight?: string;
  /** Letter spacing */
  letterSpacing?: string;
  /** Usage notes */
  usage?: string;
}

/**
 * AI analysis result for a brand asset
 */
export interface BrandAssetAIAnalysis {
  /** What the asset is (e.g., "Full color logo", "Monochrome logo variant") */
  description: string;
  /** Detected category */
  category: BrandAssetCategory;
  /** Suggested folder for organization */
  suggestedFolder: string;
  /** When to use this asset */
  usageGuidelines: string;
  /** Background compatibility */
  backgroundCompatibility: 'light' | 'dark' | 'both' | 'transparent';
  /** Is this a primary/main asset or a variant */
  isPrimary: boolean;
  /** Detected dimensions (if applicable) */
  dimensions?: { width: number; height: number };
  /** Detected dominant colors */
  dominantColors?: string[];
  /** Suitable contexts (web, print, mobile, social, etc.) */
  suitableContexts: string[];
  /** AI confidence score (0-1) */
  confidence: number;
  /** When this analysis was generated */
  analyzedAt: string;
}

/**
 * Brand asset category
 */
export type BrandAssetCategory =
  | 'logo-primary'
  | 'logo-dark'
  | 'logo-light'
  | 'logo-monochrome'
  | 'logo-icon'
  | 'logo-wordmark'
  | 'logo-horizontal'
  | 'logo-vertical'
  | 'logo-badge'
  | 'favicon'
  | 'photo'
  | 'photo-team'
  | 'photo-product'
  | 'photo-office'
  | 'photo-hero'
  | 'illustration'
  | 'illustration-icon'
  | 'illustration-spot'
  | 'banner'
  | 'banner-hero'
  | 'banner-social'
  | 'pattern'
  | 'texture'
  | 'mockup'
  | 'document'
  | 'other';

/**
 * Brand asset (logo, icon, image)
 */
export interface BrandAsset {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Asset type */
  type: 'logo' | 'icon' | 'image' | 'document' | 'photo' | 'illustration';
  /** File path relative to project knowledge base */
  filePath: string;
  /** Original filename */
  originalFilename: string;
  /** MIME type */
  mimeType: string;
  /** File size in bytes */
  fileSize: number;
  /** Usage notes (user-provided) */
  usage?: string;
  /** When this asset was uploaded */
  uploadedAt: string;
  /** AI-generated analysis */
  aiAnalysis?: BrandAssetAIAnalysis;
  /** User-assigned category (overrides AI suggestion) */
  category?: BrandAssetCategory;
  /** User-assigned folder */
  folder?: string;
}

/**
 * Brand guidelines (constraining rules for the design)
 */
export interface BrandGuidelines {
  /** Unique identifier */
  id: string;
  /** Brand name (e.g., "Acme Corp") */
  name: string;
  /** Brand description */
  description?: string;
  /** Color palette */
  colors: BrandColor[];
  /** Typography scale */
  typography: BrandTypography[];
  /** Brand tone/voice keywords (e.g., "professional", "friendly") */
  tone: string[];
  /** Brand assets (logos, etc.) */
  assets: BrandAsset[];
  /** Hard constraints - rules AI must follow */
  constraints: string[];
  /** Soft preferences - guidelines AI should prefer */
  preferences: string[];
  /** When the guidelines were created */
  createdAt: string;
  /** When the guidelines were last updated */
  updatedAt: string;
}

/**
 * Aspect configuration for an inspiration reference
 */
export interface AspectConfig {
  /** Which aspect this configures */
  aspect: BorrowableAspect;
  /** Whether to use this aspect from the inspiration */
  enabled: boolean;
  /** Priority level for this aspect */
  priority: 'high' | 'medium' | 'low';
  /** Notes about what specifically to borrow */
  notes?: string;
}

/**
 * Inspiration asset (screenshot, PDF, etc.)
 */
export interface InspirationAsset {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Asset type */
  type: 'screenshot' | 'document' | 'image';
  /** File path relative to project knowledge base */
  filePath: string;
  /** Original filename */
  originalFilename: string;
  /** MIME type */
  mimeType: string;
  /** File size in bytes */
  fileSize: number;
  /** When this asset was uploaded */
  uploadedAt: string;
}

/**
 * Design inspiration reference (suggestive, not constraining)
 */
export interface InspirationReference {
  /** Unique identifier */
  id: string;
  /** Display name for this inspiration */
  name: string;
  /** Source URL (if from a website) */
  sourceUrl?: string;
  /** Uploaded assets (screenshots, PDFs) */
  assets: InspirationAsset[];
  /** What the user likes about this design (free text) */
  notes: string;
  /** Which aspects to borrow and their configuration */
  borrowableAspects: AspectConfig[];
  /** When this was added */
  createdAt: string;
  /** When this was last updated */
  updatedAt: string;
}

/**
 * Project Knowledge Base - contains brand guidelines, inspirations, and competitor analysis
 */
export interface ProjectKnowledgeBase {
  /** Unique identifier (same as project name, slugified) */
  id: string;
  /** Project name this knowledge base belongs to */
  projectName: string;
  /** Optional brand guidelines */
  brand?: BrandGuidelines;
  /** Design inspirations */
  inspirations: InspirationReference[];
  /** Competitor analysis data */
  competitors?: ProjectCompetitorData;
  /** When the knowledge base was created */
  createdAt: string;
  /** When the knowledge base was last updated */
  updatedAt: string;
  /** Knowledge base version for migrations */
  version: string;
}

/**
 * Competitor analysis data within a project knowledge base
 */
export interface ProjectCompetitorData {
  /** Industry benchmark summary */
  industryBenchmark?: {
    /** Industry name */
    industry: string;
    /** Number of competitors analyzed */
    competitorCount: number;
    /** When the benchmark was generated */
    generatedAt: string;
    /** Average quality score across competitors */
    averageQualityScore: number;
    /** Common design patterns discovered */
    designPatterns: {
      heroLayouts: string[];
      navigationStyles: string[];
      colorTrends: string[];
      ctaPatterns: string[];
    };
    /** Key recommendations for exceeding industry standards */
    recommendations: string[];
    /** Top competitors by quality score */
    topCompetitors: Array<{
      name: string;
      url: string;
      score: number;
    }>;
  };
  /** List of analyzed competitors with their key insights */
  analyzedCompetitors: Array<{
    /** Competitor identifier */
    id: string;
    /** Competitor name */
    name: string;
    /** Competitor website URL */
    url: string;
    /** Quality score (1-10) */
    qualityScore: number;
    /** Key strengths discovered */
    strengths: string[];
    /** Key differentiators */
    differentiators: string[];
    /** Primary color palette */
    colorPalette: string[];
    /** Number of pages analyzed */
    pagesAnalyzed: number;
    /** When this competitor was analyzed */
    analyzedAt: string;
  }>;
  /** When competitor data was last updated */
  lastUpdated: string;
}

/**
 * Knowledge base settings for the application
 */
export interface KnowledgeBaseSettings {
  /** Enable knowledge base integration in reviews */
  enabled: boolean;
  /** Default borrowable aspects (which are enabled by default for new inspirations) */
  defaultBorrowableAspects: BorrowableAspect[];
  /** Default priority for new borrowable aspects */
  defaultPriority: 'high' | 'medium' | 'low';
}

export const DEFAULT_KNOWLEDGE_BASE_SETTINGS: KnowledgeBaseSettings = {
  enabled: true,
  defaultBorrowableAspects: ['layout', 'typography', 'whitespace', 'cards'],
  defaultPriority: 'medium',
};

/**
 * Empty/default knowledge base template
 */
export const createEmptyKnowledgeBase = (projectName: string): ProjectKnowledgeBase => ({
  id: projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  projectName,
  inspirations: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  version: '1.0.0',
});

/**
 * Empty/default brand guidelines template
 */
export const createEmptyBrandGuidelines = (name: string): BrandGuidelines => ({
  id: crypto.randomUUID ? crypto.randomUUID() : `brand-${Date.now()}`,
  name,
  colors: [],
  typography: [],
  tone: [],
  assets: [],
  constraints: [],
  preferences: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
});

/**
 * Create default aspect configs for a new inspiration
 */
export const createDefaultAspectConfigs = (
  settings: KnowledgeBaseSettings
): AspectConfig[] => {
  return ALL_BORROWABLE_ASPECTS.map((aspect) => ({
    aspect,
    enabled: settings.defaultBorrowableAspects.includes(aspect),
    priority: settings.defaultPriority,
  }));
};

/**
 * Knowledge base context passed to AI for review
 * This is the structure injected into critique prompts
 */
export interface KnowledgeBaseContext {
  /** Whether knowledge base is being used */
  enabled: boolean;
  /** Brand constraints and preferences */
  brand?: {
    name: string;
    colors: { name: string; hex: string; usage: string }[];
    typography: { role: string; fontFamily: string; weight: string; size: string }[];
    tone: string[];
    constraints: string[];
    preferences: string[];
    hasLogo: boolean;
    hasAssets: boolean;
  };
  /** Active inspirations with enabled aspects */
  inspirations: {
    name: string;
    sourceUrl?: string;
    notes: string;
    enabledAspects: {
      aspect: BorrowableAspect;
      priority: 'high' | 'medium' | 'low';
      notes?: string;
    }[];
  }[];
}

// =============================================================================
// Proposed Sitemap Editor Types
// =============================================================================

/**
 * Route type classification for pages
 */
export type RouteType =
  | 'landing'
  | 'content'
  | 'listing'
  | 'detail'
  | 'form'
  | 'utility'
  | 'api'
  | 'static';

/**
 * A page in the sitemap
 */
export interface SitemapPage {
  path: string;
  title: string;
  description?: string;
  parentPath: string | null;
  order: number;
  inMainNav: boolean;
  inFooter: boolean;
  type: RouteType;
  priority: number;
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
}

/**
 * Sitemap structure
 */
export interface Sitemap {
  schemaVersion?: number;
  type: 'current' | 'proposed';
  baseUrl?: string;
  pages: SitemapPage[];
  generatedAt: string;
  rationale?: string;
}

/**
 * Type of user modification to the sitemap
 */
export type SitemapModificationType = 'add' | 'remove' | 'edit' | 'reorder';

/**
 * A single user modification to the sitemap
 */
export interface SitemapUserModification {
  id: string;
  type: SitemapModificationType;
  path: string;
  originalData?: SitemapPage;
  newData?: Partial<SitemapPage>;
  timestamp: string;
  userNote?: string;
}

/**
 * Status of the proposed sitemap review
 */
export type SitemapReviewStatus = 'pending' | 'reviewing' | 'approved' | 'modified';

/**
 * Proposed sitemap with user edits tracking
 */
export interface ProposedSitemapWithEdits {
  original: Sitemap;
  current: Sitemap;
  userModifications: SitemapUserModification[];
  status: SitemapReviewStatus;
  generatedAt: string;
  lastModifiedAt?: string;
  approvedAt?: string;
  requiresRegeneration: boolean;
}

/**
 * Summary of sitemap changes
 */
export interface SitemapChangesSummary {
  pagesAdded: number;
  pagesRemoved: number;
  pagesEdited: number;
  pagesReordered: number;
  originalPageCount: number;
  currentPageCount: number;
  hasChanges: boolean;
}

// =============================================================================
// Company Knowledge Base - Facts, Documents & AI-Generated Summary
// =============================================================================

/**
 * Document type classification for company documents
 */
export type KBDocumentType =
  | 'capability-statement'
  | 'newsletter'
  | 'presentation'
  | 'report'
  | 'brochure'
  | 'case-study'
  | 'whitepaper'
  | 'other';

/**
 * Processing status for documents and URLs
 */
export type KBProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

/**
 * A reference document uploaded to the knowledge base
 */
export interface KBDocument {
  /** Unique identifier */
  id: string;
  /** Display name */
  name: string;
  /** Document type classification */
  type: KBDocumentType;
  /** File path relative to project kb-documents folder */
  filePath: string;
  /** Original filename */
  originalFilename: string;
  /** MIME type */
  mimeType: string;
  /** File size in bytes */
  fileSize: number;
  /** When this document was uploaded */
  uploadedAt: string;
  /** Extracted text content (for AI processing) */
  extractedText?: string;
  /** Processing status */
  processingStatus: KBProcessingStatus;
  /** Error message if processing failed */
  processingError?: string;
  /** When extraction was last attempted */
  lastProcessedAt?: string;
}

/**
 * A reference URL added to the knowledge base
 */
export interface KBUrl {
  /** Unique identifier */
  id: string;
  /** The URL */
  url: string;
  /** Page title (from crawl or user-provided) */
  title: string;
  /** Description of what this URL contains */
  description?: string;
  /** When this URL was added */
  addedAt: string;
  /** When the URL was last crawled */
  lastCrawledAt?: string;
  /** Extracted content from the page */
  extractedContent?: string;
  /** Processing status */
  processingStatus: KBProcessingStatus;
  /** Error message if processing failed */
  processingError?: string;
}

/**
 * Leadership/management team member
 */
export interface KBLeadershipMember {
  /** Person's name */
  name: string;
  /** Role/title */
  role: string;
  /** Optional bio */
  bio?: string;
}

/**
 * Project/case study in the knowledge base
 */
export interface KBProject {
  /** Project name */
  name: string;
  /** Project description */
  description: string;
  /** Client name if applicable */
  client?: string;
  /** Year or date range */
  timeframe?: string;
}

/**
 * AI-generated knowledge base summary sections
 */
export interface KBSummarySections {
  /** Company vision statement */
  vision?: string;
  /** Company mission statement */
  mission?: string;
  /** Core company values */
  values?: string[];
  /** Services offered */
  services?: string[];
  /** Leadership/management team */
  leadership?: KBLeadershipMember[];
  /** Notable clients */
  clients?: string[];
  /** Company history/background */
  history?: string;
  /** Communication tone description */
  tone?: string;
  /** Brand vocabulary - key terms and phrases used */
  vocabulary?: string[];
  /** Unique value proposition */
  uniqueValueProposition?: string;
  /** Key projects/case studies */
  keyProjects?: KBProject[];
  /** Years of experience or experience summary */
  experience?: string;
  /** Industry/sector focus */
  industries?: string[];
  /** Geographic coverage */
  locations?: string[];
  /** Certifications/accreditations */
  certifications?: string[];
  /** Awards/recognition */
  awards?: string[];
  /** Custom sections added by AI or user */
  customSections?: Array<{
    title: string;
    content: string;
  }>;
}

/**
 * AI-generated knowledge base summary
 */
export interface KBSummary {
  /** Unique identifier */
  id: string;
  /** When this summary was generated */
  generatedAt: string;
  /** Version number (incremented on regeneration) */
  version: number;
  /** Structured sections */
  sections: KBSummarySections;
  /** Full consolidated markdown document */
  rawMarkdown: string;
  /** IDs of documents used to generate this summary */
  sourceDocuments: string[];
  /** IDs of URLs used to generate this summary */
  sourceUrls: string[];
  /** Generation status */
  status: 'generating' | 'completed' | 'failed';
  /** Error message if generation failed */
  error?: string;
}

/**
 * Company Knowledge Base - contains facts about the company
 * Separate from Brand Toolkit which focuses on design elements
 */
export interface CompanyKnowledgeBase {
  /** Unique identifier (same as project slug) */
  id: string;
  /** Project name this knowledge base belongs to */
  projectName: string;
  /** Uploaded reference documents */
  documents: KBDocument[];
  /** Reference URLs */
  urls: KBUrl[];
  /** AI-generated summary (null if not yet generated) */
  summary?: KBSummary;
  /** When the knowledge base was created */
  createdAt: string;
  /** When the knowledge base was last updated */
  updatedAt: string;
  /** Knowledge base version for migrations */
  version: string;
}

/**
 * Create an empty company knowledge base
 */
export const createEmptyCompanyKnowledgeBase = (projectName: string): CompanyKnowledgeBase => ({
  id: projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
  projectName,
  documents: [],
  urls: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  version: '1.0.0',
});

/**
 * Extended knowledge base context that includes company KB
 * This is passed to AI agents for informed content generation
 */
export interface ExtendedKnowledgeBaseContext extends KnowledgeBaseContext {
  /** Company knowledge base summary */
  company?: {
    /** Company name */
    name?: string;
    /** Vision statement */
    vision?: string;
    /** Mission statement */
    mission?: string;
    /** Core values */
    values?: string[];
    /** Services offered */
    services?: string[];
    /** Unique value proposition */
    uniqueValueProposition?: string;
    /** Communication tone */
    tone?: string;
    /** Key vocabulary/terms */
    vocabulary?: string[];
    /** Notable clients */
    clients?: string[];
    /** Years of experience */
    experience?: string;
    /** Full markdown summary available */
    hasFullSummary: boolean;
  };
}

// =============================================================================
// AI Asset Generation Types
// =============================================================================

/**
 * Image type for generation - what kind of image to create
 */
export type ImageType =
  | 'logo'
  | 'icon'
  | 'illustration'
  | 'cartoon'
  | 'photo-realistic'
  | 'banner'
  | 'social-media'
  | 'product-mockup'
  | 'infographic'
  | 'pattern'
  | 'background'
  | 'character'
  | 'scene'
  | 'abstract'
  | 'other';

/**
 * Image style preset
 */
export type ImageStyle =
  | 'minimalist'
  | 'modern'
  | 'corporate'
  | 'playful'
  | 'elegant'
  | 'retro'
  | 'vintage'
  | 'hand-drawn'
  | 'flat-design'
  | '3d-render'
  | 'isometric'
  | 'watercolor'
  | 'sketch'
  | 'photorealistic'
  | 'cinematic'
  | 'anime'
  | 'pixel-art'
  | 'pop-art'
  | 'geometric'
  | 'organic'
  | 'neon'
  | 'grunge'
  | 'clean'
  | 'custom';

/**
 * Mood/tone for the generated image
 */
export type ImageMood =
  | 'professional'
  | 'friendly'
  | 'energetic'
  | 'calm'
  | 'playful'
  | 'serious'
  | 'luxurious'
  | 'trustworthy'
  | 'innovative'
  | 'warm'
  | 'cool'
  | 'bold'
  | 'subtle'
  | 'dramatic'
  | 'whimsical';

/**
 * Color scheme preference for generation
 */
export type ColorSchemePreference =
  | 'brand-colors'
  | 'monochrome'
  | 'vibrant'
  | 'pastel'
  | 'earth-tones'
  | 'cool-tones'
  | 'warm-tones'
  | 'neon'
  | 'muted'
  | 'high-contrast'
  | 'custom';

/**
 * Image generation configuration - guided options for creating images
 */
export interface ImageGenerationConfig {
  /** What type of image to create */
  imageType: ImageType;
  /** Visual style preset */
  style: ImageStyle;
  /** Custom style description (when style is 'custom') */
  customStyle?: string;
  /** Mood/tone of the image */
  mood?: ImageMood;
  /** Color scheme preference */
  colorScheme?: ColorSchemePreference;
  /** Custom colors to use (hex values) */
  customColors?: string[];
  /** Main subject/content of the image */
  subject: string;
  /** Background preference */
  background?: 'transparent' | 'solid' | 'gradient' | 'scene' | 'abstract';
  /** Background color (for solid) */
  backgroundColor?: string;
  /** Text to include in the image (if any) */
  includeText?: string;
  /** Use brand toolkit colors and guidelines */
  useBrandToolkit: boolean;
  /** Use company knowledge base for context */
  useKnowledgeBase: boolean;
  /** Additional prompt details */
  additionalDetails?: string;
  /** Composition preference */
  composition?: 'centered' | 'rule-of-thirds' | 'symmetrical' | 'dynamic' | 'minimal';
}

/**
 * Video generation configuration
 */
export interface VideoGenerationConfig {
  /** Main subject/content of the video */
  subject: string;
  /** Video style */
  style: 'cinematic' | 'documentary' | 'commercial' | 'social-media' | 'explainer' | 'abstract' | 'custom';
  /** Custom style description */
  customStyle?: string;
  /** Mood/tone */
  mood?: ImageMood;
  /** Camera movement preference */
  cameraMovement?: 'static' | 'pan' | 'zoom' | 'orbit' | 'tracking' | 'dynamic';
  /** Use brand toolkit */
  useBrandToolkit: boolean;
  /** Use knowledge base */
  useKnowledgeBase: boolean;
  /** Additional prompt details */
  additionalDetails?: string;
}

/**
 * Generation feedback for iterative improvement
 */
export interface GenerationFeedback {
  /** What was good about this generation */
  liked: string[];
  /** What was not good or needs improvement */
  disliked: string[];
  /** Free-form notes for context */
  notes?: string;
  /** Overall rating 1-5 */
  rating: number;
}

/**
 * A single generated asset (image or video) with its metadata
 */
export interface GeneratedAssetVersion {
  /** Unique version ID */
  id: string;
  /** Version number (1, 2, 3...) */
  version: number;
  /** Asset type */
  type: 'image' | 'video';
  /** Image type (for image assets) */
  imageType?: ImageType;
  /** File path relative to project */
  filePath: string;
  /** Original filename */
  filename: string;
  /** MIME type */
  mimeType: string;
  /** File size in bytes */
  fileSize: number;
  /** Dimensions */
  dimensions: { width: number; height: number };
  /** The prompt used to generate this version */
  prompt: string;
  /** Negative prompt if used */
  negativePrompt?: string;
  /** Model used for generation */
  model: string;
  /** Generation options used */
  options: {
    aspectRatio?: string;
    resolution?: string;
    numberOfImages?: number;
    durationSeconds?: number;
    includeAudio?: boolean;
    useKnowledgeBase?: boolean;
    useBrandToolkit?: boolean;
    // Image-specific options
    imageType?: ImageType;
    style?: ImageStyle;
    mood?: ImageMood;
    colorScheme?: ColorSchemePreference;
    background?: string;
    composition?: string;
    // Video-specific options
    cameraMovement?: string;
    videoStyle?: string;
  };
  /** User feedback on this version (for forking/iteration) */
  feedback?: GenerationFeedback;
  /** If this version was forked from another, the parent version ID */
  forkedFrom?: string;
  /** Generation duration in ms */
  generationDurationMs: number;
  /** Estimated cost USD */
  estimatedCost?: number;
  /** When this version was created */
  createdAt: string;
  /** Whether this is marked as the selected/final version */
  isSelected?: boolean;
}

/**
 * A generation session - groups multiple versions/iterations of an asset
 */
export interface GenerationSession {
  /** Unique session ID */
  id: string;
  /** Session name/title */
  name: string;
  /** Asset type being generated */
  type: 'image' | 'video';
  /** Image type (for image sessions) */
  imageType?: ImageType;
  /** Project name */
  projectName: string;
  /** All versions generated in this session */
  versions: GeneratedAssetVersion[];
  /** Context used for generation */
  context: {
    /** Brand toolkit context was included */
    brandToolkit: boolean;
    /** Company KB context was included */
    knowledgeBase: boolean;
    /** Custom style instructions */
    styleInstructions?: string;
    /** Image style preset */
    style?: ImageStyle;
    /** Mood/tone */
    mood?: ImageMood;
    /** Color scheme preference */
    colorScheme?: ColorSchemePreference;
  };
  /** Current status */
  status: 'draft' | 'generating' | 'completed' | 'archived';
  /** When the session was created */
  createdAt: string;
  /** When the session was last updated */
  updatedAt: string;
}

/**
 * Project's generated assets storage
 */
export interface ProjectGeneratedAssets {
  /** Project name */
  projectName: string;
  /** Image generation sessions (logos, illustrations, photos, etc.) */
  imageSessions: GenerationSession[];
  /** Video generation sessions */
  videoSessions: GenerationSession[];
  /** When this was last updated */
  updatedAt: string;
}

/**
 * Create empty generated assets storage
 */
export const createEmptyGeneratedAssets = (projectName: string): ProjectGeneratedAssets => ({
  projectName,
  imageSessions: [],
  videoSessions: [],
  updatedAt: new Date().toISOString(),
});
