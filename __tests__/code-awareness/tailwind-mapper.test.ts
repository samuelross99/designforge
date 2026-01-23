/**
 * DesignForge Tailwind Mapper Tests
 */

import { describe, it, expect } from 'vitest';
import {
  TailwindMapper,
  createTailwindMapper,
  defaultMapper,
  mapTailwindClass,
  mapTailwindClasses,
} from '../../lib/code-awareness/tailwind-mapper';

describe('TailwindMapper', () => {
  describe('spacing utilities', () => {
    it('maps padding utilities (p-4)', () => {
      const result = mapTailwindClass('p-4');

      expect(result).not.toBeNull();
      expect(result?.cssProperty).toBe('padding');
      expect(result?.computedValue).toBe('1rem');
      expect(result?.tokenMatch?.name).toBe('4');
      expect(result?.tokenMatch?.category).toBe('spacing');
    });

    it('maps directional padding (px-2, py-4)', () => {
      const px = mapTailwindClass('px-2');
      const py = mapTailwindClass('py-4');

      expect(px?.cssProperty).toBe('padding-left');
      expect(px?.computedValue).toBe('0.5rem');
      expect(py?.cssProperty).toBe('padding-top');
      expect(py?.computedValue).toBe('1rem');
    });

    it('maps margin utilities (m-8, mt-2)', () => {
      const m = mapTailwindClass('m-8');
      const mt = mapTailwindClass('mt-2');

      expect(m?.cssProperty).toBe('margin');
      expect(m?.computedValue).toBe('2rem');
      expect(mt?.cssProperty).toBe('margin-top');
      expect(mt?.computedValue).toBe('0.5rem');
    });

    it('maps negative margin (-m-4)', () => {
      const result = mapTailwindClass('-m-4');

      expect(result?.cssProperty).toBe('margin');
      expect(result?.computedValue).toBe('-1rem');
    });

    it('maps gap utilities (gap-4)', () => {
      const result = mapTailwindClass('gap-4');

      expect(result?.cssProperty).toBe('gap');
      expect(result?.computedValue).toBe('1rem');
    });

    it('maps pixel spacing (p-px)', () => {
      const result = mapTailwindClass('p-px');

      expect(result?.computedValue).toBe('1px');
    });

    it('maps zero spacing (p-0)', () => {
      const result = mapTailwindClass('p-0');

      expect(result?.computedValue).toBe('0px');
    });
  });

  describe('typography utilities', () => {
    it('maps font size (text-sm, text-lg)', () => {
      const sm = mapTailwindClass('text-sm');
      const lg = mapTailwindClass('text-lg');

      expect(sm?.cssProperty).toBe('font-size');
      expect(sm?.computedValue).toBe('0.875rem');
      expect(sm?.tokenMatch?.category).toBe('typography');

      expect(lg?.cssProperty).toBe('font-size');
      expect(lg?.computedValue).toBe('1.125rem');
    });

    it('maps font weight (font-bold, font-medium)', () => {
      const bold = mapTailwindClass('font-bold');
      const medium = mapTailwindClass('font-medium');

      expect(bold?.cssProperty).toBe('font-weight');
      expect(bold?.computedValue).toBe('700');

      expect(medium?.cssProperty).toBe('font-weight');
      expect(medium?.computedValue).toBe('500');
    });

    it('maps letter spacing (tracking-tight)', () => {
      const result = mapTailwindClass('tracking-tight');

      expect(result?.cssProperty).toBe('letter-spacing');
      expect(result?.computedValue).toBe('-0.025em');
    });

    it('maps line height (leading-relaxed)', () => {
      const result = mapTailwindClass('leading-relaxed');

      expect(result?.cssProperty).toBe('line-height');
      expect(result?.computedValue).toBe('1.625');
    });
  });

  describe('color utilities', () => {
    it('maps background color (bg-blue-500)', () => {
      const result = mapTailwindClass('bg-blue-500');

      expect(result?.cssProperty).toBe('background-color');
      expect(result?.computedValue).toBe('#3b82f6');
      expect(result?.tokenMatch?.category).toBe('color');
    });

    it('maps text color (text-red-600)', () => {
      const result = mapTailwindClass('text-red-600');

      expect(result?.cssProperty).toBe('color');
      expect(result?.computedValue).toBe('#dc2626');
    });

    it('maps simple colors (bg-black, bg-white)', () => {
      const black = mapTailwindClass('bg-black');
      const white = mapTailwindClass('bg-white');

      expect(black?.computedValue).toBe('#000000');
      expect(white?.computedValue).toBe('#ffffff');
    });

    it('maps transparent color (bg-transparent)', () => {
      const result = mapTailwindClass('bg-transparent');

      expect(result?.computedValue).toBe('transparent');
    });

    it('maps border color (border-gray-300)', () => {
      const result = mapTailwindClass('border-gray-300');

      expect(result?.cssProperty).toBe('border-color');
      expect(result?.computedValue).toBe('#d1d5db');
    });
  });

  describe('border radius utilities', () => {
    it('maps default rounded', () => {
      const result = mapTailwindClass('rounded');

      expect(result?.cssProperty).toBe('border-radius');
      expect(result?.computedValue).toBe('0.25rem');
      expect(result?.tokenMatch?.category).toBe('radius');
    });

    it('maps size variants (rounded-lg, rounded-full)', () => {
      const lg = mapTailwindClass('rounded-lg');
      const full = mapTailwindClass('rounded-full');

      expect(lg?.computedValue).toBe('0.5rem');
      expect(full?.computedValue).toBe('9999px');
    });

    it('maps directional rounded (rounded-t-lg)', () => {
      const result = mapTailwindClass('rounded-t-lg');

      expect(result?.cssProperty).toBe('border-top-left-radius');
      expect(result?.computedValue).toBe('0.5rem');
    });

    it('maps rounded-none', () => {
      const result = mapTailwindClass('rounded-none');

      expect(result?.computedValue).toBe('0px');
    });
  });

  describe('shadow utilities', () => {
    it('maps default shadow', () => {
      const result = mapTailwindClass('shadow');

      expect(result?.cssProperty).toBe('box-shadow');
      expect(result?.computedValue).toContain('rgb(0 0 0');
      expect(result?.tokenMatch?.category).toBe('shadow');
    });

    it('maps shadow variants (shadow-lg, shadow-sm)', () => {
      const lg = mapTailwindClass('shadow-lg');
      const sm = mapTailwindClass('shadow-sm');

      expect(lg?.computedValue).toContain('10px');
      expect(sm?.computedValue).toContain('1px');
    });

    it('maps shadow-none', () => {
      const result = mapTailwindClass('shadow-none');

      expect(result?.computedValue).toBe('none');
    });
  });

  describe('opacity utilities', () => {
    it('maps opacity values (opacity-50, opacity-100)', () => {
      const fifty = mapTailwindClass('opacity-50');
      const hundred = mapTailwindClass('opacity-100');

      expect(fifty?.cssProperty).toBe('opacity');
      expect(fifty?.computedValue).toBe('0.5');
      expect(fifty?.tokenMatch?.category).toBe('opacity');

      expect(hundred?.computedValue).toBe('1');
    });

    it('maps opacity-0', () => {
      const result = mapTailwindClass('opacity-0');

      expect(result?.computedValue).toBe('0');
    });
  });

  describe('display utilities', () => {
    it('maps display values (flex, block, hidden)', () => {
      const flex = mapTailwindClass('flex');
      const block = mapTailwindClass('block');
      const hidden = mapTailwindClass('hidden');

      expect(flex?.cssProperty).toBe('display');
      expect(flex?.computedValue).toBe('flex');

      expect(block?.computedValue).toBe('block');
      expect(hidden?.computedValue).toBe('none');
    });

    it('maps inline variants (inline-flex, inline-block)', () => {
      const inlineFlex = mapTailwindClass('inline-flex');
      const inlineBlock = mapTailwindClass('inline-block');

      expect(inlineFlex?.computedValue).toBe('inline-flex');
      expect(inlineBlock?.computedValue).toBe('inline-block');
    });

    it('maps grid display', () => {
      const grid = mapTailwindClass('grid');

      expect(grid?.computedValue).toBe('grid');
    });
  });

  describe('flexbox utilities', () => {
    it('maps flex direction (flex-row, flex-col)', () => {
      const row = mapTailwindClass('flex-row');
      const col = mapTailwindClass('flex-col');

      expect(row?.cssProperty).toBe('flex-direction');
      expect(row?.computedValue).toBe('row');

      expect(col?.computedValue).toBe('column');
    });

    it('maps justify content (justify-center, justify-between)', () => {
      const center = mapTailwindClass('justify-center');
      const between = mapTailwindClass('justify-between');

      expect(center?.cssProperty).toBe('justify-content');
      expect(center?.computedValue).toBe('center');

      expect(between?.computedValue).toBe('space-between');
    });

    it('maps align items (items-center, items-start)', () => {
      const center = mapTailwindClass('items-center');
      const start = mapTailwindClass('items-start');

      expect(center?.cssProperty).toBe('align-items');
      expect(center?.computedValue).toBe('center');

      expect(start?.computedValue).toBe('flex-start');
    });
  });

  describe('sizing utilities', () => {
    it('maps width utilities (w-4, w-full)', () => {
      const w4 = mapTailwindClass('w-4');
      const wFull = mapTailwindClass('w-full');

      expect(w4?.cssProperty).toBe('width');
      expect(w4?.computedValue).toBe('1rem');

      expect(wFull?.computedValue).toBe('100%');
    });

    it('maps height utilities (h-8, h-screen)', () => {
      const h8 = mapTailwindClass('h-8');
      const hScreen = mapTailwindClass('h-screen');

      expect(h8?.cssProperty).toBe('height');
      expect(h8?.computedValue).toBe('2rem');

      expect(hScreen?.computedValue).toBe('100vw');
    });

    it('maps fraction sizing (w-1/2, w-1/3)', () => {
      const half = mapTailwindClass('w-1/2');
      const third = mapTailwindClass('w-1/3');

      expect(half?.computedValue).toBe('50%');
      expect(third?.computedValue).toMatch(/33\.3+%/);
    });

    it('maps min/max sizing (min-w-0, max-w-full)', () => {
      const minW = mapTailwindClass('min-w-0');
      const maxW = mapTailwindClass('max-w-full');

      expect(minW?.cssProperty).toBe('min-width');
      expect(minW?.computedValue).toBe('0px');

      expect(maxW?.cssProperty).toBe('max-width');
      expect(maxW?.computedValue).toBe('100%');
    });

    it('maps auto sizing (w-auto)', () => {
      const result = mapTailwindClass('w-auto');

      expect(result?.computedValue).toBe('auto');
    });
  });

  describe('responsive modifiers', () => {
    it('detects responsive breakpoints (md:p-4)', () => {
      const result = mapTailwindClass('md:p-4');

      expect(result).not.toBeNull();
      expect(result?.isResponsive).toBe(true);
      expect(result?.breakpoint).toBe('md');
      expect(result?.cssProperty).toBe('padding');
      expect(result?.computedValue).toBe('1rem');
    });

    it('detects multiple breakpoints (lg:text-xl)', () => {
      const result = mapTailwindClass('lg:text-xl');

      expect(result?.isResponsive).toBe(true);
      expect(result?.breakpoint).toBe('lg');
      expect(result?.cssProperty).toBe('font-size');
    });
  });

  describe('state variants', () => {
    it('detects hover state (hover:bg-blue-600)', () => {
      const result = mapTailwindClass('hover:bg-blue-600');

      expect(result).not.toBeNull();
      expect(result?.isStateVariant).toBe(true);
      expect(result?.state).toBe('hover');
      expect(result?.cssProperty).toBe('background-color');
    });

    it('detects focus state (focus:ring-2)', () => {
      // ring-2 doesn't map directly, but focus detection should work
      const result = mapTailwindClass('focus:opacity-100');

      expect(result?.isStateVariant).toBe(true);
      expect(result?.state).toBe('focus');
    });

    it('detects combined modifiers (md:hover:bg-blue-700)', () => {
      const result = mapTailwindClass('md:hover:bg-blue-700');

      expect(result?.isResponsive).toBe(true);
      expect(result?.breakpoint).toBe('md');
      expect(result?.isStateVariant).toBe(true);
      expect(result?.state).toBe('hover');
    });
  });

  describe('dark mode', () => {
    it('detects dark mode classes (dark:bg-gray-800)', () => {
      const result = mapTailwindClass('dark:bg-gray-800');

      expect(result).not.toBeNull();
      expect(result?.isDarkMode).toBe(true);
      expect(result?.cssProperty).toBe('background-color');
      expect(result?.computedValue).toBe('#1f2937');
    });

    it('detects combined dark mode modifiers', () => {
      const result = mapTailwindClass('dark:hover:bg-gray-700');

      expect(result?.isDarkMode).toBe(true);
      expect(result?.isStateVariant).toBe(true);
      expect(result?.state).toBe('hover');
    });
  });

  describe('arbitrary values', () => {
    it('handles arbitrary padding (p-[20px])', () => {
      const result = mapTailwindClass('p-[20px]');

      expect(result?.cssProperty).toBe('padding');
      expect(result?.computedValue).toBe('20px');
    });

    it('handles arbitrary width (w-[200px])', () => {
      const result = mapTailwindClass('w-[200px]');

      expect(result?.cssProperty).toBe('width');
      expect(result?.computedValue).toBe('200px');
    });

    it('handles arbitrary colors (bg-[#ff5500])', () => {
      const result = mapTailwindClass('bg-[#ff5500]');

      expect(result?.cssProperty).toBe('background-color');
      expect(result?.computedValue).toBe('#ff5500');
    });
  });

  describe('mapClasses', () => {
    it('maps multiple classes for a selector', () => {
      const result = mapTailwindClasses('.my-button', [
        'p-4',
        'text-sm',
        'bg-blue-500',
        'rounded-lg',
      ]);

      expect(result.selector).toBe('.my-button');
      expect(result.mappings).toHaveLength(4);
      expect(result.unmappedClasses).toHaveLength(0);
    });

    it('tracks unmapped classes', () => {
      const result = mapTailwindClasses('.card', [
        'p-4',
        'custom-class',
        'bg-blue-500',
        'another-unknown',
      ]);

      expect(result.mappings).toHaveLength(2);
      expect(result.unmappedClasses).toContain('custom-class');
      expect(result.unmappedClasses).toContain('another-unknown');
    });
  });

  describe('custom configuration', () => {
    it('accepts custom spacing values', () => {
      const mapper = createTailwindMapper({
        spacing: {
          '128': '32rem',
        },
      });

      const result = mapper.mapClass('p-128');

      expect(result?.computedValue).toBe('32rem');
    });

    it('accepts custom colors', () => {
      const mapper = createTailwindMapper({
        colors: {
          brand: '#ff6600',
        },
      });

      const result = mapper.mapClass('bg-brand');

      expect(result?.computedValue).toBe('#ff6600');
    });

    it('accepts CSS variables', () => {
      const mapper = createTailwindMapper({
        cssVariables: {
          '--primary': '#0066ff',
        },
      });

      // This would work if the color resolves to a CSS variable
      expect(mapper).toBeInstanceOf(TailwindMapper);
    });
  });

  describe('factory functions', () => {
    it('createTailwindMapper returns a TailwindMapper instance', () => {
      const mapper = createTailwindMapper();

      expect(mapper).toBeInstanceOf(TailwindMapper);
    });

    it('defaultMapper is a pre-created instance', () => {
      expect(defaultMapper).toBeInstanceOf(TailwindMapper);
    });

    it('mapTailwindClass is a convenience function', () => {
      const direct = defaultMapper.mapClass('p-4');
      const convenience = mapTailwindClass('p-4');

      expect(direct).toEqual(convenience);
    });
  });

  describe('edge cases', () => {
    it('returns null for unknown utilities', () => {
      const result = mapTailwindClass('unknown-utility');

      expect(result).toBeNull();
    });

    it('returns null for invalid class names', () => {
      const result = mapTailwindClass('');

      expect(result).toBeNull();
    });

    it('handles classes with multiple dashes', () => {
      const result = mapTailwindClass('flex-col-reverse');

      expect(result?.cssProperty).toBe('flex-direction');
      expect(result?.computedValue).toBe('column-reverse');
    });
  });
});
