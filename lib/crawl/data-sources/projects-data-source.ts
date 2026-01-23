/**
 * Projects Data Source
 *
 * Provides example project names for resolving /projects/[name]/* dynamic routes.
 * Scans the qa/projects/ directory to find available projects.
 *
 * @module designforge/lib/crawl/data-sources/projects-data-source
 */

import * as fs from 'fs';
import * as path from 'path';
import type { DynamicRouteDataSource } from '../dynamic-route-resolver';

/** Default projects directory relative to cwd */
const DEFAULT_PROJECTS_DIR = 'qa/projects';

/**
 * Data source for resolving [name] in /projects/[name]/* routes.
 */
export function createProjectsDataSource(
  projectsDir: string = DEFAULT_PROJECTS_DIR
): DynamicRouteDataSource {
  let cachedProjectName: string | null = null;
  let cacheTime = 0;
  const CACHE_TTL_MS = 60000; // 1 minute cache

  return {
    pattern: '[name]',
    // Match paths that are exactly /projects or /projects/
    parentPathPattern: /^\/projects\/?$/,
    priority: 100, // High priority for projects

    async getExampleValue(): Promise<string | null> {
      // Check cache
      if (cachedProjectName && Date.now() - cacheTime < CACHE_TTL_MS) {
        return cachedProjectName;
      }

      try {
        const absoluteDir = path.isAbsolute(projectsDir)
          ? projectsDir
          : path.join(process.cwd(), projectsDir);

        if (!fs.existsSync(absoluteDir)) {
          console.log('[ProjectsDataSource] Projects directory not found:', absoluteDir);
          return null;
        }

        const entries = fs.readdirSync(absoluteDir, { withFileTypes: true });
        const projectDirs = entries.filter((entry) => entry.isDirectory());

        if (projectDirs.length > 0) {
          // Return the first project (alphabetically)
          cachedProjectName = projectDirs.sort((a, b) =>
            a.name.localeCompare(b.name)
          )[0].name;
          cacheTime = Date.now();
          console.log('[ProjectsDataSource] Found project:', cachedProjectName);
          return cachedProjectName;
        }

        console.log('[ProjectsDataSource] No projects found in:', absoluteDir);
        return null;
      } catch (error) {
        console.error('[ProjectsDataSource] Error scanning projects:', error);
        return null;
      }
    },
  };
}

/**
 * Data source for resolving [name] in /settings/projects/[name]/* routes.
 * Uses the same project directory as the main projects data source.
 */
export function createSettingsProjectDataSource(
  projectsDir: string = DEFAULT_PROJECTS_DIR
): DynamicRouteDataSource {
  const baseSource = createProjectsDataSource(projectsDir);

  return {
    ...baseSource,
    // Match paths that are exactly /settings/projects or /settings/projects/
    parentPathPattern: /^\/settings\/projects\/?$/,
    priority: 90, // Slightly lower priority than main projects route
  };
}

/**
 * Get all available project names.
 * Useful for resolving multiple project routes or for validation.
 */
export function getProjectNames(
  projectsDir: string = DEFAULT_PROJECTS_DIR
): string[] {
  try {
    const absoluteDir = path.isAbsolute(projectsDir)
      ? projectsDir
      : path.join(process.cwd(), projectsDir);

    if (!fs.existsSync(absoluteDir)) {
      return [];
    }

    const entries = fs.readdirSync(absoluteDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    console.error('[ProjectsDataSource] Error getting project names:', error);
    return [];
  }
}
