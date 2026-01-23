/**
 * DesignForge Agent Configuration Tests
 */

import { describe, it, expect } from 'vitest';
import {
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
} from '../../lib/orchestration/agent-config';

describe('AgentRoleSchema', () => {
  it('validates valid roles', () => {
    expect(AgentRoleSchema.parse('VisionCritique')).toBe('VisionCritique');
    expect(AgentRoleSchema.parse('Synthesis')).toBe('Synthesis');
    expect(AgentRoleSchema.parse('Planning')).toBe('Planning');
    expect(AgentRoleSchema.parse('AutoFix')).toBe('AutoFix');
    expect(AgentRoleSchema.parse('Capture')).toBe('Capture');
    expect(AgentRoleSchema.parse('Diff')).toBe('Diff');
    expect(AgentRoleSchema.parse('Report')).toBe('Report');
  });

  it('rejects invalid roles', () => {
    expect(() => AgentRoleSchema.parse('InvalidRole')).toThrow();
    expect(() => AgentRoleSchema.parse('')).toThrow();
    expect(() => AgentRoleSchema.parse(123)).toThrow();
  });
});

describe('getAgentConfig()', () => {
  it('returns config for VisionCritique', () => {
    const config = getAgentConfig('VisionCritique');

    expect(config.role).toBe('VisionCritique');
    expect(config.permissionLevel).toBe('read-only');
    expect(config.description).toContain('screenshots');
    expect(config.promptPrefix).toBeTruthy();
  });

  it('returns config for AutoFix', () => {
    const config = getAgentConfig('AutoFix');

    expect(config.role).toBe('AutoFix');
    expect(config.permissionLevel).toBe('write');
    expect(config.allowedTools.some((t) => t.name === 'Edit')).toBe(true);
  });

  it('returns config for all roles', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      const config = getAgentConfig(role);
      expect(config.role).toBe(role);
      expect(config.description).toBeTruthy();
      expect(config.promptPrefix).toBeTruthy();
      expect(config.allowedTools.length).toBeGreaterThan(0);
    }
  });
});

describe('getAgentRoles()', () => {
  it('returns all available roles', () => {
    const roles = getAgentRoles();

    expect(roles).toContain('VisionCritique');
    expect(roles).toContain('Synthesis');
    expect(roles).toContain('Planning');
    expect(roles).toContain('AutoFix');
    expect(roles).toContain('Capture');
    expect(roles).toContain('Diff');
    expect(roles).toContain('Report');
    expect(roles).toHaveLength(7);
  });
});

describe('getAgentAllowlist()', () => {
  it('returns allowlist for VisionCritique', () => {
    const allowlist = getAgentAllowlist('VisionCritique');

    expect(allowlist.allowWrite).toBe(false);
    expect(allowlist.tools.some((t) => t.name === 'Read')).toBe(true);
    expect(allowlist.denied).toContain('Edit');
    expect(allowlist.denied).toContain('Write');
    expect(allowlist.denied).toContain('Bash');
  });

  it('returns allowlist for AutoFix with write permission', () => {
    const allowlist = getAgentAllowlist('AutoFix');

    expect(allowlist.allowWrite).toBe(true);
    expect(allowlist.tools.some((t) => t.name === 'Edit')).toBe(true);
    expect(allowlist.tools.some((t) => t.name === 'Write')).toBe(true);
    expect(allowlist.denied).toContain('Bash');
  });

  it('returns allowlist for Planning with web tools', () => {
    const allowlist = getAgentAllowlist('Planning');

    expect(allowlist.tools.some((t) => t.name === 'WebFetch')).toBe(true);
    expect(allowlist.tools.some((t) => t.name === 'WebSearch')).toBe(true);
    expect(allowlist.allowWrite).toBe(false);
  });
});

describe('getAgentPromptPrefix()', () => {
  it('returns prompt prefix for each role', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      const prefix = getAgentPromptPrefix(role);

      // Prefix should be non-empty and contain key phrases
      expect(prefix.length).toBeGreaterThan(50);
      expect(prefix).toContain('may use');
      expect(prefix).toContain('may NOT use');
      // Should mention being an agent
      expect(prefix.toLowerCase()).toContain('agent');
    }
  });

  it('VisionCritique prefix emphasizes read-only', () => {
    const prefix = getAgentPromptPrefix('VisionCritique');

    expect(prefix).toContain('READ-ONLY');
    expect(prefix).toContain('may NOT use');
    expect(prefix).toContain('Edit');
  });

  it('AutoFix prefix allows writes but not shell', () => {
    const prefix = getAgentPromptPrefix('AutoFix');

    expect(prefix).toContain('WRITE');
    expect(prefix).toContain('may NOT use');
    expect(prefix).toContain('Bash');
    expect(prefix).toContain('Edit');
  });
});

describe('isToolAllowed()', () => {
  it('Read tool is allowed for all roles', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      expect(isToolAllowed(role, 'Read')).toBe(true);
    }
  });

  it('Edit tool is denied for read-only roles', () => {
    expect(isToolAllowed('VisionCritique', 'Edit')).toBe(false);
    expect(isToolAllowed('Synthesis', 'Edit')).toBe(false);
    expect(isToolAllowed('Planning', 'Edit')).toBe(false);
    expect(isToolAllowed('Capture', 'Edit')).toBe(false);
    expect(isToolAllowed('Diff', 'Edit')).toBe(false);
  });

  it('Edit tool is allowed for write roles', () => {
    expect(isToolAllowed('AutoFix', 'Edit')).toBe(true);
    expect(isToolAllowed('Report', 'Edit')).toBe(true);
  });

  it('Bash is denied for all roles', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      expect(isToolAllowed(role, 'Bash')).toBe(false);
    }
  });

  it('WebFetch is allowed for Planning and Capture', () => {
    expect(isToolAllowed('Planning', 'WebFetch')).toBe(true);
    expect(isToolAllowed('Capture', 'WebFetch')).toBe(true);
    expect(isToolAllowed('VisionCritique', 'WebFetch')).toBe(false);
  });

  it('Task tool is allowed for orchestration roles', () => {
    expect(isToolAllowed('Synthesis', 'Task')).toBe(true);
    expect(isToolAllowed('Planning', 'Task')).toBe(true);
    expect(isToolAllowed('VisionCritique', 'Task')).toBe(false);
  });
});

describe('hasWritePermission()', () => {
  it('returns true for write roles', () => {
    expect(hasWritePermission('AutoFix')).toBe(true);
    expect(hasWritePermission('Report')).toBe(true);
  });

  it('returns false for read-only roles', () => {
    expect(hasWritePermission('VisionCritique')).toBe(false);
    expect(hasWritePermission('Synthesis')).toBe(false);
    expect(hasWritePermission('Planning')).toBe(false);
    expect(hasWritePermission('Capture')).toBe(false);
    expect(hasWritePermission('Diff')).toBe(false);
  });
});

describe('generateToolInstructions()', () => {
  it('generates instructions for VisionCritique', () => {
    const instructions = generateToolInstructions('VisionCritique');

    expect(instructions).toContain('Tool Usage Rules');
    expect(instructions).toContain('VisionCritique');
    expect(instructions).toContain('read-only');
    expect(instructions).toContain('Allowed Tools');
    expect(instructions).toContain('Denied Tools');
    expect(instructions).toContain('Read');
    expect(instructions).toContain('Edit');
  });

  it('generates instructions for AutoFix', () => {
    const instructions = generateToolInstructions('AutoFix');

    expect(instructions).toContain('write');
    expect(instructions).toContain('Edit');
    expect(instructions).toContain('Bash');
  });

  it('includes permission level reminder', () => {
    const instructions = generateToolInstructions('Planning');

    expect(instructions).toContain('Respect your permission level');
  });
});

describe('verifyToolCompliance()', () => {
  it('returns compliant for clean output', () => {
    const output = `
      I analyzed the codebase using Read and Glob tools.
      Found several issues in the component files.
    `;

    const result = verifyToolCompliance('VisionCritique', output);

    expect(result.compliant).toBe(true);
    expect(result.violations).toHaveLength(0);
  });

  it('detects Edit tool violation', () => {
    const output = `
      I used the Edit tool to fix the issue in Button.tsx.
    `;

    const result = verifyToolCompliance('VisionCritique', output);

    expect(result.compliant).toBe(false);
    expect(result.violations).toContain('Edit');
  });

  it('detects Bash tool violation', () => {
    const output = `
      <Bash>npm run build</Bash>
    `;

    const result = verifyToolCompliance('VisionCritique', output);

    expect(result.compliant).toBe(false);
    expect(result.violations).toContain('Bash');
  });

  it('detects multiple violations', () => {
    const output = `
      I used Edit to fix the file and then ran Bash to test.
    `;

    const result = verifyToolCompliance('VisionCritique', output);

    expect(result.compliant).toBe(false);
    expect(result.violations).toContain('Edit');
    expect(result.violations).toContain('Bash');
  });

  it('AutoFix allows Edit but not Bash', () => {
    const editOutput = 'Used Edit tool to fix the issue.';
    const bashOutput = 'Ran Bash to execute command.';

    const editResult = verifyToolCompliance('AutoFix', editOutput);
    const bashResult = verifyToolCompliance('AutoFix', bashOutput);

    expect(editResult.compliant).toBe(true); // Edit is allowed for AutoFix
    expect(bashResult.compliant).toBe(false); // Bash is denied for AutoFix
  });

  it('deduplicates violations', () => {
    const output = `
      Edit Edit Edit Edit
      invoke Edit tool
      tool Edit used
    `;

    const result = verifyToolCompliance('VisionCritique', output);

    expect(result.violations).toHaveLength(1);
    expect(result.violations[0]).toBe('Edit');
  });
});

describe('getAgentPrompt()', () => {
  it('combines prefix, instructions, and task', () => {
    const prompt = getAgentPrompt('VisionCritique', 'Analyze this screenshot');

    expect(prompt).toContain('Vision Critique agent');
    expect(prompt).toContain('Tool Usage Rules');
    expect(prompt).toContain('Your Task');
    expect(prompt).toContain('Analyze this screenshot');
  });

  it('includes denied tools for each role', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      const prompt = getAgentPrompt(role, 'Test task');

      expect(prompt).toContain('Denied Tools');
    }
  });

  it('AutoFix prompt includes shell warning', () => {
    const prompt = getAgentPrompt('AutoFix', 'Fix the bug');

    expect(prompt).toContain('shell');
    expect(prompt).toContain('NOT use');
    expect(prompt).toContain('Bash');
  });
});

describe('Agent Role Integration', () => {
  it('claude-runner can use agent config for role-based prompting', () => {
    // This test demonstrates how claude-runner would use agent-config

    const role: AgentRole = 'VisionCritique';
    const task = 'Analyze the homepage screenshot for accessibility issues';

    // Get the full prompt for the role
    const prompt = getAgentPrompt(role, task);

    // Verify it has all necessary components
    expect(prompt).toContain('Vision Critique');
    expect(prompt).toContain('READ-ONLY');
    expect(prompt).toContain('Allowed Tools');
    expect(prompt).toContain('Denied Tools');
    expect(prompt).toContain(task);

    // Get allowlist for additional verification
    const allowlist = getAgentAllowlist(role);
    expect(allowlist.allowWrite).toBe(false);

    // Verify tool permissions
    expect(isToolAllowed(role, 'Read')).toBe(true);
    expect(isToolAllowed(role, 'Edit')).toBe(false);
  });

  it('all roles have consistent configuration', () => {
    const roles = getAgentRoles();

    for (const role of roles) {
      const config = getAgentConfig(role);
      const allowlist = getAgentAllowlist(role);
      const prefix = getAgentPromptPrefix(role);
      const instructions = generateToolInstructions(role);

      // Config consistency
      expect(config.role).toBe(role);
      expect(config.allowedTools.length).toBeGreaterThan(0);
      expect(config.deniedTools.length).toBeGreaterThan(0);

      // Allowlist matches config
      expect(allowlist.tools.length).toBe(config.allowedTools.length);
      expect(allowlist.denied.length).toBe(config.deniedTools.length);

      // Permission consistency
      if (config.permissionLevel === 'write') {
        expect(allowlist.allowWrite).toBe(true);
      } else {
        expect(allowlist.allowWrite).toBe(false);
      }

      // Prefix and instructions are non-empty
      expect(prefix.length).toBeGreaterThan(50);
      expect(instructions.length).toBeGreaterThan(100);
    }
  });
});
