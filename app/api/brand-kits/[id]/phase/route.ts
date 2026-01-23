import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, DesignPhase, DesignPhaseRecord } from '../../../../../lib/types/brand-kit';
import { transitionToPhase, recordPhaseChange } from '../../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function getBrandKitFilePath(id: string): string {
  return path.join(BRAND_KITS_DIR, id, 'brand-kit.json');
}

function loadBrandKit(id: string): BrandKit | null {
  const filePath = getBrandKitFilePath(id);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[BrandKit Phase] Failed to load brand kit ${id}:`, error);
  }
  return null;
}

function saveBrandKit(id: string, brandKit: BrandKit): void {
  const filePath = getBrandKitFilePath(id);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

const VALID_PHASES: DesignPhase[] = [
  'initial',
  'design_recommendations',
  'enhanced_recommendations',
  'designer',
  'review',
];

const VALID_CHANGE_TYPES: DesignPhaseRecord['changes'][number]['type'][] = [
  'color_added',
  'color_modified',
  'color_removed',
  'typography_changed',
  'tone_updated',
  'constraint_added',
  'ai_suggestion_applied',
];

/**
 * GET /api/brand-kits/[id]/phase
 * Get current phase and phase history for a brand kit
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const brandKit = loadBrandKit(id);

    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        currentPhase: brandKit.currentPhase || 'initial',
        phaseHistory: brandKit.phaseHistory || [],
        availablePhases: VALID_PHASES,
        canTransitionTo: getAvailableTransitions(brandKit.currentPhase || 'initial'),
      },
    });
  } catch (error) {
    console.error('[BrandKit Phase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get phase information' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/brand-kits/[id]/phase
 * Transition to a new phase or record a change in current phase
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { action, phase, notes, changeType, changeDescription, aiSource } = body;

    const brandKit = loadBrandKit(id);
    if (!brandKit) {
      return NextResponse.json(
        { success: false, error: 'Brand kit not found' },
        { status: 404 }
      );
    }

    let updatedBrandKit: BrandKit;

    if (action === 'transition') {
      // Transition to a new phase
      if (!phase || !VALID_PHASES.includes(phase)) {
        return NextResponse.json(
          { success: false, error: `Invalid phase. Must be one of: ${VALID_PHASES.join(', ')}` },
          { status: 400 }
        );
      }

      const availableTransitions = getAvailableTransitions(brandKit.currentPhase || 'initial');
      if (!availableTransitions.includes(phase)) {
        return NextResponse.json(
          { success: false, error: `Cannot transition from ${brandKit.currentPhase} to ${phase}. Available transitions: ${availableTransitions.join(', ')}` },
          { status: 400 }
        );
      }

      updatedBrandKit = transitionToPhase(brandKit, phase, notes);
    } else if (action === 'record_change') {
      // Record a change in the current phase
      if (!changeType || !VALID_CHANGE_TYPES.includes(changeType)) {
        return NextResponse.json(
          { success: false, error: `Invalid changeType. Must be one of: ${VALID_CHANGE_TYPES.join(', ')}` },
          { status: 400 }
        );
      }

      if (!changeDescription) {
        return NextResponse.json(
          { success: false, error: 'changeDescription is required' },
          { status: 400 }
        );
      }

      updatedBrandKit = recordPhaseChange(brandKit, changeType, changeDescription, aiSource);
    } else {
      return NextResponse.json(
        { success: false, error: 'Invalid action. Must be "transition" or "record_change"' },
        { status: 400 }
      );
    }

    saveBrandKit(id, updatedBrandKit);

    return NextResponse.json({
      success: true,
      data: {
        currentPhase: updatedBrandKit.currentPhase,
        phaseHistory: updatedBrandKit.phaseHistory,
        message: action === 'transition'
          ? `Transitioned to ${phase} phase`
          : `Recorded ${changeType} change`,
      },
    });
  } catch (error) {
    console.error('[BrandKit Phase API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update phase' },
      { status: 500 }
    );
  }
}

/**
 * Get available phase transitions from current phase
 */
function getAvailableTransitions(currentPhase: DesignPhase): DesignPhase[] {
  const transitions: Record<DesignPhase, DesignPhase[]> = {
    initial: ['design_recommendations', 'designer'],
    design_recommendations: ['enhanced_recommendations', 'designer', 'review'],
    enhanced_recommendations: ['designer', 'review'],
    designer: ['review', 'design_recommendations'],
    review: ['initial', 'design_recommendations', 'designer'],
  };

  return transitions[currentPhase] || [];
}
