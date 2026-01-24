'use client';

import { FilterDropdown } from './FilterDropdown';
import type { FilterCategory, FilterOption } from '../lib/use-filter';

export interface ProjectFilterBarProps {
  /** Filter categories */
  categories: FilterCategory[];
  /** Currently active filters */
  activeFilters: Record<string, string>;
  /** Set filter callback */
  onFilterChange: (categoryId: string, value: string) => void;
  /** Clear all filters callback */
  onClearAll: () => void;
  /** Get options with counts callback */
  getOptionsWithCounts: (categoryId: string) => FilterOption[];
  /** Whether any filters are active */
  hasActiveFilters: boolean;
  /** Show counts (default: true) */
  showCounts?: boolean;
  /** Additional classes */
  className?: string;
}

export function ProjectFilterBar({
  categories,
  activeFilters,
  onFilterChange,
  onClearAll,
  getOptionsWithCounts,
  hasActiveFilters,
  showCounts = true,
  className = '',
}: ProjectFilterBarProps) {
  return (
    <div className={`flex flex-wrap items-end gap-4 ${className}`}>
      {/* Filter Dropdowns */}
      {categories.map((category) => (
        <div key={category.id} className="w-full sm:w-auto sm:min-w-[180px]">
          <FilterDropdown
            label={category.label}
            options={getOptionsWithCounts(category.id)}
            value={activeFilters[category.id] || 'all'}
            onChange={(value) => onFilterChange(category.id, value)}
            showCounts={showCounts}
          />
        </div>
      ))}

      {/* Clear Filters Button */}
      {hasActiveFilters && (
        <button
          type="button"
          onClick={onClearAll}
          className="
            text-sm font-medium text-gray-600 hover:text-gray-900
            flex items-center gap-1.5 py-2.5 px-3
            transition-colors
          "
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
          Clear filters
        </button>
      )}
    </div>
  );
}
