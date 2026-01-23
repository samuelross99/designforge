/**
 * DesignForge Migration Module
 *
 * Export clones to standalone Next.js projects.
 *
 * @module designforge/lib/clone/migration
 */

// =============================================================================
// Project Scaffolder
// =============================================================================

export {
  ProjectScaffolder,
  createProjectScaffolder,
} from './project-scaffolder';

export type {
  ScaffoldConfig,
  ScaffoldResult,
} from './project-scaffolder';

// =============================================================================
// Migration Orchestrator
// =============================================================================

export {
  MigrationOrchestrator,
  createMigrationOrchestrator,
  migrateClone,
} from './migration-orchestrator';

export type {
  MigrationConfig,
  MigrationResult,
  MigrationEventType,
  MigrationEvent,
  MigrationEventHandler,
} from './migration-orchestrator';
