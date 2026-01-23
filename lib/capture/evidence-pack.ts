/**
 * DesignForge Evidence Pack Builder
 *
 * Utilities for hashing files, extracting image dimensions,
 * and building evidence packs from capture results.
 *
 * @module designforge/lib/capture/evidence-pack
 */

import { createHash } from 'crypto';
import { readFile, stat } from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import {
  EvidencePackSchema,
  type EvidencePack,
  type CaptureResult,
  type ScreenshotArtifact,
  type StabilityMetadata,
  type GitRef,
} from '../types/capture';
import type { Environment } from '../types/config';

/**
 * Calculate SHA-256 hash of a file.
 *
 * @param filePath - Path to the file
 * @returns Hex-encoded SHA-256 hash
 */
export async function calculateHash(filePath: string): Promise<string> {
  const content = await readFile(filePath);
  const hash = createHash('sha256');
  hash.update(content);
  return hash.digest('hex');
}

/**
 * Calculate SHA-256 hash of a buffer.
 *
 * @param buffer - Buffer to hash
 * @returns Hex-encoded SHA-256 hash
 */
export function calculateHashFromBuffer(buffer: Buffer): string {
  const hash = createHash('sha256');
  hash.update(buffer);
  return hash.digest('hex');
}

/**
 * Image dimensions result.
 */
export interface ImageDimensions {
  width: number;
  height: number;
  format: 'png' | 'jpeg' | 'webp' | 'unknown';
}

/**
 * Get image dimensions from a file.
 * Supports PNG, JPEG, and WebP formats by reading file headers.
 *
 * @param filePath - Path to the image file
 * @returns Image dimensions and format
 */
export async function getImageDimensions(filePath: string): Promise<ImageDimensions> {
  const buffer = await readFile(filePath);
  return getImageDimensionsFromBuffer(buffer);
}

/**
 * Get image dimensions from a buffer.
 * Supports PNG, JPEG, and WebP formats by reading headers.
 *
 * @param buffer - Buffer containing image data
 * @returns Image dimensions and format
 */
export function getImageDimensionsFromBuffer(buffer: Buffer): ImageDimensions {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    // PNG IHDR chunk starts at byte 8, width at 16, height at 20
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return { width, height, format: 'png' };
  }

  // JPEG signature: FF D8 FF
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    // Parse JPEG markers to find SOF0/SOF2 for dimensions
    let offset = 2;
    while (offset < buffer.length - 8) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }

      const marker = buffer[offset + 1];
      // SOF0 (0xC0) or SOF2 (0xC2) contain dimensions
      if (marker === 0xc0 || marker === 0xc2) {
        const height = buffer.readUInt16BE(offset + 5);
        const width = buffer.readUInt16BE(offset + 7);
        return { width, height, format: 'jpeg' };
      }

      // Skip to next marker
      const length = buffer.readUInt16BE(offset + 2);
      offset += 2 + length;
    }
  }

  // WebP signature: RIFF....WEBP
  if (
    buffer.length >= 30 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    // Check VP8 chunk type
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') {
      // Lossy WebP
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return { width, height, format: 'webp' };
    } else if (chunk === 'VP8L') {
      // Lossless WebP
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { width, height, format: 'webp' };
    } else if (chunk === 'VP8X') {
      // Extended WebP
      const width = ((buffer[24] | (buffer[25] << 8) | (buffer[26] << 16)) & 0xffffff) + 1;
      const height = ((buffer[27] | (buffer[28] << 8) | (buffer[29] << 16)) & 0xffffff) + 1;
      return { width, height, format: 'webp' };
    }
  }

  return { width: 0, height: 0, format: 'unknown' };
}

/**
 * Get file size in bytes.
 *
 * @param filePath - Path to the file
 * @returns File size in bytes
 */
export async function getFileSize(filePath: string): Promise<number> {
  const stats = await stat(filePath);
  return stats.size;
}

/**
 * Generate a deterministic ID for an evidence pack.
 * Uses UUID v4 by default, but can be customized.
 *
 * @returns Unique identifier string
 */
export function generatePackId(): string {
  return `pack-${uuidv4().slice(0, 8)}`;
}

/**
 * Generate a deterministic ID for a capture.
 * Uses URL path and breakpoint for uniqueness.
 *
 * @param url - Page URL
 * @param breakpoint - Viewport breakpoint
 * @returns Unique identifier string
 */
export function generateCaptureId(url: string, breakpoint: string): string {
  const urlPath = new URL(url).pathname.replace(/\//g, '-').slice(1) || 'home';
  return `capture-${urlPath}-${breakpoint}`;
}

/**
 * Options for building an evidence pack.
 */
export interface BuildEvidencePackOptions {
  /** Environment the captures are from */
  environment: Environment;
  /** Git reference information */
  gitRef?: GitRef;
  /** Base directory for artifact paths */
  artifactBaseDir: string;
  /** Pack ID (generated if not provided) */
  packId?: string;
}

/**
 * Build a screenshot artifact from a file.
 *
 * @param filePath - Path to the screenshot file
 * @param relativePath - Relative path for the artifact
 * @returns Screenshot artifact metadata
 */
export async function buildScreenshotArtifact(
  filePath: string,
  relativePath: string
): Promise<ScreenshotArtifact> {
  const [hash, sizeBytes, dimensions] = await Promise.all([
    calculateHash(filePath),
    getFileSize(filePath),
    getImageDimensions(filePath),
  ]);

  return {
    path: relativePath,
    hash,
    sizeBytes,
    createdAt: new Date().toISOString(),
    width: dimensions.width,
    height: dimensions.height,
    format: dimensions.format === 'unknown' ? 'png' : dimensions.format,
    devicePixelRatio: 1,
  };
}

/**
 * Build an evidence pack from capture results.
 *
 * @param captures - Array of capture results
 * @param options - Build options
 * @returns Validated evidence pack
 */
export function buildEvidencePack(
  captures: CaptureResult[],
  options: BuildEvidencePackOptions
): EvidencePack {
  const now = new Date().toISOString();
  const totalDurationMs = captures.reduce((sum, c) => sum + c.durationMs, 0);

  const pack = {
    id: options.packId ?? generatePackId(),
    schemaVersion: 1 as const,
    environment: options.environment,
    gitRef: options.gitRef,
    captures,
    masks: [],
    totalDurationMs,
    startedAt: captures.length > 0 ? captures[0].capturedAt : now,
    completedAt: now,
    artifactBaseDir: options.artifactBaseDir,
  };

  return EvidencePackSchema.parse(pack);
}

/**
 * Create a minimal capture result for testing.
 * Useful for unit tests and smoke tests.
 *
 * @param url - Page URL
 * @param breakpoint - Viewport breakpoint
 * @param screenshot - Screenshot artifact
 * @param stability - Stability metadata
 * @returns Capture result object
 */
export function createMinimalCaptureResult(
  url: string,
  breakpoint: 'mobile' | 'tablet' | 'desktop' | 'wide',
  screenshot: ScreenshotArtifact,
  stability: StabilityMetadata
): CaptureResult {
  const urlObj = new URL(url);

  return {
    url,
    path: urlObj.pathname,
    pageType: 'other',
    breakpoint,
    viewportWidth:
      breakpoint === 'mobile' ? 375 : breakpoint === 'tablet' ? 768 : breakpoint === 'desktop' ? 1280 : 1920,
    screenshot,
    stability,
    capturedAt: new Date().toISOString(),
    durationMs: stability.stabilizationTimeMs + 500,
  };
}
