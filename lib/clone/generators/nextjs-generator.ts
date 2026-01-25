/**
 * DesignForge Next.js Generator
 *
 * Generates a complete Next.js project from extracted website data.
 * Uses a template-based approach for faster, more consistent output.
 *
 * @module designforge/lib/clone/generators/nextjs-generator
 */

import { join, dirname } from 'path';
import { mkdir, writeFile, copyFile } from 'fs/promises';
import { existsSync } from 'fs';
import type {
  CloneConfig,
  ExtractedBrand,
  GeneratedProject,
  AssetManifest,
} from '../../types/clone';
import type { SiteExtractionResult } from '../extractors';
import type {
  SiteAnalysis,
  TemplateFeature,
  TemplateSelectionResult,
  FeatureCompositionResult,
} from '../../types/template';
import type { StyleTokens } from '../../types/style-tokens';
import {
  TailwindGenerator,
} from './tailwind-generator';
import {
  ComponentExtractor,
  type ComponentPattern,
} from './component-extractor';
import {
  PageGenerator,
} from './page-generator';
import {
  StyleTokenMapper,
  createStyleTokenMapper,
} from './style-token-mapper';
import {
  loadTemplate,
  loadTemplateWithSmartSelection,
  type TemplateConfig,
  type TemplateLoaderResult,
} from '../template-loader';

// =============================================================================
// Types
// =============================================================================

export interface NextJSGeneratorConfig {
  /** Clone ID */
  cloneId: string;
  /** Output directory */
  outputDir: string;
  /** Clone configuration */
  cloneConfig: CloneConfig;
  /** Site extraction result */
  siteExtraction: SiteExtractionResult;
  /** Asset manifest */
  assetManifest?: AssetManifest;
  /** Extracted brand */
  brand?: ExtractedBrand;
  /** Project name */
  projectName?: string;
  /** Enable smart template selection based on site analysis */
  enableSmartSelection?: boolean;
  /** Features to explicitly include */
  includeFeatures?: TemplateFeature[];
  /** Features to explicitly exclude */
  excludeFeatures?: TemplateFeature[];
  /** Only include required features */
  requiredFeaturesOnly?: boolean;
  /** Pre-computed site analysis */
  siteAnalysis?: SiteAnalysis;
  /** Enable verbose logging */
  verbose?: boolean;
}

export interface GenerationProgress {
  /** Current phase */
  phase: string;
  /** Progress percentage */
  progress: number;
  /** Current file being generated */
  currentFile?: string;
}

export type GenerationEventType =
  | 'generation:started'
  | 'generation:progress'
  | 'generation:file-created'
  | 'generation:completed'
  | 'generation:error';

export interface GenerationEvent {
  type: GenerationEventType;
  cloneId: string;
  timestamp: string;
  data?: {
    phase?: string;
    progress?: number;
    file?: string;
    error?: string;
  };
}

export type GenerationEventHandler = (event: GenerationEvent) => void;

// =============================================================================
// Template Mode Configuration
// =============================================================================

/**
 * Whether to use template-based generation (faster, more consistent)
 * or the legacy string-based generation.
 */
const USE_TEMPLATE_MODE = true;

// =============================================================================
// Next.js Generator
// =============================================================================

export class NextJSGenerator {
  private config: NextJSGeneratorConfig;
  private projectDir: string;
  private eventHandlers: GenerationEventHandler[] = [];

  private tailwindGenerator: TailwindGenerator;
  private componentExtractor: ComponentExtractor;
  private pageGenerator: PageGenerator;

  private generatedFiles: Array<{ path: string; type: 'page' | 'component' | 'layout' | 'style' | 'config' | 'asset' | 'other'; sizeBytes: number }> = [];
  private componentPatterns: ComponentPattern[] = [];

  // Smart selection results
  private siteAnalysis?: SiteAnalysis;
  private templateSelection?: TemplateSelectionResult;
  private featureComposition?: FeatureCompositionResult;

  // Style token support
  private styleTokenMapper: StyleTokenMapper;
  private cachedStyleTokens?: StyleTokens;

  constructor(config: NextJSGeneratorConfig) {
    this.config = config;
    this.projectDir = join(config.outputDir, 'nextjs');

    this.tailwindGenerator = new TailwindGenerator();
    this.componentExtractor = new ComponentExtractor();
    this.styleTokenMapper = createStyleTokenMapper({
      preferCustomClasses: true,
      includeRawValues: config.verbose,
    });

    // Build style tokens from CSS extraction
    const styleTokens = this.buildStyleTokens();

    this.pageGenerator = new PageGenerator({
      typescript: config.cloneConfig.typescript,
      appRouter: true,
      includeMetadata: true,
      assetManifest: config.assetManifest,
      styleTokens,
    });
  }

  /**
   * Build style tokens from CSS extraction data.
   */
  private buildStyleTokens(): StyleTokens | undefined {
    const cssResult = this.config.siteExtraction.combinedCSS;
    if (!cssResult) {
      this.log('No CSS extraction data available for style tokens');
      return undefined;
    }

    try {
      this.cachedStyleTokens = this.styleTokenMapper.mapToTokens(cssResult);
      this.log(`Built style tokens with ${this.cachedStyleTokens.customClasses.length} custom classes`);
      return this.cachedStyleTokens;
    } catch (error) {
      this.log(`Failed to build style tokens: ${error}`);
      return undefined;
    }
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(message: string): void {
    if (this.config.verbose) {
      console.log(`[NextJSGenerator] ${message}`);
    }
  }

  /**
   * Add an event handler.
   */
  on(handler: GenerationEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      const index = this.eventHandlers.indexOf(handler);
      if (index !== -1) {
        this.eventHandlers.splice(index, 1);
      }
    };
  }

  /**
   * Emit an event.
   */
  private emit(type: GenerationEventType, data?: GenerationEvent['data']): void {
    const event: GenerationEvent = {
      type,
      cloneId: this.config.cloneId,
      timestamp: new Date().toISOString(),
      data,
    };

    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('[NextJSGenerator] Event handler error:', error);
      }
    }
  }

  /**
   * Generate the complete Next.js project.
   */
  async generate(): Promise<GeneratedProject> {
    this.emit('generation:started');
    this.generatedFiles = [];

    try {
      if (USE_TEMPLATE_MODE) {
        return await this.generateFromTemplate();
      } else {
        return await this.generateFromScratch();
      }
    } catch (error) {
      this.emit('generation:error', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Generate project using template-based approach (faster).
   */
  private async generateFromTemplate(): Promise<GeneratedProject> {
    const projectName = this.config.projectName ||
      this.config.siteExtraction.sourceDomain.replace(/\./g, '-');

    // Phase 1: Load and copy template with brand injection
    this.emit('generation:progress', { phase: 'Loading template', progress: 10 });

    const templateConfig: TemplateConfig = {
      projectName,
      outputDir: this.projectDir,
      siteExtraction: this.config.siteExtraction,
      brand: this.config.brand,
      assetManifest: this.config.assetManifest,
      sourceUrl: this.config.siteExtraction.pages[0]?.url || '',
      // Smart selection options
      enableSmartSelection: this.config.enableSmartSelection,
      includeFeatures: this.config.includeFeatures,
      excludeFeatures: this.config.excludeFeatures,
      requiredFeaturesOnly: this.config.requiredFeaturesOnly,
      siteAnalysis: this.config.siteAnalysis,
      verbose: this.config.verbose,
    };

    let templateResult: TemplateLoaderResult;

    if (this.config.enableSmartSelection) {
      // Use smart selection to analyze site and compose features
      this.emit('generation:progress', { phase: 'Analyzing site structure', progress: 15 });
      this.log('Smart template selection enabled');

      templateResult = await loadTemplateWithSmartSelection(templateConfig);

      // Store results for manifest
      this.siteAnalysis = templateResult.siteAnalysis;
      this.templateSelection = templateResult.templateSelection;
      this.featureComposition = templateResult.featureComposition;

      if (this.siteAnalysis) {
        this.log(`Site classified as: ${this.siteAnalysis.siteType}`);
      }
      if (this.templateSelection) {
        this.log(`Selected features: ${this.templateSelection.features.join(', ') || 'none'}`);
      }
      if (this.featureComposition) {
        this.log(`Composed ${this.featureComposition.composedFeatures.length} features`);
      }

      // Log navigation info
      const navigation = this.config.siteExtraction.navigation;
      if (navigation) {
        this.log(`Navigation extracted: ${navigation.mainNav.length} items, sticky=${navigation.isSticky}`);
        if (navigation.ctaButtons?.length) {
          this.log(`CTA buttons: ${navigation.ctaButtons.map(b => b.label).join(', ')}`);
        }
      }
    } else {
      templateResult = await loadTemplate(templateConfig);
    }

    this.generatedFiles = []; // Template loader tracks its own files

    // Phase 2: Extract component patterns
    this.emit('generation:progress', { phase: 'Analyzing components', progress: 40 });
    await this.extractComponents();

    // Phase 3: Generate extracted components (add to template base)
    this.emit('generation:progress', { phase: 'Generating components', progress: 50 });
    await this.generateExtractedComponents();

    // Phase 4: Generate pages from extraction
    this.emit('generation:progress', { phase: 'Generating pages', progress: 70 });
    await this.generatePages();

    // Phase 5: Generate manifest
    this.emit('generation:progress', { phase: 'Finalizing', progress: 95 });
    const project = await this.generateManifest();

    this.emit('generation:completed');

    return project;
  }

  /**
   * Legacy: Generate project from scratch (string templates).
   */
  private async generateFromScratch(): Promise<GeneratedProject> {
    // Phase 1: Create directory structure
    this.emit('generation:progress', { phase: 'Creating directories', progress: 10 });
    await this.createDirectoryStructure();

    // Phase 2: Generate config files
    this.emit('generation:progress', { phase: 'Generating config files', progress: 20 });
    await this.generateConfigFilesLegacy();

    // Phase 3: Extract components
    this.emit('generation:progress', { phase: 'Extracting components', progress: 30 });
    await this.extractComponents();

    // Phase 4: Generate components
    this.emit('generation:progress', { phase: 'Generating components', progress: 40 });
    await this.generateComponents();

    // Phase 5: Generate pages
    this.emit('generation:progress', { phase: 'Generating pages', progress: 60 });
    await this.generatePages();

    // Phase 6: Copy assets
    this.emit('generation:progress', { phase: 'Copying assets', progress: 80 });
    await this.copyAssets();

    // Phase 7: Generate manifest
    this.emit('generation:progress', { phase: 'Finalizing', progress: 95 });
    const project = await this.generateManifest();

    this.emit('generation:completed');

    return project;
  }

  /**
   * Generate components extracted from the source site.
   * Adds to the template's base components.
   */
  private async generateExtractedComponents(): Promise<void> {
    // Only generate components that aren't already in the template
    const templateComponents = ['Header', 'Footer', 'Hero', 'Features', 'CTA', 'Testimonials', 'Section'];

    for (const pattern of this.componentPatterns) {
      // Skip if template already has this component type
      if (templateComponents.includes(pattern.name)) continue;

      const code = pattern.code || this.generateDefaultComponent(pattern);
      await this.writeFile(
        `components/${pattern.name}.tsx`,
        code,
        'component'
      );
    }

    // Update components/index.ts to include extracted components
    const additionalExports = this.componentPatterns
      .filter(p => !templateComponents.includes(p.name))
      .map(p => `export { ${p.name} } from './${p.name}';`)
      .join('\n');

    if (additionalExports) {
      // Read existing index, append new exports
      const indexPath = join(this.projectDir, 'components', 'index.ts');
      try {
        const { readFile } = await import('fs/promises');
        let existingContent = await readFile(indexPath, 'utf-8');
        existingContent = existingContent.replace('// {{ADDITIONAL_EXPORTS}}', additionalExports);
        await writeFile(indexPath, existingContent, 'utf-8');
      } catch {
        // If file doesn't exist, create it
        await this.writeFile('components/index.ts', additionalExports, 'component');
      }
    }
  }

  /**
   * Create directory structure.
   */
  private async createDirectoryStructure(): Promise<void> {
    const dirs = [
      this.projectDir,
      join(this.projectDir, 'app'),
      join(this.projectDir, 'components'),
      join(this.projectDir, 'public'),
      join(this.projectDir, 'public', 'assets'),
      join(this.projectDir, 'public', 'assets', 'images'),
      join(this.projectDir, 'public', 'assets', 'fonts'),
      join(this.projectDir, 'lib'),
      join(this.projectDir, 'styles'),
    ];

    for (const dir of dirs) {
      await mkdir(dir, { recursive: true });
    }
  }

  /**
   * Generate config files (legacy mode with inline templates).
   */
  private async generateConfigFilesLegacy(): Promise<void> {
    const projectName = this.config.projectName ||
      this.config.siteExtraction.sourceDomain.replace(/\./g, '-');

    // Inline templates for legacy mode
    const packageJson = `{
  "name": "${projectName}",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  },
  "dependencies": {
    "next": "^14.2.0",
    "react": "^18.3.0",
    "react-dom": "^18.3.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "autoprefixer": "^10.4.0",
    "postcss": "^8.4.0",
    "tailwindcss": "^3.4.0",
    "typescript": "^5.0.0"
  }
}`;

    await this.writeFile('package.json', packageJson, 'config');

    // next.config.js
    await this.writeFile('next.config.js', `/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
};
module.exports = nextConfig;
`, 'config');

    // tsconfig.json
    await this.writeFile('tsconfig.json', `{
  "compilerOptions": {
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}`, 'config');

    // postcss.config.js
    await this.writeFile('postcss.config.js', `module.exports = {
  plugins: { tailwindcss: {}, autoprefixer: {} },
};
`, 'config');

    // tailwind.config.ts
    const tailwindConfig = this.tailwindGenerator.generateConfigFile(
      this.config.siteExtraction.combinedCSS,
      this.config.brand
    );
    await this.writeFile('tailwind.config.ts', tailwindConfig, 'config');

    // CSS variables and globals.css
    const cssVariables = this.tailwindGenerator.generateCssVariables(
      this.config.siteExtraction.combinedCSS,
      this.config.brand
    );
    await this.writeFile('app/globals.css', `@tailwind base;
@tailwind components;
@tailwind utilities;

${cssVariables}

body { font-family: var(--font-body, system-ui, sans-serif); }
h1, h2, h3, h4, h5, h6 { font-family: var(--font-heading, system-ui, sans-serif); }
`, 'style');

    // Root layout
    const siteName = this.config.siteExtraction.siteName || projectName;
    const siteDescription = this.config.siteExtraction.pages[0]?.metadata?.data?.seo?.description || '';
    await this.writeFile('app/layout.tsx', `import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '${siteName}',
  description: '${siteDescription}',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-foreground">{children}</body>
    </html>
  );
}
`, 'layout');
  }

  /**
   * Extract component patterns.
   */
  private async extractComponents(): Promise<void> {
    const result = this.componentExtractor.extract(this.config.siteExtraction.pages);
    this.componentPatterns = result.patterns;

    // Update page generator with patterns, asset manifest, and style tokens
    this.pageGenerator = new PageGenerator({
      typescript: this.config.cloneConfig.typescript,
      appRouter: true,
      includeMetadata: true,
      componentPatterns: this.componentPatterns,
      assetManifest: this.config.assetManifest,
      styleTokens: this.cachedStyleTokens,
    });
  }

  /**
   * Generate component files.
   */
  private async generateComponents(): Promise<void> {
    // Generate layout components first
    for (const pattern of this.componentPatterns) {
      if (['header', 'footer', 'navigation'].includes(pattern.type)) {
        const code = pattern.code || this.generateDefaultComponent(pattern);
        await this.writeFile(
          `components/${pattern.name}.tsx`,
          code,
          'component'
        );
      }
    }

    // Generate section components
    for (const pattern of this.componentPatterns) {
      if (!['header', 'footer', 'navigation'].includes(pattern.type)) {
        const code = pattern.code || this.generateDefaultComponent(pattern);
        await this.writeFile(
          `components/${pattern.name}.tsx`,
          code,
          'component'
        );
      }
    }

    // Generate components index
    const exports = this.componentPatterns
      .map(p => `export { ${p.name} } from './${p.name}';`)
      .join('\n');
    await this.writeFile('components/index.ts', exports, 'component');
  }

  /**
   * Generate default component code.
   */
  private generateDefaultComponent(pattern: ComponentPattern): string {
    return `interface ${pattern.name}Props {
  children?: React.ReactNode;
}

export function ${pattern.name}({ children }: ${pattern.name}Props) {
  return (
    <section className="py-12 px-4">
      <div className="container mx-auto max-w-6xl">
        {children}
      </div>
    </section>
  );
}
`;
  }

  /**
   * Generate page files.
   */
  private async generatePages(): Promise<void> {
    for (const pageResult of this.config.siteExtraction.pages) {
      if (!pageResult.success) continue;

      const generatedPage = this.pageGenerator.generate(pageResult);

      // Ensure directory exists
      const pagePath = join(this.projectDir, 'app', generatedPage.filePath);
      const pageDir = dirname(pagePath);
      await mkdir(pageDir, { recursive: true });

      await this.writeFile(
        `app/${generatedPage.filePath}`,
        generatedPage.content,
        'page'
      );
    }
  }

  /**
   * Copy assets to public directory.
   */
  private async copyAssets(): Promise<void> {
    if (!this.config.assetManifest) return;

    for (const asset of this.config.assetManifest.assets) {
      if (!existsSync(asset.localPath)) continue;

      // Determine destination
      const typeDir = asset.type === 'font' ? 'fonts' : 'images';
      const filename = asset.localPath.split(/[/\\]/).pop() || '';
      const destPath = join(this.projectDir, 'public', 'assets', typeDir, filename);

      try {
        await copyFile(asset.localPath, destPath);
        this.generatedFiles.push({
          path: `public/assets/${typeDir}/${filename}`,
          type: 'asset',
          sizeBytes: asset.sizeBytes,
        });
      } catch (error) {
        console.warn(`[NextJSGenerator] Failed to copy asset ${asset.localPath}:`, error);
      }
    }
  }

  /**
   * Generate project manifest.
   */
  private async generateManifest(): Promise<GeneratedProject> {
    const projectName = this.config.projectName ||
      this.config.siteExtraction.sourceDomain.replace(/\./g, '-');

    const totalSizeBytes = this.generatedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);

    const project: GeneratedProject = {
      name: projectName,
      directory: this.projectDir,
      framework: 'nextjs-app',
      typescript: this.config.cloneConfig.typescript,
      tailwind: this.config.cloneConfig.tailwind,
      files: this.generatedFiles,
      totalFiles: this.generatedFiles.length,
      totalSizeBytes,
      pagesGenerated: this.config.siteExtraction.pages.filter(p => p.success).length,
      componentsExtracted: this.componentPatterns.length,
      generatedAt: new Date().toISOString(),
      // Smart selection results
      siteAnalysis: this.siteAnalysis ? {
        siteType: this.siteAnalysis.siteType,
        confidence: this.siteAnalysis.confidence,
        detectedFeatures: this.siteAnalysis.detectedFeatures,
      } : undefined,
      composedFeatures: this.templateSelection?.features,
      featureComposition: this.featureComposition ? {
        composedFeatures: this.featureComposition.composedFeatures,
        filesCreated: this.featureComposition.filesCreated,
        warnings: this.featureComposition.warnings,
      } : undefined,
    };

    // Save manifest
    await this.writeFile(
      'generated-project.json',
      JSON.stringify(project, null, 2),
      'other'
    );

    return project;
  }

  /**
   * Write a file and track it.
   */
  private async writeFile(
    relativePath: string,
    content: string,
    type: 'page' | 'component' | 'layout' | 'style' | 'config' | 'asset' | 'other'
  ): Promise<void> {
    const fullPath = join(this.projectDir, relativePath);
    await writeFile(fullPath, content, 'utf-8');

    const sizeBytes = Buffer.byteLength(content, 'utf-8');
    this.generatedFiles.push({ path: relativePath, type, sizeBytes });

    this.emit('generation:file-created', { file: relativePath });
  }
}

/**
 * Create a Next.js generator.
 */
export function createNextJSGenerator(
  config: NextJSGeneratorConfig
): NextJSGenerator {
  return new NextJSGenerator(config);
}
