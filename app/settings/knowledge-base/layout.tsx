'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';

const KB_SUB_TABS = [
  { path: '/settings/knowledge-base', label: 'Overview', description: 'Knowledge base settings and defaults' },
  { path: '/settings/knowledge-base/brand-toolkit', label: 'Brand Toolkit', description: 'Colors, typography, and brand assets' },
  { path: '/settings/knowledge-base/competitor-analysis', label: 'Competitor Analysis', description: 'Competitor research and benchmarks' },
  { path: '/settings/knowledge-base/design-inspiration', label: 'Design Inspiration', description: 'Inspiration sources and references' },
];

export default function KnowledgeBaseLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <>
      {/* KB Sub-Tab Navigation */}
      <div className="mb-6 bg-gray-900/50 rounded-lg p-1 flex gap-1">
        {KB_SUB_TABS.map((tab) => (
          <Link
            key={tab.path}
            href={tab.path}
            className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors text-center ${
              pathname === tab.path
                ? 'bg-violet-600 text-white'
                : 'text-gray-400 hover:text-white hover:bg-gray-800'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {children}
    </>
  );
}
