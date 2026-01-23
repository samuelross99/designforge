/**
 * DesignForge Developer Handoff Agent
 *
 * Phase 8.2.2 of the wrap-up pipeline.
 * Generates comprehensive developer handoff specifications from page designs,
 * including code specs, component extraction, CSS generation, and
 * implementation guidance.
 *
 * This agent produces:
 * - Component specifications with props and variants
 * - CSS/Tailwind class definitions
 * - Design token extraction
 * - Responsive breakpoint specifications
 * - Accessibility requirements
 * - Animation/interaction specifications
 * - File structure recommendations
 * - Implementation order and dependencies
 *
 * @module designforge/lib/agents/developer-handoff-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';

// =============================================================================
// Output Schema
// =============================================================================

/**
 * Design token specification.
 */
export const DesignTokenSchema = z.object({
  /** Token category */
  category: z.enum([
    'color',
    'typography',
    'spacing',
    'sizing',
    'border-radius',
    'shadow',
    'z-index',
    'transition',
    'breakpoint',
    'other',
  ]),
  /** Token name (CSS variable name) */
  name: z.string(),
  /** Token value */
  value: z.string(),
  /** Tailwind utility class (if applicable) */
  tailwindClass: z.string().optional(),
  /** CSS variable declaration */
  cssVariable: z.string(),
  /** Usage description */
  usage: z.string(),
  /** Where this token is used */
  usedIn: z.array(z.string()),
});
export type DesignToken = z.infer<typeof DesignTokenSchema>;

/**
 * Component prop specification.
 */
export const ComponentPropSchema = z.object({
  /** Prop name */
  name: z.string(),
  /** TypeScript type */
  type: z.string(),
  /** Is required */
  required: z.boolean(),
  /** Default value (if any) */
  defaultValue: z.string().optional(),
  /** Description */
  description: z.string(),
  /** Possible values (for enums/unions) */
  possibleValues: z.array(z.string()).optional(),
});
export type ComponentProp = z.infer<typeof ComponentPropSchema>;

/**
 * Component variant specification.
 */
export const ComponentVariantSchema = z.object({
  /** Variant name */
  name: z.string(),
  /** Variant description */
  description: z.string(),
  /** Props that define this variant */
  props: z.record(z.string(), z.string()),
  /** Tailwind classes for this variant */
  tailwindClasses: z.string(),
  /** When to use this variant */
  useCase: z.string(),
});
export type ComponentVariant = z.infer<typeof ComponentVariantSchema>;

/**
 * Component specification.
 */
export const ComponentSpecSchema = z.object({
  /** Component name (PascalCase) */
  name: z.string(),
  /** File path recommendation */
  filePath: z.string(),
  /** Component description */
  description: z.string(),
  /** Component category */
  category: z.enum([
    'layout',
    'navigation',
    'form',
    'feedback',
    'data-display',
    'media',
    'overlay',
    'typography',
    'button',
    'card',
    'other',
  ]),
  /** Props */
  props: z.array(ComponentPropSchema),
  /** Variants */
  variants: z.array(ComponentVariantSchema),
  /** Base Tailwind classes */
  baseTailwindClasses: z.string(),
  /** Responsive behavior */
  responsiveBehavior: z.object({
    mobile: z.string(),
    tablet: z.string().optional(),
    desktop: z.string(),
  }),
  /** Accessibility requirements */
  accessibility: z.object({
    role: z.string().optional(),
    ariaAttributes: z.array(z.string()),
    keyboardInteraction: z.array(z.string()),
    screenReaderConsiderations: z.array(z.string()),
  }),
  /** Animation/interaction specs */
  interactions: z.array(z.object({
    trigger: z.string(),
    animation: z.string(),
    duration: z.string(),
    easing: z.string(),
    tailwindTransition: z.string().optional(),
  })),
  /** Children/slot specifications */
  slots: z.array(z.object({
    name: z.string(),
    description: z.string(),
    required: z.boolean(),
  })),
  /** Dependencies (other components) */
  dependencies: z.array(z.string()),
  /** Example usage code */
  exampleUsage: z.string(),
  /** Implementation notes */
  implementationNotes: z.array(z.string()),
});
export type ComponentSpec = z.infer<typeof ComponentSpecSchema>;

/**
 * Section specification for page layout.
 */
export const SectionSpecificationSchema = z.object({
  /** Section ID */
  id: z.string(),
  /** Section name */
  name: z.string(),
  /** Section type */
  type: z.string(),
  /** Order on page */
  order: z.number().int().nonnegative(),
  /** Components used in this section */
  components: z.array(z.string()),
  /** Layout (grid/flex configuration) */
  layout: z.object({
    type: z.enum(['grid', 'flex', 'block', 'absolute']),
    configuration: z.string(),
    tailwindClasses: z.string(),
  }),
  /** Background */
  background: z.object({
    type: z.enum(['color', 'gradient', 'image', 'video', 'none']),
    value: z.string(),
    tailwindClasses: z.string(),
  }),
  /** Padding */
  padding: z.object({
    mobile: z.string(),
    tablet: z.string().optional(),
    desktop: z.string(),
    tailwindClasses: z.string(),
  }),
  /** Content copy */
  copy: z.object({
    heading: z.string().optional(),
    subheading: z.string().optional(),
    body: z.string().optional(),
    ctas: z.array(z.object({
      text: z.string(),
      action: z.string(),
      variant: z.string(),
    })),
  }),
  /** Images/media required */
  media: z.array(z.object({
    type: z.enum(['image', 'video', 'icon', 'illustration']),
    description: z.string(),
    dimensions: z.object({
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    }).optional(),
    altText: z.string(),
    format: z.string().optional(),
  })),
});
export type SectionSpecification = z.infer<typeof SectionSpecificationSchema>;

/**
 * Page specification.
 */
export const PageSpecificationSchema = z.object({
  /** Page ID */
  pageId: z.string(),
  /** Page URL/route */
  route: z.string(),
  /** Page title */
  title: z.string(),
  /** Meta description */
  metaDescription: z.string(),
  /** Page type */
  pageType: z.string(),
  /** File path recommendation */
  filePath: z.string(),
  /** Layout template to use */
  layoutTemplate: z.string(),
  /** Sections */
  sections: z.array(SectionSpecificationSchema),
  /** Page-level components */
  pageComponents: z.array(z.string()),
  /** Data requirements */
  dataRequirements: z.array(z.object({
    name: z.string(),
    type: z.string(),
    source: z.enum(['static', 'api', 'cms', 'database', 'user-input']),
    description: z.string(),
  })),
  /** SEO requirements */
  seoRequirements: z.object({
    title: z.string(),
    description: z.string(),
    ogImage: z.string().optional(),
    structuredData: z.array(z.string()),
  }),
});
export type PageSpecification = z.infer<typeof PageSpecificationSchema>;

/**
 * CSS specification for custom styles.
 */
export const CSSSpecificationSchema = z.object({
  /** CSS file path */
  filePath: z.string(),
  /** CSS custom properties (variables) */
  customProperties: z.array(z.object({
    name: z.string(),
    value: z.string(),
    description: z.string(),
  })),
  /** Global styles */
  globalStyles: z.string(),
  /** Component-specific styles (non-Tailwind) */
  componentStyles: z.array(z.object({
    component: z.string(),
    styles: z.string(),
    reason: z.string(),
  })),
  /** Animation keyframes */
  keyframes: z.array(z.object({
    name: z.string(),
    keyframes: z.string(),
    usage: z.string(),
  })),
  /** Tailwind config extensions */
  tailwindExtensions: z.object({
    colors: z.record(z.string(), z.string()).optional(),
    spacing: z.record(z.string(), z.string()).optional(),
    fontSize: z.record(z.string(), z.string()).optional(),
    fontFamily: z.record(z.string(), z.string()).optional(),
    borderRadius: z.record(z.string(), z.string()).optional(),
    boxShadow: z.record(z.string(), z.string()).optional(),
    animation: z.record(z.string(), z.string()).optional(),
  }),
});
export type CSSSpecification = z.infer<typeof CSSSpecificationSchema>;

/**
 * File structure recommendation.
 */
export const FileStructureSchema = z.object({
  /** Root directory */
  rootDir: z.string(),
  /** Directories to create */
  directories: z.array(z.object({
    path: z.string(),
    purpose: z.string(),
  })),
  /** Files to create */
  files: z.array(z.object({
    path: z.string(),
    type: z.enum(['component', 'page', 'layout', 'style', 'config', 'type', 'hook', 'util', 'asset']),
    description: z.string(),
    dependencies: z.array(z.string()),
  })),
});
export type FileStructure = z.infer<typeof FileStructureSchema>;

/**
 * Implementation task.
 */
export const ImplementationTaskSchema = z.object({
  /** Task ID */
  id: z.string(),
  /** Task title */
  title: z.string(),
  /** Task description */
  description: z.string(),
  /** Task type */
  type: z.enum([
    'setup',
    'component',
    'page',
    'style',
    'asset',
    'integration',
    'testing',
    'other',
  ]),
  /** Estimated effort */
  effort: z.enum(['small', 'medium', 'large']),
  /** Files involved */
  files: z.array(z.string()),
  /** Dependencies (other task IDs) */
  dependsOn: z.array(z.string()),
  /** Acceptance criteria */
  acceptanceCriteria: z.array(z.string()),
  /** Code snippet or guidance */
  codeGuidance: z.string().optional(),
});
export type ImplementationTask = z.infer<typeof ImplementationTaskSchema>;

/**
 * Complete developer handoff output.
 */
export const DeveloperHandoffOutputSchema = z.object({
  /** Handoff ID */
  handoffId: z.string(),
  /** Timestamp */
  timestamp: z.string().datetime(),
  /** Project name */
  projectName: z.string(),
  /** Framework target */
  framework: z.enum(['react-nextjs', 'react-vite', 'vue-nuxt', 'vue-vite', 'html-tailwind', 'other']),

  /** Design tokens */
  designTokens: z.array(DesignTokenSchema),

  /** Component specifications */
  components: z.array(ComponentSpecSchema),

  /** Page specifications */
  pages: z.array(PageSpecificationSchema),

  /** CSS specifications */
  cssSpecification: CSSSpecificationSchema,

  /** File structure */
  fileStructure: FileStructureSchema,

  /** Implementation tasks (ordered) */
  implementationTasks: z.array(ImplementationTaskSchema),

  /** Recommended implementation order */
  implementationOrder: z.array(z.string()),

  /** Asset requirements */
  assetRequirements: z.object({
    images: z.array(z.object({
      id: z.string(),
      description: z.string(),
      dimensions: z.object({
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      }),
      format: z.string(),
      altText: z.string(),
      usedIn: z.array(z.string()),
      generationPrompt: z.string().optional(),
    })),
    videos: z.array(z.object({
      id: z.string(),
      description: z.string(),
      duration: z.string().optional(),
      usedIn: z.array(z.string()),
      generationPrompt: z.string().optional(),
    })),
    icons: z.array(z.object({
      name: z.string(),
      library: z.string().optional(),
      usedIn: z.array(z.string()),
    })),
  }),

  /** Global copy/content */
  globalCopy: z.object({
    siteName: z.string(),
    tagline: z.string().optional(),
    navigation: z.array(z.object({
      label: z.string(),
      href: z.string(),
    })),
    footer: z.object({
      copyright: z.string(),
      links: z.array(z.object({
        label: z.string(),
        href: z.string(),
      })),
    }),
  }),

  /** Dependencies to install */
  dependencies: z.object({
    production: z.array(z.object({
      name: z.string(),
      version: z.string().optional(),
      reason: z.string(),
    })),
    development: z.array(z.object({
      name: z.string(),
      version: z.string().optional(),
      reason: z.string(),
    })),
  }),

  /** Environment variables needed */
  environmentVariables: z.array(z.object({
    name: z.string(),
    description: z.string(),
    required: z.boolean(),
    example: z.string().optional(),
  })),

  /** Executive summary */
  summary: z.string(),

  /** Estimated total effort */
  estimatedEffort: z.object({
    components: z.string(),
    pages: z.string(),
    styling: z.string(),
    integration: z.string(),
    total: z.string(),
  }),

  /** Raw LLM response for debugging */
  rawResponse: z.string().optional(),
});
export type DeveloperHandoffOutput = z.infer<typeof DeveloperHandoffOutputSchema>;

// =============================================================================
// Types
// =============================================================================

/**
 * Page design input.
 */
export interface PageDesignInput {
  /** Page ID */
  pageId: string;
  /** Page URL/route */
  route: string;
  /** Page type */
  pageType: string;
  /** Page design JSON */
  design: unknown;
  /** Screenshot path */
  screenshotPath?: string;
}

/**
 * Input for the developer handoff agent.
 */
export interface DeveloperHandoffInput {
  /** Project name */
  projectName: string;
  /** Target framework */
  framework: 'react-nextjs' | 'react-vite' | 'vue-nuxt' | 'vue-vite' | 'html-tailwind' | 'other';
  /** Page designs to process */
  pageDesigns: PageDesignInput[];
  /** Global design (header, footer, nav) */
  globalDesign?: unknown;
  /** Brand guidelines */
  brandGuidelines?: unknown;
  /** Sitemap */
  sitemap?: unknown;
  /** Existing codebase context (for upgrades) */
  existingCodebase?: {
    framework: string;
    componentLibrary?: string;
    stylingApproach?: string;
    existingComponents?: string[];
  };
}

/**
 * Options for developer handoff agent execution.
 */
export interface DeveloperHandoffAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds */
  timeoutMs?: number;
  /** Maximum retries */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Include code snippets */
  includeCodeSnippets?: boolean;
  /** Detail level */
  detailLevel?: 'minimal' | 'standard' | 'comprehensive';
}

/**
 * Result of developer handoff agent execution.
 */
export interface DeveloperHandoffAgentResult {
  /** Whether the generation was successful */
  success: boolean;
  /** The handoff output (if successful) */
  output?: DeveloperHandoffOutput;
  /** Error message (if failed) */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Raw LLM response */
  rawResponse?: string;
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_TIMEOUT_MS = 600000; // 10 minutes (comprehensive generation)
const DEFAULT_MAX_RETRIES = 2;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'developer-handoff.md');

// =============================================================================
// Developer Handoff Agent Class
// =============================================================================

/**
 * Agent for generating comprehensive developer handoff specifications.
 */
export class DeveloperHandoffAgent {
  private options: Required<DeveloperHandoffAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;
  private skillLoader: SkillLoader;

  constructor(options: DeveloperHandoffAgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
      includeCodeSnippets: options.includeCodeSnippets ?? true,
      detailLevel: options.detailLevel ?? 'standard',
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
      defaultTimeoutMs: this.options.timeoutMs,
      maxRetries: this.options.maxRetries,
      verbose: this.options.verbose,
    });

    this.skillLoader = createSkillLoader({ verbose: this.options.verbose });
  }

  /**
   * Load the prompt template from disk.
   */
  private async loadPromptTemplate(): Promise<string> {
    if (this.promptTemplate) {
      return this.promptTemplate;
    }

    try {
      this.promptTemplate = await readFile(PROMPT_TEMPLATE_PATH, 'utf-8');
      return this.promptTemplate;
    } catch {
      this.log('warn', 'Could not load prompt template from file, using inline template');
      return this.getInlinePromptTemplate();
    }
  }

  /**
   * Log a message with level.
   */
  private log(level: 'info' | 'warn' | 'error' | 'debug', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[DeveloperHandoffAgent] [${level.toUpperCase()}]`;
      console.log(`${prefix} ${message}`);
    }
  }

  /**
   * Build the generation prompt with skill injection.
   */
  private async buildPrompt(input: DeveloperHandoffInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    // Build skill context for this agent
    const skillContext: SkillContext = {
      framework: input.framework,
      hasVideo: this.detectVideoContent(input),
      pageType: input.pageDesigns[0]?.pageType,
    };

    // Load and inject skills for developer-handoff-agent
    const skillContent = await this.skillLoader.getSkillContextForAgent(
      'developer-handoff-agent',
      skillContext
    );

    this.log('info', `Injected ${skillContent.length} chars of skill context`);

    const pageList = input.pageDesigns
      .map((p) => `- ${p.route} (${p.pageType})`)
      .join('\n');

    const variables: Record<string, string> = {
      '{{PROJECT_NAME}}': input.projectName,
      '{{FRAMEWORK}}': input.framework,
      '{{PAGE_COUNT}}': String(input.pageDesigns.length),
      '{{PAGE_LIST}}': pageList,
      '{{PAGE_DESIGNS}}': JSON.stringify(input.pageDesigns, null, 2),
      '{{GLOBAL_DESIGN}}': input.globalDesign ? JSON.stringify(input.globalDesign, null, 2) : 'Not provided',
      '{{BRAND_GUIDELINES}}': input.brandGuidelines ? JSON.stringify(input.brandGuidelines, null, 2) : 'Not provided',
      '{{SITEMAP}}': input.sitemap ? JSON.stringify(input.sitemap, null, 2) : 'Not provided',
      '{{EXISTING_CODEBASE}}': input.existingCodebase ? JSON.stringify(input.existingCodebase, null, 2) : 'New project',
      '{{DETAIL_LEVEL}}': this.options.detailLevel,
      '{{INCLUDE_CODE}}': String(this.options.includeCodeSnippets),
      '{{SKILL_CONTEXT}}': skillContent,
    };

    let prompt = template;
    for (const [key, value] of Object.entries(variables)) {
      prompt = prompt.replace(new RegExp(key, 'g'), value);
    }

    return prompt;
  }

  /**
   * Detect if input contains video/animation content.
   */
  private detectVideoContent(input: DeveloperHandoffInput): boolean {
    const designStr = JSON.stringify(input.pageDesigns).toLowerCase();
    return (
      designStr.includes('video') ||
      designStr.includes('animation') ||
      designStr.includes('remotion') ||
      designStr.includes('motion')
    );
  }

  /**
   * Generate developer handoff specifications.
   */
  async generate(input: DeveloperHandoffInput): Promise<DeveloperHandoffAgentResult> {
    const startTime = Date.now();

    this.log('info', `Generating developer handoff for ${input.projectName} (${input.pageDesigns.length} pages)`);

    try {
      const prompt = await this.buildPrompt(input);

      // If we have screenshots, include them
      const imagePaths = input.pageDesigns
        .filter((p) => p.screenshotPath)
        .map((p) => p.screenshotPath as string);

      const result = imagePaths.length > 0
        ? await this.runner.runWithVision({
            prompt,
            imagePaths,
            outputSchema: DeveloperHandoffOutputSchema,
            schemaName: 'DeveloperHandoffOutput',
          })
        : await this.runner.run({
            prompt,
            outputSchema: DeveloperHandoffOutputSchema,
            schemaName: 'DeveloperHandoffOutput',
          });

      if (!result.success || !result.output) {
        throw new Error(result.error || 'Developer handoff generation failed with no output');
      }

      // Add metadata to output
      const output: DeveloperHandoffOutput = {
        ...result.output,
        handoffId: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        projectName: input.projectName,
        framework: input.framework,
        rawResponse: result.rawResponse,
      };

      const durationMs = Date.now() - startTime;
      this.log('info', `Developer handoff generation completed in ${durationMs}ms`);

      return {
        success: true,
        output,
        durationMs,
        rawResponse: result.rawResponse,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      this.log('error', `Developer handoff generation failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        durationMs,
      };
    }
  }

  /**
   * Inline prompt template fallback.
   */
  private getInlinePromptTemplate(): string {
    return `# Developer Handoff Generation

You are an expert frontend developer creating comprehensive handoff specifications.

## Project Information
- Project Name: {{PROJECT_NAME}}
- Target Framework: {{FRAMEWORK}}
- Number of Pages: {{PAGE_COUNT}}
- Detail Level: {{DETAIL_LEVEL}}
- Include Code Snippets: {{INCLUDE_CODE}}

## Best Practices Reference

{{SKILL_CONTEXT}}

IMPORTANT: Follow all best practices from the reference above when generating component specifications, code patterns, and implementation guidance.

## Pages
{{PAGE_LIST}}

## Page Designs
{{PAGE_DESIGNS}}

## Global Design (Header, Footer, Nav)
{{GLOBAL_DESIGN}}

## Brand Guidelines
{{BRAND_GUIDELINES}}

## Sitemap
{{SITEMAP}}

## Existing Codebase
{{EXISTING_CODEBASE}}

## Generation Instructions

Generate comprehensive developer handoff specifications including:

### 1. Design Tokens
- Extract all colors, typography, spacing, etc.
- Provide CSS variable names
- Include Tailwind utility classes

### 2. Component Specifications
- Define all reusable components
- Include props, variants, slots
- Provide Tailwind classes
- Include accessibility requirements
- Add example usage code

### 3. Page Specifications
- Define each page's structure
- List sections and components
- Include data requirements
- Add SEO metadata

### 4. CSS Specifications
- Custom properties
- Tailwind config extensions
- Animation keyframes
- Component-specific styles

### 5. File Structure
- Recommended directory structure
- File naming conventions
- Component organization

### 6. Implementation Tasks
- Ordered task list
- Dependencies between tasks
- Acceptance criteria
- Code guidance

### 7. Asset Requirements
- Images with generation prompts
- Videos with descriptions
- Icons needed

### 8. Dependencies
- npm packages needed
- Development dependencies

## Output Requirements

Provide complete specifications in the JSON schema format.
Be thorough and specific - this will be used by Claude Code to implement the design.
Include all copy/content from the designs.
Ensure accessibility requirements are comprehensive.`;
  }
}
