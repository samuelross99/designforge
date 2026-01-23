/**
 * DesignForge Workflow Phases Types
 *
 * Master type definitions for the 9-phase workflow architecture (0-8).
 * This module defines the complete workflow structure including:
 *
 * - Phase and sub-phase definitions
 * - Phase dependencies and execution order
 * - Approval gates and user input requirements
 * - Iterative learning system for Designer phase
 * - Phase status tracking
 *
 * ## Workflow Phases:
 *   0. Setup - Project configuration, brand guidelines, goals
 *   1. Discovery - Link crawling and screenshot capture
 *   2. Quality - Functional, accessibility, performance checks
 *   3. Analysis - Design, copy, UX flow analysis with synthesis
 *   4. Preliminary Recommendations - Initial issues and recommendations
 *   5. Research - Smart inspiration and competitor analysis
 *   6. Enhanced Recommendations - Research-informed recommendations
 *   7. Designer - Iterative design generation with learning
 *   8. Wrap-up - Reports, export, and AI prompt generation
 *
 * @module designforge/lib/types/workflow-phases
 */

import { z } from 'zod';

// =============================================================================
// Main Phase Definitions
// =============================================================================

/**
 * Main workflow phases (0-8).
 */
export const WorkflowPhaseSchema = z.enum([
  'setup',                    // Phase 0
  'discovery',                // Phase 1
  'quality',                  // Phase 2
  'analysis',                 // Phase 3
  'preliminary-recommendations', // Phase 4
  'research',                 // Phase 5
  'enhanced-recommendations', // Phase 6
  'designer',                 // Phase 7
  'wrap-up',                  // Phase 8
]);
export type WorkflowPhase = z.infer<typeof WorkflowPhaseSchema>;

/**
 * Numeric phase mapping for ordering.
 */
export const PHASE_ORDER: Record<WorkflowPhase, number> = {
  'setup': 0,
  'discovery': 1,
  'quality': 2,
  'analysis': 3,
  'preliminary-recommendations': 4,
  'research': 5,
  'enhanced-recommendations': 6,
  'designer': 7,
  'wrap-up': 8,
};

// =============================================================================
// Sub-Phase Definitions
// =============================================================================

/**
 * Setup sub-phases (0.x).
 */
export const SetupSubPhaseSchema = z.enum([
  'project-configuration',    // 0.1
  'brand-guidelines',         // 0.2
  'goals-audience',           // 0.3
  'existing-inspirations',    // 0.4
]);
export type SetupSubPhase = z.infer<typeof SetupSubPhaseSchema>;

/**
 * Discovery sub-phases (1.x).
 */
export const DiscoverySubPhaseSchema = z.enum([
  'links',                    // 1.1 - Link crawling
  'screenshots',              // 1.2 - Screenshot capture
]);
export type DiscoverySubPhase = z.infer<typeof DiscoverySubPhaseSchema>;

/**
 * Quality sub-phases (2.x).
 */
export const QualitySubPhaseSchema = z.enum([
  'functional-checks',        // 2.1 - Broken links, errors
  'accessibility',            // 2.2 - WCAG compliance
  'performance',              // 2.3 - Core Web Vitals
  'mobile-responsive',        // 2.4 - Responsive design
]);
export type QualitySubPhase = z.infer<typeof QualitySubPhaseSchema>;

/**
 * Analysis sub-phases (3.x).
 */
export const AnalysisSubPhaseSchema = z.enum([
  'design',                   // 3.1 - Per-page design analysis
  'copy',                     // 3.2 - Per-page copy analysis
  'ux-flow',                  // 3.3 - Per-page UX flow analysis (NEW)
  'context',                  // 3.4 - Site-wide context
  'synthesis',                // 3.5 - Aggregate synthesis
]);
export type AnalysisSubPhase = z.infer<typeof AnalysisSubPhaseSchema>;

/**
 * Preliminary Recommendations sub-phases (4.x).
 */
export const PreliminaryRecommendationsSubPhaseSchema = z.enum([
  'issues',                   // 4.1 - Issue compilation
  'global-design',            // 4.2.1 - Global design recommendations
  'global-copy',              // 4.2.2 - Global copy recommendations
  'global-messaging',         // 4.2.3 - Global messaging recommendations
  'global-ux',                // 4.2.4 - Global UX recommendations
  'global-accessibility',     // 4.2.5 - Global accessibility recommendations
  'global-other',             // 4.2.6 - Other global recommendations
]);
export type PreliminaryRecommendationsSubPhase = z.infer<typeof PreliminaryRecommendationsSubPhaseSchema>;

/**
 * Research sub-phases (5.x).
 */
export const ResearchSubPhaseSchema = z.enum([
  'smart-inspiration',        // 5.1 - Design inspiration discovery
  'competitor-analysis',      // 5.2 - Competitor analysis
]);
export type ResearchSubPhase = z.infer<typeof ResearchSubPhaseSchema>;

/**
 * Enhanced Recommendations sub-phases (6.x).
 */
export const EnhancedRecommendationsSubPhaseSchema = z.enum([
  'sitemap',                  // 6.1 - Proposed sitemap
  'design-global',            // 6.2.1 - Global design (header, footer, nav, etc.)
  'design-by-page',           // 6.2.2 - Per-page design recommendations
  'copy-global',              // 6.3.1 - Global copy recommendations
  'copy-by-page',             // 6.3.2 - Per-page copy recommendations
  'ux',                       // 6.4 - UX recommendations
  'other',                    // 6.5 - Other recommendations
]);
export type EnhancedRecommendationsSubPhase = z.infer<typeof EnhancedRecommendationsSubPhaseSchema>;

/**
 * Designer sub-phases (7.x).
 */
export const DesignerSubPhaseSchema = z.enum([
  'sitemap',                  // 7.1 - Interactive sitemap design
  'global',                   // 7.2 - Global design (header, footer, nav, typography, colors)
  'by-page',                  // 7.3 - Per-page design generation
  'review',                   // 7.4 - Final review
]);
export type DesignerSubPhase = z.infer<typeof DesignerSubPhaseSchema>;

/**
 * Wrap-up sub-phases (8.x).
 */
export const WrapUpSubPhaseSchema = z.enum([
  'reports-executive',        // 8.1.1 - Executive summary report
  'reports-technical',        // 8.1.2 - Full technical report
  'reports-action-items',     // 8.1.3 - Action items and timeline
  'export-assets',            // 8.2.1 - Asset export (images, specs)
  'export-developer',         // 8.2.2 - Developer handoff
  'export-design-files',      // 8.2.3 - Design file export
  'ai-prompt-implementation', // 8.3.1 - Implementation guide for Claude Code
  'ai-prompt-continuation',   // 8.3.2 - Continuation context
]);
export type WrapUpSubPhase = z.infer<typeof WrapUpSubPhaseSchema>;

/**
 * Union of all sub-phase types.
 */
export type AnySubPhase =
  | SetupSubPhase
  | DiscoverySubPhase
  | QualitySubPhase
  | AnalysisSubPhase
  | PreliminaryRecommendationsSubPhase
  | ResearchSubPhase
  | EnhancedRecommendationsSubPhase
  | DesignerSubPhase
  | WrapUpSubPhase;

// =============================================================================
// Phase Status
// =============================================================================

/**
 * Status of a phase or sub-phase.
 */
export const PhaseStatusSchema = z.enum([
  'not-started',              // Phase hasn't begun
  'pending',                  // Waiting for dependencies
  'awaiting-input',           // Waiting for user input (manual mode)
  'in-progress',              // Currently executing
  'iterating',                // In iterative loop (Designer only)
  'awaiting-approval',        // Waiting at approval gate
  'approved',                 // User approved at gate
  'completed',                // Successfully finished
  'skipped',                  // Skipped by configuration
  'failed',                   // Failed with error
  'cancelled',                // Cancelled by user
]);
export type PhaseStatus = z.infer<typeof PhaseStatusSchema>;

// =============================================================================
// Approval Gates
// =============================================================================

/**
 * Approval gate locations in the workflow.
 */
export const ApprovalGateSchema = z.enum([
  'after-enhanced-recommendations',  // After Phase 6, before Designer
  'after-sitemap',                   // After Designer sitemap (7.1)
  'after-designer',                  // After Designer phase (7), before Wrap-up
]);
export type ApprovalGate = z.infer<typeof ApprovalGateSchema>;

/**
 * Status of an approval gate.
 */
export const ApprovalGateStatusSchema = z.enum([
  'not-reached',              // Gate not yet reached
  'pending',                  // Awaiting user decision
  'approved',                 // User approved
  'rejected',                 // User rejected (go back)
  'bypassed',                 // Gate bypassed (auto-approve setting)
]);
export type ApprovalGateStatus = z.infer<typeof ApprovalGateStatusSchema>;

/**
 * Approval gate state.
 */
export const ApprovalGateStateSchema = z.object({
  /** Gate identifier */
  gate: ApprovalGateSchema,
  /** Current status */
  status: ApprovalGateStatusSchema,
  /** When the gate was reached */
  reachedAt: z.string().datetime().optional(),
  /** When the decision was made */
  decidedAt: z.string().datetime().optional(),
  /** User who made the decision */
  decidedBy: z.string().optional(),
  /** Optional rejection reason */
  rejectionReason: z.string().optional(),
  /** Number of times this gate has been revisited */
  revisitCount: z.number().int().nonnegative().default(0),
});
export type ApprovalGateState = z.infer<typeof ApprovalGateStateSchema>;

// =============================================================================
// User Input Requirements
// =============================================================================

/**
 * Mode for phases that can require user input.
 */
export const UserInputModeSchema = z.enum([
  'automatic',                // Run without user input
  'manual',                   // Require user input/approval
  'hybrid',                   // Auto with threshold-based approval
]);
export type UserInputMode = z.infer<typeof UserInputModeSchema>;

/**
 * Configuration for user input requirements.
 */
export const UserInputConfigSchema = z.object({
  /** Smart Inspiration mode */
  smartInspiration: UserInputModeSchema.default('manual'),
  /** Competitor Analysis mode */
  competitorAnalysis: UserInputModeSchema.default('manual'),
  /** Auto-approve threshold for hybrid mode (0-10) */
  autoApproveThreshold: z.number().min(0).max(10).default(8),
});
export type UserInputConfig = z.infer<typeof UserInputConfigSchema>;

// =============================================================================
// Iterative Learning System (Designer Phase)
// =============================================================================

/**
 * A single learning extracted from an iteration.
 */
export const IterationLearningSchema = z.object({
  /** Unique learning ID */
  id: z.string(),
  /** What was learned */
  content: z.string(),
  /** Category of learning */
  category: z.enum([
    'layout',
    'typography',
    'colors',
    'spacing',
    'components',
    'copy',
    'imagery',
    'interactions',
    'accessibility',
    'brand',
    'other',
  ]),
  /** Source of the learning */
  source: z.enum(['user-feedback', 'approval-notes', 'rejection-reason', 'ai-reflection']),
  /** Confidence in this learning (0-1) */
  confidence: z.number().min(0).max(1).default(0.8),
  /** When this was learned */
  learnedAt: z.string().datetime(),
  /** Which iteration this came from */
  iterationNumber: z.number().int().positive(),
  /** Sub-phase this learning applies to */
  appliesTo: DesignerSubPhaseSchema.optional(),
});
export type IterationLearning = z.infer<typeof IterationLearningSchema>;

/**
 * Record of changes made in an iteration.
 */
export const IterationChangeSchema = z.object({
  /** Change ID */
  id: z.string(),
  /** What was changed */
  description: z.string(),
  /** Before value/state (if applicable) */
  before: z.string().optional(),
  /** After value/state (if applicable) */
  after: z.string().optional(),
  /** Reason for the change */
  reason: z.string(),
  /** Scope of change */
  scope: z.enum(['global', 'page', 'section', 'component']),
  /** Page ID if page-scoped */
  pageId: z.string().optional(),
  /** Section ID if section-scoped */
  sectionId: z.string().optional(),
});
export type IterationChange = z.infer<typeof IterationChangeSchema>;

/**
 * Feedback provided during an iteration.
 */
export const IterationFeedbackSchema = z.object({
  /** Feedback ID */
  id: z.string(),
  /** Feedback content */
  content: z.string(),
  /** Feedback type */
  type: z.enum(['positive', 'negative', 'suggestion', 'question', 'approval', 'rejection']),
  /** Feedback priority */
  priority: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  /** Target of feedback */
  target: z.object({
    scope: z.enum(['global', 'sitemap', 'page', 'section', 'component']),
    pageId: z.string().optional(),
    sectionId: z.string().optional(),
    componentId: z.string().optional(),
    coordinates: z.object({
      x: z.number(),
      y: z.number(),
    }).optional(),
  }).optional(),
  /** When feedback was provided */
  providedAt: z.string().datetime(),
  /** Whether feedback has been addressed */
  addressed: z.boolean().default(false),
  /** How feedback was addressed */
  resolution: z.string().optional(),
});
export type IterationFeedback = z.infer<typeof IterationFeedbackSchema>;

/**
 * A single design iteration record.
 */
export const DesignIterationSchema = z.object({
  /** Iteration number (1-indexed) */
  number: z.number().int().positive(),
  /** Sub-phase this iteration is for */
  subPhase: DesignerSubPhaseSchema,
  /** Version identifier */
  versionId: z.string(),
  /** Status of this iteration */
  status: z.enum(['draft', 'feedback', 'approved', 'superseded']),
  /** Feedback received during this iteration */
  feedback: z.array(IterationFeedbackSchema),
  /** Changes made in this iteration */
  changes: z.array(IterationChangeSchema),
  /** Learnings extracted from this iteration */
  learnings: z.array(IterationLearningSchema),
  /** When iteration started */
  startedAt: z.string().datetime(),
  /** When iteration completed */
  completedAt: z.string().datetime().optional(),
  /** Path to iteration artifacts */
  artifactsPath: z.string().optional(),
});
export type DesignIteration = z.infer<typeof DesignIterationSchema>;

/**
 * Accumulated learnings across all iterations for the Designer phase.
 */
export const IterativeLearningStateSchema = z.object({
  /** Learnings from sitemap iterations */
  sitemapLearnings: z.array(IterationLearningSchema),
  /** Learnings from global design iterations */
  globalLearnings: z.array(IterationLearningSchema),
  /** Learnings per page (keyed by page ID) */
  pageSpecificLearnings: z.record(z.string(), z.array(IterationLearningSchema)),
  /** Cross-cutting learnings that apply everywhere */
  universalLearnings: z.array(IterationLearningSchema),
  /** Total iterations completed */
  totalIterations: z.number().int().nonnegative().default(0),
  /** Last updated timestamp */
  lastUpdatedAt: z.string().datetime(),
});
export type IterativeLearningState = z.infer<typeof IterativeLearningStateSchema>;

// =============================================================================
// Phase State Tracking
// =============================================================================

/**
 * State of a single sub-phase.
 */
export const SubPhaseStateSchema = z.object({
  /** Sub-phase identifier */
  subPhase: z.string(),
  /** Current status */
  status: PhaseStatusSchema,
  /** When sub-phase started */
  startedAt: z.string().datetime().optional(),
  /** When sub-phase completed */
  completedAt: z.string().datetime().optional(),
  /** Duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Progress percentage (0-100) */
  progress: z.number().min(0).max(100).default(0),
  /** Current activity description */
  currentActivity: z.string().optional(),
  /** Items processed / total items */
  itemProgress: z.object({
    current: z.number().int().nonnegative(),
    total: z.number().int().nonnegative(),
  }).optional(),
  /** Output artifact paths */
  artifacts: z.array(z.string()).optional(),
  /** Iteration state (Designer sub-phases only) */
  iterations: z.array(DesignIterationSchema).optional(),
  /** Current iteration number */
  currentIteration: z.number().int().positive().optional(),
});
export type SubPhaseState = z.infer<typeof SubPhaseStateSchema>;

/**
 * State of a main phase.
 */
export const PhaseStateSchema = z.object({
  /** Phase identifier */
  phase: WorkflowPhaseSchema,
  /** Current status */
  status: PhaseStatusSchema,
  /** When phase started */
  startedAt: z.string().datetime().optional(),
  /** When phase completed */
  completedAt: z.string().datetime().optional(),
  /** Duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** Error message if failed */
  error: z.string().optional(),
  /** Progress percentage (0-100) */
  progress: z.number().min(0).max(100).default(0),
  /** Sub-phase states */
  subPhases: z.record(z.string(), SubPhaseStateSchema),
  /** Approval gate state (if applicable) */
  approvalGate: ApprovalGateStateSchema.optional(),
});
export type PhaseState = z.infer<typeof PhaseStateSchema>;

// =============================================================================
// Complete Workflow State
// =============================================================================

/**
 * Complete workflow state for a run.
 */
export const WorkflowStateSchema = z.object({
  /** Run ID */
  runId: z.string(),
  /** Current active phase */
  currentPhase: WorkflowPhaseSchema,
  /** Current active sub-phase */
  currentSubPhase: z.string().optional(),
  /** Overall workflow status */
  status: PhaseStatusSchema,
  /** When workflow started */
  startedAt: z.string().datetime(),
  /** When workflow completed */
  completedAt: z.string().datetime().optional(),
  /** Total duration in milliseconds */
  durationMs: z.number().int().nonnegative().optional(),
  /** State of each phase */
  phases: z.record(WorkflowPhaseSchema, PhaseStateSchema),
  /** Approval gate states */
  approvalGates: z.record(ApprovalGateSchema, ApprovalGateStateSchema),
  /** User input configuration */
  userInputConfig: UserInputConfigSchema,
  /** Iterative learning state (populated during Designer phase) */
  iterativeLearning: IterativeLearningStateSchema.optional(),
  /** Last updated timestamp */
  lastUpdatedAt: z.string().datetime(),
});
export type WorkflowState = z.infer<typeof WorkflowStateSchema>;

// =============================================================================
// Phase Dependencies
// =============================================================================

/**
 * Dependency configuration for phases.
 */
export interface PhaseDependency {
  /** Phase that has dependencies */
  phase: WorkflowPhase;
  /** Phases that must complete before this phase can start */
  dependsOn: WorkflowPhase[];
  /** Whether dependencies can run in parallel with this phase */
  canRunParallel?: WorkflowPhase[];
  /** Approval gate required before this phase */
  requiresApproval?: ApprovalGate;
}

/**
 * Phase dependency map.
 */
export const PHASE_DEPENDENCIES: PhaseDependency[] = [
  {
    phase: 'setup',
    dependsOn: [],
  },
  {
    phase: 'discovery',
    dependsOn: ['setup'],
  },
  {
    phase: 'quality',
    dependsOn: ['discovery'],
  },
  {
    phase: 'analysis',
    dependsOn: ['discovery', 'quality'],
  },
  {
    phase: 'preliminary-recommendations',
    dependsOn: ['analysis'],
  },
  {
    phase: 'research',
    dependsOn: ['discovery'], // Can start after discovery, doesn't need preliminary
    canRunParallel: ['quality', 'analysis', 'preliminary-recommendations'],
  },
  {
    phase: 'enhanced-recommendations',
    dependsOn: ['preliminary-recommendations', 'research'],
  },
  {
    phase: 'designer',
    dependsOn: ['enhanced-recommendations'],
    requiresApproval: 'after-enhanced-recommendations',
  },
  {
    phase: 'wrap-up',
    dependsOn: ['designer'],
    requiresApproval: 'after-designer',
  },
];

/**
 * Get dependencies for a phase.
 */
export function getPhaseDependencies(phase: WorkflowPhase): PhaseDependency | undefined {
  return PHASE_DEPENDENCIES.find(d => d.phase === phase);
}

/**
 * Check if a phase can start given current workflow state.
 */
export function canPhaseStart(phase: WorkflowPhase, state: WorkflowState): boolean {
  const deps = getPhaseDependencies(phase);
  if (!deps) return true;

  // Check all dependencies are completed
  for (const dep of deps.dependsOn) {
    const depState = state.phases[dep];
    if (!depState || depState.status !== 'completed') {
      return false;
    }
  }

  // Check approval gate if required
  if (deps.requiresApproval) {
    const gateState = state.approvalGates[deps.requiresApproval];
    if (!gateState || (gateState.status !== 'approved' && gateState.status !== 'bypassed')) {
      return false;
    }
  }

  return true;
}

// =============================================================================
// Workflow Settings
// =============================================================================

/**
 * Complete workflow configuration settings.
 */
export const WorkflowSettingsSchema = z.object({
  /** Research phase user input modes */
  researchMode: UserInputConfigSchema,

  /** Approval gates configuration */
  approvalGates: z.object({
    afterEnhancedRecommendations: z.boolean().default(true),
    afterSitemap: z.boolean().default(true),
    afterDesigner: z.boolean().default(true),
  }),

  /** Iterative learning settings */
  iterativeLearning: z.object({
    enabled: z.boolean().default(true),
    maxIterationsPerSubPhase: z.number().int().min(1).max(20).default(10),
    autoExtractLearnings: z.boolean().default(true),
    persistLearningsAcrossRuns: z.boolean().default(false),
  }),

  /** Phases to skip */
  skipPhases: z.array(WorkflowPhaseSchema).optional(),

  /** Sub-phases to skip */
  skipSubPhases: z.array(z.string()).optional(),

  /** Parallel execution settings */
  parallelExecution: z.object({
    maxConcurrentSubPhases: z.number().int().min(1).max(10).default(3),
    maxConcurrentPages: z.number().int().min(1).max(20).default(5),
  }),
});
export type WorkflowSettings = z.infer<typeof WorkflowSettingsSchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create initial workflow state for a new run.
 */
export function createWorkflowState(
  runId: string,
  settings?: Partial<WorkflowSettings>
): WorkflowState {
  const now = new Date().toISOString();

  const defaultSettings = WorkflowSettingsSchema.parse(settings || {});

  // Initialize all phase states
  const phases: Record<WorkflowPhase, PhaseState> = {
    'setup': createPhaseState('setup'),
    'discovery': createPhaseState('discovery'),
    'quality': createPhaseState('quality'),
    'analysis': createPhaseState('analysis'),
    'preliminary-recommendations': createPhaseState('preliminary-recommendations'),
    'research': createPhaseState('research'),
    'enhanced-recommendations': createPhaseState('enhanced-recommendations'),
    'designer': createPhaseState('designer'),
    'wrap-up': createPhaseState('wrap-up'),
  };

  // Initialize approval gates
  const approvalGates: Record<ApprovalGate, ApprovalGateState> = {
    'after-enhanced-recommendations': {
      gate: 'after-enhanced-recommendations',
      status: defaultSettings.approvalGates.afterEnhancedRecommendations ? 'not-reached' : 'bypassed',
      revisitCount: 0,
    },
    'after-sitemap': {
      gate: 'after-sitemap',
      status: defaultSettings.approvalGates.afterSitemap ? 'not-reached' : 'bypassed',
      revisitCount: 0,
    },
    'after-designer': {
      gate: 'after-designer',
      status: defaultSettings.approvalGates.afterDesigner ? 'not-reached' : 'bypassed',
      revisitCount: 0,
    },
  };

  return {
    runId,
    currentPhase: 'setup',
    status: 'not-started',
    startedAt: now,
    phases,
    approvalGates,
    userInputConfig: defaultSettings.researchMode,
    lastUpdatedAt: now,
  };
}

/**
 * Create initial phase state.
 */
export function createPhaseState(phase: WorkflowPhase): PhaseState {
  return {
    phase,
    status: 'not-started',
    progress: 0,
    subPhases: {},
  };
}

/**
 * Create initial sub-phase state.
 */
export function createSubPhaseState(subPhase: string): SubPhaseState {
  return {
    subPhase,
    status: 'not-started',
    progress: 0,
  };
}

/**
 * Create initial iterative learning state.
 */
export function createIterativeLearningState(): IterativeLearningState {
  return {
    sitemapLearnings: [],
    globalLearnings: [],
    pageSpecificLearnings: {},
    universalLearnings: [],
    totalIterations: 0,
    lastUpdatedAt: new Date().toISOString(),
  };
}

/**
 * Create a new design iteration.
 */
export function createDesignIteration(
  number: number,
  subPhase: DesignerSubPhase,
  versionId: string
): DesignIteration {
  return {
    number,
    subPhase,
    versionId,
    status: 'draft',
    feedback: [],
    changes: [],
    learnings: [],
    startedAt: new Date().toISOString(),
  };
}

// =============================================================================
// Type Guards
// =============================================================================

/**
 * Check if a sub-phase belongs to the Designer phase.
 */
export function isDesignerSubPhase(subPhase: string): subPhase is DesignerSubPhase {
  return ['sitemap', 'global', 'by-page', 'review'].includes(subPhase);
}

/**
 * Check if a phase is iterative.
 */
export function isIterativePhase(phase: WorkflowPhase): boolean {
  return phase === 'designer';
}

/**
 * Check if a sub-phase supports iterations.
 */
export function supportsIterations(subPhase: string): boolean {
  return ['sitemap', 'global', 'by-page'].includes(subPhase);
}

// =============================================================================
// Display Helpers
// =============================================================================

/**
 * Human-readable phase names.
 */
export const PHASE_DISPLAY_NAMES: Record<WorkflowPhase, string> = {
  'setup': 'Setup',
  'discovery': 'Discovery',
  'quality': 'Quality',
  'analysis': 'Analysis',
  'preliminary-recommendations': 'Preliminary Recommendations',
  'research': 'Research',
  'enhanced-recommendations': 'Enhanced Recommendations',
  'designer': 'Designer',
  'wrap-up': 'Wrap-up',
};

/**
 * Phase descriptions.
 */
export const PHASE_DESCRIPTIONS: Record<WorkflowPhase, string> = {
  'setup': 'Configure project settings, brand guidelines, and goals',
  'discovery': 'Crawl site links and capture screenshots',
  'quality': 'Run functional, accessibility, and performance checks',
  'analysis': 'Analyze design, copy, and UX across all pages',
  'preliminary-recommendations': 'Generate initial issues and recommendations',
  'research': 'Discover design inspiration and analyze competitors',
  'enhanced-recommendations': 'Create research-informed recommendations',
  'designer': 'Interactive design generation with iterative refinement',
  'wrap-up': 'Generate reports, export assets, and create implementation prompts',
};
