/**
 * Brand Extractor Agent
 *
 * Extracts brand guidelines from PDF documents or URLs including
 * colors, typography, rules, images, and other brand assets.
 * Uses ClaudeRunner (subprocess) for AI analysis - NOT direct Anthropic API.
 *
 * @module designforge/lib/agents/brand-extractor
 */

import { ClaudeRunner } from '../orchestration/claude-runner';
import type {
  BrandGuidelines,
  BrandColor,
  BrandTypography,
  BrandAsset,
} from '../server/types';
import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// Types
// =============================================================================

export interface BrandExtractorConfig {
  /** Working directory for the project */
  projectDir: string;
  /** Timeout for extraction (ms) */
  timeoutMs?: number;
}

export interface ExtractedBrand {
  /** Brand name */
  name: string;
  /** Brand description */
  description?: string;
  /** Extracted colors */
  colors: ExtractedColor[];
  /** Extracted typography */
  typography: ExtractedTypography[];
  /** Brand tone keywords */
  tone: string[];
  /** Hard constraints/rules */
  constraints: string[];
  /** Soft preferences/guidelines */
  preferences: string[];
  /** Extracted images/logos (base64 or descriptions) */
  extractedImages: ExtractedImage[];
  /** Additional sections found */
  additionalSections: {
    title: string;
    content: string;
  }[];
  /** Source document info */
  sourceDocument?: {
    filename: string;
    pageCount?: number;
  };
}

export interface ExtractedColor {
  /** Color name from the document */
  name: string;
  /** Hex value if found */
  hex?: string;
  /** RGB values if found */
  rgb?: { r: number; g: number; b: number };
  /** CMYK values if found */
  cmyk?: { c: number; m: number; y: number; k: number };
  /** Pantone code if found */
  pantone?: string;
  /** Usage description */
  usage?: string;
  /** Color role */
  role?: 'primary' | 'secondary' | 'accent' | 'neutral' | 'semantic';
}

export interface ExtractedTypography {
  /** Role (e.g., "Heading 1", "Body Text") */
  role: string;
  /** Font family name */
  fontFamily: string;
  /** Font weight (if specified) */
  weight?: string;
  /** Font size (if specified) */
  size?: string;
  /** Line height (if specified) */
  lineHeight?: string;
  /** Letter spacing (if specified) */
  letterSpacing?: string;
  /** Usage notes */
  usage?: string;
}

export interface ExtractedImage {
  /** Description of the image */
  description: string;
  /** Type of image */
  type: 'logo' | 'icon' | 'pattern' | 'example' | 'other';
  /** Page number where found */
  pageNumber?: number;
  /** Whether this is a primary/main logo */
  isPrimary?: boolean;
}

export interface ExtractionProgress {
  stage: 'reading' | 'analyzing' | 'extracting-colors' | 'extracting-typography' | 'extracting-rules' | 'complete' | 'error';
  message: string;
  progress: number; // 0-100
}

export type ProgressCallback = (progress: ExtractionProgress) => void;

// =============================================================================
// Brand Extractor
// =============================================================================

export class BrandExtractor {
  private runner: ClaudeRunner;
  private config: BrandExtractorConfig;

  constructor(config: BrandExtractorConfig) {
    this.config = {
      timeoutMs: 300000, // 5 minutes
      ...config,
    };

    this.runner = new ClaudeRunner({
      cwd: config.projectDir,
      defaultTimeoutMs: this.config.timeoutMs,
      permissionMode: 'dangerously-skip-permissions',
      jsonOutput: true,
      verbose: false,
    });
  }

  /**
   * Extract brand guidelines from a PDF document
   */
  async extractFromPDF(
    filePath: string,
    onProgress?: ProgressCallback
  ): Promise<ExtractedBrand> {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    onProgress?.({
      stage: 'reading',
      message: 'Reading brand guidelines document...',
      progress: 10,
    });

    const prompt = `You are a brand guidelines extraction expert. Analyze the brand guidelines document at @${filePath} and extract ALL brand information.

Return the extracted data in this EXACT JSON format:
{
  "name": "Brand name found in the document",
  "description": "Brief description of the brand if found",
  "colors": [
    {
      "name": "Color name (e.g., 'Primary Blue', 'Accent Orange')",
      "hex": "#RRGGBB format if found",
      "rgb": {"r": 0, "g": 0, "b": 0} if found,
      "cmyk": {"c": 0, "m": 0, "y": 0, "k": 0} if found,
      "pantone": "Pantone code if found",
      "usage": "How/where to use this color",
      "role": "primary|secondary|accent|neutral|semantic"
    }
  ],
  "typography": [
    {
      "role": "Heading 1, Body Text, Caption, etc.",
      "fontFamily": "Font family name",
      "weight": "400, 600, Bold, etc.",
      "size": "16px, 1rem, etc.",
      "lineHeight": "1.5, 24px, etc.",
      "letterSpacing": "0.02em, etc.",
      "usage": "When/where to use this style"
    }
  ],
  "tone": ["Professional", "Friendly", "Bold", etc. - brand voice keywords],
  "constraints": [
    "Hard rules that MUST be followed (e.g., 'Logo must have minimum clear space of 20px')"
  ],
  "preferences": [
    "Soft guidelines that SHOULD be followed (e.g., 'Prefer using primary blue for CTAs')"
  ],
  "extractedImages": [
    {
      "description": "Description of what the image shows",
      "type": "logo|icon|pattern|example|other",
      "pageNumber": 1,
      "isPrimary": true if this is the main logo
    }
  ],
  "additionalSections": [
    {
      "title": "Section title for any other important brand info",
      "content": "The content of that section"
    }
  ]
}

EXTRACTION INSTRUCTIONS:
1. COLOR EXTRACTION:
   - Look for color swatches, color palettes, color specifications
   - Extract ALL color values mentioned (hex, RGB, CMYK, Pantone)
   - Note the role of each color (primary, secondary, accent, etc.)
   - Include usage guidelines for each color

2. TYPOGRAPHY EXTRACTION:
   - Identify all font families mentioned
   - Extract font weights, sizes, line heights
   - Note the hierarchy (H1, H2, body, caption, etc.)
   - Include any usage rules for typography

3. RULES & GUIDELINES:
   - Constraints are hard rules (MUST/NEVER statements)
   - Preferences are soft guidelines (SHOULD/PREFER statements)
   - Look for do's and don'ts sections

4. TONE & VOICE:
   - Extract brand personality keywords
   - Note communication style guidelines

5. IMAGES:
   - Describe logos and their variations
   - Note any icons, patterns, or visual elements
   - Identify which logo is the primary/main version

Be thorough - extract EVERYTHING related to brand identity from this document.`;

    onProgress?.({
      stage: 'analyzing',
      message: 'Analyzing brand guidelines with AI...',
      progress: 30,
    });

    const result = await this.runner.run({
      prompt,
      files: [filePath],
      timeoutMs: this.config.timeoutMs,
    });

    if (!result.success) {
      console.error('[BrandExtractor] ClaudeRunner failed:', result.error);
      throw new Error(`Failed to extract brand guidelines: ${result.error}`);
    }

    // Claude CLI returns { type: "result", result: "...ai response..." }
    // The actual JSON is inside result.json.result as a string that may contain surrounding text
    const extracted = this.parseExtractedBrand(result.json, result.stdout);

    if (!extracted || !extracted.name) {
      console.error('[BrandExtractor] Validation failed - extracted:', extracted);
      throw new Error(`Invalid response format from AI analysis. Could not find brand data with name field.`);
    }

    // Add source document info
    extracted.sourceDocument = {
      filename: path.basename(filePath),
    };

    onProgress?.({
      stage: 'complete',
      message: 'Brand extraction complete',
      progress: 100,
    });

    return extracted;
  }

  /**
   * Extract brand guidelines from a URL
   */
  async extractFromURL(
    url: string,
    onProgress?: ProgressCallback
  ): Promise<ExtractedBrand> {
    onProgress?.({
      stage: 'reading',
      message: `Fetching brand guidelines from ${url}...`,
      progress: 10,
    });

    const prompt = `You are a brand guidelines extraction expert. Fetch and analyze the brand guidelines page at ${url} and extract ALL brand information.

Return the extracted data in this EXACT JSON format:
{
  "name": "Brand name found on the page",
  "description": "Brief description of the brand if found",
  "colors": [
    {
      "name": "Color name (e.g., 'Primary Blue', 'Accent Orange')",
      "hex": "#RRGGBB format if found",
      "usage": "How/where to use this color",
      "role": "primary|secondary|accent|neutral|semantic"
    }
  ],
  "typography": [
    {
      "role": "Heading 1, Body Text, Caption, etc.",
      "fontFamily": "Font family name",
      "weight": "400, 600, Bold, etc.",
      "size": "16px, 1rem, etc.",
      "usage": "When/where to use this style"
    }
  ],
  "tone": ["Brand voice keywords"],
  "constraints": ["Hard rules that MUST be followed"],
  "preferences": ["Soft guidelines that SHOULD be followed"],
  "extractedImages": [
    {
      "description": "Description of logos/images found",
      "type": "logo|icon|pattern|example|other",
      "isPrimary": true/false
    }
  ],
  "additionalSections": [
    {
      "title": "Any other important brand sections",
      "content": "The content"
    }
  ]
}

Extract ALL brand-related information from the page including colors, typography, logos, voice/tone guidelines, and usage rules.`;

    onProgress?.({
      stage: 'analyzing',
      message: 'Analyzing brand guidelines with AI...',
      progress: 30,
    });

    const result = await this.runner.run({
      prompt,
      timeoutMs: this.config.timeoutMs,
    });

    if (!result.success) {
      throw new Error(`Failed to extract brand guidelines: ${result.error}`);
    }

    // Use the same parsing logic as extractFromPDF
    const extracted = this.parseExtractedBrand(result.json, result.stdout);

    if (!extracted || !extracted.name) {
      console.error('[BrandExtractor] URL Validation failed - extracted:', extracted);
      throw new Error(`Invalid response format from AI analysis. Could not find brand data with name field.`);
    }

    onProgress?.({
      stage: 'complete',
      message: 'Brand extraction complete',
      progress: 100,
    });

    return extracted;
  }

  /**
   * Convert extracted brand data to BrandGuidelines format
   */
  convertToBrandGuidelines(extracted: ExtractedBrand): BrandGuidelines {
    const now = new Date().toISOString();

    // Convert colors
    const colors: BrandColor[] = extracted.colors.map((color, index) => ({
      id: `color-${Date.now()}-${index}`,
      name: color.name,
      hex: color.hex || this.rgbToHex(color.rgb) || '#000000',
      usage: color.usage || '',
      role: color.role || 'primary',
    }));

    // Convert typography
    const typography: BrandTypography[] = extracted.typography.map((typo, index) => ({
      id: `typo-${Date.now()}-${index}`,
      role: typo.role,
      fontFamily: typo.fontFamily,
      weight: typo.weight || '400',
      size: typo.size || '16px',
      lineHeight: typo.lineHeight,
      letterSpacing: typo.letterSpacing,
      usage: typo.usage,
    }));

    return {
      id: `brand-${Date.now()}`,
      name: extracted.name,
      description: extracted.description,
      colors,
      typography,
      tone: extracted.tone || [],
      assets: [], // Assets will be populated separately via file upload
      constraints: extracted.constraints || [],
      preferences: extracted.preferences || [],
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Parse extracted brand data from Claude CLI response
   * Claude CLI returns { type: "result", result: "...text with JSON..." }
   * We need to extract the JSON object from the result string
   */
  private parseExtractedBrand(jsonResponse: unknown, stdout: string): ExtractedBrand | null {
    // Try to extract from the Claude CLI JSON response envelope
    const envelope = jsonResponse as { type?: string; result?: string } | null;

    // Get the text content to parse - either from envelope.result or stdout
    let textContent = '';
    if (envelope?.result && typeof envelope.result === 'string') {
      textContent = envelope.result;
    } else if (stdout) {
      textContent = stdout;
    }

    if (!textContent) {
      console.error('[BrandExtractor] No text content to parse');
      return null;
    }

    console.log('[BrandExtractor] Parsing text content, length:', textContent.length);

    // Try to find and parse JSON from the text
    // Look for JSON object that starts with { and has a "name" field
    const jsonMatch = textContent.match(/\{[\s\S]*"name"\s*:\s*"[^"]+[\s\S]*\}/);

    if (jsonMatch) {
      try {
        // Find the balanced JSON object
        const jsonStr = this.extractBalancedJson(jsonMatch[0]);
        const parsed = JSON.parse(jsonStr) as ExtractedBrand;
        console.log('[BrandExtractor] Successfully parsed JSON, name:', parsed.name);
        return parsed;
      } catch (parseError) {
        console.error('[BrandExtractor] JSON parse error:', parseError);
      }
    }

    // Fallback: try to parse the whole textContent as JSON
    try {
      const parsed = JSON.parse(textContent) as ExtractedBrand;
      if (parsed.name) {
        console.log('[BrandExtractor] Parsed whole content as JSON, name:', parsed.name);
        return parsed;
      }
    } catch {
      // Not valid JSON
    }

    console.error('[BrandExtractor] Could not extract JSON from response');
    console.error('[BrandExtractor] Content preview:', textContent.substring(0, 500));
    return null;
  }

  /**
   * Extract a balanced JSON object from a string that might have extra content
   */
  private extractBalancedJson(str: string): string {
    let depth = 0;
    let start = -1;

    for (let i = 0; i < str.length; i++) {
      const char = str[i];
      if (char === '{') {
        if (depth === 0) start = i;
        depth++;
      } else if (char === '}') {
        depth--;
        if (depth === 0 && start !== -1) {
          return str.substring(start, i + 1);
        }
      }
    }

    // If we didn't find a balanced object, return the original
    return str;
  }

  /**
   * Convert RGB to Hex
   */
  private rgbToHex(rgb?: { r: number; g: number; b: number }): string | null {
    if (!rgb) return null;
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
  }
}

// =============================================================================
// Factory Function
// =============================================================================

/**
 * Create a brand extractor for a project
 */
export function createBrandExtractor(projectDir: string): BrandExtractor {
  return new BrandExtractor({ projectDir });
}
