/**
 * Brand Context Utilities for Remotion
 *
 * Utilities to load and use brand toolkit and company knowledge base
 * context within Remotion compositions.
 */

import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// Types
// =============================================================================

export interface BrandColor {
  id: string;
  name: string;
  hex: string;
  usage: string;
  role: 'primary' | 'secondary' | 'accent' | 'neutral' | 'semantic';
}

export interface BrandTypography {
  id: string;
  role: string;
  fontFamily: string;
  weight: string;
  size: string;
  lineHeight?: string;
  usage?: string;
}

export interface BrandAsset {
  id: string;
  name: string;
  type: string;
  filePath: string;
  originalFilename: string;
  mimeType: string;
}

export interface BrandToolkit {
  id: string;
  name: string;
  description?: string;
  colors: BrandColor[];
  typography: BrandTypography[];
  tone: string[];
  assets: BrandAsset[];
  constraints: string[];
  preferences: string[];
}

export interface CompanyContext {
  name?: string;
  vision?: string;
  mission?: string;
  values?: string[];
  services?: string[];
  uniqueValueProposition?: string;
  tone?: string;
  vocabulary?: string[];
}

export interface FullBrandContext {
  brand?: BrandToolkit;
  company?: CompanyContext;
  projectName: string;
}

// =============================================================================
// Loaders
// =============================================================================

/**
 * Load brand toolkit from project data
 */
export function loadBrandToolkit(projectName: string): BrandToolkit | undefined {
  try {
    const dataPath = path.join(process.cwd(), '..', 'data', 'projects', projectName, 'knowledge-base.json');
    if (fs.existsSync(dataPath)) {
      const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
      return data.brand;
    }
  } catch (error) {
    console.warn('[Remotion] Could not load brand toolkit:', error);
  }
  return undefined;
}

/**
 * Load company knowledge base context
 */
export function loadCompanyContext(projectName: string): CompanyContext | undefined {
  try {
    const dataPath = path.join(process.cwd(), '..', 'data', 'projects', projectName, 'company-kb.json');
    if (fs.existsSync(dataPath)) {
      const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
      if (data.summary?.sections) {
        const sections = data.summary.sections;
        return {
          name: data.projectName,
          vision: sections.vision,
          mission: sections.mission,
          values: sections.values,
          services: sections.services,
          uniqueValueProposition: sections.uniqueValueProposition,
          tone: sections.tone,
          vocabulary: sections.vocabulary,
        };
      }
    }
  } catch (error) {
    console.warn('[Remotion] Could not load company context:', error);
  }
  return undefined;
}

/**
 * Load full brand context for a project
 */
export function loadFullBrandContext(projectName: string): FullBrandContext {
  return {
    brand: loadBrandToolkit(projectName),
    company: loadCompanyContext(projectName),
    projectName,
  };
}

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Get primary color from brand toolkit
 */
export function getPrimaryColor(brand?: BrandToolkit): string {
  const primary = brand?.colors.find(c => c.role === 'primary');
  return primary?.hex || '#6366f1'; // Default indigo
}

/**
 * Get secondary color from brand toolkit
 */
export function getSecondaryColor(brand?: BrandToolkit): string {
  const secondary = brand?.colors.find(c => c.role === 'secondary');
  return secondary?.hex || '#8b5cf6'; // Default violet
}

/**
 * Get accent color from brand toolkit
 */
export function getAccentColor(brand?: BrandToolkit): string {
  const accent = brand?.colors.find(c => c.role === 'accent');
  return accent?.hex || '#ec4899'; // Default pink
}

/**
 * Get all brand colors as CSS variables object
 */
export function getBrandColorVars(brand?: BrandToolkit): Record<string, string> {
  const vars: Record<string, string> = {};

  if (brand?.colors) {
    brand.colors.forEach((color, index) => {
      vars[`--brand-${color.role}`] = color.hex;
      vars[`--brand-color-${index + 1}`] = color.hex;
    });
  }

  // Defaults
  vars['--brand-primary'] = vars['--brand-primary'] || '#6366f1';
  vars['--brand-secondary'] = vars['--brand-secondary'] || '#8b5cf6';
  vars['--brand-accent'] = vars['--brand-accent'] || '#ec4899';

  return vars;
}

// =============================================================================
// Typography Utilities
// =============================================================================

/**
 * Get heading font family
 */
export function getHeadingFont(brand?: BrandToolkit): string {
  const heading = brand?.typography.find(t =>
    t.role.toLowerCase().includes('h1') ||
    t.role.toLowerCase().includes('heading') ||
    t.role.toLowerCase().includes('display')
  );
  return heading?.fontFamily || 'Inter, system-ui, sans-serif';
}

/**
 * Get body font family
 */
export function getBodyFont(brand?: BrandToolkit): string {
  const body = brand?.typography.find(t =>
    t.role.toLowerCase().includes('body') ||
    t.role.toLowerCase().includes('paragraph')
  );
  return body?.fontFamily || 'Inter, system-ui, sans-serif';
}

// =============================================================================
// Asset Utilities
// =============================================================================

/**
 * Get logo asset path
 */
export function getLogoPath(brand?: BrandToolkit, projectName?: string): string | undefined {
  const logo = brand?.assets.find(a =>
    a.type === 'logo' ||
    a.name.toLowerCase().includes('logo')
  );

  if (logo && projectName) {
    return `/api/projects/${projectName}/assets/${logo.filePath}`;
  }

  return undefined;
}

/**
 * Get all logo variants
 */
export function getLogoVariants(brand?: BrandToolkit): BrandAsset[] {
  return brand?.assets.filter(a =>
    a.type === 'logo' ||
    a.name.toLowerCase().includes('logo')
  ) || [];
}
