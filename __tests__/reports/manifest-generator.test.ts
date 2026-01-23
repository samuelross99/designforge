/**
 * Tests for DesignForge Manifest Generator
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as crypto from 'node:crypto';
import {
  ManifestGenerator,
  createManifestGenerator,
  generateManifest,
  generateManifestFromPages,
  generateManifestFromDirectory,
  loadManifest,
  verifyManifest,
  getManifestCacheKey,
  MANIFEST_OUTPUT_DIR,
  MANIFEST_FILENAME,
  ARTIFACT_EXTENSIONS,
  type ArtifactInput,
  type PageScreenshots,
  type ManifestGeneratorConfig,
} from '../../lib/reports/manifest-generator';
import type { ArtifactManifest } from '../../lib/types/reports';

// Mock fs module
vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
  statSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  mkdirSync: vi.fn(),
  readdirSync: vi.fn(),
}));

import * as fs from 'node:fs';

// =============================================================================
// Test Helpers
// =============================================================================

function createMockStats(size: number = 1024, mtime: Date = new Date('2024-01-15T10:00:00Z')) {
  return {
    size,
    mtime,
    isFile: () => true,
    isDirectory: () => false,
  };
}

function createMockDirStats() {
  return {
    size: 0,
    mtime: new Date(),
    isFile: () => false,
    isDirectory: () => true,
  };
}

function computeHash(content: string): string {
  const hashSum = crypto.createHash('sha256');
  hashSum.update(Buffer.from(content));
  return hashSum.digest('hex');
}

// =============================================================================
// Configuration Tests
// =============================================================================

describe('Manifest Generator Configuration', () => {
  it('should export correct default output directory', () => {
    expect(MANIFEST_OUTPUT_DIR).toBe('designforge/qa');
  });

  it('should export correct default filename', () => {
    expect(MANIFEST_FILENAME).toBe('manifest.json');
  });

  it('should export artifact extensions mapping', () => {
    expect(ARTIFACT_EXTENSIONS['.png']).toBe('screenshot');
    expect(ARTIFACT_EXTENSIONS['.json']).toBe('json-report');
    expect(ARTIFACT_EXTENSIONS['.md']).toBe('markdown-report');
    expect(ARTIFACT_EXTENSIONS['.html']).toBe('evidence-pack');
  });
});

// =============================================================================
// ManifestGenerator Class Tests
// =============================================================================

describe('ManifestGenerator', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Default mock implementations
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
    vi.mocked(fs.writeFileSync).mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should create generator with default config', () => {
      const generator = new ManifestGenerator();
      expect(generator.getOutputDir()).toBe(MANIFEST_OUTPUT_DIR);
      expect(generator.getFilename()).toBe(MANIFEST_FILENAME);
      expect(generator.getRunId()).toMatch(/^run-[a-z0-9]+-[a-f0-9]+$/);
    });

    it('should create generator with custom config', () => {
      const generator = new ManifestGenerator({
        outputDir: 'custom/output',
        filename: 'custom.json',
        runId: 'custom-run-123',
      });
      expect(generator.getOutputDir()).toBe('custom/output');
      expect(generator.getFilename()).toBe('custom.json');
      expect(generator.getRunId()).toBe('custom-run-123');
    });
  });

  describe('generate()', () => {
    it('should generate manifest from artifact list', () => {
      const fileContent = 'test content';
      const fileHash = computeHash(fileContent);

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats(1024) as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from(fileContent));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/screenshot.png', name: 'Test Screenshot' },
      ];

      const result = generator.generate(artifacts);

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(1);
      expect(result.manifest).not.toBeNull();
      expect(result.manifest?.artifacts[0].type).toBe('screenshot');
      expect(result.manifest?.artifacts[0].hash).toBe(fileHash);
    });

    it('should handle multiple artifacts', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats(512) as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/image1.png' },
        { path: 'test/image2.jpg' },
        { path: 'test/report.json' },
      ];

      const result = generator.generate(artifacts);

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(3);
      expect(result.totalBytes).toBe(512 * 3);
    });

    it('should skip non-existent files', () => {
      vi.mocked(fs.existsSync).mockImplementation((path) => {
        return !String(path).includes('missing');
      });
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/exists.png' },
        { path: 'test/missing.png' },
      ];

      const result = generator.generate(artifacts);

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(1);
    });

    it('should infer artifact types from extensions', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/image.png' },
        { path: 'test/report.json' },
        { path: 'test/docs.md' },
        { path: 'test/page.html' },
      ];

      const result = generator.generate(artifacts);

      expect(result.manifest?.artifacts[0].type).toBe('screenshot');
      expect(result.manifest?.artifacts[1].type).toBe('json-report');
      expect(result.manifest?.artifacts[2].type).toBe('markdown-report');
      expect(result.manifest?.artifacts[3].type).toBe('evidence-pack');
    });

    it('should detect diff images by path pattern', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/diff/comparison.png' },
        { path: 'test/page-diff.png' },
      ];

      const result = generator.generate(artifacts);

      expect(result.manifest?.artifacts[0].type).toBe('diff-image');
      expect(result.manifest?.artifacts[1].type).toBe('diff-image');
    });

    it('should allow type override', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/image.png', type: 'evidence-pack' },
      ];

      const result = generator.generate(artifacts);

      expect(result.manifest?.artifacts[0].type).toBe('evidence-pack');
    });

    it('should include URL and breakpoint when provided', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        {
          path: 'test/screenshot.png',
          url: 'http://localhost:3000/page',
          breakpoint: 'desktop',
        },
      ];

      const result = generator.generate(artifacts);

      expect(result.manifest?.artifacts[0].url).toBe('http://localhost:3000/page');
      expect(result.manifest?.artifacts[0].breakpoint).toBe('desktop');
    });

    it('should skip hash computation when disabled', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);

      const generator = new ManifestGenerator({
        runId: 'test-run',
        computeHashes: false,
      });
      const artifacts: ArtifactInput[] = [{ path: 'test/image.png' }];

      const result = generator.generate(artifacts);

      expect(result.manifest?.artifacts[0].hash).toBeUndefined();
      expect(fs.readFileSync).not.toHaveBeenCalled();
    });

    it('should track counts by type', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test/img1.png' },
        { path: 'test/img2.png' },
        { path: 'test/report.json' },
      ];

      const result = generator.generate(artifacts);

      expect(result.manifest?.countsByType).toEqual({
        screenshot: 2,
        'json-report': 1,
      });
    });

    it('should handle errors gracefully', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockImplementation(() => {
        throw new Error('Permission denied');
      });

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [{ path: 'test/image.png' }];

      const result = generator.generate(artifacts);

      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toContain('Permission denied');
    });

    it('should create output directory if not exists', () => {
      vi.mocked(fs.existsSync).mockImplementation((path) => {
        // File exists but output dir doesn't
        return String(path).includes('.png');
      });
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [{ path: 'test/image.png' }];

      generator.generate(artifacts);

      expect(fs.mkdirSync).toHaveBeenCalled();
    });

    it('should normalize path separators', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const artifacts: ArtifactInput[] = [
        { path: 'test\\windows\\path.png' },
      ];

      const result = generator.generate(artifacts);

      // Path should use forward slashes
      expect(result.manifest?.artifacts[0].path).not.toContain('\\');
    });
  });

  describe('generateFromPageScreenshots()', () => {
    it('should generate manifest from page screenshots', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const pages: PageScreenshots[] = [
        {
          url: 'http://localhost:3000/page1',
          breakpoint: 'desktop',
          beforePath: 'qa/before.png',
          afterPath: 'qa/after.png',
          diffPath: 'qa/diff.png',
        },
      ];

      const result = generator.generateFromPageScreenshots(pages);

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(3);

      const artifacts = result.manifest?.artifacts;
      expect(artifacts?.[0].name).toBe('Before: http://localhost:3000/page1');
      expect(artifacts?.[1].name).toBe('After: http://localhost:3000/page1');
      expect(artifacts?.[2].name).toBe('Diff: http://localhost:3000/page1');
      expect(artifacts?.[2].type).toBe('diff-image');
    });

    it('should handle pages with partial screenshots', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const pages: PageScreenshots[] = [
        {
          url: 'http://localhost:3000/page1',
          beforePath: 'qa/before.png',
        },
      ];

      const result = generator.generateFromPageScreenshots(pages);

      expect(result.artifactCount).toBe(1);
    });

    it('should handle multiple pages', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const pages: PageScreenshots[] = [
        { url: 'http://localhost:3000/page1', beforePath: 'qa/p1-before.png' },
        { url: 'http://localhost:3000/page2', beforePath: 'qa/p2-before.png' },
      ];

      const result = generator.generateFromPageScreenshots(pages);

      expect(result.artifactCount).toBe(2);
    });
  });

  describe('generateFromDirectory()', () => {
    it('should scan directory for artifacts', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readdirSync).mockReturnValue([
        { name: 'image.png', isFile: () => true, isDirectory: () => false },
        { name: 'report.json', isFile: () => true, isDirectory: () => false },
      ] as any);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('qa');

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(2);
    });

    it('should scan recursively by default', () => {
      const callCount = { count: 0 };
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readdirSync).mockImplementation((dirPath) => {
        callCount.count++;
        if (String(dirPath).endsWith('qa')) {
          return [
            { name: 'subdir', isFile: () => false, isDirectory: () => true },
            { name: 'root.png', isFile: () => true, isDirectory: () => false },
          ] as any;
        }
        return [
          { name: 'nested.png', isFile: () => true, isDirectory: () => false },
        ] as any;
      });
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('qa');

      expect(result.artifactCount).toBe(2);
      expect(callCount.count).toBe(2); // Root + subdir
    });

    it('should respect include filter', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readdirSync).mockReturnValue([
        { name: 'image.png', isFile: () => true, isDirectory: () => false },
        { name: 'report.json', isFile: () => true, isDirectory: () => false },
        { name: 'other.txt', isFile: () => true, isDirectory: () => false },
      ] as any);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('qa', {
        include: /\.(png|json)$/,
      });

      expect(result.artifactCount).toBe(2);
    });

    it('should respect exclude filter', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readdirSync).mockReturnValue([
        { name: 'image.png', isFile: () => true, isDirectory: () => false },
        { name: 'temp.png', isFile: () => true, isDirectory: () => false },
      ] as any);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('qa', {
        exclude: /^temp/,
      });

      expect(result.artifactCount).toBe(1);
    });

    it('should handle non-recursive mode', () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readdirSync).mockReturnValue([
        { name: 'subdir', isFile: () => false, isDirectory: () => true },
        { name: 'root.png', isFile: () => true, isDirectory: () => false },
      ] as any);
      vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('qa', { recursive: false });

      expect(result.artifactCount).toBe(1);
    });

    it('should handle non-existent directory', () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      const generator = new ManifestGenerator({ runId: 'test-run' });
      const result = generator.generateFromDirectory('nonexistent');

      expect(result.success).toBe(true);
      expect(result.artifactCount).toBe(0);
    });
  });
});

// =============================================================================
// Factory Functions Tests
// =============================================================================

describe('Factory Functions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
    vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));
    vi.mocked(fs.writeFileSync).mockReturnValue(undefined);
    vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createManifestGenerator()', () => {
    it('should create generator with config', () => {
      const generator = createManifestGenerator({ runId: 'factory-run' });
      expect(generator).toBeInstanceOf(ManifestGenerator);
      expect(generator.getRunId()).toBe('factory-run');
    });

    it('should create generator with default config', () => {
      const generator = createManifestGenerator();
      expect(generator).toBeInstanceOf(ManifestGenerator);
    });
  });

  describe('generateManifest()', () => {
    it('should generate manifest in one call', () => {
      const result = generateManifest(
        [{ path: 'test/image.png' }],
        { runId: 'one-call-run' }
      );

      expect(result.success).toBe(true);
      expect(result.manifest?.runId).toBe('one-call-run');
    });
  });

  describe('generateManifestFromPages()', () => {
    it('should generate manifest from pages in one call', () => {
      const result = generateManifestFromPages(
        [{ url: 'http://localhost', beforePath: 'qa/before.png' }],
        { runId: 'pages-run' }
      );

      expect(result.success).toBe(true);
    });
  });

  describe('generateManifestFromDirectory()', () => {
    it('should generate manifest from directory in one call', () => {
      vi.mocked(fs.readdirSync).mockReturnValue([
        { name: 'image.png', isFile: () => true, isDirectory: () => false },
      ] as any);

      const result = generateManifestFromDirectory(
        'qa',
        { runId: 'dir-run' }
      );

      expect(result.success).toBe(true);
    });
  });
});

// =============================================================================
// Utility Functions Tests
// =============================================================================

describe('Utility Functions', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadManifest()', () => {
    it('should load valid manifest from file', () => {
      const validManifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify(validManifest));

      const loaded = loadManifest('qa/manifest.json');

      expect(loaded).not.toBeNull();
      expect(loaded?.runId).toBe('test-run');
    });

    it('should return null for invalid manifest', () => {
      vi.mocked(fs.readFileSync).mockReturnValue('{ invalid json }');

      const loaded = loadManifest('qa/manifest.json');

      expect(loaded).toBeNull();
    });

    it('should return null for non-existent file', () => {
      vi.mocked(fs.readFileSync).mockImplementation(() => {
        throw new Error('ENOENT');
      });

      const loaded = loadManifest('nonexistent.json');

      expect(loaded).toBeNull();
    });
  });

  describe('verifyManifest()', () => {
    it('should verify manifest with matching hashes', () => {
      const fileContent = 'test content';
      const fileHash = computeHash(fileContent);

      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: fileHash,
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from(fileContent));

      const result = verifyManifest(manifest);

      expect(result.valid).toBe(true);
      expect(result.mismatches).toHaveLength(0);
      expect(result.missing).toHaveLength(0);
    });

    it('should detect hash mismatches', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'old-hash-value',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('new content'));

      const result = verifyManifest(manifest);

      expect(result.valid).toBe(false);
      expect(result.mismatches).toContain('qa/test.png');
    });

    it('should detect missing files', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.existsSync).mockReturnValue(false);

      const result = verifyManifest(manifest);

      expect(result.valid).toBe(false);
      expect(result.missing).toContain('qa/test.png');
    });

    it('should skip hash verification for files without hash', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            // No hash field
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      vi.mocked(fs.existsSync).mockReturnValue(true);

      const result = verifyManifest(manifest);

      expect(result.valid).toBe(true);
      expect(fs.readFileSync).not.toHaveBeenCalled();
    });
  });

  describe('getManifestCacheKey()', () => {
    it('should generate cache key from artifact hashes', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test1.png',
            path: 'qa/test1.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'hash1',
          },
          {
            type: 'screenshot',
            name: 'test2.png',
            path: 'qa/test2.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'hash2',
          },
        ],
        totalSizeBytes: 2048,
        countsByType: { screenshot: 2 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      const cacheKey = getManifestCacheKey(manifest);

      expect(cacheKey).toHaveLength(16);
      expect(cacheKey).toMatch(/^[a-f0-9]+$/);
    });

    it('should generate consistent cache key for same content', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'consistent-hash',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      const key1 = getManifestCacheKey(manifest);
      const key2 = getManifestCacheKey(manifest);

      expect(key1).toBe(key2);
    });

    it('should use paths as fallback when hash is missing', () => {
      const manifest: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'test-run',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            // No hash
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      const cacheKey = getManifestCacheKey(manifest);

      expect(cacheKey).toHaveLength(16);
    });

    it('should generate different keys for different content', () => {
      const manifest1: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'run1',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'hash-a',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      const manifest2: ArtifactManifest = {
        schemaVersion: '1.0.0',
        runId: 'run2',
        outputDir: 'qa',
        artifacts: [
          {
            type: 'screenshot',
            name: 'test.png',
            path: 'qa/test.png',
            sizeBytes: 1024,
            createdAt: '2024-01-15T10:00:00Z',
            hash: 'hash-b',
          },
        ],
        totalSizeBytes: 1024,
        countsByType: { screenshot: 1 },
        generatedAt: '2024-01-15T10:00:00Z',
      };

      const key1 = getManifestCacheKey(manifest1);
      const key2 = getManifestCacheKey(manifest2);

      expect(key1).not.toBe(key2);
    });
  });
});

// =============================================================================
// MIME Type Tests
// =============================================================================

describe('MIME Type Detection', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.statSync).mockReturnValue(createMockStats() as any);
    vi.mocked(fs.readFileSync).mockReturnValue(Buffer.from('content'));
    vi.mocked(fs.writeFileSync).mockReturnValue(undefined);
    vi.mocked(fs.mkdirSync).mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should detect PNG MIME type', () => {
    const result = generateManifest([{ path: 'test.png' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('image/png');
  });

  it('should detect JPEG MIME type', () => {
    const result = generateManifest([{ path: 'test.jpg' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('image/jpeg');
  });

  it('should detect JSON MIME type', () => {
    const result = generateManifest([{ path: 'test.json' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('application/json');
  });

  it('should detect Markdown MIME type', () => {
    const result = generateManifest([{ path: 'test.md' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('text/markdown');
  });

  it('should detect HTML MIME type', () => {
    const result = generateManifest([{ path: 'test.html' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('text/html');
  });

  it('should use octet-stream for unknown types', () => {
    const result = generateManifest([{ path: 'test.xyz' }]);
    expect(result.manifest?.artifacts[0].mimeType).toBe('application/octet-stream');
  });
});
