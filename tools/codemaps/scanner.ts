/**
 * Codemaps Scanner
 *
 * Scans directory structure and extracts file information.
 */

import { readdir, stat, readFile } from 'fs/promises';
import { join, relative, extname } from 'path';
import type { DirectoryEntry, FileAnalysis, FileExport, AgentMapping, ApiRoute } from './types';

/**
 * Directories to ignore during scanning.
 */
const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  '.claude',
  '.claude-kit',
  'coverage',
  '.reports',
]);

/**
 * Scan directory structure recursively.
 */
export async function scanDirectory(
  dirPath: string,
  rootPath: string,
  depth = 0,
  maxDepth = 5
): Promise<DirectoryEntry[]> {
  if (depth > maxDepth) return [];

  const entries: DirectoryEntry[] = [];

  try {
    const items = await readdir(dirPath, { withFileTypes: true });

    for (const item of items) {
      if (item.name.startsWith('.') && item.name !== '.env.example') continue;
      if (IGNORE_DIRS.has(item.name)) continue;

      const fullPath = join(dirPath, item.name);
      const relativePath = relative(rootPath, fullPath);

      if (item.isDirectory()) {
        const children = await scanDirectory(fullPath, rootPath, depth + 1, maxDepth);
        entries.push({
          path: relativePath,
          name: item.name,
          type: 'directory',
          children: children.length > 0 ? children : undefined,
        });
      } else if (item.isFile()) {
        entries.push({
          path: relativePath,
          name: item.name,
          type: 'file',
        });
      }
    }
  } catch (error) {
    console.error(`Error scanning ${dirPath}:`, error);
  }

  return entries.sort((a, b) => {
    // Directories first, then files
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Extract exports from a TypeScript/JavaScript file.
 */
export async function extractExports(filePath: string): Promise<FileExport[]> {
  const exports: FileExport[] = [];

  try {
    const content = await readFile(filePath, 'utf-8');
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // export function
      const funcMatch = line.match(/^export\s+(async\s+)?function\s+(\w+)/);
      if (funcMatch) {
        exports.push({ name: funcMatch[2], type: 'function', line: i + 1 });
        continue;
      }

      // export class
      const classMatch = line.match(/^export\s+class\s+(\w+)/);
      if (classMatch) {
        exports.push({ name: classMatch[1], type: 'class', line: i + 1 });
        continue;
      }

      // export const/let
      const constMatch = line.match(/^export\s+const\s+(\w+)/);
      if (constMatch) {
        exports.push({ name: constMatch[1], type: 'const', line: i + 1 });
        continue;
      }

      // export type
      const typeMatch = line.match(/^export\s+type\s+(\w+)/);
      if (typeMatch) {
        exports.push({ name: typeMatch[1], type: 'type', line: i + 1 });
        continue;
      }

      // export interface
      const ifaceMatch = line.match(/^export\s+interface\s+(\w+)/);
      if (ifaceMatch) {
        exports.push({ name: ifaceMatch[1], type: 'interface', line: i + 1 });
        continue;
      }

      // export default
      const defaultMatch = line.match(/^export\s+default\s+/);
      if (defaultMatch) {
        exports.push({ name: 'default', type: 'default', line: i + 1 });
        continue;
      }
    }
  } catch (error) {
    // Ignore read errors
  }

  return exports;
}

/**
 * Analyze a single file.
 */
export async function analyzeFile(filePath: string): Promise<FileAnalysis> {
  const exports = await extractExports(filePath);

  try {
    const content = await readFile(filePath, 'utf-8');
    const stats = await stat(filePath);

    return {
      path: filePath,
      exports,
      size: stats.size,
      lines: content.split('\n').length,
    };
  } catch {
    return {
      path: filePath,
      exports,
      size: 0,
      lines: 0,
    };
  }
}

/**
 * Scan agents directory and extract mappings.
 */
export async function scanAgents(agentsDir: string): Promise<AgentMapping[]> {
  const mappings: AgentMapping[] = [];

  try {
    const files = await readdir(agentsDir);

    for (const file of files) {
      if (!file.endsWith('.ts') || file.startsWith('_')) continue;

      const filePath = join(agentsDir, file);
      const content = await readFile(filePath, 'utf-8');

      // Extract agent name from class
      const classMatch = content.match(/export\s+class\s+(\w+Agent)/);
      if (!classMatch) continue;

      // Extract skills from getSkillContextForAgent calls
      const skillMatches = content.matchAll(/getSkillContextForAgent\s*\(\s*['"]([^'"]+)['"]/g);
      const skills: string[] = [];
      for (const match of skillMatches) {
        // This gets the agent name, we need to look up skills separately
      }

      // Look for skill references in DEFAULT_AGENT_MAPPINGS or similar
      const skillArrayMatch = content.match(/skills?:\s*\[([^\]]+)\]/);
      if (skillArrayMatch) {
        const skillNames = skillArrayMatch[1].match(/['"]([^'"]+)['"]/g);
        if (skillNames) {
          skills.push(...skillNames.map(s => s.replace(/['"]/g, '')));
        }
      }

      // Extract description from JSDoc
      const descMatch = content.match(/\/\*\*[\s\S]*?\*\s+([^@*\n]+)/);
      const description = descMatch ? descMatch[1].trim() : undefined;

      mappings.push({
        name: classMatch[1],
        file: `lib/agents/${file}`,
        skills,
        description,
      });
    }
  } catch (error) {
    console.error('Error scanning agents:', error);
  }

  return mappings;
}

/**
 * Scan API routes.
 */
export async function scanApiRoutes(apiDir: string, rootPath: string): Promise<ApiRoute[]> {
  const routes: ApiRoute[] = [];

  async function scanDir(dir: string, routePath: string): Promise<void> {
    try {
      const items = await readdir(dir, { withFileTypes: true });

      for (const item of items) {
        if (item.name.startsWith('.') || item.name.startsWith('_')) continue;

        const fullPath = join(dir, item.name);

        if (item.isDirectory()) {
          const segment = item.name.startsWith('[') ? item.name : item.name;
          await scanDir(fullPath, `${routePath}/${segment}`);
        } else if (item.name === 'route.ts' || item.name === 'route.js') {
          const content = await readFile(fullPath, 'utf-8');
          const methods: ApiRoute['methods'] = [];

          if (content.includes('export async function GET') || content.includes('export function GET')) {
            methods.push('GET');
          }
          if (content.includes('export async function POST') || content.includes('export function POST')) {
            methods.push('POST');
          }
          if (content.includes('export async function PUT') || content.includes('export function PUT')) {
            methods.push('PUT');
          }
          if (content.includes('export async function PATCH') || content.includes('export function PATCH')) {
            methods.push('PATCH');
          }
          if (content.includes('export async function DELETE') || content.includes('export function DELETE')) {
            methods.push('DELETE');
          }

          if (methods.length > 0) {
            routes.push({
              route: routePath || '/',
              file: relative(rootPath, fullPath),
              methods,
            });
          }
        }
      }
    } catch {
      // Ignore errors
    }
  }

  await scanDir(apiDir, '/api');
  return routes.sort((a, b) => a.route.localeCompare(b.route));
}
