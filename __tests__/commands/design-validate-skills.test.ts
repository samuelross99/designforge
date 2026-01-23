/**
 * Tests for DesignForge Validate Skills Command
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'fs/promises';
import * as path from 'path';
import { runValidateSkills } from '../../lib/commands/design-validate-skills';

// Use temp directory for test fixtures
const TEST_DIR = path.join(process.cwd(), 'designforge/__tests__/commands/.test-fixtures');

describe('design-validate-skills', () => {
  beforeAll(async () => {
    // Create test fixture directories
    await fs.mkdir(path.join(TEST_DIR, 'skills'), { recursive: true });
    await fs.mkdir(path.join(TEST_DIR, 'prompts'), { recursive: true });
  });

  afterAll(async () => {
    // Clean up test fixtures
    try {
      await fs.rm(TEST_DIR, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('runValidateSkills', () => {
    it('returns success when no files to validate', async () => {
      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
      });

      expect(result.success).toBe(true);
      expect(result.filesValidated).toBe(0);
      expect(result.errorCount).toBe(0);
    });

    it('validates skill files with required sections', async () => {
      // Create a valid skill file
      const validSkill = `# Skill: Test Skill

A test skill description.

## When to Use

Use this when testing.

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| url | string | Yes | Target URL |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| result | object | The result |

## Step-by-Step Procedure

1. First step
2. Second step
`;

      await fs.writeFile(path.join(TEST_DIR, 'skills/valid-skill.md'), validSkill);

      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
      });

      expect(result.success).toBe(true);
      expect(result.skills.length).toBe(1);
      expect(result.skills[0].valid).toBe(true);
      expect(result.skills[0].issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    });

    it('reports errors for missing required sections in skill', async () => {
      const invalidSkill = `# Skill: Invalid Skill

Missing all required sections.
`;

      await fs.writeFile(path.join(TEST_DIR, 'skills/invalid-skill.md'), invalidSkill);

      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
      });

      // Find the invalid skill result
      const invalidResult = result.skills.find((s) => s.file.includes('invalid-skill'));
      expect(invalidResult).toBeDefined();
      expect(invalidResult!.valid).toBe(false);
      expect(invalidResult!.issues.filter((i) => i.severity === 'error').length).toBeGreaterThan(0);

      // Should have errors for missing sections
      const errorMessages = invalidResult!.issues.filter((i) => i.severity === 'error').map((i) => i.message);
      expect(errorMessages.some((m) => m.includes('When to Use'))).toBe(true);
      expect(errorMessages.some((m) => m.includes('Inputs'))).toBe(true);
      expect(errorMessages.some((m) => m.includes('Outputs'))).toBe(true);
    });

    it('validates prompt templates with required metadata', async () => {
      const validPrompt = `# Test Prompt Template

## Metadata
- **ID**: test-v1
- **Role**: Testing
- **Version**: 1.0.0
- **Output Schema**: TestOutputSchema

## Variables
- \`{{url}}\` (required): Target URL

---

## Prompt

You are a test agent.

## Instructions

1. Do something

## Output Requirements

\`\`\`json
{
  "result": "string"
}
\`\`\`

## Tool Restrictions

Read-only tools.
`;

      await fs.writeFile(path.join(TEST_DIR, 'prompts/valid-prompt.md'), validPrompt);

      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
      });

      const promptResult = result.prompts.find((p) => p.file.includes('valid-prompt'));
      expect(promptResult).toBeDefined();
      expect(promptResult!.valid).toBe(true);
      expect(promptResult!.issues.filter((i) => i.severity === 'error')).toHaveLength(0);
    });

    it('reports errors for missing metadata in prompt', async () => {
      const invalidPrompt = `# Invalid Prompt

## Prompt

Missing metadata.
`;

      await fs.writeFile(path.join(TEST_DIR, 'prompts/invalid-prompt.md'), invalidPrompt);

      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
      });

      const promptResult = result.prompts.find((p) => p.file.includes('invalid-prompt'));
      expect(promptResult).toBeDefined();
      expect(promptResult!.valid).toBe(false);

      // Should have errors for missing metadata
      const errorMessages = promptResult!.issues.filter((i) => i.severity === 'error').map((i) => i.message);
      expect(errorMessages.some((m) => m.includes('ID'))).toBe(true);
      expect(errorMessages.some((m) => m.includes('Role'))).toBe(true);
    });

    it('reports warnings for missing tables in skill inputs', async () => {
      const skillWithoutTable = `# Skill: No Table Skill

## When to Use

Testing.

## Inputs

Just some text without a table.

## Outputs

Also no table here.

## Step-by-Step Procedure

No numbered steps here.
`;

      await fs.writeFile(path.join(TEST_DIR, 'skills/no-table-skill.md'), skillWithoutTable);

      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
        includeWarnings: true,
      });

      const skillResult = result.skills.find((s) => s.file.includes('no-table-skill'));
      expect(skillResult).toBeDefined();
      // Should pass (no errors) but have warnings
      expect(skillResult!.valid).toBe(true);
      expect(skillResult!.issues.filter((i) => i.severity === 'warning').length).toBeGreaterThan(0);
    });

    it('calculates correct totals', async () => {
      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
        includeWarnings: true,
      });

      expect(result.filesValidated).toBe(result.skills.length + result.prompts.length);
      expect(result.totalIssues).toBe(result.errorCount + result.warningCount);
    });

    it('errors-only mode excludes warnings from totalIssues', async () => {
      const result = await runValidateSkills({
        projectRoot: TEST_DIR,
        skillsDir: 'skills',
        promptsDir: 'prompts',
        includeWarnings: false,
      });

      expect(result.totalIssues).toBe(result.errorCount);
    });
  });

  describe('validateSkills on real project', () => {
    it('validates existing skill files without crashing', async () => {
      const result = await runValidateSkills({
        projectRoot: process.cwd(),
        skillsDir: 'designforge/skills',
        promptsDir: 'designforge/lib/agents/prompts',
      });

      // Should complete without throwing
      expect(result.filesValidated).toBeGreaterThan(0);
      expect(typeof result.errorCount).toBe('number');
      expect(typeof result.warningCount).toBe('number');
    });

    it('finds skill files in the project', async () => {
      const result = await runValidateSkills({
        projectRoot: process.cwd(),
        skillsDir: 'designforge/skills',
        promptsDir: 'designforge/lib/agents/prompts',
      });

      // Should find existing skill files
      expect(result.skills.length).toBeGreaterThan(0);
    });

    it('finds prompt templates in the project', async () => {
      const result = await runValidateSkills({
        projectRoot: process.cwd(),
        skillsDir: 'designforge/skills',
        promptsDir: 'designforge/lib/agents/prompts',
      });

      // Should find the prompt templates we created
      expect(result.prompts.length).toBeGreaterThan(0);
    });
  });
});
