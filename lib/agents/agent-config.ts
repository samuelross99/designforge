/**
 * DesignForge Agent Configuration
 *
 * Re-exports agent configuration from orchestration module and adds
 * model selection policy constants.
 *
 * ## Model Selection Policy
 *
 * DesignForge enforces a strict model selection policy:
 *
 * - **Claude-only for analysis**: All analysis, critique, synthesis, planning,
 *   and autofix tasks use Claude exclusively. This ensures consistent behavior
 *   and leverages Claude's strengths in code understanding and structured output.
 *
 * - **Gemini for asset generation only**: Gemini may only be used for generating
 *   image/video assets when explicitly requested by a site plan instruction.
 *   Gemini is NEVER used for analysis, critique, or code-related tasks.
 *
 * ## Supported Gemini Models (Asset Generation)
 *
 * ### Image Generation
 * - **Nano Banana** (`gemini-2.5-flash-image`): Fast, cost-efficient image generation
 * - **Nano Banana Pro** (`gemini-3-pro-image-preview`): Professional 4K images,
 *   identity consistency, 14 reference images, search grounding
 *
 * ### Video Generation
 * - **Veo 3.1** (`veo-3.1-generate-preview`): High-quality video with native audio,
 *   4K support, 8-second duration, up to 3 reference images
 * - **Veo 3.1 Fast** (`veo-3.1-fast-generate-preview`): Speed-optimized video,
 *   1080p max, 8-second duration
 *
 * See `lib/asset-generation/model-constants.ts` for full specifications.
 *
 * This policy is enforced through:
 * 1. Agent role configurations that specify tool allowlists
 * 2. Orchestration layer that routes tasks to appropriate models
 * 3. Validation that rejects Gemini-based analysis configurations
 *
 * @module designforge/lib/agents/agent-config
 */

// Re-export all types and functions from orchestration
export {
  // Types
  type AgentRole,
  type PermissionLevel,
  type ToolConfig,
  type AgentAllowlist,
  type AgentConfig,
  AgentRoleSchema,

  // Functions
  getAgentConfig,
  getAgentRoles,
  getAgentAllowlist,
  getAgentPromptPrefix,
  isToolAllowed,
  hasWritePermission,
  generateToolInstructions,
  verifyToolCompliance,
  getAgentPrompt,
} from '../orchestration/agent-config';

// =============================================================================
// Model Selection Policy
// =============================================================================

/**
 * Available AI models for DesignForge tasks.
 */
export type AIModel = 'claude' | 'gemini';

/**
 * Model selection policy type.
 */
export type ModelPolicy = 'claude-only' | 'gemini-asset-generation-only';

/**
 * Model policy for analysis tasks (critique, synthesis, planning, autofix).
 * Claude is the ONLY model used for analysis.
 */
export const ANALYSIS_MODEL_POLICY: ModelPolicy = 'claude-only';

/**
 * Model policy for asset generation tasks (images, videos).
 * Gemini may be used for asset generation ONLY when explicitly requested.
 */
export const ASSET_GENERATION_MODEL_POLICY: ModelPolicy = 'gemini-asset-generation-only';

/**
 * Default model for all DesignForge tasks.
 */
export const DEFAULT_MODEL: AIModel = 'claude';

/**
 * Model allowed for asset generation (images/videos).
 */
export const ASSET_GENERATION_MODEL: AIModel = 'gemini';

/**
 * Agent roles that use Claude exclusively.
 * These roles NEVER use Gemini.
 */
export const CLAUDE_ONLY_ROLES: readonly string[] = [
  'VisionCritique',
  'Synthesis',
  'Planning',
  'AutoFix',
  'Capture',
  'Diff',
  'Report',
] as const;

/**
 * Task categories that require Claude.
 */
export const CLAUDE_ONLY_TASK_CATEGORIES: readonly string[] = [
  'analysis',
  'critique',
  'synthesis',
  'planning',
  'autofix',
  'verification',
  'report-generation',
  'code-correlation',
  'diff-analysis',
] as const;

/**
 * Task categories that may use Gemini (asset generation only).
 */
export const GEMINI_ALLOWED_TASK_CATEGORIES: readonly string[] = [
  'image-generation',
  'video-generation',
] as const;

// =============================================================================
// Model Policy Validation
// =============================================================================

/**
 * Check if a model is allowed for a given task category.
 *
 * @param model - The AI model to check
 * @param taskCategory - The category of task
 * @returns true if the model is allowed for the task category
 */
export function isModelAllowedForTask(model: AIModel, taskCategory: string): boolean {
  if (model === 'claude') {
    // Claude is allowed for all tasks
    return true;
  }

  if (model === 'gemini') {
    // Gemini is ONLY allowed for asset generation
    return GEMINI_ALLOWED_TASK_CATEGORIES.includes(taskCategory);
  }

  return false;
}

/**
 * Get the required model for a task category.
 *
 * @param taskCategory - The category of task
 * @returns The model to use for this task category
 */
export function getModelForTaskCategory(taskCategory: string): AIModel {
  if (GEMINI_ALLOWED_TASK_CATEGORIES.includes(taskCategory)) {
    return 'gemini';
  }
  return 'claude';
}

/**
 * Validate that an agent configuration complies with model policy.
 *
 * @param agentRole - The agent role to validate
 * @param model - The model being used
 * @returns Validation result with compliance status and reason
 */
export function validateModelPolicy(
  agentRole: string,
  model: AIModel
): { compliant: boolean; reason: string } {
  // All agent roles must use Claude
  if (CLAUDE_ONLY_ROLES.includes(agentRole)) {
    if (model !== 'claude') {
      return {
        compliant: false,
        reason: `Agent role '${agentRole}' requires Claude. Gemini is not allowed for analysis tasks.`,
      };
    }
    return {
      compliant: true,
      reason: `Agent role '${agentRole}' correctly using Claude.`,
    };
  }

  // Unknown role - default to requiring Claude
  if (model !== 'claude') {
    return {
      compliant: false,
      reason: `Unknown agent role '${agentRole}' must use Claude by default.`,
    };
  }

  return {
    compliant: true,
    reason: `Agent role '${agentRole}' using Claude as default.`,
  };
}

// =============================================================================
// Documentation Constants
// =============================================================================

/**
 * Model policy documentation for inclusion in prompts.
 */
export const MODEL_POLICY_DOCUMENTATION = `
## Model Selection Policy

DesignForge uses a strict model selection policy:

### Claude (Analysis & Code Tasks)
- All analysis, critique, and synthesis tasks
- All planning and implementation tasks
- All autofix and verification tasks
- All code-related operations

### Gemini (Asset Generation Only)
Asset generation uses specific Gemini models when explicitly requested in site plans:

#### Image Generation
- **Nano Banana Pro** (\`gemini-3-pro-image-preview\`): Default for high-quality images
  - 4K resolution, identity consistency, 14 reference images
  - Use for: hero images, product shots, OG images
- **Nano Banana** (\`gemini-2.5-flash-image\`): For fast, cost-efficient images
  - 2K max resolution, 3 reference images
  - Use for: icons, placeholders, rapid iteration

#### Video Generation
- **Veo 3.1** (\`veo-3.1-generate-preview\`): Default for high-quality video
  - 4K, native audio, 8-second duration
  - Use for: hero videos, demos, promotional content
- **Veo 3.1 Fast** (\`veo-3.1-fast-generate-preview\`): Speed-optimized video
  - 1080p max, faster generation
  - Use for: backgrounds, quick previews

**IMPORTANT**: Gemini is NEVER used for analysis, critique, or code tasks.

This policy ensures consistent, high-quality analysis using Claude's
superior code understanding while leveraging Gemini's specialized
image/video generation capabilities when needed.
`;
