'use client';

import { useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useFilter, type FilterCategory } from '../lib/use-filter';
import { ProjectFilterBar } from './ProjectFilterBar';

export interface Project {
  id: string;
  title: string;
  slug: string;
  description?: string;
  image?: string;
  /** Filter values - key is category ID, value is the option value */
  filters: Record<string, string>;
}

export interface FilterableProjectGridProps {
  /** Projects to display */
  projects: Project[];
  /** Filter categories */
  categories: FilterCategory[];
  /** Sync filters with URL (default: true) */
  syncUrl?: boolean;
  /** Number of columns (default: 3) */
  columns?: 2 | 3 | 4;
  /** Show counts in filter dropdowns (default: true) */
  showCounts?: boolean;
  /** Additional classes */
  className?: string;
}

export function FilterableProjectGrid({
  projects,
  categories,
  syncUrl = true,
  columns = 3,
  showCounts = true,
  className = '',
}: FilterableProjectGridProps) {
  // Match function for filtering
  const matchFn = useCallback((project: Project, categoryId: string, value: string) => {
    return project.filters[categoryId] === value;
  }, []);

  const {
    activeFilters,
    filteredItems,
    setFilter,
    clearAllFilters,
    hasActiveFilters,
    getOptionsWithCounts,
  } = useFilter({
    items: projects,
    categories,
    matchFn,
    syncUrl,
  });

  // Grid column classes
  const gridClasses = useMemo(() => {
    switch (columns) {
      case 2:
        return 'grid-cols-1 sm:grid-cols-2';
      case 4:
        return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';
      default:
        return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    }
  }, [columns]);

  return (
    <div className={className}>
      {/* Filter Bar */}
      <ProjectFilterBar
        categories={categories}
        activeFilters={activeFilters}
        onFilterChange={setFilter}
        onClearAll={clearAllFilters}
        getOptionsWithCounts={getOptionsWithCounts}
        hasActiveFilters={hasActiveFilters}
        showCounts={showCounts}
        className="mb-8"
      />

      {/* Results Count */}
      <p className="text-sm text-gray-600 mb-6">
        Showing {filteredItems.length} of {projects.length} project{projects.length !== 1 ? 's' : ''}
      </p>

      {/* Project Grid */}
      {filteredItems.length > 0 ? (
        <div className={`grid ${gridClasses} gap-6`}>
          {filteredItems.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      ) : (
        <EmptyState onClear={clearAllFilters} />
      )}
    </div>
  );
}

interface ProjectCardProps {
  project: Project;
}

function ProjectCard({ project }: ProjectCardProps) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group block overflow-hidden rounded-lg bg-white shadow-sm hover:shadow-md transition-shadow"
    >
      {/* Image */}
      <div className="aspect-[4/3] overflow-hidden bg-gray-100">
        {project.image ? (
          <img
            src={project.image}
            alt={project.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-400">
            <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="p-4">
        <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
          {project.title}
        </h3>
        {project.description && (
          <p className="mt-1 text-sm text-gray-600 line-clamp-2">
            {project.description}
          </p>
        )}
      </div>
    </Link>
  );
}

interface EmptyStateProps {
  onClear: () => void;
}

function EmptyState({ onClear }: EmptyStateProps) {
  return (
    <div className="text-center py-12">
      <svg
        className="mx-auto w-16 h-16 text-gray-300"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      <h3 className="mt-4 text-lg font-medium text-gray-900">No projects found</h3>
      <p className="mt-2 text-gray-600">
        Try adjusting your filters to find what you're looking for.
      </p>
      <button
        type="button"
        onClick={onClear}
        className="mt-4 text-primary-600 hover:text-primary-700 font-medium"
      >
        Clear all filters
      </button>
    </div>
  );
}

/**
 * Example filter categories for Corica-style portfolio.
 */
export const exampleFilterCategories: FilterCategory[] = [
  {
    id: 'service',
    label: 'Service',
    options: [
      { value: 'mine-development', label: 'Mine Development' },
      { value: 'civil-construction', label: 'Civil Construction' },
      { value: 'earthmoving', label: 'Earthmoving' },
      { value: 'concrete-construction', label: 'Concrete Construction' },
    ],
  },
  {
    id: 'location',
    label: 'Location',
    options: [
      { value: 'western-australia', label: 'Western Australia' },
      { value: 'south-australia', label: 'South Australia' },
      { value: 'northern-territory', label: 'Northern Territory' },
      { value: 'queensland', label: 'Queensland' },
    ],
  },
];

/**
 * Example projects for template usage.
 */
export const exampleProjects: Project[] = [
  {
    id: '1',
    title: 'Gold Mine Access Road',
    slug: 'gold-mine-access-road',
    description: 'Construction of 12km access road for mining operations.',
    image: '/projects/project-1.jpg',
    filters: {
      service: 'mine-development',
      location: 'western-australia',
    },
  },
  {
    id: '2',
    title: 'Industrial Park Development',
    slug: 'industrial-park-development',
    description: 'Complete civil works for new industrial precinct.',
    image: '/projects/project-2.jpg',
    filters: {
      service: 'civil-construction',
      location: 'south-australia',
    },
  },
  {
    id: '3',
    title: 'Mine Site Rehabilitation',
    slug: 'mine-site-rehabilitation',
    description: 'Environmental rehabilitation and earthworks.',
    image: '/projects/project-3.jpg',
    filters: {
      service: 'earthmoving',
      location: 'northern-territory',
    },
  },
];
