/**
 * DesignForge Code-Awareness Types Tests
 */

import { describe, it, expect } from 'vitest';
import {
  SourceLocationSchema,
  ComputedStylesSchema,
  CodeContextSchema,
  TokenMatchSchema,
  TailwindClassMappingSchema,
  TailwindMappingsSchema,
  DriftSeveritySchema,
  DriftCategorySchema,
  TokenSuggestionSchema,
  DriftFindingSchema,
  DriftSummarySchema,
  IssueCodeContextSchema,
} from '../../lib/types/code-awareness';

describe('Code-Awareness Types', () => {
  describe('SourceLocationSchema', () => {
    it('validates a complete source location', () => {
      const result = SourceLocationSchema.parse({
        file: 'src/components/Button.tsx',
        lineStart: 42,
        lineEnd: 55,
        column: 8,
      });

      expect(result.file).toBe('src/components/Button.tsx');
      expect(result.lineStart).toBe(42);
      expect(result.lineEnd).toBe(55);
      expect(result.column).toBe(8);
    });

    it('allows optional fields', () => {
      const result = SourceLocationSchema.parse({
        file: 'src/index.ts',
        lineStart: 1,
      });

      expect(result.lineEnd).toBeUndefined();
      expect(result.column).toBeUndefined();
    });

    it('rejects invalid line numbers', () => {
      expect(() =>
        SourceLocationSchema.parse({
          file: 'src/index.ts',
          lineStart: 0, // Invalid: must be positive
        })
      ).toThrow();
    });
  });

  describe('CodeContextSchema', () => {
    it('validates a complete code context', () => {
      const result = CodeContextSchema.parse({
        componentName: 'Button',
        source: {
          file: 'src/components/Button.tsx',
          lineStart: 42,
        },
        tailwindClasses: ['p-4', 'bg-primary', 'rounded-md'],
        customClasses: ['my-custom-class'],
        computedStyles: {
          padding: '16px',
          'background-color': 'rgb(59, 130, 246)',
        },
        selector: '.btn-primary',
        xpath: '//button[@class="btn-primary"]',
        bounds: { x: 100, y: 200, width: 120, height: 40 },
        isThirdParty: false,
      });

      expect(result.componentName).toBe('Button');
      expect(result.tailwindClasses).toHaveLength(3);
      expect(result.customClasses).toHaveLength(1);
    });

    it('applies defaults for optional arrays', () => {
      const result = CodeContextSchema.parse({});

      expect(result.tailwindClasses).toEqual([]);
      expect(result.customClasses).toEqual([]);
      expect(result.isThirdParty).toBe(false);
    });

    it('can attach to a DetectedIssue without circular imports', () => {
      // This test verifies the schema can be used standalone
      const codeContext = CodeContextSchema.parse({
        componentName: 'Header',
        source: { file: 'src/Header.tsx', lineStart: 10 },
        tailwindClasses: ['flex', 'items-center'],
      });

      // Simulating attachment to an issue
      const issueWithContext = {
        id: 'issue-1',
        codeContext,
      };

      expect(issueWithContext.codeContext.componentName).toBe('Header');
    });
  });

  describe('TailwindClassMappingSchema', () => {
    it('validates a basic mapping', () => {
      const result = TailwindClassMappingSchema.parse({
        className: 'p-4',
        cssProperty: 'padding',
        computedValue: '1rem',
        configValue: '1rem',
        tokenMatch: {
          name: '4',
          category: 'spacing',
          isCustom: false,
        },
      });

      expect(result.className).toBe('p-4');
      expect(result.cssProperty).toBe('padding');
      expect(result.tokenMatch?.category).toBe('spacing');
    });

    it('handles responsive variants', () => {
      const result = TailwindClassMappingSchema.parse({
        className: 'md:p-6',
        cssProperty: 'padding',
        computedValue: '1.5rem',
        isResponsive: true,
        breakpoint: 'md',
      });

      expect(result.isResponsive).toBe(true);
      expect(result.breakpoint).toBe('md');
    });

    it('handles state variants', () => {
      const result = TailwindClassMappingSchema.parse({
        className: 'hover:bg-blue-600',
        cssProperty: 'background-color',
        computedValue: 'rgb(37, 99, 235)',
        isStateVariant: true,
        state: 'hover',
      });

      expect(result.isStateVariant).toBe(true);
      expect(result.state).toBe('hover');
    });

    it('handles dark mode classes', () => {
      const result = TailwindClassMappingSchema.parse({
        className: 'dark:bg-gray-900',
        cssProperty: 'background-color',
        computedValue: 'rgb(17, 24, 39)',
        isDarkMode: true,
      });

      expect(result.isDarkMode).toBe(true);
    });
  });

  describe('TailwindMappingsSchema', () => {
    it('validates element mappings', () => {
      const result = TailwindMappingsSchema.parse({
        selector: '.hero-button',
        mappings: [
          {
            className: 'px-4',
            cssProperty: 'padding-left',
            computedValue: '1rem',
          },
          {
            className: 'py-2',
            cssProperty: 'padding-top',
            computedValue: '0.5rem',
          },
        ],
        unmappedClasses: ['custom-animation'],
      });

      expect(result.mappings).toHaveLength(2);
      expect(result.unmappedClasses).toContain('custom-animation');
    });
  });

  describe('DriftFindingSchema', () => {
    it('validates a drift finding', () => {
      const result = DriftFindingSchema.parse({
        id: 'drift-1',
        category: 'spacing',
        severity: 'warning',
        cssProperty: 'margin-top',
        actualValue: '13px',
        message: 'Non-standard spacing value. Consider using Tailwind spacing scale.',
        suggestions: [
          {
            token: '3',
            value: '12px',
            similarity: 0.92,
            tailwindClass: 'mt-3',
          },
          {
            token: '3.5',
            value: '14px',
            similarity: 0.93,
            tailwindClass: 'mt-3.5',
          },
        ],
        selector: '.card-title',
        bounds: { x: 50, y: 100, width: 200, height: 30 },
      });

      expect(result.category).toBe('spacing');
      expect(result.severity).toBe('warning');
      expect(result.suggestions).toHaveLength(2);
    });

    it('validates all drift categories', () => {
      const categories = [
        'color',
        'spacing',
        'typography',
        'radius',
        'shadow',
        'opacity',
        'sizing',
        'z-index',
        'animation',
        'other',
      ];

      for (const category of categories) {
        expect(() =>
          DriftCategorySchema.parse(category)
        ).not.toThrow();
      }
    });

    it('validates all severity levels', () => {
      const severities = ['info', 'warning', 'error'];

      for (const severity of severities) {
        expect(() =>
          DriftSeveritySchema.parse(severity)
        ).not.toThrow();
      }
    });
  });

  describe('DriftSummarySchema', () => {
    it('validates a complete drift summary', () => {
      const result = DriftSummarySchema.parse({
        url: 'https://example.com/',
        breakpoint: 'desktop',
        totalFindings: 5,
        bySeverity: {
          info: 2,
          warning: 2,
          error: 1,
        },
        byCategory: {
          spacing: 3,
          color: 2,
        },
        findings: [
          {
            id: 'drift-1',
            category: 'spacing',
            severity: 'warning',
            cssProperty: 'padding',
            actualValue: '13px',
            message: 'Non-standard spacing',
            selector: '.card',
          },
        ],
        analyzedAt: '2024-01-15T10:30:00.000Z',
      });

      expect(result.totalFindings).toBe(5);
      expect(result.bySeverity.warning).toBe(2);
    });
  });

  describe('IssueCodeContextSchema', () => {
    it('validates issue code context extension', () => {
      const result = IssueCodeContextSchema.parse({
        primary: {
          componentName: 'Button',
          source: { file: 'src/Button.tsx', lineStart: 10 },
          tailwindClasses: ['px-4', 'py-2'],
        },
        related: [
          {
            componentName: 'Card',
            source: { file: 'src/Card.tsx', lineStart: 5 },
          },
        ],
        tailwindMappings: {
          selector: '.btn',
          mappings: [
            {
              className: 'px-4',
              cssProperty: 'padding-left',
              computedValue: '1rem',
            },
          ],
        },
        driftFindings: [
          {
            id: 'drift-1',
            category: 'color',
            severity: 'info',
            cssProperty: 'color',
            actualValue: '#334155',
            message: 'Hardcoded color',
            selector: '.btn',
          },
        ],
      });

      expect(result.primary?.componentName).toBe('Button');
      expect(result.related).toHaveLength(1);
      expect(result.driftFindings).toHaveLength(1);
    });

    it('allows empty context', () => {
      const result = IssueCodeContextSchema.parse({});

      expect(result.primary).toBeUndefined();
      expect(result.related).toEqual([]);
      expect(result.driftFindings).toEqual([]);
    });
  });

  describe('TokenMatchSchema', () => {
    it('validates all token categories', () => {
      const categories = [
        'color',
        'spacing',
        'typography',
        'border',
        'shadow',
        'radius',
        'opacity',
        'animation',
        'other',
      ];

      for (const category of categories) {
        const result = TokenMatchSchema.parse({
          name: 'test',
          category,
        });
        expect(result.category).toBe(category);
      }
    });

    it('handles custom tokens', () => {
      const result = TokenMatchSchema.parse({
        name: 'brand-blue',
        category: 'color',
        isCustom: true,
        configPath: 'theme.extend.colors.brand',
      });

      expect(result.isCustom).toBe(true);
      expect(result.configPath).toBe('theme.extend.colors.brand');
    });
  });

  describe('TokenSuggestionSchema', () => {
    it('validates token suggestions', () => {
      const result = TokenSuggestionSchema.parse({
        token: 'blue-500',
        value: '#3b82f6',
        similarity: 0.95,
        tailwindClass: 'bg-blue-500',
      });

      expect(result.token).toBe('blue-500');
      expect(result.similarity).toBe(0.95);
    });

    it('validates similarity bounds', () => {
      expect(() =>
        TokenSuggestionSchema.parse({
          token: 'test',
          value: '#000',
          similarity: 1.5, // Invalid: > 1
        })
      ).toThrow();

      expect(() =>
        TokenSuggestionSchema.parse({
          token: 'test',
          value: '#000',
          similarity: -0.1, // Invalid: < 0
        })
      ).toThrow();
    });
  });
});
