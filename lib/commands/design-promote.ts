/**
 * DesignForge Design Promote Command
 *
 * Promotes baseline version and optionally merges approved masks.
 *
 * @module designforge/lib/commands/design-promote
 */

import { createPromotionManager, type BumpType, type PromoteResult } from '../baseline/promotion';
import { loadConfig, getEnvironment } from '../core/config-loader';
import type { Environment } from '../types/config';
import type { Mask } from '../types/capture';

/**
 * Options for running the design-promote command.
 */
export interface DesignPromoteOptions {
  /** Explicit config file path (optional) */
  configPath?: string;
  /** Target environment (overrides config) */
  environment?: Environment;
  /** Baseline directory to promote */
  baselineDir?: string;
  /** Version bump type: major, minor, or patch */
  bumpType?: BumpType;
  /** Explicit new version (overrides bumpType) */
  version?: string;
  /** Who is approving this promotion */
  approver?: string;
  /** Create a git commit with the promotion */
  commit?: boolean;
  /** Custom commit message */
  message?: string;
  /** Approved masks to merge into baseline */
  approvedMasks?: Mask[];
  /** Dry run - show what would happen without making changes */
  dryRun?: boolean;
}

/**
 * Result of running the design-promote command.
 */
export interface DesignPromoteResult {
  /** Whether the command succeeded */
  success: boolean;
  /** Version before promotion */
  previousVersion?: string;
  /** Version after promotion */
  newVersion?: string;
  /** Number of masks promoted */
  masksPromoted: number;
  /** Git commit hash if commit was created */
  commitHash?: string;
  /** Any errors encountered */
  errors: string[];
  /** Dry run indicator */
  dryRun: boolean;
}

/**
 * Run the design-promote command.
 *
 * Flow:
 * 1. Load config
 * 2. Resolve baseline directory
 * 3. Initialize PromotionManager
 * 4. Promote with bumpType and optional commit
 * 5. Return structured summary
 *
 * @param options - Command options
 * @returns Promise resolving to DesignPromoteResult
 */
export async function runDesignPromote(
  options: DesignPromoteOptions = {}
): Promise<DesignPromoteResult> {
  const errors: string[] = [];

  try {
    // 1. Load config (optional, for resolving paths)
    await loadConfig({ configPath: options.configPath });

    // 2. Resolve baseline directory
    const baselineDir = options.baselineDir || 'designforge/artifacts/baseline';

    // 3. Resolve bump type (default to patch)
    const bumpType = options.bumpType || 'patch';

    // 4. Initialize PromotionManager
    const promotionManager = createPromotionManager(baselineDir);

    // 5. Handle dry run - preview promotion
    if (options.dryRun) {
      const preview = await promotionManager.previewPromotion({
        bumpType,
        approvedMasks: options.approvedMasks || [],
      });

      return {
        success: true,
        previousVersion: preview.currentVersion,
        newVersion: preview.newVersion,
        masksPromoted: preview.masksToMerge,
        errors,
        dryRun: true,
      };
    }

    // 6. Promote baseline
    const result = await promotionManager.promote({
      bumpType,
      approver: options.approver || 'unknown',
      commit: options.commit || false,
      message: options.message,
      approvedMasks: options.approvedMasks || [],
    });

    return {
      success: true,
      previousVersion: result.previousVersion,
      newVersion: result.newVersion,
      masksPromoted: result.masksMerged,
      commitHash: result.commitHash,
      errors,
      dryRun: false,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    errors.push(errorMessage);

    return {
      success: false,
      masksPromoted: 0,
      errors,
      dryRun: options.dryRun || false,
    };
  }
}

/**
 * CLI entry point for design-promote command.
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  // Parse simple CLI arguments
  const options: DesignPromoteOptions = {};

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--config':
      case '-c':
        options.configPath = nextArg;
        i++;
        break;
      case '--env':
      case '-e':
        options.environment = nextArg as Environment;
        i++;
        break;
      case '--baseline':
      case '-b':
        options.baselineDir = nextArg;
        i++;
        break;
      case '--bump':
        options.bumpType = nextArg as BumpType;
        i++;
        break;
      case '--major':
        options.bumpType = 'major';
        break;
      case '--minor':
        options.bumpType = 'minor';
        break;
      case '--patch':
        options.bumpType = 'patch';
        break;
      case '--approver':
      case '-a':
        options.approver = nextArg;
        i++;
        break;
      case '--commit':
        options.commit = true;
        break;
      case '--message':
      case '-m':
        options.message = nextArg;
        i++;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Design Promote Command

Promotes a baseline version and optionally merges approved masks.

Usage: npm run designforge:promote [options]

Options:
  -c, --config <path>      Path to config file
  -e, --env <env>          Target environment (local, staging, production)
  -b, --baseline <dir>     Baseline directory (default: designforge/artifacts/baseline)
  --bump <type>            Version bump type (major, minor, patch)
  --major                  Bump major version (e.g., 1.0.0 -> 2.0.0)
  --minor                  Bump minor version (e.g., 1.0.0 -> 1.1.0)
  --patch                  Bump patch version (e.g., 1.0.0 -> 1.0.1) [default]
  -a, --approver <name>    Who is approving this promotion
  --commit                 Create a git commit with the changes
  -m, --message <msg>      Custom commit message
  --dry-run                Show what would happen without making changes
  -h, --help               Show this help message
`);
        return;
    }
  }

  console.log('Promoting baseline...');

  const result = await runDesignPromote(options);

  if (result.success) {
    if (result.dryRun) {
      console.log('\n[Dry run] Promotion preview:');
    } else {
      console.log('\nBaseline promoted successfully!');
    }
    console.log(`  Previous version: ${result.previousVersion}`);
    console.log(`  New version: ${result.newVersion}`);
    console.log(`  Masks promoted: ${result.masksPromoted}`);
    if (result.commitHash) {
      console.log(`  Commit: ${result.commitHash}`);
    }
  } else {
    console.error('\nBaseline promotion failed:');
    result.errors.forEach((err) => console.error(`  - ${err}`));
    process.exit(1);
  }
}
