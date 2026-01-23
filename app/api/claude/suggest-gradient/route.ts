import { NextRequest, NextResponse } from 'next/server';
import {
  suggestGradient,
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
 * POST /api/claude/suggest-gradient
 *
 * Suggests gradients for Claude Code to use during design workflows.
 * Generates gradients that complement the brand kit colors.
 *
 * @example
 * ```json
 * {
 *   "brandKitId": "my-brand-kit-id",
 *   "purpose": "hero section background",
 *   "numColors": 3,
 *   "type": "linear",
 *   "angle": 135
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
      numColors = 3,
      type = 'linear',
      angle = 135,
    } = body;

    // Validate type
    if (type !== 'linear' && type !== 'radial') {
      return NextResponse.json(
        { success: false, error: 'type must be "linear" or "radial"' },
        { status: 400 }
      );
    }

    // Validate numColors
    if (numColors < 2 || numColors > 10) {
      return NextResponse.json(
        { success: false, error: 'numColors must be between 2 and 10' },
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
      phase: phase as DesignPhase,
      purpose,
      accessibility: 'none', // Gradients don't have the same accessibility concerns
    };

    // Generate suggestions
    const suggestions = await suggestGradient(context, {
      numColors,
      type,
      angle,
    });

    return NextResponse.json({
      success: true,
      data: {
        suggestions,
        context: {
          phase,
          purpose,
          brandKitUsed: !!brandKit,
        },
        usage: {
          description: 'Gradient suggestions for your design',
          applyWith: 'Use the css property directly in your styles',
          tailwindHelper: suggestions.map(s => ({
            colors: s.colors,
            tailwindClass: generateTailwindGradientClass(s.colors, s.type, s.angle),
          })),
        },
      },
    });
  } catch (error) {
    console.error('[Claude API] Error suggesting gradient:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate gradient suggestions' },
      { status: 500 }
    );
  }
}

/**
 * Helper to generate Tailwind gradient classes
 */
function generateTailwindGradientClass(
  colors: string[],
  type: 'linear' | 'radial',
  angle: number
): string {
  const direction = angleToTailwindDirection(angle);

  if (type === 'radial') {
    return `bg-[radial-gradient(circle,${colors.join(',')})]`;
  }

  // For 2 colors, use standard Tailwind gradient
  if (colors.length === 2) {
    return `bg-gradient-to-${direction} from-[${colors[0]}] to-[${colors[1]}]`;
  }

  // For 3 colors, add via
  if (colors.length === 3) {
    return `bg-gradient-to-${direction} from-[${colors[0]}] via-[${colors[1]}] to-[${colors[2]}]`;
  }

  // For more colors, use arbitrary value
  return `bg-[linear-gradient(${angle}deg,${colors.join(',')})]`;
}

function angleToTailwindDirection(angle: number): string {
  // Normalize angle
  angle = ((angle % 360) + 360) % 360;

  if (angle >= 337.5 || angle < 22.5) return 'r';
  if (angle >= 22.5 && angle < 67.5) return 'br';
  if (angle >= 67.5 && angle < 112.5) return 'b';
  if (angle >= 112.5 && angle < 157.5) return 'bl';
  if (angle >= 157.5 && angle < 202.5) return 'l';
  if (angle >= 202.5 && angle < 247.5) return 'tl';
  if (angle >= 247.5 && angle < 292.5) return 't';
  return 'tr';
}

/**
 * GET /api/claude/suggest-gradient
 *
 * Returns documentation on how to use this endpoint
 */
export async function GET() {
  return NextResponse.json({
    success: true,
    endpoint: '/api/claude/suggest-gradient',
    method: 'POST',
    description: 'Generate AI-powered gradient suggestions for design workflows',
    parameters: {
      brandKitId: {
        type: 'string',
        required: false,
        description: 'ID of the brand kit to use as context',
      },
      purpose: {
        type: 'string',
        required: false,
        description: 'What the gradient will be used for (e.g., "hero background", "CTA button")',
      },
      numColors: {
        type: 'number',
        required: false,
        default: 3,
        min: 2,
        max: 10,
        description: 'Number of colors in the gradient',
      },
      type: {
        type: 'string',
        required: false,
        default: 'linear',
        options: ['linear', 'radial'],
        description: 'Type of gradient',
      },
      angle: {
        type: 'number',
        required: false,
        default: 135,
        description: 'Angle for linear gradients (0-360 degrees)',
      },
    },
    example: {
      request: {
        brandKitId: 'my-brand-kit',
        purpose: 'hero section background',
        numColors: 3,
        type: 'linear',
        angle: 135,
      },
      response: {
        success: true,
        data: {
          suggestions: [
            {
              colors: ['#3B82F6', '#8B5CF6', '#EC4899'],
              angle: 135,
              type: 'linear',
              css: 'linear-gradient(135deg, #3B82F6, #8B5CF6, #EC4899)',
              reasoning: 'A 3-color linear gradient based on your brand palette.',
            },
          ],
        },
      },
    },
  });
}
