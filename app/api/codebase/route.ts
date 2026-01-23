import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { CodebaseInfo } from '../../../lib/server/types';

/**
 * POST /api/codebase - Validate and inspect a codebase path
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const codebasePath = body.path;

    if (!codebasePath) {
      return NextResponse.json(
        {
          success: false,
          error: 'Path is required',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Normalize the path
    const normalizedPath = path.resolve(codebasePath);

    // Check if path exists
    const exists = fs.existsSync(normalizedPath);

    if (!exists) {
      return NextResponse.json({
        success: true,
        data: {
          path: normalizedPath,
          exists: false,
          isGitRepo: false,
        } as CodebaseInfo,
        timestamp: new Date().toISOString(),
      });
    }

    // Check if it's a directory
    const stats = fs.statSync(normalizedPath);
    if (!stats.isDirectory()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Path must be a directory',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Gather codebase info
    const info = await gatherCodebaseInfo(normalizedPath);

    return NextResponse.json({
      success: true,
      data: info,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date().toISOString(),
      },
      { status: 500 }
    );
  }
}

/**
 * Gather information about a codebase.
 */
async function gatherCodebaseInfo(codebasePath: string): Promise<CodebaseInfo> {
  const info: CodebaseInfo = {
    path: codebasePath,
    exists: true,
    isGitRepo: false,
  };

  // Check for .git directory
  const gitPath = path.join(codebasePath, '.git');
  info.isGitRepo = fs.existsSync(gitPath);

  // Read package.json if it exists
  const packageJsonPath = path.join(codebasePath, 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    try {
      const packageJson = JSON.parse(
        fs.readFileSync(packageJsonPath, 'utf-8')
      );
      info.packageJson = {
        name: packageJson.name,
        version: packageJson.version,
        dependencies: packageJson.dependencies,
        devDependencies: packageJson.devDependencies,
      };

      // Detect framework from dependencies
      info.framework = detectFramework(packageJson);
    } catch {
      // Ignore parse errors
    }
  }

  // Get top-level directories
  try {
    const entries = fs.readdirSync(codebasePath, { withFileTypes: true });
    info.directories = entries
      .filter(
        (e) =>
          e.isDirectory() &&
          !e.name.startsWith('.') &&
          e.name !== 'node_modules'
      )
      .map((e) => e.name)
      .slice(0, 20); // Limit to 20

    // Count source files (rough estimate)
    info.fileCount = countSourceFiles(codebasePath);
  } catch {
    // Ignore read errors
  }

  return info;
}

/**
 * Detect the framework from package.json dependencies.
 */
function detectFramework(
  packageJson: Record<string, unknown>
): string | undefined {
  const deps = {
    ...(packageJson.dependencies as Record<string, string> | undefined),
    ...(packageJson.devDependencies as Record<string, string> | undefined),
  };

  if (deps['next']) return 'nextjs';
  if (deps['@angular/core']) return 'angular';
  if (deps['vue']) return 'vue';
  if (deps['svelte']) return 'svelte';
  if (deps['react']) return 'react';

  return undefined;
}

/**
 * Count source files in a directory (limited depth).
 */
function countSourceFiles(dir: string, depth = 0, maxDepth = 3): number {
  if (depth > maxDepth) return 0;

  let count = 0;
  const sourceExtensions = ['.ts', '.tsx', '.js', '.jsx', '.vue', '.svelte'];

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      // Skip common non-source directories
      if (
        entry.name === 'node_modules' ||
        entry.name === '.git' ||
        entry.name === 'dist' ||
        entry.name === '.next' ||
        entry.name === 'build'
      ) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        count += countSourceFiles(fullPath, depth + 1, maxDepth);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (sourceExtensions.includes(ext)) {
          count++;
        }
      }
    }
  } catch {
    // Ignore access errors
  }

  return count;
}
