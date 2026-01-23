/**
 * DesignForge Agents Module Tests
 *
 * Tests for the agents module including model selection policy.
 */

import { describe, it, expect } from 'vitest';
import {
  // Re-exported from orchestration
  getAgentConfig,
  getAgentRoles,
  AgentRoleSchema,

  // Model policy exports
  ANALYSIS_MODEL_POLICY,
  ASSET_GENERATION_MODEL_POLICY,
  DEFAULT_MODEL,
  ASSET_GENERATION_MODEL,
  CLAUDE_ONLY_ROLES,
  CLAUDE_ONLY_TASK_CATEGORIES,
  GEMINI_ALLOWED_TASK_CATEGORIES,
  isModelAllowedForTask,
  getModelForTaskCategory,
  validateModelPolicy,
  MODEL_POLICY_DOCUMENTATION,
} from '../../lib/agents';

describe('Model Policy Constants', () => {
  it('defines correct analysis model policy', () => {
    expect(ANALYSIS_MODEL_POLICY).toBe('claude-only');
  });

  it('defines correct asset generation model policy', () => {
    expect(ASSET_GENERATION_MODEL_POLICY).toBe('gemini-asset-generation-only');
  });

  it('defaults to Claude model', () => {
    expect(DEFAULT_MODEL).toBe('claude');
  });

  it('uses Gemini only for asset generation', () => {
    expect(ASSET_GENERATION_MODEL).toBe('gemini');
  });
});

describe('CLAUDE_ONLY_ROLES', () => {
  it('includes all agent roles', () => {
    expect(CLAUDE_ONLY_ROLES).toContain('VisionCritique');
    expect(CLAUDE_ONLY_ROLES).toContain('Synthesis');
    expect(CLAUDE_ONLY_ROLES).toContain('Planning');
    expect(CLAUDE_ONLY_ROLES).toContain('AutoFix');
    expect(CLAUDE_ONLY_ROLES).toContain('Capture');
    expect(CLAUDE_ONLY_ROLES).toContain('Diff');
    expect(CLAUDE_ONLY_ROLES).toContain('Report');
  });

  it('matches all roles from getAgentRoles()', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      expect(CLAUDE_ONLY_ROLES).toContain(role);
    }
  });

  it('does not include any Gemini analysis roles', () => {
    // Verify that no role name suggests Gemini usage
    for (const role of CLAUDE_ONLY_ROLES) {
      expect(role.toLowerCase()).not.toContain('gemini');
    }
  });
});

describe('CLAUDE_ONLY_TASK_CATEGORIES', () => {
  it('includes all analysis-related categories', () => {
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('analysis');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('critique');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('synthesis');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('planning');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('autofix');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('verification');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('report-generation');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('code-correlation');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).toContain('diff-analysis');
  });

  it('does not include asset generation categories', () => {
    expect(CLAUDE_ONLY_TASK_CATEGORIES).not.toContain('image-generation');
    expect(CLAUDE_ONLY_TASK_CATEGORIES).not.toContain('video-generation');
  });
});

describe('GEMINI_ALLOWED_TASK_CATEGORIES', () => {
  it('only includes asset generation categories', () => {
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).toContain('image-generation');
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).toContain('video-generation');
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).toHaveLength(2);
  });

  it('does not include any analysis categories', () => {
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).not.toContain('analysis');
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).not.toContain('critique');
    expect(GEMINI_ALLOWED_TASK_CATEGORIES).not.toContain('planning');
  });
});

describe('isModelAllowedForTask()', () => {
  describe('Claude model', () => {
    it('is allowed for all task categories', () => {
      const allCategories = [...CLAUDE_ONLY_TASK_CATEGORIES, ...GEMINI_ALLOWED_TASK_CATEGORIES];

      for (const category of allCategories) {
        expect(isModelAllowedForTask('claude', category)).toBe(true);
      }
    });

    it('is allowed for analysis tasks', () => {
      expect(isModelAllowedForTask('claude', 'analysis')).toBe(true);
      expect(isModelAllowedForTask('claude', 'critique')).toBe(true);
      expect(isModelAllowedForTask('claude', 'synthesis')).toBe(true);
    });

    it('is allowed for asset generation tasks', () => {
      expect(isModelAllowedForTask('claude', 'image-generation')).toBe(true);
      expect(isModelAllowedForTask('claude', 'video-generation')).toBe(true);
    });
  });

  describe('Gemini model', () => {
    it('is NOT allowed for analysis tasks', () => {
      expect(isModelAllowedForTask('gemini', 'analysis')).toBe(false);
      expect(isModelAllowedForTask('gemini', 'critique')).toBe(false);
      expect(isModelAllowedForTask('gemini', 'synthesis')).toBe(false);
      expect(isModelAllowedForTask('gemini', 'planning')).toBe(false);
      expect(isModelAllowedForTask('gemini', 'autofix')).toBe(false);
    });

    it('is allowed for asset generation tasks', () => {
      expect(isModelAllowedForTask('gemini', 'image-generation')).toBe(true);
      expect(isModelAllowedForTask('gemini', 'video-generation')).toBe(true);
    });

    it('is NOT allowed for unknown task categories', () => {
      expect(isModelAllowedForTask('gemini', 'unknown-task')).toBe(false);
      expect(isModelAllowedForTask('gemini', '')).toBe(false);
    });
  });
});

describe('getModelForTaskCategory()', () => {
  it('returns Claude for analysis tasks', () => {
    expect(getModelForTaskCategory('analysis')).toBe('claude');
    expect(getModelForTaskCategory('critique')).toBe('claude');
    expect(getModelForTaskCategory('synthesis')).toBe('claude');
    expect(getModelForTaskCategory('planning')).toBe('claude');
    expect(getModelForTaskCategory('autofix')).toBe('claude');
    expect(getModelForTaskCategory('verification')).toBe('claude');
    expect(getModelForTaskCategory('report-generation')).toBe('claude');
  });

  it('returns Gemini for asset generation tasks', () => {
    expect(getModelForTaskCategory('image-generation')).toBe('gemini');
    expect(getModelForTaskCategory('video-generation')).toBe('gemini');
  });

  it('defaults to Claude for unknown categories', () => {
    expect(getModelForTaskCategory('unknown')).toBe('claude');
    expect(getModelForTaskCategory('')).toBe('claude');
  });
});

describe('validateModelPolicy()', () => {
  describe('Claude model', () => {
    it('is compliant for all agent roles', () => {
      const roles = getAgentRoles();

      for (const role of roles) {
        const result = validateModelPolicy(role, 'claude');
        expect(result.compliant).toBe(true);
        expect(result.reason).toContain('Claude');
      }
    });

    it('is compliant for unknown roles', () => {
      const result = validateModelPolicy('UnknownRole', 'claude');
      expect(result.compliant).toBe(true);
      expect(result.reason).toContain('default');
    });
  });

  describe('Gemini model', () => {
    it('is NOT compliant for any agent role', () => {
      const roles = getAgentRoles();

      for (const role of roles) {
        const result = validateModelPolicy(role, 'gemini');
        expect(result.compliant).toBe(false);
        expect(result.reason).toContain('not allowed');
      }
    });

    it('VisionCritique rejects Gemini', () => {
      const result = validateModelPolicy('VisionCritique', 'gemini');

      expect(result.compliant).toBe(false);
      expect(result.reason).toContain('VisionCritique');
      expect(result.reason).toContain('requires Claude');
    });

    it('AutoFix rejects Gemini', () => {
      const result = validateModelPolicy('AutoFix', 'gemini');

      expect(result.compliant).toBe(false);
      expect(result.reason).toContain('AutoFix');
      expect(result.reason).toContain('requires Claude');
    });

    it('is NOT compliant for unknown roles', () => {
      const result = validateModelPolicy('UnknownRole', 'gemini');
      expect(result.compliant).toBe(false);
      expect(result.reason).toContain('must use Claude');
    });
  });
});

describe('MODEL_POLICY_DOCUMENTATION', () => {
  it('documents Claude usage', () => {
    expect(MODEL_POLICY_DOCUMENTATION).toContain('Claude');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('analysis');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('critique');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('planning');
  });

  it('documents Gemini restrictions', () => {
    expect(MODEL_POLICY_DOCUMENTATION).toContain('Gemini');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('Asset Generation');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('NEVER');
  });

  it('explains the policy rationale', () => {
    expect(MODEL_POLICY_DOCUMENTATION).toContain('Model Selection Policy');
    expect(MODEL_POLICY_DOCUMENTATION).toContain('consistent');
  });
});

describe('Re-exported orchestration functions', () => {
  it('re-exports getAgentConfig', () => {
    const config = getAgentConfig('VisionCritique');
    expect(config.role).toBe('VisionCritique');
  });

  it('re-exports getAgentRoles', () => {
    const roles = getAgentRoles();
    expect(roles.length).toBeGreaterThan(0);
  });

  it('re-exports AgentRoleSchema', () => {
    expect(AgentRoleSchema.parse('VisionCritique')).toBe('VisionCritique');
  });
});

describe('Model Policy Integration', () => {
  it('all agent roles enforce Claude-only policy', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      // Verify role is in Claude-only list
      expect(CLAUDE_ONLY_ROLES).toContain(role);

      // Verify policy validation works
      const claudeResult = validateModelPolicy(role, 'claude');
      const geminiResult = validateModelPolicy(role, 'gemini');

      expect(claudeResult.compliant).toBe(true);
      expect(geminiResult.compliant).toBe(false);
    }
  });

  it('no agent role uses Gemini for analysis', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      const config = getAgentConfig(role);

      // Description should not mention Gemini
      expect(config.description.toLowerCase()).not.toContain('gemini');

      // Prompt prefix should not mention Gemini
      expect(config.promptPrefix.toLowerCase()).not.toContain('gemini');
    }
  });
});
