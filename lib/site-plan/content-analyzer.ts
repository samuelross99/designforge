/**
 * DesignForge Content Analyzer
 *
 * Analyzes existing content files to extract brand voice, tone hints,
 * SEO metadata, and reusable content snippets.
 *
 * IMPORTANT: This is a deterministic, file-based analyzer.
 * No network calls are made - all analysis is from local files.
 *
 * @module designforge/lib/site-plan/content-analyzer
 */

import * as fs from 'fs';
import * as path from 'path';

// ============================================================================
// Types
// ============================================================================

export interface ContentSource {
  /** File path relative to project root */
  filePath: string;
  /** Type of content source */
  type: 'readme' | 'page' | 'metadata' | 'config' | 'marketing';
  /** Extracted title if found */
  title?: string;
  /** Content excerpt or full content */
  content: string;
  /** Line numbers for citation */
  lineRange?: { start: number; end: number };
}

export interface SEOMetadata {
  /** Page title */
  title?: string;
  /** Meta description */
  description?: string;
  /** Open Graph title */
  ogTitle?: string;
  /** Open Graph description */
  ogDescription?: string;
  /** Keywords found */
  keywords: string[];
  /** Canonical URL pattern */
  canonical?: string;
  /** Source file */
  source: string;
}

export interface VoiceCharacteristic {
  /** Characteristic name */
  name: string;
  /** Description of the characteristic */
  description: string;
  /** Evidence excerpts */
  evidence: Array<{
    text: string;
    source: string;
    lineNumber?: number;
  }>;
  /** Confidence level */
  confidence: 'high' | 'medium' | 'low';
}

export interface ContentSnippet {
  /** Snippet identifier */
  id: string;
  /** Snippet type */
  type: 'tagline' | 'value-prop' | 'cta' | 'headline' | 'description' | 'feature';
  /** Snippet content */
  content: string;
  /** Source citation */
  source: {
    filePath: string;
    lineNumber?: number;
  };
  /** Usage context */
  context?: string;
}

export interface BrandVoiceAnalysis {
  /** Overall tone classification */
  tone: string[];
  /** Voice characteristics found */
  characteristics: VoiceCharacteristic[];
  /** Common phrases and patterns */
  patterns: string[];
  /** Recommended writing style */
  styleGuidance: string;
}

export interface ContentAnalysisResult {
  /** Schema version */
  schemaVersion: number;
  /** Project root */
  projectRoot: string;
  /** Analysis timestamp */
  analyzedAt: string;
  /** Content sources analyzed */
  sources: ContentSource[];
  /** SEO metadata found */
  seoMetadata: SEOMetadata[];
  /** Reusable snippets extracted */
  snippets: ContentSnippet[];
  /** Brand voice analysis */
  brandVoice: BrandVoiceAnalysis;
  /** Errors encountered */
  errors: string[];
}

export interface ContentAnalyzerConfig {
  /** Project root directory */
  projectRoot: string;
  /** Additional files to analyze */
  additionalFiles?: string[];
  /** Files to exclude */
  excludeFiles?: string[];
  /** Maximum file size to analyze (bytes) */
  maxFileSize?: number;
}

// ============================================================================
// Constants
// ============================================================================

/** Default files to look for content */
const DEFAULT_CONTENT_FILES = [
  'README.md',
  'README.txt',
  'readme.md',
  'ABOUT.md',
  'about.md',
  'docs/README.md',
  'docs/ABOUT.md',
  'content/index.md',
  'marketing/copy.md',
];

/** Patterns for finding page files with metadata */
const PAGE_FILE_PATTERNS = [
  '**/page.tsx',
  '**/page.ts',
  '**/page.jsx',
  '**/page.js',
  '**/index.tsx',
  '**/index.ts',
];

/** SEO config file patterns */
const SEO_CONFIG_PATTERNS = [
  'next-seo.config.ts',
  'next-seo.config.js',
  'seo.config.ts',
  'seo.config.js',
  'app/layout.tsx',
  'app/layout.ts',
];

/** Package.json fields for brand info */
const PACKAGE_JSON_BRAND_FIELDS = [
  'name',
  'description',
  'keywords',
  'homepage',
];

/** Tone indicators */
const TONE_INDICATORS: Record<string, string[]> = {
  professional: ['solutions', 'enterprise', 'professional', 'expertise', 'industry'],
  friendly: ['hey', 'awesome', 'love', 'enjoy', 'fun', 'great'],
  technical: ['api', 'sdk', 'integration', 'implementation', 'documentation'],
  casual: ["you'll", "we're", "it's", "don't", 'gonna', 'wanna'],
  formal: ['therefore', 'furthermore', 'consequently', 'hereby', 'pursuant'],
  innovative: ['cutting-edge', 'revolutionary', 'breakthrough', 'next-gen', 'innovative'],
  trustworthy: ['secure', 'reliable', 'trusted', 'proven', 'guaranteed'],
};

/** Default max file size (1MB) */
const DEFAULT_MAX_FILE_SIZE = 1024 * 1024;

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Safely reads a file and returns its content.
 */
function safeReadFile(filePath: string, maxSize: number): string | null {
  try {
    const stats = fs.statSync(filePath);
    if (stats.size > maxSize) {
      return null;
    }
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Extracts title from markdown content.
 */
function extractMarkdownTitle(content: string): string | undefined {
  const match = content.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim();
}

/**
 * Extracts headings from markdown content.
 */
function extractMarkdownHeadings(content: string): Array<{ level: number; text: string; line: number }> {
  const headings: Array<{ level: number; text: string; line: number }> = [];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(#{1,6})\s+(.+)$/);
    if (match) {
      headings.push({
        level: match[1].length,
        text: match[2].trim(),
        line: i + 1,
      });
    }
  }

  return headings;
}

/**
 * Extracts metadata from Next.js page files.
 */
function extractNextMetadata(content: string): Partial<SEOMetadata> {
  const metadata: Partial<SEOMetadata> = { keywords: [] };

  // Find metadata export - handle type annotations like `: Metadata`
  // Pattern: export const metadata[: TypeAnnotation] = { ... }
  const metadataStartMatch = content.match(/export\s+const\s+metadata(?:\s*:\s*\w+)?\s*=\s*\{/);

  if (metadataStartMatch) {
    // Find the start index of the opening brace
    const startIndex = content.indexOf(metadataStartMatch[0]) + metadataStartMatch[0].length - 1;

    // Count braces to find matching closing brace
    let braceCount = 1;
    let endIndex = startIndex + 1;

    while (braceCount > 0 && endIndex < content.length) {
      const char = content[endIndex];
      if (char === '{') braceCount++;
      else if (char === '}') braceCount--;
      endIndex++;
    }

    // Extract the content between braces
    const metadataBlock = content.substring(startIndex + 1, endIndex - 1);

    // Extract title
    const titleMatch = metadataBlock.match(/title:\s*['"`]([^'"`]+)['"`]/);
    if (titleMatch) metadata.title = titleMatch[1];

    // Extract description
    const descMatch = metadataBlock.match(/description:\s*['"`]([^'"`]+)['"`]/);
    if (descMatch) metadata.description = descMatch[1];

    // Extract keywords array
    const keywordsMatch = metadataBlock.match(/keywords:\s*\[([^\]]+)\]/);
    if (keywordsMatch) {
      metadata.keywords = keywordsMatch[1]
        .split(',')
        .map((k) => k.trim().replace(/['"`]/g, ''))
        .filter(Boolean);
    }
  }

  // Look for generateMetadata function
  const generateMatch = content.match(/export\s+(?:async\s+)?function\s+generateMetadata/);
  if (generateMatch) {
    // Note that dynamic metadata is used
    metadata.title = metadata.title || '[Dynamic Metadata]';
  }

  return metadata;
}

/**
 * Extracts brand-related info from package.json.
 */
function extractPackageInfo(content: string): Record<string, string | string[]> {
  try {
    const pkg = JSON.parse(content);
    const info: Record<string, string | string[]> = {};

    for (const field of PACKAGE_JSON_BRAND_FIELDS) {
      if (pkg[field]) {
        info[field] = pkg[field];
      }
    }

    return info;
  } catch {
    return {};
  }
}

/**
 * Analyzes text for tone indicators.
 */
function analyzeTone(text: string): string[] {
  const tones: string[] = [];
  const lowerText = text.toLowerCase();

  for (const [tone, indicators] of Object.entries(TONE_INDICATORS)) {
    let matchCount = 0;
    for (const indicator of indicators) {
      if (lowerText.includes(indicator)) {
        matchCount++;
      }
    }
    // Need at least 2 indicators to classify as that tone
    if (matchCount >= 2) {
      tones.push(tone);
    }
  }

  return tones.length > 0 ? tones : ['neutral'];
}

/**
 * Extracts potential taglines and value propositions.
 */
function extractSnippets(content: string, source: string): ContentSnippet[] {
  const snippets: ContentSnippet[] = [];
  const lines = content.split('\n');
  let snippetId = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Skip empty lines and code blocks
    if (!line || line.startsWith('```') || line.startsWith('//')) {
      continue;
    }

    // Look for tagline patterns (short, impactful statements)
    if (line.length >= 10 && line.length <= 80) {
      // H1 headings might be taglines
      if (line.startsWith('# ')) {
        const text = line.replace(/^#\s+/, '');
        if (!text.toLowerCase().includes('readme') && !text.toLowerCase().includes('documentation')) {
          snippets.push({
            id: `snippet-${snippetId++}`,
            type: 'tagline',
            content: text,
            source: { filePath: source, lineNumber: i + 1 },
          });
        }
      }

      // Look for bold or emphasized text that could be headlines
      const boldMatch = line.match(/\*\*([^*]+)\*\*/);
      if (boldMatch && boldMatch[1].length >= 10 && boldMatch[1].length <= 60) {
        snippets.push({
          id: `snippet-${snippetId++}`,
          type: 'headline',
          content: boldMatch[1],
          source: { filePath: source, lineNumber: i + 1 },
        });
      }
    }

    // Look for CTA patterns
    const ctaPatterns = [
      /get\s+started/i,
      /try\s+(it\s+)?now/i,
      /sign\s+up/i,
      /learn\s+more/i,
      /start\s+(your\s+)?free/i,
      /request\s+(a\s+)?demo/i,
      /contact\s+us/i,
    ];

    for (const pattern of ctaPatterns) {
      if (pattern.test(line)) {
        snippets.push({
          id: `snippet-${snippetId++}`,
          type: 'cta',
          content: line.replace(/[#*`]/g, '').trim(),
          source: { filePath: source, lineNumber: i + 1 },
        });
        break;
      }
    }

    // Look for feature descriptions (lists starting with - or *)
    if ((line.startsWith('- ') || line.startsWith('* ')) && line.length >= 20) {
      const featureText = line.replace(/^[-*]\s+/, '');
      if (featureText.length <= 150) {
        snippets.push({
          id: `snippet-${snippetId++}`,
          type: 'feature',
          content: featureText,
          source: { filePath: source, lineNumber: i + 1 },
        });
      }
    }
  }

  return snippets;
}

/**
 * Identifies common phrases and patterns in content.
 */
function identifyPatterns(allContent: string): string[] {
  const patterns: string[] = [];
  const lowerContent = allContent.toLowerCase();

  // Look for repeated phrases (3+ words)
  const words = lowerContent.split(/\s+/);
  const phrases: Record<string, number> = {};

  for (let i = 0; i < words.length - 2; i++) {
    const phrase = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    if (phrase.length >= 10 && !phrase.includes('\n')) {
      phrases[phrase] = (phrases[phrase] || 0) + 1;
    }
  }

  // Return phrases that appear multiple times
  for (const [phrase, count] of Object.entries(phrases)) {
    if (count >= 2 && !patterns.includes(phrase)) {
      patterns.push(phrase);
    }
  }

  return patterns.slice(0, 10); // Limit to top 10
}

/**
 * Generates voice characteristics from content analysis.
 */
function generateVoiceCharacteristics(
  sources: ContentSource[],
  tones: string[]
): VoiceCharacteristic[] {
  const characteristics: VoiceCharacteristic[] = [];

  // Analyze sentence length
  const allContent = sources.map((s) => s.content).join(' ');
  const sentences = allContent.split(/[.!?]+/).filter(Boolean);
  const avgLength = sentences.reduce((sum, s) => sum + s.split(' ').length, 0) / sentences.length;

  if (avgLength < 12) {
    characteristics.push({
      name: 'Concise',
      description: 'Uses short, punchy sentences for impact',
      evidence: sentences.slice(0, 3).map((s, i) => ({
        text: s.trim().substring(0, 100),
        source: sources[0]?.filePath || 'unknown',
        lineNumber: i + 1,
      })),
      confidence: 'high',
    });
  } else if (avgLength > 20) {
    characteristics.push({
      name: 'Detailed',
      description: 'Provides comprehensive explanations with longer sentences',
      evidence: sentences.slice(0, 2).map((s, i) => ({
        text: s.trim().substring(0, 100),
        source: sources[0]?.filePath || 'unknown',
        lineNumber: i + 1,
      })),
      confidence: 'medium',
    });
  }

  // Check for question usage
  const questions = allContent.match(/[^.!?]*\?/g) || [];
  if (questions.length > 2) {
    characteristics.push({
      name: 'Engaging',
      description: 'Uses questions to engage readers',
      evidence: questions.slice(0, 3).map((q, i) => ({
        text: q.trim(),
        source: sources[0]?.filePath || 'unknown',
        lineNumber: i + 1,
      })),
      confidence: 'medium',
    });
  }

  // Add tone-based characteristics
  if (tones.includes('professional')) {
    characteristics.push({
      name: 'Professional',
      description: 'Maintains a professional, business-appropriate tone',
      evidence: [],
      confidence: 'medium',
    });
  }

  if (tones.includes('friendly')) {
    characteristics.push({
      name: 'Approachable',
      description: 'Uses friendly, welcoming language',
      evidence: [],
      confidence: 'medium',
    });
  }

  return characteristics;
}

/**
 * Generates style guidance based on analysis.
 */
function generateStyleGuidance(tones: string[], characteristics: VoiceCharacteristic[]): string {
  const guidelines: string[] = [];

  if (tones.includes('professional')) {
    guidelines.push('Maintain professional tone while remaining accessible');
  }
  if (tones.includes('friendly')) {
    guidelines.push('Use conversational language and second-person pronouns');
  }
  if (tones.includes('technical')) {
    guidelines.push('Include technical details but explain complex concepts');
  }

  if (characteristics.some((c) => c.name === 'Concise')) {
    guidelines.push('Keep sentences short and impactful (under 15 words)');
  }
  if (characteristics.some((c) => c.name === 'Engaging')) {
    guidelines.push('Use rhetorical questions to engage readers');
  }

  if (guidelines.length === 0) {
    guidelines.push('Write clearly and directly');
    guidelines.push('Focus on user benefits over features');
    guidelines.push('Use active voice');
  }

  return guidelines.join('. ') + '.';
}

// ============================================================================
// Main Analyzer
// ============================================================================

/**
 * Analyzes content files in a project.
 */
export function analyzeContent(config: ContentAnalyzerConfig): ContentAnalysisResult {
  const {
    projectRoot,
    additionalFiles = [],
    excludeFiles = [],
    maxFileSize = DEFAULT_MAX_FILE_SIZE,
  } = config;

  const sources: ContentSource[] = [];
  const seoMetadata: SEOMetadata[] = [];
  const allSnippets: ContentSnippet[] = [];
  const errors: string[] = [];
  let allTones: string[] = [];

  // Collect files to analyze
  const filesToAnalyze = new Set([
    ...DEFAULT_CONTENT_FILES,
    ...additionalFiles,
    'package.json',
  ]);

  // Remove excluded files
  for (const exclude of excludeFiles) {
    filesToAnalyze.delete(exclude);
  }

  // Analyze each file
  for (const relativePath of filesToAnalyze) {
    const fullPath = path.join(projectRoot, relativePath);

    if (!fs.existsSync(fullPath)) {
      continue;
    }

    const content = safeReadFile(fullPath, maxFileSize);
    if (!content) {
      errors.push(`Could not read file: ${relativePath}`);
      continue;
    }

    // Determine file type
    let fileType: ContentSource['type'] = 'marketing';
    if (relativePath.toLowerCase().includes('readme')) {
      fileType = 'readme';
    } else if (relativePath.includes('page.') || relativePath.includes('index.')) {
      fileType = 'page';
    } else if (relativePath.endsWith('.json') || relativePath.includes('config')) {
      fileType = 'config';
    } else if (relativePath.includes('seo') || relativePath.includes('metadata')) {
      fileType = 'metadata';
    }

    // Add source
    sources.push({
      filePath: relativePath,
      type: fileType,
      title: extractMarkdownTitle(content),
      content: content.substring(0, 5000), // Limit stored content
    });

    // Extract metadata based on file type
    if (fileType === 'page' || relativePath.includes('layout')) {
      const meta = extractNextMetadata(content);
      if (meta.title || meta.description) {
        seoMetadata.push({
          ...meta,
          keywords: meta.keywords || [],
          source: relativePath,
        });
      }
    }

    // Extract package.json info
    if (relativePath === 'package.json') {
      const pkgInfo = extractPackageInfo(content);
      if (pkgInfo.description) {
        seoMetadata.push({
          title: pkgInfo.name as string,
          description: pkgInfo.description as string,
          keywords: (pkgInfo.keywords as string[]) || [],
          source: relativePath,
        });
      }
    }

    // Analyze tone
    const fileTones = analyzeTone(content);
    allTones = [...allTones, ...fileTones];

    // Extract snippets
    const snippets = extractSnippets(content, relativePath);
    allSnippets.push(...snippets);
  }

  // Scan for page files with metadata
  try {
    const appDir = path.join(projectRoot, 'app');
    if (fs.existsSync(appDir)) {
      scanDirectoryForMetadata(appDir, projectRoot, seoMetadata, maxFileSize);
    }
  } catch (err) {
    errors.push(`Error scanning app directory: ${err}`);
  }

  // Deduplicate and normalize tones
  const uniqueTones = [...new Set(allTones)];

  // Identify patterns across all content
  const allContent = sources.map((s) => s.content).join('\n');
  const patterns = identifyPatterns(allContent);

  // Generate voice characteristics
  const characteristics = generateVoiceCharacteristics(sources, uniqueTones);

  // Generate style guidance
  const styleGuidance = generateStyleGuidance(uniqueTones, characteristics);

  // Deduplicate snippets by content
  const uniqueSnippets = allSnippets.filter(
    (snippet, index, self) =>
      index === self.findIndex((s) => s.content === snippet.content)
  );

  return {
    schemaVersion: 1,
    projectRoot,
    analyzedAt: new Date().toISOString(),
    sources,
    seoMetadata,
    snippets: uniqueSnippets,
    brandVoice: {
      tone: uniqueTones.length > 0 ? uniqueTones : ['neutral'],
      characteristics,
      patterns,
      styleGuidance,
    },
    errors,
  };
}

/**
 * Scans a directory recursively for page files with metadata.
 */
function scanDirectoryForMetadata(
  dirPath: string,
  projectRoot: string,
  seoMetadata: SEOMetadata[],
  maxFileSize: number
): void {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);

    if (entry.isDirectory()) {
      // Skip node_modules and hidden directories
      if (!entry.name.startsWith('.') && entry.name !== 'node_modules') {
        scanDirectoryForMetadata(fullPath, projectRoot, seoMetadata, maxFileSize);
      }
    } else if (entry.isFile()) {
      // Check for page files
      if (entry.name.startsWith('page.') || entry.name.startsWith('layout.')) {
        const content = safeReadFile(fullPath, maxFileSize);
        if (content) {
          const meta = extractNextMetadata(content);
          if (meta.title || meta.description) {
            seoMetadata.push({
              ...meta,
              keywords: meta.keywords || [],
              source: path.relative(projectRoot, fullPath),
            });
          }
        }
      }
    }
  }
}

// ============================================================================
// Factory Functions
// ============================================================================

/**
 * Creates a content analyzer for a project.
 */
export function createContentAnalyzer(
  projectRoot: string,
  options?: Partial<Omit<ContentAnalyzerConfig, 'projectRoot'>>
): {
  analyze: () => ContentAnalysisResult;
  getSources: () => ContentSource[];
} {
  const config: ContentAnalyzerConfig = {
    projectRoot,
    ...options,
  };

  let cachedResult: ContentAnalysisResult | null = null;

  return {
    analyze: () => {
      if (!cachedResult) {
        cachedResult = analyzeContent(config);
      }
      return cachedResult;
    },
    getSources: () => {
      if (!cachedResult) {
        cachedResult = analyzeContent(config);
      }
      return cachedResult.sources;
    },
  };
}

/**
 * Extracts a summary of content analysis.
 */
export function summarizeAnalysis(result: ContentAnalysisResult): string {
  const lines: string[] = [
    `# Content Analysis Summary`,
    ``,
    `**Project:** ${result.projectRoot}`,
    `**Analyzed at:** ${result.analyzedAt}`,
    ``,
    `## Brand Voice`,
    `**Tone:** ${result.brandVoice.tone.join(', ')}`,
    ``,
    `**Style Guidance:** ${result.brandVoice.styleGuidance}`,
    ``,
    `## SEO Metadata Found`,
  ];

  for (const meta of result.seoMetadata) {
    lines.push(`- **${meta.source}**: ${meta.title || 'No title'}`);
    if (meta.description) {
      lines.push(`  - ${meta.description.substring(0, 100)}...`);
    }
  }

  lines.push(``, `## Content Snippets (${result.snippets.length} found)`);

  const byType = new Map<string, ContentSnippet[]>();
  for (const snippet of result.snippets) {
    const list = byType.get(snippet.type) || [];
    list.push(snippet);
    byType.set(snippet.type, list);
  }

  for (const [type, snippets] of byType) {
    lines.push(``, `### ${type.charAt(0).toUpperCase() + type.slice(1)}s`);
    for (const snippet of snippets.slice(0, 5)) {
      lines.push(`- "${snippet.content}" (${snippet.source.filePath}:${snippet.source.lineNumber})`);
    }
  }

  if (result.errors.length > 0) {
    lines.push(``, `## Errors`, ...result.errors.map((e) => `- ${e}`));
  }

  return lines.join('\n');
}
