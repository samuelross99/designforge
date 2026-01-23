import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import type { BrandKit, BrandKitColor, BrandKitTypography } from '../../../../lib/types/brand-kit';
import { createEmptyBrandKit, BrandKitSchema, ColorRoleSchema } from '../../../../lib/types/brand-kit';

const BRAND_KITS_DIR = path.join(process.cwd(), 'qa', 'brand-kits');

function ensureBrandKitsDir(): void {
  if (!fs.existsSync(BRAND_KITS_DIR)) {
    fs.mkdirSync(BRAND_KITS_DIR, { recursive: true });
  }
}

function getBrandKitDir(id: string): string {
  return path.join(BRAND_KITS_DIR, id);
}

function saveBrandKit(brandKit: BrandKit): void {
  const kitDir = getBrandKitDir(brandKit.id);
  const filePath = path.join(kitDir, 'brand-kit.json');

  if (!fs.existsSync(kitDir)) {
    fs.mkdirSync(kitDir, { recursive: true });
  }

  // Create subdirectories
  const subDirs = ['assets', 'history', 'sources'];
  for (const dir of subDirs) {
    const subDirPath = path.join(kitDir, dir);
    if (!fs.existsSync(subDirPath)) {
      fs.mkdirSync(subDirPath, { recursive: true });
    }
  }

  fs.writeFileSync(filePath, JSON.stringify(brandKit, null, 2));
}

function generateId(): string {
  return `brand-kit-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function generateColorId(): string {
  return `color-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function generateTypoId(): string {
  return `typo-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Parse DesignForge native JSON format
 */
function parseDesignForgeJson(data: unknown): Partial<BrandKit> {
  // If it's already in our format, just return it
  const parsed = BrandKitSchema.safeParse(data);
  if (parsed.success) {
    return parsed.data;
  }

  // Otherwise, try to extract what we can
  const obj = data as Record<string, unknown>;
  return {
    name: typeof obj.name === 'string' ? obj.name : 'Imported Brand Kit',
    colors: Array.isArray(obj.colors) ? obj.colors : [],
    typography: Array.isArray(obj.typography) ? obj.typography : [],
    tone: Array.isArray(obj.tone) ? obj.tone : [],
    constraints: Array.isArray(obj.constraints) ? obj.constraints : [],
    preferences: Array.isArray(obj.preferences) ? obj.preferences : [],
  };
}

/**
 * Parse Figma Design Tokens format
 * Reference: https://www.figma.com/plugin-docs/figma-tokens/
 */
function parseFigmaTokens(data: unknown): Partial<BrandKit> {
  const colors: BrandKitColor[] = [];
  const typography: BrandKitTypography[] = [];

  const tokens = data as Record<string, unknown>;

  // Extract colors from various token structures
  const colorSources = ['colors', 'color', 'global.colors', 'primitives.colors'];
  for (const source of colorSources) {
    const colorTokens = getNestedValue(tokens, source);
    if (colorTokens && typeof colorTokens === 'object') {
      extractColorsFromTokens(colorTokens as Record<string, unknown>, colors);
    }
  }

  // Extract typography
  const typoSources = ['typography', 'fontStyles', 'global.typography'];
  for (const source of typoSources) {
    const typoTokens = getNestedValue(tokens, source);
    if (typoTokens && typeof typoTokens === 'object') {
      extractTypographyFromTokens(typoTokens as Record<string, unknown>, typography);
    }
  }

  return {
    name: 'Imported from Figma Tokens',
    colors,
    typography,
  };
}

/**
 * Parse Tailwind config format
 */
function parseTailwindConfig(data: unknown): Partial<BrandKit> {
  const colors: BrandKitColor[] = [];
  const obj = data as Record<string, unknown>;

  // Look for theme.colors or theme.extend.colors
  const colorConfig = getNestedValue(obj, 'theme.colors') ||
                      getNestedValue(obj, 'theme.extend.colors');

  if (colorConfig && typeof colorConfig === 'object') {
    extractTailwindColors(colorConfig as Record<string, unknown>, colors);
  }

  // Extract font family
  const typography: BrandKitTypography[] = [];
  const fontFamily = getNestedValue(obj, 'theme.fontFamily') ||
                     getNestedValue(obj, 'theme.extend.fontFamily');

  if (fontFamily && typeof fontFamily === 'object') {
    const fonts = fontFamily as Record<string, string | string[]>;
    for (const [role, value] of Object.entries(fonts)) {
      const family = Array.isArray(value) ? value[0] : value;
      typography.push({
        id: generateTypoId(),
        role,
        fontFamily: family,
        weight: '400',
        size: '16px',
        verified: false,
      });
    }
  }

  return {
    name: 'Imported from Tailwind Config',
    colors,
    typography,
  };
}

/**
 * Parse simple YAML-like format (basic key-value)
 */
function parseYamlLike(content: string): Partial<BrandKit> {
  const colors: BrandKitColor[] = [];
  const lines = content.split('\n');

  let currentSection = '';
  for (const line of lines) {
    const trimmed = line.trim();

    // Section headers
    if (trimmed.endsWith(':') && !trimmed.includes(' ')) {
      currentSection = trimmed.slice(0, -1).toLowerCase();
      continue;
    }

    // Color values
    if (currentSection === 'colors' && trimmed.includes(':')) {
      const match = trimmed.match(/^[\s-]*([^:]+):\s*['"]?(#[0-9A-Fa-f]{6})['"]?/);
      if (match) {
        colors.push({
          id: generateColorId(),
          name: match[1].trim(),
          hex: match[2],
          role: inferColorRole(match[1].trim()),
          verified: false,
        });
      }
    }
  }

  return {
    name: 'Imported Brand Kit',
    colors,
  };
}

/**
 * Helper: Get nested value from object
 */
function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = obj;

  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as object)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }

  return current;
}

/**
 * Helper: Extract colors from token structure
 */
function extractColorsFromTokens(
  tokens: Record<string, unknown>,
  colors: BrandKitColor[],
  prefix = ''
): void {
  for (const [key, value] of Object.entries(tokens)) {
    const name = prefix ? `${prefix}-${key}` : key;

    if (typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value)) {
      colors.push({
        id: generateColorId(),
        name,
        hex: value,
        role: inferColorRole(name),
        verified: false,
      });
    } else if (typeof value === 'object' && value !== null) {
      const obj = value as Record<string, unknown>;
      // Check for $value (Figma tokens format)
      if (obj.$value && typeof obj.$value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(obj.$value)) {
        colors.push({
          id: generateColorId(),
          name,
          hex: obj.$value,
          role: inferColorRole(name),
          verified: false,
        });
      } else {
        // Recurse into nested objects
        extractColorsFromTokens(obj, colors, name);
      }
    }
  }
}

/**
 * Helper: Extract Tailwind colors
 */
function extractTailwindColors(
  colorConfig: Record<string, unknown>,
  colors: BrandKitColor[],
  prefix = ''
): void {
  for (const [key, value] of Object.entries(colorConfig)) {
    const name = prefix ? `${prefix}-${key}` : key;

    if (typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value)) {
      colors.push({
        id: generateColorId(),
        name,
        hex: value,
        role: inferColorRole(name),
        verified: false,
      });
    } else if (typeof value === 'object' && value !== null) {
      // Tailwind color scales (e.g., blue: { 100: '#...', 500: '#...', ... })
      extractTailwindColors(value as Record<string, unknown>, colors, name);
    }
  }
}

/**
 * Helper: Extract typography from tokens
 */
function extractTypographyFromTokens(
  tokens: Record<string, unknown>,
  typography: BrandKitTypography[]
): void {
  for (const [key, value] of Object.entries(tokens)) {
    if (typeof value === 'object' && value !== null) {
      const obj = value as Record<string, unknown>;
      typography.push({
        id: generateTypoId(),
        role: key,
        fontFamily: String(obj.fontFamily || obj.$value?.fontFamily || 'Inter'),
        weight: String(obj.fontWeight || obj.$value?.fontWeight || '400'),
        size: String(obj.fontSize || obj.$value?.fontSize || '16px'),
        lineHeight: obj.lineHeight ? String(obj.lineHeight) : undefined,
        letterSpacing: obj.letterSpacing ? String(obj.letterSpacing) : undefined,
        verified: false,
      });
    }
  }
}

/**
 * Helper: Infer color role from name
 */
function inferColorRole(name: string): BrandKitColor['role'] {
  const lower = name.toLowerCase();

  if (lower.includes('primary')) return 'primary';
  if (lower.includes('secondary')) return 'secondary';
  if (lower.includes('accent')) return 'accent';
  if (lower.includes('neutral') || lower.includes('gray') || lower.includes('grey')) return 'neutral';
  if (lower.includes('background') || lower.includes('bg')) return 'background';
  if (lower.includes('surface')) return 'surface';
  if (lower.includes('text') || lower.includes('foreground')) return 'text';
  if (lower.includes('success') || lower.includes('error') || lower.includes('warning') || lower.includes('info')) {
    return 'semantic';
  }

  return 'primary';
}

/**
 * POST /api/brand-kits/import
 * Import a brand kit from file
 * Expects multipart/form-data with: file, name (optional)
 */
export async function POST(request: NextRequest) {
  try {
    ensureBrandKitsDir();

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const customName = formData.get('name') as string | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // Read file content
    const content = await file.text();
    const filename = file.name.toLowerCase();

    let parsedData: Partial<BrandKit>;
    let importFormat: 'json' | 'yaml' | 'figma-tokens' | 'tailwind';

    try {
      if (filename.endsWith('.json')) {
        const jsonData = JSON.parse(content);

        // Detect format type
        if (jsonData.$schema || jsonData.global || jsonData.$metadata) {
          // Figma tokens format
          parsedData = parseFigmaTokens(jsonData);
          importFormat = 'figma-tokens';
        } else if (jsonData.theme || jsonData.content || jsonData.plugins) {
          // Tailwind config format
          parsedData = parseTailwindConfig(jsonData);
          importFormat = 'tailwind';
        } else {
          // Assume DesignForge or generic JSON
          parsedData = parseDesignForgeJson(jsonData);
          importFormat = 'json';
        }
      } else if (filename.endsWith('.yaml') || filename.endsWith('.yml')) {
        // Simple YAML parsing (basic format)
        parsedData = parseYamlLike(content);
        importFormat = 'yaml';
      } else {
        return NextResponse.json(
          { success: false, error: 'Unsupported file format. Use .json or .yaml' },
          { status: 400 }
        );
      }
    } catch (parseError) {
      console.error('[Import API] Parse error:', parseError);
      return NextResponse.json(
        { success: false, error: 'Failed to parse file content' },
        { status: 400 }
      );
    }

    // Create brand kit from parsed data
    const name = customName || parsedData.name || 'Imported Brand Kit';
    const brandKit = createEmptyBrandKit(name, 'file');

    // Merge parsed data
    Object.assign(brandKit, {
      colors: parsedData.colors || [],
      typography: parsedData.typography || [],
      tone: parsedData.tone || [],
      constraints: parsedData.constraints || [],
      preferences: parsedData.preferences || [],
      metadata: {
        source: 'file',
        importFormat,
        importFilename: file.name,
      },
    });

    // Validate
    const validation = BrandKitSchema.safeParse(brandKit);
    if (!validation.success) {
      console.error('[Import API] Validation error:', validation.error);
      return NextResponse.json(
        {
          success: false,
          error: 'Imported data validation failed',
          details: validation.error.issues,
        },
        { status: 400 }
      );
    }

    // Save
    saveBrandKit(brandKit);

    return NextResponse.json({
      success: true,
      data: brandKit,
      summary: {
        colorsImported: brandKit.colors.length,
        typographyImported: brandKit.typography.length,
        format: importFormat,
      },
    });
  } catch (error) {
    console.error('[Import API] Error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to import brand kit' },
      { status: 500 }
    );
  }
}
