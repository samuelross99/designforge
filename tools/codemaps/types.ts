/**
 * Codemaps Types
 *
 * Zod schemas and TypeScript types for codemap generation.
 */

import { z } from 'zod';

/**
 * Directory entry in the codebase.
 */
export const DirectoryEntrySchema = z.object({
  path: z.string(),
  name: z.string(),
  type: z.enum(['file', 'directory']),
  children: z.array(z.lazy(() => DirectoryEntrySchema)).optional(),
});
export type DirectoryEntry = z.infer<typeof DirectoryEntrySchema>;

/**
 * Export extracted from a file.
 */
export const FileExportSchema = z.object({
  name: z.string(),
  type: z.enum(['function', 'class', 'const', 'type', 'interface', 'default']),
  line: z.number().optional(),
});
export type FileExport = z.infer<typeof FileExportSchema>;

/**
 * File analysis result.
 */
export const FileAnalysisSchema = z.object({
  path: z.string(),
  exports: z.array(FileExportSchema),
  imports: z.array(z.string()).optional(),
  size: z.number(),
  lines: z.number(),
});
export type FileAnalysis = z.infer<typeof FileAnalysisSchema>;

/**
 * Agent mapping entry.
 */
export const AgentMappingSchema = z.object({
  name: z.string(),
  file: z.string(),
  skills: z.array(z.string()),
  description: z.string().optional(),
});
export type AgentMapping = z.infer<typeof AgentMappingSchema>;

/**
 * API route entry.
 */
export const ApiRouteSchema = z.object({
  route: z.string(),
  file: z.string(),
  methods: z.array(z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])),
});
export type ApiRoute = z.infer<typeof ApiRouteSchema>;

/**
 * Codemap manifest for tracking freshness.
 */
export const CodemapManifestSchema = z.object({
  version: z.string(),
  generated: z.string().datetime(),
  commit: z.string().optional(),
  files: z.array(z.object({
    name: z.string(),
    path: z.string(),
    checksum: z.string(),
  })),
});
export type CodemapManifest = z.infer<typeof CodemapManifestSchema>;

/**
 * Generation options.
 */
export interface GenerateOptions {
  projectRoot: string;
  outputDir: string;
  verbose?: boolean;
}

/**
 * Diff result.
 */
export interface DiffResult {
  added: string[];
  removed: string[];
  modified: string[];
  unchanged: string[];
}
