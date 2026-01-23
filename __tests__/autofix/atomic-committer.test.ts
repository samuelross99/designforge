/**
 * Tests for DesignForge Atomic Committer
 */

import { describe, it, expect, vi } from 'vitest';
import {
  generateCommitMessage,
  generateCommitMessageFromTask,
  generateAddCommands,
  generateCommitCommand,
  generateResetCommand,
  generateStatusCommand,
  generateDiffCommand,
  AtomicCommitter,
  createDryRunCommitter,
  createCommitter,
  generateIssueCommitMessage,
  CommitMessageConfigSchema,
  GitCommandSchema,
  CommitPlanSchema,
  CommitResultSchema,
} from '../../lib/autofix/atomic-committer';
import { createAutoFixTask, createChangeSet, createFileChange } from '../../lib/types/autofix';

describe('CommitMessageConfig Schema', () => {
  it('should validate with all required fields', () => {
    const config = {
      category: 'accessibility',
      title: 'Fix missing alt text',
      stableId: 'a11y-img-001',
    };

    const result = CommitMessageConfigSchema.safeParse(config);
    expect(result.success).toBe(true);
  });

  it('should apply defaults', () => {
    const config = {
      category: 'accessibility',
      title: 'Fix missing alt text',
      stableId: 'a11y-img-001',
    };

    const parsed = CommitMessageConfigSchema.parse(config);
    expect(parsed.coAuthor).toBe('Claude <noreply@anthropic.com>');
    expect(parsed.includeFileList).toBe(true);
    expect(parsed.maxTitleLength).toBe(72);
    expect(parsed.files).toEqual([]);
  });
});

describe('generateCommitMessage', () => {
  it('should generate a commit message with category, title, and stableId', () => {
    const message = generateCommitMessage({
      category: 'accessibility',
      title: 'Add missing alt text to images',
      stableId: 'a11y-img-001',
      files: [],
      coAuthor: 'Claude <noreply@anthropic.com>',
      includeFileList: true,
      maxTitleLength: 72,
    });

    expect(message).toContain('fix(accessibility): Add missing alt text to images');
    expect(message).toContain('Issue: a11y-img-001');
    expect(message).toContain('Co-Authored-By: Claude <noreply@anthropic.com>');
  });

  it('should include file list when enabled', () => {
    const message = generateCommitMessage({
      category: 'style',
      title: 'Fix color contrast',
      stableId: 'contrast-001',
      files: ['src/components/Button.tsx', 'src/styles/globals.css'],
      coAuthor: 'Claude <noreply@anthropic.com>',
      includeFileList: true,
      maxTitleLength: 72,
    });

    expect(message).toContain('Files changed:');
    expect(message).toContain('- src/components/Button.tsx');
    expect(message).toContain('- src/styles/globals.css');
  });

  it('should exclude file list when disabled', () => {
    const message = generateCommitMessage({
      category: 'style',
      title: 'Fix color contrast',
      stableId: 'contrast-001',
      files: ['src/components/Button.tsx'],
      coAuthor: 'Claude <noreply@anthropic.com>',
      includeFileList: false,
      maxTitleLength: 72,
    });

    expect(message).not.toContain('Files changed:');
  });

  it('should include description when provided', () => {
    const message = generateCommitMessage({
      category: 'accessibility',
      title: 'Fix focus states',
      stableId: 'a11y-focus-001',
      description: 'Added visible focus indicators for keyboard navigation.',
      files: [],
      coAuthor: 'Claude <noreply@anthropic.com>',
      includeFileList: true,
      maxTitleLength: 72,
    });

    expect(message).toContain('Added visible focus indicators for keyboard navigation.');
  });

  it('should truncate long titles', () => {
    const message = generateCommitMessage({
      category: 'accessibility',
      title: 'This is a very long title that exceeds the maximum allowed length for commit messages',
      stableId: 'a11y-001',
      files: [],
      coAuthor: 'Claude <noreply@anthropic.com>',
      includeFileList: true,
      maxTitleLength: 72,
    });

    const firstLine = message.split('\n')[0];
    expect(firstLine.length).toBeLessThanOrEqual(72);
    expect(firstLine).toContain('...');
  });
});

describe('generateCommitMessageFromTask', () => {
  it('should generate message from task with change set', () => {
    const task = createAutoFixTask('task-1', 'a11y-img-001');
    task.changeSet = createChangeSet('cs-1', {
      changes: [
        createFileChange('src/components/Image.tsx', 'modify'),
        createFileChange('src/components/Gallery.tsx', 'modify'),
      ],
    });

    const message = generateCommitMessageFromTask(task, 'accessibility', 'Add alt text');

    expect(message).toContain('fix(accessibility): Add alt text');
    expect(message).toContain('Issue: a11y-img-001');
    expect(message).toContain('src/components/Image.tsx');
    expect(message).toContain('src/components/Gallery.tsx');
  });

  it('should handle task without change set', () => {
    const task = createAutoFixTask('task-2', 'perf-001');

    const message = generateCommitMessageFromTask(task, 'performance', 'Optimize bundle');

    expect(message).toContain('fix(performance): Optimize bundle');
    expect(message).toContain('Issue: perf-001');
    expect(message).not.toContain('Files changed:');
  });
});

describe('Git Command Generation', () => {
  describe('generateAddCommands', () => {
    it('should generate add command for files', () => {
      const commands = generateAddCommands(['src/a.ts', 'src/b.ts']);

      expect(commands.length).toBe(1);
      expect(commands[0].type).toBe('add');
      expect(commands[0].args).toContain('add');
      expect(commands[0].args).toContain('src/a.ts');
      expect(commands[0].args).toContain('src/b.ts');
    });

    it('should return empty array for no files', () => {
      const commands = generateAddCommands([]);
      expect(commands.length).toBe(0);
    });

    it('should batch large file lists', () => {
      const files = Array.from({ length: 100 }, (_, i) => `src/file${i}.ts`);
      const commands = generateAddCommands(files);

      expect(commands.length).toBe(2); // 100 files / 50 batch size = 2 batches
    });
  });

  describe('generateCommitCommand', () => {
    it('should generate commit command', () => {
      const cmd = generateCommitCommand('fix(a11y): Add alt text\n\nIssue: a11y-001');

      expect(cmd.type).toBe('commit');
      expect(cmd.args).toContain('commit');
      expect(cmd.args).toContain('-m');
    });
  });

  describe('generateResetCommand', () => {
    it('should generate reset command for specific files', () => {
      const cmd = generateResetCommand(['src/a.ts', 'src/b.ts']);

      expect(cmd.type).toBe('reset');
      expect(cmd.args).toContain('reset');
      expect(cmd.args).toContain('HEAD');
      expect(cmd.args).toContain('src/a.ts');
    });

    it('should generate reset command for all staged files', () => {
      const cmd = generateResetCommand();

      expect(cmd.type).toBe('reset');
      expect(cmd.args).toEqual(['reset', 'HEAD']);
    });
  });

  describe('generateStatusCommand', () => {
    it('should generate status command', () => {
      const cmd = generateStatusCommand();

      expect(cmd.type).toBe('status');
      expect(cmd.args).toContain('status');
      expect(cmd.args).toContain('--short');
    });
  });

  describe('generateDiffCommand', () => {
    it('should generate staged diff command', () => {
      const cmd = generateDiffCommand(true);

      expect(cmd.type).toBe('diff');
      expect(cmd.args).toContain('diff');
      expect(cmd.args).toContain('--cached');
    });

    it('should generate unstaged diff command', () => {
      const cmd = generateDiffCommand(false);

      expect(cmd.type).toBe('diff');
      expect(cmd.args).toContain('diff');
      expect(cmd.args).not.toContain('--cached');
    });
  });
});

describe('AtomicCommitter', () => {
  describe('createPlan', () => {
    it('should create a commit plan from task', () => {
      const committer = createDryRunCommitter();
      const task = createAutoFixTask('task-1', 'a11y-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const plan = committer.createPlan(task, 'accessibility', 'Fix focus states');

      expect(plan.taskId).toBe('task-1');
      expect(plan.issueStableId).toBe('a11y-001');
      expect(plan.dryRun).toBe(true);
      expect(plan.filesToStage).toEqual(['src/Button.tsx']);
      expect(plan.commands.length).toBeGreaterThan(0);
      expect(plan.commitMessage).toContain('fix(accessibility)');
    });
  });

  describe('createPlanFromChangeSet', () => {
    it('should create a commit plan from change set', () => {
      const committer = createDryRunCommitter();
      const changeSet = createChangeSet('cs-1', {
        changes: [
          createFileChange('src/a.ts', 'modify'),
          createFileChange('src/b.ts', 'modify'),
        ],
      });

      const plan = committer.createPlanFromChangeSet(
        changeSet,
        'style',
        'Fix spacing',
        'style-spacing-001'
      );

      expect(plan.taskId).toBe('cs-1');
      expect(plan.issueStableId).toBe('style-spacing-001');
      expect(plan.filesToStage).toHaveLength(2);
    });
  });

  describe('printPlan', () => {
    it('should print a human-readable plan', () => {
      const committer = createDryRunCommitter();
      const task = createAutoFixTask('task-1', 'a11y-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const plan = committer.createPlan(task, 'accessibility', 'Fix focus');
      const output = committer.printPlan(plan);

      expect(output).toContain('COMMIT PLAN');
      expect(output).toContain('DRY RUN');
      expect(output).toContain('Task ID: task-1');
      expect(output).toContain('Issue:   a11y-001');
      expect(output).toContain('FILES TO STAGE');
      expect(output).toContain('src/Button.tsx');
      expect(output).toContain('GIT COMMANDS');
      expect(output).toContain('COMMIT MESSAGE');
    });
  });

  describe('execute', () => {
    it('should execute in dry-run mode without calling git', async () => {
      const mockExecutor = vi.fn().mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });
      const mockLogger = vi.fn();

      const committer = new AtomicCommitter({
        dryRun: true,
        gitExecutor: mockExecutor,
        logger: mockLogger,
      });

      const task = createAutoFixTask('task-1', 'a11y-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const plan = committer.createPlan(task, 'accessibility', 'Fix focus');
      const result = await committer.execute(plan);

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(mockExecutor).not.toHaveBeenCalled();
      expect(mockLogger).toHaveBeenCalled();
    });

    it('should return executed commands in result', async () => {
      const committer = createDryRunCommitter();
      const task = createAutoFixTask('task-1', 'a11y-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const plan = committer.createPlan(task, 'accessibility', 'Fix focus');
      const result = await committer.execute(plan);

      expect(result.executedCommands.length).toBe(plan.commands.length);
    });
  });

  describe('commitTask', () => {
    it('should create plan and execute for a task', async () => {
      const committer = createDryRunCommitter();
      const task = createAutoFixTask('task-1', 'a11y-001');
      task.changeSet = createChangeSet('cs-1', {
        changes: [createFileChange('src/Button.tsx', 'modify')],
      });

      const result = await committer.commitTask(task, 'accessibility', 'Fix focus');

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
    });
  });

  describe('isDryRun', () => {
    it('should return true for dry-run committer', () => {
      const committer = createDryRunCommitter();
      expect(committer.isDryRun()).toBe(true);
    });

    it('should return false for actual committer', () => {
      const committer = createCommitter();
      expect(committer.isDryRun()).toBe(false);
    });
  });
});

describe('Factory Functions', () => {
  describe('createDryRunCommitter', () => {
    it('should create a committer in dry-run mode', () => {
      const committer = createDryRunCommitter();
      expect(committer.isDryRun()).toBe(true);
    });
  });

  describe('createCommitter', () => {
    it('should create a committer not in dry-run mode', () => {
      const committer = createCommitter();
      expect(committer.isDryRun()).toBe(false);
    });
  });

  describe('generateIssueCommitMessage', () => {
    it('should generate a commit message for an issue', () => {
      const message = generateIssueCommitMessage(
        'contrast',
        'Improve text contrast',
        'contrast-text-001',
        ['src/styles.css']
      );

      expect(message).toContain('fix(contrast): Improve text contrast');
      expect(message).toContain('Issue: contrast-text-001');
      expect(message).toContain('src/styles.css');
    });
  });
});

describe('Acceptance Criteria', () => {
  it('should print intended git commands in dry-run mode without mutating repo', async () => {
    // Story acceptance criteria:
    // "In dry-run mode, committer prints the intended git commands without mutating repo."

    const capturedOutput: string[] = [];
    const mockLogger = (message: string) => capturedOutput.push(message);
    const mockExecutor = vi.fn().mockResolvedValue({ stdout: '', stderr: '', exitCode: 0 });

    const committer = new AtomicCommitter({
      dryRun: true,
      gitExecutor: mockExecutor,
      logger: mockLogger,
    });

    const task = createAutoFixTask('fix-task', 'a11y-contrast-001');
    task.changeSet = createChangeSet('change-1', {
      changes: [
        createFileChange('src/components/Card.tsx', 'modify', { linesAdded: 5 }),
        createFileChange('src/styles/theme.css', 'modify', { linesAdded: 3 }),
      ],
    });

    const result = await committer.commitTask(task, 'accessibility', 'Fix contrast ratio');

    // Should succeed
    expect(result.success).toBe(true);
    expect(result.dryRun).toBe(true);

    // Should NOT have called git executor (no mutation)
    expect(mockExecutor).not.toHaveBeenCalled();

    // Should have logged the plan
    expect(capturedOutput.length).toBeGreaterThan(0);
    const output = capturedOutput.join('\n');

    // Should contain the git commands
    expect(output).toContain('GIT COMMANDS');
    expect(output).toContain('git add');
    expect(output).toContain('git commit');
    expect(output).toContain('git status');

    // Should show the files
    expect(output).toContain('src/components/Card.tsx');
    expect(output).toContain('src/styles/theme.css');

    // Should show the commit message
    expect(output).toContain('fix(accessibility): Fix contrast ratio');
    expect(output).toContain('Issue: a11y-contrast-001');
  });

  it('should include category, title, and stableId in commit message', () => {
    const message = generateIssueCommitMessage(
      'accessibility',
      'Add ARIA labels',
      'a11y-aria-001'
    );

    // Category should be in the subject line
    expect(message).toMatch(/^fix\(accessibility\)/);

    // Title should be in the subject line
    expect(message).toContain('Add ARIA labels');

    // StableId should be in the body
    expect(message).toContain('Issue: a11y-aria-001');
  });
});
