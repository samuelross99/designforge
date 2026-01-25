/**
 * DesignForge Section Content Types
 *
 * Structured types for extracted section content.
 * Used by the section content extractor and page content builder.
 *
 * @module designforge/lib/types/section-content
 */

import { z } from 'zod';

// =============================================================================
// Section Types
// =============================================================================

export const SectionTypeSchema = z.enum([
  'hero',
  'stats',
  'features',
  'testimonials',
  'cta',
  'content',
  'team',
  'projects',
  'clients',
  'footer',
  'generic',
]);
export type SectionType = z.infer<typeof SectionTypeSchema>;

// =============================================================================
// Common Section Components
// =============================================================================

export const SectionCTASchema = z.object({
  /** CTA button text */
  text: z.string(),
  /** CTA link href */
  href: z.string(),
  /** Button variant for styling */
  variant: z.enum(['primary', 'secondary', 'outline']).optional(),
});
export type SectionCTA = z.infer<typeof SectionCTASchema>;

export const SectionImageSchema = z.object({
  /** Original image source URL */
  src: z.string(),
  /** Image alt text */
  alt: z.string(),
  /** Local path after asset download (e.g., /assets/images/abc.jpg) */
  localPath: z.string().optional(),
  /** Image width if available */
  width: z.number().optional(),
  /** Image height if available */
  height: z.number().optional(),
});
export type SectionImage = z.infer<typeof SectionImageSchema>;

// =============================================================================
// Section Visual Properties
// =============================================================================

/**
 * Overlay configuration for sections with background images/colors.
 */
export const SectionOverlaySchema = z.object({
  /** Overlay color (e.g., 'rgb(0, 0, 0)' or '#000000') */
  color: z.string(),
  /** Overlay opacity (0-1) */
  opacity: z.number().min(0).max(1),
});
export type SectionOverlay = z.infer<typeof SectionOverlaySchema>;

/**
 * Visual properties common to all section types.
 * Enables pixel-perfect cloning by preserving backgrounds, overlays, and text colors.
 */
export const SectionVisualPropertiesSchema = z.object({
  /** Background image for the section */
  backgroundImage: SectionImageSchema.optional(),
  /** Background color (CSS color value) */
  backgroundColor: z.string().optional(),
  /** Background gradient (CSS gradient value) */
  backgroundGradient: z.string().optional(),
  /** Overlay on top of background */
  overlay: SectionOverlaySchema.optional(),
  /** Text color mode based on background - 'light' for dark backgrounds, 'dark' for light backgrounds */
  textColor: z.enum(['light', 'dark']).optional(),
  /** Custom text color (CSS color value) if not light/dark */
  customTextColor: z.string().optional(),
  /** Whether the section has a full-bleed (edge-to-edge) background */
  fullBleed: z.boolean().optional(),
});
export type SectionVisualProperties = z.infer<typeof SectionVisualPropertiesSchema>;

// =============================================================================
// Hero Section
// =============================================================================

export const HeroSectionSchema = z.object({
  type: z.literal('hero'),
  /** Main headline */
  title: z.string(),
  /** Supporting subtitle/description */
  subtitle: z.string().optional(),
  /** Primary CTA button */
  cta: SectionCTASchema.optional(),
  /** Secondary CTA button */
  secondaryCta: SectionCTASchema.optional(),
  /** Background image */
  backgroundImage: SectionImageSchema.optional(),
  /** Background video URL */
  backgroundVideo: z.string().optional(),
  /** Foreground/hero image */
  heroImage: SectionImageSchema.optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type HeroSection = z.infer<typeof HeroSectionSchema>;

// =============================================================================
// Stats Section
// =============================================================================

export const StatItemSchema = z.object({
  /** Numeric value (e.g., "50+", "1000", "99%") */
  value: z.string(),
  /** Description label */
  label: z.string(),
  /** Optional suffix (e.g., "+", "%", "K") */
  suffix: z.string().optional(),
});
export type StatItem = z.infer<typeof StatItemSchema>;

export const StatsSectionSchema = z.object({
  type: z.literal('stats'),
  /** Optional section title */
  title: z.string().optional(),
  /** Stat items */
  items: z.array(StatItemSchema),
}).merge(SectionVisualPropertiesSchema.partial());
export type StatsSection = z.infer<typeof StatsSectionSchema>;

// =============================================================================
// Features Section
// =============================================================================

export const FeatureItemSchema = z.object({
  /** Feature title */
  title: z.string(),
  /** Feature description */
  description: z.string(),
  /** Icon identifier or SVG */
  icon: z.string().optional(),
  /** Feature image */
  image: SectionImageSchema.optional(),
  /** Link if feature is clickable */
  href: z.string().optional(),
});
export type FeatureItem = z.infer<typeof FeatureItemSchema>;

export const FeaturesSectionSchema = z.object({
  type: z.literal('features'),
  /** Section title */
  title: z.string().optional(),
  /** Section subtitle */
  subtitle: z.string().optional(),
  /** Feature items */
  items: z.array(FeatureItemSchema),
  /** Layout style */
  layout: z.enum(['grid', 'list', 'cards', 'icons']).optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type FeaturesSection = z.infer<typeof FeaturesSectionSchema>;

// =============================================================================
// Testimonials Section
// =============================================================================

export const TestimonialItemSchema = z.object({
  /** Quote text */
  quote: z.string(),
  /** Author name */
  author: z.string(),
  /** Author role/title */
  role: z.string().optional(),
  /** Company name */
  company: z.string().optional(),
  /** Author avatar image */
  avatar: SectionImageSchema.optional(),
  /** Rating (1-5) */
  rating: z.number().min(1).max(5).optional(),
});
export type TestimonialItem = z.infer<typeof TestimonialItemSchema>;

export const TestimonialsSectionSchema = z.object({
  type: z.literal('testimonials'),
  /** Section title */
  title: z.string().optional(),
  /** Testimonial items */
  items: z.array(TestimonialItemSchema),
  /** Display style */
  style: z.enum(['carousel', 'grid', 'featured']).optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type TestimonialsSection = z.infer<typeof TestimonialsSectionSchema>;

// =============================================================================
// CTA Section
// =============================================================================

export const CTASectionSchema = z.object({
  type: z.literal('cta'),
  /** CTA headline */
  title: z.string(),
  /** Supporting text */
  subtitle: z.string().optional(),
  /** Primary CTA button */
  cta: SectionCTASchema,
  /** Secondary CTA button */
  secondaryCta: SectionCTASchema.optional(),
  /** Background color or style (deprecated, use backgroundColor) */
  background: z.string().optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type CTASection = z.infer<typeof CTASectionSchema>;

// =============================================================================
// Content Section (generic text content)
// =============================================================================

export const ContentSectionSchema = z.object({
  type: z.literal('content'),
  /** Section title */
  title: z.string().optional(),
  /** Content blocks (paragraphs, lists, etc.) */
  content: z.array(z.object({
    type: z.enum(['paragraph', 'heading', 'list', 'quote', 'image']),
    text: z.string().optional(),
    items: z.array(z.string()).optional(),
    image: SectionImageSchema.optional(),
  })),
}).merge(SectionVisualPropertiesSchema.partial());
export type ContentSection = z.infer<typeof ContentSectionSchema>;

// =============================================================================
// Team Section
// =============================================================================

export const TeamMemberSchema = z.object({
  /** Member name */
  name: z.string(),
  /** Role/title */
  role: z.string().optional(),
  /** Bio/description */
  bio: z.string().optional(),
  /** Photo */
  photo: SectionImageSchema.optional(),
  /** Social links */
  social: z.array(z.object({
    platform: z.string(),
    href: z.string(),
  })).optional(),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const TeamSectionSchema = z.object({
  type: z.literal('team'),
  /** Section title */
  title: z.string().optional(),
  /** Subtitle */
  subtitle: z.string().optional(),
  /** Team members */
  members: z.array(TeamMemberSchema),
}).merge(SectionVisualPropertiesSchema.partial());
export type TeamSection = z.infer<typeof TeamSectionSchema>;

// =============================================================================
// Projects/Portfolio Section
// =============================================================================

export const ProjectItemSchema = z.object({
  /** Project title */
  title: z.string(),
  /** Project description */
  description: z.string().optional(),
  /** Project image */
  image: SectionImageSchema.optional(),
  /** Category/type */
  category: z.string().optional(),
  /** Link to project detail */
  href: z.string().optional(),
});
export type ProjectItem = z.infer<typeof ProjectItemSchema>;

export const ProjectsSectionSchema = z.object({
  type: z.literal('projects'),
  /** Section title */
  title: z.string().optional(),
  /** Subtitle */
  subtitle: z.string().optional(),
  /** Project items */
  items: z.array(ProjectItemSchema),
}).merge(SectionVisualPropertiesSchema.partial());
export type ProjectsSection = z.infer<typeof ProjectsSectionSchema>;

// =============================================================================
// Clients/Logos Section
// =============================================================================

export const ClientItemSchema = z.object({
  /** Client name */
  name: z.string(),
  /** Client logo */
  logo: SectionImageSchema.optional(),
  /** Client website */
  href: z.string().optional(),
});
export type ClientItem = z.infer<typeof ClientItemSchema>;

export const ClientsSectionSchema = z.object({
  type: z.literal('clients'),
  /** Section title */
  title: z.string().optional(),
  /** Client items */
  items: z.array(ClientItemSchema),
}).merge(SectionVisualPropertiesSchema.partial());
export type ClientsSection = z.infer<typeof ClientsSectionSchema>;

// =============================================================================
// Footer Section
// =============================================================================

export const FooterLinkSchema = z.object({
  /** Link label */
  label: z.string(),
  /** Link href */
  href: z.string(),
});
export type FooterLink = z.infer<typeof FooterLinkSchema>;

export const FooterColumnSchema = z.object({
  /** Column title */
  title: z.string(),
  /** Links in column */
  links: z.array(FooterLinkSchema),
});
export type FooterColumn = z.infer<typeof FooterColumnSchema>;

export const SocialLinkSchema = z.object({
  /** Platform name (e.g., "facebook", "twitter", "linkedin") */
  platform: z.string(),
  /** Profile URL */
  href: z.string(),
  /** Icon identifier */
  icon: z.string().optional(),
});
export type SocialLink = z.infer<typeof SocialLinkSchema>;

export const FooterSectionSchema = z.object({
  type: z.literal('footer'),
  /** Footer logo */
  logo: SectionImageSchema.optional(),
  /** Company tagline */
  tagline: z.string().optional(),
  /** Link columns */
  columns: z.array(FooterColumnSchema),
  /** Social media links */
  social: z.array(SocialLinkSchema).optional(),
  /** Copyright text */
  copyright: z.string().optional(),
  /** Contact info */
  contact: z.object({
    address: z.string().optional(),
    phone: z.string().optional(),
    email: z.string().optional(),
  }).optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type FooterSection = z.infer<typeof FooterSectionSchema>;

// =============================================================================
// Generic Section (fallback)
// =============================================================================

export const GenericSectionSchema = z.object({
  type: z.literal('generic'),
  /** Section title if found */
  title: z.string().optional(),
  /** Raw HTML content */
  html: z.string().optional(),
  /** Extracted text content */
  text: z.string().optional(),
  /** Original selector */
  selector: z.string().optional(),
}).merge(SectionVisualPropertiesSchema.partial());
export type GenericSection = z.infer<typeof GenericSectionSchema>;

// =============================================================================
// Combined Section Type
// =============================================================================

export const StructuredSectionSchema = z.discriminatedUnion('type', [
  HeroSectionSchema,
  StatsSectionSchema,
  FeaturesSectionSchema,
  TestimonialsSectionSchema,
  CTASectionSchema,
  ContentSectionSchema,
  TeamSectionSchema,
  ProjectsSectionSchema,
  ClientsSectionSchema,
  FooterSectionSchema,
  GenericSectionSchema,
]);
export type StructuredSection = z.infer<typeof StructuredSectionSchema>;

// =============================================================================
// Page Content
// =============================================================================

export const PageContentSchema = z.object({
  /** Page sections in display order */
  sections: z.array(StructuredSectionSchema),
  /** Footer section (extracted separately for layout) */
  footer: FooterSectionSchema.optional(),
});
export type PageContent = z.infer<typeof PageContentSchema>;

// =============================================================================
// Extraction Result
// =============================================================================

export interface SectionExtractionResult {
  /** Whether extraction succeeded */
  success: boolean;
  /** Extracted page content */
  data?: PageContent;
  /** Error message if failed */
  error?: string;
  /** Extraction warnings */
  warnings?: string[];
  /** Extraction duration in ms */
  durationMs: number;
}
