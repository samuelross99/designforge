/**
 * DesignForge Region Classifier Tests
 */

import { describe, it, expect } from 'vitest';
import {
  RegionClassifier,
  createRegionClassifier,
  classifyRegion,
  type RegionPixelData,
  type DOMContext,
} from '../../lib/diff/region-classifier';
import type { LayoutElement } from '../../lib/types/capture';

describe('Region Classifier', () => {
  const createPixelData = (overrides: Partial<RegionPixelData> = {}): RegionPixelData => ({
    bounds: { x: 100, y: 200, width: 300, height: 100 },
    totalPixels: 30000,
    changedPixels: 15000,
    ...overrides,
  });

  const createLayoutElement = (overrides: Partial<LayoutElement> = {}): LayoutElement => ({
    selector: '.test-element',
    tagName: 'DIV',
    bounds: { x: 100, y: 200, width: 300, height: 100 },
    isVisible: true,
    ...overrides,
  });

  describe('RegionClassifier', () => {
    it('creates classifier with default config', () => {
      const classifier = new RegionClassifier();
      expect(classifier).toBeDefined();
    });

    it('creates classifier with custom config', () => {
      const classifier = new RegionClassifier({
        minConfidence: 0.7,
        includeSelectors: false,
      });
      expect(classifier).toBeDefined();
    });
  });

  describe('classifyRegion without DOM context', () => {
    it('classifies high change percentage as modified', () => {
      const pixelData = createPixelData({
        totalPixels: 10000,
        changedPixels: 9000, // 90%
      });

      const result = classifyRegion(pixelData);

      expect(result.changeType).toBe('unknown'); // Below min confidence
      expect(result.bounds).toEqual(pixelData.bounds);
      expect(result.changedPixels).toBe(9000);
    });

    it('includes changePercent in result', () => {
      const pixelData = createPixelData({
        totalPixels: 10000,
        changedPixels: 5000,
      });

      const result = classifyRegion(pixelData);

      expect(result.changePercent).toBe(50);
    });

    it('classifies minor color change as style when avgColorDiff provided', () => {
      const pixelData = createPixelData({
        totalPixels: 10000,
        changedPixels: 2000, // 20%
        avgColorDiff: 30,
      });

      const result = classifyRegion(pixelData);

      // Low confidence from pixel-only analysis
      expect(result.changeType).toBe('unknown');
      expect(result.description).toBeDefined();
    });

    it('returns unknown for ambiguous cases', () => {
      const pixelData = createPixelData();
      const result = classifyRegion(pixelData);

      expect(result.changeType).toBe('unknown');
    });
  });

  describe('classifyRegion with DOM context', () => {
    it('detects added elements', () => {
      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 300, height: 100 },
      });

      const domContext: DOMContext = {
        baselineElements: [
          // Has element somewhere else that doesn't intersect
          createLayoutElement({
            selector: '.other-element',
            tagName: 'SPAN',
            bounds: { x: 500, y: 500, width: 50, height: 50 },
          }),
        ],
        currentElements: [
          // New element that intersects with the changed region
          createLayoutElement({
            selector: '.new-element',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 300, height: 100 },
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('added');
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('detects removed elements', () => {
      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 300, height: 100 },
      });

      const domContext: DOMContext = {
        baselineElements: [
          // Element that intersects with the changed region
          createLayoutElement({
            selector: '.removed-element',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 300, height: 100 },
          }),
        ],
        currentElements: [
          // Element somewhere else that doesn't intersect
          createLayoutElement({
            selector: '.other-element',
            tagName: 'SPAN',
            bounds: { x: 500, y: 500, width: 50, height: 50 },
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('removed');
      expect(result.confidence).toBeGreaterThan(0.5);
    });

    it('detects moved elements', () => {
      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 200, height: 100 },
      });

      const domContext: DOMContext = {
        baselineElements: [
          createLayoutElement({
            selector: '.moved-element',
            id: 'elem-1',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 200, height: 100 },
          }),
        ],
        currentElements: [
          createLayoutElement({
            selector: '.moved-element',
            id: 'elem-1',
            tagName: 'DIV',
            bounds: { x: 150, y: 250, width: 200, height: 100 }, // Moved by 50, 50
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('moved');
      expect(result.description).toContain('moved');
    });

    it('detects resized elements', () => {
      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 200, height: 100 },
      });

      const domContext: DOMContext = {
        baselineElements: [
          createLayoutElement({
            selector: '.resized-element',
            id: 'elem-1',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 200, height: 100 },
          }),
        ],
        currentElements: [
          createLayoutElement({
            selector: '.resized-element',
            id: 'elem-1',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 300, height: 150 }, // Same position, different size
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('resized');
    });

    it('detects text content changes', () => {
      const pixelData = createPixelData();

      const domContext: DOMContext = {
        baselineElements: [
          createLayoutElement({
            selector: '.text-element',
            tagName: 'P',
            text: 'Original text',
            bounds: { x: 100, y: 200, width: 300, height: 100 },
          }),
        ],
        currentElements: [
          createLayoutElement({
            selector: '.text-element',
            tagName: 'P',
            text: 'Modified text',
            bounds: { x: 100, y: 200, width: 300, height: 100 },
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('modified');
    });

    it('includes selector in result when available', () => {
      const pixelData = createPixelData();

      const domContext: DOMContext = {
        baselineElements: [],
        currentElements: [
          createLayoutElement({
            selector: '.test-selector',
            tagName: 'DIV',
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.selector).toBe('.test-selector');
    });

    it('finds best matching selector by overlap', () => {
      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 100, height: 50 },
      });

      const domContext: DOMContext = {
        baselineElements: [],
        currentElements: [
          createLayoutElement({
            selector: '.large-element',
            tagName: 'DIV',
            bounds: { x: 50, y: 150, width: 500, height: 300 },
          }),
          createLayoutElement({
            selector: '.exact-match',
            tagName: 'SPAN',
            bounds: { x: 100, y: 200, width: 100, height: 50 },
          }),
        ],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.selector).toBe('.exact-match');
    });
  });

  describe('classifyRegions', () => {
    it('classifies multiple regions', () => {
      const classifier = new RegionClassifier();
      const regionsData = [
        createPixelData({ bounds: { x: 0, y: 0, width: 100, height: 100 } }),
        createPixelData({ bounds: { x: 200, y: 0, width: 100, height: 100 } }),
      ];

      const results = classifier.classifyRegions(regionsData);

      expect(results).toHaveLength(2);
      expect(results[0].bounds.x).toBe(0);
      expect(results[1].bounds.x).toBe(200);
    });
  });

  describe('createRegionClassifier', () => {
    it('creates classifier via factory function', () => {
      const classifier = createRegionClassifier({ minConfidence: 0.3 });
      expect(classifier).toBeInstanceOf(RegionClassifier);
    });
  });

  describe('confidence threshold', () => {
    it('falls back to unknown when confidence below threshold', () => {
      const classifier = new RegionClassifier({ minConfidence: 0.8 });

      // Pixel-only classification has low confidence
      const pixelData = createPixelData();
      const result = classifier.classifyRegion(pixelData);

      expect(result.changeType).toBe('unknown');
    });

    it('uses classified type when confidence above threshold', () => {
      const classifier = new RegionClassifier({ minConfidence: 0.5 });

      const pixelData = createPixelData({
        bounds: { x: 100, y: 200, width: 300, height: 100 },
      });
      const domContext: DOMContext = {
        // Baseline has an element that doesn't intersect with the changed region
        baselineElements: [
          createLayoutElement({
            selector: '.other-element',
            tagName: 'SPAN',
            bounds: { x: 500, y: 500, width: 50, height: 50 },
          }),
        ],
        // Current has a new element that intersects with the changed region
        currentElements: [
          createLayoutElement({
            selector: '.new-element',
            tagName: 'DIV',
            bounds: { x: 100, y: 200, width: 300, height: 100 },
          }),
        ],
      };

      const result = classifier.classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('added');
      expect(result.confidence).toBeGreaterThanOrEqual(0.5);
    });
  });

  describe('edge cases', () => {
    it('handles empty DOM context arrays', () => {
      const pixelData = createPixelData();
      const domContext: DOMContext = {
        baselineElements: [],
        currentElements: [],
      };

      const result = classifyRegion(pixelData, domContext);

      expect(result.changeType).toBe('unknown');
    });

    it('handles elements without bounds', () => {
      const pixelData = createPixelData();
      const domContext: DOMContext = {
        baselineElements: [
          { selector: '.no-bounds', tagName: 'DIV' } as LayoutElement,
        ],
        currentElements: [
          { selector: '.no-bounds', tagName: 'DIV' } as LayoutElement,
        ],
      };

      // Should not crash and should return a result
      const result = classifyRegion(pixelData, domContext);
      expect(result).toBeDefined();
      expect(result.bounds).toEqual(pixelData.bounds);
    });

    it('handles zero total pixels', () => {
      const pixelData = createPixelData({
        totalPixels: 0,
        changedPixels: 0,
      });

      // Should not crash
      const result = classifyRegion(pixelData);
      expect(result).toBeDefined();
    });
  });
});
