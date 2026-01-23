/**
 * DesignForge AI Prompt Generator
 *
 * Phase 8.3 of the wrap-up pipeline.
 * Generates comprehensive prompts for Claude Code to implement
 * the design directly in a local repository.
 *
 * The generated prompt includes:
 * - Project context and overview
 * - Implementation order and dependencies
 * - File-by-file change instructions
 * - Component creation instructions
 * - Asset generation instructions
 * - Copy content to insert
 * - Verification steps
 *
 * @module designforge/lib/export/ai-prompt-generator
 */

import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import type { ClaudeCodeExportPackage } from './claude-code-exporter';

// =============================================================================
// Types
// =============================================================================

/**
 * Prompt generation mode.
 */
export type PromptMode =
  | 'full'           // Complete implementation from scratch
  | 'upgrade'        // Upgrade existing codebase
  | 'incremental';   // Implement specific features only

/**
 * Options for the AI prompt generator.
 */
export interface AIPromptGeneratorOptions {
  /** Output directory */
  outputDir: string;
  /** Prompt mode */
  mode?: PromptMode;
  /** Existing codebase description (for upgrade mode) */
  existingCodebase?: {
    framework: string;
    componentLibrary?: string;
    stylingApproach?: string;
    existingPages?: string[];
    existingComponents?: string[];
  };
  /** Specific features to implement (for incremental mode) */
  features?: string[];
  /** Include asset generation instructions */
  includeAssetGeneration?: boolean;
  /** Include testing instructions */
  includeTestingInstructions?: boolean;
  /** Include deployment instructions */
  includeDeploymentInstructions?: boolean;
  /** Maximum prompt length (will split if exceeded) */
  maxPromptLength?: number;
  /** Verbose logging */
  verbose?: boolean;
}

/**
 * Result of prompt generation.
 */
export interface AIPromptGeneratorResult {
  /** Whether generation was successful */
  success: boolean;
  /** Main prompt */
  mainPrompt?: string;
  /** Additional prompts (if split) */
  additionalPrompts?: string[];
  /** Output file paths */
  outputFiles: string[];
  /** Error message if failed */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
}

// =============================================================================
// AI Prompt Generator Class
// =============================================================================

/**
 * Generates implementation prompts for Claude Code.
 */
export class AIPromptGenerator {
  private options: Required<AIPromptGeneratorOptions>;

  constructor(options: AIPromptGeneratorOptions) {
    this.options = {
      outputDir: options.outputDir,
      mode: options.mode ?? 'full',
      existingCodebase: options.existingCodebase ?? {
        framework: 'unknown',
      },
      features: options.features ?? [],
      includeAssetGeneration: options.includeAssetGeneration ?? true,
      includeTestingInstructions: options.includeTestingInstructions ?? true,
      includeDeploymentInstructions: options.includeDeploymentInstructions ?? false,
      maxPromptLength: options.maxPromptLength ?? 100000,
      verbose: options.verbose ?? false,
    };
  }

  /**
   * Log a message.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      console.log(`[AIPromptGenerator] [${level.toUpperCase()}] ${message}`);
    }
  }

  /**
   * Generate implementation prompts.
   */
  async generate(exportPackage: ClaudeCodeExportPackage): Promise<AIPromptGeneratorResult> {
    const startTime = Date.now();
    const outputFiles: string[] = [];

    this.log('info', `Generating AI prompts for ${exportPackage.metadata.projectName}`);

    try {
      // Ensure output directory exists
      await mkdir(this.options.outputDir, { recursive: true });

      // Generate the main prompt
      const mainPrompt = this.generateMainPrompt(exportPackage);

      // Write main prompt
      const mainPromptPath = join(this.options.outputDir, 'CLAUDE_CODE_PROMPT.md');
      await writeFile(mainPromptPath, mainPrompt, 'utf-8');
      outputFiles.push(mainPromptPath);

      // Generate additional prompts if needed
      const additionalPrompts: string[] = [];

      // Asset generation prompt
      if (this.options.includeAssetGeneration && exportPackage.assets.length > 0) {
        const assetPrompt = this.generateAssetPrompt(exportPackage);
        const assetPromptPath = join(this.options.outputDir, 'ASSET_GENERATION_PROMPT.md');
        await writeFile(assetPromptPath, assetPrompt, 'utf-8');
        outputFiles.push(assetPromptPath);
        additionalPrompts.push(assetPrompt);
      }

      // Per-page prompts for large projects
      if (exportPackage.pages.length > 5) {
        for (const page of exportPackage.pages) {
          const pagePrompt = this.generatePagePrompt(exportPackage, page.id);
          const pagePromptPath = join(this.options.outputDir, `PAGE_${page.id.toUpperCase()}_PROMPT.md`);
          await writeFile(pagePromptPath, pagePrompt, 'utf-8');
          outputFiles.push(pagePromptPath);
          additionalPrompts.push(pagePrompt);
        }
      }

      // Quick start prompt (condensed version)
      const quickStartPrompt = this.generateQuickStartPrompt(exportPackage);
      const quickStartPath = join(this.options.outputDir, 'QUICK_START_PROMPT.md');
      await writeFile(quickStartPath, quickStartPrompt, 'utf-8');
      outputFiles.push(quickStartPath);

      const durationMs = Date.now() - startTime;
      this.log('info', `Generated ${outputFiles.length} prompt files in ${durationMs}ms`);

      return {
        success: true,
        mainPrompt,
        additionalPrompts,
        outputFiles,
        durationMs,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `Prompt generation failed: ${errorMessage}`);

      return {
        success: false,
        outputFiles,
        error: errorMessage,
        durationMs,
      };
    }
  }

  /**
   * Generate the main implementation prompt.
   */
  private generateMainPrompt(pkg: ClaudeCodeExportPackage): string {
    const sections: string[] = [];

    // Header
    sections.push(this.generateHeader(pkg));

    // Context
    sections.push(this.generateContextSection(pkg));

    // Implementation order
    sections.push(this.generateImplementationOrderSection(pkg));

    // Setup instructions
    sections.push(this.generateSetupSection(pkg));

    // Design tokens
    sections.push(this.generateDesignTokensSection(pkg));

    // Components
    sections.push(this.generateComponentsSection(pkg));

    // Pages
    sections.push(this.generatePagesSection(pkg));

    // Copy content
    sections.push(this.generateCopySection(pkg));

    // Verification
    if (this.options.includeTestingInstructions) {
      sections.push(this.generateVerificationSection(pkg));
    }

    // Deployment (optional)
    if (this.options.includeDeploymentInstructions) {
      sections.push(this.generateDeploymentSection(pkg));
    }

    // Reference files
    sections.push(this.generateReferenceSection(pkg));

    return sections.join('\n\n---\n\n');
  }

  /**
   * Generate header section.
   */
  private generateHeader(pkg: ClaudeCodeExportPackage): string {
    return `# Claude Code Implementation Prompt

## ${pkg.metadata.projectName}

> Generated by DesignForge v${pkg.metadata.designForgeVersion}
> Date: ${new Date().toISOString().split('T')[0]}
> Framework: ${pkg.metadata.framework}
> Mode: ${this.options.mode}

This prompt contains everything you need to implement the design in a ${pkg.metadata.framework} codebase.
Follow the instructions in order for best results.`;
  }

  /**
   * Generate context section.
   */
  private generateContextSection(pkg: ClaudeCodeExportPackage): string {
    const modeInstructions = {
      full: 'You are creating a new project from scratch.',
      upgrade: `You are upgrading an existing ${this.options.existingCodebase?.framework} codebase.`,
      incremental: `You are implementing specific features: ${this.options.features?.join(', ')}`,
    };

    return `## Context

${pkg.overview.description}

**Mode:** ${modeInstructions[this.options.mode]}

${pkg.overview.targetAudience ? `**Target Audience:** ${pkg.overview.targetAudience}` : ''}

### Business Goals
${pkg.overview.businessGoals.map((g) => `- ${g}`).join('\n') || '- Not specified'}

### Key Features
${pkg.overview.keyFeatures.map((f) => `- ${f}`).join('\n') || '- Not specified'}

### Sitemap
${pkg.sitemap.pages.map((p) => `- \`${p.route}\` - ${p.title} (${p.type})`).join('\n')}`;
  }

  /**
   * Generate implementation order section.
   */
  private generateImplementationOrderSection(pkg: ClaudeCodeExportPackage): string {
    return `## Implementation Order

Follow these tasks in order. Each task builds on the previous ones.

${pkg.implementationTasks.map((task) => `### ${task.number}. ${task.title}

**Type:** ${task.type} | **Effort:** ${task.effort}
${task.dependsOn.length > 0 ? `**Depends On:** ${task.dependsOn.join(', ')}` : ''}

${task.description}

**Files to create/modify:**
${task.files.map((f) => `- \`${f}\``).join('\n')}

**Acceptance Criteria:**
${task.acceptanceCriteria.map((c) => `- [ ] ${c}`).join('\n')}

${task.codeGuidance ? `**Code Guidance:**
\`\`\`typescript
${task.codeGuidance}
\`\`\`` : ''}`).join('\n\n')}`;
  }

  /**
   * Generate setup section.
   */
  private generateSetupSection(pkg: ClaudeCodeExportPackage): string {
    return `## Setup

### Install Dependencies

\`\`\`bash
# Production dependencies
npm install ${pkg.dependencies.production.map((d) => d.version ? `${d.name}@${d.version}` : d.name).join(' ')}

# Development dependencies
npm install -D ${pkg.dependencies.development.map((d) => d.version ? `${d.name}@${d.version}` : d.name).join(' ')}
\`\`\`

### Create Directory Structure

Create these directories:

\`\`\`bash
${pkg.fileStructure.directories.map((d) => `mkdir -p ${d.path}`).join('\n')}
\`\`\`

### Update Tailwind Config

Add these extensions to your \`tailwind.config.js\`:

\`\`\`javascript
module.exports = {
  theme: {
    extend: ${JSON.stringify(pkg.tailwindConfig.theme.extend, null, 6).split('\n').map((line, i) => i === 0 ? line : '      ' + line).join('\n')}
  }
}
\`\`\`

### Add CSS Custom Properties

Add to your global CSS file:

\`\`\`css
${pkg.cssCustomProperties}
\`\`\``;
  }

  /**
   * Generate design tokens section.
   */
  private generateDesignTokensSection(pkg: ClaudeCodeExportPackage): string {
    const { designTokens } = pkg;

    return `## Design Tokens

Use these tokens consistently throughout the implementation.

### Colors

${Object.entries(designTokens.colors).map(([name, c]) =>
  `- **${name}:** \`${c.value}\` → CSS: \`var(${c.cssVariable})\`${c.tailwindClass ? ` → Tailwind: \`${c.tailwindClass}\`` : ''}`
).join('\n')}

### Typography

${Object.entries(designTokens.typography).map(([name, t]) =>
  `- **${name}:** ${t.fontFamily}, ${t.fontSize}, ${t.fontWeight}${t.tailwindClass ? ` → Tailwind: \`${t.tailwindClass}\`` : ''}`
).join('\n')}

### Spacing

${Object.entries(designTokens.spacing).map(([name, s]) =>
  `- **${name}:** \`${s.value}\`${s.tailwindClass ? ` → Tailwind: \`${s.tailwindClass}\`` : ''}`
).join('\n')}

### Breakpoints

${Object.entries(designTokens.breakpoints).map(([name, b]) =>
  `- **${name}:** \`${b.value}\` → Tailwind prefix: \`${b.tailwindPrefix}:\``
).join('\n')}`;
  }

  /**
   * Generate components section.
   */
  private generateComponentsSection(pkg: ClaudeCodeExportPackage): string {
    return `## Components

Create these components in the specified files.

${pkg.components.map((comp) => `### ${comp.name}

**File:** \`${comp.filePath}\`
**Category:** ${comp.category}

**Props Interface:**
\`\`\`typescript
${comp.propsInterface}
\`\`\`

**Base Classes:** \`${comp.baseTailwindClasses}\`

**Responsive:**
- Mobile: \`${comp.responsiveClasses.mobile}\`
${comp.responsiveClasses.tablet ? `- Tablet: \`${comp.responsiveClasses.tablet}\`\n` : ''}- Desktop: \`${comp.responsiveClasses.desktop}\`

**Variants:**
${comp.variants.map((v) => `- ${v.name}: \`${v.tailwindClasses}\``).join('\n')}

**Accessibility Requirements:**
${comp.a11y.map((a) => `- ${a}`).join('\n')}

**Example Usage:**
\`\`\`tsx
${comp.exampleUsage}
\`\`\`

${comp.dependencies.length > 0 ? `**Dependencies:** ${comp.dependencies.join(', ')}` : ''}`).join('\n\n---\n\n')}`;
  }

  /**
   * Generate pages section.
   */
  private generatePagesSection(pkg: ClaudeCodeExportPackage): string {
    return `## Pages

Create these pages with their sections.

${pkg.pages.map((page) => `### ${page.title}

**Route:** \`${page.route}\`
**File:** \`${page.filePath}\`
**Layout:** ${page.layout}

**SEO:**
- Title: "${page.seo.title}"
- Description: "${page.seo.description}"
${page.seo.ogImage ? `- OG Image: ${page.seo.ogImage}` : ''}

**Sections (in order):**

${page.sections.map((s) => `#### ${s.order + 1}. ${s.name}

**Type:** ${s.type}
**Components:** ${s.components.join(', ')}
**Tailwind Classes:** \`${s.tailwindClasses}\`
`).join('\n')}`).join('\n\n---\n\n')}`;
  }

  /**
   * Generate copy section.
   */
  private generateCopySection(pkg: ClaudeCodeExportPackage): string {
    return `## Copy Content

Use this exact copy in your implementation.

### Global Copy

${pkg.globalCopy.map((c) => `**${c.id}** (${c.type}):
> ${c.content}
`).join('\n')}

### Page Copy

${Object.entries(pkg.pageCopy).map(([pageId, copies]) => `#### ${pageId}

${copies.map((c) => `**${c.id}** (${c.type}):
> ${c.content}
`).join('\n')}`).join('\n')}`;
  }

  /**
   * Generate verification section.
   */
  private generateVerificationSection(pkg: ClaudeCodeExportPackage): string {
    return `## Verification

After implementation, verify:

### Functionality
- [ ] All pages render without errors
- [ ] Navigation works between all pages
- [ ] All forms submit correctly
- [ ] All CTAs trigger expected actions

### Responsive Design
- [ ] Mobile viewport looks correct
- [ ] Tablet viewport looks correct
- [ ] Desktop viewport looks correct

### Accessibility
- [ ] All images have alt text
- [ ] Color contrast meets WCAG AA
- [ ] Keyboard navigation works
- [ ] Focus states are visible

### Performance
- [ ] No console errors
- [ ] Images are optimized
- [ ] Code is properly bundled

### SEO
- [ ] All pages have correct titles
- [ ] All pages have meta descriptions
- [ ] Heading hierarchy is correct`;
  }

  /**
   * Generate deployment section.
   */
  private generateDeploymentSection(pkg: ClaudeCodeExportPackage): string {
    return `## Deployment

### Build
\`\`\`bash
npm run build
\`\`\`

### Preview
\`\`\`bash
npm run preview
\`\`\`

### Deploy
Follow your hosting provider's deployment instructions.`;
  }

  /**
   * Generate reference section.
   */
  private generateReferenceSection(pkg: ClaudeCodeExportPackage): string {
    return `## Reference Files

The following files contain detailed specifications:

- \`claude-code-export.json\` - Complete JSON export with all data
- \`COMPONENTS.md\` - Detailed component specifications
- \`PAGES.md\` - Detailed page specifications
- \`DESIGN_TOKENS.md\` - Complete design token reference
- \`COPY.md\` - All copy content
- \`ASSETS.md\` - Asset requirements and generation prompts

Use these files as reference while implementing.`;
  }

  /**
   * Generate asset generation prompt.
   */
  private generateAssetPrompt(pkg: ClaudeCodeExportPackage): string {
    const images = pkg.assets.filter((a) => a.type === 'image' && a.generationPrompt);
    const videos = pkg.assets.filter((a) => a.type === 'video' && a.generationPrompt);

    return `# Asset Generation Prompt

Use these prompts to generate the required assets.

## Images (${images.length})

${images.map((img) => `### ${img.id}

**File:** \`${img.fileName}\`
**Dimensions:** ${img.dimensions ? `${img.dimensions.width}x${img.dimensions.height}` : 'Not specified'}
**Format:** ${img.format}
**Alt Text:** ${img.altText || 'Not specified'}
**Used In:** ${img.usedIn.join(', ')}

**Generation Prompt:**
\`\`\`
${img.generationPrompt}
\`\`\`
`).join('\n')}

## Videos (${videos.length})

${videos.map((video) => `### ${video.id}

**File:** \`${video.fileName}\`
**Duration:** ${video.duration || 'Not specified'}
**Format:** ${video.format}
**Used In:** ${video.usedIn.join(', ')}

**Generation Prompt:**
\`\`\`
${video.generationPrompt}
\`\`\`
`).join('\n')}`;
  }

  /**
   * Generate page-specific prompt.
   */
  private generatePagePrompt(pkg: ClaudeCodeExportPackage, pageId: string): string {
    const page = pkg.pages.find((p) => p.id === pageId);
    if (!page) {
      return `# Page Not Found: ${pageId}`;
    }

    const pageCopy = pkg.pageCopy[pageId] || [];
    const pageAssets = pkg.assets.filter((a) => a.usedIn.includes(pageId));

    return `# Page Implementation: ${page.title}

## Overview

**Route:** \`${page.route}\`
**File:** \`${page.filePath}\`
**Layout:** ${page.layout}

## SEO

\`\`\`tsx
<Head>
  <title>${page.seo.title}</title>
  <meta name="description" content="${page.seo.description}" />
  ${page.seo.ogImage ? `<meta property="og:image" content="${page.seo.ogImage}" />` : ''}
</Head>
\`\`\`

## Sections

${page.sections.map((s) => `### ${s.order + 1}. ${s.name}

**Type:** ${s.type}
**Components:** ${s.components.join(', ')}
**Tailwind Classes:** \`${s.tailwindClasses}\`

**Copy:**
${pageCopy.filter((c) => c.location.includes(s.id)).map((c) => `- ${c.type}: "${c.content}"`).join('\n') || 'No copy for this section'}

**Assets:**
${pageAssets.filter((a) => a.usedIn.includes(s.id)).map((a) => `- ${a.type}: ${a.fileName}`).join('\n') || 'No assets for this section'}
`).join('\n')}

## Components Used

${page.sections.flatMap((s) => s.components).filter((v, i, a) => a.indexOf(v) === i).map((compName) => {
  const comp = pkg.components.find((c) => c.name === compName);
  if (!comp) return `- ${compName} (not found in specs)`;
  return `### ${compName}

\`\`\`tsx
${comp.exampleUsage}
\`\`\``;
}).join('\n\n')}`;
  }

  /**
   * Generate quick start prompt (condensed).
   */
  private generateQuickStartPrompt(pkg: ClaudeCodeExportPackage): string {
    return `# Quick Start: ${pkg.metadata.projectName}

## TL;DR

1. **Install:** \`npm install ${pkg.dependencies.production.slice(0, 5).map((d) => d.name).join(' ')}\`

2. **Create structure:**
\`\`\`
${pkg.fileStructure.directories.slice(0, 5).map((d) => d.path + '/').join('\n')}
\`\`\`

3. **Build components:** ${pkg.components.slice(0, 5).map((c) => c.name).join(', ')}

4. **Create pages:** ${pkg.pages.map((p) => p.route).join(', ')}

5. **Verify:** All pages render, navigation works, forms submit

## Key Files

${pkg.implementationTasks.slice(0, 5).map((t) => `- ${t.files[0]} (${t.title})`).join('\n')}

## Design Tokens (Quick Reference)

**Colors:** ${Object.keys(pkg.designTokens.colors).slice(0, 5).join(', ')}
**Fonts:** ${Object.keys(pkg.designTokens.typography).slice(0, 3).join(', ')}

## Need More Detail?

See \`CLAUDE_CODE_PROMPT.md\` for complete instructions.`;
  }
}
