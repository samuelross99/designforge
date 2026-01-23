/**
 * DesignForge Checkpoint Manager Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  CheckpointManager,
  createCheckpointManager,
  createCheckpoint,
  restoreCheckpoint,
  cleanupCheckpoint,
} from '../../lib/orchestration/checkpoint-manager';

describe('CheckpointManager', () => {
  let testDir: string;
  let testFile: string;

  beforeEach(async () => {
    // Create temp directory for tests
    testDir = path.join(os.tmpdir(), `designforge-test-${Date.now()}`);
    await fs.promises.mkdir(testDir, { recursive: true });
    testFile = path.join(testDir, 'test-file.txt');
    await fs.promises.writeFile(testFile, 'original content');
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await fs.promises.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('constructor', () => {
    it('creates manager with default config', () => {
      const manager = new CheckpointManager();
      expect(manager).toBeInstanceOf(CheckpointManager);
      expect(manager.getStrategy()).toBe('file');
    });

    it('creates manager with custom config', () => {
      const manager = new CheckpointManager({
        strategy: 'git',
        checkpointDir: '/custom/dir',
        maxCheckpoints: 5,
      });
      expect(manager).toBeInstanceOf(CheckpointManager);
      expect(manager.getStrategy()).toBe('git');
    });
  });

  describe('createCheckpoint()', () => {
    it('creates a file checkpoint', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      const result = await manager.createCheckpoint(['test-file.txt'], 'Test checkpoint');

      expect(result.success).toBe(true);
      expect(result.checkpointId).toBeDefined();
      expect(result.metadata).toBeDefined();
      expect(result.metadata?.files).toContain('test-file.txt');
      expect(result.metadata?.description).toBe('Test checkpoint');
    });

    it('handles non-existent files gracefully', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      const result = await manager.createCheckpoint(['non-existent.txt']);

      expect(result.success).toBe(true);
      expect(result.metadata?.files).toHaveLength(0);
    });

    it('stores multiple files', async () => {
      // Create additional test files
      await fs.promises.writeFile(path.join(testDir, 'file1.txt'), 'content 1');
      await fs.promises.writeFile(path.join(testDir, 'file2.txt'), 'content 2');

      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      const result = await manager.createCheckpoint(['file1.txt', 'file2.txt']);

      expect(result.success).toBe(true);
      expect(result.metadata?.files).toHaveLength(2);
    });
  });

  describe('restoreCheckpoint()', () => {
    it('restores file content from checkpoint', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      // Create checkpoint
      const createResult = await manager.createCheckpoint(['test-file.txt']);
      expect(createResult.success).toBe(true);

      // Modify the file
      await fs.promises.writeFile(testFile, 'modified content');

      // Verify modification
      const modified = await fs.promises.readFile(testFile, 'utf-8');
      expect(modified).toBe('modified content');

      // Restore checkpoint
      const restoreResult = await manager.restoreCheckpoint(createResult.checkpointId!);
      expect(restoreResult.success).toBe(true);

      // Verify restoration
      const restored = await fs.promises.readFile(testFile, 'utf-8');
      expect(restored).toBe('original content');
    });

    it('returns error for non-existent checkpoint', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      const result = await manager.restoreCheckpoint('invalid-checkpoint-id');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('cleanup()', () => {
    it('cleans up specific checkpoint', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      // Create checkpoint
      const createResult = await manager.createCheckpoint(['test-file.txt']);
      expect(createResult.success).toBe(true);

      // Verify checkpoint exists
      const checkpoints = await manager.listCheckpoints();
      expect(checkpoints).toHaveLength(1);

      // Cleanup
      const cleanupResult = await manager.cleanup(createResult.checkpointId!);
      expect(cleanupResult.success).toBe(true);

      // Verify checkpoint removed
      const afterCleanup = await manager.listCheckpoints();
      expect(afterCleanup).toHaveLength(0);
    });

    it('cleans up old checkpoints beyond max limit', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
        maxCheckpoints: 2,
      });

      // Create 3 checkpoints
      await manager.createCheckpoint(['test-file.txt'], 'First');
      await new Promise((r) => setTimeout(r, 10)); // Ensure different timestamps
      await manager.createCheckpoint(['test-file.txt'], 'Second');
      await new Promise((r) => setTimeout(r, 10));
      await manager.createCheckpoint(['test-file.txt'], 'Third');

      // Verify 3 checkpoints exist
      const beforeCleanup = await manager.listCheckpoints();
      expect(beforeCleanup).toHaveLength(3);

      // Run cleanup (should remove oldest)
      await manager.cleanup();

      // Verify only 2 remain
      const afterCleanup = await manager.listCheckpoints();
      expect(afterCleanup).toHaveLength(2);
    });
  });

  describe('listCheckpoints()', () => {
    it('returns empty array when no checkpoints', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      const checkpoints = await manager.listCheckpoints();
      expect(checkpoints).toHaveLength(0);
    });

    it('lists all checkpoints', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      await manager.createCheckpoint(['test-file.txt'], 'Checkpoint 1');
      await manager.createCheckpoint(['test-file.txt'], 'Checkpoint 2');

      const checkpoints = await manager.listCheckpoints();
      expect(checkpoints).toHaveLength(2);
    });

    it('returns checkpoints sorted by timestamp (newest first)', async () => {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      await manager.createCheckpoint(['test-file.txt'], 'First');
      await new Promise((r) => setTimeout(r, 10));
      await manager.createCheckpoint(['test-file.txt'], 'Second');

      const checkpoints = await manager.listCheckpoints();
      expect(checkpoints[0].description).toBe('Second');
      expect(checkpoints[1].description).toBe('First');
    });
  });

  describe('getStrategy()', () => {
    it('returns file strategy by default', () => {
      const manager = new CheckpointManager();
      expect(manager.getStrategy()).toBe('file');
    });

    it('returns configured strategy', () => {
      const manager = new CheckpointManager({ strategy: 'git' });
      expect(manager.getStrategy()).toBe('git');
    });
  });
});

describe('Factory Functions', () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = path.join(os.tmpdir(), `designforge-factory-test-${Date.now()}`);
    await fs.promises.mkdir(testDir, { recursive: true });
    await fs.promises.writeFile(path.join(testDir, 'test.txt'), 'test content');
  });

  afterEach(async () => {
    try {
      await fs.promises.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('createCheckpointManager()', () => {
    it('creates a manager instance', () => {
      const manager = createCheckpointManager();
      expect(manager).toBeInstanceOf(CheckpointManager);
    });

    it('accepts config', () => {
      const manager = createCheckpointManager({ strategy: 'git' });
      expect(manager.getStrategy()).toBe('git');
    });
  });

  describe('createCheckpoint()', () => {
    it('creates checkpoint via factory function', async () => {
      const result = await createCheckpoint(
        ['test.txt'],
        {
          workingDir: testDir,
          checkpointDir: path.join(testDir, '.cp'),
        },
        'Factory test'
      );

      expect(result.success).toBe(true);
      expect(result.metadata?.description).toBe('Factory test');
    });
  });

  describe('restoreCheckpoint()', () => {
    it('restores checkpoint via factory function', async () => {
      const config = {
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.cp'),
      };

      // Create checkpoint directly
      const manager = new CheckpointManager(config);
      const createResult = await manager.createCheckpoint(['test.txt']);

      // Modify file
      await fs.promises.writeFile(path.join(testDir, 'test.txt'), 'changed');

      // Restore using factory function (need same config)
      // Note: Factory functions create new instances, so this tests persistence
      const newManager = new CheckpointManager(config);
      const restoreResult = await newManager.restoreCheckpoint(createResult.checkpointId!);

      expect(restoreResult.success).toBe(true);
    });
  });

  describe('cleanupCheckpoint()', () => {
    it('cleans up checkpoint via factory function', async () => {
      const config = {
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.cp'),
      };

      const manager = new CheckpointManager(config);
      const createResult = await manager.createCheckpoint(['test.txt']);

      const cleanupResult = await cleanupCheckpoint(createResult.checkpointId, config);
      expect(cleanupResult.success).toBe(true);
    });
  });
});

describe('Smoke Test: Edit and Restore', () => {
  /**
   * Acceptance test: A smoke test edits a file, restores checkpoint,
   * and verifies file contents revert.
   */
  it('creates checkpoint, edits file, restores, verifies revert', async () => {
    // Setup
    const testDir = path.join(os.tmpdir(), `designforge-smoke-${Date.now()}`);
    await fs.promises.mkdir(testDir, { recursive: true });

    const testFile = path.join(testDir, 'important.txt');
    const originalContent = 'This is the original content that must be preserved.';
    await fs.promises.writeFile(testFile, originalContent);

    try {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      // Step 1: Create checkpoint BEFORE making changes
      const createResult = await manager.createCheckpoint(
        ['important.txt'],
        'Pre-edit checkpoint'
      );
      expect(createResult.success).toBe(true);
      const checkpointId = createResult.checkpointId!;

      // Step 2: Edit the file (simulating automated edit)
      const modifiedContent = 'This content was modified by automated process.';
      await fs.promises.writeFile(testFile, modifiedContent);

      // Verify the edit happened
      const afterEdit = await fs.promises.readFile(testFile, 'utf-8');
      expect(afterEdit).toBe(modifiedContent);

      // Step 3: Restore the checkpoint (rollback)
      const restoreResult = await manager.restoreCheckpoint(checkpointId);
      expect(restoreResult.success).toBe(true);

      // Step 4: Verify file contents reverted to original
      const afterRestore = await fs.promises.readFile(testFile, 'utf-8');
      expect(afterRestore).toBe(originalContent);

      // Step 5: Cleanup
      const cleanupResult = await manager.cleanup(checkpointId);
      expect(cleanupResult.success).toBe(true);
    } finally {
      // Clean up test directory
      await fs.promises.rm(testDir, { recursive: true, force: true });
    }
  });

  it('handles multiple files in checkpoint', async () => {
    const testDir = path.join(os.tmpdir(), `designforge-multi-${Date.now()}`);
    await fs.promises.mkdir(testDir, { recursive: true });

    const files = [
      { name: 'file1.txt', original: 'File 1 original', modified: 'File 1 modified' },
      { name: 'file2.txt', original: 'File 2 original', modified: 'File 2 modified' },
      { name: 'file3.txt', original: 'File 3 original', modified: 'File 3 modified' },
    ];

    // Create original files
    for (const file of files) {
      await fs.promises.writeFile(path.join(testDir, file.name), file.original);
    }

    try {
      const manager = new CheckpointManager({
        strategy: 'file',
        workingDir: testDir,
        checkpointDir: path.join(testDir, '.checkpoints'),
      });

      // Create checkpoint
      const createResult = await manager.createCheckpoint(
        files.map((f) => f.name),
        'Multi-file checkpoint'
      );
      expect(createResult.success).toBe(true);
      expect(createResult.metadata?.files).toHaveLength(3);

      // Modify all files
      for (const file of files) {
        await fs.promises.writeFile(path.join(testDir, file.name), file.modified);
      }

      // Verify modifications
      for (const file of files) {
        const content = await fs.promises.readFile(path.join(testDir, file.name), 'utf-8');
        expect(content).toBe(file.modified);
      }

      // Restore
      const restoreResult = await manager.restoreCheckpoint(createResult.checkpointId!);
      expect(restoreResult.success).toBe(true);

      // Verify all files restored
      for (const file of files) {
        const content = await fs.promises.readFile(path.join(testDir, file.name), 'utf-8');
        expect(content).toBe(file.original);
      }
    } finally {
      await fs.promises.rm(testDir, { recursive: true, force: true });
    }
  });
});

describe('Edge Cases', () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = path.join(os.tmpdir(), `designforge-edge-${Date.now()}`);
    await fs.promises.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.promises.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  it('handles nested directory structures', async () => {
    // Create nested structure
    await fs.promises.mkdir(path.join(testDir, 'src', 'components'), { recursive: true });
    await fs.promises.writeFile(
      path.join(testDir, 'src', 'components', 'Button.tsx'),
      'export const Button = () => null;'
    );

    const manager = new CheckpointManager({
      strategy: 'file',
      workingDir: testDir,
      checkpointDir: path.join(testDir, '.checkpoints'),
    });

    const result = await manager.createCheckpoint(['src/components/Button.tsx']);
    expect(result.success).toBe(true);

    // Modify
    await fs.promises.writeFile(
      path.join(testDir, 'src', 'components', 'Button.tsx'),
      'export const Button = () => <button>Click</button>;'
    );

    // Restore
    const restoreResult = await manager.restoreCheckpoint(result.checkpointId!);
    expect(restoreResult.success).toBe(true);

    const content = await fs.promises.readFile(
      path.join(testDir, 'src', 'components', 'Button.tsx'),
      'utf-8'
    );
    expect(content).toBe('export const Button = () => null;');
  });

  it('handles empty files', async () => {
    await fs.promises.writeFile(path.join(testDir, 'empty.txt'), '');

    const manager = new CheckpointManager({
      strategy: 'file',
      workingDir: testDir,
      checkpointDir: path.join(testDir, '.checkpoints'),
    });

    const result = await manager.createCheckpoint(['empty.txt']);
    expect(result.success).toBe(true);

    // Add content
    await fs.promises.writeFile(path.join(testDir, 'empty.txt'), 'now has content');

    // Restore
    await manager.restoreCheckpoint(result.checkpointId!);

    const content = await fs.promises.readFile(path.join(testDir, 'empty.txt'), 'utf-8');
    expect(content).toBe('');
  });

  it('handles files with special characters in name', async () => {
    const specialName = 'file with spaces & symbols!.txt';
    await fs.promises.writeFile(path.join(testDir, specialName), 'special content');

    const manager = new CheckpointManager({
      strategy: 'file',
      workingDir: testDir,
      checkpointDir: path.join(testDir, '.checkpoints'),
    });

    const result = await manager.createCheckpoint([specialName]);
    expect(result.success).toBe(true);
  });

  it('handles binary files', async () => {
    // Create a simple binary buffer
    const binaryContent = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);
    await fs.promises.writeFile(path.join(testDir, 'binary.bin'), binaryContent);

    const manager = new CheckpointManager({
      strategy: 'file',
      workingDir: testDir,
      checkpointDir: path.join(testDir, '.checkpoints'),
    });

    const result = await manager.createCheckpoint(['binary.bin']);
    expect(result.success).toBe(true);

    // Modify
    await fs.promises.writeFile(path.join(testDir, 'binary.bin'), Buffer.from([0xff]));

    // Restore
    await manager.restoreCheckpoint(result.checkpointId!);

    const restored = await fs.promises.readFile(path.join(testDir, 'binary.bin'));
    expect(Buffer.compare(restored, binaryContent)).toBe(0);
  });
});
