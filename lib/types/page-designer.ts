/**
 * DesignForge Page Designer Types
 *
 * Type definitions for the Dynamic Page Designer feature (Phase 7).
 * This module enables per-page design generation with full layout, UI, UX,
 * animation, copy, images, and video specifications.
 *
 * The page designer takes all previous phase outputs and generates
 * comprehensive page designs that can be previewed and iterated on.
 *
 * @module designforge/lib/types/page-designer
 */

import { z } from 'zod';
import { BreakpointSchema, SeveritySchema } from './config';
import { SitemapPageSchema, RouteTypeSchema, AssetTypeSchema, AssetModelHintSchema } from './site-plan';

// =============================================================================
// Design Status and Workflow Types
// =============================================================================

/**
 * Status of a page design.
 */
export const PageDesignStatusSchema = z.enum([
  'pending',       // Not yet generated
  'generating',    // Currently being generated
  'draft',         // Generated but not reviewed
  'feedback',      // User has provided feedback
  'regenerating',  // Being regenerated based on feedback
  'approved',      // User has approved the design
  'exported',      // Design has been exported
]);
export type PageDesignStatus = z.infer<typeof PageDesignStatusSchema>;

/**
 * Regeneration scope for targeted updates.
 */
export const RegenerationScopeSchema = z.enum([
  'full',          // Regenerate entire page
  'layout',        // Only layout/structure
  'ui',            // Only UI components
  'ux',            // Only UX/interactions
  'animation',     // Only animations
  'copy',          // Only copy/text
  'images',        // Only images
  'videos',        // Only videos
  'section',       // Specific section only
]);
export type RegenerationScope = z.infer<typeof RegenerationScopeSchema>;

// =============================================================================
// Layout Specification Types
// =============================================================================

/**
 * Layout type classification.
 */
export const LayoutTypeSchema = z.enum([
  'single-column',     // Simple single column layout
  'two-column',        // Two column (e.g., sidebar + main)
  'three-column',      // Three column layout
  'grid',              // CSS Grid based layout
  'masonry',           // Masonry/Pinterest style
  'split-screen',      // 50/50 split layout
  'hero-sections',     // Full-width sections stacked
  'dashboard',         // Dashboard-style layout
  'custom',            // Custom/complex layout
]);
export type LayoutType = z.infer<typeof LayoutTypeSchema>;

/**
 * Section type for page structure.
 */
export const SectionTypeSchema = z.enum([
  'hero',              // Hero section with CTA
  'features',          // Feature grid/list
  'benefits',          // Benefits section
  'testimonials',      // Testimonial carousel/grid
  'pricing',           // Pricing table
  'cta',               // Call-to-action section
  'faq',               // FAQ accordion
  'contact',           // Contact form
  'text',              // Rich text content
  'media',             // Image/video gallery
  'stats',             // Statistics/metrics
  'team',              // Team members
  'timeline',          // Timeline/process
  'comparison',        // Comparison table
  'logos',             // Logo cloud/carousel
  'newsletter',        // Newsletter signup
  'social-proof',      // Social proof section
  'case-study',        // Case study highlight
  'blog-preview',      // Blog post previews
  'navigation',        // Navigation section
  'footer',            // Footer section
  'header',            // Header section
  'sidebar',           // Sidebar content
  'custom',            // Custom section
]);
export type SectionType = z.infer<typeof SectionTypeSchema>;

/**
 * Section specification within a page layout.
 */
export const SectionSpecSchema = z.object({
  /** Unique section identifier */
  id: z.string().min(1),
  /** Section type */
  type: SectionTypeSchema,
  /** Section name/label */
  name: z.string(),
  /** Order within page (0-indexed) */
  order: z.number().int().min(0),
  /** Whether section spans full width */
  fullWidth: z.boolean().default(false),
  /** Background style */
  background: z.object({
    type: z.enum(['color', 'gradient', 'image', 'video', 'pattern', 'transparent']),
    value: z.string().optional(),
    overlay: z.string().optional(),
  }).optional(),
  /** Padding configuration */
  padding: z.object({
    top: z.string().optional(),
    bottom: z.string().optional(),
    left: z.string().optional(),
    right: z.string().optional(),
  }).optional(),
  /** Content alignment */
  alignment: z.enum(['left', 'center', 'right']).default('center'),
  /** Maximum content width */
  maxWidth: z.string().optional(),
  /** Component IDs contained in this section */
  componentIds: z.array(z.string()),
  /** Associated asset IDs */
  assetIds: z.array(z.string()).optional(),
  /** Section-specific design notes */
  designNotes: z.string().optional(),
});
export type SectionSpec = z.infer<typeof SectionSpecSchema>;

/**
 * Responsive breakpoint configuration.
 */
export const BreakpointConfigSchema = z.object({
  /** Breakpoint name */
  name: z.string(),
  /** Minimum width in pixels */
  minWidth: z.number().int().min(0),
  /** Maximum width in pixels (optional) */
  maxWidth: z.number().int().positive().optional(),
  /** Column count for grid */
  columns: z.number().int().min(1).default(12),
  /** Gutter size */
  gutter: z.string().optional(),
  /** Adjustments for this breakpoint */
  adjustments: z.array(z.object({
    sectionId: z.string(),
    changes: z.record(z.string(), z.unknown()),
  })).optional(),
});
export type BreakpointConfig = z.infer<typeof BreakpointConfigSchema>;

/**
 * Complete layout specification.
 */
export const LayoutSpecSchema = z.object({
  /** Layout type */
  type: LayoutTypeSchema,
  /** Page sections in order */
  sections: z.array(SectionSpecSchema),
  /** Responsive breakpoint configurations */
  breakpoints: z.array(BreakpointConfigSchema),
  /** Grid system configuration */
  grid: z.object({
    type: z.enum(['css-grid', 'flexbox', 'custom']),
    columns: z.number().int().min(1).default(12),
    gutter: z.string().default('1rem'),
    maxWidth: z.string().default('1280px'),
  }).optional(),
  /** Container configuration */
  container: z.object({
    maxWidth: z.string(),
    padding: z.string(),
    centered: z.boolean().default(true),
  }).optional(),
  /** Layout rationale */
  rationale: z.string().optional(),
});
export type LayoutSpec = z.infer<typeof LayoutSpecSchema>;

// =============================================================================
// UI Design Specification Types
// =============================================================================

/**
 * Color definition with semantic meaning.
 */
export const ColorDefinitionSchema = z.object({
  /** Color name/key */
  name: z.string(),
  /** Hex value */
  hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  /** RGB value */
  rgb: z.string().optional(),
  /** HSL value */
  hsl: z.string().optional(),
  /** Semantic purpose */
  purpose: z.enum([
    'primary',
    'secondary',
    'accent',
    'background',
    'surface',
    'text-primary',
    'text-secondary',
    'text-muted',
    'border',
    'success',
    'warning',
    'error',
    'info',
    'custom',
  ]),
  /** Contrast ratio with background */
  contrastRatio: z.number().optional(),
});
export type ColorDefinition = z.infer<typeof ColorDefinitionSchema>;

/**
 * Color palette for the page.
 */
export const ColorPaletteSchema = z.object({
  /** Primary brand colors */
  primary: z.array(ColorDefinitionSchema),
  /** Neutral colors (grays, whites, blacks) */
  neutrals: z.array(ColorDefinitionSchema),
  /** Semantic colors (success, error, etc.) */
  semantic: z.array(ColorDefinitionSchema),
  /** Accent colors */
  accents: z.array(ColorDefinitionSchema).optional(),
  /** Color mode */
  mode: z.enum(['light', 'dark', 'auto']).default('light'),
  /** Dark mode palette (if applicable) */
  darkMode: z.object({
    primary: z.array(ColorDefinitionSchema),
    neutrals: z.array(ColorDefinitionSchema),
    semantic: z.array(ColorDefinitionSchema),
  }).optional(),
});
export type ColorPalette = z.infer<typeof ColorPaletteSchema>;

/**
 * Font specification.
 */
export const FontSpecSchema = z.object({
  /** Font family name */
  family: z.string(),
  /** Font category */
  category: z.enum(['sans-serif', 'serif', 'monospace', 'display', 'handwriting']),
  /** Font weights available */
  weights: z.array(z.number().int().min(100).max(900)),
  /** Font source */
  source: z.enum(['google-fonts', 'adobe-fonts', 'system', 'custom', 'variable']),
  /** Font URL (if custom/web font) */
  url: z.string().optional(),
  /** Fallback fonts */
  fallbacks: z.array(z.string()),
});
export type FontSpec = z.infer<typeof FontSpecSchema>;

/**
 * Typography scale step.
 */
export const TypeScaleStepSchema = z.object({
  /** Scale name (e.g., 'h1', 'body', 'caption') */
  name: z.string(),
  /** Font size */
  fontSize: z.string(),
  /** Line height */
  lineHeight: z.string(),
  /** Letter spacing */
  letterSpacing: z.string().optional(),
  /** Font weight */
  fontWeight: z.number().int().min(100).max(900),
  /** Font family key */
  fontFamily: z.enum(['heading', 'body', 'mono', 'display']),
  /** Text transform */
  textTransform: z.enum(['none', 'uppercase', 'lowercase', 'capitalize']).optional(),
});
export type TypeScaleStep = z.infer<typeof TypeScaleStepSchema>;

/**
 * Complete typography specification.
 */
export const TypographySpecSchema = z.object({
  /** Heading font */
  headingFont: FontSpecSchema,
  /** Body font */
  bodyFont: FontSpecSchema,
  /** Monospace font (optional) */
  monoFont: FontSpecSchema.optional(),
  /** Display font (optional) */
  displayFont: FontSpecSchema.optional(),
  /** Type scale */
  scale: z.array(TypeScaleStepSchema),
  /** Base font size */
  baseFontSize: z.string().default('16px'),
  /** Scale ratio (e.g., 1.25 for major third) */
  scaleRatio: z.number().default(1.25),
});
export type TypographySpec = z.infer<typeof TypographySpecSchema>;

/**
 * Spacing system configuration.
 */
export const SpacingSystemSchema = z.object({
  /** Base unit */
  baseUnit: z.string().default('4px'),
  /** Scale multipliers */
  scale: z.record(z.string(), z.string()),
  /** Semantic spacing tokens */
  tokens: z.object({
    sectionGap: z.string(),
    componentGap: z.string(),
    elementGap: z.string(),
    containerPadding: z.string(),
    cardPadding: z.string(),
    buttonPadding: z.string(),
    inputPadding: z.string(),
  }),
});
export type SpacingSystem = z.infer<typeof SpacingSystemSchema>;

/**
 * Component style specification.
 */
export const ComponentStyleSchema = z.object({
  /** Component type */
  type: z.string(),
  /** Border radius */
  borderRadius: z.string().optional(),
  /** Box shadow */
  boxShadow: z.string().optional(),
  /** Border style */
  border: z.string().optional(),
  /** Transitions */
  transition: z.string().optional(),
  /** Variants */
  variants: z.record(z.string(), z.record(z.string(), z.string())).optional(),
});
export type ComponentStyle = z.infer<typeof ComponentStyleSchema>;

/**
 * Component specification for the page.
 */
export const ComponentSpecSchema = z.object({
  /** Unique component ID */
  id: z.string().min(1),
  /** Component type */
  type: z.string(),
  /** Component name */
  name: z.string(),
  /** Parent section ID */
  sectionId: z.string(),
  /** Props/configuration */
  props: z.record(z.string(), z.unknown()),
  /** Style overrides */
  styles: ComponentStyleSchema.optional(),
  /** Child component IDs */
  children: z.array(z.string()).optional(),
  /** Slot content */
  slots: z.record(z.string(), z.string()).optional(),
  /** Associated asset IDs */
  assetIds: z.array(z.string()).optional(),
  /** Responsive visibility */
  visibility: z.object({
    mobile: z.boolean().default(true),
    tablet: z.boolean().default(true),
    desktop: z.boolean().default(true),
  }).optional(),
});
export type ComponentSpec = z.infer<typeof ComponentSpecSchema>;

/**
 * Complete UI specification.
 */
export const UISpecSchema = z.object({
  /** Color palette */
  colorScheme: ColorPaletteSchema,
  /** Typography system */
  typography: TypographySpecSchema,
  /** Spacing system */
  spacing: SpacingSystemSchema,
  /** Component specifications */
  components: z.array(ComponentSpecSchema),
  /** Global styles */
  globalStyles: z.object({
    borderRadius: z.string().default('0.5rem'),
    shadowSm: z.string().optional(),
    shadowMd: z.string().optional(),
    shadowLg: z.string().optional(),
    transitionDuration: z.string().default('150ms'),
    transitionEasing: z.string().default('ease-in-out'),
  }).optional(),
  /** UI rationale */
  rationale: z.string().optional(),
});
export type UISpec = z.infer<typeof UISpecSchema>;

// =============================================================================
// UX Design Specification Types
// =============================================================================

/**
 * User flow step.
 */
export const UserFlowStepSchema = z.object({
  /** Step ID */
  id: z.string().min(1),
  /** Step name */
  name: z.string(),
  /** Description of what happens */
  description: z.string(),
  /** Trigger action */
  trigger: z.string(),
  /** Target component/element */
  target: z.string(),
  /** Expected outcome */
  outcome: z.string(),
  /** Next step ID (if linear flow) */
  nextStepId: z.string().optional(),
  /** Alternative paths */
  alternatives: z.array(z.object({
    condition: z.string(),
    nextStepId: z.string(),
  })).optional(),
});
export type UserFlowStep = z.infer<typeof UserFlowStepSchema>;

/**
 * Interaction type classification.
 */
export const InteractionTypeSchema = z.enum([
  'click',
  'hover',
  'focus',
  'scroll',
  'drag',
  'swipe',
  'pinch',
  'long-press',
  'keyboard',
  'voice',
  'gesture',
]);
export type InteractionType = z.infer<typeof InteractionTypeSchema>;

/**
 * Interaction specification.
 */
export const InteractionSpecSchema = z.object({
  /** Interaction ID */
  id: z.string().min(1),
  /** Interaction type */
  type: InteractionTypeSchema,
  /** Target element/component */
  target: z.string(),
  /** Trigger description */
  trigger: z.string(),
  /** Response/feedback */
  response: z.string(),
  /** Associated animation ID */
  animationId: z.string().optional(),
  /** Accessibility considerations */
  accessibility: z.object({
    keyboardEquivalent: z.string().optional(),
    screenReaderAnnouncement: z.string().optional(),
    focusManagement: z.string().optional(),
  }).optional(),
});
export type InteractionSpec = z.infer<typeof InteractionSpecSchema>;

/**
 * Navigation pattern type.
 */
export const NavPatternTypeSchema = z.enum([
  'top-bar',           // Horizontal top navigation
  'side-drawer',       // Slide-out side navigation
  'bottom-bar',        // Bottom navigation (mobile)
  'hamburger',         // Hamburger menu
  'tabs',              // Tab navigation
  'breadcrumbs',       // Breadcrumb navigation
  'mega-menu',         // Large dropdown menu
  'contextual',        // Context-sensitive navigation
  'sticky',            // Sticky/fixed navigation
  'progressive',       // Progressive disclosure navigation
]);
export type NavPatternType = z.infer<typeof NavPatternTypeSchema>;

/**
 * Navigation pattern specification.
 */
export const NavPatternSchema = z.object({
  /** Primary navigation type */
  primary: NavPatternTypeSchema,
  /** Secondary navigation type */
  secondary: NavPatternTypeSchema.optional(),
  /** Mobile navigation type */
  mobile: NavPatternTypeSchema,
  /** Navigation items */
  items: z.array(z.object({
    label: z.string(),
    href: z.string(),
    icon: z.string().optional(),
    children: z.array(z.object({
      label: z.string(),
      href: z.string(),
    })).optional(),
    badge: z.string().optional(),
    highlighted: z.boolean().default(false),
  })),
  /** Sticky behavior */
  sticky: z.boolean().default(false),
  /** Transparent on hero */
  transparentOnHero: z.boolean().default(false),
  /** Search integration */
  hasSearch: z.boolean().default(false),
  /** CTA button in nav */
  ctaButton: z.object({
    label: z.string(),
    href: z.string(),
    variant: z.enum(['primary', 'secondary', 'outline']),
  }).optional(),
});
export type NavPattern = z.infer<typeof NavPatternSchema>;

/**
 * Accessibility feature specification.
 */
export const A11yFeatureSchema = z.object({
  /** Feature type */
  type: z.enum([
    'skip-link',
    'focus-indicator',
    'aria-labels',
    'keyboard-nav',
    'screen-reader',
    'color-contrast',
    'reduced-motion',
    'text-scaling',
    'captions',
    'alt-text',
  ]),
  /** Implementation status */
  status: z.enum(['implemented', 'planned', 'not-applicable']),
  /** Implementation details */
  details: z.string().optional(),
  /** Related component IDs */
  componentIds: z.array(z.string()).optional(),
});
export type A11yFeature = z.infer<typeof A11yFeatureSchema>;

/**
 * Complete UX specification.
 */
export const UXSpecSchema = z.object({
  /** User flows for this page */
  userFlows: z.array(UserFlowStepSchema),
  /** Interaction specifications */
  interactions: z.array(InteractionSpecSchema),
  /** Navigation pattern */
  navigation: NavPatternSchema,
  /** Accessibility features */
  accessibilityFeatures: z.array(A11yFeatureSchema),
  /** Loading states */
  loadingStates: z.object({
    initial: z.enum(['skeleton', 'spinner', 'progressive', 'instant']),
    navigation: z.enum(['full-page', 'partial', 'instant']),
    data: z.enum(['skeleton', 'spinner', 'placeholder', 'optimistic']),
  }).optional(),
  /** Error states */
  errorStates: z.object({
    notFound: z.string().optional(),
    serverError: z.string().optional(),
    networkError: z.string().optional(),
    validationError: z.string().optional(),
  }).optional(),
  /** Empty states */
  emptyStates: z.object({
    noData: z.string().optional(),
    noResults: z.string().optional(),
    emptyList: z.string().optional(),
  }).optional(),
  /** UX rationale */
  rationale: z.string().optional(),
});
export type UXSpec = z.infer<typeof UXSpecSchema>;

// =============================================================================
// Animation Specification Types
// =============================================================================

/**
 * Animation easing function.
 */
export const EasingFunctionSchema = z.enum([
  'linear',
  'ease',
  'ease-in',
  'ease-out',
  'ease-in-out',
  'spring',
  'bounce',
  'elastic',
  'custom',
]);
export type EasingFunction = z.infer<typeof EasingFunctionSchema>;

/**
 * Page transition specification.
 */
export const TransitionSpecSchema = z.object({
  /** Transition ID */
  id: z.string().min(1),
  /** Transition name */
  name: z.string(),
  /** Transition type */
  type: z.enum(['fade', 'slide', 'scale', 'flip', 'morph', 'custom']),
  /** Duration in milliseconds */
  duration: z.number().int().min(0).default(300),
  /** Easing function */
  easing: EasingFunctionSchema,
  /** Custom cubic-bezier (if easing is 'custom') */
  customEasing: z.string().optional(),
  /** Delay in milliseconds */
  delay: z.number().int().min(0).default(0),
  /** Direction (for slide transitions) */
  direction: z.enum(['left', 'right', 'up', 'down']).optional(),
  /** CSS/Framer Motion code */
  code: z.string().optional(),
});
export type TransitionSpec = z.infer<typeof TransitionSpecSchema>;

/**
 * Micro-interaction animation.
 */
export const MicroAnimationSpecSchema = z.object({
  /** Animation ID */
  id: z.string().min(1),
  /** Animation name */
  name: z.string(),
  /** Target component/element */
  target: z.string(),
  /** Trigger event */
  trigger: InteractionTypeSchema,
  /** Animation properties */
  properties: z.array(z.object({
    property: z.string(),
    from: z.string(),
    to: z.string(),
  })),
  /** Duration in milliseconds */
  duration: z.number().int().min(0),
  /** Easing function */
  easing: EasingFunctionSchema,
  /** Custom easing */
  customEasing: z.string().optional(),
  /** Repeat behavior */
  repeat: z.enum(['once', 'loop', 'alternate']).default('once'),
  /** Play state */
  playState: z.enum(['running', 'paused']).default('running'),
  /** CSS/JS code */
  code: z.string().optional(),
});
export type MicroAnimationSpec = z.infer<typeof MicroAnimationSpecSchema>;

/**
 * Scroll-based animation.
 */
export const ScrollAnimationSpecSchema = z.object({
  /** Animation ID */
  id: z.string().min(1),
  /** Animation name */
  name: z.string(),
  /** Target element/section */
  target: z.string(),
  /** Animation type */
  type: z.enum([
    'fade-in',
    'slide-in',
    'scale-in',
    'parallax',
    'reveal',
    'counter',
    'progress',
    'sticky',
    'custom',
  ]),
  /** Trigger point (viewport percentage) */
  triggerPoint: z.number().min(0).max(100).default(20),
  /** Scroll direction */
  direction: z.enum(['up', 'down', 'both']).default('down'),
  /** Duration in milliseconds (or 'scroll-linked') */
  duration: z.union([z.number().int().min(0), z.literal('scroll-linked')]),
  /** Easing function */
  easing: EasingFunctionSchema,
  /** Custom easing */
  customEasing: z.string().optional(),
  /** Offset from trigger */
  offset: z.number().default(0),
  /** Code implementation */
  code: z.string().optional(),
});
export type ScrollAnimationSpec = z.infer<typeof ScrollAnimationSpecSchema>;

/**
 * Loading animation specification.
 */
export const LoadingSpecSchema = z.object({
  /** Loading spec ID */
  id: z.string().min(1),
  /** Loading type */
  type: z.enum(['spinner', 'skeleton', 'progress', 'pulse', 'dots', 'custom']),
  /** Target area */
  target: z.string(),
  /** Duration hint (for progress-type) */
  estimatedDuration: z.number().int().min(0).optional(),
  /** Color/theme */
  color: z.string().optional(),
  /** Size */
  size: z.enum(['sm', 'md', 'lg']).default('md'),
  /** Custom implementation */
  code: z.string().optional(),
});
export type LoadingSpec = z.infer<typeof LoadingSpecSchema>;

/**
 * Complete animation specification.
 */
export const AnimationSpecSchema = z.object({
  /** Page transitions */
  pageTransitions: z.array(TransitionSpecSchema),
  /** Micro-interactions */
  microInteractions: z.array(MicroAnimationSpecSchema),
  /** Scroll animations */
  scrollAnimations: z.array(ScrollAnimationSpecSchema),
  /** Loading states */
  loadingStates: z.array(LoadingSpecSchema),
  /** Global animation settings */
  globalSettings: z.object({
    /** Respect prefers-reduced-motion */
    respectReducedMotion: z.boolean().default(true),
    /** Default duration */
    defaultDuration: z.number().int().min(0).default(300),
    /** Default easing */
    defaultEasing: EasingFunctionSchema.default('ease-out'),
    /** Animation library hint */
    libraryHint: z.enum(['css', 'framer-motion', 'gsap', 'lottie', 'custom']).optional(),
  }).optional(),
  /** Animation rationale */
  rationale: z.string().optional(),
});
export type AnimationSpec = z.infer<typeof AnimationSpecSchema>;

// =============================================================================
// Content Specification Types
// =============================================================================

/**
 * Copy block for text content.
 */
export const CopyBlockSchema = z.object({
  /** Block ID */
  id: z.string().min(1),
  /** Block type */
  type: z.enum([
    'headline',
    'subheadline',
    'tagline',
    'body',
    'bullet-point',
    'cta-text',
    'label',
    'placeholder',
    'error-message',
    'success-message',
    'tooltip',
    'caption',
    'quote',
    'statistic',
    'custom',
  ]),
  /** The actual text content */
  content: z.string(),
  /** Alternative versions for A/B testing */
  alternatives: z.array(z.string()).optional(),
  /** Associated component ID */
  componentId: z.string().optional(),
  /** Section ID where this appears */
  sectionId: z.string(),
  /** Character count */
  characterCount: z.number().int().nonnegative(),
  /** Reading time estimate (seconds) */
  readingTime: z.number().int().nonnegative().optional(),
  /** SEO relevance */
  seoRelevance: z.enum(['primary', 'secondary', 'supporting', 'none']).optional(),
  /** Source (from copy analysis or new) */
  source: z.enum(['existing', 'rewritten', 'new']).default('new'),
});
export type CopyBlock = z.infer<typeof CopyBlockSchema>;

/**
 * Image asset specification.
 */
export const ImageAssetSchema = z.object({
  /** Asset ID */
  id: z.string().min(1),
  /** Asset name */
  name: z.string(),
  /** Purpose */
  purpose: z.enum([
    'hero',
    'feature',
    'product',
    'background',
    'icon',
    'avatar',
    'logo',
    'illustration',
    'screenshot',
    'photo',
    'decorative',
    'social-proof',
    'custom',
  ]),
  /** Generation prompt (for AI generation) */
  generationPrompt: z.string().optional(),
  /** Model hint for generation */
  modelHint: AssetModelHintSchema.default('manual'),
  /** Alt text */
  altText: z.string(),
  /** Dimensions */
  dimensions: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    aspectRatio: z.string().optional(),
  }),
  /** File format */
  format: z.enum(['jpg', 'png', 'webp', 'svg', 'gif', 'avif']).default('webp'),
  /** Compression quality (0-100) */
  quality: z.number().int().min(0).max(100).default(85),
  /** Responsive sizes */
  responsiveSizes: z.array(z.object({
    breakpoint: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  })).optional(),
  /** Placeholder */
  placeholder: z.enum(['blur', 'solid', 'none']).default('blur'),
  /** Associated component ID */
  componentId: z.string().optional(),
  /** Section ID */
  sectionId: z.string(),
  /** Existing path (if using existing asset) */
  existingPath: z.string().optional(),
  /** Generated path (after generation) */
  generatedPath: z.string().optional(),
  /** Generation status */
  status: z.enum(['pending', 'generating', 'generated', 'failed', 'existing']).default('pending'),
});
export type ImageAsset = z.infer<typeof ImageAssetSchema>;

/**
 * Video asset specification.
 */
export const VideoAssetSchema = z.object({
  /** Asset ID */
  id: z.string().min(1),
  /** Asset name */
  name: z.string(),
  /** Purpose */
  purpose: z.enum([
    'hero-background',
    'product-demo',
    'testimonial',
    'explainer',
    'ambient',
    'tutorial',
    'case-study',
    'social-proof',
    'custom',
  ]),
  /** Generation prompt (for AI generation) */
  generationPrompt: z.string().optional(),
  /** Model hint for generation */
  modelHint: AssetModelHintSchema.default('veo-3.1'),
  /** Duration in seconds */
  duration: z.number().positive(),
  /** Dimensions */
  dimensions: z.object({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    aspectRatio: z.string().optional(),
  }),
  /** File format */
  format: z.enum(['mp4', 'webm', 'mov']).default('mp4'),
  /** Autoplay */
  autoplay: z.boolean().default(false),
  /** Loop */
  loop: z.boolean().default(false),
  /** Muted */
  muted: z.boolean().default(true),
  /** Has audio */
  hasAudio: z.boolean().default(false),
  /** Poster image ID */
  posterImageId: z.string().optional(),
  /** Captions/subtitles */
  captions: z.array(z.object({
    language: z.string(),
    label: z.string(),
    src: z.string(),
  })).optional(),
  /** Associated component ID */
  componentId: z.string().optional(),
  /** Section ID */
  sectionId: z.string(),
  /** Existing path */
  existingPath: z.string().optional(),
  /** Generated path */
  generatedPath: z.string().optional(),
  /** Generation status */
  status: z.enum(['pending', 'generating', 'generated', 'failed', 'existing']).default('pending'),
});
export type VideoAsset = z.infer<typeof VideoAssetSchema>;

/**
 * Icon specification.
 */
export const IconSpecSchema = z.object({
  /** Icon ID */
  id: z.string().min(1),
  /** Icon name */
  name: z.string(),
  /** Icon library */
  library: z.enum(['heroicons', 'lucide', 'phosphor', 'feather', 'custom', 'emoji']),
  /** Icon identifier in library */
  identifier: z.string(),
  /** Size */
  size: z.enum(['xs', 'sm', 'md', 'lg', 'xl']).default('md'),
  /** Color (or 'currentColor') */
  color: z.string().default('currentColor'),
  /** Associated component ID */
  componentId: z.string().optional(),
});
export type IconSpec = z.infer<typeof IconSpecSchema>;

/**
 * Complete content specification.
 */
export const ContentSpecSchema = z.object({
  /** All copy blocks */
  copy: z.array(CopyBlockSchema),
  /** All image assets */
  images: z.array(ImageAssetSchema),
  /** All video assets */
  videos: z.array(VideoAssetSchema),
  /** All icons */
  icons: z.array(IconSpecSchema),
  /** Content rationale */
  rationale: z.string().optional(),
});
export type ContentSpec = z.infer<typeof ContentSpecSchema>;

// =============================================================================
// Feedback and Collaboration Types
// =============================================================================

/**
 * Feedback annotation position.
 */
export const AnnotationPositionSchema = z.object({
  /** X coordinate (percentage) */
  x: z.number().min(0).max(100),
  /** Y coordinate (percentage) */
  y: z.number().min(0).max(100),
  /** Target element selector (optional) */
  selector: z.string().optional(),
  /** Target component ID (optional) */
  componentId: z.string().optional(),
  /** Target section ID (optional) */
  sectionId: z.string().optional(),
  /** Breakpoint when annotation was made */
  breakpoint: z.string().optional(),
});
export type AnnotationPosition = z.infer<typeof AnnotationPositionSchema>;

/**
 * Feedback comment.
 */
export const FeedbackCommentSchema = z.object({
  /** Comment ID */
  id: z.string().min(1),
  /** Comment text */
  text: z.string(),
  /** Author name */
  author: z.string(),
  /** Author email (optional) */
  authorEmail: z.string().email().optional(),
  /** Timestamp */
  timestamp: z.string().datetime(),
  /** Comment type */
  type: z.enum(['general', 'issue', 'suggestion', 'question', 'approval']),
  /** Priority */
  priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  /** Status */
  status: z.enum(['open', 'resolved', 'wont-fix', 'deferred']).default('open'),
  /** Position on page (for pinned comments) */
  position: AnnotationPositionSchema.optional(),
  /** Parent comment ID (for replies) */
  parentId: z.string().optional(),
  /** Attachments */
  attachments: z.array(z.object({
    name: z.string(),
    url: z.string(),
    type: z.string(),
  })).optional(),
});
export type FeedbackComment = z.infer<typeof FeedbackCommentSchema>;

/**
 * Feedback thread.
 */
export const FeedbackThreadSchema = z.object({
  /** Thread ID */
  id: z.string().min(1),
  /** Root comment */
  rootComment: FeedbackCommentSchema,
  /** Reply comments */
  replies: z.array(FeedbackCommentSchema),
  /** Thread status */
  status: z.enum(['open', 'resolved', 'wont-fix']),
  /** Last activity timestamp */
  lastActivity: z.string().datetime(),
  /** Target scope */
  scope: z.object({
    type: z.enum(['page', 'section', 'component', 'general']),
    targetId: z.string().optional(),
  }),
});
export type FeedbackThread = z.infer<typeof FeedbackThreadSchema>;

// =============================================================================
// Version History Types
// =============================================================================

/**
 * Design version snapshot.
 */
export const DesignVersionSchema = z.object({
  /** Version number */
  version: z.number().int().min(1),
  /** Version label */
  label: z.string().optional(),
  /** Timestamp */
  timestamp: z.string().datetime(),
  /** Author */
  author: z.string().optional(),
  /** Change summary */
  summary: z.string(),
  /** Regeneration scope (if regenerated) */
  regenerationScope: RegenerationScopeSchema.optional(),
  /** Feedback that triggered regeneration */
  triggeringFeedbackId: z.string().optional(),
  /** Snapshot of full design spec (stored separately) */
  snapshotId: z.string(),
  /** Diff from previous version */
  diffSummary: z.object({
    layoutChanges: z.number().int().min(0),
    uiChanges: z.number().int().min(0),
    uxChanges: z.number().int().min(0),
    animationChanges: z.number().int().min(0),
    contentChanges: z.number().int().min(0),
  }).optional(),
});
export type DesignVersion = z.infer<typeof DesignVersionSchema>;

// =============================================================================
// Main Page Design Specification
// =============================================================================

/**
 * Complete page design specification.
 * This is the main output of the Page Design Agent.
 */
export const PageDesignSpecSchema = z.object({
  /** Unique page design ID */
  id: z.string().min(1),
  /** Reference to sitemap page */
  sitemapPagePath: z.string(),
  /** Run ID this design belongs to */
  runId: z.string(),

  // Sitemap context (copied for reference)
  /** Page title */
  title: z.string(),
  /** Page description */
  description: z.string().optional(),
  /** Page type */
  pageType: RouteTypeSchema,
  /** Page purpose */
  purpose: z.string(),

  // Design specifications
  /** Layout specification */
  layout: LayoutSpecSchema,
  /** UI design specification */
  ui: UISpecSchema,
  /** UX design specification */
  ux: UXSpecSchema,
  /** Animation specification */
  animation: AnimationSpecSchema,
  /** Content specification */
  content: ContentSpecSchema,

  // Metadata
  /** Design status */
  status: PageDesignStatusSchema,
  /** Version number */
  version: z.number().int().min(1).default(1),
  /** Version history */
  versionHistory: z.array(DesignVersionSchema),
  /** Feedback threads */
  feedback: z.array(FeedbackThreadSchema),

  // Timestamps
  /** Generation timestamp */
  generatedAt: z.string().datetime(),
  /** Last modified timestamp */
  lastModifiedAt: z.string().datetime(),
  /** Approved timestamp (if approved) */
  approvedAt: z.string().datetime().optional(),

  // Preview
  /** Preview URL (when generated) */
  previewUrl: z.string().optional(),
  /** Preview screenshot paths/data URLs */
  previewScreenshots: z.object({
    desktop: z.string().optional(),
    tablet: z.string().optional(),
    mobile: z.string().optional(),
    generatedAt: z.string().datetime().optional(),
  }).optional(),

  // Generation context
  /** AI model used for generation */
  generatedBy: z.string().optional(),
  /** Generation prompt used */
  generationPrompt: z.string().optional(),
  /** Source phase outputs used */
  sourcePhases: z.array(z.string()).optional(),

  // Scores and metrics
  /** Design quality scores */
  scores: z.object({
    layoutScore: z.number().min(0).max(100).optional(),
    uiScore: z.number().min(0).max(100).optional(),
    uxScore: z.number().min(0).max(100).optional(),
    accessibilityScore: z.number().min(0).max(100).optional(),
    performanceScore: z.number().min(0).max(100).optional(),
    overallScore: z.number().min(0).max(100).optional(),
  }).optional(),

  /** Design rationale */
  rationale: z.string().optional(),
});
export type PageDesignSpec = z.infer<typeof PageDesignSpecSchema>;

// =============================================================================
// Page Designer Dashboard Types
// =============================================================================

/**
 * Page design summary for dashboard listing.
 */
export const PageDesignSummarySchema = z.object({
  /** Page design ID */
  id: z.string(),
  /** Sitemap page path */
  sitemapPagePath: z.string(),
  /** Page title */
  title: z.string(),
  /** Page type */
  pageType: RouteTypeSchema,
  /** Design status */
  status: PageDesignStatusSchema,
  /** Version number */
  version: z.number().int().min(1),
  /** Overall score */
  overallScore: z.number().min(0).max(100).optional(),
  /** Open feedback count */
  openFeedbackCount: z.number().int().min(0),
  /** Preview thumbnail URL */
  thumbnailUrl: z.string().optional(),
  /** Last modified */
  lastModifiedAt: z.string().datetime(),
});
export type PageDesignSummary = z.infer<typeof PageDesignSummarySchema>;

/**
 * Page designer dashboard state.
 */
export const PageDesignerDashboardStateSchema = z.object({
  /** Run ID */
  runId: z.string(),
  /** All page design summaries */
  pages: z.array(PageDesignSummarySchema),
  /** Overall progress */
  progress: z.object({
    total: z.number().int().min(0),
    pending: z.number().int().min(0),
    generating: z.number().int().min(0),
    draft: z.number().int().min(0),
    feedback: z.number().int().min(0),
    approved: z.number().int().min(0),
    exported: z.number().int().min(0),
  }),
  /** Selected page ID (for editing) */
  selectedPageId: z.string().optional(),
  /** View mode */
  viewMode: z.enum(['grid', 'list', 'kanban']).default('grid'),
  /** Filter status */
  filterStatus: PageDesignStatusSchema.optional(),
  /** Sort by */
  sortBy: z.enum(['title', 'status', 'lastModified', 'score']).default('title'),
});
export type PageDesignerDashboardState = z.infer<typeof PageDesignerDashboardStateSchema>;

// =============================================================================
// Regeneration Request Types
// =============================================================================

/**
 * Regeneration request.
 */
export const RegenerationRequestSchema = z.object({
  /** Request ID */
  id: z.string().min(1),
  /** Page design ID */
  pageDesignId: z.string(),
  /** Regeneration scope */
  scope: RegenerationScopeSchema,
  /** Specific section ID (if scope is 'section') */
  targetSectionId: z.string().optional(),
  /** User instructions */
  instructions: z.string(),
  /** Keep elements (IDs to preserve) */
  keepElements: z.array(z.string()).optional(),
  /** Reference feedback IDs */
  feedbackIds: z.array(z.string()).optional(),
  /** Timestamp */
  requestedAt: z.string().datetime(),
  /** Requested by */
  requestedBy: z.string().optional(),
  /** Status */
  status: z.enum(['pending', 'processing', 'completed', 'failed']).default('pending'),
  /** Result (if completed) */
  result: z.object({
    newVersion: z.number().int().min(1),
    changesSummary: z.string(),
    completedAt: z.string().datetime(),
  }).optional(),
  /** Error (if failed) */
  error: z.string().optional(),
});
export type RegenerationRequest = z.infer<typeof RegenerationRequestSchema>;

// =============================================================================
// Export Types
// =============================================================================

/**
 * Export format options.
 */
export const ExportFormatSchema = z.enum([
  'react-nextjs',      // React/Next.js components
  'react-vite',        // React with Vite
  'html-tailwind',     // Static HTML with Tailwind
  'figma',             // Figma design file
  'design-tokens',     // Design tokens JSON
  'style-guide',       // Style guide documentation
  'storybook',         // Storybook stories
]);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;

/**
 * Export request.
 */
export const ExportRequestSchema = z.object({
  /** Request ID */
  id: z.string().min(1),
  /** Page design IDs to export */
  pageDesignIds: z.array(z.string()),
  /** Export format */
  format: ExportFormatSchema,
  /** Include assets */
  includeAssets: z.boolean().default(true),
  /** Include animations */
  includeAnimations: z.boolean().default(true),
  /** Timestamp */
  requestedAt: z.string().datetime(),
  /** Status */
  status: z.enum(['pending', 'processing', 'completed', 'failed']).default('pending'),
  /** Output path (if completed) */
  outputPath: z.string().optional(),
  /** Download URL (if completed) */
  downloadUrl: z.string().optional(),
  /** Error (if failed) */
  error: z.string().optional(),
});
export type ExportRequest = z.infer<typeof ExportRequestSchema>;

// =============================================================================
// Final Approval Types (Phase 8)
// =============================================================================

/**
 * Approval status for a page.
 */
export const PageApprovalStatusSchema = z.enum([
  'pending-review',
  'changes-requested',
  'approved',
  'rejected',
]);
export type PageApprovalStatus = z.infer<typeof PageApprovalStatusSchema>;

/**
 * Page approval record.
 */
export const PageApprovalSchema = z.object({
  /** Page design ID */
  pageDesignId: z.string(),
  /** Approval status */
  status: PageApprovalStatusSchema,
  /** Reviewer name */
  reviewer: z.string().optional(),
  /** Review comments */
  comments: z.string().optional(),
  /** Timestamp */
  timestamp: z.string().datetime(),
  /** Version approved */
  approvedVersion: z.number().int().min(1).optional(),
});
export type PageApproval = z.infer<typeof PageApprovalSchema>;

/**
 * Final approval phase state.
 */
export const FinalApprovalStateSchema = z.object({
  /** Run ID */
  runId: z.string(),
  /** Page approvals */
  pageApprovals: z.array(PageApprovalSchema),
  /** Overall status */
  overallStatus: z.enum(['in-progress', 'all-approved', 'has-rejections']),
  /** Ready for export */
  readyForExport: z.boolean(),
  /** Export requests */
  exportRequests: z.array(ExportRequestSchema),
  /** Timestamp */
  lastUpdated: z.string().datetime(),
});
export type FinalApprovalState = z.infer<typeof FinalApprovalStateSchema>;

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Creates a new page design spec with defaults.
 */
export function createPageDesignSpec(
  sitemapPagePath: string,
  runId: string,
  title: string,
  pageType: z.infer<typeof RouteTypeSchema>,
  options?: Partial<Omit<PageDesignSpec, 'id' | 'sitemapPagePath' | 'runId' | 'title' | 'pageType'>>
): PageDesignSpec {
  const now = new Date().toISOString();
  return PageDesignSpecSchema.parse({
    id: `pd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    sitemapPagePath,
    runId,
    title,
    pageType,
    purpose: options?.purpose || '',
    status: 'pending',
    version: 1,
    versionHistory: [],
    feedback: [],
    generatedAt: now,
    lastModifiedAt: now,
    layout: options?.layout || {
      type: 'hero-sections',
      sections: [],
      breakpoints: [
        { name: 'mobile', minWidth: 0, maxWidth: 639, columns: 4 },
        { name: 'tablet', minWidth: 640, maxWidth: 1023, columns: 8 },
        { name: 'desktop', minWidth: 1024, columns: 12 },
      ],
    },
    ui: options?.ui || {
      colorScheme: { primary: [], neutrals: [], semantic: [], mode: 'light' },
      typography: {
        headingFont: { family: 'Inter', category: 'sans-serif', weights: [400, 500, 600, 700], source: 'google-fonts', fallbacks: ['system-ui', 'sans-serif'] },
        bodyFont: { family: 'Inter', category: 'sans-serif', weights: [400, 500], source: 'google-fonts', fallbacks: ['system-ui', 'sans-serif'] },
        scale: [],
        baseFontSize: '16px',
        scaleRatio: 1.25,
      },
      spacing: {
        baseUnit: '4px',
        scale: {},
        tokens: {
          sectionGap: '4rem',
          componentGap: '2rem',
          elementGap: '1rem',
          containerPadding: '1rem',
          cardPadding: '1.5rem',
          buttonPadding: '0.75rem 1.5rem',
          inputPadding: '0.75rem 1rem',
        },
      },
      components: [],
    },
    ux: options?.ux || {
      userFlows: [],
      interactions: [],
      navigation: {
        primary: 'top-bar',
        mobile: 'hamburger',
        items: [],
        sticky: true,
      },
      accessibilityFeatures: [],
    },
    animation: options?.animation || {
      pageTransitions: [],
      microInteractions: [],
      scrollAnimations: [],
      loadingStates: [],
    },
    content: options?.content || {
      copy: [],
      images: [],
      videos: [],
      icons: [],
    },
    ...options,
  });
}

/**
 * Creates a feedback comment.
 */
export function createFeedbackComment(
  text: string,
  author: string,
  type: z.infer<typeof FeedbackCommentSchema>['type'],
  options?: Partial<Omit<FeedbackComment, 'id' | 'text' | 'author' | 'type' | 'timestamp'>>
): FeedbackComment {
  return FeedbackCommentSchema.parse({
    id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    text,
    author,
    type,
    timestamp: new Date().toISOString(),
    status: 'open',
    ...options,
  });
}

/**
 * Creates a regeneration request.
 */
export function createRegenerationRequest(
  pageDesignId: string,
  scope: RegenerationScope,
  instructions: string,
  options?: Partial<Omit<RegenerationRequest, 'id' | 'pageDesignId' | 'scope' | 'instructions' | 'requestedAt' | 'status'>>
): RegenerationRequest {
  return RegenerationRequestSchema.parse({
    id: `rr-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    pageDesignId,
    scope,
    instructions,
    requestedAt: new Date().toISOString(),
    status: 'pending',
    ...options,
  });
}
