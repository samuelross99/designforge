'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dropdown } from './Dropdown';
import { MobileNav, HamburgerButton } from './MobileNav';

interface NavItem {
  id: string;
  label: string;
  href: string;
  isCTA?: boolean;
  children?: NavItem[];
}

interface HeaderProps {
  logo?: {
    src?: string;
    alt?: string;
    text?: string;
    href?: string;
  };
  /** Navigation items (supports nested children for dropdowns) */
  links?: NavItem[];
  /** CTA button text */
  ctaText?: string;
  /** CTA button href */
  ctaHref?: string;
  /** Whether header is sticky */
  isSticky?: boolean;
  /** Mobile menu configuration */
  mobileConfig?: {
    backgroundColor?: string;
    textColor?: string;
  };
}

export function Header({
  logo,
  links = [],
  ctaText,
  ctaHref,
  isSticky = true,
  mobileConfig,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Separate regular links from CTA buttons
  const navLinks = links.filter((link) => !link.isCTA);
  const ctaLink = ctaText && ctaHref
    ? { label: ctaText, href: ctaHref }
    : links.find((link) => link.isCTA)
      ? { label: links.find((link) => link.isCTA)!.label, href: links.find((link) => link.isCTA)!.href }
      : undefined;

  return (
    <>
      <header
        className={`
          ${isSticky ? 'sticky top-0' : 'relative'}
          z-50 border-b border-gray-100 bg-white/80 backdrop-blur-md
        `}
      >
        <div className="container-page">
          <div className="flex h-16 items-center justify-between">
            {/* Logo */}
            <Link href={logo?.href || '/'} className="flex items-center gap-2 flex-shrink-0">
              {logo?.src ? (
                <img
                  src={logo.src}
                  alt={logo.alt || 'Logo'}
                  className="h-8 w-auto"
                />
              ) : (
                <span className="text-xl font-bold text-primary-600">
                  {logo?.text || '{{SITE_NAME}}'}
                </span>
              )}
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-6 lg:gap-8">
              {navLinks.map((link) => {
                // If link has children, render as dropdown
                if (link.children && link.children.length > 0) {
                  return (
                    <Dropdown
                      key={link.id}
                      label={link.label}
                      href={link.href}
                      items={link.children}
                    />
                  );
                }

                // Regular link
                return (
                  <Link
                    key={link.id}
                    href={link.href}
                    className="text-sm font-medium text-gray-600 hover:text-primary-600 transition-colors"
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            {/* Desktop CTA + Mobile Menu Toggle */}
            <div className="flex items-center gap-4">
              {/* Desktop CTA */}
              {ctaLink && (
                <Link
                  href={ctaLink.href}
                  className="hidden md:inline-flex btn btn-primary"
                >
                  {ctaLink.label}
                </Link>
              )}

              {/* Mobile Menu Toggle */}
              <HamburgerButton
                isOpen={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation */}
      <MobileNav
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        items={navLinks}
        cta={ctaLink}
        config={mobileConfig}
      />
    </>
  );
}

/**
 * Default navigation items for template.
 * These can be overridden by passing `links` prop.
 */
export const defaultNavLinks: NavItem[] = [
  { id: 'home', label: 'Home', href: '/' },
  { id: 'about', label: 'About', href: '/about' },
  { id: 'services', label: 'Services', href: '/services' },
  { id: 'contact', label: 'Contact', href: '/contact' },
];
