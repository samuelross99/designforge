/**
 * DesignForge Layout Extractor Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Page } from 'playwright';
import {
  extractLayout,
  compareLayoutHashes,
  calculateLayoutDrift,
  createLayoutExtractor,
} from '../../lib/core/layout-extractor';
import type { LayoutArtifact, LayoutElement } from '../../lib/types/capture';

describe('Layout Extractor', () => {
  let mockPage: Page;

  // Helper to create a minimal layout element for tests
  const createTestElement = (
    overrides: Partial<LayoutElement> & Pick<LayoutElement, 'tagName' | 'selector' | 'bounds'>
  ): LayoutElement => ({
    isVisible: true,
    ...overrides,
  });

  beforeEach(() => {
    mockPage = {
      evaluate: vi.fn().mockResolvedValue([]),
    } as unknown as Page;
  });

  describe('extractLayout()', () => {
    it('returns empty layout when no elements found', async () => {
      const result = await extractLayout(mockPage);

      expect(result.elements).toHaveLength(0);
      expect(result.elementCount).toBe(0);
      expect(result.layoutHash).toBeDefined();
    });

    it('extracts landmark elements', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'header',
            role: 'banner',
            id: 'header',
            className: 'site-header',
            text: 'Site Header',
            selector: '#header',
            bounds: { x: 0, y: 0, width: 1280, height: 80 },
          },
          {
            tagName: 'nav',
            role: 'navigation',
            id: null,
            className: 'main-nav',
            text: 'Home About Contact',
            selector: 'nav.main-nav',
            bounds: { x: 0, y: 80, width: 1280, height: 60 },
          },
          {
            tagName: 'main',
            role: 'main',
            id: null,
            className: '',
            text: 'Main content here...',
            selector: 'main:nth-of-type(1)',
            bounds: { x: 0, y: 140, width: 1280, height: 800 },
          },
          {
            tagName: 'footer',
            role: 'contentinfo',
            id: null,
            className: 'site-footer',
            text: 'Copyright 2024',
            selector: 'footer.site-footer',
            bounds: { x: 0, y: 940, width: 1280, height: 100 },
          },
        ]),
      } as unknown as Page;

      const result = await extractLayout(mockPage);

      expect(result.elements).toHaveLength(4);
      expect(result.elementCount).toBe(4);
      expect(result.elements[0].tagName).toBe('header');
      expect(result.elements[0].role).toBe('banner');
    });

    it('sorts elements by position (top to bottom, left to right)', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'div',
            role: null,
            id: 'bottom-right',
            className: '',
            text: '',
            selector: '#bottom-right',
            bounds: { x: 500, y: 500, width: 100, height: 100 },
          },
          {
            tagName: 'div',
            role: null,
            id: 'top-left',
            className: '',
            text: '',
            selector: '#top-left',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          },
          {
            tagName: 'div',
            role: null,
            id: 'top-right',
            className: '',
            text: '',
            selector: '#top-right',
            bounds: { x: 500, y: 0, width: 100, height: 100 },
          },
        ]),
      } as unknown as Page;

      const result = await extractLayout(mockPage);

      expect(result.elements[0].selector).toBe('#top-left');
      expect(result.elements[1].selector).toBe('#top-right');
      expect(result.elements[2].selector).toBe('#bottom-right');
    });

    it('rounds coordinates to specified precision', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'div',
            role: null,
            id: 'test',
            className: '',
            text: '',
            selector: '#test',
            bounds: { x: 10.4, y: 20.6, width: 100.3, height: 50.8 },
          },
        ]),
      } as unknown as Page;

      const result = await extractLayout(mockPage);

      // Default precision is 1, so values should round to nearest integer
      expect(result.elements[0].bounds.x).toBe(10);
      expect(result.elements[0].bounds.y).toBe(21);
      expect(result.elements[0].bounds.width).toBe(100);
      expect(result.elements[0].bounds.height).toBe(51);
    });

    it('generates deterministic hash for same elements', async () => {
      const elements = [
        {
          tagName: 'header',
          role: null,
          id: 'header',
          className: '',
          text: '',
          selector: '#header',
          bounds: { x: 0, y: 0, width: 100, height: 50 },
        },
      ];

      mockPage = {
        evaluate: vi.fn().mockResolvedValue(elements),
      } as unknown as Page;

      const result1 = await extractLayout(mockPage);
      const result2 = await extractLayout(mockPage);

      expect(result1.layoutHash).toBe(result2.layoutHash);
    });

    it('generates different hash for different layouts', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'header',
            role: null,
            id: 'header',
            className: '',
            text: '',
            selector: '#header',
            bounds: { x: 0, y: 0, width: 100, height: 50 },
          },
        ]),
      } as unknown as Page;

      const result1 = await extractLayout(mockPage);

      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'header',
            role: null,
            id: 'header',
            className: '',
            text: '',
            selector: '#header',
            bounds: { x: 0, y: 0, width: 200, height: 50 }, // Different width
          },
        ]),
      } as unknown as Page;

      const result2 = await extractLayout(mockPage);

      expect(result1.layoutHash).not.toBe(result2.layoutHash);
    });

    it('extracts headings when enabled', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'h1',
            role: null,
            id: null,
            className: '',
            text: 'Page Title',
            selector: 'h1:nth-of-type(1)',
            bounds: { x: 0, y: 0, width: 500, height: 40 },
          },
          {
            tagName: 'h2',
            role: null,
            id: null,
            className: '',
            text: 'Section Title',
            selector: 'h2:nth-of-type(1)',
            bounds: { x: 0, y: 100, width: 400, height: 30 },
          },
        ]),
      } as unknown as Page;

      const result = await extractLayout(mockPage, { includeHeadings: true });

      expect(result.elements).toHaveLength(2);
      expect(result.elements[0].tagName).toBe('h1');
      expect(result.elements[0].text).toBe('Page Title');
    });

    it('includes custom selectors', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([
          {
            tagName: 'div',
            role: null,
            id: null,
            className: 'custom-component',
            text: 'Custom',
            selector: 'div.custom-component',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          },
        ]),
      } as unknown as Page;

      const result = await extractLayout(mockPage, {
        customSelectors: ['.custom-component'],
      });

      expect(result.elements).toHaveLength(1);
      expect(result.elements[0].selector).toBe('div.custom-component');
    });

    it('handles invalid selectors gracefully', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([]),
      } as unknown as Page;

      // This should not throw
      const result = await extractLayout(mockPage, {
        customSelectors: ['[invalid[selector'],
      });

      expect(result.elements).toHaveLength(0);
    });
  });

  describe('compareLayoutHashes()', () => {
    it('returns true for identical hashes', () => {
      const hash = 'abc123def456';
      expect(compareLayoutHashes(hash, hash)).toBe(true);
    });

    it('returns false for different hashes', () => {
      expect(compareLayoutHashes('abc123', 'def456')).toBe(false);
    });
  });

  describe('calculateLayoutDrift()', () => {
    it('returns zero drift for identical layouts', () => {
      const layout: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#test',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
        ],
        elementCount: 1,
        layoutHash: 'abc123',
      };

      const result = calculateLayoutDrift(layout, layout);

      expect(result.driftScore).toBe(0);
      expect(result.addedElements).toBe(0);
      expect(result.removedElements).toBe(0);
      expect(result.movedElements).toBe(0);
    });

    it('detects added elements', () => {
      const baseline: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
        ],
        elementCount: 1,
        layoutHash: 'hash1',
      };

      const current: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#b',
            bounds: { x: 0, y: 100, width: 100, height: 100 },
          }),
        ],
        elementCount: 2,
        layoutHash: 'hash2',
      };

      const result = calculateLayoutDrift(baseline, current);

      expect(result.addedElements).toBe(1);
      expect(result.removedElements).toBe(0);
      expect(result.driftScore).toBeGreaterThan(0);
    });

    it('detects removed elements', () => {
      const baseline: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#b',
            bounds: { x: 0, y: 100, width: 100, height: 100 },
          }),
        ],
        elementCount: 2,
        layoutHash: 'hash1',
      };

      const current: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
        ],
        elementCount: 1,
        layoutHash: 'hash2',
      };

      const result = calculateLayoutDrift(baseline, current);

      expect(result.removedElements).toBe(1);
      expect(result.addedElements).toBe(0);
      expect(result.driftScore).toBeGreaterThan(0);
    });

    it('detects moved elements', () => {
      const baseline: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
        ],
        elementCount: 1,
        layoutHash: 'hash1',
      };

      const current: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 50, y: 50, width: 100, height: 100 },
          }), // Moved
        ],
        elementCount: 1,
        layoutHash: 'hash2',
      };

      const result = calculateLayoutDrift(baseline, current);

      expect(result.movedElements).toBe(1);
      expect(result.addedElements).toBe(0);
      expect(result.removedElements).toBe(0);
      expect(result.driftScore).toBeGreaterThan(0);
    });

    it('ignores small position changes (within threshold)', () => {
      const baseline: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
        ],
        elementCount: 1,
        layoutHash: 'hash1',
      };

      const current: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 2, y: 2, width: 102, height: 98 },
          }), // Small changes
        ],
        elementCount: 1,
        layoutHash: 'hash2',
      };

      const result = calculateLayoutDrift(baseline, current);

      expect(result.movedElements).toBe(0); // Within 5px threshold
    });

    it('handles empty layouts', () => {
      const empty: LayoutArtifact = {
        elements: [],
        elementCount: 0,
        layoutHash: 'empty',
      };

      const result = calculateLayoutDrift(empty, empty);

      expect(result.driftScore).toBe(0);
    });

    it('calculates drift score proportionally', () => {
      const baseline: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#b',
            bounds: { x: 0, y: 100, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#c',
            bounds: { x: 0, y: 200, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#d',
            bounds: { x: 0, y: 300, width: 100, height: 100 },
          }),
        ],
        elementCount: 4,
        layoutHash: 'hash1',
      };

      const current: LayoutArtifact = {
        elements: [
          createTestElement({
            tagName: 'div',
            selector: '#a',
            bounds: { x: 0, y: 0, width: 100, height: 100 },
          }),
          createTestElement({
            tagName: 'div',
            selector: '#b',
            bounds: { x: 0, y: 100, width: 100, height: 100 },
          }),
          // #c and #d removed
        ],
        elementCount: 2,
        layoutHash: 'hash2',
      };

      const result = calculateLayoutDrift(baseline, current);

      // 2 removed out of 4 = 0.5 drift
      expect(result.driftScore).toBe(0.5);
    });
  });

  describe('createLayoutExtractor()', () => {
    it('creates extractor with default options', () => {
      const extractor = createLayoutExtractor();
      expect(extractor.options.includeLandmarks).toBe(true);
      expect(extractor.options.includeHeadings).toBe(true);
    });

    it('creates extractor with custom options', () => {
      const extractor = createLayoutExtractor({
        includeLandmarks: false,
        includeImages: false,
      });
      expect(extractor.options.includeLandmarks).toBe(false);
      expect(extractor.options.includeImages).toBe(false);
      expect(extractor.options.includeHeadings).toBe(true); // Default
    });

    it('extract method uses configured options', async () => {
      mockPage = {
        evaluate: vi.fn().mockResolvedValue([]),
      } as unknown as Page;

      const extractor = createLayoutExtractor({ coordinatePrecision: 5 });
      await extractor.extract(mockPage);

      expect(mockPage.evaluate).toHaveBeenCalled();
    });
  });
});
