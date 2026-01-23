/**
 * DesignForge Drift Detector Tests
 */

import { describe, it, expect } from 'vitest';
import {
  DriftDetector,
  createDriftDetector,
  defaultDetector,
  detectDrift,
  detectDriftMultiple,
  type ElementAnalysis,
} from '../../lib/code-awareness/drift-detector';

describe('DriftDetector', () => {
  describe('spacing drift', () => {
    it('should detect 13px spacing as drift (not in scale)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '13px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('spacing');
      expect(findings[0].cssProperty).toBe('padding');
      expect(findings[0].actualValue).toBe('13px');
      expect(findings[0].message).toContain('not a standard Tailwind spacing');
      // Should suggest nearest tokens (12px = 3, 14px = 3.5)
      expect(findings[0].suggestions.length).toBeGreaterThan(0);
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^p-/);
    });

    it('should NOT detect 16px spacing (in scale as token 4)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          margin: '16px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect 24px spacing (in scale as token 6)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'margin-top': '24px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should detect 17px margin as drift', () => {
      const element: ElementAnalysis = {
        selector: '.box',
        computedStyles: {
          'margin-bottom': '17px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('spacing');
      expect(findings[0].cssProperty).toBe('margin-bottom');
      expect(findings[0].suggestions[0].tailwindClass).toBe('mb-4'); // 16px is nearest
    });

    it('should detect gap drift', () => {
      const element: ElementAnalysis = {
        selector: '.grid',
        computedStyles: {
          gap: '15px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].cssProperty).toBe('gap');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^gap-/);
    });

    it('should handle rem values', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '1.5rem', // 24px, which is in scale
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should detect rem values outside scale', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '0.8125rem', // 13px, not in scale
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('spacing');
    });
  });

  describe('sizing drift', () => {
    it('should detect arbitrary width', () => {
      const element: ElementAnalysis = {
        selector: '.card',
        computedStyles: {
          width: '137px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('sizing');
      expect(findings[0].cssProperty).toBe('width');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^w-/);
    });

    it('should NOT detect percentage widths', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          width: '50%',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect auto width', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          width: 'auto',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect fit-content', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          width: 'fit-content',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should detect min-height drift', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'min-height': '53px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].cssProperty).toBe('min-height');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^min-h-/);
    });
  });

  describe('font-size drift', () => {
    it('should detect arbitrary font-size', () => {
      const element: ElementAnalysis = {
        selector: '.heading',
        computedStyles: {
          'font-size': '17px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('typography');
      expect(findings[0].cssProperty).toBe('font-size');
      expect(findings[0].message).toContain('not a standard Tailwind font size');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^text-/);
    });

    it('should NOT detect 16px (text-base)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-size': '16px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect 24px (text-2xl)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-size': '24px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should suggest nearest font-size token', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-size': '15px', // Between sm (14) and base (16)
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      // Should suggest either sm (14px) or base (16px)
      const suggestion = findings[0].suggestions[0];
      expect(['text-sm', 'text-base']).toContain(suggestion.tailwindClass);
    });
  });

  describe('font-weight drift', () => {
    it('should detect arbitrary font-weight', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-weight': '450',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('typography');
      expect(findings[0].cssProperty).toBe('font-weight');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^font-/);
    });

    it('should NOT detect 400 (font-normal)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-weight': '400',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect 700 (font-bold)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-weight': '700',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('border-radius drift', () => {
    it('should detect arbitrary border-radius', () => {
      const element: ElementAnalysis = {
        selector: '.button',
        computedStyles: {
          'border-radius': '5px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('radius');
      expect(findings[0].cssProperty).toBe('border-radius');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^rounded/);
    });

    it('should NOT detect 8px (rounded-lg)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'border-radius': '8px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect 4px (rounded/DEFAULT)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'border-radius': '4px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should detect border-top-left-radius drift', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'border-top-left-radius': '7px',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('radius');
    });
  });

  describe('opacity drift', () => {
    it('should detect arbitrary opacity', () => {
      const element: ElementAnalysis = {
        selector: '.overlay',
        computedStyles: {
          opacity: '0.73',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('opacity');
      expect(findings[0].cssProperty).toBe('opacity');
      expect(findings[0].suggestions[0].tailwindClass).toMatch(/^opacity-/);
    });

    it('should NOT detect 0.5 (opacity-50)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          opacity: '0.5',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect 0.75 (opacity-75)', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          opacity: '0.75',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('color drift', () => {
    it('should detect arbitrary hex color', () => {
      const element: ElementAnalysis = {
        selector: '.text',
        computedStyles: {
          color: '#ff5733',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('color');
      expect(findings[0].severity).toBe('warning');
      expect(findings[0].message).toContain('arbitrary color');
    });

    it('should detect rgb color', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'background-color': 'rgb(100, 149, 237)',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('color');
    });

    it('should NOT detect transparent', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'background-color': 'transparent',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect currentColor', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          color: 'currentColor',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect CSS variables', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          color: 'var(--primary)',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should allow configured valid colors', () => {
      const detector = createDriftDetector({
        validColors: ['#ff5733'],
      });

      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          color: '#ff5733',
        },
      };

      const findings = detector.analyzeElement(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('shadow drift', () => {
    it('should detect custom box-shadow', () => {
      const element: ElementAnalysis = {
        selector: '.card',
        computedStyles: {
          'box-shadow': '3px 3px 8px rgba(0,0,0,0.3)',
        },
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].category).toBe('shadow');
      expect(findings[0].suggestions.length).toBeGreaterThan(0);
    });

    it('should NOT detect none', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'box-shadow': 'none',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should NOT detect CSS variables', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'box-shadow': 'var(--shadow-lg)',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('third-party components', () => {
    it('should skip third-party components by default', () => {
      const element: ElementAnalysis = {
        selector: '.radix-dialog',
        computedStyles: {
          padding: '13px',
          'border-radius': '5px',
        },
        isThirdParty: true,
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should include third-party when configured', () => {
      const detector = createDriftDetector({
        skipThirdParty: false,
      });

      const element: ElementAnalysis = {
        selector: '.radix-dialog',
        computedStyles: {
          padding: '13px',
        },
        isThirdParty: true,
      };

      const findings = detector.analyzeElement(element);
      expect(findings).toHaveLength(1);
      expect(findings[0].isThirdParty).toBe(true);
    });
  });

  describe('inline styles', () => {
    it('should flag inline style status', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '13px',
        },
        isInlineStyle: true,
      };

      const findings = detectDrift(element);

      expect(findings).toHaveLength(1);
      expect(findings[0].isInlineStyle).toBe(true);
    });
  });

  describe('custom scales', () => {
    it('should accept custom spacing scale', () => {
      const detector = createDriftDetector({
        spacingScale: { '13': 52 }, // Custom 13 = 52px
      });

      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '52px',
        },
      };

      const findings = detector.analyzeElement(element);
      expect(findings).toHaveLength(0);
    });

    it('should accept custom font-size scale', () => {
      const detector = createDriftDetector({
        fontSizeScale: { '2xs': 10 },
      });

      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-size': '10px',
        },
      };

      const findings = detector.analyzeElement(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('analyzeElements (batch)', () => {
    it('should analyze multiple elements and produce summary', () => {
      const elements: ElementAnalysis[] = [
        {
          selector: '.element1',
          computedStyles: {
            padding: '13px',
          },
        },
        {
          selector: '.element2',
          computedStyles: {
            'font-size': '17px',
          },
        },
        {
          selector: '.element3',
          computedStyles: {
            opacity: '0.73',
          },
        },
      ];

      const summary = detectDriftMultiple(elements, 'https://example.com', 'desktop');

      expect(summary.url).toBe('https://example.com');
      expect(summary.breakpoint).toBe('desktop');
      expect(summary.totalFindings).toBe(3);
      expect(summary.byCategory.spacing).toBe(1);
      expect(summary.byCategory.typography).toBe(1);
      expect(summary.byCategory.opacity).toBe(1);
      expect(summary.findings).toHaveLength(3);
      expect(summary.analyzedAt).toBeDefined();
    });

    it('should track findings by severity', () => {
      const elements: ElementAnalysis[] = [
        {
          selector: '.test1',
          computedStyles: {
            padding: '13px', // warning (close to 12 or 14)
          },
        },
        {
          selector: '.test2',
          computedStyles: {
            color: '#ff5733', // warning (arbitrary color)
          },
        },
      ];

      const summary = detectDriftMultiple(elements, 'https://example.com', 'mobile');

      expect(summary.bySeverity.warning).toBeGreaterThan(0);
    });
  });

  describe('selector and bounds preservation', () => {
    it('should preserve selector in findings', () => {
      const element: ElementAnalysis = {
        selector: '.my-component > .child:first-child',
        computedStyles: {
          padding: '13px',
        },
      };

      const findings = detectDrift(element);

      expect(findings[0].selector).toBe('.my-component > .child:first-child');
    });

    it('should preserve bounds in findings', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '13px',
        },
        bounds: {
          x: 100,
          y: 200,
          width: 300,
          height: 400,
        },
      };

      const findings = detectDrift(element);

      expect(findings[0].bounds).toEqual({
        x: 100,
        y: 200,
        width: 300,
        height: 400,
      });
    });

    it('should preserve code context in findings', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '13px',
        },
        codeContext: {
          componentName: 'MyComponent',
          source: {
            file: 'src/components/MyComponent.tsx',
            lineStart: 42,
          },
          tailwindClasses: ['p-3'],
          customClasses: [],
          isThirdParty: false,
        },
      };

      const findings = detectDrift(element);

      expect(findings[0].codeContext).toBeDefined();
      expect(findings[0].codeContext?.componentName).toBe('MyComponent');
      expect(findings[0].codeContext?.source?.file).toBe('src/components/MyComponent.tsx');
    });
  });

  describe('unique ID generation', () => {
    it('should generate unique IDs for findings', () => {
      const element1: ElementAnalysis = {
        selector: '.test1',
        computedStyles: { padding: '13px' },
      };
      const element2: ElementAnalysis = {
        selector: '.test2',
        computedStyles: { padding: '13px' },
      };

      const findings1 = detectDrift(element1);
      const findings2 = detectDrift(element2);

      expect(findings1[0].id).not.toBe(findings2[0].id);
    });

    it('should generate consistent IDs for same input', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: { padding: '13px' },
      };

      const findings1 = detectDrift(element);
      const findings2 = detectDrift(element);

      expect(findings1[0].id).toBe(findings2[0].id);
    });
  });

  describe('edge cases', () => {
    it('should handle empty computedStyles', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {},
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should handle auto values', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          margin: 'auto',
          padding: 'auto',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should handle inherit values', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          'font-size': 'inherit',
          opacity: 'inherit',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should handle none values', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: 'none',
          'box-shadow': 'none',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });

    it('should handle zero values', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: {
          padding: '0px',
          margin: '0',
          'border-radius': '0px',
        },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(0);
    });
  });

  describe('factory functions', () => {
    it('createDriftDetector creates instance', () => {
      const detector = createDriftDetector();
      expect(detector).toBeInstanceOf(DriftDetector);
    });

    it('defaultDetector is available', () => {
      expect(defaultDetector).toBeInstanceOf(DriftDetector);
    });

    it('detectDrift uses default detector', () => {
      const element: ElementAnalysis = {
        selector: '.test',
        computedStyles: { padding: '13px' },
      };

      const findings = detectDrift(element);
      expect(findings).toHaveLength(1);
    });

    it('detectDriftMultiple uses default detector', () => {
      const elements: ElementAnalysis[] = [
        { selector: '.test', computedStyles: { padding: '13px' } },
      ];

      const summary = detectDriftMultiple(elements, 'https://test.com', 'desktop');
      expect(summary.totalFindings).toBe(1);
    });
  });
});
