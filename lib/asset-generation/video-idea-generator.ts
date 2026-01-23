/**
 * Video Idea Generator Service
 *
 * Uses ClaudeRunner subprocess to analyze company context (website, knowledge base, brand toolkit)
 * and generate actionable video suggestions for Remotion-based video creation.
 *
 * @module designforge/lib/asset-generation/video-idea-generator
 */

import { ClaudeRunner, ClaudeRunOptions, ClaudeRunResult } from '../orchestration/claude-runner';
import type {
  ProjectKnowledgeBase,
  CompanyKnowledgeBase,
  BrandGuidelines,
  ExtendedKnowledgeBaseContext
} from '../server/types';

// =============================================================================
// Types
// =============================================================================

/**
 * Target audience for the video
 */
export type VideoAudience =
  | 'customers'
  | 'prospects'
  | 'investors'
  | 'employees'
  | 'partners'
  | 'general-public'
  | 'technical-users'
  | 'decision-makers';

/**
 * Video purpose/goal
 */
export type VideoPurpose =
  | 'brand-introduction'
  | 'product-demo'
  | 'feature-highlight'
  | 'customer-testimonial'
  | 'company-culture'
  | 'how-it-works'
  | 'landing-page-hero'
  | 'social-media-ad'
  | 'investor-pitch'
  | 'onboarding'
  | 'case-study'
  | 'event-promo'
  | 'announcement'
  | 'educational'
  | 'behind-the-scenes';

/**
 * Video format/platform
 */
export type VideoFormat =
  | 'website-hero'
  | 'youtube'
  | 'tiktok'
  | 'instagram-reels'
  | 'linkedin'
  | 'twitter'
  | 'facebook'
  | 'presentation'
  | 'email-embed';

/**
 * Video style approach
 */
export type VideoStyle =
  | 'motion-graphics'
  | 'kinetic-typography'
  | 'animated-infographic'
  | 'product-showcase'
  | 'character-animation'
  | 'data-visualization'
  | 'minimal-elegant'
  | 'dynamic-transitions'
  | 'storytelling'
  | 'technical-explainer';

/**
 * A single video idea suggestion
 */
export interface VideoIdea {
  /** Unique identifier */
  id: string;
  /** Short title for the video idea */
  title: string;
  /** Detailed description of the video concept */
  description: string;
  /** Target audience */
  audience: VideoAudience[];
  /** Primary purpose */
  purpose: VideoPurpose;
  /** Recommended format */
  format: VideoFormat;
  /** Visual style approach */
  style: VideoStyle;
  /** Suggested duration in seconds */
  durationSeconds: number;
  /** Key scenes or segments */
  scenes: VideoScene[];
  /** Suggested text overlays / messaging */
  keyMessages: string[];
  /** How brand elements should be incorporated */
  brandIntegration: {
    useLogo: boolean;
    useColors: boolean;
    useFonts: boolean;
    brandMoments: string[];
  };
  /** Technical considerations for Remotion */
  technicalNotes: {
    suggestedComponents: string[];
    animationStyle: string;
    complexity: 'simple' | 'moderate' | 'complex';
    estimatedDevTime: string;
  };
  /** Why this video would be effective */
  rationale: string;
  /** Expected impact */
  expectedImpact: string;
  /** Priority score (1-10) */
  priority: number;
}

/**
 * A scene within a video idea
 */
export interface VideoScene {
  /** Scene order */
  order: number;
  /** Scene title */
  title: string;
  /** Scene description */
  description: string;
  /** Duration in seconds */
  durationSeconds: number;
  /** Visual elements to include */
  visualElements: string[];
  /** Text/copy for this scene */
  textOverlay?: string;
  /** Animation notes */
  animationNotes?: string;
}

/**
 * Input for generating video ideas
 */
export interface VideoIdeaGeneratorInput {
  /** Project name */
  projectName: string;
  /** Company's website URL (for context) */
  websiteUrl?: string;
  /** Company knowledge base */
  companyKB?: CompanyKnowledgeBase;
  /** Brand toolkit / guidelines */
  brandToolkit?: BrandGuidelines;
  /** Design inspirations */
  inspirations?: ProjectKnowledgeBase['inspirations'];
  /** User's specific requirements or constraints */
  userRequirements?: string;
  /** Specific audience to target (optional) */
  targetAudience?: VideoAudience[];
  /** Specific purposes to focus on (optional) */
  targetPurposes?: VideoPurpose[];
  /** Maximum number of ideas to generate */
  maxIdeas?: number;
}

/**
 * Result of video idea generation
 */
export interface VideoIdeaGeneratorResult {
  /** Whether generation was successful */
  success: boolean;
  /** Generated video ideas */
  ideas: VideoIdea[];
  /** Overall analysis of the company/context */
  contextAnalysis?: {
    companyStrengths: string[];
    uniqueSellingPoints: string[];
    visualOpportunities: string[];
    recommendedTone: string;
  };
  /** Error message if failed */
  error?: string;
  /** Duration of generation in ms */
  durationMs: number;
}

// =============================================================================
// Video Idea Generator
// =============================================================================

/**
 * Generates video ideas using Claude Code CLI to analyze company context
 */
export class VideoIdeaGenerator {
  private runner: ClaudeRunner;

  constructor(config?: { verbose?: boolean }) {
    this.runner = new ClaudeRunner({
      defaultTimeoutMs: 120000, // 2 minutes for complex analysis
      model: 'sonnet',
      verbose: config?.verbose ?? false,
    });
  }

  /**
   * Generate video ideas based on company context
   */
  async generateIdeas(input: VideoIdeaGeneratorInput): Promise<VideoIdeaGeneratorResult> {
    const startTime = Date.now();

    try {
      // Build the context prompt
      const contextPrompt = this.buildContextPrompt(input);

      // Run Claude to generate ideas
      const result = await this.runner.run({
        prompt: contextPrompt,
        permissionMode: 'default',
      });

      if (!result.success) {
        return {
          success: false,
          ideas: [],
          error: result.error || 'Failed to generate video ideas',
          durationMs: Date.now() - startTime,
        };
      }

      // Parse the response
      const parsed = this.parseResponse(result);

      return {
        success: true,
        ideas: parsed.ideas,
        contextAnalysis: parsed.contextAnalysis,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        success: false,
        ideas: [],
        error: error instanceof Error ? error.message : String(error),
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Build the prompt for Claude to analyze and generate ideas
   */
  private buildContextPrompt(input: VideoIdeaGeneratorInput): string {
    const maxIdeas = input.maxIdeas ?? 5;

    let prompt = `You are a creative video strategist helping a company create compelling Remotion videos.

## Task
Analyze the company context below and generate ${maxIdeas} creative, actionable video ideas that would help the company attract and engage their target audiences.

## Company Context
`;

    // Add company knowledge base
    if (input.companyKB?.summary?.rawMarkdown) {
      prompt += `### Company Information
${input.companyKB.summary.rawMarkdown.slice(0, 3000)}

`;
    } else if (input.companyKB?.summary?.sections) {
      const sections = input.companyKB.summary.sections;
      prompt += `### Company Information
- Vision: ${sections.vision || 'Not specified'}
- Mission: ${sections.mission || 'Not specified'}
- Services: ${sections.services?.join(', ') || 'Not specified'}
- Unique Value Proposition: ${sections.uniqueValueProposition || 'Not specified'}
- Tone: ${sections.tone || 'Not specified'}

`;
    }

    // Add brand toolkit
    if (input.brandToolkit) {
      prompt += `### Brand Guidelines
- Brand Name: ${input.brandToolkit.name}
- Tone/Voice: ${input.brandToolkit.tone.join(', ') || 'Not specified'}
- Colors: ${input.brandToolkit.colors.map(c => `${c.name} (${c.hex})`).join(', ') || 'Not specified'}
- Has Logo: ${input.brandToolkit.assets.some(a => a.type === 'logo') ? 'Yes' : 'No'}
- Brand Constraints: ${input.brandToolkit.constraints.join('; ') || 'None specified'}

`;
    }

    // Add website URL
    if (input.websiteUrl) {
      prompt += `### Website
${input.websiteUrl}

`;
    }

    // Add user requirements
    if (input.userRequirements) {
      prompt += `### User Requirements
${input.userRequirements}

`;
    }

    // Add target filters
    if (input.targetAudience?.length) {
      prompt += `### Target Audience Focus
Focus ideas on these audiences: ${input.targetAudience.join(', ')}

`;
    }

    if (input.targetPurposes?.length) {
      prompt += `### Purpose Focus
Focus ideas on these purposes: ${input.targetPurposes.join(', ')}

`;
    }

    // Add response format instructions
    prompt += `## Response Format
Return a JSON object with this exact structure:
{
  "contextAnalysis": {
    "companyStrengths": ["strength1", "strength2"],
    "uniqueSellingPoints": ["usp1", "usp2"],
    "visualOpportunities": ["opportunity1", "opportunity2"],
    "recommendedTone": "description of recommended video tone"
  },
  "ideas": [
    {
      "id": "idea-1",
      "title": "Short compelling title",
      "description": "Detailed concept description",
      "audience": ["customers", "prospects"],
      "purpose": "brand-introduction",
      "format": "website-hero",
      "style": "motion-graphics",
      "durationSeconds": 30,
      "scenes": [
        {
          "order": 1,
          "title": "Opening Hook",
          "description": "Scene description",
          "durationSeconds": 5,
          "visualElements": ["element1", "element2"],
          "textOverlay": "Main message",
          "animationNotes": "Animation style"
        }
      ],
      "keyMessages": ["message1", "message2"],
      "brandIntegration": {
        "useLogo": true,
        "useColors": true,
        "useFonts": true,
        "brandMoments": ["Where/how to show brand"]
      },
      "technicalNotes": {
        "suggestedComponents": ["AbsoluteFill", "Sequence", "spring"],
        "animationStyle": "Smooth spring animations with easing",
        "complexity": "moderate",
        "estimatedDevTime": "2-3 hours"
      },
      "rationale": "Why this video would work",
      "expectedImpact": "Expected business impact",
      "priority": 8
    }
  ]
}

## Remotion Best Practices (CRITICAL - MUST FOLLOW)
When suggesting technical implementation, follow these Remotion best practices:

### Animation Rules
- All animations MUST be driven by useCurrentFrame() hook
- Write animations in seconds and multiply by fps value
- CSS transitions and animations are FORBIDDEN - they will not render correctly
- Tailwind animation class names (animate-*, transition-*) are FORBIDDEN

### Spring Animations
- Use spring() for natural motion, interpolate() for linear
- Always clamp extrapolation with { extrapolateRight: 'clamp', extrapolateLeft: 'clamp' }
- Recommended spring configs:
  - Smooth, no bounce: { damping: 200 }
  - Snappy, minimal bounce: { damping: 20, stiffness: 200 }
  - Bouncy entrance: { damping: 8 }
  - Heavy, slow: { damping: 15, stiffness: 80, mass: 2 }

### Sequencing
- Use <Sequence> with premountFor for delayed elements (ALWAYS premount!)
- Use <Series> when elements should play one after another without overlap
- Inside a Sequence, useCurrentFrame() returns local frame (starting from 0)

### Images
- Use <Img> component from remotion (NOT native img or Next.js Image)
- Use staticFile() for local images in public/ folder
- Remote URLs can be used directly

### Fonts
- Use @remotion/google-fonts for Google Fonts
- Use @remotion/fonts for local fonts
- Call loadFont() at top level of component

### Text Animations
- Use string slicing for typewriter effects (NEVER per-character opacity)

### Transitions
- Use @remotion/transitions with TransitionSeries for scene transitions
- Available: fade, slide, wipe, flip, clockWipe

## Guidelines
1. Make ideas specific to this company - reference their actual services/products
2. Vary the ideas across different purposes and formats
3. Consider technical feasibility for Remotion (React-based)
4. Include specific scene breakdowns that are actionable
5. Prioritize ideas that would have the most business impact
6. Consider the company's brand voice and visual identity
7. Make ideas that showcase the company's unique value proposition
8. In technicalNotes, ONLY suggest Remotion-compatible components and patterns
9. Animation notes should describe frame-driven animations, not CSS

Return ONLY the JSON object, no additional text.`;

    return prompt;
  }

  /**
   * Parse Claude's response into structured data
   */
  private parseResponse(result: ClaudeRunResult): {
    ideas: VideoIdea[];
    contextAnalysis?: VideoIdeaGeneratorResult['contextAnalysis'];
  } {
    try {
      // Try to parse the JSON response
      let jsonData: unknown;

      if (result.json) {
        jsonData = result.json;
      } else if (result.stdout) {
        // Try to extract JSON from stdout
        const jsonMatch = result.stdout.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          jsonData = JSON.parse(jsonMatch[0]);
        }
      }

      if (!jsonData || typeof jsonData !== 'object') {
        console.warn('[VideoIdeaGenerator] Failed to parse JSON response');
        return { ideas: [] };
      }

      const data = jsonData as Record<string, unknown>;

      // Extract and validate ideas
      const ideas: VideoIdea[] = [];
      if (Array.isArray(data.ideas)) {
        for (const idea of data.ideas) {
          if (this.isValidVideoIdea(idea)) {
            ideas.push(idea as VideoIdea);
          }
        }
      }

      // Extract context analysis
      const contextAnalysis = data.contextAnalysis as VideoIdeaGeneratorResult['contextAnalysis'];

      return { ideas, contextAnalysis };
    } catch (error) {
      console.error('[VideoIdeaGenerator] Parse error:', error);
      return { ideas: [] };
    }
  }

  /**
   * Basic validation for video idea structure
   */
  private isValidVideoIdea(idea: unknown): boolean {
    if (!idea || typeof idea !== 'object') return false;
    const obj = idea as Record<string, unknown>;
    return (
      typeof obj.id === 'string' &&
      typeof obj.title === 'string' &&
      typeof obj.description === 'string' &&
      typeof obj.purpose === 'string'
    );
  }
}

// =============================================================================
// Factory and Convenience Functions
// =============================================================================

/**
 * Create a new video idea generator
 */
export function createVideoIdeaGenerator(config?: { verbose?: boolean }): VideoIdeaGenerator {
  return new VideoIdeaGenerator(config);
}

/**
 * Generate video ideas (convenience function)
 */
export async function generateVideoIdeas(
  input: VideoIdeaGeneratorInput
): Promise<VideoIdeaGeneratorResult> {
  const generator = new VideoIdeaGenerator();
  return generator.generateIdeas(input);
}
