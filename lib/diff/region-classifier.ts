/**
 * DesignForge Region Classifier
 *
 * Classifies changed regions based on diff output and DOM/layout context.
 * Attempts to determine the type of change (text, layout, style, etc.).
 *
 * @module designforge/lib/diff/region-classifier
 */

import type { BoundingBox, ChangedRegion, ChangeType } from '../types/diff';
import type { LayoutElement } from '../types/capture';

/**
 * Pixel data for a region of the diff.
 */
export interface RegionPixelData {
  /** Bounding box of the region */
  bounds: BoundingBox;
  /** Total pixels in the region */
  totalPixels: number;
  /** Number of changed pixels */
  changedPixels: number;
  /** Average color difference (0-255) */
  avgColorDiff?: number;
  /** Dominant change color (if detectable) */
  dominantChangeColor?: [number, number, number];
}

/**
 * DOM context for classification.
 */
export interface DOMContext {
  /** Layout elements from baseline */
  baselineElements?: LayoutElement[];
  /** Layout elements from current */
  currentElements?: LayoutElement[];
  /** Page type for context-aware classification */
  pageType?: string;
}

/**
 * Classification result with confidence.
 */
export interface ClassificationResult {
  /** Classified change type */
  changeType: ChangeType;
  /** Confidence in the classification (0-1) */
  confidence: number;
  /** Reasoning for the classification */
  reason: string;
}

/**
 * Configuration for the classifier.
 */
export interface ClassifierConfig {
  /** Minimum confidence to report a specific type (default: 0.5) */
  minConfidence?: number;
  /** Whether to include element selectors (default: true) */
  includeSelectors?: boolean;
}

/**
 * Find layout elements that intersect with a bounding box.
 */
function findIntersectingElements(
  bounds: BoundingBox,
  elements: LayoutElement[]
): LayoutElement[] {
  return elements.filter((el) => {
    if (!el.bounds) return false;
    const elBounds = el.bounds;

    // Check for intersection
    return !(
      bounds.x + bounds.width < elBounds.x ||
      elBounds.x + elBounds.width < bounds.x ||
      bounds.y + bounds.height < elBounds.y ||
      elBounds.y + elBounds.height < bounds.y
    );
  });
}

/**
 * Calculate IoU (Intersection over Union) between two bounding boxes.
 * IoU is better for finding the "best match" as it considers element size.
 */
function calculateOverlap(a: BoundingBox, b: BoundingBox): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  );
  const intersectionArea = xOverlap * yOverlap;
  const aArea = a.width * a.height;
  const bArea = b.width * b.height;
  const unionArea = aArea + bArea - intersectionArea;
  return unionArea > 0 ? intersectionArea / unionArea : 0;
}

/**
 * Classify a region based on intersecting elements.
 */
function classifyByElements(
  bounds: BoundingBox,
  baselineElements: LayoutElement[],
  currentElements: LayoutElement[]
): ClassificationResult {
  const baselineIntersecting = findIntersectingElements(bounds, baselineElements);
  const currentIntersecting = findIntersectingElements(bounds, currentElements);

  // Check for added elements (only in current)
  const addedElements = currentIntersecting.filter(
    (curr) =>
      !baselineIntersecting.some(
        (base) =>
          base.selector === curr.selector ||
          (base.id && base.id === curr.id)
      )
  );
  if (addedElements.length > 0 && baselineIntersecting.length === 0) {
    return {
      changeType: 'added',
      confidence: 0.7,
      reason: `New element(s) detected: ${addedElements.map((e) => e.tagName).join(', ')}`,
    };
  }

  // Check for removed elements (only in baseline)
  const removedElements = baselineIntersecting.filter(
    (base) =>
      !currentIntersecting.some(
        (curr) =>
          curr.selector === base.selector ||
          (curr.id && curr.id === base.id)
      )
  );
  if (removedElements.length > 0 && currentIntersecting.length === 0) {
    return {
      changeType: 'removed',
      confidence: 0.7,
      reason: `Element(s) removed: ${removedElements.map((e) => e.tagName).join(', ')}`,
    };
  }

  // Check for moved elements
  for (const base of baselineIntersecting) {
    const matchingCurrent = currentIntersecting.find(
      (curr) => curr.selector === base.selector || (curr.id && curr.id === base.id)
    );
    if (matchingCurrent && base.bounds && matchingCurrent.bounds) {
      const xDiff = Math.abs(base.bounds.x - matchingCurrent.bounds.x);
      const yDiff = Math.abs(base.bounds.y - matchingCurrent.bounds.y);
      const sizeSame =
        Math.abs(base.bounds.width - matchingCurrent.bounds.width) < 5 &&
        Math.abs(base.bounds.height - matchingCurrent.bounds.height) < 5;

      if ((xDiff > 5 || yDiff > 5) && sizeSame) {
        return {
          changeType: 'moved',
          confidence: 0.6,
          reason: `Element moved: ${base.tagName} (Δx=${xDiff}, Δy=${yDiff})`,
        };
      }

      if (!sizeSame) {
        return {
          changeType: 'resized',
          confidence: 0.6,
          reason: `Element resized: ${base.tagName}`,
        };
      }
    }
  }

  // Check for text changes
  const textElements = currentIntersecting.filter(
    (el) =>
      el.text ||
      ['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'SPAN', 'A', 'LI', 'TD'].includes(
        el.tagName.toUpperCase()
      )
  );
  if (textElements.length > 0) {
    return {
      changeType: 'modified',
      confidence: 0.5,
      reason: 'Text content may have changed',
    };
  }

  // Check for style changes (buttons, links with same structure)
  const interactiveElements = currentIntersecting.filter((el) =>
    ['BUTTON', 'A', 'INPUT', 'SELECT'].includes(el.tagName.toUpperCase())
  );
  if (interactiveElements.length > 0) {
    return {
      changeType: 'style',
      confidence: 0.4,
      reason: 'Interactive element style may have changed',
    };
  }

  return {
    changeType: 'unknown',
    confidence: 0.3,
    reason: 'Unable to determine change type from DOM context',
  };
}

/**
 * Classify a region based on pixel data only (no DOM context).
 */
function classifyByPixels(data: RegionPixelData): ClassificationResult {
  const changePercent = (data.changedPixels / data.totalPixels) * 100;

  // High change percentage suggests significant modification
  if (changePercent > 80) {
    return {
      changeType: 'modified',
      confidence: 0.4,
      reason: `High change percentage (${changePercent.toFixed(1)}%)`,
    };
  }

  // Medium change percentage
  if (changePercent > 30) {
    return {
      changeType: 'modified',
      confidence: 0.3,
      reason: `Moderate change percentage (${changePercent.toFixed(1)}%)`,
    };
  }

  // Low change could be style (color) change
  if (changePercent < 30 && data.avgColorDiff !== undefined) {
    if (data.avgColorDiff < 50) {
      return {
        changeType: 'style',
        confidence: 0.3,
        reason: 'Minor color variation detected',
      };
    }
  }

  return {
    changeType: 'unknown',
    confidence: 0.2,
    reason: 'Unable to classify from pixel data alone',
  };
}

/**
 * Region Classifier for categorizing visual changes.
 */
export class RegionClassifier {
  private config: Required<ClassifierConfig>;

  constructor(config: ClassifierConfig = {}) {
    this.config = {
      minConfidence: config.minConfidence ?? 0.5,
      includeSelectors: config.includeSelectors ?? true,
    };
  }

  /**
   * Classify a single region.
   */
  classifyRegion(
    pixelData: RegionPixelData,
    domContext?: DOMContext
  ): ChangedRegion {
    let classification: ClassificationResult;

    // Try DOM-based classification first if context available
    if (
      domContext?.baselineElements &&
      domContext?.currentElements &&
      domContext.baselineElements.length > 0 &&
      domContext.currentElements.length > 0
    ) {
      classification = classifyByElements(
        pixelData.bounds,
        domContext.baselineElements,
        domContext.currentElements
      );
    } else {
      // Fall back to pixel-based classification
      classification = classifyByPixels(pixelData);
    }

    // Fall back to unknown if confidence is too low
    const finalChangeType =
      classification.confidence >= this.config.minConfidence
        ? classification.changeType
        : 'unknown';

    const result: ChangedRegion = {
      bounds: pixelData.bounds,
      changeType: finalChangeType,
      confidence: classification.confidence,
      changedPixels: pixelData.changedPixels,
      changePercent: (pixelData.changedPixels / pixelData.totalPixels) * 100,
      description: classification.reason,
    };

    // Add selector if we can identify the element
    if (this.config.includeSelectors && domContext?.currentElements) {
      const intersecting = findIntersectingElements(
        pixelData.bounds,
        domContext.currentElements
      );
      if (intersecting.length > 0) {
        // Find the element with highest overlap
        let bestMatch: LayoutElement | null = null;
        let bestOverlap = 0;
        for (const el of intersecting) {
          if (el.bounds) {
            const overlap = calculateOverlap(pixelData.bounds, el.bounds);
            if (overlap > bestOverlap) {
              bestOverlap = overlap;
              bestMatch = el;
            }
          }
        }
        if (bestMatch) {
          result.selector = bestMatch.selector;
        }
      }
    }

    return result;
  }

  /**
   * Classify multiple regions.
   */
  classifyRegions(
    regionsData: RegionPixelData[],
    domContext?: DOMContext
  ): ChangedRegion[] {
    return regionsData.map((data) => this.classifyRegion(data, domContext));
  }
}

/**
 * Create a region classifier with optional config.
 */
export function createRegionClassifier(config?: ClassifierConfig): RegionClassifier {
  return new RegionClassifier(config);
}

/**
 * Convenience function to classify a single region.
 */
export function classifyRegion(
  pixelData: RegionPixelData,
  domContext?: DOMContext,
  config?: ClassifierConfig
): ChangedRegion {
  const classifier = new RegionClassifier(config);
  return classifier.classifyRegion(pixelData, domContext);
}
