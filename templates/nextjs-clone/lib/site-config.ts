/**
 * Site Configuration
 *
 * This file is auto-generated with extracted navigation and site data.
 * Do not edit directly - regenerate from source if needed.
 */

export interface NavItem {
  id: string;
  label: string;
  href: string;
  isCTA?: boolean;
  originalClasses?: string;
  children?: NavItem[];
}

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterSection {
  title: string;
  links: FooterLink[];
}

export interface FooterConfig {
  sections?: FooterSection[];
  socialLinks?: Array<{
    platform: string;
    href: string;
  }>;
  copyright?: string;
}

export interface SiteConfig {
  name: string;
  description: string;
  sourceUrl: string;
  logo?: {
    src?: string;
    alt?: string;
    text?: string;
    href?: string;
  };
  navigation: NavItem[];
  cta?: {
    text: string;
    href: string;
  };
  isSticky: boolean;
  mobileConfig?: {
    backgroundColor?: string;
    textColor?: string;
  };
  footer?: FooterConfig;
}

export const siteConfig: SiteConfig = {
  name: '{{SITE_NAME}}',
  description: '{{SITE_DESCRIPTION}}',
  sourceUrl: '{{SOURCE_URL}}',
  logo: {{LOGO_CONFIG}},
  navigation: {{NAV_ITEMS}},
  cta: {{CTA_CONFIG}},
  isSticky: {{IS_STICKY}},
  mobileConfig: {{MOBILE_CONFIG}},
  footer: {{FOOTER_CONFIG}},
};
