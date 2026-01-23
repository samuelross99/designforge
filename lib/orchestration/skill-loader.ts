/**
 * Skill Loader for DesignForge
 *
 * Loads and injects Claude Code skills into agent prompts.
 * Provides centralized skill management, caching, and agent-specific filtering.
 *
 * @module designforge/lib/orchestration/skill-loader
 */

import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { createHash } from 'crypto';
import type {
  SkillReference,
  SkillContext,
  LoadedSkill,
  SkillLoaderConfig,
  AgentSkillMapping,
  SkillInjectionResult,
  AgentType,
} from '../types/skills';
import {
  DEFAULT_SKILLS,
  DEFAULT_AGENT_MAPPINGS,
} from '../types/skills';

/**
 * Default configuration for SkillLoader
 */
export const DEFAULT_SKILL_LOADER_CONFIG: SkillLoaderConfig = {
  skillsBasePath: '.claude/skills',
  enableCache: true,
  cacheTTL: 5 * 60 * 1000, // 5 minutes
  maxInjectionSize: 50000, // ~12k tokens
  verbose: false,
};

/**
 * SkillLoader class - loads and manages skills for agent prompt injection
 */
export class SkillLoader {
  private config: SkillLoaderConfig;
  private cache: Map<string, LoadedSkill> = new Map();
  private projectRoot: string;

  constructor(config: Partial<SkillLoaderConfig> = {}, projectRoot?: string) {
    this.config = { ...DEFAULT_SKILL_LOADER_CONFIG, ...config };
    this.projectRoot = projectRoot || process.cwd();
  }

  /**
   * Load a single skill by reference
   */
  async loadSkill(ref: SkillReference): Promise<LoadedSkill> {
    const cacheKey = this.getCacheKey(ref);

    // Check cache
    if (this.config.enableCache && this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      const age = Date.now() - cached.loadedAt.getTime();
      if (age < this.config.cacheTTL) {
        if (this.config.verbose) {
          console.log(`[SkillLoader] Cache hit for ${ref.name}`);
        }
        return cached;
      }
    }

    // Load from disk
    const skillPath = resolve(this.projectRoot, ref.path, ref.entryFile);

    if (!existsSync(skillPath)) {
      throw new Error(`Skill file not found: ${skillPath}`);
    }

    const content = await readFile(skillPath, 'utf-8');
    const hash = createHash('md5').update(content).digest('hex');

    // Apply rule filtering if specified
    let filteredContent: string | undefined;
    if (ref.includeRules?.length || ref.excludeRules?.length) {
      filteredContent = this.filterSkillContent(content, ref);
    }

    const loaded: LoadedSkill = {
      ref,
      content,
      filteredContent,
      loadedAt: new Date(),
      hash,
    };

    // Cache the result
    if (this.config.enableCache) {
      this.cache.set(cacheKey, loaded);
    }

    if (this.config.verbose) {
      console.log(`[SkillLoader] Loaded ${ref.name} (${content.length} chars)`);
    }

    return loaded;
  }

  /**
   * Load all skills for a specific agent type
   */
  async loadSkillsForAgent(
    agentType: AgentType,
    context: SkillContext = {}
  ): Promise<LoadedSkill[]> {
    const mapping = this.getAgentMapping(agentType);
    if (!mapping) {
      if (this.config.verbose) {
        console.log(`[SkillLoader] No mapping found for ${agentType}`);
      }
      return [];
    }

    // Filter skills based on mode and condition
    let skillsToLoad = mapping.skills;
    if (mapping.mode === 'conditional' && mapping.condition) {
      if (!mapping.condition(context)) {
        // Only include non-conditional skills or use a subset
        skillsToLoad = skillsToLoad.filter(
          (s) => s.priority === 'critical' || s.priority === 'high'
        );
      }
    }

    // Load all skills
    const loadedSkills: LoadedSkill[] = [];
    for (const skillRef of skillsToLoad) {
      try {
        const loaded = await this.loadSkill(skillRef);
        loadedSkills.push(loaded);
      } catch (error) {
        console.warn(`[SkillLoader] Failed to load skill ${skillRef.name}:`, error);
      }
    }

    return loadedSkills;
  }

  /**
   * Get skill content formatted for prompt injection
   */
  async getSkillContextForAgent(
    agentType: AgentType,
    context: SkillContext = {}
  ): Promise<string> {
    const skills = await this.loadSkillsForAgent(agentType, context);

    if (skills.length === 0) {
      return '';
    }

    // Build skill context string
    const sections: string[] = [];
    let totalSize = 0;

    for (const skill of skills) {
      const content = skill.filteredContent || skill.content;

      // Check size limit
      if (totalSize + content.length > this.config.maxInjectionSize) {
        if (this.config.verbose) {
          console.log(
            `[SkillLoader] Truncating skills - size limit reached (${totalSize}/${this.config.maxInjectionSize})`
          );
        }
        break;
      }

      sections.push(
        `## ${skill.ref.displayName}\n` +
          `<!-- Source: ${skill.ref.path}/${skill.ref.entryFile} -->\n\n` +
          content
      );
      totalSize += content.length;
    }

    return sections.join('\n\n---\n\n');
  }

  /**
   * Inject skills into a prompt template
   */
  async injectSkillsIntoPrompt(
    prompt: string,
    agentType: AgentType,
    context: SkillContext = {},
    placeholder: string = '{{skillContext}}'
  ): Promise<SkillInjectionResult> {
    const skills = await this.loadSkillsForAgent(agentType, context);
    const skillContext = await this.getSkillContextForAgent(agentType, context);

    let enhancedPrompt: string;

    if (prompt.includes(placeholder)) {
      // Replace placeholder
      enhancedPrompt = prompt.replace(placeholder, skillContext);
    } else {
      // Append to beginning after any frontmatter
      const frontmatterMatch = prompt.match(/^---[\s\S]*?---\n/);
      if (frontmatterMatch) {
        const frontmatter = frontmatterMatch[0];
        const rest = prompt.slice(frontmatter.length);
        enhancedPrompt =
          frontmatter +
          '\n# Best Practices Reference\n\n' +
          skillContext +
          '\n\n---\n\n' +
          rest;
      } else {
        enhancedPrompt =
          '# Best Practices Reference\n\n' +
          skillContext +
          '\n\n---\n\n' +
          prompt;
      }
    }

    // Estimate tokens (rough: 4 chars per token)
    const estimatedTokensAdded = Math.ceil(skillContext.length / 4);

    return {
      originalPrompt: prompt,
      enhancedPrompt,
      injectedSkills: skills.map((s) => s.ref),
      estimatedTokensAdded,
    };
  }

  /**
   * Get agent mapping from defaults or custom config
   */
  private getAgentMapping(agentType: AgentType): AgentSkillMapping | undefined {
    return DEFAULT_AGENT_MAPPINGS.find((m) => m.agentType === agentType);
  }

  /**
   * Filter skill content based on include/exclude rules
   */
  private filterSkillContent(content: string, ref: SkillReference): string {
    const lines = content.split('\n');
    const filteredLines: string[] = [];
    let inIncludedSection = false;
    let currentSection = '';

    for (const line of lines) {
      // Detect section headers (## or ### level)
      const headerMatch = line.match(/^(#{2,3})\s+(.+)/);
      if (headerMatch) {
        currentSection = headerMatch[2].toLowerCase().replace(/\s+/g, '-');

        // Check if this section matches include rules
        if (ref.includeRules?.length) {
          inIncludedSection = ref.includeRules.some((rule) => {
            if (rule.endsWith('*')) {
              const prefix = rule.slice(0, -1);
              return currentSection.startsWith(prefix);
            }
            return currentSection === rule;
          });
        } else {
          inIncludedSection = true;
        }

        // Check exclude rules
        if (ref.excludeRules?.length) {
          const shouldExclude = ref.excludeRules.some((rule) => {
            if (rule.endsWith('*')) {
              const prefix = rule.slice(0, -1);
              return currentSection.startsWith(prefix);
            }
            return currentSection === rule;
          });
          if (shouldExclude) {
            inIncludedSection = false;
          }
        }
      }

      if (inIncludedSection || !currentSection) {
        filteredLines.push(line);
      }
    }

    return filteredLines.join('\n');
  }

  /**
   * Get cache key for a skill reference
   */
  private getCacheKey(ref: SkillReference): string {
    const rulesKey = [
      ...(ref.includeRules || []),
      ...(ref.excludeRules?.map((r) => `!${r}`) || []),
    ].join(',');
    return `${ref.name}:${ref.entryFile}:${rulesKey}`;
  }

  /**
   * Clear the skill cache
   */
  clearCache(): void {
    this.cache.clear();
    if (this.config.verbose) {
      console.log('[SkillLoader] Cache cleared');
    }
  }

  /**
   * Get all available skills
   */
  getAvailableSkills(): SkillReference[] {
    return [...DEFAULT_SKILLS];
  }

  /**
   * Get all agent mappings
   */
  getAgentMappings(): AgentSkillMapping[] {
    return [...DEFAULT_AGENT_MAPPINGS];
  }

  /**
   * Check if a skill file exists
   */
  skillExists(ref: SkillReference): boolean {
    const skillPath = resolve(this.projectRoot, ref.path, ref.entryFile);
    return existsSync(skillPath);
  }

  /**
   * Validate all configured skills exist
   */
  async validateSkills(): Promise<{ valid: SkillReference[]; missing: SkillReference[] }> {
    const valid: SkillReference[] = [];
    const missing: SkillReference[] = [];

    for (const skill of DEFAULT_SKILLS) {
      if (this.skillExists(skill)) {
        valid.push(skill);
      } else {
        missing.push(skill);
      }
    }

    return { valid, missing };
  }
}

/**
 * Create a new SkillLoader instance
 */
export function createSkillLoader(
  config: Partial<SkillLoaderConfig> = {},
  projectRoot?: string
): SkillLoader {
  return new SkillLoader(config, projectRoot);
}

/**
 * Default shared skill loader instance
 */
export const defaultSkillLoader = createSkillLoader();

/**
 * Convenience function to get skill context for an agent
 */
export async function getSkillContext(
  agentType: AgentType,
  context: SkillContext = {}
): Promise<string> {
  return defaultSkillLoader.getSkillContextForAgent(agentType, context);
}

/**
 * Convenience function to inject skills into a prompt
 */
export async function injectSkills(
  prompt: string,
  agentType: AgentType,
  context: SkillContext = {}
): Promise<SkillInjectionResult> {
  return defaultSkillLoader.injectSkillsIntoPrompt(prompt, agentType, context);
}
