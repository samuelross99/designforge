/**
 * DesignForge Project Scaffolder
 *
 * Creates a standalone Next.js project structure from a cloned site.
 *
 * @module designforge/lib/clone/migration/project-scaffolder
 */

import { join, relative, dirname } from 'path';
import { mkdir, writeFile, copyFile, readdir, stat } from 'fs/promises';
import { existsSync } from 'fs';
import type { GeneratedProject, ExtractedBrand } from '../../types/clone';

// =============================================================================
// Types
// =============================================================================

export interface ScaffoldConfig {
  /** Project name */
  projectName: string;
  /** Output directory for the project */
  outputDir: string;
  /** Source directory containing generated files */
  sourceDir: string;
  /** Include git initialization */
  initGit?: boolean;
  /** Include README generation */
  includeReadme?: boolean;
  /** Include deployment configs */
  includeDeployment?: boolean;
  /** Brand info for README */
  brand?: ExtractedBrand;
  /** Original source URL */
  sourceUrl?: string;
}

export interface ScaffoldResult {
  /** Whether scaffolding succeeded */
  success: boolean;
  /** Output directory */
  outputDir: string;
  /** Files copied */
  filesCopied: number;
  /** Total size in bytes */
  totalSizeBytes: number;
  /** Any warnings */
  warnings: string[];
  /** Error message if failed */
  error?: string;
}

// =============================================================================
// Templates
// =============================================================================

const README_TEMPLATE = `# {{projectName}}

{{description}}

## Getting Started

First, install dependencies:

\`\`\`bash
npm install
# or
yarn install
# or
pnpm install
\`\`\`

Then, run the development server:

\`\`\`bash
npm run dev
# or
yarn dev
# or
pnpm dev
\`\`\`

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Project Structure

\`\`\`
├── app/                  # Next.js App Router pages
├── components/           # React components
├── public/
│   └── assets/          # Static assets (images, fonts)
├── lib/                  # Utility functions
├── styles/              # Global styles
├── tailwind.config.ts   # Tailwind configuration
└── package.json
\`\`\`

{{brandSection}}

## Deployment

This project can be deployed on [Vercel](https://vercel.com):

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url={{repoUrl}})

---

*Generated with [DesignForge](https://github.com/designforge/designforge)*
{{sourceInfo}}
`;

const GITIGNORE_TEMPLATE = `# Dependencies
/node_modules
/.pnp
.pnp.js

# Testing
/coverage

# Next.js
/.next/
/out/

# Production
/build

# Misc
.DS_Store
*.pem

# Debug
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Local env files
.env*.local

# Vercel
.vercel

# TypeScript
*.tsbuildinfo
next-env.d.ts
`;

const VERCEL_CONFIG_TEMPLATE = `{
  "buildCommand": "npm run build",
  "outputDirectory": ".next",
  "framework": "nextjs"
}
`;

const NVMRC_TEMPLATE = `20
`;

// =============================================================================
// Project Scaffolder
// =============================================================================

export class ProjectScaffolder {
  private config: ScaffoldConfig;
  private warnings: string[] = [];

  constructor(config: ScaffoldConfig) {
    this.config = config;
  }

  /**
   * Scaffold the project.
   */
  async scaffold(): Promise<ScaffoldResult> {
    this.warnings = [];

    try {
      // Check if source directory exists
      if (!existsSync(this.config.sourceDir)) {
        return {
          success: false,
          outputDir: this.config.outputDir,
          filesCopied: 0,
          totalSizeBytes: 0,
          warnings: [],
          error: `Source directory not found: ${this.config.sourceDir}`,
        };
      }

      // Check if output directory already exists
      if (existsSync(this.config.outputDir)) {
        return {
          success: false,
          outputDir: this.config.outputDir,
          filesCopied: 0,
          totalSizeBytes: 0,
          warnings: [],
          error: `Output directory already exists: ${this.config.outputDir}`,
        };
      }

      // Create output directory
      await mkdir(this.config.outputDir, { recursive: true });

      // Copy all files from source to output
      const copyResult = await this.copyDirectory(
        this.config.sourceDir,
        this.config.outputDir
      );

      // Generate additional files
      if (this.config.includeReadme !== false) {
        await this.generateReadme();
      }

      await this.generateGitignore();

      if (this.config.includeDeployment !== false) {
        await this.generateDeploymentConfigs();
      }

      // Initialize git if requested
      if (this.config.initGit !== false) {
        await this.initializeGit();
      }

      return {
        success: true,
        outputDir: this.config.outputDir,
        filesCopied: copyResult.filesCopied,
        totalSizeBytes: copyResult.totalSizeBytes,
        warnings: this.warnings,
      };
    } catch (error) {
      return {
        success: false,
        outputDir: this.config.outputDir,
        filesCopied: 0,
        totalSizeBytes: 0,
        warnings: this.warnings,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Recursively copy a directory.
   */
  private async copyDirectory(
    source: string,
    destination: string
  ): Promise<{ filesCopied: number; totalSizeBytes: number }> {
    let filesCopied = 0;
    let totalSizeBytes = 0;

    await mkdir(destination, { recursive: true });

    const entries = await readdir(source, { withFileTypes: true });

    for (const entry of entries) {
      const sourcePath = join(source, entry.name);
      const destPath = join(destination, entry.name);

      if (entry.isDirectory()) {
        const result = await this.copyDirectory(sourcePath, destPath);
        filesCopied += result.filesCopied;
        totalSizeBytes += result.totalSizeBytes;
      } else if (entry.isFile()) {
        await copyFile(sourcePath, destPath);
        const fileStat = await stat(sourcePath);
        totalSizeBytes += fileStat.size;
        filesCopied++;
      }
    }

    return { filesCopied, totalSizeBytes };
  }

  /**
   * Generate README.md.
   */
  private async generateReadme(): Promise<void> {
    const projectName = this.formatProjectName(this.config.projectName);
    const description = this.config.brand
      ? `A Next.js website for ${this.config.brand.name || projectName}.`
      : `A Next.js website generated from an existing site.`;

    let brandSection = '';
    if (this.config.brand) {
      brandSection = this.generateBrandSection();
    }

    let sourceInfo = '';
    if (this.config.sourceUrl) {
      sourceInfo = `\n*Source: ${this.config.sourceUrl}*`;
    }

    const readme = README_TEMPLATE
      .replace(/\{\{projectName\}\}/g, projectName)
      .replace('{{description}}', description)
      .replace('{{brandSection}}', brandSection)
      .replace('{{repoUrl}}', encodeURIComponent(''))
      .replace('{{sourceInfo}}', sourceInfo);

    await writeFile(join(this.config.outputDir, 'README.md'), readme.trim());
  }

  /**
   * Generate brand section for README.
   */
  private generateBrandSection(): string {
    if (!this.config.brand) return '';

    const lines: string[] = ['## Brand Guidelines', ''];

    if (this.config.brand.colors) {
      lines.push('### Colors');
      lines.push('');
      if (this.config.brand.colors.primary) {
        lines.push(`- **Primary**: \`${this.config.brand.colors.primary}\``);
      }
      if (this.config.brand.colors.secondary) {
        lines.push(`- **Secondary**: \`${this.config.brand.colors.secondary}\``);
      }
      if (this.config.brand.colors.accent) {
        lines.push(`- **Accent**: \`${this.config.brand.colors.accent}\``);
      }
      lines.push('');
    }

    if (this.config.brand.typography) {
      lines.push('### Typography');
      lines.push('');
      if (this.config.brand.typography.headingFont) {
        lines.push(`- **Headings**: ${this.config.brand.typography.headingFont}`);
      }
      if (this.config.brand.typography.bodyFont) {
        lines.push(`- **Body**: ${this.config.brand.typography.bodyFont}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Generate .gitignore.
   */
  private async generateGitignore(): Promise<void> {
    await writeFile(
      join(this.config.outputDir, '.gitignore'),
      GITIGNORE_TEMPLATE.trim()
    );
  }

  /**
   * Generate deployment configs.
   */
  private async generateDeploymentConfigs(): Promise<void> {
    // vercel.json
    await writeFile(
      join(this.config.outputDir, 'vercel.json'),
      VERCEL_CONFIG_TEMPLATE.trim()
    );

    // .nvmrc
    await writeFile(
      join(this.config.outputDir, '.nvmrc'),
      NVMRC_TEMPLATE.trim()
    );
  }

  /**
   * Initialize git repository.
   */
  private async initializeGit(): Promise<void> {
    // Create a simple .git config indicator
    // Actual git init should be done via command line
    this.warnings.push('Git initialization should be done manually with: git init');
  }

  /**
   * Format project name for display.
   */
  private formatProjectName(name: string): string {
    return name
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
}

/**
 * Create a project scaffolder.
 */
export function createProjectScaffolder(config: ScaffoldConfig): ProjectScaffolder {
  return new ProjectScaffolder(config);
}
