'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface Project {
  id: string;
  projectName: string;
  updatedAt: string;
  brand?: {
    name: string;
    colors: { name: string; hex: string }[];
    typography: { role: string; fontFamily: string }[];
  };
  inspirations?: unknown[];
  runCount?: number;
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetchProjects();
  }, []);

  async function fetchProjects() {
    try {
      const res = await fetch('/api/projects/_list/knowledge-base');
      if (res.ok) {
        const data = await res.json();
        setProjects(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setLoading(false);
    }
  }

  const filteredProjects = projects.filter(project =>
    project.projectName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  function formatRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
          <Link href="/" className="hover:text-gray-300">Dashboard</Link>
          <span>/</span>
          <span className="text-white">Projects</span>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Projects</h1>
            <p className="text-gray-400">
              Manage your design review projects, brand kits, and knowledge bases
            </p>
          </div>
          <Link href="/" className="btn btn-primary">
            + New Project
          </Link>
        </div>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative">
          <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="input w-full pl-10"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading projects...</div>
      ) : filteredProjects.length === 0 ? (
        <div className="card">
          <div className="text-center py-16">
            <svg className="w-16 h-16 mx-auto text-gray-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            {searchQuery ? (
              <>
                <h3 className="text-lg font-medium text-gray-300 mb-2">No projects found</h3>
                <p className="text-gray-500 text-sm">
                  No projects match "{searchQuery}"
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium text-gray-300 mb-2">No projects yet</h3>
                <p className="text-gray-500 text-sm mb-4">
                  Create a project to start organizing your design reviews and brand assets
                </p>
                <Link href="/" className="btn btn-primary">
                  Create Your First Project
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project) => (
            <Link
              key={project.id}
              href={`/projects/${encodeURIComponent(project.projectName)}`}
              className="card hover:border-violet-500/50 transition-all group"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center text-white text-xl font-bold">
                    {project.projectName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-semibold text-white group-hover:text-violet-300 transition-colors">
                      {project.projectName}
                    </h3>
                    <p className="text-xs text-gray-500">
                      Updated {formatRelativeTime(project.updatedAt)}
                    </p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-600 group-hover:text-violet-400 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>

              {/* Brand Colors Preview */}
              {project.brand?.colors && project.brand.colors.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs text-gray-500 mb-2">Brand Colors</div>
                  <div className="flex gap-1">
                    {project.brand.colors.slice(0, 6).map((color, idx) => (
                      <div
                        key={idx}
                        className="w-6 h-6 rounded-full border border-gray-700"
                        style={{ backgroundColor: color.hex }}
                        title={color.name}
                      />
                    ))}
                    {project.brand.colors.length > 6 && (
                      <div className="w-6 h-6 rounded-full bg-gray-700 flex items-center justify-center text-xs text-gray-400">
                        +{project.brand.colors.length - 6}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Stats */}
              <div className="flex items-center gap-4 pt-4 border-t border-gray-800">
                <div className="flex items-center gap-1.5 text-xs text-gray-400">
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                  </svg>
                  {project.brand ? 'Brand Kit' : 'No Brand'}
                </div>
                {project.inspirations && project.inspirations.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-gray-400">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    {project.inspirations.length} Inspirations
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Quick Stats */}
      {!loading && projects.length > 0 && (
        <div className="mt-8 grid grid-cols-3 gap-4">
          <div className="card text-center">
            <div className="text-3xl font-bold text-white mb-1">{projects.length}</div>
            <div className="text-sm text-gray-500">Total Projects</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-white mb-1">
              {projects.filter(p => p.brand).length}
            </div>
            <div className="text-sm text-gray-500">With Brand Kit</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-white mb-1">
              {projects.filter(p => p.inspirations && p.inspirations.length > 0).length}
            </div>
            <div className="text-sm text-gray-500">With Inspirations</div>
          </div>
        </div>
      )}
    </div>
  );
}
