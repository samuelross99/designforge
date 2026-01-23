/**
 * Knowledge Base Loader
 *
 * Utilities for loading brand toolkit and company knowledge base
 * contexts for use in AI analysis agents.
 *
 * @module designforge/lib/server/knowledge-base-loader
 */

import * as fs from 'fs';
import * as path from 'path';
import type {
  ProjectKnowledgeBase,
  CompanyKnowledgeBase,
  KnowledgeBaseContext,
  ExtendedKnowledgeBaseContext,
} from './types';

const PROJECTS_DIR = path.join(process.cwd(), 'qa', 'projects');

/**
 * Get the project directory path
 */
function getProjectPath(projectName: string): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return path.join(PROJECTS_DIR, slug);
}

/**
 * Load brand toolkit (design knowledge base)
 */
export function loadBrandToolkit(projectName: string): ProjectKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'knowledge-base.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[KBLoader] Failed to load brand toolkit for ${projectName}:`, error);
  }
  return null;
}

/**
 * Load company knowledge base (facts/documents)
 */
export function loadCompanyKB(projectName: string): CompanyKnowledgeBase | null {
  const filePath = path.join(getProjectPath(projectName), 'company-kb.json');
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch (error) {
    console.error(`[KBLoader] Failed to load company KB for ${projectName}:`, error);
  }
  return null;
}

/**
 * Build brand toolkit context for AI prompts
 */
export function buildBrandContext(kb: ProjectKnowledgeBase | null): KnowledgeBaseContext {
  if (!kb) {
    return { enabled: false, inspirations: [] };
  }

  return {
    enabled: true,
    brand: kb.brand
      ? {
          name: kb.brand.name,
          colors: kb.brand.colors.map((c) => ({
            name: c.name,
            hex: c.hex,
            usage: c.usage,
          })),
          typography: kb.brand.typography.map((t) => ({
            role: t.role,
            fontFamily: t.fontFamily,
            weight: t.weight,
            size: t.size,
          })),
          tone: kb.brand.tone,
          constraints: kb.brand.constraints,
          preferences: kb.brand.preferences,
          hasLogo: kb.brand.assets.some((a) => a.type === 'logo'),
          hasAssets: kb.brand.assets.length > 0,
        }
      : undefined,
    inspirations: kb.inspirations.map((insp) => ({
      name: insp.name,
      sourceUrl: insp.sourceUrl,
      notes: insp.notes,
      enabledAspects: insp.borrowableAspects
        .filter((a) => a.enabled)
        .map((a) => ({
          aspect: a.aspect,
          priority: a.priority,
          notes: a.notes,
        })),
    })),
  };
}

/**
 * Build extended context including company KB
 */
export function buildExtendedContext(
  projectName: string
): ExtendedKnowledgeBaseContext {
  const brandToolkit = loadBrandToolkit(projectName);
  const companyKB = loadCompanyKB(projectName);

  // Start with brand context
  const context = buildBrandContext(brandToolkit) as ExtendedKnowledgeBaseContext;

  // Add company KB context if available
  if (companyKB?.summary && companyKB.summary.status === 'completed') {
    const sections = companyKB.summary.sections;
    context.company = {
      name: brandToolkit?.brand?.name || projectName,
      vision: sections.vision,
      mission: sections.mission,
      values: sections.values,
      services: sections.services,
      uniqueValueProposition: sections.uniqueValueProposition,
      tone: sections.tone,
      vocabulary: sections.vocabulary,
      clients: sections.clients,
      experience: sections.experience,
      hasFullSummary: !!companyKB.summary.rawMarkdown,
    };
  }

  return context;
}

/**
 * Generate markdown summary of company KB for AI prompts
 */
export function getCompanyKBMarkdown(projectName: string): string | null {
  const companyKB = loadCompanyKB(projectName);

  if (!companyKB?.summary || companyKB.summary.status !== 'completed') {
    return null;
  }

  return companyKB.summary.rawMarkdown;
}

/**
 * Generate a condensed company context section for AI prompts
 * This is a shorter version suitable for inline inclusion
 */
export function getCondensedCompanyContext(projectName: string): string {
  const companyKB = loadCompanyKB(projectName);

  if (!companyKB?.summary || companyKB.summary.status !== 'completed') {
    return '';
  }

  const sections = companyKB.summary.sections;
  const lines: string[] = ['## Company Context'];

  if (sections.vision) {
    lines.push(`**Vision:** ${sections.vision}`);
  }
  if (sections.mission) {
    lines.push(`**Mission:** ${sections.mission}`);
  }
  if (sections.uniqueValueProposition) {
    lines.push(`**Value Proposition:** ${sections.uniqueValueProposition}`);
  }
  if (sections.services?.length) {
    lines.push(`**Services:** ${sections.services.join(', ')}`);
  }
  if (sections.tone) {
    lines.push(`**Communication Tone:** ${sections.tone}`);
  }
  if (sections.vocabulary?.length) {
    lines.push(`**Key Vocabulary:** ${sections.vocabulary.slice(0, 10).join(', ')}`);
  }
  if (sections.experience) {
    lines.push(`**Experience:** ${sections.experience}`);
  }

  return lines.join('\n');
}

/**
 * Check if a project has company KB content
 */
export function hasCompanyKB(projectName: string): boolean {
  const companyKB = loadCompanyKB(projectName);
  return !!(companyKB?.summary && companyKB.summary.status === 'completed');
}

/**
 * Check if a project has brand toolkit content
 */
export function hasBrandToolkit(projectName: string): boolean {
  const brandToolkit = loadBrandToolkit(projectName);
  if (!brandToolkit) return false;

  const hasBrand =
    brandToolkit.brand &&
    (brandToolkit.brand.colors.length > 0 ||
      brandToolkit.brand.typography.length > 0 ||
      brandToolkit.brand.constraints.length > 0 ||
      brandToolkit.brand.assets.length > 0);

  const hasInspirations = brandToolkit.inspirations.length > 0;

  return !!(hasBrand || hasInspirations);
}
