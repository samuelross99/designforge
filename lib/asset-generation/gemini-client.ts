/**
 * Gemini Asset Generation Client for DesignForge
 *
 * Provides API integration for Nano Banana Pro (image) and Veo 3.1 (video)
 * asset generation. This client is called ONLY when asset generation is
 * explicitly requested - never during analysis or planning phases.
 *
 * Supported APIs:
 * - Gemini API (Google AI Studio)
 * - Vertex AI (Google Cloud)
 *
 * Model Support (January 2026):
 * - gemini-2.5-flash-image (Nano Banana - fast, efficient image generation)
 * - gemini-3-pro-image-preview (Nano Banana Pro - professional 4K with advanced reasoning)
 * - veo-3.1-generate-preview (Veo 3.1 - high-fidelity video with native audio)
 * - veo-3.1-fast-generate-preview (Veo 3.1 Fast - speed-optimized video)
 *
 * @see https://ai.google.dev/gemini-api/docs/image-generation
 * @see https://ai.google.dev/gemini-api/docs/video
 * @module designforge/lib/asset-generation/gemini-client
 */

import { AssetSpec } from '../types/site-plan';
import { GEMINI_MODELS, MODEL_HINT_TO_ID, getModelCapabilities } from './model-constants';

// ============================================================================
// Types
// ============================================================================

/**
 * Client configuration options.
 */
export interface GeminiClientConfig {
  /** Google API key (or set GOOGLE_API_KEY env var) */
  apiKey?: string;
  /** Google Cloud project ID (for Vertex AI) */
  projectId?: string;
  /** Google Cloud region (default: us-central1) */
  location?: string;
  /** Use Vertex AI instead of Gemini API */
  useVertexAI?: boolean;
  /** Request timeout in milliseconds (default: 300000 for video) */
  timeout?: number;
  /** Retry configuration */
  retries?: {
    maxAttempts: number;
    backoffMs: number;
  };
}

/**
 * Generated asset result.
 */
export interface GeneratedAsset {
  /** Unique asset identifier */
  id: string;
  /** Asset type */
  type: 'image' | 'video';
  /** Binary data */
  data: Buffer;
  /** MIME type */
  mimeType: string;
  /** Dimensions */
  dimensions: { width: number; height: number };
  /** Generation timestamp */
  generatedAt: string;
  /** Prompt used for generation */
  promptUsed: string;
  /** Model used */
  modelUsed: string;
  /** Generation duration in ms */
  generationDurationMs: number;
  /** Cost estimate (USD) */
  estimatedCost?: number;
}

/**
 * Generation result wrapper.
 */
export interface GenerationResult {
  /** Whether generation succeeded */
  success: boolean;
  /** Generated asset (if successful) */
  asset?: GeneratedAsset;
  /** Error message (if failed) */
  error?: string;
  /** Error code */
  errorCode?: string;
  /** Total duration including polling */
  durationMs: number;
  /** Number of retry attempts */
  retryAttempts: number;
}

/**
 * Image generation options.
 */
export interface ImageGenerationOptions {
  /** Aspect ratio */
  aspectRatio?: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  /** Number of images to generate (1-4) */
  numberOfImages?: number;
  /** Negative prompt (what to avoid) */
  negativePrompt?: string;
  /** Output resolution */
  resolution?: '1k' | '2k' | '4k';
  /** Reference images (up to 14 for Nano Banana Pro) */
  referenceImages?: Buffer[];
  /** Enable identity consistency */
  preserveIdentity?: boolean;
  /** Enable search grounding */
  useSearchGrounding?: boolean;
  /** Model override */
  model?: 'nano-banana' | 'nano-banana-pro';
}

/**
 * Video generation options.
 */
export interface VideoGenerationOptions {
  /** Duration in seconds (4, 6, or 8) */
  durationSeconds?: 4 | 6 | 8;
  /** Aspect ratio */
  aspectRatio?: '16:9' | '9:16';
  /** Resolution */
  resolution?: '720p' | '1080p' | '4k';
  /** Negative prompt */
  negativePrompt?: string;
  /** Reference images (up to 3) */
  referenceImages?: Buffer[];
  /** First frame image */
  firstFrame?: Buffer;
  /** Last frame image */
  lastFrame?: Buffer;
  /** Include native audio */
  includeAudio?: boolean;
  /** Model override */
  model?: 'veo-3.1' | 'veo-3.1-fast';
}

// ============================================================================
// Client Implementation
// ============================================================================

/**
 * Gemini Asset Generation Client.
 *
 * Handles API calls to Nano Banana Pro and Veo 3.1 models.
 */
export class GeminiAssetClient {
  private config: Required<GeminiClientConfig>;
  private baseUrl: string;

  constructor(config: GeminiClientConfig = {}) {
    this.config = {
      apiKey: config.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
      projectId: config.projectId || process.env.GOOGLE_CLOUD_PROJECT || '',
      location: config.location || 'us-central1',
      useVertexAI: config.useVertexAI ?? false,
      timeout: config.timeout || 300000, // 5 minutes for video
      retries: config.retries || { maxAttempts: 3, backoffMs: 1000 },
    };

    // Set base URL based on API type
    if (this.config.useVertexAI) {
      this.baseUrl = `https://${this.config.location}-aiplatform.googleapis.com/v1`;
    } else {
      this.baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
    }
  }

  /**
   * Generate an image using Nano Banana or Nano Banana Pro.
   */
  async generateImage(
    prompt: string,
    options: ImageGenerationOptions = {}
  ): Promise<GenerationResult> {
    const startTime = Date.now();
    let retryAttempts = 0;

    const modelHint = options.model || 'nano-banana-pro';
    const modelId = MODEL_HINT_TO_ID[modelHint] || GEMINI_MODELS.image.nanoBananaPro;

    try {
      // Validate API key
      if (!this.config.apiKey) {
        throw new Error('API key not configured. Set GEMINI_API_KEY environment variable or pass apiKey in config.');
      }

      // Build request
      const endpoint = this.buildImageEndpoint(modelId);
      const requestBody = this.buildImageRequestBody(prompt, options);

      // Make request with retries
      let response: Response | null = null;
      let lastError: Error | null = null;

      while (retryAttempts < this.config.retries.maxAttempts) {
        try {
          response = await this.fetchWithTimeout(endpoint, {
            method: 'POST',
            headers: this.buildHeaders(),
            body: JSON.stringify(requestBody),
          });

          if (response.ok) break;

          // Check if retriable
          if (response.status >= 500 || response.status === 429) {
            retryAttempts++;
            await this.sleep(this.config.retries.backoffMs * retryAttempts);
            continue;
          }

          // Non-retriable error
          const errorText = await response.text();
          throw new Error(`API error (${response.status}): ${errorText}`);
        } catch (error) {
          lastError = error instanceof Error ? error : new Error(String(error));
          retryAttempts++;
          if (retryAttempts >= this.config.retries.maxAttempts) break;
          await this.sleep(this.config.retries.backoffMs * retryAttempts);
        }
      }

      if (!response?.ok) {
        throw lastError || new Error('Max retries exceeded');
      }

      // Parse response
      const result = await response.json();
      const imageData = this.extractImageData(result);

      // Calculate dimensions
      const dimensions = this.getDimensionsFromOptions(options);

      // Estimate cost
      const capabilities = getModelCapabilities(modelId);
      const pricing = capabilities?.pricing as Record<string, number> | undefined;
      const resolutionKey = options.resolution || '2k';
      const estimatedCost = pricing?.[resolutionKey];

      return {
        success: true,
        asset: {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type: 'image',
          data: Buffer.from(imageData, 'base64'),
          mimeType: 'image/png',
          dimensions,
          generatedAt: new Date().toISOString(),
          promptUsed: prompt,
          modelUsed: modelId,
          generationDurationMs: Date.now() - startTime,
          estimatedCost,
        },
        durationMs: Date.now() - startTime,
        retryAttempts,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        errorCode: this.classifyError(error),
        durationMs: Date.now() - startTime,
        retryAttempts,
      };
    }
  }

  /**
   * Generate a video using Veo 3.1.
   */
  async generateVideo(
    prompt: string,
    options: VideoGenerationOptions = {}
  ): Promise<GenerationResult> {
    const startTime = Date.now();
    let retryAttempts = 0;

    const modelHint = options.model || 'veo-3.1';
    const modelId = MODEL_HINT_TO_ID[modelHint] || GEMINI_MODELS.video.veo31;

    try {
      // Validate API key
      if (!this.config.apiKey) {
        throw new Error('API key not configured. Set GEMINI_API_KEY environment variable or pass apiKey in config.');
      }

      // Veo requires Vertex AI for full features
      if (!this.config.useVertexAI && (options.resolution === '4k' || options.referenceImages)) {
        console.warn('Some Veo features require Vertex AI. Consider enabling useVertexAI.');
      }

      // Build request
      const endpoint = this.buildVideoEndpoint(modelId);
      const requestBody = this.buildVideoRequestBody(prompt, options);

      // Make initial request
      const response = await this.fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: this.buildHeaders(),
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API error (${response.status}): ${errorText}`);
      }

      const result = await response.json();

      // Calculate dimensions
      const dimensions = this.getVideoDimensions(options);

      // Estimate cost
      const capabilities = getModelCapabilities(modelId);
      const pricing = capabilities?.pricing as Record<string, number> | undefined;
      const resolutionKey = options.resolution || '1080p';
      const estimatedCost = pricing?.[resolutionKey];

      // Try to extract video data from Gemini API response (candidates format)
      const videoData = this.extractVideoData(result);
      if (videoData) {
        return {
          success: true,
          asset: {
            id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            type: 'video',
            data: Buffer.from(videoData, 'base64'),
            mimeType: 'video/mp4',
            dimensions,
            generatedAt: new Date().toISOString(),
            promptUsed: prompt,
            modelUsed: modelId,
            generationDurationMs: Date.now() - startTime,
            estimatedCost,
          },
          durationMs: Date.now() - startTime,
          retryAttempts,
        };
      }

      // Fall back to long-running operation format (Vertex AI)
      if (result.name && result.name.includes('operations')) {
        const operationVideoData = await this.pollOperation(result.name);

        return {
          success: true,
          asset: {
            id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            type: 'video',
            data: Buffer.from(operationVideoData, 'base64'),
            mimeType: 'video/mp4',
            dimensions,
            generatedAt: new Date().toISOString(),
            promptUsed: prompt,
            modelUsed: modelId,
            generationDurationMs: Date.now() - startTime,
            estimatedCost,
          },
          durationMs: Date.now() - startTime,
          retryAttempts,
        };
      }

      throw new Error('Unexpected response format from Veo API: ' + JSON.stringify(result).slice(0, 500));
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        errorCode: this.classifyError(error),
        durationMs: Date.now() - startTime,
        retryAttempts,
      };
    }
  }

  /**
   * Generate asset from an AssetSpec.
   */
  async generateFromSpec(spec: AssetSpec): Promise<GenerationResult> {
    if (!spec.generationPrompt) {
      return {
        success: false,
        error: 'No generation prompt in asset spec',
        errorCode: 'MISSING_PROMPT',
        durationMs: 0,
        retryAttempts: 0,
      };
    }

    // Determine if this is a video or image
    if (spec.type === 'video' || spec.type === 'animation') {
      return this.generateVideo(spec.generationPrompt, {
        aspectRatio: this.parseAspectRatio(spec.dimensions?.aspectRatio) as '16:9' | '9:16',
        model: this.mapModelHintToVideo(spec.modelHint),
      });
    }

    return this.generateImage(spec.generationPrompt, {
      aspectRatio: this.parseAspectRatio(spec.dimensions?.aspectRatio),
      model: this.mapModelHintToImage(spec.modelHint),
    });
  }

  /**
   * Batch generate multiple assets.
   */
  async generateBatch(
    specs: AssetSpec[],
    options: { concurrency?: number } = {}
  ): Promise<Map<string, GenerationResult>> {
    const concurrency = options.concurrency || 3;
    const results = new Map<string, GenerationResult>();

    // Process in batches
    for (let i = 0; i < specs.length; i += concurrency) {
      const batch = specs.slice(i, i + concurrency);
      const batchResults = await Promise.all(
        batch.map((spec) => this.generateFromSpec(spec))
      );

      batch.forEach((spec, index) => {
        results.set(spec.id, batchResults[index]);
      });
    }

    return results;
  }

  // ============================================================================
  // Private Helpers
  // ============================================================================

  private buildImageEndpoint(modelId: string): string {
    if (this.config.useVertexAI) {
      return `${this.baseUrl}/projects/${this.config.projectId}/locations/${this.config.location}/publishers/google/models/${modelId}:generateContent`;
    }
    // Nano Banana/Nano Banana Pro use generateContent endpoint
    return `${this.baseUrl}/models/${modelId}:generateContent?key=${this.config.apiKey}`;
  }

  private buildVideoEndpoint(modelId: string): string {
    if (this.config.useVertexAI) {
      return `${this.baseUrl}/projects/${this.config.projectId}/locations/${this.config.location}/publishers/google/models/${modelId}:generateContent`;
    }
    // Veo 3.1 uses generateContent endpoint for video generation via Gemini API
    return `${this.baseUrl}/models/${modelId}:generateContent?key=${this.config.apiKey}`;
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (this.config.useVertexAI) {
      headers['Authorization'] = `Bearer ${this.config.apiKey}`;
    } else {
      headers['x-goog-api-key'] = this.config.apiKey;
    }

    return headers;
  }

  private buildImageRequestBody(
    prompt: string,
    options: ImageGenerationOptions
  ): Record<string, unknown> {
    // Gemini image models use contents/generationConfig format
    // Include aspect ratio in the prompt itself since generationConfig doesn't support it
    let enhancedPrompt = prompt;
    if (options.aspectRatio) {
      const aspectDesc = options.aspectRatio === '16:9' ? 'widescreen landscape' :
                        options.aspectRatio === '9:16' ? 'vertical portrait' :
                        options.aspectRatio === '1:1' ? 'square' :
                        options.aspectRatio === '4:3' ? 'classic landscape' :
                        'standard';
      enhancedPrompt = `${prompt}. Create this as a ${aspectDesc} format image.`;
    }

    // Add negative prompt as additional context if provided
    if (options.negativePrompt) {
      enhancedPrompt = `${enhancedPrompt} Avoid: ${options.negativePrompt}`;
    }

    const body: Record<string, unknown> = {
      contents: [
        {
          parts: [
            {
              text: enhancedPrompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['image', 'text'],
      },
    };

    return body;
  }

  private buildVideoRequestBody(
    prompt: string,
    options: VideoGenerationOptions
  ): Record<string, unknown> {
    // Veo 3.1 uses the Gemini API format with contents
    // Build enhanced prompt with video parameters
    let enhancedPrompt = prompt;

    // Add duration hint to prompt
    const duration = options.durationSeconds || 8;
    enhancedPrompt = `Create a ${duration}-second video: ${enhancedPrompt}`;

    // Add aspect ratio hint
    if (options.aspectRatio === '9:16') {
      enhancedPrompt = `${enhancedPrompt} Format: vertical portrait video.`;
    } else {
      enhancedPrompt = `${enhancedPrompt} Format: widescreen landscape video.`;
    }

    // Add negative prompt
    if (options.negativePrompt) {
      enhancedPrompt = `${enhancedPrompt} Avoid: ${options.negativePrompt}`;
    }

    const body: Record<string, unknown> = {
      contents: [
        {
          parts: [
            {
              text: enhancedPrompt,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['video'],
      },
    };

    // Note: Reference images, first/last frame are not supported via
    // the standard Gemini API for Veo 3.1. Use Vertex AI for these features.

    return body;
  }

  private extractImageData(result: Record<string, unknown>): string {
    // Handle Gemini format (candidates with inlineData)
    if (result.candidates) {
      const candidates = result.candidates as { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
      for (const candidate of candidates) {
        const parts = candidate?.content?.parts || [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            return part.inlineData.data;
          }
        }
      }
    }
    throw new Error('Unable to extract image data from response: ' + JSON.stringify(result).slice(0, 500));
  }

  private extractVideoData(result: Record<string, unknown>): string | null {
    // Handle Gemini format (candidates with inlineData for video)
    if (result.candidates) {
      const candidates = result.candidates as { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[];
      for (const candidate of candidates) {
        const parts = candidate?.content?.parts || [];
        for (const part of parts) {
          // Check for video MIME types
          if (part.inlineData?.data && part.inlineData?.mimeType?.startsWith('video/')) {
            return part.inlineData.data;
          }
        }
      }
    }
    // Return null if no video data found (caller should check for operations format)
    return null;
  }

  private async pollOperation(
    operationName: string,
    maxAttempts = 60
  ): Promise<string> {
    const pollInterval = 5000; // 5 seconds

    for (let i = 0; i < maxAttempts; i++) {
      await this.sleep(pollInterval);

      const response = await this.fetchWithTimeout(
        `${this.baseUrl}/${operationName}`,
        {
          method: 'GET',
          headers: this.buildHeaders(),
        }
      );

      if (!response.ok) {
        throw new Error(`Operation poll failed: ${response.status}`);
      }

      const result = await response.json();

      if (result.done) {
        if (result.error) {
          throw new Error(`Operation failed: ${result.error.message}`);
        }
        return result.response?.predictions?.[0]?.bytesBase64Encoded || '';
      }

      // Log progress
      if (result.metadata?.progressPercent) {
        console.log(`Video generation progress: ${result.metadata.progressPercent}%`);
      }
    }

    throw new Error('Video generation timed out after ' + (maxAttempts * 5) + ' seconds');
  }

  private getDimensionsFromOptions(
    options: ImageGenerationOptions
  ): { width: number; height: number } {
    const aspectRatio = options.aspectRatio || '16:9';
    const resolution = options.resolution || '2k';

    const dimensionMap: Record<string, Record<string, { width: number; height: number }>> = {
      '1k': {
        '1:1': { width: 1024, height: 1024 },
        '16:9': { width: 1920, height: 1080 },
        '9:16': { width: 1080, height: 1920 },
        '4:3': { width: 1600, height: 1200 },
        '3:4': { width: 1200, height: 1600 },
      },
      '2k': {
        '1:1': { width: 2048, height: 2048 },
        '16:9': { width: 2560, height: 1440 },
        '9:16': { width: 1440, height: 2560 },
        '4:3': { width: 2560, height: 1920 },
        '3:4': { width: 1920, height: 2560 },
      },
      '4k': {
        '1:1': { width: 4096, height: 4096 },
        '16:9': { width: 3840, height: 2160 },
        '9:16': { width: 2160, height: 3840 },
        '4:3': { width: 4096, height: 3072 },
        '3:4': { width: 3072, height: 4096 },
      },
    };

    return dimensionMap[resolution][aspectRatio] || dimensionMap['2k']['16:9'];
  }

  private getVideoDimensions(
    options: VideoGenerationOptions
  ): { width: number; height: number } {
    const resolution = options.resolution || '1080p';
    const aspectRatio = options.aspectRatio || '16:9';

    const dimensionMap: Record<string, Record<string, { width: number; height: number }>> = {
      '720p': {
        '16:9': { width: 1280, height: 720 },
        '9:16': { width: 720, height: 1280 },
      },
      '1080p': {
        '16:9': { width: 1920, height: 1080 },
        '9:16': { width: 1080, height: 1920 },
      },
      '4k': {
        '16:9': { width: 3840, height: 2160 },
        '9:16': { width: 2160, height: 3840 },
      },
    };

    return dimensionMap[resolution][aspectRatio] || dimensionMap['1080p']['16:9'];
  }

  private parseAspectRatio(
    ratio?: string
  ): '1:1' | '16:9' | '9:16' | '4:3' | '3:4' {
    if (!ratio) return '16:9';
    if (ratio.includes('1:1') || ratio.toLowerCase().includes('square')) return '1:1';
    if (ratio.includes('9:16') || ratio.toLowerCase().includes('portrait')) return '9:16';
    if (ratio.includes('4:3')) return '4:3';
    if (ratio.includes('3:4')) return '3:4';
    return '16:9';
  }

  private mapModelHintToImage(
    hint?: string
  ): 'nano-banana' | 'nano-banana-pro' {
    if (hint === 'nano-banana') return 'nano-banana';
    return 'nano-banana-pro';
  }

  private mapModelHintToVideo(
    hint?: string
  ): 'veo-3.1' | 'veo-3.1-fast' {
    if (hint === 'veo-3.1-fast') return 'veo-3.1-fast';
    return 'veo-3.1';
  }

  private classifyError(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error);

    if (message.includes('401') || message.includes('403')) return 'AUTH_ERROR';
    if (message.includes('429')) return 'RATE_LIMIT';
    if (message.includes('500') || message.includes('503')) return 'SERVER_ERROR';
    if (message.includes('timeout')) return 'TIMEOUT';
    if (message.includes('SAFETY')) return 'SAFETY_FILTER';

    return 'UNKNOWN_ERROR';
  }

  private async fetchWithTimeout(
    url: string,
    options: RequestInit
  ): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Factory Function
// ============================================================================

/**
 * Create a Gemini asset generation client.
 */
export function createGeminiAssetClient(
  config?: GeminiClientConfig
): GeminiAssetClient {
  return new GeminiAssetClient(config);
}
