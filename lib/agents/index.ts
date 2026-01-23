/**
 * DesignForge Agents Module
 *
 * This module provides agent configuration, model selection policy,
 * and typed input/output contracts for DesignForge's AI-powered
 * analysis and automation features.
 *
 * ## Usage
 *
 * ```typescript
 * import {
 *   // Agent configuration
 *   getAgentConfig,
 *   getAgentRoles,
 *   isToolAllowed,
 *
 *   // Model policy
 *   DEFAULT_MODEL,
 *   isModelAllowedForTask,
 *   validateModelPolicy,
 *
 *   // Agent types
 *   VisionCritiqueInputSchema,
 *   VisionCritiqueOutputSchema,
 *   SynthesisInputSchema,
 *   validateVisionCritiqueOutput,
 * } from 'designforge/lib/agents';
 * ```
 *
 * @module designforge/lib/agents
 */

// Export everything from agent-config
export * from './agent-config';

// Export all agent types
export * from './types';

// Export page review agent (Phase 1 of multi-phase review)
export * from './page-review-agent';

// Export site context synthesis agent (Phase 2 of multi-phase review)
export * from './site-context-agent';

// Export page optimization agent (Phase 3 of multi-phase review)
export * from './page-optimization-agent';

// Export enhanced critique agent (Phase 4 of multi-phase review)
export * from './enhanced-critique-agent';

// =============================================================================
// Copywriting Analysis Track (Phase 1C - 4C)
// =============================================================================

// Export page copy agent (Phase 1C of copy analysis track)
export * from './page-copy-agent';

// Export site messaging synthesis agent (Phase 2C of copy analysis track)
export * from './site-messaging-agent';

// Export copy recommendations agent (Phase 3C of copy analysis track)
export * from './copy-recommendations-agent';

// Export copywriting proposal agent (Phase 4C of copy analysis track)
export * from './copywriting-proposal-agent';

// =============================================================================
// Smart Inspiration Discovery System
// =============================================================================

// Export page type classifier agent
export * from './page-type-classifier';

// Export smart inspiration orchestrator
export * from './smart-inspiration-orchestrator';

// =============================================================================
// Competitor Analysis System
// =============================================================================

// Export competitor discovery agent
export * from './competitor-discovery-agent';

// Export competitor crawler orchestrator
export * from './competitor-crawler-orchestrator';

// =============================================================================
// New Phase 3 Agents (Analysis)
// =============================================================================

// Export UX flow agent (Phase 3.3 - per-page UX flow analysis)
export * from './ux-flow-agent';

// =============================================================================
// Quality & Consistency Agents
// =============================================================================

// Export brand consistency agent (cross-page brand adherence)
// TEMPORARILY DISABLED due to webpack duplicate export bug
// export * from './brand-consistency-agent';

// Export SEO agent (search engine optimization analysis)
export * from './seo-agent';

// =============================================================================
// Wrap-up Phase Agents
// =============================================================================

// Export developer handoff agent (Phase 8.2.2 - code specs generation)
export * from './developer-handoff-agent';

// =============================================================================
// Page Designer Agent
// =============================================================================

// Export page design agent (Phase 7 - page design generation)
export * from './page-design-agent';
