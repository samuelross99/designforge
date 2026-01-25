/**
 * DesignForge Theme Detector
 *
 * Detects whether a website uses a dark or light theme by analyzing
 * background colors, text colors, CSS variables, and class names.
 *
 * @module designforge/lib/clone/extractors/theme-detector
 */

import type { Page } from 'playwright';

// =============================================================================
// Types
// =============================================================================

export interface ThemeSignals {
  /** Body background luminance (0-1, lower is darker) */
  bodyBackgroundLuminance: number;
  /** Average section background luminance (0-1) */
  averageSectionLuminance: number;
  /** Whether text appears to be on dark backgrounds */
  textOnDarkBackground: boolean;
  /** Dark mode class detected (e.g., class="dark") */
  darkModeClassDetected: boolean;
  /** Dark CSS variables found (e.g., --dark-bg) */
  darkCssVariablesFound: boolean;
  /** Number of dark sections detected */
  darkSectionCount: number;
  /** Total sections analyzed */
  totalSectionsAnalyzed: number;
}

export interface ThemeDetectionResult {
  /** Whether the site uses a dark theme */
  isDarkTheme: boolean;
  /** Confidence score (0-1) */
  confidence: number;
  /** Detailed signals used for detection */
  signals: ThemeSignals;
  /** Primary background color */
  primaryBackgroundColor?: string;
  /** Primary text color */
  primaryTextColor?: string;
}

// =============================================================================
// Color Utilities
// =============================================================================

/**
 * Parse a CSS color value to RGB components.
 */
export function parseColor(color: string): { r: number; g: number; b: number; a: number } | null {
  if (!color || color === 'transparent' || color === 'inherit' || color === 'initial') {
    return null;
  }

  // Handle rgba/rgb
  const rgbaMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (rgbaMatch) {
    return {
      r: parseInt(rgbaMatch[1], 10),
      g: parseInt(rgbaMatch[2], 10),
      b: parseInt(rgbaMatch[3], 10),
      a: rgbaMatch[4] ? parseFloat(rgbaMatch[4]) : 1,
    };
  }

  // Handle hex
  const hexMatch = color.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (hexMatch) {
    return {
      r: parseInt(hexMatch[1], 16),
      g: parseInt(hexMatch[2], 16),
      b: parseInt(hexMatch[3], 16),
      a: 1,
    };
  }

  // Handle shorthand hex
  const shortHexMatch = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  if (shortHexMatch) {
    return {
      r: parseInt(shortHexMatch[1] + shortHexMatch[1], 16),
      g: parseInt(shortHexMatch[2] + shortHexMatch[2], 16),
      b: parseInt(shortHexMatch[3] + shortHexMatch[3], 16),
      a: 1,
    };
  }

  return null;
}

/**
 * Calculate relative luminance of an RGB color.
 * Uses WCAG formula: https://www.w3.org/TR/WCAG20/#relativeluminancedef
 */
export function getLuminance(color: { r: number; g: number; b: number }): number {
  const rsRGB = color.r / 255;
  const gsRGB = color.g / 255;
  const bsRGB = color.b / 255;

  const r = rsRGB <= 0.03928 ? rsRGB / 12.92 : Math.pow((rsRGB + 0.055) / 1.055, 2.4);
  const g = gsRGB <= 0.03928 ? gsRGB / 12.92 : Math.pow((gsRGB + 0.055) / 1.055, 2.4);
  const b = bsRGB <= 0.03928 ? bsRGB / 12.92 : Math.pow((bsRGB + 0.055) / 1.055, 2.4);

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Calculate luminance from a CSS color string.
 */
export function getLuminanceFromColor(color: string): number {
  const parsed = parseColor(color);
  if (!parsed || parsed.a === 0) {
    return 1; // Transparent defaults to light
  }
  return getLuminance(parsed);
}

/**
 * Check if a luminance value indicates a dark color.
 */
export function isDarkLuminance(luminance: number): boolean {
  return luminance < 0.4; // Threshold for "dark"
}

// =============================================================================
// Theme Detection
// =============================================================================

/**
 * Detect theme from a Playwright page.
 */
export async function detectTheme(page: Page): Promise<ThemeDetectionResult> {
  const rawData = await page.evaluate(() => {
    const result = {
      bodyBg: '',
      bodyTextColor: '',
      sectionBackgrounds: [] as string[],
      textColors: [] as string[],
      hasDarkClass: false,
      darkCssVars: [] as string[],
    };

    const getComputed = (el: Element) => window.getComputedStyle(el);

    // Check body background
    result.bodyBg = getComputed(document.body).backgroundColor;
    result.bodyTextColor = getComputed(document.body).color;

    // Check for dark mode class
    result.hasDarkClass =
      document.documentElement.classList.contains('dark') ||
      document.body.classList.contains('dark') ||
      document.documentElement.getAttribute('data-theme') === 'dark' ||
      document.body.getAttribute('data-theme') === 'dark';

    // Check major sections
    const sections = document.querySelectorAll(
      'section, main, header, [class*="hero"], [class*="banner"], [class*="section"]'
    );
    sections.forEach((section) => {
      const bg = getComputed(section).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)') {
        result.sectionBackgrounds.push(bg);
      }
    });

    // Check text colors on sections
    const textElements = document.querySelectorAll('h1, h2, h3, p');
    textElements.forEach((el) => {
      result.textColors.push(getComputed(el).color);
    });

    // Check for dark-related CSS variables
    try {
      const rootStyles = getComputed(document.documentElement);
      const allProperties = Array.from(document.styleSheets)
        .flatMap((sheet) => {
          try {
            return Array.from(sheet.cssRules || []);
          } catch {
            return [];
          }
        })
        .filter((rule): rule is CSSStyleRule =>
          rule instanceof CSSStyleRule && rule.selectorText === ':root'
        )
        .flatMap((rule) => Array.from(rule.style).filter((prop) => prop.startsWith('--')));

      allProperties.forEach((prop) => {
        const lower = prop.toLowerCase();
        if (
          lower.includes('dark') ||
          lower.includes('bg-color') ||
          lower.includes('background')
        ) {
          const value = rootStyles.getPropertyValue(prop).trim();
          if (value) {
            result.darkCssVars.push(`${prop}: ${value}`);
          }
        }
      });
    } catch (e) {
      // Ignore CSS parsing errors
    }

    return result;
  });

  // Process the data
  const bodyLuminance = getLuminanceFromColor(rawData.bodyBg);

  // Calculate average section luminance
  const sectionLuminances = rawData.sectionBackgrounds
    .map(getLuminanceFromColor)
    .filter((l: number) => l >= 0);
  const avgSectionLuminance =
    sectionLuminances.length > 0
      ? sectionLuminances.reduce((a: number, b: number) => a + b, 0) / sectionLuminances.length
      : 1;

  // Count dark sections
  const darkSectionCount = sectionLuminances.filter(isDarkLuminance).length;

  // Check if text appears light (indicating dark backgrounds)
  const textLuminances = rawData.textColors.map(getLuminanceFromColor);
  const avgTextLuminance =
    textLuminances.length > 0
      ? textLuminances.reduce((a: number, b: number) => a + b, 0) / textLuminances.length
      : 0;
  const textOnDarkBackground = avgTextLuminance > 0.6; // Light text suggests dark bg

  // Build signals
  const signals: ThemeSignals = {
    bodyBackgroundLuminance: bodyLuminance,
    averageSectionLuminance: avgSectionLuminance,
    textOnDarkBackground,
    darkModeClassDetected: rawData.hasDarkClass,
    darkCssVariablesFound: rawData.darkCssVars.length > 0,
    darkSectionCount,
    totalSectionsAnalyzed: sectionLuminances.length,
  };

  // Calculate confidence and determine theme
  let darkScore = 0;
  let totalWeight = 0;

  // Body background luminance (weight: 3)
  if (bodyLuminance < 0.3) {
    darkScore += 3;
  }
  totalWeight += 3;

  // Average section luminance (weight: 3)
  if (avgSectionLuminance < 0.4) {
    darkScore += 3;
  }
  totalWeight += 3;

  // Text on dark background (weight: 2)
  if (textOnDarkBackground) {
    darkScore += 2;
  }
  totalWeight += 2;

  // Dark mode class (weight: 2)
  if (rawData.hasDarkClass) {
    darkScore += 2;
  }
  totalWeight += 2;

  // Dark CSS variables (weight: 1)
  if (rawData.darkCssVars.length > 0) {
    darkScore += 1;
  }
  totalWeight += 1;

  // Dark sections ratio (weight: 2)
  if (sectionLuminances.length > 0) {
    const darkRatio = darkSectionCount / sectionLuminances.length;
    if (darkRatio > 0.5) {
      darkScore += 2;
    }
    totalWeight += 2;
  }

  const confidence = darkScore / totalWeight;
  const isDarkTheme = confidence > 0.5;

  return {
    isDarkTheme,
    confidence,
    signals,
    primaryBackgroundColor: rawData.bodyBg,
    primaryTextColor: rawData.bodyTextColor,
  };
}

/**
 * Simple sync function to get theme from pre-extracted data.
 * Useful when you already have background colors.
 */
export function analyzeThemeFromColors(
  backgrounds: string[],
  textColors: string[] = []
): ThemeDetectionResult {
  const bgLuminances = backgrounds.map(getLuminanceFromColor);
  const avgBgLuminance =
    bgLuminances.length > 0
      ? bgLuminances.reduce((a: number, b: number) => a + b, 0) / bgLuminances.length
      : 1;

  const darkBgCount = bgLuminances.filter(isDarkLuminance).length;

  const textLuminances = textColors.map(getLuminanceFromColor);
  const avgTextLuminance =
    textLuminances.length > 0
      ? textLuminances.reduce((a: number, b: number) => a + b, 0) / textLuminances.length
      : 0;

  const textOnDarkBackground = avgTextLuminance > 0.6;

  const signals: ThemeSignals = {
    bodyBackgroundLuminance: bgLuminances[0] ?? 1,
    averageSectionLuminance: avgBgLuminance,
    textOnDarkBackground,
    darkModeClassDetected: false,
    darkCssVariablesFound: false,
    darkSectionCount: darkBgCount,
    totalSectionsAnalyzed: bgLuminances.length,
  };

  const darkRatio = bgLuminances.length > 0 ? darkBgCount / bgLuminances.length : 0;
  const isDarkTheme = avgBgLuminance < 0.4 || darkRatio > 0.5;
  const confidence = isDarkTheme ? Math.min(1, (1 - avgBgLuminance) + darkRatio * 0.5) : 1 - darkRatio;

  return {
    isDarkTheme,
    confidence,
    signals,
    primaryBackgroundColor: backgrounds[0],
  };
}
