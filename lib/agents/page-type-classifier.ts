/**
 * DesignForge Page Type Classifier Agent
 *
 * Analyzes page screenshots to determine the page type and identify visual features.
 * Part of the Smart Inspiration Discovery System.
 *
 * @module designforge/lib/agents/page-type-classifier
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import type {
  PageTypeClassifierInput,
  PageTypeClassifierOutput,
  DetailedPageType,
  DetectedFeature,
} from '../types/inspiration-discovery';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for page type classifier execution.
 */
export interface PageTypeClassifierOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds (default: 60000 = 1 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of page type classification.
 */
export interface PageTypeClassifierResult {
  /** Whether the classification was successful */
  success: boolean;
  /** The classification output (if successful) */
  output?: PageTypeClassifierOutput;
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

const DEFAULT_TIMEOUT_MS = 120000; // 2 minutes - vision tasks need more time
const DEFAULT_MAX_RETRIES = 2;

// Valid page types for validation
const VALID_PAGE_TYPES: DetailedPageType[] = [
  'landing', 'dashboard', 'blog-list', 'blog-article', 'pricing',
  'signin', 'signup', 'checkout', 'product-list', 'product-detail',
  'profile', 'settings', 'contact', 'about', 'portfolio',
  'documentation', 'error', 'other',
];

// Valid features for validation
const VALID_FEATURES: DetectedFeature[] = [
  'hero-section', 'navigation-bar', 'footer', 'cta-buttons', 'pricing-table',
  'testimonials', 'feature-grid', 'data-charts', 'data-tables', 'sidebar-nav',
  'card-layout', 'form-fields', 'image-gallery', 'video-embed', 'social-proof',
  'search-bar', 'pagination', 'breadcrumbs', 'tabs', 'accordion', 'modal',
  'toast-notifications',
];

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'page-type-classifier.md');

// =============================================================================
// Page Type Classifier Agent Class
// =============================================================================

/**
 * Agent for classifying page types from screenshots.
 */
export class PageTypeClassifier {
  private options: Required<PageTypeClassifierOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: PageTypeClassifierOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      verbose: options.verbose ?? false,
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
      defaultTimeoutMs: this.options.timeoutMs,
      maxRetries: this.options.maxRetries,
      verbose: this.options.verbose,
    });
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
   * Inline prompt template fallback.
   */
  private getInlinePromptTemplate(): string {
    return `# Page Type Classifier

Analyze the provided screenshot and classify the page type.

## Page Information
- **URL**: {{URL}}
- **Path**: {{PAGE_PATH}}
- **Title**: {{PAGE_TITLE}}

## Output Format
Return JSON with: pageType, confidence (0-1), alternativeTypes, detectedFeatures, reasoning.

Page types: landing, dashboard, blog-list, blog-article, pricing, signin, signup,
checkout, product-list, product-detail, profile, settings, contact, about, portfolio,
documentation, error, other.

Features to detect: hero-section, navigation-bar, footer, cta-buttons, pricing-table,
testimonials, feature-grid, data-charts, data-tables, sidebar-nav, card-layout,
form-fields, image-gallery, video-embed, social-proof, search-bar, pagination,
breadcrumbs, tabs, accordion, modal, toast-notifications.`;
  }

  /**
   * Build the prompt with variable substitution.
   */
  private async buildPrompt(input: PageTypeClassifierInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    // Extract path from URL
    let pagePath = '/';
    try {
      const url = new URL(input.pageUrl);
      pagePath = url.pathname;
    } catch {
      pagePath = input.pagePath || '/';
    }

    return template
      .replace(/\{\{URL\}\}/g, input.pageUrl)
      .replace(/\{\{PAGE_PATH\}\}/g, pagePath)
      .replace(/\{\{PAGE_TITLE\}\}/g, input.pageTitle || 'Unknown');
  }

  /**
   * Log a message with optional prefix.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose || level === 'error') {
      const prefix = '[PageTypeClassifier]';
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
   * Validate and normalize the output from the LLM.
   */
  private validateOutput(raw: unknown): PageTypeClassifierOutput {
    const output = raw as Record<string, unknown>;

    // Validate page type
    let pageType: DetailedPageType = 'other';
    if (typeof output.pageType === 'string' && VALID_PAGE_TYPES.includes(output.pageType as DetailedPageType)) {
      pageType = output.pageType as DetailedPageType;
    }

    // Validate confidence
    let confidence = 0.5;
    if (typeof output.confidence === 'number' && output.confidence >= 0 && output.confidence <= 1) {
      confidence = output.confidence;
    }

    // Validate alternative types
    const alternativeTypes: { type: DetailedPageType; confidence: number }[] = [];
    if (Array.isArray(output.alternativeTypes)) {
      for (const alt of output.alternativeTypes) {
        if (
          typeof alt === 'object' &&
          alt !== null &&
          typeof (alt as Record<string, unknown>).type === 'string' &&
          VALID_PAGE_TYPES.includes((alt as Record<string, unknown>).type as DetailedPageType) &&
          typeof (alt as Record<string, unknown>).confidence === 'number'
        ) {
          alternativeTypes.push({
            type: (alt as Record<string, unknown>).type as DetailedPageType,
            confidence: (alt as Record<string, unknown>).confidence as number,
          });
        }
      }
    }

    // Validate detected features
    const detectedFeatures: DetectedFeature[] = [];
    if (Array.isArray(output.detectedFeatures)) {
      for (const feature of output.detectedFeatures) {
        if (typeof feature === 'string' && VALID_FEATURES.includes(feature as DetectedFeature)) {
          detectedFeatures.push(feature as DetectedFeature);
        }
      }
    }

    // Get reasoning
    const reasoning = typeof output.reasoning === 'string' ? output.reasoning : '';

    return {
      pageType,
      confidence,
      alternativeTypes,
      detectedFeatures,
      reasoning,
    };
  }

  /**
   * Classify a page from its screenshot.
   *
   * @param input - The classification input
   * @returns Classification result
   */
  async classify(input: PageTypeClassifierInput): Promise<PageTypeClassifierResult> {
    const startTime = Date.now();

    try {
      this.log('info', `Classifying page: ${input.pageUrl}`);

      // Build prompt
      const prompt = await this.buildPrompt(input);

      // Read screenshot as base64
      const screenshotBuffer = await readFile(input.screenshotPath);
      const screenshotBase64 = screenshotBuffer.toString('base64');

      // Determine image type from extension
      const ext = input.screenshotPath.toLowerCase().split('.').pop();
      const mediaType = ext === 'png' ? 'image/png' : 'image/jpeg';

      // Run analysis with Claude
      const result = await this.runner.run({
        prompt,
        images: [
          {
            type: 'base64',
            media_type: mediaType,
            data: screenshotBase64,
          },
        ],
      });

      const durationMs = Date.now() - startTime;

      if (!result.success || !result.parsed) {
        throw new Error(result.error || 'Failed to classify page type');
      }

      // Validate and normalize output
      const output = this.validateOutput(result.parsed);

      this.log('info', `Classified as: ${output.pageType} (confidence: ${output.confidence})`);

      return {
        success: true,
        output,
        durationMs,
        rawResponse: result.rawText,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.log('error', `Classification failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        durationMs,
      };
    }
  }

  /**
   * Classify multiple pages in batch.
   *
   * @param inputs - Array of classification inputs
   * @returns Array of classification results
   */
  async classifyBatch(inputs: PageTypeClassifierInput[]): Promise<PageTypeClassifierResult[]> {
    const results: PageTypeClassifierResult[] = [];

    for (const input of inputs) {
      const result = await this.classify(input);
      results.push(result);
    }

    return results;
  }
}

// =============================================================================
// Exports
// =============================================================================

export { VALID_PAGE_TYPES, VALID_FEATURES };
