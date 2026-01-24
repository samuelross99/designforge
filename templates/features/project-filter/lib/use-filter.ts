'use client';

import { useState, useCallback, useMemo, useEffect } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

export interface FilterCategory {
  /** Category ID (used in URL params) */
  id: string;
  /** Display label */
  label: string;
  /** Available options */
  options: FilterOption[];
}

export interface FilterOption {
  /** Option value */
  value: string;
  /** Display label */
  label: string;
  /** Optional count of matching items */
  count?: number;
}

export interface UseFilterOptions<T> {
  /** Items to filter */
  items: T[];
  /** Filter categories configuration */
  categories: FilterCategory[];
  /** Function to check if item matches filter */
  matchFn: (item: T, categoryId: string, value: string) => boolean;
  /** Sync filters with URL query params (default: true) */
  syncUrl?: boolean;
}

export interface UseFilterReturn<T> {
  /** Currently active filters */
  activeFilters: Record<string, string>;
  /** Filtered items */
  filteredItems: T[];
  /** Set a filter value */
  setFilter: (categoryId: string, value: string) => void;
  /** Clear a specific filter */
  clearFilter: (categoryId: string) => void;
  /** Clear all filters */
  clearAllFilters: () => void;
  /** Check if any filters are active */
  hasActiveFilters: boolean;
  /** Get filter options with counts */
  getOptionsWithCounts: (categoryId: string) => FilterOption[];
}

/**
 * Hook for managing filter state with optional URL sync.
 */
export function useFilter<T>(options: UseFilterOptions<T>): UseFilterReturn<T> {
  const { items, categories, matchFn, syncUrl = true } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Initialize filters from URL or empty
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>(() => {
    if (syncUrl) {
      const filters: Record<string, string> = {};
      categories.forEach((cat) => {
        const value = searchParams.get(cat.id);
        if (value && cat.options.some((opt) => opt.value === value)) {
          filters[cat.id] = value;
        }
      });
      return filters;
    }
    return {};
  });

  // Sync URL when filters change
  useEffect(() => {
    if (!syncUrl) return;

    const params = new URLSearchParams(searchParams.toString());

    // Update URL params
    categories.forEach((cat) => {
      const value = activeFilters[cat.id];
      if (value && value !== 'all') {
        params.set(cat.id, value);
      } else {
        params.delete(cat.id);
      }
    });

    const newUrl = params.toString()
      ? `${pathname}?${params.toString()}`
      : pathname;

    // Only update if URL actually changed
    const currentUrl = window.location.pathname + window.location.search;
    if (newUrl !== currentUrl) {
      router.replace(newUrl, { scroll: false });
    }
  }, [activeFilters, categories, pathname, router, searchParams, syncUrl]);

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      return Object.entries(activeFilters).every(([categoryId, value]) => {
        if (!value || value === 'all') return true;
        return matchFn(item, categoryId, value);
      });
    });
  }, [items, activeFilters, matchFn]);

  // Set a filter
  const setFilter = useCallback((categoryId: string, value: string) => {
    setActiveFilters((prev) => ({
      ...prev,
      [categoryId]: value,
    }));
  }, []);

  // Clear a specific filter
  const clearFilter = useCallback((categoryId: string) => {
    setActiveFilters((prev) => {
      const next = { ...prev };
      delete next[categoryId];
      return next;
    });
  }, []);

  // Clear all filters
  const clearAllFilters = useCallback(() => {
    setActiveFilters({});
  }, []);

  // Check if any filters are active
  const hasActiveFilters = useMemo(() => {
    return Object.values(activeFilters).some((v) => v && v !== 'all');
  }, [activeFilters]);

  // Get options with counts for a category
  const getOptionsWithCounts = useCallback((categoryId: string): FilterOption[] => {
    const category = categories.find((c) => c.id === categoryId);
    if (!category) return [];

    // Count items for each option, considering other active filters
    return category.options.map((option) => {
      // Count items that match this option AND other active filters
      const count = items.filter((item) => {
        // Check this option
        if (!matchFn(item, categoryId, option.value)) return false;

        // Check other active filters
        return Object.entries(activeFilters).every(([catId, value]) => {
          if (catId === categoryId) return true; // Skip current category
          if (!value || value === 'all') return true;
          return matchFn(item, catId, value);
        });
      }).length;

      return {
        ...option,
        count,
      };
    });
  }, [categories, items, activeFilters, matchFn]);

  return {
    activeFilters,
    filteredItems,
    setFilter,
    clearFilter,
    clearAllFilters,
    hasActiveFilters,
    getOptionsWithCounts,
  };
}
