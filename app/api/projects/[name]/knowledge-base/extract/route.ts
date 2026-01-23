import { NextRequest, NextResponse } from 'next/server';
import * as fs from 'fs';
import * as path from 'path';
import { BrandExtractor } from '../../../../../../lib/agents/brand-extractor';
import type { ProjectKnowledgeBase, BrandGuidelines, BrandColor, BrandTypography } from '../../../../../../lib/server/types';
import { createEmptyKnowledgeBase, createEmptyBrandGuidelines } from '../../../../../../lib/server/types';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Get the knowledge base JSON file path
 */
function getKnowledgeBaseFilePath(projectName: string): string {
  return path.join(getProjectPath(projectName), 'knowledge-base.json');
}

/**
 * Load a project's knowledge base from disk
 */
function loadKnowledgeBase(projectName: string): ProjectKnowledgeBase | null {
  const filePath = getKnowledgeBaseFilePath(projectName);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[KnowledgeBase] Failed to load KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Save a project's knowledge base to disk
 */
function saveKnowledgeBase(kb: ProjectKnowledgeBase): void {
  const projectDir = getProjectPath(kb.projectName);
  const filePath = getKnowledgeBaseFilePath(kb.projectName);

  if (!fs.existsSync(projectDir)) {
    fs.mkdirSync(projectDir, { recursive: true });
  }

  fs.writeFileSync(filePath, JSON.stringify(kb, null, 2));
}

/**
 * POST /api/projects/[name]/knowledge-base/extract
 * Extract brand guidelines from an uploaded PDF document
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await params;
    const decodedName = decodeURIComponent(name);
    const projectDir = getProjectPath(decodedName);

    // Ensure project directory exists
    if (!fs.existsSync(projectDir)) {
      fs.mkdirSync(projectDir, { recursive: true });
    }

    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const url = formData.get('url') as string | null;
    const mergeMode = formData.get('mergeMode') as string | 'replace' | 'merge';

    if (!file && !url) {
      return NextResponse.json(
        { success: false, error: 'Either a file or URL is required' },
        { status: 400 }
      );
    }

    // Create extractor
    const extractor = new BrandExtractor({ projectDir });
    let extracted;

    if (file) {
      // Save uploaded file temporarily
      const uploadsDir = path.join(projectDir, 'uploads');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const tempFilePath = path.join(uploadsDir, `temp-${Date.now()}-${file.name}`);
      const arrayBuffer = await file.arrayBuffer();
      fs.writeFileSync(tempFilePath, Buffer.from(arrayBuffer));

      try {
        // Extract from PDF
        extracted = await extractor.extractFromPDF(tempFilePath);
      } finally {
        // Clean up temp file
        if (fs.existsSync(tempFilePath)) {
          fs.unlinkSync(tempFilePath);
        }
      }
    } else if (url) {
      // Extract from URL
      extracted = await extractor.extractFromURL(url);
    }

    if (!extracted) {
      return NextResponse.json(
        { success: false, error: 'Failed to extract brand guidelines' },
        { status: 500 }
      );
    }

    // Convert to BrandGuidelines format
    const brandGuidelines = extractor.convertToBrandGuidelines(extracted);

    // Load or create knowledge base
    let kb = loadKnowledgeBase(decodedName);
    if (!kb) {
      kb = createEmptyKnowledgeBase(decodedName);
    }

    // Apply extracted guidelines
    if (mergeMode === 'merge' && kb.brand) {
      // Merge with existing brand
      kb.brand = mergeBrandGuidelines(kb.brand, brandGuidelines);
    } else {
      // Replace existing brand
      kb.brand = brandGuidelines;
    }

    kb.updatedAt = new Date().toISOString();
    saveKnowledgeBase(kb);

    return NextResponse.json({
      success: true,
      data: {
        extracted,
        brand: kb.brand,
        colorsCount: brandGuidelines.colors.length,
        typographyCount: brandGuidelines.typography.length,
        constraintsCount: brandGuidelines.constraints.length,
        preferencesCount: brandGuidelines.preferences.length,
      },
    });
  } catch (error) {
    console.error('[Brand Extract API] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to extract brand guidelines',
      },
      { status: 500 }
    );
  }
}

/**
 * Merge two brand guidelines, combining arrays and preferring new values
 */
function mergeBrandGuidelines(
  existing: BrandGuidelines,
  newBrand: BrandGuidelines
): BrandGuidelines {
  // Merge colors - add new colors that don't exist (by hex)
  const existingHexes = new Set(existing.colors.map((c) => c.hex.toLowerCase()));
  const newColors = newBrand.colors.filter(
    (c) => !existingHexes.has(c.hex.toLowerCase())
  );

  // Merge typography - add new entries that don't exist (by role + fontFamily)
  const existingTypoKeys = new Set(
    existing.typography.map((t) => `${t.role}-${t.fontFamily}`.toLowerCase())
  );
  const newTypography = newBrand.typography.filter(
    (t) => !existingTypoKeys.has(`${t.role}-${t.fontFamily}`.toLowerCase())
  );

  // Merge tone keywords
  const allTone = [...new Set([...existing.tone, ...newBrand.tone])];

  // Merge constraints and preferences
  const allConstraints = [...new Set([...existing.constraints, ...newBrand.constraints])];
  const allPreferences = [...new Set([...existing.preferences, ...newBrand.preferences])];

  return {
    ...existing,
    name: newBrand.name || existing.name,
    description: newBrand.description || existing.description,
    colors: [...existing.colors, ...newColors],
    typography: [...existing.typography, ...newTypography],
    tone: allTone,
    constraints: allConstraints,
    preferences: allPreferences,
    updatedAt: new Date().toISOString(),
  };
}
