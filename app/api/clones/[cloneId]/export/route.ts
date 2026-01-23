/**
 * Clone Export API Route
 *
 * Handles exporting a clone to a standalone project.
 *
 * @module designforge/app/api/clones/[cloneId]/export/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { resolve } from 'path';
import { getCloneManager, migrateClone } from '../../../../../lib/clone';
import { z } from 'zod';

type RouteParams = { params: Promise<{ cloneId: string }> };

// Validation schema for export
const ExportSchema = z.object({
  projectName: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/, 'Project name must be lowercase with hyphens only'),
  outputPath: z.string().optional(), // If not provided, exports to ../{projectName}
  includeGit: z.boolean().optional().default(true),
  includeReadme: z.boolean().optional().default(true),
  includeDeployment: z.boolean().optional().default(true),
});

/**
 * POST /api/clones/[cloneId]/export - Export clone to standalone project
 *
 * Request body:
 * - projectName: string - Name for the exported project
 * - outputPath: string (optional) - Custom output path
 * - includeGit: boolean - Initialize git repo (default: true)
 * - includeReadme: boolean - Generate README (default: true)
 * - includeDeployment: boolean - Include Vercel config (default: true)
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const { cloneId } = await params;

  try {
    const cloneManager = await getCloneManager();
    const cloneState = cloneManager.getClone(cloneId);

    if (!cloneState) {
      return NextResponse.json(
        {
          success: false,
          error: 'Clone not found',
          timestamp: new Date().toISOString(),
        },
        { status: 404 }
      );
    }

    // Check if clone is ready for export
    if (cloneState.metadata.status !== 'ready') {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot export clone. Status must be 'ready', current: ${cloneState.metadata.status}`,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Check if generated project exists
    if (!cloneState.generatedProject) {
      return NextResponse.json(
        {
          success: false,
          error: 'No generated project found. Clone may need to be regenerated.',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    // Parse and validate body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid JSON body',
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const validationResult = ExportSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Validation failed',
          details: validationResult.error.issues,
          timestamp: new Date().toISOString(),
        },
        { status: 400 }
      );
    }

    const { projectName, outputPath, includeGit, includeReadme, includeDeployment } = validationResult.data;

    // Determine output directory
    const outputDir = outputPath || resolve('..', projectName);

    // Run migration
    const migrationResult = await migrateClone(cloneState, projectName, {
      outputDir,
      initGit: includeGit,
      includeReadme,
      includeDeployment,
    });

    if (!migrationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: migrationResult.error || 'Migration failed',
          warnings: migrationResult.warnings,
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Clone exported successfully',
      result: migrationResult,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error exporting clone ${cloneId}:`, error);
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
