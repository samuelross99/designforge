/**
 * Clone Import to Run API Route
 *
 * Handles importing a clone into a DesignForge run.
 *
 * @module designforge/app/api/clones/[cloneId]/import-to-run/route
 */

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getCloneManager } from '../../../../../lib/clone';
import { importCloneToRun } from '../../../../../lib/clone/integration';

type RouteParams = { params: Promise<{ cloneId: string }> };

// Validation schema for import request
const ImportToRunSchema = z.object({
  projectName: z.string().min(1).max(100).optional(),
  mode: z.enum(['smoke', 'review', 'audit']).optional().default('review'),
  skipDesignGeneration: z.boolean().optional().default(false),
  conversionOptions: z.object({
    includeCopy: z.boolean().optional(),
    includeImages: z.boolean().optional(),
    includeForms: z.boolean().optional(),
    generatePlaceholders: z.boolean().optional(),
  }).optional(),
});

/**
 * POST /api/clones/[cloneId]/import-to-run - Import clone to a DesignForge run
 *
 * Request body:
 * - projectName: string (optional) - Custom project name
 * - mode: string (optional) - Run mode: 'smoke' | 'quick' | 'full' | 'deep'
 * - skipDesignGeneration: boolean (optional) - Skip design conversion
 * - conversionOptions: object (optional) - Options for design conversion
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

    // Check if clone is ready for import
    if (cloneState.metadata.status !== 'ready') {
      return NextResponse.json(
        {
          success: false,
          error: `Cannot import clone. Status must be 'ready', current: ${cloneState.metadata.status}`,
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
      // Empty body is OK, use defaults
      body = {};
    }

    const validationResult = ImportToRunSchema.safeParse(body);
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

    const { projectName, mode, skipDesignGeneration, conversionOptions } = validationResult.data;

    // Import clone to run
    const importResult = await importCloneToRun({
      cloneState,
      projectName,
      mode,
      skipDesignGeneration,
      conversionOptions,
    });

    if (!importResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: importResult.error || 'Import failed',
          warnings: importResult.warnings,
          timestamp: new Date().toISOString(),
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Clone imported to run successfully',
      runId: importResult.runId,
      pageDesignsCount: importResult.pageDesignsCount,
      warnings: importResult.warnings,
      links: {
        run: `/api/runs/${importResult.runId}`,
        runUI: `/runs/${importResult.runId}`,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`[Clones API] Error importing clone ${cloneId} to run:`, error);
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
