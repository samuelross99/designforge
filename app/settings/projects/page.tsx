'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { SettingsSection } from '../_components/settings-ui';

interface Project {
  id: string;
  projectName: string;
  updatedAt: string;
}

export default function ProjectsSettingsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (!hasFetched && !loading) {
      fetchProjects();
    }
  }, [hasFetched, loading]);

  async function fetchProjects() {
    setLoading(true);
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
      setHasFetched(true);
    }
  }

  return (
    <>
      <SettingsSection
        title="Projects"
        description="Manage your design review projects and their associated resources"
      >
        <div className="py-3">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-sm font-medium text-gray-200">All Projects</div>
              <div className="text-xs text-gray-500">
                View and manage projects with their knowledge bases and resources
              </div>
            </div>
            <button className="btn btn-primary text-sm">
              + New Project
            </button>
          </div>

          {loading ? (
            <div className="text-center py-8 text-gray-500">Loading projects...</div>
          ) : projects.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
              <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              <p className="text-gray-400 text-sm mb-2">No projects yet</p>
              <p className="text-gray-500 text-xs mb-4">Create a project to start organizing your design reviews</p>
              <button className="btn btn-secondary text-sm">
                Create Your First Project
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${encodeURIComponent(project.projectName)}`}
                  className="block p-4 bg-gray-800/50 rounded-lg border border-gray-700 hover:border-violet-500/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-white">{project.projectName}</div>
                      <div className="text-xs text-gray-500 mt-1">
                        Last updated: {new Date(project.updatedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-1 text-xs bg-gray-700 rounded">KB</span>
                      <span className="px-2 py-1 text-xs bg-gray-700 rounded">Brand</span>
                      <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="py-3 border-t border-gray-800">
          <div className="text-sm font-medium text-gray-200 mb-1">Project Templates</div>
          <div className="text-xs text-gray-500 mb-3">
            Pre-configured project setups for common use cases
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
              <div className="text-sm font-medium text-white mb-1">SaaS Landing Page</div>
              <div className="text-xs text-gray-500">Includes competitor analysis, modern design patterns</div>
            </button>
            <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
              <div className="text-sm font-medium text-white mb-1">E-commerce Site</div>
              <div className="text-xs text-gray-500">Product pages, cart, checkout optimizations</div>
            </button>
            <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
              <div className="text-sm font-medium text-white mb-1">Marketing Site</div>
              <div className="text-xs text-gray-500">Brand-focused, conversion-optimized layouts</div>
            </button>
          </div>
        </div>
      </SettingsSection>
    </>
  );
}
