/**
 * Video Ideas Generation API
 *
 * Uses ClaudeRunner to analyze company context and generate
 * actionable video ideas for Remotion-based video creation.
 *
 * POST /api/projects/[name]/generate/remotion/ideas
 */

import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs/promises';
import * as path from 'path';
import {
  VideoIdeaGenerator,
  VideoIdeaGeneratorInput,
  VideoIdea,
  VideoAudience,
  VideoPurpose,
} from '@/lib/asset-generation/video-idea-generator';
import type {
  CompanyKnowledgeBase,
  ProjectKnowledgeBase,
  BrandGuidelines,
} from '@/lib/server/types';

// Data directory for projects
const DATA_DIR = path.join(process.cwd(), 'data', 'projects');

/**
 * Load company knowledge base
 */
async function loadCompanyKB(projectName: string): Promise<CompanyKnowledgeBase | undefined> {
  try {
    const kbPath = path.join(DATA_DIR, projectName, 'company-kb.json');
    const data = await fs.readFile(kbPath, 'utf-8');
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

/**
 * Load brand toolkit
 */
async function loadBrandToolkit(projectName: string): Promise<BrandGuidelines | undefined> {
  try {
    const brandPath = path.join(DATA_DIR, projectName, 'knowledge-base.json');
    const data = await fs.readFile(brandPath, 'utf-8');
    const kb: ProjectKnowledgeBase = JSON.parse(data);
    return kb.brand;
  } catch {
    return undefined;
  }
}

/**
 * Load inspirations
 */
async function loadInspirations(projectName: string): Promise<ProjectKnowledgeBase['inspirations'] | undefined> {
  try {
    const kbPath = path.join(DATA_DIR, projectName, 'knowledge-base.json');
    const data = await fs.readFile(kbPath, 'utf-8');
    const kb: ProjectKnowledgeBase = JSON.parse(data);
    return kb.inspirations;
  } catch {
    return undefined;
  }
}

/**
 * POST - Generate video ideas using AI analysis
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
): Promise<NextResponse> {
  try {
    const { name: projectName } = await params;

    // Parse request body
    const body = await request.json();
    const {
      websiteUrl,
      userRequirements,
      targetAudience,
      targetPurposes,
      maxIdeas = 5,
      includeCompanyKB = true,
      includeBrandToolkit = true,
    } = body as {
      websiteUrl?: string;
      userRequirements?: string;
      targetAudience?: VideoAudience[];
      targetPurposes?: VideoPurpose[];
      maxIdeas?: number;
      includeCompanyKB?: boolean;
      includeBrandToolkit?: boolean;
    };

    // Load context data in parallel
    const [companyKB, brandToolkit, inspirations] = await Promise.all([
      includeCompanyKB ? loadCompanyKB(projectName) : Promise.resolve(undefined),
      includeBrandToolkit ? loadBrandToolkit(projectName) : Promise.resolve(undefined),
      loadInspirations(projectName),
    ]);

    // Build input for generator
    const input: VideoIdeaGeneratorInput = {
      projectName,
      websiteUrl,
      companyKB,
      brandToolkit,
      inspirations,
      userRequirements,
      targetAudience,
      targetPurposes,
      maxIdeas,
    };

    // Generate ideas using Claude
    const generator = new VideoIdeaGenerator({ verbose: true });
    const result = await generator.generateIdeas(input);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error || 'Failed to generate video ideas',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      ideas: result.ideas,
      contextAnalysis: result.contextAnalysis,
      durationMs: result.durationMs,
    });
  } catch (error) {
    console.error('[API] Video idea generation error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate video ideas',
      },
      { status: 500 }
    );
  }
}

/**
 * GET - Get cached/saved video ideas for a project
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
): Promise<NextResponse> {
  try {
    const { name: projectName } = await params;

    // Load saved ideas
    const ideasPath = path.join(DATA_DIR, projectName, 'video-ideas.json');

    try {
      const data = await fs.readFile(ideasPath, 'utf-8');
      const saved = JSON.parse(data) as {
        ideas: VideoIdea[];
        contextAnalysis?: unknown;
        generatedAt: string;
      };

      return NextResponse.json({
        success: true,
        ...saved,
      });
    } catch {
      // No saved ideas yet
      return NextResponse.json({
        success: true,
        ideas: [],
        message: 'No video ideas generated yet',
      });
    }
  } catch (error) {
    console.error('[API] Get video ideas error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load video ideas',
      },
      { status: 500 }
    );
  }
}
