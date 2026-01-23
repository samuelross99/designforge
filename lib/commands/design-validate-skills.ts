/**
 * DesignForge Skills Validation Command
 *
 * Validates skill markdown files and agent prompt templates
 * to ensure they follow required structure and conventions.
 *
 * @module designforge/lib/commands/design-validate-skills
 */

import * as fs from 'fs/promises';
import * as path from 'path';

/**
 * Required sections in skill markdown files.
 */
const SKILL_REQUIRED_SECTIONS = [
  'When to Use',
  'Inputs',
  'Outputs',
  'Step-by-Step Procedure',
] as const;

/**
 * Required metadata fields in prompt templates.
 */
const PROMPT_REQUIRED_METADATA = ['ID', 'Role', 'Version', 'Output Schema'] as const;

/**
 * Required sections in prompt templates (H2 level).
 * Note: Instructions and Output Requirements can be H3 subsections within Prompt.
 */
const PROMPT_REQUIRED_SECTIONS = ['Variables', 'Prompt'] as const;

/**
 * Required subsections within Prompt section (H3 level) or as H2 alternatives.
 */
const PROMPT_REQUIRED_SUBSECTIONS = ['Instructions', 'Output Requirements'] as const;

/**
 * Validation issue severity.
 */
export type ValidationSeverity = 'error' | 'warning';

/**
 * Single validation issue.
 */
export interface ValidationIssue {
  /** File that has the issue */
  file: string;
  /** Issue severity */
  severity: ValidationSeverity;
  /** Issue message */
  message: string;
  /** Line number if applicable */
  line?: number;
}

/**
 * Validation result for a single file.
 */
export interface FileValidationResult {
  /** File path */
  file: string;
  /** Whether validation passed */
  valid: boolean;
  /** Issues found */
  issues: ValidationIssue[];
}

/**
 * Options for validate-skills command.
 */
export interface ValidateSkillsOptions {
  /** Project root directory */
  projectRoot?: string;
  /** Skills directory (relative to project root) */
  skillsDir?: string;
  /** Agent prompts directory (relative to project root) */
  promptsDir?: string;
  /** Include warnings in output */
  includeWarnings?: boolean;
  /** Verbose output */
  verbose?: boolean;
}

/**
 * Result of validate-skills command.
 */
export interface ValidateSkillsResult {
  /** Whether all validations passed */
  success: boolean;
  /** Total files validated */
  filesValidated: number;
  /** Total issues found */
  totalIssues: number;
  /** Error count */
  errorCount: number;
  /** Warning count */
  warningCount: number;
  /** Skill validation results */
  skills: FileValidationResult[];
  /** Prompt template validation results */
  prompts: FileValidationResult[];
}

/**
 * Check if a file exists.
 */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Get all markdown files in a directory.
 */
async function getMarkdownFiles(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => path.join(dir, e.name));
  } catch {
    return [];
  }
}

/**
 * Parse sections from markdown content.
 */
function parseMarkdownSections(content: string): Map<string, { line: number; content: string }> {
  const sections = new Map<string, { line: number; content: string }>();
  // Normalize line endings for cross-platform compatibility
  const normalizedContent = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalizedContent.split('\n');
  let currentSection: string | null = null;
  let currentContent: string[] = [];
  let currentLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headerMatch = line.match(/^##\s+(.+)$/);

    if (headerMatch) {
      // Save previous section
      if (currentSection) {
        sections.set(currentSection, {
          line: currentLine,
          content: currentContent.join('\n').trim(),
        });
      }
      currentSection = headerMatch[1].trim();
      currentLine = i + 1;
      currentContent = [];
    } else if (currentSection) {
      currentContent.push(line);
    }
  }

  // Save last section
  if (currentSection) {
    sections.set(currentSection, {
      line: currentLine,
      content: currentContent.join('\n').trim(),
    });
  }

  return sections;
}

/**
 * Parse metadata from prompt template.
 */
function parsePromptMetadata(content: string): Map<string, string> {
  const metadata = new Map<string, string>();
  // Normalize line endings for cross-platform compatibility
  const normalizedContent = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const metadataSection = normalizedContent.match(/## Metadata\n([\s\S]*?)(?=\n##|\n---)/);

  if (metadataSection) {
    const lines = metadataSection[1].split('\n');
    for (const line of lines) {
      const match = line.match(/^-\s+\*\*(.+?)\*\*:\s*(.+)$/);
      if (match) {
        metadata.set(match[1], match[2].trim());
      }
    }
  }

  return metadata;
}

/**
 * Validate a skill markdown file.
 */
async function validateSkillFile(filePath: string): Promise<FileValidationResult> {
  const issues: ValidationIssue[] = [];
  const fileName = path.basename(filePath);

  try {
    const rawContent = await fs.readFile(filePath, 'utf-8');
    // Normalize line endings for cross-platform compatibility
    const content = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const sections = parseMarkdownSections(content);

    // Check for title (H1)
    if (!content.match(/^#\s+/m)) {
      issues.push({
        file: fileName,
        severity: 'error',
        message: 'Missing title (H1 header)',
      });
    }

    // Check required sections
    for (const section of SKILL_REQUIRED_SECTIONS) {
      if (!sections.has(section)) {
        issues.push({
          file: fileName,
          severity: 'error',
          message: `Missing required section: "${section}"`,
        });
      }
    }

    // Check Inputs section has table
    const inputsSection = sections.get('Inputs');
    if (inputsSection && !inputsSection.content.includes('|')) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Inputs section should contain a table',
        line: inputsSection.line,
      });
    }

    // Check Outputs section has table
    const outputsSection = sections.get('Outputs');
    if (outputsSection && !outputsSection.content.includes('|')) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Outputs section should contain a table',
        line: outputsSection.line,
      });
    }

    // Check Step-by-Step has numbered steps
    const stepsSection = sections.get('Step-by-Step Procedure');
    if (stepsSection && !stepsSection.content.match(/^\d+\./m)) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Step-by-Step Procedure should have numbered steps',
        line: stepsSection.line,
      });
    }
  } catch (error) {
    issues.push({
      file: fileName,
      severity: 'error',
      message: `Failed to read file: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  return {
    file: filePath,
    valid: issues.filter((i) => i.severity === 'error').length === 0,
    issues,
  };
}

/**
 * Validate a prompt template markdown file.
 */
async function validatePromptTemplate(filePath: string): Promise<FileValidationResult> {
  const issues: ValidationIssue[] = [];
  const fileName = path.basename(filePath);

  try {
    const rawContent = await fs.readFile(filePath, 'utf-8');
    // Normalize line endings for cross-platform compatibility
    const content = rawContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const sections = parseMarkdownSections(content);
    const metadata = parsePromptMetadata(content);

    // Check for title (H1)
    if (!content.match(/^#\s+/m)) {
      issues.push({
        file: fileName,
        severity: 'error',
        message: 'Missing title (H1 header)',
      });
    }

    // Check required metadata
    for (const field of PROMPT_REQUIRED_METADATA) {
      if (!metadata.has(field)) {
        issues.push({
          file: fileName,
          severity: 'error',
          message: `Missing required metadata field: "${field}"`,
        });
      }
    }

    // Check required H2 sections
    for (const section of PROMPT_REQUIRED_SECTIONS) {
      if (!sections.has(section)) {
        issues.push({
          file: fileName,
          severity: 'error',
          message: `Missing required section: "${section}"`,
        });
      }
    }

    // Check Variables section has variable definitions
    const varsSection = sections.get('Variables');
    if (varsSection && !varsSection.content.includes('{{')) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Variables section should define template variables with {{...}} syntax',
        line: varsSection.line,
      });
    }

    // Get the Prompt section content for checking nested subsections
    const promptSection = sections.get('Prompt');
    const promptContent = promptSection?.content || '';

    // Check required subsections (can be H2 or H3 within Prompt)
    for (const subsection of PROMPT_REQUIRED_SUBSECTIONS) {
      const hasH2Section = sections.has(subsection);
      // Check for H3 subsection within Prompt content (### Subsection)
      const hasH3Subsection = promptContent.match(new RegExp(`^###\\s+${subsection}`, 'm'));

      if (!hasH2Section && !hasH3Subsection) {
        issues.push({
          file: fileName,
          severity: 'error',
          message: `Missing required section: "${subsection}" (can be ## or ### within Prompt)`,
        });
      }
    }

    // Check Output Requirements has JSON example (check both locations)
    const outputSection = sections.get('Output Requirements');
    const hasJsonInH2 = outputSection?.content.includes('```json');
    const hasJsonInPrompt = promptContent.includes('```json');

    if (!hasJsonInH2 && !hasJsonInPrompt) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Output Requirements should include a JSON example',
        line: outputSection?.line || promptSection?.line,
      });
    }

    // Check for Tool Restrictions section (check both H2 and H3 within Prompt)
    const hasToolRestrictionsH2 =
      sections.has('Tool Restrictions') || sections.has('Tool Permissions');
    const hasToolRestrictionsH3 =
      promptContent.match(/^###\s+Tool (Restrictions|Permissions)/m) !== null;

    if (!hasToolRestrictionsH2 && !hasToolRestrictionsH3) {
      issues.push({
        file: fileName,
        severity: 'warning',
        message: 'Consider adding a Tool Restrictions/Permissions section',
      });
    }
  } catch (error) {
    issues.push({
      file: fileName,
      severity: 'error',
      message: `Failed to read file: ${error instanceof Error ? error.message : String(error)}`,
    });
  }

  return {
    file: filePath,
    valid: issues.filter((i) => i.severity === 'error').length === 0,
    issues,
  };
}

/**
 * Run the validate-skills command.
 *
 * @param options - Command options
 * @returns Promise resolving to ValidateSkillsResult
 */
export async function runValidateSkills(options: ValidateSkillsOptions = {}): Promise<ValidateSkillsResult> {
  const projectRoot = options.projectRoot || process.cwd();
  const skillsDir = path.join(projectRoot, options.skillsDir || 'designforge/skills');
  const promptsDir = path.join(projectRoot, options.promptsDir || 'designforge/lib/agents/prompts');

  const skillResults: FileValidationResult[] = [];
  const promptResults: FileValidationResult[] = [];

  // Validate skill files
  if (await fileExists(skillsDir)) {
    const skillFiles = await getMarkdownFiles(skillsDir);
    for (const file of skillFiles) {
      const result = await validateSkillFile(file);
      skillResults.push(result);
    }
  }

  // Validate prompt templates
  if (await fileExists(promptsDir)) {
    const promptFiles = await getMarkdownFiles(promptsDir);
    for (const file of promptFiles) {
      const result = await validatePromptTemplate(file);
      promptResults.push(result);
    }
  }

  // Calculate totals
  const allResults = [...skillResults, ...promptResults];
  const allIssues = allResults.flatMap((r) => r.issues);
  const errorCount = allIssues.filter((i) => i.severity === 'error').length;
  const warningCount = allIssues.filter((i) => i.severity === 'warning').length;

  return {
    success: errorCount === 0,
    filesValidated: allResults.length,
    totalIssues: options.includeWarnings ? allIssues.length : errorCount,
    errorCount,
    warningCount,
    skills: skillResults,
    prompts: promptResults,
  };
}

/**
 * Format validation result for console output.
 */
function formatResult(result: FileValidationResult, includeWarnings: boolean): string {
  const fileName = path.basename(result.file);
  const relevantIssues = includeWarnings ? result.issues : result.issues.filter((i) => i.severity === 'error');

  if (relevantIssues.length === 0) {
    return `  ✓ ${fileName}`;
  }

  const lines = [`  ✗ ${fileName}`];
  for (const issue of relevantIssues) {
    const prefix = issue.severity === 'error' ? '    ✗' : '    ⚠';
    const lineInfo = issue.line ? ` (line ${issue.line})` : '';
    lines.push(`${prefix} ${issue.message}${lineInfo}`);
  }

  return lines.join('\n');
}

/**
 * CLI entry point for validate-skills command.
 */
export async function main(): Promise<void> {
  const args = process.argv.slice(2);

  const options: ValidateSkillsOptions = {
    includeWarnings: true,
    verbose: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--project-root':
      case '-p':
        options.projectRoot = nextArg;
        i++;
        break;
      case '--skills-dir':
        options.skillsDir = nextArg;
        i++;
        break;
      case '--prompts-dir':
        options.promptsDir = nextArg;
        i++;
        break;
      case '--errors-only':
        options.includeWarnings = false;
        break;
      case '--verbose':
      case '-v':
        options.verbose = true;
        break;
      case '--help':
      case '-h':
        console.log(`
Design Validate Skills Command

Validates skill markdown files and agent prompt templates.

Usage: npm run designforge:validate-skills [options]

Options:
  -p, --project-root <path>   Project root directory
  --skills-dir <dir>          Skills directory (relative to project root)
  --prompts-dir <dir>         Prompts directory (relative to project root)
  --errors-only               Only report errors, not warnings
  -v, --verbose               Show verbose output
  -h, --help                  Show this help message

Skill files must have:
  - Title (H1 header)
  - "When to Use" section
  - "Inputs" section with table
  - "Outputs" section with table
  - "Step-by-Step Procedure" section with numbered steps

Prompt templates must have:
  - Title (H1 header)
  - Metadata with: ID, Role, Version, Output Schema
  - "Variables" section
  - "Prompt" section
  - "Instructions" section (## or ### within Prompt)
  - "Output Requirements" section with JSON example (## or ### within Prompt)
`);
        return;
    }
  }

  console.log('Validating skills and prompt templates...\n');

  const result = await runValidateSkills(options);

  // Print skill results
  if (result.skills.length > 0) {
    console.log('Skills:');
    for (const r of result.skills) {
      console.log(formatResult(r, options.includeWarnings ?? true));
    }
    console.log();
  }

  // Print prompt results
  if (result.prompts.length > 0) {
    console.log('Prompt Templates:');
    for (const r of result.prompts) {
      console.log(formatResult(r, options.includeWarnings ?? true));
    }
    console.log();
  }

  // Print summary
  console.log('Summary:');
  console.log(`  Files validated: ${result.filesValidated}`);
  console.log(`  Errors: ${result.errorCount}`);
  console.log(`  Warnings: ${result.warningCount}`);

  if (result.success) {
    console.log('\n✓ All validations passed');
  } else {
    console.log('\n✗ Validation failed');
    process.exit(1);
  }
}
