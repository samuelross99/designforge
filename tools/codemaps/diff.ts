#!/usr/bin/env npx tsx
/**
 * Codemaps Diff
 *
 * Compares current codemaps with previous version.
 *
 * Usage:
 *   npx tsx tools/codemaps/diff.ts
 *   npm run codemaps:diff
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { CodemapManifest, DiffResult } from './types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configuration
const PROJECT_ROOT = join(__dirname, '../..');
const REPORTS_DIR = join(PROJECT_ROOT, '.reports');
const MANIFEST_FILE = join(REPORTS_DIR, 'codemap-manifest.json');
const PREV_MANIFEST_FILE = join(REPORTS_DIR, 'codemap-manifest.previous.json');

/**
 * Compare two manifests.
 */
function compareManifests(current: CodemapManifest, previous: CodemapManifest): DiffResult {
  const result: DiffResult = {
    added: [],
    removed: [],
    modified: [],
    unchanged: [],
  };

  const prevFiles = new Map(previous.files.map((f) => [f.name, f]));
  const currFiles = new Map(current.files.map((f) => [f.name, f]));

  // Check for added and modified
  for (const [name, file] of currFiles) {
    const prevFile = prevFiles.get(name);
    if (!prevFile) {
      result.added.push(name);
    } else if (prevFile.checksum !== file.checksum) {
      result.modified.push(name);
    } else {
      result.unchanged.push(name);
    }
  }

  // Check for removed
  for (const name of prevFiles.keys()) {
    if (!currFiles.has(name)) {
      result.removed.push(name);
    }
  }

  return result;
}

/**
 * Format diff result for display.
 */
function formatDiff(diff: DiffResult, current: CodemapManifest, previous: CodemapManifest): string {
  const lines: string[] = [];

  lines.push('# Codemaps Diff\n');
  lines.push(`Previous: ${previous.generated} (${previous.commit || 'unknown'})`);
  lines.push(`Current:  ${current.generated} (${current.commit || 'unknown'})\n`);

  if (diff.added.length === 0 && diff.removed.length === 0 && diff.modified.length === 0) {
    lines.push('No changes detected.\n');
    return lines.join('\n');
  }

  if (diff.added.length > 0) {
    lines.push('## Added');
    for (const name of diff.added) {
      lines.push(`+ ${name}.md`);
    }
    lines.push('');
  }

  if (diff.removed.length > 0) {
    lines.push('## Removed');
    for (const name of diff.removed) {
      lines.push(`- ${name}.md`);
    }
    lines.push('');
  }

  if (diff.modified.length > 0) {
    lines.push('## Modified');
    for (const name of diff.modified) {
      lines.push(`~ ${name}.md`);
    }
    lines.push('');
  }

  lines.push('## Summary');
  lines.push(`- Added: ${diff.added.length}`);
  lines.push(`- Removed: ${diff.removed.length}`);
  lines.push(`- Modified: ${diff.modified.length}`);
  lines.push(`- Unchanged: ${diff.unchanged.length}`);

  return lines.join('\n');
}

/**
 * Main diff function.
 */
async function diff(): Promise<void> {
  console.log('Comparing codemaps...\n');

  let current: CodemapManifest;
  let previous: CodemapManifest;

  try {
    const currentData = await readFile(MANIFEST_FILE, 'utf-8');
    current = JSON.parse(currentData);
  } catch {
    console.error('Error: No current manifest found. Run codemaps:generate first.');
    process.exit(1);
  }

  try {
    const previousData = await readFile(PREV_MANIFEST_FILE, 'utf-8');
    previous = JSON.parse(previousData);
  } catch {
    console.log('No previous manifest found. This is the first generation.\n');
    console.log('Current codemaps:');
    for (const file of current.files) {
      console.log(`  + ${file.name}.md (${file.checksum})`);
    }
    return;
  }

  const result = compareManifests(current, previous);
  console.log(formatDiff(result, current, previous));
}

// Run
diff().catch((error) => {
  console.error('Error comparing codemaps:', error);
  process.exit(1);
});
