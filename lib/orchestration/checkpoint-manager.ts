/**
 * DesignForge Checkpoint Manager
 *
 * Provides checkpoint/rollback functionality for automated edits.
 * Supports file-based snapshots (preferred) and git-based fallback.
 *
 * @module designforge/lib/orchestration/checkpoint-manager
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { spawnSync } from 'child_process';

// =============================================================================
// Types
// =============================================================================

/**
 * Checkpoint storage strategy.
 */
export type CheckpointStrategy = 'file' | 'git';

/**
 * Configuration for the checkpoint manager.
 */
export interface CheckpointConfig {
  /** Strategy to use (default: file) */
  strategy?: CheckpointStrategy;
  /** Directory to store file checkpoints (default: .designforge/checkpoints) */
  checkpointDir?: string;
  /** Working directory for file operations (default: process.cwd()) */
  workingDir?: string;
  /** Maximum checkpoints to keep (default: 10) */
  maxCheckpoints?: number;
  /** Whether to use compression for snapshots (default: false) */
  compress?: boolean;
}

/**
 * Metadata about a checkpoint.
 */
export interface CheckpointMetadata {
  /** Unique checkpoint ID */
  id: string;
  /** When the checkpoint was created */
  timestamp: string;
  /** Strategy used to create the checkpoint */
  strategy: CheckpointStrategy;
  /** Files included in the checkpoint */
  files: string[];
  /** Description of the checkpoint */
  description?: string;
  /** Size of checkpoint in bytes */
  sizeBytes?: number;
}

/**
 * Result of a checkpoint operation.
 */
export interface CheckpointResult {
  /** Whether the operation succeeded */
  success: boolean;
  /** Checkpoint ID if successful */
  checkpointId?: string;
  /** Error message if failed */
  error?: string;
  /** Metadata about the checkpoint */
  metadata?: CheckpointMetadata;
}

/**
 * Stored file entry in a checkpoint.
 */
interface FileEntry {
  /** Relative path from working directory */
  relativePath: string;
  /** File content hash for verification */
  contentHash: string;
  /** Original file size */
  sizeBytes: number;
  /** File permissions mode */
  mode: number;
}

/**
 * Default configuration.
 */
const DEFAULT_CONFIG: Required<CheckpointConfig> = {
  strategy: 'file',
  checkpointDir: '.designforge/checkpoints',
  workingDir: process.cwd(),
  maxCheckpoints: 10,
  compress: false,
};

// =============================================================================
// Safety Documentation
// =============================================================================

/**
 * SAFETY RULE: No shell-based file editing when using file checkpointing.
 *
 * When using file-based checkpoints:
 * - Do NOT use sed, awk, or other shell commands for file editing
 * - Use programmatic file operations (fs.writeFile, etc.) only
 * - Shell commands may bypass checkpoint tracking and corrupt state
 *
 * When using git-based checkpoints:
 * - Shell-based editing is acceptable but still not recommended
 * - Git will track all changes regardless of how they're made
 *
 * Best practices:
 * 1. Always create checkpoint before making changes
 * 2. Use Edit tool or direct fs operations
 * 3. Verify changes before cleanup
 * 4. Keep checkpoints until run is verified successful
 */

// =============================================================================
// Checkpoint Manager Class
// =============================================================================

/**
 * Manages file checkpoints for rollback capability.
 */
export class CheckpointManager {
  private config: Required<CheckpointConfig>;
  private activeCheckpoints: Map<string, CheckpointMetadata> = new Map();

  constructor(config?: CheckpointConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Create a checkpoint of specified files.
   */
  async createCheckpoint(
    files: string[],
    description?: string
  ): Promise<CheckpointResult> {
    const id = this.generateCheckpointId();
    const timestamp = new Date().toISOString();

    try {
      if (this.config.strategy === 'git') {
        return await this.createGitCheckpoint(id, files, description);
      }

      return await this.createFileCheckpoint(id, files, description, timestamp);
    } catch (error) {
      return {
        success: false,
        error: `Failed to create checkpoint: ${(error as Error).message}`,
      };
    }
  }

  /**
   * Restore files from a checkpoint.
   */
  async restoreCheckpoint(checkpointId: string): Promise<CheckpointResult> {
    try {
      const metadata = this.activeCheckpoints.get(checkpointId);

      if (!metadata) {
        // Try to load from disk
        const loadedMetadata = await this.loadCheckpointMetadata(checkpointId);
        if (!loadedMetadata) {
          return {
            success: false,
            error: `Checkpoint not found: ${checkpointId}`,
          };
        }
        this.activeCheckpoints.set(checkpointId, loadedMetadata);
      }

      const checkpointMeta = this.activeCheckpoints.get(checkpointId)!;

      if (checkpointMeta.strategy === 'git') {
        return await this.restoreGitCheckpoint(checkpointId);
      }

      return await this.restoreFileCheckpoint(checkpointId);
    } catch (error) {
      return {
        success: false,
        error: `Failed to restore checkpoint: ${(error as Error).message}`,
      };
    }
  }

  /**
   * Clean up a checkpoint.
   */
  async cleanup(checkpointId?: string): Promise<CheckpointResult> {
    try {
      if (checkpointId) {
        // Clean up specific checkpoint
        return await this.cleanupSingleCheckpoint(checkpointId);
      }

      // Clean up old checkpoints beyond max limit
      return await this.cleanupOldCheckpoints();
    } catch (error) {
      return {
        success: false,
        error: `Failed to cleanup: ${(error as Error).message}`,
      };
    }
  }

  /**
   * List all available checkpoints.
   */
  async listCheckpoints(): Promise<CheckpointMetadata[]> {
    const checkpoints: CheckpointMetadata[] = [];

    // Add active checkpoints
    for (const metadata of this.activeCheckpoints.values()) {
      checkpoints.push(metadata);
    }

    // Load checkpoints from disk
    const checkpointDir = this.getAbsoluteCheckpointDir();
    if (fs.existsSync(checkpointDir)) {
      const entries = fs.readdirSync(checkpointDir, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory() && !this.activeCheckpoints.has(entry.name)) {
          const metadata = await this.loadCheckpointMetadata(entry.name);
          if (metadata) {
            checkpoints.push(metadata);
          }
        }
      }
    }

    // Sort by timestamp, newest first
    return checkpoints.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  /**
   * Get the current checkpoint strategy.
   */
  getStrategy(): CheckpointStrategy {
    return this.config.strategy;
  }

  // ===========================================================================
  // File-based Checkpoint Implementation
  // ===========================================================================

  private async createFileCheckpoint(
    id: string,
    files: string[],
    description: string | undefined,
    timestamp: string
  ): Promise<CheckpointResult> {
    const checkpointPath = this.getCheckpointPath(id);
    const filesDir = path.join(checkpointPath, 'files');

    // Create checkpoint directory
    await fs.promises.mkdir(filesDir, { recursive: true });

    const fileEntries: FileEntry[] = [];
    const copiedFiles: string[] = [];
    let totalSize = 0;

    // Copy each file
    for (const filePath of files) {
      const absolutePath = this.resolveFilePath(filePath);

      if (!fs.existsSync(absolutePath)) {
        continue; // Skip non-existent files
      }

      const stats = fs.statSync(absolutePath);
      if (!stats.isFile()) {
        continue; // Skip directories
      }

      const relativePath = path.relative(this.config.workingDir, absolutePath);
      const destPath = path.join(filesDir, relativePath);

      // Create destination directory
      await fs.promises.mkdir(path.dirname(destPath), { recursive: true });

      // Copy file
      const content = await fs.promises.readFile(absolutePath);
      await fs.promises.writeFile(destPath, content);

      // Calculate hash
      const hash = crypto.createHash('sha256').update(content).digest('hex');

      fileEntries.push({
        relativePath,
        contentHash: hash,
        sizeBytes: stats.size,
        mode: stats.mode,
      });

      copiedFiles.push(relativePath);
      totalSize += stats.size;
    }

    // Write manifest
    const manifest = {
      id,
      timestamp,
      strategy: 'file' as const,
      files: copiedFiles,
      description,
      sizeBytes: totalSize,
      entries: fileEntries,
    };

    await fs.promises.writeFile(
      path.join(checkpointPath, 'manifest.json'),
      JSON.stringify(manifest, null, 2)
    );

    const metadata: CheckpointMetadata = {
      id,
      timestamp,
      strategy: 'file',
      files: copiedFiles,
      description,
      sizeBytes: totalSize,
    };

    this.activeCheckpoints.set(id, metadata);

    return {
      success: true,
      checkpointId: id,
      metadata,
    };
  }

  private async restoreFileCheckpoint(
    checkpointId: string
  ): Promise<CheckpointResult> {
    const checkpointPath = this.getCheckpointPath(checkpointId);
    const manifestPath = path.join(checkpointPath, 'manifest.json');

    if (!fs.existsSync(manifestPath)) {
      return {
        success: false,
        error: 'Checkpoint manifest not found',
      };
    }

    const manifest = JSON.parse(
      await fs.promises.readFile(manifestPath, 'utf-8')
    );

    const filesDir = path.join(checkpointPath, 'files');

    // Restore each file
    for (const entry of manifest.entries as FileEntry[]) {
      const srcPath = path.join(filesDir, entry.relativePath);
      const destPath = path.join(this.config.workingDir, entry.relativePath);

      if (!fs.existsSync(srcPath)) {
        continue;
      }

      // Verify hash
      const content = await fs.promises.readFile(srcPath);
      const hash = crypto.createHash('sha256').update(content).digest('hex');

      if (hash !== entry.contentHash) {
        return {
          success: false,
          error: `Checkpoint corrupted: hash mismatch for ${entry.relativePath}`,
        };
      }

      // Ensure destination directory exists
      await fs.promises.mkdir(path.dirname(destPath), { recursive: true });

      // Restore file
      await fs.promises.writeFile(destPath, content, { mode: entry.mode });
    }

    return {
      success: true,
      checkpointId,
      metadata: this.activeCheckpoints.get(checkpointId),
    };
  }

  // ===========================================================================
  // Git-based Checkpoint Implementation
  // ===========================================================================

  private async createGitCheckpoint(
    id: string,
    files: string[],
    description?: string
  ): Promise<CheckpointResult> {
    // Check if we're in a git repository
    if (!this.isGitRepository()) {
      return {
        success: false,
        error: 'Not a git repository',
      };
    }

    try {
      // Create a stash with the checkpoint ID as message
      const stashMessage = `designforge-checkpoint:${id}${description ? ':' + description : ''}`;

      // Stage the specific files
      for (const file of files) {
        const relativePath = path.relative(
          this.config.workingDir,
          this.resolveFilePath(file)
        );
        spawnSync('git', ['add', relativePath], {
          cwd: this.config.workingDir,
          stdio: 'pipe',
        });
      }

      // Create stash
      const result = spawnSync(
        'git',
        ['stash', 'push', '-m', stashMessage, '--'],
        {
          cwd: this.config.workingDir,
          stdio: 'pipe',
          encoding: 'utf-8',
        }
      );

      if (result.status !== 0) {
        return {
          success: false,
          error: `Git stash failed: ${result.stderr}`,
        };
      }

      const metadata: CheckpointMetadata = {
        id,
        timestamp: new Date().toISOString(),
        strategy: 'git',
        files,
        description,
      };

      this.activeCheckpoints.set(id, metadata);

      // Immediately pop the stash to restore working state
      // (we just wanted to create a backup point)
      spawnSync('git', ['stash', 'pop'], {
        cwd: this.config.workingDir,
        stdio: 'pipe',
      });

      return {
        success: true,
        checkpointId: id,
        metadata,
      };
    } catch (error) {
      return {
        success: false,
        error: `Git checkpoint failed: ${(error as Error).message}`,
      };
    }
  }

  private async restoreGitCheckpoint(
    checkpointId: string
  ): Promise<CheckpointResult> {
    // Find the stash with our checkpoint ID using spawnSync
    const stashResult = spawnSync('git', ['stash', 'list'], {
      cwd: this.config.workingDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    if (stashResult.status !== 0) {
      return {
        success: false,
        error: `Failed to list stashes: ${stashResult.stderr}`,
      };
    }

    const stashList = stashResult.stdout;
    const stashLines = stashList.split('\n');
    let stashRef: string | null = null;

    for (const line of stashLines) {
      if (line.includes(`designforge-checkpoint:${checkpointId}`)) {
        const match = line.match(/^(stash@\{(\d+)\})/);
        if (match) {
          stashRef = match[1];
          break;
        }
      }
    }

    if (!stashRef) {
      return {
        success: false,
        error: `Git checkpoint not found: ${checkpointId}`,
      };
    }

    // Apply the stash
    const result = spawnSync('git', ['stash', 'apply', stashRef], {
      cwd: this.config.workingDir,
      stdio: 'pipe',
      encoding: 'utf-8',
    });

    if (result.status !== 0) {
      return {
        success: false,
        error: `Git restore failed: ${result.stderr}`,
      };
    }

    return {
      success: true,
      checkpointId,
      metadata: this.activeCheckpoints.get(checkpointId),
    };
  }

  // ===========================================================================
  // Cleanup Operations
  // ===========================================================================

  private async cleanupSingleCheckpoint(
    checkpointId: string
  ): Promise<CheckpointResult> {
    const metadata = this.activeCheckpoints.get(checkpointId);

    if (metadata?.strategy === 'git') {
      // Drop the stash using spawnSync
      const stashResult = spawnSync('git', ['stash', 'list'], {
        cwd: this.config.workingDir,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      if (stashResult.status === 0) {
        const stashLines = stashResult.stdout.split('\n');
        for (const line of stashLines) {
          if (line.includes(`designforge-checkpoint:${checkpointId}`)) {
            const match = line.match(/^stash@\{(\d+)\}/);
            if (match) {
              spawnSync('git', ['stash', 'drop', `stash@{${match[1]}}`], {
                cwd: this.config.workingDir,
                stdio: 'pipe',
              });
              break;
            }
          }
        }
      }
    } else {
      // Remove file checkpoint
      const checkpointPath = this.getCheckpointPath(checkpointId);
      if (fs.existsSync(checkpointPath)) {
        await fs.promises.rm(checkpointPath, { recursive: true, force: true });
      }
    }

    this.activeCheckpoints.delete(checkpointId);

    return {
      success: true,
      checkpointId,
    };
  }

  private async cleanupOldCheckpoints(): Promise<CheckpointResult> {
    const checkpoints = await this.listCheckpoints();

    if (checkpoints.length <= this.config.maxCheckpoints) {
      return { success: true };
    }

    // Remove oldest checkpoints beyond the limit
    const toRemove = checkpoints.slice(this.config.maxCheckpoints);

    for (const checkpoint of toRemove) {
      await this.cleanupSingleCheckpoint(checkpoint.id);
    }

    return { success: true };
  }

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  private generateCheckpointId(): string {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(4).toString('hex');
    return `cp-${timestamp}-${random}`;
  }

  private getAbsoluteCheckpointDir(): string {
    return path.isAbsolute(this.config.checkpointDir)
      ? this.config.checkpointDir
      : path.join(this.config.workingDir, this.config.checkpointDir);
  }

  private getCheckpointPath(checkpointId: string): string {
    return path.join(this.getAbsoluteCheckpointDir(), checkpointId);
  }

  private resolveFilePath(filePath: string): string {
    return path.isAbsolute(filePath)
      ? filePath
      : path.join(this.config.workingDir, filePath);
  }

  private isGitRepository(): boolean {
    try {
      const result = spawnSync('git', ['rev-parse', '--git-dir'], {
        cwd: this.config.workingDir,
        stdio: 'pipe',
      });
      return result.status === 0;
    } catch {
      return false;
    }
  }

  private async loadCheckpointMetadata(
    checkpointId: string
  ): Promise<CheckpointMetadata | null> {
    const manifestPath = path.join(
      this.getCheckpointPath(checkpointId),
      'manifest.json'
    );

    if (!fs.existsSync(manifestPath)) {
      return null;
    }

    try {
      const content = await fs.promises.readFile(manifestPath, 'utf-8');
      const manifest = JSON.parse(content);

      return {
        id: manifest.id,
        timestamp: manifest.timestamp,
        strategy: manifest.strategy,
        files: manifest.files,
        description: manifest.description,
        sizeBytes: manifest.sizeBytes,
      };
    } catch {
      return null;
    }
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a checkpoint manager.
 */
export function createCheckpointManager(
  config?: CheckpointConfig
): CheckpointManager {
  return new CheckpointManager(config);
}

/**
 * Create a checkpoint for specific files.
 */
export async function createCheckpoint(
  files: string[],
  config?: CheckpointConfig,
  description?: string
): Promise<CheckpointResult> {
  const manager = new CheckpointManager(config);
  return manager.createCheckpoint(files, description);
}

/**
 * Restore files from a checkpoint.
 */
export async function restoreCheckpoint(
  checkpointId: string,
  config?: CheckpointConfig
): Promise<CheckpointResult> {
  const manager = new CheckpointManager(config);
  return manager.restoreCheckpoint(checkpointId);
}

/**
 * Clean up checkpoint(s).
 */
export async function cleanupCheckpoint(
  checkpointId?: string,
  config?: CheckpointConfig
): Promise<CheckpointResult> {
  const manager = new CheckpointManager(config);
  return manager.cleanup(checkpointId);
}
