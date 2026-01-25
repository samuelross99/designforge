/**
 * Test full clone pipeline on corica.com
 */

import { CloneManager } from '../lib/clone/clone-manager';
import * as fs from 'fs/promises';
import * as path from 'path';

async function main() {
  console.log('Starting full clone test on corica.com...\n');

  const baseDir = `/tmp/clone-test-${Date.now()}`;
  await fs.mkdir(baseDir, { recursive: true });

  const manager = new CloneManager({ baseDir });
  await manager.initialize();

  try {
    // Create clone
    console.log('Creating clone...');
    const metadata = await manager.createClone({
      sourceUrl: 'https://www.corica.com',
      maxPages: 1,
      maxDepth: 1,
      downloadAssets: false,
      extractCopy: true,
      extractStyles: true,
      extractMetadata: true,
      targetFramework: 'nextjs-app',
      typescript: true,
      tailwind: true,
    });

    console.log('Clone ID:', metadata.id);
    console.log('\nStarting clone execution...\n');

    // Start clone
    await manager.startClone(metadata.id);

    // Get updated metadata
    const clone = await manager.getClone(metadata.id);
    console.log('\n=== CLONE RESULT ===');
    console.log('Status:', clone?.metadata.status);

    const cloneDir = path.join(baseDir, 'clones', metadata.id);

    // Check generated files
    console.log('\n=== CHECKING GENERATED FILES ===');

    const filesToCheck = [
      'generated/nextjs/app/page.tsx',
      'generated/nextjs/app/globals.css',
      'generated/nextjs/tailwind.config.ts',
      'generated/nextjs/app/layout.tsx',
    ];

    for (const file of filesToCheck) {
      const filePath = path.join(cloneDir, file);
      try {
        const content = await fs.readFile(filePath, 'utf-8');
        console.log(`\n--- ${file} (first 60 lines) ---`);
        console.log(content.split('\n').slice(0, 60).join('\n'));
        if (content.split('\n').length > 60) {
          console.log('... (truncated)');
        }
      } catch (e) {
        console.log(`\n--- ${file} ---`);
        console.log('NOT FOUND');
      }
    }

    // List all generated files
    console.log('\n=== ALL GENERATED FILES ===');
    try {
      const generatedDir = path.join(cloneDir, 'generated', 'nextjs');
      const listFiles = async (dir: string, prefix = '') => {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            console.log(`${prefix}${entry.name}/`);
            await listFiles(fullPath, prefix + '  ');
          } else {
            const stats = await fs.stat(fullPath);
            console.log(`${prefix}${entry.name} (${stats.size} bytes)`);
          }
        }
      };
      await listFiles(generatedDir);
    } catch (e) {
      console.log('Could not list generated files');
    }

  } catch (error) {
    console.error('Clone failed:', error);
    process.exit(1);
  }
}

main();
