#!/usr/bin/env npx tsx
/**
 * Codemaps Generator
 *
 * Generates AI-friendly codebase documentation.
 *
 * Usage:
 *   npx tsx tools/codemaps/generate.ts
 *   npm run codemaps:generate
 */

import { mkdir, writeFile, readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { spawn } from 'child_process';
import {
  scanDirectory,
  scanAgents,
  scanApiRoutes,
} from './scanner';
import {
  generateArchitectureCodemap,
  generateAgentsCodemap,
  generateFrontendCodemap,
  generateApiCodemap,
} from './formatters';
import type { CodemapManifest } from './types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configuration
const PROJECT_ROOT = join(__dirname, '../..');
const OUTPUT_DIR = join(PROJECT_ROOT, 'codemaps');
const REPORTS_DIR = join(PROJECT_ROOT, '.reports');
const MANIFEST_FILE = join(REPORTS_DIR, 'codemap-manifest.json');
const PREV_MANIFEST_FILE = join(REPORTS_DIR, 'codemap-manifest.previous.json');

/**
 * Get current git commit hash.
 */
async function getGitCommit(): Promise<string | undefined> {
  return new Promise((resolve) => {
    const proc = spawn('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: PROJECT_ROOT,
    });

    let output = '';
    proc.stdout.on('data', (data) => {
      output += data.toString();
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve(output.trim());
      } else {
        resolve(undefined);
      }
    });

    proc.on('error', () => {
      resolve(undefined);
    });
  });
}

/**
 * Calculate checksum of content.
 */
function checksum(content: string): string {
  return createHash('md5').update(content).digest('hex').slice(0, 8);
}

/**
 * Main generation function.
 */
async function generate(): Promise<void> {
  console.log('Generating codemaps...\n');

  // Ensure output directories exist
  await mkdir(OUTPUT_DIR, { recursive: true });
  await mkdir(REPORTS_DIR, { recursive: true });

  // Get git commit
  const commit = await getGitCommit();
  console.log(`Git commit: ${commit || 'unknown'}`);

  // Scan directories
  console.log('\nScanning directories...');
  const rootEntries = await scanDirectory(PROJECT_ROOT, PROJECT_ROOT, 0, 3);

  console.log('Scanning agents...');
  const agents = await scanAgents(join(PROJECT_ROOT, 'lib/agents'));

  console.log('Scanning app directory...');
  const appEntries = await scanDirectory(join(PROJECT_ROOT, 'app'), join(PROJECT_ROOT, 'app'), 0, 4);

  console.log('Scanning API routes...');
  const apiRoutes = await scanApiRoutes(join(PROJECT_ROOT, 'app/api'), PROJECT_ROOT);

  // Generate codemaps
  console.log('\nGenerating codemaps...');

  const codemaps: Array<{ name: string; path: string; content: string }> = [
    {
      name: 'architecture',
      path: join(OUTPUT_DIR, 'architecture.md'),
      content: generateArchitectureCodemap(rootEntries, commit),
    },
    {
      name: 'agents',
      path: join(OUTPUT_DIR, 'agents.md'),
      content: generateAgentsCodemap(agents, commit),
    },
    {
      name: 'frontend',
      path: join(OUTPUT_DIR, 'frontend.md'),
      content: generateFrontendCodemap(appEntries, commit),
    },
    {
      name: 'api',
      path: join(OUTPUT_DIR, 'api.md'),
      content: generateApiCodemap(apiRoutes, commit),
    },
  ];

  // Write codemaps
  for (const codemap of codemaps) {
    await writeFile(codemap.path, codemap.content);
    console.log(`  Written: ${codemap.name}.md`);
  }

  // Save previous manifest if exists
  try {
    const currentManifest = await readFile(MANIFEST_FILE, 'utf-8');
    await writeFile(PREV_MANIFEST_FILE, currentManifest);
  } catch {
    // No previous manifest
  }

  // Generate manifest
  const manifest: CodemapManifest = {
    version: '1.0.0',
    generated: new Date().toISOString(),
    commit,
    files: codemaps.map((c) => ({
      name: c.name,
      path: c.path,
      checksum: checksum(c.content),
    })),
  };

  await writeFile(MANIFEST_FILE, JSON.stringify(manifest, null, 2));

  console.log('\n✓ Codemaps generated successfully');
  console.log(`  Output: ${OUTPUT_DIR}`);
  console.log(`  Files: ${codemaps.length}`);
}

// Run
generate().catch((error) => {
  console.error('Error generating codemaps:', error);
  process.exit(1);
});
