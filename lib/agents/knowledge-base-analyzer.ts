/**
 * Knowledge Base Analyzer Agent
 *
 * Analyzes company documents and URLs to extract key information
 * and generate a consolidated knowledge base summary.
 * Uses ClaudeRunner (subprocess) for AI analysis - NOT direct Anthropic API.
 *
 * @module designforge/lib/agents/knowledge-base-analyzer
 */

import { ClaudeRunner } from '../orchestration/claude-runner';
import type {
  CompanyKnowledgeBase,
  KBDocument,
  KBUrl,
  KBSummary,
  KBSummarySections,
} from '../server/types';
import * as fs from 'fs';
import * as path from 'path';

// =============================================================================
// Types
// =============================================================================

export interface AnalyzerConfig {
  /** Working directory for the project */
  projectDir: string;
  /** Maximum content length per document (chars) */
  maxContentPerDoc?: number;
  /** Timeout for analysis (ms) */
  timeoutMs?: number;
}

export interface ExtractedContent {
  /** Source document or URL ID */
  sourceId: string;
  /** Source type */
  sourceType: 'document' | 'url';
  /** Source name */
  sourceName: string;
  /** Extracted/processed text content */
  content: string;
  /** Content type */
  contentType?: string;
}

export interface AnalysisProgress {
  stage: 'extracting' | 'analyzing' | 'consolidating' | 'complete' | 'error';
  message: string;
  progress: number; // 0-100
  currentItem?: string;
}

export type ProgressCallback = (progress: AnalysisProgress) => void;

// =============================================================================
// Knowledge Base Analyzer
// =============================================================================

export class KnowledgeBaseAnalyzer {
  private runner: ClaudeRunner;
  private config: AnalyzerConfig;

  constructor(config: AnalyzerConfig) {
    this.config = {
      maxContentPerDoc: 50000,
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
   * Extract text content from a document file
   */
  async extractDocumentContent(doc: KBDocument): Promise<string> {
    const filePath = path.join(this.config.projectDir, doc.filePath);

    if (!fs.existsSync(filePath)) {
      throw new Error(`Document file not found: ${filePath}`);
    }

    // For text-based files, read directly
    if (doc.mimeType === 'text/plain' || doc.mimeType === 'text/markdown') {
      return fs.readFileSync(filePath, 'utf-8');
    }

    // For PDF and Office documents, use Claude to extract content
    // Claude Code can read these files via @path notation
    const prompt = `Read the document at @${filePath} and extract ALL text content from it.

Return the extracted text in this JSON format:
{
  "content": "The full extracted text content from the document",
  "documentType": "The type of document (e.g., capability statement, newsletter, presentation)",
  "summary": "A brief 1-2 sentence summary of what the document contains"
}

Focus on extracting:
- All headings and section titles
- All body text and paragraphs
- All bullet points and lists
- Any tables (convert to text format)
- Any important metadata like dates, names, titles

Do NOT include:
- Page numbers
- Headers/footers that repeat
- Formatting artifacts`;

    const result = await this.runner.run({
      prompt,
      files: [filePath],
      timeoutMs: 180000, // 3 minutes per document (large PDFs need more time)
    });

    if (!result.success) {
      console.error(`[KBAnalyzer] Failed to extract content from ${doc.name}:`, result.error);
      return '';
    }

    const extracted = this.parseClaudeResponse<{ content?: string; summary?: string }>(result.json, result.stdout);
    return extracted?.content || '';
  }

  /**
   * Extract content from a URL (using web fetch via Claude)
   */
  async extractUrlContent(url: KBUrl): Promise<string> {
    const prompt = `Fetch and analyze the content at ${url.url}

Return the extracted content in this JSON format:
{
  "content": "The main text content from the page, excluding navigation, ads, footers",
  "title": "The page title",
  "summary": "A brief 1-2 sentence summary of what the page contains"
}

Focus on extracting:
- Main article/page content
- Headings and sections
- Key facts and information
- About/company information if present

Do NOT include:
- Navigation menus
- Footer content
- Advertisements
- Cookie notices
- Social media links`;

    const result = await this.runner.run({
      prompt,
      timeoutMs: 120000, // 2 minutes for URL fetching
    });

    if (!result.success) {
      console.error(`[KBAnalyzer] Failed to extract content from ${url.url}:`, result.error);
      return '';
    }

    const extracted = this.parseClaudeResponse<{ content?: string }>(result.json, result.stdout);
    return extracted?.content || '';
  }

  /**
   * Generate the consolidated knowledge base summary from extracted content
   */
  async generateKBSummary(
    contents: ExtractedContent[],
    existingSummary?: KBSummary,
    onProgress?: ProgressCallback
  ): Promise<KBSummary> {
    onProgress?.({
      stage: 'consolidating',
      message: 'Analyzing content and generating knowledge base...',
      progress: 60,
    });

    // Combine all content with source labels
    const combinedContent = contents
      .map((c) => {
        const truncated = c.content.slice(0, this.config.maxContentPerDoc!);
        return `--- Source: ${c.sourceName} (${c.sourceType}) ---\n${truncated}\n`;
      })
      .join('\n\n');

    const existingContext = existingSummary
      ? `\n\nPrevious Knowledge Base Summary (use as reference and update/expand as needed):\n${existingSummary.rawMarkdown}`
      : '';

    const prompt = `You are analyzing company documents and web content to create a comprehensive Knowledge Base.

Analyze the following content and extract key company information:

${combinedContent}
${existingContext}

Generate a structured knowledge base summary in this EXACT JSON format:
{
  "sections": {
    "vision": "Company vision statement (if found)",
    "mission": "Company mission statement (if found)",
    "values": ["Value 1", "Value 2", "..."],
    "services": ["Service 1", "Service 2", "..."],
    "leadership": [
      {"name": "Name", "role": "Title/Role", "bio": "Brief bio if available"}
    ],
    "clients": ["Client 1", "Client 2", "..."],
    "history": "Company history/background narrative",
    "tone": "Description of company communication tone and style",
    "vocabulary": ["Key term 1", "Key phrase 2", "Industry jargon used"],
    "uniqueValueProposition": "What makes this company unique/different",
    "keyProjects": [
      {"name": "Project Name", "description": "Brief description", "client": "Client if known", "timeframe": "When"}
    ],
    "experience": "Years of experience or experience summary",
    "industries": ["Industry 1", "Industry 2", "..."],
    "locations": ["Location 1", "Location 2", "..."],
    "certifications": ["Cert 1", "Cert 2", "..."],
    "awards": ["Award 1", "Award 2", "..."],
    "customSections": [
      {"title": "Additional Section Title", "content": "Content for topics not covered above"}
    ]
  },
  "rawMarkdown": "# Company Knowledge Base\\n\\n## Vision\\n...\\n\\n## Mission\\n...\\n\\n(Full markdown document with all sections)"
}

IMPORTANT INSTRUCTIONS:
1. Only include sections where information was actually found in the source content
2. Use null or empty arrays for sections with no data
3. The rawMarkdown should be a complete, well-formatted markdown document
4. Extract FACTS only - do not invent or assume information not present
5. Preserve exact quotes for vision/mission statements when found
6. Note specific numbers (years of experience, number of clients, etc.)
7. Identify the company's preferred tone (professional, friendly, technical, etc.)
8. Capture unique terminology and vocabulary the company uses
9. List all services/capabilities mentioned
10. Include leadership bios if available`;

    const result = await this.runner.run({
      prompt,
      timeoutMs: this.config.timeoutMs,
    });

    if (!result.success) {
      throw new Error(`Failed to generate KB summary: ${result.error}`);
    }

    const parsed = this.parseClaudeResponse<{
      sections: KBSummarySections;
      rawMarkdown: string;
    }>(result.json, result.stdout);

    if (!parsed || !parsed.sections) {
      console.error('[KBAnalyzer] Invalid KB summary response:', JSON.stringify(result.json)?.substring(0, 500));
      throw new Error('Invalid response format from AI analysis');
    }

    onProgress?.({
      stage: 'complete',
      message: 'Knowledge base generated successfully',
      progress: 100,
    });

    const summary: KBSummary = {
      id: `kb-summary-${Date.now()}`,
      generatedAt: new Date().toISOString(),
      version: existingSummary ? existingSummary.version + 1 : 1,
      sections: parsed.sections,
      rawMarkdown: parsed.rawMarkdown || generateMarkdownFromSections(parsed.sections),
      sourceDocuments: contents.filter((c) => c.sourceType === 'document').map((c) => c.sourceId),
      sourceUrls: contents.filter((c) => c.sourceType === 'url').map((c) => c.sourceId),
      status: 'completed',
    };

    return summary;
  }

  /**
   * Full analysis pipeline: extract all content and generate summary
   */
  async analyzeAndGenerate(
    kb: CompanyKnowledgeBase,
    onProgress?: ProgressCallback
  ): Promise<KBSummary> {
    const contents: ExtractedContent[] = [];
    const totalItems = kb.documents.length + kb.urls.length;
    let processedItems = 0;

    // Extract document content
    onProgress?.({
      stage: 'extracting',
      message: 'Extracting content from documents...',
      progress: 0,
    });

    for (const doc of kb.documents) {
      try {
        onProgress?.({
          stage: 'extracting',
          message: `Processing: ${doc.name}`,
          progress: Math.round((processedItems / totalItems) * 50),
          currentItem: doc.name,
        });

        const content = await this.extractDocumentContent(doc);
        if (content) {
          contents.push({
            sourceId: doc.id,
            sourceType: 'document',
            sourceName: doc.name,
            content,
            contentType: doc.type,
          });
        }
        processedItems++;
      } catch (error) {
        console.error(`[KBAnalyzer] Error extracting ${doc.name}:`, error);
        processedItems++;
      }
    }

    // Extract URL content
    for (const url of kb.urls) {
      try {
        onProgress?.({
          stage: 'extracting',
          message: `Fetching: ${url.title}`,
          progress: Math.round((processedItems / totalItems) * 50),
          currentItem: url.title,
        });

        const content = await this.extractUrlContent(url);
        if (content) {
          contents.push({
            sourceId: url.id,
            sourceType: 'url',
            sourceName: url.title || url.url,
            content,
          });
        }
        processedItems++;
      } catch (error) {
        console.error(`[KBAnalyzer] Error fetching ${url.url}:`, error);
        processedItems++;
      }
    }

    if (contents.length === 0) {
      throw new Error('No content could be extracted from documents or URLs');
    }

    // Generate consolidated summary
    onProgress?.({
      stage: 'analyzing',
      message: `Analyzing ${contents.length} sources...`,
      progress: 50,
    });

    return this.generateKBSummary(contents, kb.summary, onProgress);
  }

  /**
   * Parse Claude CLI response to extract the actual JSON data
   * Claude CLI returns { type: "result", result: "...json string..." }
   * We need to extract and parse the JSON from the result field
   */
  private parseClaudeResponse<T>(jsonResponse: unknown, stdout: string): T | null {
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
      console.error('[KBAnalyzer] No text content to parse from Claude response');
      return null;
    }

    // Try to find and parse JSON from the text
    const jsonMatch = textContent.match(/\{[\s\S]*\}/);

    if (jsonMatch) {
      try {
        // Find the balanced JSON object
        const jsonStr = this.extractBalancedJson(jsonMatch[0]);
        return JSON.parse(jsonStr) as T;
      } catch (parseError) {
        console.error('[KBAnalyzer] JSON parse error:', parseError);
      }
    }

    // Fallback: try to parse the whole textContent as JSON
    try {
      return JSON.parse(textContent) as T;
    } catch {
      // Not valid JSON
    }

    console.error('[KBAnalyzer] Could not extract JSON from response');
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

    return str;
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Generate markdown document from structured sections
 */
function generateMarkdownFromSections(sections: KBSummarySections): string {
  const lines: string[] = ['# Company Knowledge Base', ''];

  if (sections.vision) {
    lines.push('## Vision', sections.vision, '');
  }

  if (sections.mission) {
    lines.push('## Mission', sections.mission, '');
  }

  if (sections.values?.length) {
    lines.push('## Core Values');
    sections.values.forEach((v) => lines.push(`- ${v}`));
    lines.push('');
  }

  if (sections.uniqueValueProposition) {
    lines.push('## Unique Value Proposition', sections.uniqueValueProposition, '');
  }

  if (sections.services?.length) {
    lines.push('## Services');
    sections.services.forEach((s) => lines.push(`- ${s}`));
    lines.push('');
  }

  if (sections.industries?.length) {
    lines.push('## Industries');
    sections.industries.forEach((i) => lines.push(`- ${i}`));
    lines.push('');
  }

  if (sections.experience) {
    lines.push('## Experience', sections.experience, '');
  }

  if (sections.leadership?.length) {
    lines.push('## Leadership');
    sections.leadership.forEach((l) => {
      lines.push(`### ${l.name}`);
      lines.push(`**${l.role}**`);
      if (l.bio) lines.push(l.bio);
      lines.push('');
    });
  }

  if (sections.clients?.length) {
    lines.push('## Clients');
    sections.clients.forEach((c) => lines.push(`- ${c}`));
    lines.push('');
  }

  if (sections.keyProjects?.length) {
    lines.push('## Key Projects');
    sections.keyProjects.forEach((p) => {
      lines.push(`### ${p.name}`);
      lines.push(p.description);
      if (p.client) lines.push(`*Client: ${p.client}*`);
      if (p.timeframe) lines.push(`*Timeframe: ${p.timeframe}*`);
      lines.push('');
    });
  }

  if (sections.history) {
    lines.push('## Company History', sections.history, '');
  }

  if (sections.locations?.length) {
    lines.push('## Locations');
    sections.locations.forEach((l) => lines.push(`- ${l}`));
    lines.push('');
  }

  if (sections.certifications?.length) {
    lines.push('## Certifications');
    sections.certifications.forEach((c) => lines.push(`- ${c}`));
    lines.push('');
  }

  if (sections.awards?.length) {
    lines.push('## Awards & Recognition');
    sections.awards.forEach((a) => lines.push(`- ${a}`));
    lines.push('');
  }

  if (sections.tone) {
    lines.push('## Communication Tone', sections.tone, '');
  }

  if (sections.vocabulary?.length) {
    lines.push('## Key Vocabulary');
    sections.vocabulary.forEach((v) => lines.push(`- ${v}`));
    lines.push('');
  }

  if (sections.customSections?.length) {
    sections.customSections.forEach((s) => {
      lines.push(`## ${s.title}`, s.content, '');
    });
  }

  return lines.join('\n');
}

/**
 * Create a singleton analyzer for a project
 */
export function createKnowledgeBaseAnalyzer(projectDir: string): KnowledgeBaseAnalyzer {
  return new KnowledgeBaseAnalyzer({ projectDir });
}
