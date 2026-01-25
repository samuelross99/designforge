'use client';

import { useState, useRef, useEffect, useCallback } from 'react';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterDropdownProps {
  /** Dropdown label */
  label: string;
  /** Available options */
  options: FilterOption[];
  /** Currently selected value */
  value: string;
  /** Callback when value changes */
  onChange: (value: string) => void;
  /** Show item counts (default: true if any option has count) */
  showCounts?: boolean;
  /** "All" option label (default: "All") */
  allLabel?: string;
  /** Additional classes */
  className?: string;
}

export function FilterDropdown({
  label,
  options,
  value,
  onChange,
  showCounts,
  allLabel = 'All',
  className = '',
}: FilterDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const hasCounts = options.some((opt) => opt.count !== undefined);
  const displayCounts = showCounts ?? hasCounts;

  // Find selected option label
  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : allLabel;

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close on escape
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

  const handleSelect = useCallback((optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
  }, [onChange]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setIsOpen((prev) => !prev);
    } else if (event.key === 'ArrowDown' && !isOpen) {
      event.preventDefault();
      setIsOpen(true);
    }
  }, [isOpen]);

  return (
    <div ref={dropdownRef} className={`relative ${className}`}>
      {/* Label */}
      <span className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
      </span>

      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`
          w-full flex items-center justify-between gap-2
          px-4 py-2.5 rounded-lg border
          bg-white text-left text-gray-900
          transition-colors
          ${isOpen
            ? 'border-primary-500 ring-2 ring-primary-100'
            : 'border-gray-300 hover:border-gray-400'
          }
        `}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className={value ? '' : 'text-gray-500'}>
          {displayLabel}
        </span>
        <svg
          className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown Menu */}
      <div
        className={`
          absolute top-full left-0 right-0 z-50 mt-1
          bg-white rounded-lg shadow-lg border border-gray-200
          overflow-hidden
          transition-all duration-200
          ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible'}
        `}
        role="listbox"
      >
        {/* All Option */}
        <button
          type="button"
          onClick={() => handleSelect('all')}
          className={`
            w-full px-4 py-2.5 text-left text-sm
            flex items-center justify-between
            transition-colors
            ${!value || value === 'all'
              ? 'bg-primary-50 text-primary-700'
              : 'hover:bg-gray-50 text-gray-700'
            }
          `}
          role="option"
          aria-selected={!value || value === 'all'}
        >
          <span>{allLabel}</span>
          {displayCounts && (
            <span className="text-gray-400 text-xs">
              {options.reduce((sum, opt) => sum + (opt.count || 0), 0)}
            </span>
          )}
        </button>

        {/* Options */}
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => handleSelect(option.value)}
            className={`
              w-full px-4 py-2.5 text-left text-sm
              flex items-center justify-between
              transition-colors
              ${value === option.value
                ? 'bg-primary-50 text-primary-700'
                : 'hover:bg-gray-50 text-gray-700'
              }
              ${option.count === 0 ? 'opacity-50' : ''}
            `}
            role="option"
            aria-selected={value === option.value}
            disabled={option.count === 0}
          >
            <span>{option.label}</span>
            {displayCounts && option.count !== undefined && (
              <span className="text-gray-400 text-xs">
                {option.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
