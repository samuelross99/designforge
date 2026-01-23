/**
 * Brand Asset Pipeline API
 *
 * Orchestrates the full AI filmmaking pipeline:
 * Nano Banana Pro (images) → Veo 3.1 (animation) → Remotion (composition)
 *
 * POST: Generate brand assets using the pipeline
 * GET: Get pipeline status and generated assets
 */

import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  CompanyKnowledgeBase,
  BrandGuidelines,
} from '../../../../../../lib/server/types';
import {
  BrandAssetPipeline,
  buildBrandContext,
  type PipelineInput,
  type BrandAssetType,
  type OutputResolution,
  type PipelineResult,
} from '../../../../../../lib/asset-generation/brand-asset-pipeline';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

// =============================================================================
// Helpers
// =============================================================================

function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'knowledge-base.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Brand Assets] Failed to load KB:`, error);
  }
  return null;
}

function loadCompanyKB(projectName: string): CompanyKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'company-kb.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Brand Assets] Failed to load company KB:`, error);
  }
  return null;
}

function loadBrandAssetSessions(projectName: string): BrandAssetSession[] {
  const filePath = path.join(getProjectPath(projectName), 'brand-asset-sessions.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Brand Assets] Failed to load sessions:`, error);
  }
  return [];
}

function saveBrandAssetSessions(projectName: string, sessions: BrandAssetSession[]): void {
  const projectDir = getProjectPath(projectName);
  const filePath = path.join(projectDir, 'brand-asset-sessions.json');

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(sessions, null, 2));
}

// =============================================================================
// Types
// =============================================================================

interface BrandAssetSession {
  id: string;
  name: string;
  projectName: string;
  assetType: BrandAssetType;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  progress: {
    stage: string;
    percent: number;
    message: string;
  };
  input: PipelineInput;
  result?: {
    success: boolean;
    totalDurationMs: number;
    estimatedCost: number;
    errors: Array<{ stage: string; error: string }>;
    remotionProps?: Record<string, unknown>;
  };
  generatedFiles: Array<{
    type: 'image' | 'video';
    stage: string;
    filename: string;
    filePath: string;
    mimeType: string;
    dimensions: { width: number; height: number };
  }>;
  createdAt: string;
  updatedAt: string;
}

// =============================================================================
// GET - List brand asset sessions
// =============================================================================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const sessions = loadBrandAssetSessions(decodedName);

    // Check for specific session query
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    if (sessionId) {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session) {
        return NextResponse.json(
          { success: false, error: 'Session not found' },
          { status: 404 }
        );
      }
      return NextResponse.json({
        success: true,
        data: session,
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        sessions,
        total: sessions.length,
      },
    });
  } catch (error) {
    console.error('[Brand Assets API] GET Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load sessions' },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Start brand asset pipeline
// =============================================================================

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const body = await request.json();

    const {
      sessionName,
      assetType,
      content,
      output,
      stages,
      useFastMode,
    } = body as {
      sessionName: string;
      assetType: BrandAssetType;
      content: PipelineInput['content'];
      output?: Partial<PipelineInput['output']>;
      stages?: PipelineInput['stages'];
      useFastMode?: boolean;
    };

    // Validate required fields
    if (!sessionName || !assetType) {
      return NextResponse.json(
        { success: false, error: 'sessionName and assetType are required' },
        { status: 400 }
      );
    }

    // Load project data
    const kb = loadKnowledgeBase(decodedName);
    const companyKB = loadCompanyKB(decodedName);

    if (!kb?.brand) {
      return NextResponse.json(
        { success: false, error: 'Brand toolkit not found. Please create one first.' },
        { status: 400 }
      );
    }

    // Build brand context
    const brandContext = buildBrandContext(kb.brand, companyKB || undefined);

    // Build pipeline input
    // Note: Video generation requires Vertex AI. Skip video stage by default
    // when using standard Gemini API (no GOOGLE_CLOUD_PROJECT configured).
    const useVertexAI = !!process.env.GOOGLE_CLOUD_PROJECT;
    const defaultStages: PipelineInput['stages'] = useVertexAI
      ? ['image-generation', 'video-animation', 'remotion-composition']
      : ['image-generation', 'remotion-composition']; // Skip video for standard Gemini API

    const pipelineInput: PipelineInput = {
      assetType,
      brandContext,
      content: content || {},
      output: {
        resolution: (output?.resolution || '1080p') as OutputResolution,
        aspectRatio: (output?.aspectRatio || '16:9') as '16:9' | '9:16' | '1:1',
        durationSeconds: output?.durationSeconds || 8,
        includeAudio: output?.includeAudio ?? true,
        seamlessLoop: output?.seamlessLoop ?? (assetType === 'testimonial-bg'),
      },
      stages: stages || defaultStages,
      useFastMode,
    };

    // Create session
    const session: BrandAssetSession = {
      id: `brand-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: sessionName,
      projectName: decodedName,
      assetType,
      status: 'generating',
      progress: {
        stage: 'initializing',
        percent: 0,
        message: 'Starting pipeline...',
      },
      input: pipelineInput,
      generatedFiles: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Save initial session state
    const sessions = loadBrandAssetSessions(decodedName);
    sessions.push(session);
    saveBrandAssetSessions(decodedName, sessions);

    // Execute pipeline asynchronously
    executePipeline(decodedName, session.id, pipelineInput).catch((error) => {
      console.error(`[Brand Assets] Pipeline failed for session ${session.id}:`, error);
    });

    return NextResponse.json({
      success: true,
      data: {
        session,
        message: 'Pipeline started. Poll GET endpoint for status.',
      },
    });
  } catch (error) {
    console.error('[Brand Assets API] POST Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to start pipeline' },
      { status: 500 }
    );
  }
}

// =============================================================================
// DELETE - Delete a session
// =============================================================================

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId');

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: 'sessionId is required' },
        { status: 400 }
      );
    }

    const sessions = loadBrandAssetSessions(decodedName);
    const sessionIndex = sessions.findIndex((s) => s.id === sessionId);

    if (sessionIndex === -1) {
      return NextResponse.json(
        { success: false, error: 'Session not found' },
        { status: 404 }
      );
    }

    const session = sessions[sessionIndex];

    // Delete generated files
    for (const file of session.generatedFiles) {
      const filePath = path.join(getProjectPath(decodedName), file.filePath);
      if (fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Ignore file deletion errors
        }
      }
    }

    // Delete session directory
    const sessionDir = path.join(
      getProjectPath(decodedName),
      'generated',
      'brand-assets',
      session.id
    );
    if (fs.existsSync(sessionDir)) {
      try {
        fs.rmSync(sessionDir, { recursive: true });
      } catch {
        // Ignore directory deletion errors
      }
    }

    // Remove session from list
    sessions.splice(sessionIndex, 1);
    saveBrandAssetSessions(decodedName, sessions);

    return NextResponse.json({
      success: true,
      message: 'Session deleted',
    });
  } catch (error) {
    console.error('[Brand Assets API] DELETE Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to delete session' },
      { status: 500 }
    );
  }
}

// =============================================================================
// Pipeline Execution (async)
// =============================================================================

async function executePipeline(
  projectName: string,
  sessionId: string,
  input: PipelineInput
): Promise<void> {
  const projectPath = getProjectPath(projectName);
  const pipeline = new BrandAssetPipeline({ verbose: true });

  try {
    const result = await pipeline.execute(input, (progress) => {
      // Update session progress
      const sessions = loadBrandAssetSessions(projectName);
      const session = sessions.find((s) => s.id === sessionId);
      if (session) {
        session.progress = {
          stage: progress.stage,
          percent: progress.progress,
          message: progress.message,
        };
        session.updatedAt = new Date().toISOString();
        saveBrandAssetSessions(projectName, sessions);
      }
    });

    // Save generated assets to files
    const generatedDir = path.join(projectPath, 'generated', 'brand-assets', sessionId);
    if (!fs.existsSync(generatedDir)) {
      fs.mkdirSync(generatedDir, { recursive: true });
    }

    const generatedFiles: BrandAssetSession['generatedFiles'] = [];

    // Save image assets
    const imageAssets = result.assets.get('image-generation') || [];
    for (const asset of imageAssets) {
      const ext = asset.mimeType.includes('png') ? 'png' : 'jpg';
      const filename = `${asset.id}.${ext}`;
      const filePath = path.join('generated', 'brand-assets', sessionId, filename);
      const fullPath = path.join(projectPath, filePath);

      fs.writeFileSync(fullPath, asset.data);

      generatedFiles.push({
        type: 'image',
        stage: asset.stage,
        filename,
        filePath,
        mimeType: asset.mimeType,
        dimensions: asset.dimensions,
      });
    }

    // Save video assets
    const videoAssets = result.assets.get('video-animation') || [];
    for (const asset of videoAssets) {
      const filename = `${asset.id}.mp4`;
      const filePath = path.join('generated', 'brand-assets', sessionId, filename);
      const fullPath = path.join(projectPath, filePath);

      fs.writeFileSync(fullPath, asset.data);

      generatedFiles.push({
        type: 'video',
        stage: asset.stage,
        filename,
        filePath,
        mimeType: asset.mimeType,
        dimensions: asset.dimensions,
      });
    }

    // Update session with results
    const sessions = loadBrandAssetSessions(projectName);
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      session.status = result.success ? 'completed' : 'failed';
      session.progress = {
        stage: 'complete',
        percent: 100,
        message: result.success ? 'Pipeline completed successfully' : 'Pipeline failed',
      };
      session.result = {
        success: result.success,
        totalDurationMs: result.totalDurationMs,
        estimatedCost: result.estimatedCost,
        errors: result.errors,
        remotionProps: result.remotionProps as Record<string, unknown>,
      };
      session.generatedFiles = generatedFiles;
      session.updatedAt = new Date().toISOString();
      saveBrandAssetSessions(projectName, sessions);
    }
  } catch (error) {
    // Update session with error
    const sessions = loadBrandAssetSessions(projectName);
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      session.status = 'failed';
      session.progress = {
        stage: 'error',
        percent: 0,
        message: error instanceof Error ? error.message : 'Pipeline execution failed',
      };
      session.updatedAt = new Date().toISOString();
      saveBrandAssetSessions(projectName, sessions);
    }
  }
}
