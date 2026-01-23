/**
 * Tests for Plan Assembler
 *
 * @module designforge/__tests__/site-plan/plan-assembler.test
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rm, readFile, mkdir } from 'fs/promises';
import { join } from 'path';
import {
  assemblePlan,
  writePlan,
  assembleAndWritePlan,
  createPlanAssembler,
  summarizePlan,
  validatePlanCompleteness,
  type PlanAssemblyInput,
} from '../../lib/site-plan/plan-assembler';
import {
  type RouteInventory,
  type Sitemap,
  type PageSpec,
  type AssetSpec,
  type SiteImprovementPlan,
  createContentBlock,
  createCTASpec,
  type ContentBlockType,
} from '../../lib/types/site-plan';

// ============================================================================
// Test Fixtures
// ============================================================================

const TEST_OUTPUT_DIR = join(__dirname, '__test-output-plan__');

function createTestRouteInventory(): RouteInventory {
  return {
    schemaVersion: 1,
    projectRoot: '/test/project',
    routes: [
      {
        path: '/',
        name: 'Home',
        type: 'landing',
        source: 'filesystem',
        filePath: 'app/page.tsx',
        isDynamic: false,
      },
      {
        path: '/about',
        name: 'About',
        type: 'content',
        source: 'filesystem',
        filePath: 'app/about/page.tsx',
        isDynamic: false,
      },
      {
        path: '/services',
        name: 'Services',
        type: 'listing',
        source: 'filesystem',
        filePath: 'app/services/page.tsx',
        isDynamic: false,
      },
      {
        path: '/blog/[slug]',
        name: 'Blog Post',
        type: 'detail',
        source: 'filesystem',
        filePath: 'app/blog/[slug]/page.tsx',
        isDynamic: true,
        params: ['slug'],
      },
    ],
    generatedAt: new Date().toISOString(),
    sources: ['filesystem'],
  };
}

function createTestCurrentSitemap(): Sitemap {
  return {
    schemaVersion: 1,
    type: 'current',
    pages: [
      {
        path: '/',
        title: 'Home',
        parentPath: null,
        order: 0,
        inMainNav: true,
        inFooter: true,
        type: 'landing',
        priority: 1.0,
      },
      {
        path: '/about',
        title: 'About Us',
        parentPath: null,
        order: 1,
        inMainNav: true,
        inFooter: true,
        type: 'content',
        priority: 0.8,
      },
    ],
    generatedAt: new Date().toISOString(),
  };
}

function createTestProposedSitemap(): Sitemap {
  return {
    schemaVersion: 1,
    type: 'proposed',
    pages: [
      {
        path: '/',
        title: 'Home',
        parentPath: null,
        order: 0,
        inMainNav: true,
        inFooter: true,
        type: 'landing',
        priority: 1.0,
      },
      {
        path: '/about',
        title: 'About', // Changed title
        parentPath: null,
        order: 1,
        inMainNav: true,
        inFooter: true,
        type: 'content',
        priority: 0.8,
      },
      {
        path: '/services',
        title: 'Services', // New page
        parentPath: null,
        order: 2,
        inMainNav: true,
        inFooter: false,
        type: 'listing',
        priority: 0.8,
      },
    ],
    generatedAt: new Date().toISOString(),
    rationale: 'Added services page for better organization',
  };
}

function createTestPageSpec(path: string, title: string): PageSpec {
  const basePath = path.replace(/\//g, '-').replace(/^-/, '') || 'home';

  return {
    path,
    title,
    purpose: `Purpose for ${title}`,
    type: 'landing',
    sections: [
      createContentBlock(`${basePath}-hero`, 'hero', 0, { contentGuidelines: 'Hero section' }),
      createContentBlock(`${basePath}-features`, 'features', 1, { contentGuidelines: 'Features section' }),
    ],
    primaryCTA: createCTASpec(`${basePath}-cta`, 'Get Started', '/contact', 'primary'),
    seo: {
      titleTemplate: `${title} | Test Site`,
      description: `Description for ${title}`,
    },
  };
}

function createTestAssetSpec(id: string, priority: 'critical' | 'high' | 'medium' | 'low'): AssetSpec {
  return {
    id,
    type: 'image',
    name: `Test Asset ${id}`,
    description: `Description for ${id}`,
    altText: `Alt text for ${id}`,
    usedOnPages: ['/'],
    priority,
    modelHint: 'gemini-imagen',
    generationPrompt: `Generate an image for ${id}`,
  };
}

function createTestInput(): PlanAssemblyInput {
  return {
    routeInventory: createTestRouteInventory(),
    currentSitemap: createTestCurrentSitemap(),
    proposedSitemap: createTestProposedSitemap(),
    pageSpecs: [
      createTestPageSpec('/', 'Home'),
      createTestPageSpec('/about', 'About'),
      createTestPageSpec('/services', 'Services'),
    ],
    assetSpecs: [
      createTestAssetSpec('hero-image', 'critical'),
      createTestAssetSpec('feature-image-1', 'high'),
      createTestAssetSpec('feature-image-2', 'medium'),
    ],
  };
}

// ============================================================================
// Test Setup/Teardown
// ============================================================================

beforeEach(async () => {
  // Mock Date.now for deterministic timestamps
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2025-01-08T12:00:00.000Z'));
});

afterEach(async () => {
  vi.useRealTimers();
  // Clean up test output directory
  try {
    await rm(TEST_OUTPUT_DIR, { recursive: true, force: true });
  } catch {
    // Directory may not exist
  }
});

// ============================================================================
// assemblePlan Tests
// ============================================================================

describe('assemblePlan', () => {
  it('should assemble a valid plan from input', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    expect(plan.schemaVersion).toBe(1);
    expect(plan.id).toMatch(/^plan-/);
    expect(plan.title).toBe('Site Improvement Plan');
    expect(plan.geminiPolicy).toBe('prompts-only');
    expect(plan.routeInventory).toEqual(input.routeInventory);
    expect(plan.currentSitemap).toEqual(input.currentSitemap);
    expect(plan.proposedSitemap).toEqual(input.proposedSitemap);
  });

  it('should use custom title from config', () => {
    const input = createTestInput();
    const plan = assemblePlan(input, { title: 'Custom Plan Title' });

    expect(plan.title).toBe('Custom Plan Title');
  });

  it('should use custom description from config', () => {
    const input = createTestInput();
    const plan = assemblePlan(input, { description: 'Custom description' });

    expect(plan.description).toBe('Custom description');
  });

  it('should use provided rationale', () => {
    const input = createTestInput();
    input.rationale = 'Custom rationale for the plan';
    const plan = assemblePlan(input);

    expect(plan.rationale).toBe('Custom rationale for the plan');
  });

  it('should generate default rationale when not provided', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    expect(plan.rationale).toBeDefined();
    expect(plan.rationale).toContain('proposes updates');
  });

  it('should sort page specs by path for deterministic output', () => {
    const input = createTestInput();
    // Shuffle page specs
    input.pageSpecs = [
      createTestPageSpec('/services', 'Services'),
      createTestPageSpec('/', 'Home'),
      createTestPageSpec('/about', 'About'),
    ];

    const plan = assemblePlan(input);

    expect(plan.pageSpecs[0].path).toBe('/');
    expect(plan.pageSpecs[1].path).toBe('/about');
    expect(plan.pageSpecs[2].path).toBe('/services');
  });

  it('should sort asset specs by priority then ID', () => {
    const input = createTestInput();
    input.assetSpecs = [
      createTestAssetSpec('z-asset', 'low'),
      createTestAssetSpec('a-asset', 'critical'),
      createTestAssetSpec('m-asset', 'high'),
      createTestAssetSpec('b-asset', 'critical'),
    ];

    const plan = assemblePlan(input);

    // Critical first, then high, then by ID within priority
    expect(plan.assetSpecs[0].id).toBe('a-asset');
    expect(plan.assetSpecs[1].id).toBe('b-asset');
    expect(plan.assetSpecs[2].id).toBe('m-asset');
    expect(plan.assetSpecs[3].id).toBe('z-asset');
  });

  it('should set createdAt and updatedAt timestamps', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    expect(plan.createdAt).toBe('2025-01-08T12:00:00.000Z');
    expect(plan.updatedAt).toBe('2025-01-08T12:00:00.000Z');
  });

  it('should generate deterministic plan ID', () => {
    const input = createTestInput();
    const plan1 = assemblePlan(input);
    const plan2 = assemblePlan(input);

    // Same input at same time = same ID
    expect(plan1.id).toBe(plan2.id);
  });
});

// ============================================================================
// writePlan Tests
// ============================================================================

describe('writePlan', () => {
  it('should write JSON and Markdown files', async () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const { jsonPath, markdownPath } = await writePlan(plan, TEST_OUTPUT_DIR);

    expect(jsonPath).toContain('site-improvement-plan.json');
    expect(markdownPath).toContain('site-improvement-plan.md');

    // Verify files exist and have content
    const jsonContent = await readFile(jsonPath, 'utf-8');
    const mdContent = await readFile(markdownPath, 'utf-8');

    expect(jsonContent.length).toBeGreaterThan(0);
    expect(mdContent.length).toBeGreaterThan(0);
  });

  it('should write valid JSON', async () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const { jsonPath } = await writePlan(plan, TEST_OUTPUT_DIR);
    const jsonContent = await readFile(jsonPath, 'utf-8');
    const parsed = JSON.parse(jsonContent);

    expect(parsed.id).toBe(plan.id);
    expect(parsed.geminiPolicy).toBe('prompts-only');
  });

  it('should write Markdown with sections', async () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const { markdownPath } = await writePlan(plan, TEST_OUTPUT_DIR);
    const mdContent = await readFile(markdownPath, 'utf-8');

    expect(mdContent).toContain('# Site Improvement Plan');
    expect(mdContent).toContain('## Executive Summary');
    expect(mdContent).toContain('## Route Inventory');
    expect(mdContent).toContain('## Proposed Sitemap');
    expect(mdContent).toContain('## Page Specifications');
    expect(mdContent).toContain('## Asset Requirements');
    expect(mdContent).toContain('## Policy Notice');
  });

  it('should create output directory if it does not exist', async () => {
    const input = createTestInput();
    const plan = assemblePlan(input);
    const nestedDir = join(TEST_OUTPUT_DIR, 'nested', 'output');

    const { jsonPath } = await writePlan(plan, nestedDir);

    const jsonContent = await readFile(jsonPath, 'utf-8');
    expect(jsonContent.length).toBeGreaterThan(0);
  });

  it('should include prompts in markdown when configured', async () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const { markdownPath } = await writePlan(plan, TEST_OUTPUT_DIR, {
      includePromptsInMarkdown: true,
    });
    const mdContent = await readFile(markdownPath, 'utf-8');

    expect(mdContent).toContain('**Generation Prompt:**');
    expect(mdContent).toContain('```');
  });
});

// ============================================================================
// assembleAndWritePlan Tests
// ============================================================================

describe('assembleAndWritePlan', () => {
  it('should assemble and write plan in one operation', async () => {
    const input = createTestInput();

    const result = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });

    expect(result.plan).toBeDefined();
    expect(result.jsonPath).toContain('site-improvement-plan.json');
    expect(result.markdownPath).toContain('site-improvement-plan.md');
  });

  it('should return statistics', async () => {
    const input = createTestInput();

    const result = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });

    expect(result.stats.routeCount).toBe(4);
    expect(result.stats.currentPageCount).toBe(2);
    expect(result.stats.proposedPageCount).toBe(3);
    expect(result.stats.pageSpecCount).toBe(3);
    expect(result.stats.assetSpecCount).toBe(3);
    expect(result.stats.newPages).toBe(1); // /services is new
    expect(result.stats.removedPages).toBe(0);
    expect(result.stats.changedPages).toBe(1); // /about title changed
  });
});

// ============================================================================
// createPlanAssembler Tests
// ============================================================================

describe('createPlanAssembler', () => {
  it('should create assembler with cached config', () => {
    const assembler = createPlanAssembler({
      title: 'Cached Title',
      outputDir: TEST_OUTPUT_DIR,
    });

    const config = assembler.getConfig();
    expect(config.title).toBe('Cached Title');
    expect(config.outputDir).toBe(TEST_OUTPUT_DIR);
  });

  it('should use cached config for assemble', () => {
    const assembler = createPlanAssembler({ title: 'Cached Title' });
    const input = createTestInput();

    const plan = assembler.assemble(input);

    expect(plan.title).toBe('Cached Title');
  });

  it('should use cached config for write', async () => {
    const assembler = createPlanAssembler({ outputDir: TEST_OUTPUT_DIR });
    const input = createTestInput();
    const plan = assembler.assemble(input);

    const { jsonPath } = await assembler.write(plan);

    expect(jsonPath).toContain(TEST_OUTPUT_DIR);
  });

  it('should use cached config for assembleAndWrite', async () => {
    const assembler = createPlanAssembler({
      title: 'Cached Title',
      outputDir: TEST_OUTPUT_DIR,
    });
    const input = createTestInput();

    const result = await assembler.assembleAndWrite(input);

    expect(result.plan.title).toBe('Cached Title');
    expect(result.jsonPath).toContain(TEST_OUTPUT_DIR);
  });
});

// ============================================================================
// summarizePlan Tests
// ============================================================================

describe('summarizePlan', () => {
  it('should generate human-readable summary', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const summary = summarizePlan(plan);

    expect(summary).toContain('Plan:');
    expect(summary).toContain('Statistics:');
    expect(summary).toContain('Routes:');
    expect(summary).toContain('Changes:');
    expect(summary).toContain('Gemini Policy: prompts-only');
  });

  it('should include correct counts', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const summary = summarizePlan(plan);

    expect(summary).toContain('Routes: 4');
    expect(summary).toContain('Current Pages: 2');
    expect(summary).toContain('Proposed Pages: 3');
    expect(summary).toContain('Page Specs: 3');
    expect(summary).toContain('Assets: 3');
  });
});

// ============================================================================
// validatePlanCompleteness Tests
// ============================================================================

describe('validatePlanCompleteness', () => {
  it('should return complete for matching specs and pages', () => {
    const input = createTestInput();
    const plan = assemblePlan(input);

    const result = validatePlanCompleteness(plan);

    expect(result.isComplete).toBe(true);
    expect(result.missingPageSpecs).toHaveLength(0);
    expect(result.extraPageSpecs).toHaveLength(0);
  });

  it('should detect missing page specs', () => {
    const input = createTestInput();
    // Remove one page spec
    input.pageSpecs = [
      createTestPageSpec('/', 'Home'),
      createTestPageSpec('/about', 'About'),
      // Missing /services spec
    ];
    const plan = assemblePlan(input);

    const result = validatePlanCompleteness(plan);

    expect(result.isComplete).toBe(false);
    expect(result.missingPageSpecs).toContain('/services');
  });

  it('should detect extra page specs', () => {
    const input = createTestInput();
    // Add extra page spec
    input.pageSpecs.push(createTestPageSpec('/extra', 'Extra Page'));
    const plan = assemblePlan(input);

    const result = validatePlanCompleteness(plan);

    expect(result.isComplete).toBe(false);
    expect(result.extraPageSpecs).toContain('/extra');
  });
});

// ============================================================================
// Edge Cases Tests
// ============================================================================

describe('edge cases', () => {
  it('should handle empty page specs', () => {
    const input = createTestInput();
    input.pageSpecs = [];
    input.proposedSitemap.pages = [];

    const plan = assemblePlan(input);

    expect(plan.pageSpecs).toHaveLength(0);
  });

  it('should handle empty asset specs', () => {
    const input = createTestInput();
    input.assetSpecs = [];

    const plan = assemblePlan(input);

    expect(plan.assetSpecs).toHaveLength(0);
  });

  it('should handle markdown generation with no assets', async () => {
    const input = createTestInput();
    input.assetSpecs = [];
    const plan = assemblePlan(input);

    const { markdownPath } = await writePlan(plan, TEST_OUTPUT_DIR);
    const mdContent = await readFile(markdownPath, 'utf-8');

    expect(mdContent).toContain('*No asset requirements identified.*');
  });

  it('should handle long rationale text', () => {
    const input = createTestInput();
    input.rationale = 'A'.repeat(1000);

    const plan = assemblePlan(input);

    expect(plan.rationale.length).toBe(1000);
  });

  it('should handle special characters in titles', () => {
    const input = createTestInput();
    input.pageSpecs = [
      createTestPageSpec('/', 'Home & Garden'),
      createTestPageSpec('/about', 'About <Us>'),
      createTestPageSpec('/services', 'Services "Test"'),
    ];

    const plan = assemblePlan(input);

    expect(plan.pageSpecs[0].title).toBe('Home & Garden');
    expect(plan.pageSpecs[1].title).toBe('About <Us>');
  });
});

// ============================================================================
// Acceptance Criteria Tests
// ============================================================================

describe('acceptance criteria', () => {
  it('should output qa/site-improvement-plan.json with valid schema', async () => {
    const input = createTestInput();

    const result = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });
    const jsonContent = await readFile(result.jsonPath, 'utf-8');
    const parsed = JSON.parse(jsonContent);

    // Verify required fields
    expect(parsed.schemaVersion).toBeDefined();
    expect(parsed.id).toBeDefined();
    expect(parsed.title).toBeDefined();
    expect(parsed.routeInventory).toBeDefined();
    expect(parsed.currentSitemap).toBeDefined();
    expect(parsed.proposedSitemap).toBeDefined();
    expect(parsed.pageSpecs).toBeDefined();
    expect(parsed.assetSpecs).toBeDefined();
    expect(parsed.geminiPolicy).toBe('prompts-only');
  });

  it('should output qa/site-improvement-plan.md with readable content', async () => {
    const input = createTestInput();

    const result = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });
    const mdContent = await readFile(result.markdownPath, 'utf-8');

    // Verify markdown structure
    expect(mdContent).toMatch(/^# /m); // Has heading
    expect(mdContent).toContain('| '); // Has tables
    expect(mdContent).toContain('*Generated:'); // Has metadata
  });

  it('should reference all routes/pages in proposed sitemap', async () => {
    const input = createTestInput();

    const result = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });
    const validation = validatePlanCompleteness(result.plan);

    expect(validation.isComplete).toBe(true);
  });

  it('should produce deterministic output across runs', async () => {
    const input = createTestInput();

    const result1 = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });
    const json1 = await readFile(result1.jsonPath, 'utf-8');

    // Clean up and run again
    await rm(TEST_OUTPUT_DIR, { recursive: true, force: true });

    const result2 = await assembleAndWritePlan(input, { outputDir: TEST_OUTPUT_DIR });
    const json2 = await readFile(result2.jsonPath, 'utf-8');

    expect(json1).toBe(json2);
  });
});
