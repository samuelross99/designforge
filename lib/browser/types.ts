/**
 * DesignForge Browser Types
 *
 * Types for the agent-browser wrapper module.
 *
 * @module designforge/lib/browser/types
 */

import { z } from 'zod';

// =============================================================================
// Breakpoints
// =============================================================================

export type Breakpoint = 'mobile' | 'tablet' | 'desktop' | 'wide';

export const BREAKPOINT_CONFIGS: Record<
  Breakpoint,
  { width: number; height: number; deviceScaleFactor: number; isMobile: boolean }
> = {
  mobile: { width: 375, height: 667, deviceScaleFactor: 2, isMobile: true },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true },
  desktop: { width: 1280, height: 720, deviceScaleFactor: 1, isMobile: false },
  wide: { width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false },
};

// =============================================================================
// Accessibility Tree (from agent-browser snapshot)
// =============================================================================

/**
 * Element reference in the accessibility tree.
 * Agent-browser uses ARIA-based semantic locators.
 */
export interface ElementRef {
  /** Unique reference ID for this element */
  ref: string;
  /** Element role (e.g., 'link', 'button', 'heading') */
  role: string;
  /** Element name/label */
  name: string;
  /** Element description */
  description?: string;
  /** Whether the element is focused */
  focused?: boolean;
  /** Whether the element is visible */
  visible?: boolean;
  /** Bounding box */
  bounds?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Child elements */
  children?: ElementRef[];
}

/**
 * Page snapshot containing accessibility tree and metadata.
 */
export interface PageSnapshot {
  /** Page URL */
  url: string;
  /** Page title */
  title: string;
  /** Accessibility tree root */
  tree: ElementRef;
  /** Timestamp */
  timestamp: string;
  /** Viewport dimensions */
  viewport: {
    width: number;
    height: number;
  };
}

// =============================================================================
// Screenshot Options
// =============================================================================

export interface ScreenshotOptions {
  /** Output file path */
  path: string;
  /** Take full page screenshot */
  fullPage?: boolean;
  /** Image format */
  type?: 'png' | 'jpeg';
  /** JPEG quality (0-100) */
  quality?: number;
  /** Element reference to screenshot (instead of full page) */
  element?: string;
  /** Clip region */
  clip?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface ScreenshotResult {
  /** Path where screenshot was saved */
  path: string;
  /** Image width */
  width: number;
  /** Image height */
  height: number;
  /** File size in bytes */
  sizeBytes: number;
  /** Duration to capture in ms */
  durationMs: number;
}

// =============================================================================
// Navigation Options
// =============================================================================

export interface NavigateOptions {
  /** Timeout in milliseconds */
  timeout?: number;
  /** Wait until condition */
  waitUntil?: 'load' | 'domcontentloaded' | 'networkidle';
}

export interface NavigateResult {
  /** Final URL after redirects */
  url: string;
  /** HTTP status code */
  status: number;
  /** Load duration in ms */
  durationMs: number;
}

// =============================================================================
// Content Extraction
// =============================================================================

export interface ExtractedContent {
  /** Page HTML */
  html: string;
  /** Plain text content */
  text: string;
  /** Accessibility snapshot */
  snapshot: PageSnapshot;
  /** Detected links */
  links: ExtractedLink[];
  /** Detected images */
  images: ExtractedImage[];
  /** Detected forms */
  forms: ExtractedForm[];
  /** Computed styles */
  styles: ExtractedStyles;
  /** Metadata */
  metadata: ExtractedMetadata;
}

export interface ExtractedLink {
  /** Link href */
  href: string;
  /** Link text */
  text: string;
  /** Whether internal */
  internal: boolean;
  /** Element reference */
  ref?: string;
}

export interface ExtractedImage {
  /** Image src */
  src: string;
  /** Alt text */
  alt?: string;
  /** Width */
  width?: number;
  /** Height */
  height?: number;
  /** Whether lazy loaded */
  lazy?: boolean;
}

export interface ExtractedForm {
  /** Form action */
  action: string;
  /** Form method */
  method: string;
  /** Form fields */
  fields: Array<{
    name: string;
    type: string;
    label?: string;
    placeholder?: string;
    required?: boolean;
    options?: string[];
  }>;
}

export interface ExtractedStyles {
  /** CSS variables */
  cssVariables: Record<string, string>;
  /** Detected colors */
  colors: string[];
  /** Detected fonts */
  fonts: string[];
  /** Detected breakpoints */
  breakpoints: string[];
}

export interface ExtractedMetadata {
  /** Page title */
  title: string;
  /** Meta description */
  description?: string;
  /** Open Graph data */
  openGraph?: {
    title?: string;
    description?: string;
    image?: string;
    type?: string;
  };
  /** Twitter card data */
  twitter?: {
    card?: string;
    title?: string;
    description?: string;
    image?: string;
  };
  /** Favicon */
  favicon?: string;
  /** Canonical URL */
  canonical?: string;
  /** Language */
  language?: string;
}

// =============================================================================
// Profile Management
// =============================================================================

export interface BrowserProfile {
  /** Profile name */
  name: string;
  /** Profile directory path */
  path: string;
  /** User agent override */
  userAgent?: string;
  /** Viewport override */
  viewport?: {
    width: number;
    height: number;
  };
  /** Color scheme */
  colorScheme?: 'light' | 'dark' | 'no-preference';
  /** Locale */
  locale?: string;
  /** Timezone */
  timezone?: string;
  /** Extra HTTP headers */
  extraHeaders?: Record<string, string>;
  /** Storage state (cookies, localStorage) */
  storageState?: {
    cookies: Array<{
      name: string;
      value: string;
      domain: string;
      path: string;
    }>;
    localStorage?: Record<string, string>;
  };
}

// =============================================================================
// Visual Comparison
// =============================================================================

export interface VisualComparisonOptions {
  /** Threshold for pixel difference (0-1) */
  threshold?: number;
  /** Include anti-aliasing detection */
  includeAntiAliasing?: boolean;
  /** Regions to ignore */
  ignoreRegions?: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  /** CSS selectors to ignore */
  ignoreSelectors?: string[];
}

export interface DiffRegion {
  /** Region bounding box */
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Difference intensity (0-100) */
  intensity: number;
  /** Description of the difference */
  description?: string;
}

export interface VisualComparisonResult {
  /** Page identifier */
  pageId: string;
  /** Breakpoint */
  breakpoint: Breakpoint;
  /** Original screenshot path */
  originalPath: string;
  /** Generated screenshot path */
  generatedPath: string;
  /** Diff image path */
  diffPath: string;
  /** Similarity score (0-100%) */
  similarityScore: number;
  /** Number of different pixels */
  diffPixels: number;
  /** Total pixels compared */
  totalPixels: number;
  /** Regions with differences */
  differences: DiffRegion[];
  /** Whether the comparison passed threshold */
  passed: boolean;
}

// =============================================================================
// Browser Client Configuration
// =============================================================================

export interface BrowserClientConfig {
  /** Headless mode */
  headless?: boolean;
  /** Default timeout in ms */
  timeout?: number;
  /** Browser profile to use */
  profile?: string;
  /** Color scheme */
  colorScheme?: 'light' | 'dark' | 'no-preference';
  /** Whether to enable JavaScript */
  javascript?: boolean;
  /** Whether to block ads/trackers */
  blockAds?: boolean;
  /** User agent override */
  userAgent?: string;
  /** Extra HTTP headers */
  extraHeaders?: Record<string, string>;
}

// =============================================================================
// Events
// =============================================================================

export type BrowserEventType =
  | 'navigate'
  | 'screenshot'
  | 'snapshot'
  | 'extract'
  | 'error'
  | 'console'
  | 'network';

export interface BrowserEvent {
  type: BrowserEventType;
  timestamp: string;
  url?: string;
  data?: unknown;
  error?: string;
}

export type BrowserEventHandler = (event: BrowserEvent) => void;
