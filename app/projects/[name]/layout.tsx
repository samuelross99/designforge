'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ProjectProvider, useProject, formatRelativeTime } from './_context/project-context';

// =============================================================================
// Tab Configuration
// =============================================================================

type ProjectTab = 'overview' | 'runs' | 'knowledge-base' | 'brand-toolkit' | 'competitors' | 'inspirations';

const PROJECT_TABS: { id: ProjectTab; path: string; label: string; icon: React.ReactNode }[] = [
  {
    id: 'overview',
    path: '',
    label: 'Overview',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
      </svg>
    ),
  },
  {
    id: 'runs',
    path: '/runs',
    label: 'Run History',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: 'knowledge-base',
    path: '/knowledge-base',
    label: 'Knowledge Base',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    id: 'brand-toolkit',
    path: '/brand-toolkit',
    label: 'Brand Toolkit',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
      </svg>
    ),
  },
  {
    id: 'competitors',
    path: '/competitors',
    label: 'Competitors',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
  },
  {
    id: 'inspirations',
    path: '/inspirations',
    label: 'Inspirations',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
];

// =============================================================================
// Breadcrumb Component
// =============================================================================

function ProjectBreadcrumb() {
  const { projectName } = useProject();

  return (
    <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
      <Link href="/" className="hover:text-gray-300">Dashboard</Link>
      <span>/</span>
      <Link href="/settings/projects" className="hover:text-gray-300">Projects</Link>
      <span>/</span>
      <span className="text-white">{projectName}</span>
    </div>
  );
}

// =============================================================================
// Header Component
// =============================================================================

function ProjectHeader() {
  const { projectName, projectData } = useProject();

  return (
    <div className="mb-8 flex items-center justify-between">
      <div>
        <h1 className="text-3xl font-bold mb-2">{projectName}</h1>
        <p className="text-gray-400">
          {projectData
            ? `Last updated ${formatRelativeTime(projectData.updatedAt)}`
            : 'Project not found'}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Link href="/" className="btn btn-primary">
          Start New Run
        </Link>
      </div>
    </div>
  );
}

// =============================================================================
// Tab Navigation Component
// =============================================================================

function TabNavigation() {
  const pathname = usePathname();
  const { projectName, error } = useProject();

  // Decode pathname to handle special characters
  const basePath = `/projects/${encodeURIComponent(projectName)}`;

  // Determine active tab based on current path
  function isTabActive(tab: typeof PROJECT_TABS[number]): boolean {
    const tabFullPath = `${basePath}${tab.path}`;
    if (tab.path === '') {
      // Overview is active only when at exact base path
      return pathname === basePath || pathname === `${basePath}/`;
    }
    return pathname === tabFullPath || pathname.startsWith(`${tabFullPath}/`);
  }

  return (
    <>
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6 text-red-400">
          {error}
        </div>
      )}
      <div className="mb-6 border-b border-gray-800">
        <nav className="flex gap-1 overflow-x-auto pb-px" aria-label="Project tabs">
          {PROJECT_TABS.map((tab) => {
            const isActive = isTabActive(tab);
            const href = tab.path === '' ? basePath : `${basePath}${tab.path}`;

            return (
              <Link
                key={tab.id}
                href={href}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  isActive
                    ? 'border-violet-500 text-violet-400'
                    : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-600'
                }`}
              >
                {tab.icon}
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}

// =============================================================================
// Layout Content Component
// =============================================================================

function ProjectLayoutContent({ children }: { children: React.ReactNode }) {
  const { loading } = useProject();

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12 text-gray-400">Loading project...</div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <ProjectBreadcrumb />
      <ProjectHeader />
      <TabNavigation />
      {children}
    </div>
  );
}

// =============================================================================
// Main Layout
// =============================================================================

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  return (
    <ProjectProvider>
      <ProjectLayoutContent>{children}</ProjectLayoutContent>
    </ProjectProvider>
  );
}
