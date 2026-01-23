import { NextRequest, NextResponse } from 'next/server';
import {
  suggestColors,
  type SuggestionContext,
  type DesignPhase,
} from '../../../../lib/brand-kit/claude-integration';
import type { BrandKit } from '../../../../lib/types/brand-kit';
import * as fs from 'fs';
import * as path from 'path';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function loadBrandKit(id: string): BrandKit | null {
  const filePath = path.join(BRAND_KITS_DIR, id, 'brand-kit.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[Claude API] Failed to load brand kit ${id}:`, error);
  }
  return null;
}

/**
 * POST /api/claude/suggest-colors
 *
 * Suggests colors for Claude Code to use during design workflows.
 * This endpoint is designed to be called by Claude Code when it needs
 * color suggestions that fit the brand kit and accessibility requirements.
 *
 * @example
 * ```json
 * {
 *   "brandKitId": "my-brand-kit-id",
 *   "phase": "design_recommendations",
 *   "purpose": "error state indicator",
 *   "accessibility": "AA",
 *   "numSuggestions": 3,
 *   "colorRole": "danger"
 * }
 * ```
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      brandKitId,
      phase = 'design_recommendations',
      purpose,
      constraints,
      accessibility = 'AA',
      lockedColors,
      numSuggestions = 3,
      colorRole = 'accent',
      temperature = 1.2,
    } = body;

    // Validate phase
    const validPhases: DesignPhase[] = [
      'initial',
      'design_recommendations',
      'enhanced_recommendations',
      'designer',
      'review',
    ];
    if (!validPhases.includes(phase)) {
      return NextResponse.json(
        { success: false, error: `Invalid phase. Must be one of: ${validPhases.join(', ')}` },
        { status: 400 }
      );
    }

    // Load brand kit if ID provided
    let brandKit: BrandKit | undefined;
    if (brandKitId) {
      const loaded = loadBrandKit(brandKitId);
      if (loaded) {
        brandKit = loaded;
      }
    }

    // Build context
    const context: SuggestionContext = {
      brandKit,
      lockedColors,
      phase,
      purpose,
      constraints,
      accessibility: accessibility === 'none' ? 'none' : accessibility,
    };

    // Generate suggestions
    const suggestions = await suggestColors(context, {
      numSuggestions,
      colorRole,
      temperature,
    });

    return NextResponse.json({
      success: true,
      data: {
        suggestions,
        context: {
          phase,
          purpose,
          accessibility,
          brandKitUsed: !!brandKit,
        },
        usage: {
          description: 'Color suggestions based on your brand kit and requirements',
          applyWith: 'Use the hex values in your design implementation',
        },
      },
    });
  } catch (error) {
    console.error('[Claude API] Error suggesting colors:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate color suggestions' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/claude/suggest-colors
 *
 * Returns documentation on how to use this endpoint
 */
export async function GET() {
  return NextResponse.json({
    success: true,
    endpoint: '/api/claude/suggest-colors',
    method: 'POST',
    description: 'Generate AI-powered color suggestions for design workflows',
    parameters: {
      brandKitId: {
        type: 'string',
        required: false,
        description: 'ID of the brand kit to use as context',
      },
      phase: {
        type: 'string',
        required: false,
        default: 'design_recommendations',
        options: ['initial', 'design_recommendations', 'enhanced_recommendations', 'designer', 'review'],
        description: 'Current design workflow phase',
      },
      purpose: {
        type: 'string',
        required: false,
        description: 'What the color will be used for (e.g., "error indicator", "CTA button")',
      },
      accessibility: {
        type: 'string',
        required: false,
        default: 'AA',
        options: ['AA', 'AAA', 'none'],
        description: 'WCAG accessibility requirement',
      },
      numSuggestions: {
        type: 'number',
        required: false,
        default: 3,
        description: 'Number of color suggestions to return',
      },
      colorRole: {
        type: 'string',
        required: false,
        default: 'accent',
        description: 'Role of the color (e.g., "accent", "danger", "success")',
      },
      temperature: {
        type: 'number',
        required: false,
        default: 1.2,
        description: 'Creativity level (0.5-2.0). Higher = more creative',
      },
    },
    example: {
      request: {
        brandKitId: 'my-brand-kit',
        phase: 'design_recommendations',
        purpose: 'error state indicator',
        accessibility: 'AA',
        colorRole: 'danger',
      },
      response: {
        success: true,
        data: {
          suggestions: [
            {
              hex: '#DC2626',
              name: 'Red Danger',
              role: 'danger',
              reasoning: 'Complements your existing brand colors, meets WCAG AA, suitable for error state indicator.',
              wcagContrast: {
                againstWhite: 4.63,
                againstBlack: 4.53,
                meetsAA: true,
                meetsAAA: false,
              },
            },
          ],
        },
      },
    },
  });
}
