/**
 * DesignForge Orchestration Module
 *
 * Provides tools for orchestrating Claude Code executions,
 * schema validation/repair, and checkpoint management.
 *
 * @module designforge/lib/orchestration
 */

// Claude CLI runner
export {
  ClaudeRunner,
  createClaudeRunner,
  defaultRunner,
  runClaude,
  hasJsonOutput,
  isTimeout,
  isRetriable,
  type ClaudeRunnerConfig,
  type ClaudeRunOptions,
  type ClaudeRunResult,
  type PermissionMode,
} from './claude-runner';

// Schema validation and repair
export {
  SchemaRepairer,
  createSchemaRepairer,
  validateAndRepair,
  generateRepairPrompt,
  repairJsonSyntax,
  type SchemaRepairConfig,
  type ValidationAttempt,
  type RepairContext,
  type RepairFunction,
} from './schema-repair';

// Checkpoint management
export {
  CheckpointManager,
  createCheckpointManager,
  createCheckpoint,
  restoreCheckpoint,
  cleanupCheckpoint,
  type CheckpointStrategy,
  type CheckpointConfig,
  type CheckpointMetadata,
  type CheckpointResult,
} from './checkpoint-manager';

// Agent configuration and tool allowlists
export {
  getAgentConfig,
  getAgentRoles,
  getAgentAllowlist,
  getAgentPromptPrefix,
  isToolAllowed,
  hasWritePermission,
  generateToolInstructions,
  verifyToolCompliance,
  getAgentPrompt,
  AgentRoleSchema,
  type AgentRole,
  type PermissionLevel,
  type AgentConfig,
  type AgentAllowlist,
  type ToolConfig,
} from './agent-config';

// Parallel orchestration
export {
  ParallelOrchestrator,
  createParallelOrchestrator,
  runParallel,
  createTask,
  createCaptureTasks,
  createCheckerTasks,
  createDiffTasks,
  compareSortKeys,
  createSortKey,
  DEFAULT_ORCHESTRATOR_CONFIG,
  type TaskStatus,
  type SortKey,
  type ParallelTask,
  type TaskResult,
  type ParallelOrchestratorConfig,
  type OrchestratorResult,
} from './parallel-orchestrator';

// Designer orchestration (Phase 7 - Iterative Design Loop)
export {
  DesignerOrchestrator,
  createDesignerOrchestrator,
  runDesignerProcess,
  type DesignerSubPhase,
  type IterationStatus,
  type DesignFeedback,
  type DesignerOrchestratorInput,
  type DesignerOrchestratorOptions,
  type IterationResult,
  type DesignerOrchestratorResult,
  type DesignerOrchestratorEvents,
} from './designer-orchestrator.js';

// Workflow orchestration (9-Phase Architecture)
export {
  WorkflowOrchestrator,
  createWorkflowOrchestrator,
  runWorkflow,
  type PhaseExecutor,
  type PhaseExecutionContext,
  type WorkflowOrchestratorInput,
  type WorkflowOrchestratorOptions,
  type WorkflowOrchestratorResult,
  type WorkflowOrchestratorEvents,
} from './workflow-orchestrator.js';

// Skill loader for agent prompt injection
export {
  SkillLoader,
  createSkillLoader,
  defaultSkillLoader,
  getSkillContext,
  injectSkills,
  DEFAULT_SKILL_LOADER_CONFIG,
} from './skill-loader';
