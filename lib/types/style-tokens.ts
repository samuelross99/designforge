/**
 * DesignForge Style Token Types
 *
 * Types for mapping extracted CSS to Tailwind utilities and custom classes.
 * Enables pixel-perfect cloning by preserving exact styling values.
 *
 * @module designforge/lib/types/style-tokens
 */

import type { CSSProperties } from 'react';

// =============================================================================
// Element Style Tokens
// =============================================================================

/**
 * Style token for a single element (e.g., h1, h2, body).
 */
export interface ElementStyleToken {
  /** Tailwind and/or custom class names to apply */
  className: string;
  /** Optional inline styles for values that can't be expressed in classes */
  inlineStyle?: CSSProperties;
  /** Raw extracted values for reference */
  raw?: {
    fontSize?: string;
    fontWeight?: string;
    lineHeight?: string;
    letterSpacing?: string;
    fontFamily?: string;
  };
}

/**
 * Style token for section containers.
 */
export interface SectionStyleToken {
  /** Container classes (max-width, padding) */
  container: string;
  /** Padding classes */
  padding: string;
  /** Background classes or inline style */
  background: string;
  /** Gap/spacing classes */
  gap?: string;
}

// =============================================================================
// Custom CSS Classes
// =============================================================================

/**
 * A custom CSS class to be written to globals.css.
 */
export interface CustomCSSClass {
  /** Class name (without the leading dot) */
  name: string;
  /** CSS properties as a string */
  css: string;
  /** Category for organization */
  category?: 'typography' | 'spacing' | 'layout' | 'other';
}

// =============================================================================
// Tailwind Extensions
// =============================================================================

/**
 * Extensions to merge into tailwind.config.ts theme.extend.
 */
export interface TailwindExtensions {
  /** Custom font sizes */
  fontSize?: Record<string, [string, { lineHeight?: string; letterSpacing?: string }]>;
  /** Custom spacing values */
  spacing?: Record<string, string>;
  /** Custom font weights */
  fontWeight?: Record<string, string>;
  /** Custom line heights */
  lineHeight?: Record<string, string>;
  /** Custom letter spacing */
  letterSpacing?: Record<string, string>;
}

// =============================================================================
// Typography Tokens
// =============================================================================

/**
 * Typography tokens for all text elements.
 */
export interface TypographyTokens {
  /** Heading styles */
  h1: ElementStyleToken;
  h2: ElementStyleToken;
  h3: ElementStyleToken;
  h4: ElementStyleToken;
  h5: ElementStyleToken;
  h6: ElementStyleToken;
  /** Body text style */
  body: ElementStyleToken;
  /** Small text style */
  small?: ElementStyleToken;
  /** Lead/intro paragraph style */
  lead?: ElementStyleToken;
}

// =============================================================================
// Section Tokens
// =============================================================================

/**
 * Section tokens for common page sections.
 */
export interface SectionTokens {
  /** Hero section styling */
  hero?: SectionStyleToken;
  /** Features section styling */
  features?: SectionStyleToken;
  /** CTA section styling */
  cta?: SectionStyleToken;
  /** Testimonials section styling */
  testimonials?: SectionStyleToken;
  /** Stats section styling */
  stats?: SectionStyleToken;
  /** Generic content section styling */
  content?: SectionStyleToken;
}

// =============================================================================
// Complete Style Tokens
// =============================================================================

/**
 * Complete style tokens for a cloned site.
 */
export interface StyleTokens {
  /** Typography tokens */
  typography: TypographyTokens;
  /** Section tokens */
  sections: SectionTokens;
  /** Custom CSS classes to add to globals.css */
  customClasses: CustomCSSClass[];
  /** Tailwind config extensions */
  tailwindExtensions: TailwindExtensions;
  /** Source information for debugging */
  source?: {
    /** URL the styles were extracted from */
    url: string;
    /** Extraction timestamp */
    extractedAt: string;
  };
}

// =============================================================================
// Style Token Mapping Options
// =============================================================================

/**
 * Options for the StyleTokenMapper.
 */
export interface StyleTokenMapperOptions {
  /** Prefer custom classes over Tailwind extensions for non-standard values */
  preferCustomClasses?: boolean;
  /** Threshold for "close enough" to standard Tailwind values (in px) */
  matchThreshold?: number;
  /** Include raw values in tokens for debugging */
  includeRawValues?: boolean;
  /** Generate responsive variants */
  generateResponsiveVariants?: boolean;
  /** CSS variable prefix for custom properties */
  cssVarPrefix?: string;
}

// =============================================================================
// Fallback Defaults
// =============================================================================

/**
 * Default typography tokens when no extraction data is available.
 */
export const FALLBACK_TYPOGRAPHY: TypographyTokens = {
  h1: { className: 'text-4xl md:text-5xl lg:text-6xl font-bold' },
  h2: { className: 'text-3xl md:text-4xl font-bold' },
  h3: { className: 'text-2xl md:text-3xl font-semibold' },
  h4: { className: 'text-xl md:text-2xl font-semibold' },
  h5: { className: 'text-lg md:text-xl font-medium' },
  h6: { className: 'text-base md:text-lg font-medium' },
  body: { className: 'text-base md:text-lg' },
};

/**
 * Default section tokens when no extraction data is available.
 */
export const FALLBACK_SECTIONS: SectionTokens = {
  hero: {
    container: 'container-page',
    padding: 'py-20 md:py-32',
    background: 'bg-primary-600',
  },
  features: {
    container: 'container-page',
    padding: 'py-16 md:py-24',
    background: '',
    gap: 'gap-8',
  },
  cta: {
    container: 'container-page',
    padding: 'py-16 md:py-24',
    background: 'bg-primary-600',
  },
  testimonials: {
    container: 'container-page',
    padding: 'py-16 md:py-24',
    background: 'bg-gray-50',
    gap: 'gap-8',
  },
  stats: {
    container: 'container-page',
    padding: 'py-16',
    background: 'bg-gray-50',
    gap: 'gap-8',
  },
  content: {
    container: 'container-page',
    padding: 'py-16',
    background: '',
  },
};
