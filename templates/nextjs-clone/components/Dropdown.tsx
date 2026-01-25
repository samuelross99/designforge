'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';

interface DropdownItem {
  id: string;
  label: string;
  href: string;
  children?: DropdownItem[];
}

interface DropdownProps {
  /** Trigger label text */
  label: string;
  /** Trigger href (if clicking should navigate) */
  href?: string;
  /** Dropdown items */
  items: DropdownItem[];
  /** Additional trigger classes */
  className?: string;
}

export function Dropdown({ label, href, items, className = '' }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>();

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close dropdown when pressing Escape
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      return () => document.removeEventListener('keydown', handleEscape);
    }
  }, [isOpen]);

  const handleMouseEnter = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsOpen(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    timeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 150); // Small delay to allow moving to dropdown
  }, []);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setIsOpen((prev) => !prev);
    } else if (event.key === 'ArrowDown' && !isOpen) {
      event.preventDefault();
      setIsOpen(true);
    }
  }, [isOpen]);

  const triggerClasses = `
    flex items-center gap-1 text-sm font-medium text-gray-600
    hover:text-primary-600 transition-colors cursor-pointer
    ${className}
  `.trim();

  return (
    <div
      ref={dropdownRef}
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Trigger */}
      {href ? (
        <Link
          href={href}
          className={triggerClasses}
          aria-expanded={isOpen}
          aria-haspopup="true"
          onKeyDown={handleKeyDown}
        >
          <span>{label}</span>
          <ChevronIcon isOpen={isOpen} />
        </Link>
      ) : (
        <button
          type="button"
          className={triggerClasses}
          aria-expanded={isOpen}
          aria-haspopup="true"
          onClick={() => setIsOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
        >
          <span>{label}</span>
          <ChevronIcon isOpen={isOpen} />
        </button>
      )}

      {/* Dropdown Menu */}
      <div
        className={`
          absolute top-full left-0 z-50 min-w-[200px] pt-2
          transition-all duration-200 ease-out
          ${isOpen ? 'opacity-100 translate-y-0 visible' : 'opacity-0 -translate-y-1 invisible'}
        `}
      >
        <div className="bg-white rounded-lg shadow-lg border border-gray-100 py-2 overflow-hidden">
          {items.map((item) => (
            <DropdownMenuItem key={item.id} item={item} onClose={() => setIsOpen(false)} />
          ))}
        </div>
      </div>
    </div>
  );
}

interface DropdownMenuItemProps {
  item: DropdownItem;
  onClose: () => void;
}

function DropdownMenuItem({ item, onClose }: DropdownMenuItemProps) {
  const [isSubOpen, setIsSubOpen] = useState(false);
  const hasChildren = item.children && item.children.length > 0;

  if (!hasChildren) {
    return (
      <Link
        href={item.href}
        className="block px-4 py-2 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-600 transition-colors"
        onClick={onClose}
      >
        {item.label}
      </Link>
    );
  }

  return (
    <div
      className="relative"
      onMouseEnter={() => setIsSubOpen(true)}
      onMouseLeave={() => setIsSubOpen(false)}
    >
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-2 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-600 transition-colors"
        onClick={() => setIsSubOpen((prev) => !prev)}
      >
        <span>{item.label}</span>
        <svg
          className={`w-4 h-4 transition-transform ${isSubOpen ? 'rotate-0' : '-rotate-90'}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {/* Sub-dropdown */}
      <div
        className={`
          absolute left-full top-0 z-50 min-w-[180px] pl-1
          transition-all duration-200 ease-out
          ${isSubOpen ? 'opacity-100 translate-x-0 visible' : 'opacity-0 -translate-x-1 invisible'}
        `}
      >
        <div className="bg-white rounded-lg shadow-lg border border-gray-100 py-2">
          {item.children!.map((child) => (
            <Link
              key={child.id}
              href={child.href}
              className="block px-4 py-2 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-600 transition-colors"
              onClick={onClose}
            >
              {child.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

interface ChevronIconProps {
  isOpen: boolean;
}

function ChevronIcon({ isOpen }: ChevronIconProps) {
  return (
    <svg
      className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  );
}
