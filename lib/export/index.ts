/**
 * DesignForge Export Module
 *
 * Provides export functionality for DesignForge outputs:
 * - Claude Code Exporter: Exports design to Claude Code-compatible format
 * - AI Prompt Generator: Generates implementation prompts for Claude Code
 *
 * @module designforge/lib/export
 */

// Claude Code Exporter
export {
  ClaudeCodeExporter,
  type ClaudeCodeExporterInput,
  type ClaudeCodeExporterResult,
  type ClaudeCodeExportPackage,
  type ExportMetadata,
  type ExportOverview,
  type ExportSitemap,
  type ExportDesignTokens,
  type ExportComponent,
  type ExportPage,
  type ExportAsset,
  type ExportImplementationTask,
  type ExportDependency,
  type ExportFileStructure,
  type CopyContent,
} from './claude-code-exporter';

// AI Prompt Generator
export {
  AIPromptGenerator,
  type AIPromptGeneratorOptions,
  type AIPromptGeneratorResult,
  type PromptMode,
} from './ai-prompt-generator';
