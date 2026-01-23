import { NextRequest, NextResponse } from 'next/server';
import {
  generatePalettes,
  generateFromPreset,
  generateAccessiblePalette,
  getAvailablePresets,
  type GeneratePaletteOptions,
} from '../../../../lib/brand-kit/huemint-client';

/**
 * GET /api/brand-kits/inspire
 * Get available presets for inspiration
 */
export async function GET() {
  try {
    const presets = getAvailablePresets();

    return NextResponse.json({
      success: true,
      data: {
        presets,
        modes: ['transformer', 'diffusion', 'random'],
        temperatureRange: { min: 0, max: 2.4 },
        colorCountRange: { min: 2, max: 12 },
      },
    });
  } catch (error) {
    console.error('[Inspire API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to get presets' },
      { status: 500 }
    );
  }
}

// Color bias hue ranges for biasing palette generation
const COLOR_BIAS_HUES: Record<string, [number, number]> = {
  red: [350, 10],
  orange: [15, 45],
  yellow: [45, 65],
  green: [90, 150],
  cyan: [170, 200],
  blue: [210, 250],
  violet: [260, 290],
  pink: [320, 350],
};

/**
 * POST /api/brand-kits/inspire
 * Generate color palettes using Huemint
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      mode = 'transformer',
      numColors = 5,
      temperature = 1.0,
      numResults = 10,
      lockedColors,
      adjacency,
      contrastLevel = 'medium',
      preset,
      accessible = false,
      colorBias,
    } = body;

    // Validate inputs
    if (numColors < 2 || numColors > 12) {
      return NextResponse.json(
        { success: false, error: 'numColors must be between 2 and 12' },
        { status: 400 }
      );
    }

    if (temperature < 0 || temperature > 2.4) {
      return NextResponse.json(
        { success: false, error: 'temperature must be between 0 and 2.4' },
        { status: 400 }
      );
    }

    const maxResults = mode === 'diffusion' ? 5 : 50;
    if (numResults < 1 || numResults > maxResults) {
      return NextResponse.json(
        { success: false, error: `numResults must be between 1 and ${maxResults} for ${mode} mode` },
        { status: 400 }
      );
    }

    // Validate locked colors if provided
    if (lockedColors) {
      for (const color of lockedColors) {
        if (color && color !== '-' && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
          return NextResponse.json(
            { success: false, error: `Invalid hex color: ${color}` },
            { status: 400 }
          );
        }
      }
    }

    let palettes;

    if (accessible) {
      // Generate accessible palette with high contrast
      palettes = await generateAccessiblePalette({
        mode,
        numColors,
        temperature,
        numResults,
        lockedColors,
      });
    } else if (preset) {
      // Generate from preset
      palettes = await generateFromPreset(preset, {
        mode,
        temperature,
        numResults,
        lockedColors,
      });
    } else {
      // Custom generation
      const options: GeneratePaletteOptions = {
        mode,
        numColors,
        temperature,
        numResults,
        lockedColors,
        adjacency,
        contrastLevel,
      };

      // If color bias is set, lock the first accent color to that hue family
      if (colorBias && COLOR_BIAS_HUES[colorBias]) {
        const [hueStart, hueEnd] = COLOR_BIAS_HUES[colorBias];
        // Generate a random hue within the bias range
        let hue: number;
        if (hueStart > hueEnd) {
          // Wraps around (e.g., red: 350-10)
          hue = Math.random() > 0.5
            ? Math.floor(Math.random() * (360 - hueStart) + hueStart)
            : Math.floor(Math.random() * hueEnd);
        } else {
          hue = Math.floor(Math.random() * (hueEnd - hueStart) + hueStart);
        }

        // Convert HSL to hex (with high saturation and medium lightness for vibrant colors)
        const biasColor = hslToHex(hue, 70, 50);

        // Lock this color in one of the accent positions (not background)
        const biasedLockedColors = lockedColors ? [...lockedColors] : Array(numColors).fill('-');
        // Find first unlocked position after background (position 0)
        const biasPosition = Math.min(2, numColors - 1); // Usually position 2 is first accent
        if (biasedLockedColors[biasPosition] === '-' || !biasedLockedColors[biasPosition]) {
          biasedLockedColors[biasPosition] = biasColor;
        }
        options.lockedColors = biasedLockedColors;
      }

      palettes = await generatePalettes(options);
    }

    return NextResponse.json({
      success: true,
      data: {
        palettes,
        count: palettes.length,
        settings: {
          mode,
          numColors: preset ? palettes[0]?.colors.length : numColors,
          temperature,
          preset,
          accessible,
        },
      },
    });
  } catch (error) {
    console.error('[Inspire API] Error generating palettes:', error);

    // Check if it's a Huemint API error
    if (error instanceof Error && error.message.includes('Huemint API error')) {
      return NextResponse.json(
        { success: false, error: 'Huemint API is temporarily unavailable. Please try again later.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to generate palettes' },
      { status: 500 }
    );
  }
}

/**
 * Convert HSL values to hex color
 */
function hslToHex(h: number, s: number, l: number): string {
  s /= 100;
  l /= 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0, g = 0, b = 0;

  if (h >= 0 && h < 60) {
    r = c; g = x; b = 0;
  } else if (h >= 60 && h < 120) {
    r = x; g = c; b = 0;
  } else if (h >= 120 && h < 180) {
    r = 0; g = c; b = x;
  } else if (h >= 180 && h < 240) {
    r = 0; g = x; b = c;
  } else if (h >= 240 && h < 300) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }

  const toHex = (n: number) => {
    const hex = Math.round((n + m) * 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
