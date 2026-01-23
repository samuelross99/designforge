/**
 * DesignForge Agent Configuration
 *
 * Defines agent roles and their tool allowlists.
 * Enforces read-only vs write permissions per agent type.
 *
 * @module designforge/lib/orchestration/agent-config
 */

import { z } from 'zod';

// =============================================================================
// Types
// =============================================================================

/**
 * Agent roles in the DesignForge system.
 */
export type AgentRole =
  | 'VisionCritique'
  | 'Synthesis'
  | 'Planning'
  | 'AutoFix'
  | 'Capture'
  | 'Diff'
  | 'Report'
  // New Phase 3 agents
  | 'UXFlow'
  | 'BrandConsistency'
  | 'SEO'
  // Wrap-up phase agents
  | 'DeveloperHandoff'
  // Designer phase agents
  | 'PageDesigner';

/**
 * Schema for agent role validation.
 */
export const AgentRoleSchema = z.enum([
  'VisionCritique',
  'Synthesis',
  'Planning',
  'AutoFix',
  'Capture',
  'Diff',
  'Report',
  // New Phase 3 agents
  'UXFlow',
  'BrandConsistency',
  'SEO',
  // Wrap-up phase agents
  'DeveloperHandoff',
  // Designer phase agents
  'PageDesigner',
]);

/**
 * Permission level for an agent.
 */
export type PermissionLevel = 'read-only' | 'write' | 'execute';

/**
 * Tool configuration for agent allowlists.
 */
export interface ToolConfig {
  /** Tool name/identifier */
  name: string;
  /** Tool category */
  category: 'file' | 'shell' | 'web' | 'orchestration';
  /** Whether tool requires user approval */
  requiresApproval: boolean;
}

/**
 * Agent tool allowlist returned by getAgentAllowlist.
 */
export interface AgentAllowlist {
  /** Whether agent can write files */
  allowWrite: boolean;
  /** Allowed tools */
  tools: ToolConfig[];
  /** Denied tool names */
  denied: string[];
}

/**
 * Agent configuration.
 */
export interface AgentConfig {
  /** Role identifier */
  role: AgentRole;
  /** Human-readable description */
  description: string;
  /** Permission level */
  permissionLevel: PermissionLevel;
  /** Allowed tools for this agent */
  allowedTools: ToolConfig[];
  /** Tools explicitly denied */
  deniedTools: string[];
  /** System prompt prefix for role enforcement */
  promptPrefix: string;
}

// =============================================================================
// Tool Definitions
// =============================================================================

/**
 * Read-only tools (safe for all agents).
 */
const READ_ONLY_TOOLS: ToolConfig[] = [
  { name: 'Read', category: 'file', requiresApproval: false },
  { name: 'Glob', category: 'file', requiresApproval: false },
  { name: 'Grep', category: 'file', requiresApproval: false },
  { name: 'LS', category: 'file', requiresApproval: false },
  { name: 'NotebookRead', category: 'file', requiresApproval: false },
];

/**
 * Write tools (only for AutoFix role).
 */
const WRITE_TOOLS: ToolConfig[] = [
  { name: 'Edit', category: 'file', requiresApproval: true },
  { name: 'Write', category: 'file', requiresApproval: true },
  { name: 'NotebookEdit', category: 'file', requiresApproval: true },
];

/**
 * Execute tools (only for specific roles).
 */
const EXECUTE_TOOLS: ToolConfig[] = [
  { name: 'Bash', category: 'shell', requiresApproval: true },
];

/**
 * Web tools (for research/capture).
 */
const WEB_TOOLS: ToolConfig[] = [
  { name: 'WebFetch', category: 'web', requiresApproval: false },
  { name: 'WebSearch', category: 'web', requiresApproval: false },
];

/**
 * Task/agent tools (for orchestration).
 */
const TASK_TOOLS: ToolConfig[] = [
  { name: 'Task', category: 'orchestration', requiresApproval: false },
];

// =============================================================================
// Agent Role Configurations
// =============================================================================

/**
 * Vision Critique agent - analyzes screenshots, read-only.
 */
const VISION_CRITIQUE_CONFIG: AgentConfig = {
  role: 'VisionCritique',
  description: 'Analyzes screenshots and UI for design issues. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Vision Critique agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to analyze screenshots and identify design issues.`,
};

/**
 * Synthesis agent - aggregates findings, read-only.
 */
const SYNTHESIS_CONFIG: AgentConfig = {
  role: 'Synthesis',
  description: 'Aggregates findings from multiple sources. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS, ...TASK_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Synthesis agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead, Task
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to aggregate and synthesize findings from multiple analysis sources.`,
};

/**
 * Planning agent - creates implementation plans, read-only.
 */
const PLANNING_CONFIG: AgentConfig = {
  role: 'Planning',
  description: 'Creates implementation plans. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS, ...WEB_TOOLS, ...TASK_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Planning agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead, WebFetch, WebSearch, Task
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to analyze the codebase and create implementation plans.`,
};

/**
 * AutoFix agent - can modify files to fix issues.
 */
const AUTOFIX_CONFIG: AgentConfig = {
  role: 'AutoFix',
  description: 'Automatically fixes identified issues. Write access.',
  permissionLevel: 'write',
  allowedTools: [...READ_ONLY_TOOLS, ...WRITE_TOOLS],
  deniedTools: ['Bash'], // No shell access even for AutoFix
  promptPrefix: `You are an AutoFix agent. You have WRITE access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead, Edit, Write, NotebookEdit
You may NOT use: Bash or shell commands.
Your role is to apply fixes to identified issues using programmatic file edits only.
IMPORTANT: Do NOT use shell commands (sed, awk, etc.) for file editing.`,
};

/**
 * Capture agent - takes screenshots, read-only.
 */
const CAPTURE_CONFIG: AgentConfig = {
  role: 'Capture',
  description: 'Captures screenshots of pages. Read-only with web access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS, ...WEB_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Capture agent. You have READ-ONLY access with web capabilities.
You may use: Read, Glob, Grep, LS, WebFetch, WebSearch
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to capture screenshots and gather visual data.`,
};

/**
 * Diff agent - compares baselines, read-only.
 */
const DIFF_CONFIG: AgentConfig = {
  role: 'Diff',
  description: 'Compares screenshots against baselines. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Diff agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to compare current screenshots against baseline images.`,
};

/**
 * Report agent - generates reports, write access for report files only.
 */
const REPORT_CONFIG: AgentConfig = {
  role: 'Report',
  description: 'Generates analysis reports. Limited write access.',
  permissionLevel: 'write',
  allowedTools: [...READ_ONLY_TOOLS, ...WRITE_TOOLS],
  deniedTools: ['Bash'],
  promptPrefix: `You are a Report agent. You have LIMITED WRITE access.
You may use: Read, Glob, Grep, LS, NotebookRead, Edit, Write
You may NOT use: Bash or shell commands.
Your role is to generate analysis reports. Only modify report files.`,
};

// =============================================================================
// Phase 3 Agent Configurations (Analysis)
// =============================================================================

/**
 * UX Flow agent - analyzes user journeys and conversion paths.
 */
const UX_FLOW_CONFIG: AgentConfig = {
  role: 'UXFlow',
  description: 'Analyzes UX flow, user journeys, and conversion paths. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a UX Flow agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to analyze screenshots for UX flow, user journeys, conversion paths,
CTA effectiveness, navigation structure, and friction points.`,
};

/**
 * Brand Consistency agent - analyzes cross-page brand adherence.
 */
const BRAND_CONSISTENCY_CONFIG: AgentConfig = {
  role: 'BrandConsistency',
  description: 'Analyzes brand consistency across pages. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are a Brand Consistency agent. You have READ-ONLY access to the codebase.
You may use: Read, Glob, Grep, LS, NotebookRead
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to analyze multiple page screenshots for brand consistency including
colors, typography, logo usage, component styles, and visual language coherence.`,
};

/**
 * SEO agent - analyzes search engine optimization factors.
 */
const SEO_CONFIG: AgentConfig = {
  role: 'SEO',
  description: 'Analyzes SEO factors from page screenshots. Read-only access.',
  permissionLevel: 'read-only',
  allowedTools: [...READ_ONLY_TOOLS, ...WEB_TOOLS],
  deniedTools: ['Edit', 'Write', 'Bash', 'NotebookEdit'],
  promptPrefix: `You are an SEO agent. You have READ-ONLY access with web capabilities.
You may use: Read, Glob, Grep, LS, NotebookRead, WebFetch, WebSearch
You may NOT use: Edit, Write, Bash, or any tool that modifies files.
Your role is to analyze screenshots for SEO factors including heading structure,
content optimization, meta tag effectiveness, internal linking, and mobile-friendliness.`,
};

// =============================================================================
// Wrap-up Phase Agent Configurations
// =============================================================================

/**
 * Developer Handoff agent - generates implementation specifications.
 */
const DEVELOPER_HANDOFF_CONFIG: AgentConfig = {
  role: 'DeveloperHandoff',
  description: 'Generates developer handoff specifications. Write access for spec files.',
  permissionLevel: 'write',
  allowedTools: [...READ_ONLY_TOOLS, ...WRITE_TOOLS],
  deniedTools: ['Bash'],
  promptPrefix: `You are a Developer Handoff agent. You have WRITE access for spec files.
You may use: Read, Glob, Grep, LS, NotebookRead, Edit, Write
You may NOT use: Bash or shell commands.
Your role is to generate comprehensive developer handoff specifications including
component specs, CSS/Tailwind classes, design tokens, and implementation tasks.`,
};

// =============================================================================
// Designer Phase Agent Configurations
// =============================================================================

/**
 * Page Designer agent - generates page designs.
 */
const PAGE_DESIGNER_CONFIG: AgentConfig = {
  role: 'PageDesigner',
  description: 'Generates comprehensive page designs. Write access for design files.',
  permissionLevel: 'write',
  allowedTools: [...READ_ONLY_TOOLS, ...WRITE_TOOLS, ...WEB_TOOLS],
  deniedTools: ['Bash'],
  promptPrefix: `You are a Page Designer agent. You have WRITE access for design files.
You may use: Read, Glob, Grep, LS, NotebookRead, Edit, Write, WebFetch, WebSearch
You may NOT use: Bash or shell commands.
Your role is to generate comprehensive page designs with layout, UI, UX, animations,
copy, image specifications, and video specifications based on analysis outputs.`,
};

// =============================================================================
// Agent Registry
// =============================================================================

/**
 * Registry of all agent configurations.
 */
const AGENT_CONFIGS: Record<AgentRole, AgentConfig> = {
  // Original agents
  VisionCritique: VISION_CRITIQUE_CONFIG,
  Synthesis: SYNTHESIS_CONFIG,
  Planning: PLANNING_CONFIG,
  AutoFix: AUTOFIX_CONFIG,
  Capture: CAPTURE_CONFIG,
  Diff: DIFF_CONFIG,
  Report: REPORT_CONFIG,
  // Phase 3 agents (Analysis)
  UXFlow: UX_FLOW_CONFIG,
  BrandConsistency: BRAND_CONSISTENCY_CONFIG,
  SEO: SEO_CONFIG,
  // Wrap-up phase agents
  DeveloperHandoff: DEVELOPER_HANDOFF_CONFIG,
  // Designer phase agents
  PageDesigner: PAGE_DESIGNER_CONFIG,
};

// =============================================================================
// Public API
// =============================================================================

/**
 * Get the configuration for an agent role.
 */
export function getAgentConfig(role: AgentRole): AgentConfig {
  return AGENT_CONFIGS[role];
}

/**
 * Get all available agent roles.
 */
export function getAgentRoles(): AgentRole[] {
  return Object.keys(AGENT_CONFIGS) as AgentRole[];
}

/**
 * Get the tool allowlist for an agent role.
 */
export function getAgentAllowlist(role: AgentRole): AgentAllowlist {
  const config = AGENT_CONFIGS[role];
  return {
    allowWrite: config.permissionLevel === 'write' || config.permissionLevel === 'execute',
    tools: [...config.allowedTools],
    denied: [...config.deniedTools],
  };
}

/**
 * Get the prompt prefix for an agent role.
 */
export function getAgentPromptPrefix(role: AgentRole): string {
  return AGENT_CONFIGS[role].promptPrefix;
}

/**
 * Check if a tool is allowed for an agent role.
 */
export function isToolAllowed(role: AgentRole, toolName: string): boolean {
  const config = AGENT_CONFIGS[role];

  // Check if explicitly denied
  if (config.deniedTools.includes(toolName)) {
    return false;
  }

  // Check if in allowed list
  return config.allowedTools.some((t) => t.name === toolName);
}

/**
 * Check if an agent has write permission.
 */
export function hasWritePermission(role: AgentRole): boolean {
  return AGENT_CONFIGS[role].permissionLevel === 'write';
}

/**
 * Generate tool usage instructions for a prompt.
 */
export function generateToolInstructions(role: AgentRole): string {
  const config = AGENT_CONFIGS[role];
  const allowedNames = config.allowedTools.map((t) => t.name).join(', ');
  const deniedNames = config.deniedTools.join(', ');

  return `## Tool Usage Rules

You are operating as a ${role} agent with ${config.permissionLevel} permissions.

### Allowed Tools
You may use the following tools: ${allowedNames}

### Denied Tools
You may NOT use the following tools: ${deniedNames}

### Important
- Respect your permission level (${config.permissionLevel})
- Only use tools from the allowed list
- Do not attempt to work around tool restrictions
- If you need a tool you don't have access to, note it in your response`;
}

/**
 * Verify that a run log doesn't contain disallowed tool invocations.
 * Best-effort verification - checks for tool names in output.
 */
export function verifyToolCompliance(
  role: AgentRole,
  runOutput: string
): { compliant: boolean; violations: string[] } {
  const config = AGENT_CONFIGS[role];
  const violations: string[] = [];

  for (const deniedTool of config.deniedTools) {
    // Check for common patterns that indicate tool usage
    const patterns = [
      new RegExp(`\\b${deniedTool}\\s*\\(`, 'i'),                // Edit( or Edit (
      new RegExp(`<${deniedTool}>`, 'i'),                        // <Edit>
      new RegExp(`\\bthe\\s+${deniedTool}\\s+tool\\b`, 'i'),     // the Edit tool
      new RegExp(`\\bused\\s+${deniedTool}\\b`, 'i'),            // used Edit
      new RegExp(`\\b${deniedTool}\\s+tool\\b`, 'i'),            // Edit tool
      new RegExp(`\\binvoke.*${deniedTool}\\b`, 'i'),            // invoke Edit
      new RegExp(`\\bran\\s+${deniedTool}\\b`, 'i'),             // ran Bash
    ];

    for (const pattern of patterns) {
      if (pattern.test(runOutput)) {
        violations.push(deniedTool);
        break;
      }
    }
  }

  return {
    compliant: violations.length === 0,
    violations: [...new Set(violations)], // Dedupe
  };
}

/**
 * Get prompt for role-based Claude invocation.
 */
export function getAgentPrompt(role: AgentRole, taskPrompt: string): string {
  const config = AGENT_CONFIGS[role];
  const toolInstructions = generateToolInstructions(role);

  return `${config.promptPrefix}

${toolInstructions}

---

## Your Task

${taskPrompt}`;
}

// =============================================================================
// Exports for Type Consumers
// =============================================================================

// All types are exported at their definitions above:
// - AgentRoleSchema (line 31)
// - ToolConfig (interface, line 49)
// - AgentAllowlist (interface, line 61)
// - AgentConfig (interface, line 73)
