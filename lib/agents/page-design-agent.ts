/**
 * DesignForge Page Design Agent
 *
 * Phase 7 of the DesignForge pipeline - Dynamic Page Designer.
 * Takes all previous phase outputs and generates comprehensive page designs
 * with layout, UI, UX, animation, copy, images, and video specifications.
 *
 * @module designforge/lib/agents/page-design-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';
import {
  PageDesignSpecSchema,
  type PageDesignSpec,
  type LayoutSpec,
  type UISpec,
  type UXSpec,
  type AnimationSpec,
  type ContentSpec,
  createPageDesignSpec,
} from '../types/page-designer';
import type { SitemapPage } from '../types/site-plan';
import type { PageReviewOutput, SiteContextOutput, PageOptimizationOutput, EnhancedDesignCritiqueOutput } from '../types/multi-phase-review';
import type { PageCopyAnalysisOutput, SiteMessagingSynthesisOutput, PageCopyRecommendationsOutput, CopywritingProposalOutput } from '../types/copywriting';

// =============================================================================
// Types
// =============================================================================

/**
 * Input for the page design agent.
 */
export interface PageDesignInput {
  /** The sitemap page to design */
  sitemapPage: SitemapPage;
  /** Run ID */
  runId: string;
  /** Screenshot paths for reference (optional) */
  screenshotPaths?: {
    desktop?: string;
    tablet?: string;
    mobile?: string;
  };

  // Previous phase outputs for context
  /** Phase 1 page review (if available) */
  pageReview?: PageReviewOutput;
  /** Phase 2 site context */
  siteContext?: SiteContextOutput;
  /** Phase 3 page optimization */
  pageOptimization?: PageOptimizationOutput;
  /** Phase 4 enhanced critique */
  enhancedCritique?: EnhancedDesignCritiqueOutput;
  /** Phase 1C page copy analysis */
  pageCopyAnalysis?: PageCopyAnalysisOutput;
  /** Phase 2C site messaging synthesis */
  siteMessaging?: SiteMessagingSynthesisOutput;
  /** Phase 3C page copy recommendations */
  copyRecommendations?: PageCopyRecommendationsOutput;
  /** Phase 4C copywriting proposal */
  copywritingProposal?: CopywritingProposalOutput;

  // Design constraints
  /** Brand guidelines to follow */
  brandGuidelines?: {
    colorPalette?: string[];
    fonts?: string[];
    logoUrl?: string;
    styleGuideUrl?: string;
  };
  /** Target audience description */
  targetAudience?: string;
  /** Industry/vertical */
  industry?: string;
  /** Design style preference */
  designStyle?: 'modern' | 'classic' | 'minimal' | 'bold' | 'playful' | 'corporate';
}

/**
 * Options for page design agent execution.
 */
export interface PageDesignAgentOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for design generation in milliseconds (default: 300000 = 5 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Output directory for saving results */
  outputDir?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Design depth */
  designDepth?: 'quick' | 'standard' | 'comprehensive';
}

/**
 * Result of page design agent execution.
 */
export interface PageDesignAgentResult {
  /** Whether the design was successful */
  success: boolean;
  /** The design output (if successful) */
  output?: PageDesignSpec;
  /** Error message (if failed) */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Raw LLM response */
  rawResponse?: string;
}

/**
 * Regeneration input for updating specific parts of a design.
 */
export interface RegenerationInput {
  /** Existing page design to update */
  existingDesign: PageDesignSpec;
  /** Scope of regeneration */
  scope: 'full' | 'layout' | 'ui' | 'ux' | 'animation' | 'copy' | 'images' | 'videos' | 'section';
  /** Specific section ID (if scope is 'section') */
  targetSectionId?: string;
  /** User instructions for regeneration */
  instructions: string;
  /** Element IDs to preserve */
  keepElements?: string[];
  /** Feedback to address */
  feedbackToAddress?: string[];
}

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes - design tasks need more time
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'page-design.md');

// =============================================================================
// Page Design Agent Class
// =============================================================================

/**
 * Agent for generating comprehensive page designs.
 */
export class PageDesignAgent {
  private options: Required<PageDesignAgentOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;
  private skillLoader: SkillLoader;

  constructor(options: PageDesignAgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      outputDir: options.outputDir ?? '',
      verbose: options.verbose ?? false,
      designDepth: options.designDepth ?? 'standard',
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
    } catch (error) {
      // Fall back to inline template if file not found
      this.log('warn', 'Could not load prompt template from file, using inline template');
      return this.getInlinePromptTemplate();
    }
  }

  /**
   * Generate a unique design ID.
   */
  private generateDesignId(): string {
    return `pd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  /**
   * Build context from previous phases.
   */
  private buildPhaseContext(input: PageDesignInput): string {
    const contexts: string[] = [];

    if (input.pageReview) {
      contexts.push(`## Phase 1 - Page Review
Content inventory: ${JSON.stringify(input.pageReview.content, null, 2)}
UI observations: ${JSON.stringify(input.pageReview.ui, null, 2)}
Quality assessment: ${JSON.stringify(input.pageReview.quality, null, 2)}`);
    }

    if (input.siteContext) {
      contexts.push(`## Phase 2 - Site Context
Navigation: ${JSON.stringify(input.siteContext.siteStructure.navigation, null, 2)}
Brand consistency: ${JSON.stringify(input.siteContext.brandConsistency, null, 2)}
Content strategy: ${JSON.stringify(input.siteContext.contentStrategy, null, 2)}`);
    }

    if (input.pageOptimization) {
      contexts.push(`## Phase 3 - Page Optimization
Purpose: ${input.pageOptimization.purpose}
Target audience: ${input.pageOptimization.targetAudience}
Conversion goals: ${input.pageOptimization.conversionGoals.join(', ')}
Strengths: ${input.pageOptimization.strengths.map(s => s.title).join(', ')}
Weaknesses: ${input.pageOptimization.weaknesses.map(w => w.title).join(', ')}
Quick wins: ${input.pageOptimization.quickWins.join(', ')}`);
    }

    if (input.enhancedCritique) {
      contexts.push(`## Phase 4 - Enhanced Critique
Overall score: ${input.enhancedCritique.overallScore}
Visual hierarchy: ${input.enhancedCritique.sections.B_visualHierarchy.rating}
Card density: ${input.enhancedCritique.sections.C_cardDensity.densityVerdict}
Typography: ${JSON.stringify(input.enhancedCritique.sections.E_typography.fontHierarchy)}
Top priorities: ${input.enhancedCritique.topPriorities.map(p => p.title).join(', ')}`);
    }

    if (input.pageCopyAnalysis) {
      contexts.push(`## Phase 1C - Copy Analysis
Copy score: ${input.pageCopyAnalysis.copyScore}
Headline effectiveness: ${input.pageCopyAnalysis.headlineAnalysis.overallEffectiveness}
CTA effectiveness: ${input.pageCopyAnalysis.ctaAnalysis.effectivenessScore}
Tone: ${input.pageCopyAnalysis.toneVoice.primaryTone}`);
    }

    if (input.siteMessaging) {
      contexts.push(`## Phase 2C - Site Messaging
Core message: ${input.siteMessaging.coreMessage.coreMessage || 'Not detected'}
Story coherence: ${input.siteMessaging.storyArc.coherenceScore}
Brand voice score: ${input.siteMessaging.consistency.brandVoiceScore}`);
    }

    if (input.copyRecommendations) {
      contexts.push(`## Phase 3C - Copy Recommendations
Current score: ${input.copyRecommendations.currentScore}
Projected score: ${input.copyRecommendations.projectedScore}
Headline rewrites: ${input.copyRecommendations.headlineRewrites.length}
CTA rewrites: ${input.copyRecommendations.ctaRewrites.length}`);
    }

    if (input.copywritingProposal) {
      contexts.push(`## Phase 4C - Copywriting Proposal
Messaging framework: ${JSON.stringify(input.copywritingProposal.messagingFramework, null, 2)}`);
    }

    return contexts.length > 0
      ? `# Previous Phase Analysis\n\n${contexts.join('\n\n')}`
      : '# No previous phase analysis available';
  }

  /**
   * Build design constraints section.
   */
  private buildConstraints(input: PageDesignInput): string {
    const constraints: string[] = [];

    if (input.brandGuidelines) {
      if (input.brandGuidelines.colorPalette?.length) {
        constraints.push(`- Color palette: ${input.brandGuidelines.colorPalette.join(', ')}`);
      }
      if (input.brandGuidelines.fonts?.length) {
        constraints.push(`- Typography: ${input.brandGuidelines.fonts.join(', ')}`);
      }
      if (input.brandGuidelines.styleGuideUrl) {
        constraints.push(`- Style guide: ${input.brandGuidelines.styleGuideUrl}`);
      }
    }

    if (input.targetAudience) {
      constraints.push(`- Target audience: ${input.targetAudience}`);
    }

    if (input.industry) {
      constraints.push(`- Industry: ${input.industry}`);
    }

    if (input.designStyle) {
      constraints.push(`- Design style: ${input.designStyle}`);
    }

    return constraints.length > 0
      ? `# Design Constraints\n\n${constraints.join('\n')}`
      : '';
  }

  /**
   * Build the prompt with variable substitution and skill injection.
   */
  private async buildPrompt(input: PageDesignInput): Promise<string> {
    const template = await this.loadPromptTemplate();
    const phaseContext = this.buildPhaseContext(input);
    const constraints = this.buildConstraints(input);

    // Build skill context
    const skillContext: SkillContext = {
      pageType: input.sitemapPage.type,
      hasVideo: this.detectVideoContent(input),
      isMarketingPage: this.isMarketingPage(input.sitemapPage.type),
    };

    // Load skills for page-design-agent
    const skillContent = await this.skillLoader.getSkillContextForAgent(
      'page-design-agent',
      skillContext
    );

    this.log('info', `Injected ${skillContent.length} chars of skill context`);

    // Simple variable substitution
    let prompt = template
      .replace(/\{\{pagePath\}\}/g, input.sitemapPage.path)
      .replace(/\{\{pageTitle\}\}/g, input.sitemapPage.title)
      .replace(/\{\{pageType\}\}/g, input.sitemapPage.type)
      .replace(/\{\{pageDescription\}\}/g, input.sitemapPage.description || '')
      .replace(/\{\{runId\}\}/g, input.runId)
      .replace(/\{\{phaseContext\}\}/g, phaseContext)
      .replace(/\{\{constraints\}\}/g, constraints)
      .replace(/\{\{designDepth\}\}/g, this.options.designDepth)
      .replace(/\{\{skillContext\}\}/g, skillContent);

    // Add explicit JSON output instruction
    prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageDesignSpec schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

    return prompt;
  }

  /**
   * Detect if input contains video/animation requirements.
   */
  private detectVideoContent(input: PageDesignInput): boolean {
    const contentStr = JSON.stringify(input).toLowerCase();
    return (
      contentStr.includes('video') ||
      contentStr.includes('animation') ||
      contentStr.includes('remotion') ||
      contentStr.includes('motion')
    );
  }

  /**
   * Check if page type is marketing-focused.
   */
  private isMarketingPage(pageType: string): boolean {
    const marketingTypes = ['landing', 'home', 'pricing', 'features', 'product', 'campaign'];
    return marketingTypes.some((t) => pageType.toLowerCase().includes(t));
  }

  /**
   * Build the regeneration prompt.
   */
  private async buildRegenerationPrompt(input: RegenerationInput): Promise<string> {
    const existingDesignJson = JSON.stringify(input.existingDesign, null, 2);

    let scopeInstructions = '';
    switch (input.scope) {
      case 'layout':
        scopeInstructions = 'Focus ONLY on the layout specification. Keep all other specs (UI, UX, animation, content) unchanged.';
        break;
      case 'ui':
        scopeInstructions = 'Focus ONLY on the UI specification (colors, typography, spacing, components). Keep layout, UX, animation, and content unchanged.';
        break;
      case 'ux':
        scopeInstructions = 'Focus ONLY on the UX specification (user flows, interactions, navigation, accessibility). Keep layout, UI, animation, and content unchanged.';
        break;
      case 'animation':
        scopeInstructions = 'Focus ONLY on the animation specification (transitions, micro-interactions, scroll animations). Keep layout, UI, UX, and content unchanged.';
        break;
      case 'copy':
        scopeInstructions = 'Focus ONLY on the copy/text content. Keep all design specifications unchanged.';
        break;
      case 'images':
        scopeInstructions = 'Focus ONLY on image assets (prompts, dimensions, alt text). Keep all other specs unchanged.';
        break;
      case 'videos':
        scopeInstructions = 'Focus ONLY on video assets. Keep all other specs unchanged.';
        break;
      case 'section':
        scopeInstructions = `Focus ONLY on section ID: ${input.targetSectionId}. Keep all other sections unchanged.`;
        break;
      default:
        scopeInstructions = 'Regenerate the full page design based on the instructions.';
    }

    const keepElementsInstructions = input.keepElements?.length
      ? `\n\nIMPORTANT: Preserve the following element IDs unchanged: ${input.keepElements.join(', ')}`
      : '';

    const feedbackInstructions = input.feedbackToAddress?.length
      ? `\n\nAddress the following feedback:\n${input.feedbackToAddress.map(f => `- ${f}`).join('\n')}`
      : '';

    return `You are a Page Design Agent for DesignForge. You need to REGENERATE parts of an existing page design.

# Existing Design
\`\`\`json
${existingDesignJson}
\`\`\`

# Regeneration Scope
${scopeInstructions}

# User Instructions
${input.instructions}
${keepElementsInstructions}
${feedbackInstructions}

# Output Requirements
Return the COMPLETE updated PageDesignSpec with the changes applied. Increment the version number by 1.

IMPORTANT: Your response MUST be valid JSON matching the PageDesignSpec schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;
  }

  /**
   * Parse and validate the agent output.
   */
  private parseOutput(rawOutput: string, input: PageDesignInput): PageDesignSpec {
    let resultContent = rawOutput.trim();

    // First, try to parse as Claude CLI JSON output
    try {
      const cliOutput = JSON.parse(resultContent);
      if (cliOutput.type === 'result' && cliOutput.result) {
        resultContent = cliOutput.result;
      }
    } catch {
      // Not a Claude CLI JSON output, treat as raw content
    }

    // Handle markdown code blocks
    const jsonMatch = resultContent.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonMatch) {
      resultContent = jsonMatch[1].trim();
    }

    // Parse the inner JSON
    const parsed = JSON.parse(resultContent);

    // Create base design spec with required fields
    const now = new Date().toISOString();
    const baseSpec = createPageDesignSpec(
      input.sitemapPage.path,
      input.runId,
      input.sitemapPage.title,
      input.sitemapPage.type
    );

    // Merge parsed output with base spec, ensuring all required fields
    const validated = PageDesignSpecSchema.parse({
      ...baseSpec,
      ...parsed,
      id: parsed.id ?? this.generateDesignId(),
      sitemapPagePath: input.sitemapPage.path,
      runId: input.runId,
      title: parsed.title ?? input.sitemapPage.title,
      pageType: parsed.pageType ?? input.sitemapPage.type,
      description: parsed.description ?? input.sitemapPage.description,
      status: 'draft',
      version: parsed.version ?? 1,
      versionHistory: parsed.versionHistory ?? [],
      feedback: parsed.feedback ?? [],
      generatedAt: now,
      lastModifiedAt: now,
    });

    return validated;
  }

  /**
   * Run the page design agent on a single input.
   */
  async run(input: PageDesignInput): Promise<PageDesignAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Designing page: ${input.sitemapPage.path}`);

      // Build the prompt
      const prompt = await this.buildPrompt(input);

      // Collect files for vision analysis
      const files: string[] = [];
      if (input.screenshotPaths?.desktop) files.push(input.screenshotPaths.desktop);
      if (input.screenshotPaths?.tablet) files.push(input.screenshotPaths.tablet);
      if (input.screenshotPaths?.mobile) files.push(input.screenshotPaths.mobile);

      // Run Claude
      const result = await this.runner.run({
        prompt,
        files: files.length > 0 ? files : undefined,
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries,
      });

      if (!result.success) {
        this.log('error', `Claude execution failed: ${result.error}`);
        return {
          success: false,
          error: result.error ?? 'Claude execution failed',
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }

      // Parse the output
      try {
        const output = this.parseOutput(result.stdout, input);

        this.log('info', `Successfully designed: ${input.sitemapPage.path}`);

        return {
          success: true,
          output,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      } catch (parseError) {
        return {
          success: false,
          error: `Failed to parse agent output: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Agent execution error: ${error instanceof Error ? error.message : String(error)}`,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Regenerate parts of an existing design.
   */
  async regenerate(input: RegenerationInput): Promise<PageDesignAgentResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Regenerating ${input.scope} for page: ${input.existingDesign.sitemapPagePath}`);

      // Build the regeneration prompt
      const prompt = await this.buildRegenerationPrompt(input);

      // Run Claude
      const result = await this.runner.run({
        prompt,
        timeoutMs: this.options.timeoutMs,
        maxRetries: this.options.maxRetries,
      });

      if (!result.success) {
        this.log('error', `Claude execution failed: ${result.error}`);
        return {
          success: false,
          error: result.error ?? 'Claude execution failed',
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }

      // Parse the output - use existing design for defaults
      try {
        let resultContent = result.stdout.trim();

        // Try to parse as Claude CLI JSON output
        try {
          const cliOutput = JSON.parse(resultContent);
          if (cliOutput.type === 'result' && cliOutput.result) {
            resultContent = cliOutput.result;
          }
        } catch {
          // Not a Claude CLI JSON output
        }

        // Handle markdown code blocks
        const jsonMatch = resultContent.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
          resultContent = jsonMatch[1].trim();
        }

        const parsed = JSON.parse(resultContent);
        const now = new Date().toISOString();

        // Merge with existing design
        const output = PageDesignSpecSchema.parse({
          ...input.existingDesign,
          ...parsed,
          version: input.existingDesign.version + 1,
          lastModifiedAt: now,
          status: 'draft',
          versionHistory: [
            ...input.existingDesign.versionHistory,
            {
              version: input.existingDesign.version,
              timestamp: input.existingDesign.lastModifiedAt,
              summary: `Before ${input.scope} regeneration`,
              regenerationScope: input.scope,
              snapshotId: `snapshot-${input.existingDesign.version}`,
            },
          ],
        });

        this.log('info', `Successfully regenerated: ${input.existingDesign.sitemapPagePath}`);

        return {
          success: true,
          output,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      } catch (parseError) {
        return {
          success: false,
          error: `Failed to parse regeneration output: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
          durationMs: Date.now() - startTime,
          rawResponse: result.stdout,
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Regeneration error: ${error instanceof Error ? error.message : String(error)}`,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Run the page design agent on multiple sitemap pages in parallel.
   */
  async runBatch(
    inputs: PageDesignInput[],
    options: { concurrency?: number } = {}
  ): Promise<PageDesignAgentResult[]> {
    const concurrency = options.concurrency ?? 2; // Lower concurrency for design tasks
    const results: PageDesignAgentResult[] = [];
    const queue = [...inputs];

    // Process in batches
    while (queue.length > 0) {
      const batch = queue.splice(0, concurrency);
      const batchPromises = batch.map((input) => this.run(input));
      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = `[PageDesignAgent]`;
      switch (level) {
        case 'info':
          console.log(`${prefix} ${message}`);
          break;
        case 'warn':
          console.warn(`${prefix} ${message}`);
          break;
        case 'error':
          console.error(`${prefix} ${message}`);
          break;
      }
    }
  }

  /**
   * Inline prompt template as fallback.
   */
  private getInlinePromptTemplate(): string {
    return `You are a Page Design Agent for DesignForge. Your task is to generate a comprehensive page design specification.

# Page Information
- Path: {{pagePath}}
- Title: {{pageTitle}}
- Type: {{pageType}}
- Description: {{pageDescription}}
- Run ID: {{runId}}
- Design Depth: {{designDepth}}

{{phaseContext}}

{{constraints}}

# Your Task

Generate a complete PageDesignSpec with the following components:

## 1. Layout Specification
- Layout type (single-column, two-column, grid, hero-sections, etc.)
- Page sections with order, type, and content
- Responsive breakpoint configurations
- Grid system settings

## 2. UI Specification
- Color palette (primary, neutrals, semantic colors)
- Typography (heading font, body font, type scale)
- Spacing system (base unit, scale, semantic tokens)
- Component specifications

## 3. UX Specification
- User flows for key actions
- Interaction specifications
- Navigation pattern
- Accessibility features
- Loading, error, and empty states

## 4. Animation Specification
- Page transitions
- Micro-interactions
- Scroll animations
- Loading states

## 5. Content Specification
- Copy blocks (headlines, body text, CTAs)
- Image assets with generation prompts
- Video assets with generation prompts
- Icons

# Output Format

Return a JSON object matching the PageDesignSpec schema with all required fields populated.
The design should be:
- Modern and visually appealing
- Accessible (WCAG 2.1 AA compliant)
- Responsive across all breakpoints
- Performance-optimized
- Consistent with brand guidelines (if provided)
- Aligned with the analysis from previous phases`;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new page design agent instance.
 */
export function createPageDesignAgent(
  options?: PageDesignAgentOptions
): PageDesignAgent {
  return new PageDesignAgent(options);
}

/**
 * Run page design on a single sitemap page.
 */
export async function runPageDesign(
  input: PageDesignInput,
  options?: PageDesignAgentOptions
): Promise<PageDesignAgentResult> {
  const agent = createPageDesignAgent(options);
  return agent.run(input);
}

/**
 * Run page design on multiple sitemap pages.
 */
export async function runPageDesigns(
  inputs: PageDesignInput[],
  options?: PageDesignAgentOptions & { concurrency?: number }
): Promise<PageDesignAgentResult[]> {
  const agent = createPageDesignAgent(options);
  return agent.runBatch(inputs, { concurrency: options?.concurrency });
}

/**
 * Regenerate parts of an existing design.
 */
export async function regenerateDesign(
  input: RegenerationInput,
  options?: PageDesignAgentOptions
): Promise<PageDesignAgentResult> {
  const agent = createPageDesignAgent(options);
  return agent.regenerate(input);
}
