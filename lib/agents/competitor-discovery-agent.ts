/**
 * DesignForge Competitor Discovery Agent
 *
 * Uses Claude AI to analyze a target website and discover relevant competitors.
 * Part of the Competitor Analysis System.
 *
 * @module designforge/lib/agents/competitor-discovery-agent
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { ClaudeRunner, type ClaudeRunnerConfig } from '../orchestration/claude-runner';
import type {
  CompetitorDiscoveryInput,
  CompetitorDiscoveryOutput,
  CompetitorSite,
} from '../types/competitor-analysis';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for competitor discovery agent execution.
 */
export interface CompetitorDiscoveryOptions {
  /** Claude runner configuration */
  runnerConfig?: ClaudeRunnerConfig;
  /** Timeout for analysis in milliseconds (default: 120000 = 2 min) */
  timeoutMs?: number;
  /** Maximum retries (default: 2) */
  maxRetries?: number;
  /** Enable verbose logging */
  verbose?: boolean;
}

/**
 * Result of competitor discovery.
 */
export interface CompetitorDiscoveryResult {
  /** Whether the discovery was successful */
  success: boolean;
  /** The discovery output (if successful) */
  output?: CompetitorDiscoveryOutput;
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

const DEFAULT_TIMEOUT_MS = 120000; // 2 minutes
const DEFAULT_MAX_RETRIES = 2;

// Get the directory of this module for loading prompt template
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PROMPT_TEMPLATE_PATH = join(__dirname, 'prompts', 'competitor-discovery.md');

// =============================================================================
// Competitor Discovery Agent Class
// =============================================================================

/**
 * Agent for discovering competitors for a target website.
 */
export class CompetitorDiscoveryAgent {
  private options: Required<CompetitorDiscoveryOptions>;
  private runner: ClaudeRunner;
  private promptTemplate: string | null = null;

  constructor(options: CompetitorDiscoveryOptions = {}) {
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
   * Log a message if verbose mode is enabled.
   */
  private log(level: 'info' | 'warn' | 'error', message: string): void {
    if (this.options.verbose) {
      const prefix = `[CompetitorDiscoveryAgent]`;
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
    return `# Competitor Discovery Agent

You are an expert at identifying competitors for websites and businesses.
Your task is to analyze the target website and suggest relevant competitors.

## Target Information
- **URL**: {{TARGET_URL}}
- **Name**: {{TARGET_NAME}}
- **Industry**: {{INDUSTRY}}
- **Market**: {{MARKET}}

## Instructions

1. Analyze the target website's business model, features, and target audience
2. Identify {{MAX_RESULTS}} direct and indirect competitors
3. For each competitor, provide:
   - URL (must be a valid, working URL)
   - Company name
   - Brief description of what they do
   - Relevance score (0-10)
   - Reason why they are a competitor

## Competitor Types to Consider

- **Direct competitors**: Same product/service, same target market
- **Indirect competitors**: Different solution to same problem
- **Aspirational competitors**: Market leaders in similar space
- **Emerging competitors**: Startups or newer entrants

## Output Format

Return valid JSON:
{
  "competitors": [
    {
      "url": "https://example.com",
      "name": "Company Name",
      "description": "What they do",
      "relevanceScore": 8,
      "relevanceReason": "Why they are relevant"
    }
  ],
  "industryInsights": {
    "marketSize": "Optional market size estimate",
    "keyPlayers": ["list", "of", "major", "players"],
    "trends": ["trend1", "trend2"]
  }
}

{{EXISTING_COMPETITORS}}

Important:
- Only suggest real, existing companies with working websites
- Prioritize quality over quantity
- Ensure URLs are correct (no made-up domains)
- Consider both B2B and B2C competitors if relevant`;
  }

  /**
   * Build the prompt for competitor discovery.
   */
  private async buildPrompt(input: CompetitorDiscoveryInput): Promise<string> {
    const template = await this.loadPromptTemplate();

    let existingCompetitorsSection = '';
    if (input.existingCompetitors && input.existingCompetitors.length > 0) {
      existingCompetitorsSection = `
## Already Identified Competitors (do not suggest these)
${input.existingCompetitors.map(url => `- ${url}`).join('\n')}
`;
    }

    return template
      .replace('{{TARGET_URL}}', input.targetSiteUrl)
      .replace('{{TARGET_NAME}}', input.targetSiteName || 'Unknown')
      .replace('{{INDUSTRY}}', input.industry)
      .replace('{{MARKET}}', input.market || 'Global')
      .replace('{{MAX_RESULTS}}', String(input.maxResults))
      .replace('{{EXISTING_COMPETITORS}}', existingCompetitorsSection);
  }

  /**
   * Validate the discovery output.
   */
  private validateOutput(output: any): CompetitorDiscoveryOutput | null {
    if (!output || typeof output !== 'object') {
      return null;
    }

    if (!Array.isArray(output.competitors)) {
      return null;
    }

    // Validate each competitor
    const validatedCompetitors = output.competitors
      .filter((c: any) => {
        if (!c || typeof c !== 'object') return false;
        if (!c.url || typeof c.url !== 'string') return false;
        if (!c.name || typeof c.name !== 'string') return false;

        // Validate URL
        try {
          const url = new URL(c.url);
          if (!['http:', 'https:'].includes(url.protocol)) return false;
        } catch {
          return false;
        }

        return true;
      })
      .map((c: any) => ({
        url: c.url,
        name: c.name,
        description: c.description || '',
        relevanceScore: Math.min(10, Math.max(0, Number(c.relevanceScore) || 5)),
        relevanceReason: c.relevanceReason || '',
      }));

    if (validatedCompetitors.length === 0) {
      return null;
    }

    // Sort by relevance score (highest first)
    validatedCompetitors.sort((a: any, b: any) => b.relevanceScore - a.relevanceScore);

    return {
      competitors: validatedCompetitors,
      industryInsights: output.industryInsights || undefined,
    };
  }

  /**
   * Discover competitors for a target website.
   *
   * @param input - The discovery input
   * @returns Discovery result
   */
  async discover(input: CompetitorDiscoveryInput): Promise<CompetitorDiscoveryResult> {
    const startTime = Date.now();

    this.log('info', `Discovering competitors for ${input.targetSiteUrl}`);
    this.log('info', `Industry: ${input.industry}, Max results: ${input.maxResults}`);

    try {
      const prompt = await this.buildPrompt(input);

      const response = await this.runner.run(prompt);

      if (!response.success || !response.jsonOutput) {
        return {
          success: false,
          error: response.error || 'Failed to get valid response from Claude',
          durationMs: Date.now() - startTime,
          rawResponse: response.rawOutput,
        };
      }

      const validatedOutput = this.validateOutput(response.jsonOutput);

      if (!validatedOutput) {
        return {
          success: false,
          error: 'Failed to validate competitor discovery output',
          durationMs: Date.now() - startTime,
          rawResponse: response.rawOutput,
        };
      }

      this.log('info', `Discovered ${validatedOutput.competitors.length} competitors`);

      return {
        success: true,
        output: validatedOutput,
        durationMs: Date.now() - startTime,
        rawResponse: response.rawOutput,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.log('error', `Discovery failed: ${errorMessage}`);

      return {
        success: false,
        error: errorMessage,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Convert discovery output to CompetitorSite objects.
   *
   * @param output - The discovery output
   * @returns Array of CompetitorSite objects
   */
  static toCompetitorSites(output: CompetitorDiscoveryOutput): CompetitorSite[] {
    const now = new Date().toISOString();

    return output.competitors.map((competitor, index) => ({
      id: `competitor-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 8)}`,
      url: competitor.url,
      name: competitor.name,
      description: competitor.description,
      status: 'pending' as const,
      addedBy: 'ai' as const,
      relevanceScore: competitor.relevanceScore,
      relevanceReason: competitor.relevanceReason,
      createdAt: now,
      updatedAt: now,
    }));
  }
}

// =============================================================================
// Exports
// =============================================================================

export type { CompetitorDiscoveryInput, CompetitorDiscoveryOutput };
