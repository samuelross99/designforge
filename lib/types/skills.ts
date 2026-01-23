/**
 * Skill Types for DesignForge
 *
 * Types for loading and integrating Claude Code skills into agents.
 *
 * @module designforge/lib/types/skills
 */

/**
 * Skill priority levels
 */
export type SkillPriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * Skill category for filtering and organization
 */
export type SkillCategory =
  | 'frontend-design'      // UI/UX design principles
  | 'react-best-practices' // React/Next.js patterns
  | 'performance'          // Bundle, async, optimization
  | 'accessibility'        // A11y compliance
  | 'copywriting'          // Marketing copy, CTAs
  | 'cro'                  // Conversion rate optimization
  | 'marketing'            // Marketing psychology, ideas
  | 'video'                // Remotion, animation
  | 'seo';                 // Search optimization

/**
 * Agent types that can use skills
 */
export type AgentType =
  | 'page-design-agent'
  | 'developer-handoff-agent'
  | 'page-optimization-agent'
  | 'enhanced-critique-agent'
  | 'page-review-agent'
  | 'page-copy-agent'
  | 'copy-recommendations-agent'
  | 'site-messaging-agent'
  | 'copywriting-proposal-agent'
  | 'seo-agent'
  | 'brand-consistency-agent'
  | 'ux-flow-agent';

/**
 * Reference to an individual skill
 */
export interface SkillReference {
  /** Unique skill identifier */
  name: string;

  /** Display name for logging/UI */
  displayName: string;

  /** Path to skill directory relative to project root */
  path: string;

  /** Primary file to load (SKILL.md or AGENTS.md) */
  entryFile: string;

  /** Skill category for filtering */
  category: SkillCategory;

  /** Priority when multiple skills apply */
  priority: SkillPriority;

  /** Optional description */
  description?: string;

  /** Specific rules/sections to include (if partial loading) */
  includeRules?: string[];

  /** Rules/sections to exclude */
  excludeRules?: string[];
}

/**
 * Plugin command reference
 */
export type PluginCommand =
  | '/frontend-excellence:frontend'
  | '/frontend-excellence:react'
  | '/frontend-excellence:state'
  | '/frontend-excellence:ui'
  | '/data-intelligence:analytics'
  | '/data-intelligence:data'
  | '/data-intelligence:etl'
  | '/data-intelligence:timeseries'
  | '/code-review:code-review'
  | '/pr-review-toolkit:review-pr';

/**
 * Mapping of which skills apply to which agents
 */
export interface AgentSkillMapping {
  /** Agent type */
  agentType: AgentType;

  /** Skills to inject (in priority order) */
  skills: SkillReference[];

  /** Whether to include all skills or filter by context */
  mode: 'all' | 'conditional';

  /** Condition function for conditional mode */
  condition?: (context: SkillContext) => boolean;

  /** Recommended plugin commands to invoke alongside this agent */
  plugins?: PluginCommand[];
}

/**
 * Context passed to skill loader for conditional loading
 */
export interface SkillContext {
  /** Page type being processed */
  pageType?: string;

  /** Framework being used */
  framework?: string;

  /** Whether page has video/animation content */
  hasVideo?: boolean;

  /** Whether page has marketing/landing content */
  isMarketingPage?: boolean;

  /** Whether copy/content work is involved */
  hasCopywork?: boolean;

  /** Target audience (b2b, b2c, etc.) */
  audience?: string;

  /** Additional context keys */
  [key: string]: unknown;
}

/**
 * Loaded skill content ready for injection
 */
export interface LoadedSkill {
  /** Skill reference */
  ref: SkillReference;

  /** Full content of the skill */
  content: string;

  /** Filtered content (if rules were specified) */
  filteredContent?: string;

  /** Timestamp when loaded */
  loadedAt: Date;

  /** Content hash for cache invalidation */
  hash: string;
}

/**
 * Result of skill injection into a prompt
 */
export interface SkillInjectionResult {
  /** Original prompt */
  originalPrompt: string;

  /** Prompt with skills injected */
  enhancedPrompt: string;

  /** Skills that were injected */
  injectedSkills: SkillReference[];

  /** Total tokens added (estimate) */
  estimatedTokensAdded: number;
}

/**
 * Configuration for the SkillLoader
 */
export interface SkillLoaderConfig {
  /** Base path for skills directory */
  skillsBasePath: string;

  /** Whether to cache loaded skills */
  enableCache: boolean;

  /** Cache TTL in milliseconds */
  cacheTTL: number;

  /** Maximum total skill content size (chars) to inject */
  maxInjectionSize: number;

  /** Whether to log skill loading */
  verbose: boolean;
}

/**
 * Skill manifest listing all available skills
 */
export interface SkillManifest {
  /** Version of the manifest */
  version: string;

  /** Last updated timestamp */
  updatedAt: Date;

  /** All available skills */
  skills: SkillReference[];

  /** Agent-to-skill mappings */
  agentMappings: AgentSkillMapping[];
}

/**
 * Default skill references for DesignForge
 */
export const DEFAULT_SKILLS: SkillReference[] = [
  // Frontend/Design Skills
  {
    name: 'vercel-react-best-practices',
    displayName: 'Vercel React Best Practices',
    path: '.claude/skills/vercel-react-best-practices',
    entryFile: 'AGENTS.md',
    category: 'react-best-practices',
    priority: 'critical',
    description: '45 rules across 8 categories for React/Next.js optimization',
  },
  {
    name: 'web-design-guidelines',
    displayName: 'Web Design Guidelines',
    path: '.claude/skills/web-design-guidelines',
    entryFile: 'SKILL.md',
    category: 'frontend-design',
    priority: 'high',
    description: 'Web interface guidelines for UI review',
  },
  {
    name: 'remotion',
    displayName: 'Remotion Best Practices',
    path: '.claude/skills/remotion',
    entryFile: 'SKILL.md',
    category: 'video',
    priority: 'medium',
    description: 'Video creation with React/Remotion',
  },

  // Marketing/Copywriting Skills
  {
    name: 'copywriting',
    displayName: 'Copywriting',
    path: '.claude/skills/copywriting',
    entryFile: 'SKILL.md',
    category: 'copywriting',
    priority: 'high',
    description: 'Writing persuasive, conversion-focused copy',
  },
  {
    name: 'copy-editing',
    displayName: 'Copy Editing',
    path: '.claude/skills/copy-editing',
    entryFile: 'SKILL.md',
    category: 'copywriting',
    priority: 'medium',
    description: 'Editing and refining existing copy',
  },
  {
    name: 'page-cro',
    displayName: 'Page CRO',
    path: '.claude/skills/page-cro',
    entryFile: 'SKILL.md',
    category: 'cro',
    priority: 'high',
    description: 'Landing page conversion rate optimization',
  },
  {
    name: 'onboarding-cro',
    displayName: 'Onboarding CRO',
    path: '.claude/skills/onboarding-cro',
    entryFile: 'SKILL.md',
    category: 'cro',
    priority: 'medium',
    description: 'User onboarding flow optimization',
  },
  {
    name: 'marketing-psychology',
    displayName: 'Marketing Psychology',
    path: '.claude/skills/marketing-psychology',
    entryFile: 'SKILL.md',
    category: 'marketing',
    priority: 'high',
    description: 'Psychological principles for marketing',
  },
  {
    name: 'marketing-ideas',
    displayName: 'Marketing Ideas',
    path: '.claude/skills/marketing-ideas',
    entryFile: 'SKILL.md',
    category: 'marketing',
    priority: 'low',
    description: 'Creative marketing strategies',
  },
  {
    name: 'competitor-alternatives',
    displayName: 'Competitor Alternatives',
    path: '.claude/skills/competitor-alternatives',
    entryFile: 'SKILL.md',
    category: 'marketing',
    priority: 'medium',
    description: 'Competitive positioning strategies',
  },
];

/**
 * Default agent-to-skill mappings
 */
export const DEFAULT_AGENT_MAPPINGS: AgentSkillMapping[] = [
  // Design Agents - use frontend and React skills
  {
    agentType: 'page-design-agent',
    mode: 'conditional',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'vercel-react-best-practices')!,
      DEFAULT_SKILLS.find((s) => s.name === 'web-design-guidelines')!,
      DEFAULT_SKILLS.find((s) => s.name === 'remotion')!,
    ],
    condition: (ctx) => ctx.hasVideo === true,
    plugins: ['/frontend-excellence:ui', '/frontend-excellence:frontend'],
  },
  {
    agentType: 'developer-handoff-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'vercel-react-best-practices')!,
      DEFAULT_SKILLS.find((s) => s.name === 'remotion')!,
    ],
    plugins: ['/frontend-excellence:react', '/frontend-excellence:state'],
  },
  {
    agentType: 'page-optimization-agent',
    mode: 'all',
    skills: [
      {
        ...DEFAULT_SKILLS.find((s) => s.name === 'vercel-react-best-practices')!,
        includeRules: ['async-*', 'bundle-*', 'server-*'],
      },
    ],
    plugins: ['/frontend-excellence:frontend', '/data-intelligence:analytics'],
  },
  {
    agentType: 'enhanced-critique-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'web-design-guidelines')!,
      {
        ...DEFAULT_SKILLS.find((s) => s.name === 'vercel-react-best-practices')!,
        includeRules: ['rendering-*', 'rerender-*'],
      },
    ],
    plugins: ['/frontend-excellence:react', '/pr-review-toolkit:review-pr'],
  },
  {
    agentType: 'page-review-agent',
    mode: 'all',
    skills: [DEFAULT_SKILLS.find((s) => s.name === 'web-design-guidelines')!],
    plugins: ['/frontend-excellence:ui'],
  },

  // Copy Agents - use marketing and copywriting skills
  {
    agentType: 'page-copy-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'copywriting')!,
      DEFAULT_SKILLS.find((s) => s.name === 'copy-editing')!,
      DEFAULT_SKILLS.find((s) => s.name === 'marketing-psychology')!,
    ],
    plugins: ['/data-intelligence:analytics'],
  },
  {
    agentType: 'copy-recommendations-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'copywriting')!,
      DEFAULT_SKILLS.find((s) => s.name === 'copy-editing')!,
      DEFAULT_SKILLS.find((s) => s.name === 'page-cro')!,
    ],
    plugins: ['/data-intelligence:analytics', '/data-intelligence:timeseries'],
  },
  {
    agentType: 'site-messaging-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'copywriting')!,
      DEFAULT_SKILLS.find((s) => s.name === 'marketing-psychology')!,
    ],
    plugins: ['/data-intelligence:analytics'],
  },
  {
    agentType: 'copywriting-proposal-agent',
    mode: 'all',
    skills: [
      DEFAULT_SKILLS.find((s) => s.name === 'copywriting')!,
      DEFAULT_SKILLS.find((s) => s.name === 'marketing-ideas')!,
      DEFAULT_SKILLS.find((s) => s.name === 'competitor-alternatives')!,
    ],
    plugins: ['/data-intelligence:analytics'],
  },

  // SEO Agent
  {
    agentType: 'seo-agent',
    mode: 'all',
    skills: [
      {
        ...DEFAULT_SKILLS.find((s) => s.name === 'vercel-react-best-practices')!,
        includeRules: ['server-*', 'async-*'],
      },
    ],
    plugins: ['/data-intelligence:analytics'],
  },
];
