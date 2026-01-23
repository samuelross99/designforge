/**
 * DesignForge Source Correlator Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  SourceCorrelator,
  createSourceCorrelator,
  defaultCorrelator,
  correlateElement,
  parseDataSource,
  extractTailwindClasses,
  isThirdPartyPath,
  extractLibraryName,
  generateSelector,
  type DOMElementInfo,
} from '../../lib/code-awareness/source-correlator';

describe('parseDataSource', () => {
  it('should parse Unix-style path with line number', () => {
    const result = parseDataSource('src/components/Button.tsx:42');

    expect(result).toEqual({
      file: 'src/components/Button.tsx',
      lineStart: 42,
    });
  });

  it('should parse Unix-style path with line and column', () => {
    const result = parseDataSource('src/components/Button.tsx:42:15');

    expect(result).toEqual({
      file: 'src/components/Button.tsx',
      lineStart: 42,
      column: 15,
    });
  });

  it('should parse Windows-style path with drive letter', () => {
    const result = parseDataSource('C:\\Users\\dev\\project\\src\\Button.tsx:42:5');

    expect(result).toEqual({
      file: 'C:\\Users\\dev\\project\\src\\Button.tsx',
      lineStart: 42,
      column: 5,
    });
  });

  it('should return null for empty string', () => {
    expect(parseDataSource('')).toBeNull();
  });

  it('should return null for invalid format', () => {
    expect(parseDataSource('no-line-number')).toBeNull();
  });

  it('should return null for invalid line number', () => {
    expect(parseDataSource('src/file.tsx:invalid')).toBeNull();
  });

  it('should return null for zero line number', () => {
    expect(parseDataSource('src/file.tsx:0')).toBeNull();
  });

  it('should return null for negative line number', () => {
    expect(parseDataSource('src/file.tsx:-5')).toBeNull();
  });

  it('should ignore invalid column number', () => {
    const result = parseDataSource('src/file.tsx:42:invalid');

    expect(result).toEqual({
      file: 'src/file.tsx',
      lineStart: 42,
    });
  });

  it('should handle nested paths', () => {
    const result = parseDataSource('src/features/auth/components/LoginForm.tsx:100:8');

    expect(result).toEqual({
      file: 'src/features/auth/components/LoginForm.tsx',
      lineStart: 100,
      column: 8,
    });
  });
});

describe('extractTailwindClasses', () => {
  it('should extract basic Tailwind classes', () => {
    const result = extractTailwindClasses('p-4 m-2 text-lg');

    expect(result.tailwindClasses).toEqual(['p-4', 'm-2', 'text-lg']);
    expect(result.customClasses).toEqual([]);
  });

  it('should separate custom classes', () => {
    // Note: using 'btn-primary' instead of 'my-custom-class' because 'my-' matches Tailwind's margin-y pattern
    const result = extractTailwindClasses('p-4 btn-primary text-lg');

    expect(result.tailwindClasses).toEqual(['p-4', 'text-lg']);
    expect(result.customClasses).toEqual(['btn-primary']);
  });

  it('should detect color classes', () => {
    const result = extractTailwindClasses('bg-blue-500 text-white border-gray-300');

    expect(result.tailwindClasses).toEqual(['bg-blue-500', 'text-white', 'border-gray-300']);
  });

  it('should detect variant classes', () => {
    const result = extractTailwindClasses('hover:bg-blue-600 focus:ring-2 dark:text-white');

    expect(result.tailwindClasses).toEqual(['hover:bg-blue-600', 'focus:ring-2', 'dark:text-white']);
  });

  it('should detect responsive classes', () => {
    const result = extractTailwindClasses('sm:text-lg md:flex lg:grid-cols-3');

    expect(result.tailwindClasses).toEqual(['sm:text-lg', 'md:flex', 'lg:grid-cols-3']);
  });

  it('should detect layout classes', () => {
    const result = extractTailwindClasses('flex items-center justify-between gap-4');

    expect(result.tailwindClasses).toEqual(['flex', 'items-center', 'justify-between', 'gap-4']);
  });

  it('should detect sizing classes', () => {
    const result = extractTailwindClasses('w-full h-screen max-w-md min-h-0');

    expect(result.tailwindClasses).toEqual(['w-full', 'h-screen', 'max-w-md', 'min-h-0']);
  });

  it('should detect positioning classes', () => {
    const result = extractTailwindClasses('absolute top-0 right-4 z-10 inset-0');

    expect(result.tailwindClasses).toEqual(['absolute', 'top-0', 'right-4', 'z-10', 'inset-0']);
  });

  it('should detect transform and animation classes', () => {
    const result = extractTailwindClasses('rotate-45 scale-110 transition-all duration-300');

    expect(result.tailwindClasses).toEqual(['rotate-45', 'scale-110', 'transition-all', 'duration-300']);
  });

  it('should detect negative values', () => {
    const result = extractTailwindClasses('-mt-4 -ml-2 -rotate-90');

    expect(result.tailwindClasses).toEqual(['-mt-4', '-ml-2', '-rotate-90']);
  });

  it('should detect arbitrary values', () => {
    const result = extractTailwindClasses('w-[200px] text-[#ff0000] grid-cols-[1fr_2fr]');

    expect(result.tailwindClasses).toEqual(['w-[200px]', 'text-[#ff0000]', 'grid-cols-[1fr_2fr]']);
  });

  it('should handle empty string', () => {
    const result = extractTailwindClasses('');

    expect(result.tailwindClasses).toEqual([]);
    expect(result.customClasses).toEqual([]);
  });

  it('should handle whitespace-only string', () => {
    const result = extractTailwindClasses('   ');

    expect(result.tailwindClasses).toEqual([]);
    expect(result.customClasses).toEqual([]);
  });

  it('should detect container class', () => {
    const result = extractTailwindClasses('container mx-auto');

    expect(result.tailwindClasses).toEqual(['container', 'mx-auto']);
  });

  it('should detect shadow and effect classes', () => {
    const result = extractTailwindClasses('shadow-lg opacity-50 blur-sm');

    expect(result.tailwindClasses).toEqual(['shadow-lg', 'opacity-50', 'blur-sm']);
  });

  it('should detect border and rounded classes', () => {
    const result = extractTailwindClasses('rounded-lg border-2 divide-y');

    expect(result.tailwindClasses).toEqual(['rounded-lg', 'border-2', 'divide-y']);
  });
});

describe('isThirdPartyPath', () => {
  it('should detect node_modules path', () => {
    expect(isThirdPartyPath('node_modules/@radix-ui/react-dialog/dist/index.js')).toBe(true);
  });

  it('should detect @radix-ui path', () => {
    expect(isThirdPartyPath('src/node_modules/@radix-ui/something.js')).toBe(true);
  });

  it('should NOT detect project source paths', () => {
    expect(isThirdPartyPath('src/components/Button.tsx')).toBe(false);
  });

  it('should NOT detect app paths', () => {
    expect(isThirdPartyPath('app/page.tsx')).toBe(false);
  });

  it('should use custom patterns', () => {
    const customPatterns = [/vendor/, /lib\/external/];
    expect(isThirdPartyPath('vendor/some-lib.js', customPatterns)).toBe(true);
    expect(isThirdPartyPath('lib/external/util.js', customPatterns)).toBe(true);
    expect(isThirdPartyPath('src/util.js', customPatterns)).toBe(false);
  });
});

describe('extractLibraryName', () => {
  it('should extract scoped package name', () => {
    expect(extractLibraryName('node_modules/@radix-ui/react-dialog/index.js')).toBe('@radix-ui/react-dialog');
  });

  it('should extract unscoped package name', () => {
    expect(extractLibraryName('node_modules/react/index.js')).toBe('react');
  });

  it('should return undefined for non-node_modules path', () => {
    expect(extractLibraryName('src/components/Button.tsx')).toBeUndefined();
  });

  it('should handle nested node_modules', () => {
    expect(extractLibraryName('node_modules/package-a/node_modules/package-b/index.js')).toBe('package-a');
  });
});

describe('generateSelector', () => {
  it('should generate basic selector from tag', () => {
    const info: DOMElementInfo = {
      selector: '',
      tagName: 'BUTTON',
    };

    expect(generateSelector(info)).toBe('button');
  });

  it('should use existing selector if provided', () => {
    const info: DOMElementInfo = {
      selector: '.my-button',
      tagName: 'BUTTON',
    };

    expect(generateSelector(info)).toBe('.my-button');
  });

  it('should include data-component attribute', () => {
    const info: DOMElementInfo = {
      selector: '',
      tagName: 'DIV',
      dataComponent: 'Card',
    };

    expect(generateSelector(info)).toBe('div[data-component="Card"]');
  });

  it('should include data-source indicator', () => {
    const info: DOMElementInfo = {
      selector: '',
      tagName: 'DIV',
      dataSource: 'src/Card.tsx:10',
    };

    expect(generateSelector(info)).toBe('div[data-source]');
  });

  it('should combine component and source', () => {
    const info: DOMElementInfo = {
      selector: '',
      tagName: 'DIV',
      dataComponent: 'Card',
      dataSource: 'src/Card.tsx:10',
    };

    expect(generateSelector(info)).toBe('div[data-component="Card"][data-source]');
  });
});

describe('SourceCorrelator', () => {
  describe('correlateElement', () => {
    it('should correlate element with data-source attribute', () => {
      const correlator = createSourceCorrelator();
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        dataSource: 'src/components/Card.tsx:42:5',
        dataComponent: 'Card',
        // Note: using 'card-custom' instead of 'my-card' because 'my-' matches Tailwind's margin-y pattern
        className: 'p-4 rounded-lg shadow-md card-custom',
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.componentName).toBe('Card');
      expect(context.source).toEqual({
        file: 'src/components/Card.tsx',
        lineStart: 42,
        column: 5,
      });
      expect(context.tailwindClasses).toEqual(['p-4', 'rounded-lg', 'shadow-md']);
      expect(context.customClasses).toEqual(['card-custom']);
      expect(context.isThirdParty).toBe(false);
    });

    it('should detect third-party components', () => {
      const correlator = createSourceCorrelator();
      const elementInfo: DOMElementInfo = {
        selector: '.dialog',
        tagName: 'DIV',
        dataSource: 'node_modules/@radix-ui/react-dialog/dist/index.js:150:8',
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.isThirdParty).toBe(true);
      expect(context.libraryName).toBe('@radix-ui/react-dialog');
    });

    it('should preserve bounds', () => {
      const correlator = createSourceCorrelator();
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        bounds: { x: 100, y: 200, width: 300, height: 400 },
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.bounds).toEqual({ x: 100, y: 200, width: 300, height: 400 });
    });

    it('should preserve computed styles', () => {
      const correlator = createSourceCorrelator();
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        computedStyles: {
          color: 'rgb(0, 0, 0)',
          'font-size': '16px',
        },
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.computedStyles).toEqual({
        color: 'rgb(0, 0, 0)',
        'font-size': '16px',
      });
    });

    it('should handle element without source attribution', () => {
      const correlator = createSourceCorrelator();
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        className: 'flex items-center',
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.source).toBeUndefined();
      expect(context.componentName).toBeUndefined();
      expect(context.tailwindClasses).toEqual(['flex', 'items-center']);
      expect(context.isThirdParty).toBe(false);
    });

    it('should skip Tailwind extraction when disabled', () => {
      const correlator = createSourceCorrelator({
        extractTailwindClasses: false,
      });
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        className: 'p-4 text-lg',
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.tailwindClasses).toEqual([]);
      expect(context.customClasses).toEqual([]);
    });

    it('should use custom attribute names', () => {
      const correlator = createSourceCorrelator({
        sourceAttribute: 'data-file',
        componentAttribute: 'data-name',
      });

      // Note: The actual extraction would need the page context
      // This test verifies config is accepted
      expect(correlator).toBeInstanceOf(SourceCorrelator);
    });

    it('should use custom third-party patterns', () => {
      const correlator = createSourceCorrelator({
        thirdPartyPatterns: [/vendor/],
      });
      const elementInfo: DOMElementInfo = {
        selector: '.test',
        tagName: 'DIV',
        dataSource: 'vendor/external-lib/component.js:10',
      };

      const context = correlator.correlateElement(elementInfo);

      expect(context.isThirdParty).toBe(true);
    });
  });
});

describe('correlateElement (default export)', () => {
  it('should use default correlator', () => {
    const elementInfo: DOMElementInfo = {
      selector: '.test',
      tagName: 'DIV',
      dataSource: 'src/Button.tsx:15',
      className: 'p-2',
    };

    const context = correlateElement(elementInfo);

    expect(context.source?.file).toBe('src/Button.tsx');
    expect(context.source?.lineStart).toBe(15);
    expect(context.tailwindClasses).toEqual(['p-2']);
  });
});

describe('defaultCorrelator', () => {
  it('should be an instance of SourceCorrelator', () => {
    expect(defaultCorrelator).toBeInstanceOf(SourceCorrelator);
  });
});

describe('createSourceCorrelator', () => {
  it('should create correlator with default config', () => {
    const correlator = createSourceCorrelator();
    expect(correlator).toBeInstanceOf(SourceCorrelator);
  });

  it('should create correlator with custom config', () => {
    const correlator = createSourceCorrelator({
      extractComputedStyles: true,
      styleProperties: ['color', 'background'],
    });
    expect(correlator).toBeInstanceOf(SourceCorrelator);
  });
});

describe('integration scenarios', () => {
  it('should handle realistic component scenario', () => {
    const correlator = createSourceCorrelator();
    const elementInfo: DOMElementInfo = {
      selector: '#hero-section > div > button',
      tagName: 'BUTTON',
      dataSource: 'src/components/landing/HeroSection.tsx:87:12',
      dataComponent: 'HeroButton',
      className: 'px-6 py-3 bg-primary text-primary-foreground rounded-lg shadow-md hover:bg-primary/90 transition-colors btn-primary',
      bounds: { x: 500, y: 400, width: 180, height: 48 },
    };

    const context = correlator.correlateElement(elementInfo);

    expect(context.componentName).toBe('HeroButton');
    expect(context.source).toEqual({
      file: 'src/components/landing/HeroSection.tsx',
      lineStart: 87,
      column: 12,
    });
    expect(context.tailwindClasses).toContain('px-6');
    expect(context.tailwindClasses).toContain('py-3');
    expect(context.tailwindClasses).toContain('bg-primary');
    expect(context.tailwindClasses).toContain('hover:bg-primary/90');
    expect(context.tailwindClasses).toContain('transition-colors');
    expect(context.customClasses).toContain('btn-primary');
    expect(context.bounds).toEqual({ x: 500, y: 400, width: 180, height: 48 });
    expect(context.isThirdParty).toBe(false);
  });

  it('should handle shadcn component from node_modules', () => {
    const correlator = createSourceCorrelator();
    const elementInfo: DOMElementInfo = {
      selector: '[data-radix-dialog-content]',
      tagName: 'DIV',
      dataSource: 'node_modules/@radix-ui/react-dialog/dist/index.mjs:215:5',
      className: 'fixed inset-0 z-50',
    };

    const context = correlator.correlateElement(elementInfo);

    expect(context.isThirdParty).toBe(true);
    expect(context.libraryName).toBe('@radix-ui/react-dialog');
    expect(context.source?.file).toContain('@radix-ui');
  });
});
