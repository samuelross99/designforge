'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { SettingsSection } from '../../_components/settings-ui';

interface ProjectBrand {
  id: string;
  projectName: string;
  brand?: {
    id: string;
    name: string;
    description?: string;
    colors: { id: string; name: string; hex: string; usage: string; role: string }[];
    typography: { id: string; role: string; fontFamily: string; weight: string; size: string; usage?: string }[];
    tone: string[];
    assets: { id: string; name: string; type: string; filePath: string; originalFilename: string; mimeType: string; usage?: string }[];
    constraints: string[];
    preferences: string[];
  };
  updatedAt: string;
}

export default function BrandToolkitPage() {
  const [projectBrands, setProjectBrands] = useState<ProjectBrand[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (!hasFetched && !loading) {
      fetchProjectBrands();
    }
  }, [hasFetched, loading]);

  async function fetchProjectBrands() {
    setLoading(true);
    try {
      const res = await fetch('/api/projects/_list/knowledge-base');
      if (res.ok) {
        const data = await res.json();
        // Filter to only projects with brand data
        const brandsData = (data.data || []).filter((p: ProjectBrand) => p.brand);
        setProjectBrands(brandsData);
      }
    } catch (err) {
      console.error('Failed to load brands:', err);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  }

  return (
    <SettingsSection
      title="Brand Toolkit"
      description="Brand colors, typography, and assets from your projects"
    >
      {loading ? (
        <div className="text-center py-8 text-gray-500">Loading brands...</div>
      ) : projectBrands.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
          <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
          </svg>
          <p className="text-gray-400 text-sm mb-2">No brand toolkits configured</p>
          <p className="text-gray-500 text-xs mb-4">Configure brand settings in your projects to see them here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {projectBrands.map((project) => {
            // Get logos from assets
            const logos = project.brand?.assets?.filter(a => a.type === 'logo') || [];

            return (
              <div key={project.id} className="p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {/* Show first logo if available */}
                    {logos.length > 0 && (
                      <img
                        src={`/api/projects/${encodeURIComponent(project.projectName)}/assets/${logos[0].filePath}`}
                        alt={logos[0].name}
                        className="w-10 h-10 object-contain rounded border border-gray-600 bg-white"
                      />
                    )}
                    <div>
                      <div className="text-sm font-medium text-white">{project.projectName}</div>
                      <div className="text-xs text-gray-500">{project.brand?.name || 'Unnamed brand'}</div>
                    </div>
                  </div>
                  <Link
                    href={`/projects/${encodeURIComponent(project.projectName)}/brand-toolkit`}
                    className="btn btn-ghost text-xs"
                  >
                    Edit
                  </Link>
                </div>

                {/* Colors */}
                {project.brand?.colors && project.brand.colors.length > 0 && (
                  <div className="mb-3">
                    <div className="text-xs text-gray-500 mb-1">Colors</div>
                    <div className="flex gap-2 flex-wrap">
                      {project.brand.colors.slice(0, 8).map((color) => (
                        <div
                          key={color.id}
                          className="w-8 h-8 rounded border border-gray-600 shadow-sm"
                          style={{ backgroundColor: color.hex }}
                          title={`${color.name} - ${color.hex}`}
                        />
                      ))}
                      {project.brand.colors.length > 8 && (
                        <div className="w-8 h-8 rounded border border-gray-600 bg-gray-700 flex items-center justify-center text-xs text-gray-400">
                          +{project.brand.colors.length - 8}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Typography */}
                {project.brand?.typography && project.brand.typography.length > 0 && (
                  <div className="mb-3">
                    <div className="text-xs text-gray-500 mb-1">Typography</div>
                    <div className="flex flex-wrap gap-2">
                      {project.brand.typography.map((font) => (
                        <span
                          key={font.id}
                          className="px-2 py-1 text-xs bg-gray-700 rounded"
                          title={`${font.role}: ${font.fontFamily} ${font.weight} ${font.size}`}
                        >
                          {font.fontFamily}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Logos count */}
                {logos.length > 0 && (
                  <div className="text-xs text-gray-400">
                    {logos.length} logo{logos.length > 1 ? 's' : ''} uploaded
                  </div>
                )}

                {/* Show message if no brand elements configured */}
                {(!project.brand?.colors?.length && !project.brand?.typography?.length && !logos.length) && (
                  <div className="text-xs text-gray-500 italic">
                    No brand elements configured yet
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SettingsSection>
  );
}
