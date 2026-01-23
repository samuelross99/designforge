/**
 * Smart Inspiration Orchestrator
 *
 * Orchestrates the entire inspiration discovery flow for a design review run:
 * 1. Detects page types from captured screenshots
 * 2. Finds design reference galleries based on page types
 * 3. Extracts borrowable design elements from references
 * 4. Manages approval workflow based on settings
 *
 * @module designforge/lib/agents/smart-inspiration-orchestrator
 */

import { PageTypeClassifier, type PageTypeClassifierOptions } from './page-type-classifier';
import { runManager } from '../server/run-manager';
import { eventEmitter } from '../server/event-emitter';
import type {
  SmartInspirationInput,
  SmartInspirationOutput,
  DetectedPageType,
  DiscoveredInspiration,
  DesignElement,
  DetailedPageType,
  GalleryCandidate,
} from '../types/inspiration-discovery';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for the SmartInspirationOrchestrator.
 */
export interface SmartInspirationOrchestratorOptions {
  /** Options for the PageTypeClassifier */
  classifierOptions?: PageTypeClassifierOptions;
  /** Enable verbose logging */
  verbose?: boolean;
  /** Dry run mode - don't actually save to run manager */
  dryRun?: boolean;
}

/**
 * Progress callback for tracking orchestration progress.
 */
export type InspirationProgressCallback = (
  stage: 'detecting' | 'discovering' | 'extracting',
  processed: number,
  total: number,
  currentItem?: string
) => void;

// =============================================================================
// Constants
// =============================================================================

/**
 * Curated gallery references by page type.
 * In production, this would come from a database or API.
 */
const GALLERY_CANDIDATES: GalleryCandidate[] = [
  // Landing pages
  { url: 'https://stripe.com', name: 'Stripe', pageTypes: ['landing'], industry: 'fintech', tone: 'professional' },
  { url: 'https://linear.app', name: 'Linear', pageTypes: ['landing', 'dashboard'], industry: 'technology', tone: 'minimal' },
  { url: 'https://vercel.com', name: 'Vercel', pageTypes: ['landing'], industry: 'technology', tone: 'modern' },
  { url: 'https://notion.so', name: 'Notion', pageTypes: ['landing', 'documentation'], industry: 'productivity', tone: 'friendly' },
  { url: 'https://figma.com', name: 'Figma', pageTypes: ['landing'], industry: 'design', tone: 'creative' },

  // Dashboard examples
  { url: 'https://app.datadog.com', name: 'Datadog', pageTypes: ['dashboard'], industry: 'devops', tone: 'professional' },
  { url: 'https://app.segment.com', name: 'Segment', pageTypes: ['dashboard'], industry: 'analytics', tone: 'clean' },

  // Pricing pages
  { url: 'https://github.com/pricing', name: 'GitHub', pageTypes: ['pricing'], industry: 'technology', tone: 'professional' },
  { url: 'https://slack.com/pricing', name: 'Slack', pageTypes: ['pricing'], industry: 'communication', tone: 'friendly' },

  // Blog examples
  { url: 'https://blog.intercom.com', name: 'Intercom Blog', pageTypes: ['blog-list', 'blog-article'], industry: 'saas', tone: 'professional' },
  { url: 'https://buffer.com/resources', name: 'Buffer', pageTypes: ['blog-list', 'blog-article'], industry: 'marketing', tone: 'friendly' },

  // Auth pages
  { url: 'https://accounts.google.com', name: 'Google', pageTypes: ['signin', 'signup'], industry: 'technology', tone: 'minimal' },
  { url: 'https://auth.atlassian.com', name: 'Atlassian', pageTypes: ['signin', 'signup'], industry: 'productivity', tone: 'professional' },

  // E-commerce
  { url: 'https://shop.app', name: 'Shop', pageTypes: ['product-list', 'product-detail', 'checkout'], industry: 'ecommerce', tone: 'modern' },
  { url: 'https://apple.com/store', name: 'Apple Store', pageTypes: ['product-list', 'product-detail'], industry: 'technology', tone: 'premium' },

  // Documentation
  { url: 'https://docs.stripe.com', name: 'Stripe Docs', pageTypes: ['documentation'], industry: 'fintech', tone: 'professional' },
  { url: 'https://tailwindcss.com/docs', name: 'Tailwind', pageTypes: ['documentation'], industry: 'design', tone: 'clean' },

  // Settings & Profile
  { url: 'https://github.com/settings', name: 'GitHub Settings', pageTypes: ['settings', 'profile'], industry: 'technology', tone: 'clean' },
];

// =============================================================================
// SmartInspirationOrchestrator Class
// =============================================================================

/**
 * Orchestrates the smart inspiration discovery process.
 */
export class SmartInspirationOrchestrator {
  private options: Required<SmartInspirationOrchestratorOptions>;
  private classifier: PageTypeClassifier;

  constructor(options: SmartInspirationOrchestratorOptions = {}) {
    this.options = {
      classifierOptions: options.classifierOptions ?? {},
      verbose: options.verbose ?? false,
      dryRun: options.dryRun ?? false,
    };

    this.classifier = new PageTypeClassifier({
      ...this.options.classifierOptions,
      verbose: this.options.verbose,
    });
  }

  /**
   * Log a message if verbose mode is enabled.
   */
  private log(message: string): void {
    if (this.options.verbose) {
      console.log(`[SmartInspirationOrchestrator] ${message}`);
    }
  }

  /**
   * Run the complete inspiration discovery flow.
   *
   * @param input - The orchestration input
   * @param onProgress - Optional progress callback
   * @returns Orchestration output
   */
  async run(
    input: SmartInspirationInput,
    onProgress?: InspirationProgressCallback
  ): Promise<SmartInspirationOutput> {
    const startTime = Date.now();
    const detectionStartTime = startTime;

    this.log(`Starting inspiration discovery for run ${input.runId}`);
    this.log(`Processing ${input.screenshots.length} screenshots`);

    // Update run state
    if (!this.options.dryRun) {
      runManager.setInspirationStatus(input.runId, 'detecting');
    }

    try {
      // Phase 1: Detect page types
      const pageTypes = await this.detectPageTypes(input, onProgress);
      const detectionDurationMs = Date.now() - detectionStartTime;

      this.log(`Detected ${pageTypes.length} page types`);

      // Update run state
      if (!this.options.dryRun) {
        runManager.setDetectedPageTypes(input.runId, pageTypes);
        runManager.setInspirationStatus(input.runId, 'discovering');
      }

      // Phase 2: Discover references
      const discoveryStartTime = Date.now();
      const inspirations = await this.discoverReferences(
        input,
        pageTypes,
        onProgress
      );
      const discoveryDurationMs = Date.now() - discoveryStartTime;

      this.log(`Discovered ${inspirations.length} references`);

      // Update run state
      if (!this.options.dryRun) {
        runManager.setDiscoveredInspirations(input.runId, inspirations);
        runManager.setInspirationStatus(input.runId, 'extracting');
      }

      // Phase 3: Extract design elements
      const extractionStartTime = Date.now();
      const inspirationsWithElements = await this.extractDesignElements(
        inspirations,
        onProgress
      );
      const extractionDurationMs = Date.now() - extractionStartTime;

      this.log(`Extracted elements from ${inspirationsWithElements.length} references`);

      // Update final state
      if (!this.options.dryRun) {
        runManager.setDiscoveredInspirations(input.runId, inspirationsWithElements);

        // Determine final status based on mode
        const state = runManager.getInspirationState(input.runId);
        if (state?.settings.mode === 'automatic') {
          // Auto-approve high-quality references
          for (const insp of inspirationsWithElements) {
            if (insp.qualityScore && insp.qualityScore >= state.settings.autoApproveThreshold) {
              runManager.updateInspirationStatus(input.runId, insp.id, 'approved');
            }
          }
          runManager.setInspirationStatus(input.runId, 'ready');
        } else if (state?.settings.mode === 'manual') {
          runManager.setInspirationStatus(input.runId, 'awaiting_approval');
        } else {
          runManager.setInspirationStatus(input.runId, 'ready');
        }
      }

      const totalDurationMs = Date.now() - startTime;

      return {
        success: true,
        pageTypes,
        inspirations: inspirationsWithElements,
        metadata: {
          totalDurationMs,
          detectionDurationMs,
          discoveryDurationMs,
          extractionDurationMs,
          pagesProcessed: input.screenshots.length,
          referencesFound: inspirationsWithElements.length,
          elementsExtracted: inspirationsWithElements.reduce(
            (sum, i) => sum + i.designElements.length,
            0
          ),
        },
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      this.log(`Error: ${errorMessage}`);

      if (!this.options.dryRun) {
        runManager.setInspirationStatus(input.runId, 'pending', errorMessage);
      }

      return {
        success: false,
        pageTypes: [],
        inspirations: [],
        error: errorMessage,
      };
    }
  }

  /**
   * Phase 1: Detect page types from screenshots.
   */
  private async detectPageTypes(
    input: SmartInspirationInput,
    onProgress?: InspirationProgressCallback
  ): Promise<DetectedPageType[]> {
    const pageTypes: DetectedPageType[] = [];
    const total = input.screenshots.length;

    for (let i = 0; i < input.screenshots.length; i++) {
      const screenshot = input.screenshots[i];

      onProgress?.('detecting', i + 1, total, screenshot.url);

      if (!this.options.dryRun) {
        runManager.setInspirationProgress(input.runId, {
          stage: 'detecting',
          processed: i + 1,
          total,
          currentItem: screenshot.url,
        });
      }

      // Extract path from URL
      let pagePath = '/';
      try {
        const url = new URL(screenshot.url);
        pagePath = url.pathname;
      } catch {
        pagePath = '/';
      }

      // Classify the page
      const result = await this.classifier.classify({
        screenshotPath: screenshot.path,
        pageUrl: screenshot.url,
        pagePath,
        pageTitle: screenshot.title,
      });

      if (result.success && result.output) {
        const detectedPageType: DetectedPageType = {
          id: `pt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          pagePath,
          pageUrl: screenshot.url,
          screenshotPath: screenshot.path,
          pageType: result.output.pageType,
          confidence: result.output.confidence,
          alternativeTypes: result.output.alternativeTypes,
          detectedFeatures: result.output.detectedFeatures,
          reasoning: result.output.reasoning,
          detectedAt: new Date().toISOString(),
        };

        pageTypes.push(detectedPageType);

        // Emit event
        eventEmitter.emitPageTypeDetected(
          input.runId,
          screenshot.url,
          result.output.pageType,
          result.output.confidence
        );
      }
    }

    return pageTypes;
  }

  /**
   * Phase 2: Discover design references based on detected page types.
   */
  private async discoverReferences(
    input: SmartInspirationInput,
    pageTypes: DetectedPageType[],
    onProgress?: InspirationProgressCallback
  ): Promise<DiscoveredInspiration[]> {
    const inspirations: DiscoveredInspiration[] = [];
    const uniquePageTypes = new Set(pageTypes.map(pt => pt.pageType));
    const total = uniquePageTypes.size * input.settings.referencesPerPageType;
    let processed = 0;

    for (const pageType of uniquePageTypes) {
      // Find matching gallery candidates
      const candidates = this.findCandidatesForPageType(
        pageType,
        input.settings.industry,
        input.settings.tone
      );

      // Take the requested number of references
      const selected = candidates.slice(0, input.settings.referencesPerPageType);

      for (const candidate of selected) {
        processed++;
        onProgress?.('discovering', processed, total, candidate.name);

        if (!this.options.dryRun) {
          runManager.setInspirationProgress(input.runId, {
            stage: 'discovering',
            processed,
            total,
            currentItem: candidate.name,
          });
        }

        // Find which captured page this reference is for
        const forPage = pageTypes.find(pt => pt.pageType === pageType);

        const inspiration: DiscoveredInspiration = {
          id: `insp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          sourceUrl: candidate.url,
          siteName: candidate.name,
          pageType: pageType as DetailedPageType,
          designElements: [], // Will be populated in extraction phase
          qualityScore: candidate.qualityScore,
          selectionReason: `Selected as a ${candidate.tone || 'professional'} ${candidate.industry || 'technology'} example for ${pageType} pages`,
          status: 'pending',
          addedBy: 'ai',
          forPageId: forPage?.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        inspirations.push(inspiration);

        // Emit event
        eventEmitter.emitInspirationDiscovered(
          input.runId,
          inspiration.id,
          inspiration.sourceUrl,
          inspiration.pageType,
          inspiration.siteName
        );
      }
    }

    return inspirations;
  }

  /**
   * Find gallery candidates matching a page type and preferences.
   */
  private findCandidatesForPageType(
    pageType: string,
    preferredIndustry?: string,
    preferredTone?: string
  ): GalleryCandidate[] {
    // Filter by page type
    let candidates = GALLERY_CANDIDATES.filter(c =>
      c.pageTypes.includes(pageType as DetailedPageType)
    );

    // Sort by preference matching
    candidates.sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;

      // Industry match
      if (preferredIndustry) {
        if (a.industry === preferredIndustry) scoreA += 2;
        if (b.industry === preferredIndustry) scoreB += 2;
      }

      // Tone match
      if (preferredTone) {
        if (a.tone === preferredTone) scoreA += 1;
        if (b.tone === preferredTone) scoreB += 1;
      }

      // Quality score
      scoreA += (a.qualityScore || 7) / 10;
      scoreB += (b.qualityScore || 7) / 10;

      return scoreB - scoreA;
    });

    return candidates;
  }

  /**
   * Phase 3: Extract design elements from discovered references.
   *
   * Note: In the full implementation, this would use the DesignElementExtractor
   * agent to analyze each reference URL and extract specific design elements.
   * For now, we generate placeholder elements based on the page type.
   */
  private async extractDesignElements(
    inspirations: DiscoveredInspiration[],
    onProgress?: InspirationProgressCallback
  ): Promise<DiscoveredInspiration[]> {
    const total = inspirations.length;

    for (let i = 0; i < inspirations.length; i++) {
      const inspiration = inspirations[i];

      onProgress?.('extracting', i + 1, total, inspiration.siteName);

      // Generate placeholder design elements based on page type
      // In production, this would use the DesignElementExtractor agent
      inspiration.designElements = this.generatePlaceholderElements(
        inspiration.pageType
      );

      // Set a quality score based on number of elements
      inspiration.qualityScore = Math.min(10, 6 + inspiration.designElements.length * 0.5);
    }

    return inspirations;
  }

  /**
   * Generate placeholder design elements based on page type.
   * In production, this would be replaced by actual extraction.
   */
  private generatePlaceholderElements(pageType: DetailedPageType): DesignElement[] {
    const elements: DesignElement[] = [];

    // Common elements for all page types
    elements.push({
      id: `el-${Date.now()}-1`,
      category: 'layout',
      title: 'Content Grid System',
      description: 'Responsive grid layout with consistent spacing',
      rationale: 'Provides visual consistency and responsive behavior',
      relevance: 'high',
    });

    elements.push({
      id: `el-${Date.now()}-2`,
      category: 'typography',
      title: 'Type Hierarchy',
      description: 'Clear heading levels with readable body text',
      rationale: 'Improves readability and content scanning',
      relevance: 'high',
    });

    // Page-type specific elements
    switch (pageType) {
      case 'landing':
        elements.push({
          id: `el-${Date.now()}-3`,
          category: 'hero',
          title: 'Hero Section Pattern',
          description: 'Full-width hero with compelling headline and CTA',
          rationale: 'Captures attention and drives conversions',
          relevance: 'high',
        });
        elements.push({
          id: `el-${Date.now()}-4`,
          category: 'social-proof',
          title: 'Trust Indicators',
          description: 'Client logos and testimonials placement',
          rationale: 'Builds credibility with visitors',
          relevance: 'medium',
        });
        break;

      case 'dashboard':
        elements.push({
          id: `el-${Date.now()}-3`,
          category: 'data-display',
          title: 'Metrics Cards',
          description: 'Key metrics displayed in scannable cards',
          rationale: 'Quick data comprehension',
          relevance: 'high',
        });
        elements.push({
          id: `el-${Date.now()}-4`,
          category: 'navigation',
          title: 'Sidebar Navigation',
          description: 'Collapsible sidebar with icon-label pattern',
          rationale: 'Efficient navigation in complex apps',
          relevance: 'high',
        });
        break;

      case 'pricing':
        elements.push({
          id: `el-${Date.now()}-3`,
          category: 'card',
          title: 'Pricing Tier Cards',
          description: 'Feature comparison layout with highlighted recommended plan',
          rationale: 'Clear plan differentiation',
          relevance: 'high',
        });
        elements.push({
          id: `el-${Date.now()}-4`,
          category: 'cta',
          title: 'CTA Button Hierarchy',
          description: 'Primary and secondary action buttons with clear visual hierarchy',
          rationale: 'Guides user to desired action',
          relevance: 'high',
        });
        break;

      default:
        elements.push({
          id: `el-${Date.now()}-3`,
          category: 'color',
          title: 'Color Palette',
          description: 'Harmonious color scheme with accessible contrast',
          rationale: 'Visual appeal and accessibility',
          relevance: 'medium',
        });
        break;
    }

    return elements;
  }
}

// =============================================================================
// Exports
// =============================================================================

export { GALLERY_CANDIDATES };
