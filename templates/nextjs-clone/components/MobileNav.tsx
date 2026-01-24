'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface NavItem {
  id: string;
  label: string;
  href: string;
  children?: NavItem[];
}

interface MobileNavProps {
  /** Whether the menu is open */
  isOpen: boolean;
  /** Callback to close the menu */
  onClose: () => void;
  /** Navigation items */
  items: NavItem[];
  /** CTA button */
  cta?: {
    label: string;
    href: string;
  };
  /** Mobile menu styling */
  config?: {
    backgroundColor?: string;
    textColor?: string;
  };
}

export function MobileNav({ isOpen, onClose, items, cta, config }: MobileNavProps) {
  // Lock body scroll when menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Close on escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen, onClose]);

  const bgColor = config?.backgroundColor || 'bg-white';
  const textColor = config?.textColor || 'text-gray-900';

  // Determine if bgColor is a CSS variable/color value or Tailwind class
  const bgStyle = bgColor.startsWith('#') || bgColor.startsWith('rgb')
    ? { backgroundColor: bgColor }
    : undefined;
  const bgClass = bgStyle ? '' : bgColor;

  const textStyle = textColor.startsWith('#') || textColor.startsWith('rgb')
    ? { color: textColor }
    : undefined;
  const textClass = textStyle ? '' : textColor;

  return (
    <>
      {/* Backdrop */}
      <div
        className={`
          fixed inset-0 z-40 bg-black/50 backdrop-blur-sm
          transition-opacity duration-300
          ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}
        `}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in Panel */}
      <nav
        className={`
          fixed top-0 right-0 bottom-0 z-50 w-full max-w-sm
          transform transition-transform duration-300 ease-out
          ${isOpen ? 'translate-x-0' : 'translate-x-full'}
          ${bgClass}
        `}
        style={bgStyle}
        aria-label="Mobile navigation"
        aria-hidden={!isOpen}
      >
        <div className={`flex flex-col h-full ${textClass}`} style={textStyle}>
          {/* Header with close button */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200/20">
            <span className="text-lg font-semibold">Menu</span>
            <button
              type="button"
              onClick={onClose}
              className="p-2 -m-2 hover:bg-black/5 rounded-full transition-colors"
              aria-label="Close menu"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Navigation Items */}
          <div className="flex-1 overflow-y-auto py-4">
            <ul className="space-y-1">
              {items.map((item) => (
                <MobileNavItem key={item.id} item={item} onClose={onClose} />
              ))}
            </ul>
          </div>

          {/* CTA Button */}
          {cta && (
            <div className="p-4 border-t border-gray-200/20">
              <Link
                href={cta.href}
                className="block w-full py-3 px-4 text-center font-medium rounded-lg bg-primary-600 text-white hover:bg-primary-700 transition-colors"
                onClick={onClose}
              >
                {cta.label}
              </Link>
            </div>
          )}
        </div>
      </nav>
    </>
  );
}

interface MobileNavItemProps {
  item: NavItem;
  onClose: () => void;
  depth?: number;
}

function MobileNavItem({ item, onClose, depth = 0 }: MobileNavItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasChildren = item.children && item.children.length > 0;

  const toggleExpand = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsExpanded((prev) => !prev);
  }, []);

  const paddingLeft = 16 + depth * 16;

  if (!hasChildren) {
    return (
      <li>
        <Link
          href={item.href}
          className="block py-3 px-4 hover:bg-black/5 transition-colors"
          style={{ paddingLeft }}
          onClick={onClose}
        >
          {item.label}
        </Link>
      </li>
    );
  }

  return (
    <li>
      <div className="flex items-center">
        <Link
          href={item.href}
          className="flex-1 py-3 hover:bg-black/5 transition-colors"
          style={{ paddingLeft }}
          onClick={onClose}
        >
          {item.label}
        </Link>
        <button
          type="button"
          onClick={toggleExpand}
          className="p-3 hover:bg-black/5 transition-colors"
          aria-expanded={isExpanded}
          aria-label={isExpanded ? `Collapse ${item.label}` : `Expand ${item.label}`}
        >
          <svg
            className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {/* Children */}
      <div
        className={`
          overflow-hidden transition-all duration-300 ease-in-out
          ${isExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}
        `}
      >
        <ul className="bg-black/5">
          {item.children!.map((child) => (
            <MobileNavItem
              key={child.id}
              item={child}
              onClose={onClose}
              depth={depth + 1}
            />
          ))}
        </ul>
      </div>
    </li>
  );
}

/**
 * Hamburger button component for toggling mobile nav.
 */
interface HamburgerButtonProps {
  isOpen: boolean;
  onClick: () => void;
  className?: string;
}

export function HamburgerButton({ isOpen, onClick, className = '' }: HamburgerButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`
        p-2 -m-2 md:hidden
        hover:bg-gray-100 rounded-lg transition-colors
        ${className}
      `}
      aria-label={isOpen ? 'Close menu' : 'Open menu'}
      aria-expanded={isOpen}
    >
      <div className="w-6 h-5 relative flex flex-col justify-center">
        <span
          className={`
            absolute h-0.5 w-6 bg-current transform transition-all duration-200
            ${isOpen ? 'rotate-45' : '-translate-y-2'}
          `}
        />
        <span
          className={`
            h-0.5 w-6 bg-current transition-all duration-200
            ${isOpen ? 'opacity-0 scale-x-0' : 'opacity-100 scale-x-100'}
          `}
        />
        <span
          className={`
            absolute h-0.5 w-6 bg-current transform transition-all duration-200
            ${isOpen ? '-rotate-45' : 'translate-y-2'}
          `}
        />
      </div>
    </button>
  );
}
