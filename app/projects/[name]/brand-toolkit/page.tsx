'use client';

import Link from 'next/link';
import BrandToolkitEditor from '../../../components/BrandToolkitEditor';
import { useProject } from '../_context/project-context';

const TOOLKIT_SECTIONS = [
  {
    key: 'brand-guidelines',
    title: 'Brand Guidelines',
    description: 'Define colors, typography, tone, constraints, and brand assets',
    icon: '🎨',
    href: 'brand-toolkit/brand-guidelines',
    color: 'violet',
  },
  {
    key: 'inspirations',
    title: 'Inspirations',
    description: 'Collect design references and specify borrowable aspects',
    icon: '✨',
    href: 'brand-toolkit/inspirations',
    color: 'blue',
  },
  {
    key: 'generate',
    title: 'Generate Assets',
    description: 'AI pipeline for hero videos, animations, and brand assets',
    icon: '🎬',
    href: 'brand-toolkit/generate',
    color: 'purple',
  },
];

export default function ProjectBrandToolkitPage() {
  const { projectName, projectData } = useProject();

  // Quick stats
  const colorCount = projectData?.brand?.colors?.length || 0;
  const typographyCount = projectData?.brand?.typography?.length || 0;
  const assetCount = projectData?.brand?.assets?.length || 0;
  const inspirationCount = projectData?.inspirations?.length || 0;

  return (
    <div className="space-y-6">
      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TOOLKIT_SECTIONS.map((section) => (
          <Link
            key={section.key}
            href={`/projects/${encodeURIComponent(projectName)}/${section.href}`}
            className={`card p-6 hover:border-${section.color}-500/50 transition-all group`}
          >
            <div className="flex items-start gap-4">
              <span className="text-3xl">{section.icon}</span>
              <div>
                <h3 className="font-semibold text-white group-hover:text-violet-300 transition-colors">
                  {section.title}
                </h3>
                <p className="text-sm text-gray-400 mt-1">
                  {section.description}
                </p>
              </div>
            </div>
            <div className="mt-4 flex items-center text-xs text-gray-500">
              <span className="group-hover:text-violet-400 transition-colors">
                Open {section.title} →
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-violet-400">{colorCount}</div>
          <div className="text-sm text-gray-500">Colors</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-blue-400">{typographyCount}</div>
          <div className="text-sm text-gray-500">Typography</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-green-400">{assetCount}</div>
          <div className="text-sm text-gray-500">Assets</div>
        </div>
        <div className="card p-4 text-center">
          <div className="text-2xl font-bold text-amber-400">{inspirationCount}</div>
          <div className="text-sm text-gray-500">Inspirations</div>
        </div>
      </div>

      {/* Full Editor */}
      <BrandToolkitEditor projectName={projectName} />
    </div>
  );
}
