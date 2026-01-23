/**
 * DesignForge Design Baseline Command
 *
 * Creates a baseline by capturing pages, building evidence packs, and writing a manifest.
 *
 * @module designforge/lib/commands/design-baseline
 */

import { CaptureOrchestrator } from '../capture/orchestrator';
import { createBaselineManager } from '../baseline/baseline-manager';
import { loadConfig, getTargetConfig, getEnvironment } from '../core/config-loader';
import type { DesignForgeConfig, Environment, PageConfig } from '../types/config';
import type { EvidencePack, GitRef } from '../types/capture';
import type { BaselineManifest } from '../types/baseline';

/**
 * Options for running the design-baseline command.
 */
export interface DesignBaselineOptions {
  /** Explicit config file path (optional) */
  configPath?: string;
  /** Target environment (overrides config) */
  environment?: Environment;
  /** Output directory for baseline artifacts */
  outputDir?: string;
  /** Git reference information */
  gitRef?: GitRef;
  /** Git branch name */
  gitBranch?: string;
  /** Baseline version (default: '1.0.0') */
  version?: string;
  /** Baseline name */
  name?: string;
  /** Notes about the baseline */
  notes?: string;
  /** Pages to capture (overrides config) */
  pages?: PageConfig[];
  /** Run checkers after capture */
  runCheckers?: boolean;
  /** Auto-detect masks for dynamic content */
  autoDetectMasks?: boolean;
  /** Dry run - don't write baseline */
  dryRun?: boolean;
}

/**
 * Result of running the design-baseline command.
 */
export interface DesignBaselineResult {
  /** Whether the command succeeded */
  success: boolean;
  /** Path to baseline directory */
  baselinePath?: string;
  /** Path to manifest file */
  manifestPath?: string;
  /** Generated baseline manifest */
  manifest?: BaselineManifest;
  /** Number of pages captured */
  pagesCount: number;
  /** Number of screenshots taken */
  screenshotsCount: number;
  /** Total capture duration in ms */
  captureTimeMs: number;
  /** Any errors encountered */
  errors: string[];
  /** Evidence packs generated */
  evidencePacks: EvidencePack[];
}

/**
 * Run the design-baseline command.
 *
 * Flow:
 * 1. Load config
 * 2. Resolve target/environment
 * 3. Capture pages/breakpoints via CaptureOrchestrator
 * 4. Create baseline via BaselineManager
 * 5. Return structured summary
 *
 * @param options - Command options
 * @returns Promise resolving to DesignBaselineResult
 */
export async function runDesignBaseline(
  options: DesignBaselineOptions = {}
): Promise<DesignBaselineResult> {
  const errors: string[] = [];
  const startTime = Date.now();

  try {
    // 1. Load config
    const config = await loadConfig({ configPath: options.configPath });

    // 2. Resolve environment and target
    const environment = options.environment || getEnvironment();
    const target = getTargetConfig(config, environment);

    if (!target || !target.baseUrl) {
      throw new Error(`No target URL configured for environment: ${environment}`);
    }

    // 3. Get pages to capture
    const pages = options.pages || config.pages || [
      { path: '/', pageType: 'landing' as const, breakpoints: ['desktop' as const] },
    ];

    // 4. Setup output directory
    const outputDir = options.outputDir || 'designforge/artifacts/baseline';

    // 5. Initialize capture orchestrator
    const orchestrator = new CaptureOrchestrator({
      baseUrl: target.baseUrl,
      pages,
      outputDir,
      environment,
      gitRef: options.gitRef,
      stabilityOptions: {
        disableAnimations: true,
        disableTransitions: true,
        waitForFonts: true,
      },
    });

    // 6. Capture pages
    let evidencePack: EvidencePack;
    try {
      evidencePack = await orchestrator.captureWithEvidence();
    } finally {
      await orchestrator.close();
    }

    // Calculate capture stats
    const pagesCount = new Set(evidencePack.captures.map((c) => c.url)).size;
    const screenshotsCount = evidencePack.captures.filter((c) => c.screenshot).length;
    const captureTimeMs = evidencePack.totalDurationMs;

    // If dry run, return without creating baseline
    if (options.dryRun) {
      return {
        success: true,
        pagesCount,
        screenshotsCount,
        captureTimeMs,
        errors,
        evidencePacks: [evidencePack],
      };
    }

    // 7. Create baseline via BaselineManager
    const baselineManager = createBaselineManager(outputDir);
    const baselineResult = await baselineManager.createBaseline({
      evidencePacks: [evidencePack],
      environment,
      gitRef: options.gitRef,
      gitBranch: options.gitBranch,
      baseUrl: target.baseUrl,
      version: options.version || '1.0.0',
      name: options.name,
      notes: options.notes,
    });

    return {
      success: true,
      baselinePath: baselineResult.baselineDir,
      manifestPath: baselineResult.manifestPath,
      manifest: await baselineManager.loadBaseline(),
      pagesCount,
      screenshotsCount,
      captureTimeMs,
      errors,
      evidencePacks: [evidencePack],
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    errors.push(errorMessage);

    return {
      success: false,
      pagesCount: 0,
      screenshotsCount: 0,
      captureTimeMs: Date.now() - startTime,
      errors,
      evidencePacks: [],
    };
  }
}

/**
 * CLI entry point for design-baseline command.
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  // Parse simple CLI arguments
  const options: DesignBaselineOptions = {};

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
      case '--output':
      case '-o':
        options.outputDir = nextArg;
        i++;
        break;
      case '--version':
      case '-v':
        options.version = nextArg;
        i++;
        break;
      case '--name':
      case '-n':
        options.name = nextArg;
        i++;
        break;
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Design Baseline Command

Creates a visual regression baseline by capturing pages and storing artifacts.

Usage: npm run designforge:baseline [options]

Options:
  -c, --config <path>    Path to config file
  -e, --env <env>        Target environment (local, staging, production)
  -o, --output <dir>     Output directory for baseline
  -v, --version <ver>    Baseline version (default: 1.0.0)
  -n, --name <name>      Baseline name
  --dry-run              Capture without creating baseline
  -h, --help             Show this help message
`);
        return;
    }
  }

  console.log('Creating baseline...');

  const result = await runDesignBaseline(options);

  if (result.success) {
    console.log('\nBaseline created successfully!');
    console.log(`  Pages captured: ${result.pagesCount}`);
    console.log(`  Screenshots: ${result.screenshotsCount}`);
    console.log(`  Capture time: ${result.captureTimeMs}ms`);
    if (result.manifestPath) {
      console.log(`  Manifest: ${result.manifestPath}`);
    }
  } else {
    console.error('\nBaseline creation failed:');
    result.errors.forEach((err) => console.error(`  - ${err}`));
    process.exit(1);
  }
}
