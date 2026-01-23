/**
 * DesignForge Tailwind Utility Class Mapper
 *
 * Maps Tailwind CSS utility classes to their computed CSS values
 * using the project's tailwind.config.
 *
 * @module designforge/lib/code-awareness/tailwind-mapper
 */

import {
  TailwindClassMapping,
  TailwindMappings,
  TokenMatch,
  type TokenCategory,
} from '../types/code-awareness';

/**
 * Default Tailwind spacing scale.
 */
const DEFAULT_SPACING: Record<string, string> = {
  '0': '0px',
  px: '1px',
  '0.5': '0.125rem',
  '1': '0.25rem',
  '1.5': '0.375rem',
  '2': '0.5rem',
  '2.5': '0.625rem',
  '3': '0.75rem',
  '3.5': '0.875rem',
  '4': '1rem',
  '5': '1.25rem',
  '6': '1.5rem',
  '7': '1.75rem',
  '8': '2rem',
  '9': '2.25rem',
  '10': '2.5rem',
  '11': '2.75rem',
  '12': '3rem',
  '14': '3.5rem',
  '16': '4rem',
  '20': '5rem',
  '24': '6rem',
  '28': '7rem',
  '32': '8rem',
  '36': '9rem',
  '40': '10rem',
  '44': '11rem',
  '48': '12rem',
  '52': '13rem',
  '56': '14rem',
  '60': '15rem',
  '64': '16rem',
  '72': '18rem',
  '80': '20rem',
  '96': '24rem',
};

/**
 * Default Tailwind font sizes.
 */
const DEFAULT_FONT_SIZES: Record<string, { size: string; lineHeight: string }> =
  {
    xs: { size: '0.75rem', lineHeight: '1rem' },
    sm: { size: '0.875rem', lineHeight: '1.25rem' },
    base: { size: '1rem', lineHeight: '1.5rem' },
    lg: { size: '1.125rem', lineHeight: '1.75rem' },
    xl: { size: '1.25rem', lineHeight: '1.75rem' },
    '2xl': { size: '1.5rem', lineHeight: '2rem' },
    '3xl': { size: '1.875rem', lineHeight: '2.25rem' },
    '4xl': { size: '2.25rem', lineHeight: '2.5rem' },
    '5xl': { size: '3rem', lineHeight: '1' },
    '6xl': { size: '3.75rem', lineHeight: '1' },
    '7xl': { size: '4.5rem', lineHeight: '1' },
    '8xl': { size: '6rem', lineHeight: '1' },
    '9xl': { size: '8rem', lineHeight: '1' },
  };

/**
 * Default Tailwind font weights.
 */
const DEFAULT_FONT_WEIGHTS: Record<string, string> = {
  thin: '100',
  extralight: '200',
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

/**
 * Default Tailwind border radius.
 */
const DEFAULT_BORDER_RADIUS: Record<string, string> = {
  none: '0px',
  sm: '0.125rem',
  DEFAULT: '0.25rem',
  md: '0.375rem',
  lg: '0.5rem',
  xl: '0.75rem',
  '2xl': '1rem',
  '3xl': '1.5rem',
  full: '9999px',
};

/**
 * Default Tailwind colors.
 */
const DEFAULT_COLORS: Record<string, string | Record<string, string>> = {
  transparent: 'transparent',
  current: 'currentColor',
  black: '#000000',
  white: '#ffffff',
  slate: {
    '50': '#f8fafc',
    '100': '#f1f5f9',
    '200': '#e2e8f0',
    '300': '#cbd5e1',
    '400': '#94a3b8',
    '500': '#64748b',
    '600': '#475569',
    '700': '#334155',
    '800': '#1e293b',
    '900': '#0f172a',
    '950': '#020617',
  },
  gray: {
    '50': '#f9fafb',
    '100': '#f3f4f6',
    '200': '#e5e7eb',
    '300': '#d1d5db',
    '400': '#9ca3af',
    '500': '#6b7280',
    '600': '#4b5563',
    '700': '#374151',
    '800': '#1f2937',
    '900': '#111827',
    '950': '#030712',
  },
  zinc: {
    '50': '#fafafa',
    '100': '#f4f4f5',
    '200': '#e4e4e7',
    '300': '#d4d4d8',
    '400': '#a1a1aa',
    '500': '#71717a',
    '600': '#52525b',
    '700': '#3f3f46',
    '800': '#27272a',
    '900': '#18181b',
    '950': '#09090b',
  },
  red: {
    '50': '#fef2f2',
    '100': '#fee2e2',
    '200': '#fecaca',
    '300': '#fca5a5',
    '400': '#f87171',
    '500': '#ef4444',
    '600': '#dc2626',
    '700': '#b91c1c',
    '800': '#991b1b',
    '900': '#7f1d1d',
    '950': '#450a0a',
  },
  blue: {
    '50': '#eff6ff',
    '100': '#dbeafe',
    '200': '#bfdbfe',
    '300': '#93c5fd',
    '400': '#60a5fa',
    '500': '#3b82f6',
    '600': '#2563eb',
    '700': '#1d4ed8',
    '800': '#1e40af',
    '900': '#1e3a8a',
    '950': '#172554',
  },
  green: {
    '50': '#f0fdf4',
    '100': '#dcfce7',
    '200': '#bbf7d0',
    '300': '#86efac',
    '400': '#4ade80',
    '500': '#22c55e',
    '600': '#16a34a',
    '700': '#15803d',
    '800': '#166534',
    '900': '#14532d',
    '950': '#052e16',
  },
  yellow: {
    '50': '#fefce8',
    '100': '#fef9c3',
    '200': '#fef08a',
    '300': '#fde047',
    '400': '#facc15',
    '500': '#eab308',
    '600': '#ca8a04',
    '700': '#a16207',
    '800': '#854d0e',
    '900': '#713f12',
    '950': '#422006',
  },
  purple: {
    '50': '#faf5ff',
    '100': '#f3e8ff',
    '200': '#e9d5ff',
    '300': '#d8b4fe',
    '400': '#c084fc',
    '500': '#a855f7',
    '600': '#9333ea',
    '700': '#7e22ce',
    '800': '#6b21a8',
    '900': '#581c87',
    '950': '#3b0764',
  },
  pink: {
    '50': '#fdf2f8',
    '100': '#fce7f3',
    '200': '#fbcfe8',
    '300': '#f9a8d4',
    '400': '#f472b6',
    '500': '#ec4899',
    '600': '#db2777',
    '700': '#be185d',
    '800': '#9d174d',
    '900': '#831843',
    '950': '#500724',
  },
};

/**
 * Default Tailwind opacity values.
 */
const DEFAULT_OPACITY: Record<string, string> = {
  '0': '0',
  '5': '0.05',
  '10': '0.1',
  '15': '0.15',
  '20': '0.2',
  '25': '0.25',
  '30': '0.3',
  '35': '0.35',
  '40': '0.4',
  '45': '0.45',
  '50': '0.5',
  '55': '0.55',
  '60': '0.6',
  '65': '0.65',
  '70': '0.7',
  '75': '0.75',
  '80': '0.8',
  '85': '0.85',
  '90': '0.9',
  '95': '0.95',
  '100': '1',
};

/**
 * Default Tailwind box shadows.
 */
const DEFAULT_SHADOWS: Record<string, string> = {
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  DEFAULT: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
  inner: 'inset 0 2px 4px 0 rgb(0 0 0 / 0.05)',
  none: 'none',
};

/**
 * Tailwind mapper configuration.
 */
export interface TailwindMapperConfig {
  /** Custom spacing scale (extends defaults) */
  spacing?: Record<string, string>;
  /** Custom font sizes (extends defaults) */
  fontSize?: Record<string, { size: string; lineHeight: string }>;
  /** Custom font weights (extends defaults) */
  fontWeight?: Record<string, string>;
  /** Custom border radius (extends defaults) */
  borderRadius?: Record<string, string>;
  /** Custom colors (extends defaults) */
  colors?: Record<string, string | Record<string, string>>;
  /** Custom opacity (extends defaults) */
  opacity?: Record<string, string>;
  /** Custom shadows (extends defaults) */
  boxShadow?: Record<string, string>;
  /** CSS variables from :root */
  cssVariables?: Record<string, string>;
}

/**
 * Parsed class information.
 */
interface ParsedClass {
  /** Original class name */
  original: string;
  /** Base utility without modifiers */
  utility: string;
  /** Responsive breakpoint (md, lg, etc.) */
  breakpoint?: string;
  /** State variant (hover, focus, etc.) */
  state?: string;
  /** Whether it's a dark mode class */
  isDark: boolean;
  /** The value part after the utility prefix */
  value?: string;
  /** Whether this is an arbitrary value [xxx] */
  isArbitrary: boolean;
  /** Negation prefix (-) */
  isNegative: boolean;
}

/**
 * Parse a Tailwind class into its components.
 */
function parseClass(className: string): ParsedClass {
  const original = className;
  let remaining = className;
  let breakpoint: string | undefined;
  let state: string | undefined;
  let isDark = false;
  let isNegative = false;

  // Extract modifiers (breakpoint:state:class or state:class or breakpoint:class)
  const modifiers = remaining.split(':');
  if (modifiers.length > 1) {
    remaining = modifiers.pop()!;
    for (const mod of modifiers) {
      if (['sm', 'md', 'lg', 'xl', '2xl'].includes(mod)) {
        breakpoint = mod;
      } else if (mod === 'dark') {
        isDark = true;
      } else if (
        ['hover', 'focus', 'active', 'disabled', 'visited', 'first', 'last', 'odd', 'even', 'focus-within', 'focus-visible'].includes(mod)
      ) {
        state = mod;
      }
    }
  }

  // Check for negative prefix
  if (remaining.startsWith('-')) {
    isNegative = true;
    remaining = remaining.slice(1);
  }

  // Check for arbitrary value
  const arbitraryMatch = remaining.match(/^(.+?)-\[(.+)\]$/);
  const isArbitrary = !!arbitraryMatch;
  let value: string | undefined;

  if (arbitraryMatch) {
    remaining = arbitraryMatch[1];
    value = arbitraryMatch[2];
  }

  return {
    original,
    utility: remaining,
    breakpoint,
    state,
    isDark,
    value,
    isArbitrary,
    isNegative,
  };
}

/**
 * Resolve a color value from the color palette.
 */
function resolveColor(
  colorName: string,
  colors: Record<string, string | Record<string, string>>,
  cssVariables?: Record<string, string>
): string | null {
  // Check for CSS variable format
  if (colorName.startsWith('var(') || colorName.startsWith('--')) {
    const varName = colorName.startsWith('var(')
      ? colorName.slice(4, -1)
      : colorName;
    return cssVariables?.[varName] ?? colorName;
  }

  // Direct color name (black, white, transparent, current)
  if (typeof colors[colorName] === 'string') {
    return colors[colorName] as string;
  }

  // Color with shade (blue-500, red-200)
  const shadeMatch = colorName.match(/^(.+)-(\d+|DEFAULT)$/);
  if (shadeMatch) {
    const [, baseName, shade] = shadeMatch;
    const colorGroup = colors[baseName];
    if (typeof colorGroup === 'object') {
      return colorGroup[shade] ?? null;
    }
  }

  return null;
}

/**
 * TailwindMapper class for mapping utility classes to CSS values.
 */
export class TailwindMapper {
  private spacing: Record<string, string>;
  private fontSize: Record<string, { size: string; lineHeight: string }>;
  private fontWeight: Record<string, string>;
  private borderRadius: Record<string, string>;
  private colors: Record<string, string | Record<string, string>>;
  private opacity: Record<string, string>;
  private boxShadow: Record<string, string>;
  private cssVariables: Record<string, string>;

  constructor(config: TailwindMapperConfig = {}) {
    this.spacing = { ...DEFAULT_SPACING, ...config.spacing };
    this.fontSize = { ...DEFAULT_FONT_SIZES, ...config.fontSize };
    this.fontWeight = { ...DEFAULT_FONT_WEIGHTS, ...config.fontWeight };
    this.borderRadius = { ...DEFAULT_BORDER_RADIUS, ...config.borderRadius };
    this.colors = { ...DEFAULT_COLORS, ...config.colors };
    this.opacity = { ...DEFAULT_OPACITY, ...config.opacity };
    this.boxShadow = { ...DEFAULT_SHADOWS, ...config.boxShadow };
    this.cssVariables = config.cssVariables ?? {};
  }

  /**
   * Map a single Tailwind class to its CSS representation.
   */
  mapClass(className: string): TailwindClassMapping | null {
    const parsed = parseClass(className);
    let mapping: Partial<TailwindClassMapping> | null = null;

    // Try each category of utilities
    mapping =
      this.mapSpacing(parsed) ??
      this.mapTypography(parsed) ??
      this.mapColor(parsed) ??
      this.mapBorderRadius(parsed) ??
      this.mapShadow(parsed) ??
      this.mapOpacity(parsed) ??
      this.mapDisplay(parsed) ??
      this.mapFlexbox(parsed) ??
      this.mapSizing(parsed);

    if (!mapping) {
      return null;
    }

    // Add modifiers
    return {
      className: parsed.original,
      cssProperty: mapping.cssProperty!,
      computedValue: mapping.computedValue!,
      configValue: mapping.configValue,
      tokenMatch: mapping.tokenMatch,
      isResponsive: !!parsed.breakpoint,
      breakpoint: parsed.breakpoint,
      isStateVariant: !!parsed.state,
      state: parsed.state,
      isDarkMode: parsed.isDark,
    };
  }

  /**
   * Map multiple classes for an element.
   */
  mapClasses(
    selector: string,
    classNames: string[]
  ): TailwindMappings {
    const mappings: TailwindClassMapping[] = [];
    const unmappedClasses: string[] = [];

    for (const className of classNames) {
      const mapping = this.mapClass(className);
      if (mapping) {
        mappings.push(mapping);
      } else {
        unmappedClasses.push(className);
      }
    }

    return {
      selector,
      mappings,
      unmappedClasses,
    };
  }

  /**
   * Map spacing utilities (p, m, gap, space, etc.).
   */
  private mapSpacing(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary, isNegative } = parsed;

    // Extract spacing prefix and direction
    const spacingMatch = utility.match(
      /^(p|m|gap|space|inset|top|right|bottom|left|w|h|min-w|min-h|max-w|max-h)([xytblr])?-?(.*)$/
    );
    if (!spacingMatch) return null;

    const [, prefix, direction, sizeKey] = spacingMatch;

    // Determine CSS property
    let cssProperty: string;
    const propertyMap: Record<string, string> = {
      p: 'padding',
      m: 'margin',
      gap: 'gap',
      'space-x': 'column-gap',
      'space-y': 'row-gap',
      inset: 'inset',
      top: 'top',
      right: 'right',
      bottom: 'bottom',
      left: 'left',
      w: 'width',
      h: 'height',
      'min-w': 'min-width',
      'min-h': 'min-height',
      'max-w': 'max-width',
      'max-h': 'max-height',
    };

    const baseProperty = propertyMap[prefix];
    if (!baseProperty) return null;

    // Handle directional modifiers
    const directionMap: Record<string, string[]> = {
      x: ['left', 'right'],
      y: ['top', 'bottom'],
      t: ['top'],
      b: ['bottom'],
      l: ['left'],
      r: ['right'],
    };

    if (direction && ['p', 'm'].includes(prefix)) {
      const dirs = directionMap[direction];
      if (dirs) {
        cssProperty = dirs.length === 1
          ? `${baseProperty}-${dirs[0]}`
          : `${baseProperty}-${dirs[0]}`; // Simplified: use first
      } else {
        cssProperty = baseProperty;
      }
    } else {
      cssProperty = baseProperty;
    }

    // Get the computed value
    let computedValue: string;
    const tokenName = sizeKey || 'DEFAULT';

    if (isArbitrary && value) {
      computedValue = value;
    } else if (this.spacing[tokenName]) {
      computedValue = this.spacing[tokenName];
    } else {
      return null;
    }

    // Apply negative prefix
    if (isNegative && !computedValue.startsWith('-')) {
      computedValue = `-${computedValue}`;
    }

    return {
      cssProperty,
      computedValue,
      configValue: this.spacing[tokenName],
      tokenMatch: {
        name: tokenName,
        category: 'spacing' as TokenCategory,
        isCustom: !DEFAULT_SPACING[tokenName],
      },
    };
  }

  /**
   * Map typography utilities (text, font, tracking, leading).
   */
  private mapTypography(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    // Font size (text-sm, text-lg, etc.)
    if (utility.startsWith('text-')) {
      const sizeKey = utility.slice(5);
      const fontSize = this.fontSize[sizeKey];

      if (fontSize) {
        return {
          cssProperty: 'font-size',
          computedValue: fontSize.size,
          configValue: fontSize.size,
          tokenMatch: {
            name: sizeKey,
            category: 'typography' as TokenCategory,
            isCustom: !DEFAULT_FONT_SIZES[sizeKey],
          },
        };
      }

      // Check if it's a color
      const colorValue = resolveColor(sizeKey, this.colors, this.cssVariables);
      if (colorValue) {
        return {
          cssProperty: 'color',
          computedValue: colorValue,
          configValue: colorValue,
          tokenMatch: {
            name: sizeKey,
            category: 'color' as TokenCategory,
            isCustom: false,
          },
        };
      }

      // Arbitrary value
      if (isArbitrary && value) {
        return {
          cssProperty: 'font-size',
          computedValue: value,
        };
      }
    }

    // Font weight (font-bold, font-medium, etc.)
    if (utility.startsWith('font-')) {
      const weightKey = utility.slice(5);
      const weight = this.fontWeight[weightKey];

      if (weight) {
        return {
          cssProperty: 'font-weight',
          computedValue: weight,
          configValue: weight,
          tokenMatch: {
            name: weightKey,
            category: 'typography' as TokenCategory,
            isCustom: !DEFAULT_FONT_WEIGHTS[weightKey],
          },
        };
      }
    }

    // Letter spacing (tracking-tight, tracking-wide, etc.)
    const trackingMap: Record<string, string> = {
      tighter: '-0.05em',
      tight: '-0.025em',
      normal: '0em',
      wide: '0.025em',
      wider: '0.05em',
      widest: '0.1em',
    };

    if (utility.startsWith('tracking-')) {
      const key = utility.slice(9);
      const tracking = trackingMap[key];

      if (tracking) {
        return {
          cssProperty: 'letter-spacing',
          computedValue: tracking,
          configValue: tracking,
          tokenMatch: {
            name: key,
            category: 'typography' as TokenCategory,
            isCustom: false,
          },
        };
      }
    }

    // Line height (leading-tight, leading-relaxed, etc.)
    const leadingMap: Record<string, string> = {
      none: '1',
      tight: '1.25',
      snug: '1.375',
      normal: '1.5',
      relaxed: '1.625',
      loose: '2',
    };

    if (utility.startsWith('leading-')) {
      const key = utility.slice(8);
      const leading = leadingMap[key] ?? this.spacing[key];

      if (leading) {
        return {
          cssProperty: 'line-height',
          computedValue: leading,
          configValue: leading,
          tokenMatch: {
            name: key,
            category: 'typography' as TokenCategory,
            isCustom: false,
          },
        };
      }
    }

    return null;
  }

  /**
   * Map color utilities (bg, text color handled above, border).
   */
  private mapColor(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    const colorPrefixes: Array<{ prefix: string; baseUtility: string; property: string }> = [
      { prefix: 'bg-', baseUtility: 'bg', property: 'background-color' },
      { prefix: 'border-', baseUtility: 'border', property: 'border-color' },
      { prefix: 'outline-', baseUtility: 'outline', property: 'outline-color' },
      { prefix: 'ring-', baseUtility: 'ring', property: '--tw-ring-color' },
      { prefix: 'fill-', baseUtility: 'fill', property: 'fill' },
      { prefix: 'stroke-', baseUtility: 'stroke', property: 'stroke' },
      { prefix: 'accent-', baseUtility: 'accent', property: 'accent-color' },
      { prefix: 'caret-', baseUtility: 'caret', property: 'caret-color' },
    ];

    for (const { prefix, baseUtility, property } of colorPrefixes) {
      // Handle arbitrary values (utility is just 'bg', 'border', etc.)
      if (isArbitrary && value && utility === baseUtility) {
        return {
          cssProperty: property,
          computedValue: value,
        };
      }

      if (utility.startsWith(prefix)) {
        const colorKey = utility.slice(prefix.length);

        if (isArbitrary && value) {
          return {
            cssProperty: property,
            computedValue: value,
          };
        }

        const colorValue = resolveColor(colorKey, this.colors, this.cssVariables);
        if (colorValue) {
          return {
            cssProperty: property,
            computedValue: colorValue,
            configValue: colorValue,
            tokenMatch: {
              name: colorKey,
              category: 'color' as TokenCategory,
              isCustom: false,
            },
          };
        }
      }
    }

    return null;
  }

  /**
   * Map border radius utilities.
   */
  private mapBorderRadius(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    if (!utility.startsWith('rounded')) return null;

    // Extract size key
    let sizeKey = 'DEFAULT';
    let cssProperty = 'border-radius';

    if (utility === 'rounded') {
      sizeKey = 'DEFAULT';
    } else if (utility.startsWith('rounded-')) {
      const rest = utility.slice(8);

      // Check for directional variants (must be followed by dash or end)
      const directions: Record<string, string> = {
        t: 'border-top-left-radius',
        r: 'border-top-right-radius',
        b: 'border-bottom-right-radius',
        l: 'border-bottom-left-radius',
        tl: 'border-top-left-radius',
        tr: 'border-top-right-radius',
        br: 'border-bottom-right-radius',
        bl: 'border-bottom-left-radius',
      };

      // Match direction only if followed by dash and more content, or is the whole thing
      const dirMatch = rest.match(/^(tl|tr|br|bl|t|r|b|l)(-(.+))?$/);
      if (dirMatch && directions[dirMatch[1]]) {
        const [, dir, , size] = dirMatch;
        cssProperty = directions[dir] ?? 'border-radius';
        sizeKey = size || 'DEFAULT';
      } else {
        sizeKey = rest || 'DEFAULT';
      }
    }

    if (isArbitrary && value) {
      return {
        cssProperty,
        computedValue: value,
      };
    }

    const radius = this.borderRadius[sizeKey];
    if (radius) {
      return {
        cssProperty,
        computedValue: radius,
        configValue: radius,
        tokenMatch: {
          name: sizeKey,
          category: 'radius' as TokenCategory,
          isCustom: !DEFAULT_BORDER_RADIUS[sizeKey],
        },
      };
    }

    return null;
  }

  /**
   * Map shadow utilities.
   */
  private mapShadow(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    if (!utility.startsWith('shadow')) return null;

    let shadowKey = 'DEFAULT';

    if (utility === 'shadow') {
      shadowKey = 'DEFAULT';
    } else if (utility.startsWith('shadow-')) {
      shadowKey = utility.slice(7);
    }

    if (isArbitrary && value) {
      return {
        cssProperty: 'box-shadow',
        computedValue: value,
      };
    }

    const shadow = this.boxShadow[shadowKey];
    if (shadow) {
      return {
        cssProperty: 'box-shadow',
        computedValue: shadow,
        configValue: shadow,
        tokenMatch: {
          name: shadowKey,
          category: 'shadow' as TokenCategory,
          isCustom: !DEFAULT_SHADOWS[shadowKey],
        },
      };
    }

    return null;
  }

  /**
   * Map opacity utilities.
   */
  private mapOpacity(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    if (!utility.startsWith('opacity-')) return null;

    const opacityKey = utility.slice(8);

    if (isArbitrary && value) {
      return {
        cssProperty: 'opacity',
        computedValue: value,
      };
    }

    const opacity = this.opacity[opacityKey];
    if (opacity) {
      return {
        cssProperty: 'opacity',
        computedValue: opacity,
        configValue: opacity,
        tokenMatch: {
          name: opacityKey,
          category: 'opacity' as TokenCategory,
          isCustom: !DEFAULT_OPACITY[opacityKey],
        },
      };
    }

    return null;
  }

  /**
   * Map display utilities.
   */
  private mapDisplay(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility } = parsed;

    const displayMap: Record<string, string> = {
      block: 'block',
      'inline-block': 'inline-block',
      inline: 'inline',
      flex: 'flex',
      'inline-flex': 'inline-flex',
      table: 'table',
      grid: 'grid',
      'inline-grid': 'inline-grid',
      contents: 'contents',
      hidden: 'none',
    };

    if (displayMap[utility]) {
      return {
        cssProperty: 'display',
        computedValue: displayMap[utility],
      };
    }

    return null;
  }

  /**
   * Map flexbox utilities.
   */
  private mapFlexbox(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility } = parsed;

    // Flex direction
    const flexDirMap: Record<string, string> = {
      'flex-row': 'row',
      'flex-row-reverse': 'row-reverse',
      'flex-col': 'column',
      'flex-col-reverse': 'column-reverse',
    };

    if (flexDirMap[utility]) {
      return {
        cssProperty: 'flex-direction',
        computedValue: flexDirMap[utility],
      };
    }

    // Justify content
    const justifyMap: Record<string, string> = {
      'justify-start': 'flex-start',
      'justify-end': 'flex-end',
      'justify-center': 'center',
      'justify-between': 'space-between',
      'justify-around': 'space-around',
      'justify-evenly': 'space-evenly',
    };

    if (justifyMap[utility]) {
      return {
        cssProperty: 'justify-content',
        computedValue: justifyMap[utility],
      };
    }

    // Align items
    const alignMap: Record<string, string> = {
      'items-start': 'flex-start',
      'items-end': 'flex-end',
      'items-center': 'center',
      'items-baseline': 'baseline',
      'items-stretch': 'stretch',
    };

    if (alignMap[utility]) {
      return {
        cssProperty: 'align-items',
        computedValue: alignMap[utility],
      };
    }

    return null;
  }

  /**
   * Map sizing utilities (width, height).
   */
  private mapSizing(parsed: ParsedClass): Partial<TailwindClassMapping> | null {
    const { utility, value, isArbitrary } = parsed;

    // Special sizing values
    const sizingSpecial: Record<string, string> = {
      auto: 'auto',
      full: '100%',
      screen: '100vw',
      svw: '100svw',
      lvw: '100lvw',
      dvw: '100dvw',
      min: 'min-content',
      max: 'max-content',
      fit: 'fit-content',
    };

    const sizingPrefixes: Array<{ prefix: string; property: string }> = [
      { prefix: 'w-', property: 'width' },
      { prefix: 'h-', property: 'height' },
      { prefix: 'min-w-', property: 'min-width' },
      { prefix: 'min-h-', property: 'min-height' },
      { prefix: 'max-w-', property: 'max-width' },
      { prefix: 'max-h-', property: 'max-height' },
    ];

    for (const { prefix, property } of sizingPrefixes) {
      if (utility.startsWith(prefix)) {
        const sizeKey = utility.slice(prefix.length);

        if (isArbitrary && value) {
          return {
            cssProperty: property,
            computedValue: value,
          };
        }

        // Check special values
        if (sizingSpecial[sizeKey]) {
          return {
            cssProperty: property,
            computedValue: sizingSpecial[sizeKey],
          };
        }

        // Check spacing scale
        if (this.spacing[sizeKey]) {
          return {
            cssProperty: property,
            computedValue: this.spacing[sizeKey],
            configValue: this.spacing[sizeKey],
            tokenMatch: {
              name: sizeKey,
              category: 'spacing' as TokenCategory,
              isCustom: !DEFAULT_SPACING[sizeKey],
            },
          };
        }

        // Fraction values (w-1/2, w-1/3, etc.)
        const fractionMatch = sizeKey.match(/^(\d+)\/(\d+)$/);
        if (fractionMatch) {
          const [, num, denom] = fractionMatch;
          const percentage = ((parseInt(num) / parseInt(denom)) * 100).toFixed(6).replace(/\.?0+$/, '');
          return {
            cssProperty: property,
            computedValue: `${percentage}%`,
          };
        }
      }
    }

    return null;
  }
}

/**
 * Create a TailwindMapper instance.
 */
export function createTailwindMapper(
  config?: TailwindMapperConfig
): TailwindMapper {
  return new TailwindMapper(config);
}

/**
 * Default instance for simple usage.
 */
export const defaultMapper = new TailwindMapper();

/**
 * Map a single class using default config.
 */
export function mapTailwindClass(
  className: string
): TailwindClassMapping | null {
  return defaultMapper.mapClass(className);
}

/**
 * Map multiple classes using default config.
 */
export function mapTailwindClasses(
  selector: string,
  classNames: string[]
): TailwindMappings {
  return defaultMapper.mapClasses(selector, classNames);
}
