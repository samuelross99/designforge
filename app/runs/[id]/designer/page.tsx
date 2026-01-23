'use client';

import Link from 'next/link';
import { useRun } from '../_context/run-context';
import { PageDesignerDashboard } from '../../../components/PageDesignerDashboard';

export default function RunDesignerPage() {
  const {
    runId,
    run,
    sitemapApproved,
    pageDesigns,
    fetchPageDesigns,
  } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  // Designer not available until sitemap is approved
  if (!sitemapApproved) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">Designer Not Available</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            The page designer becomes available after you approve the sitemap.
            Go to the Sitemap tab to review and approve the proposed site structure first.
          </p>
          <Link
            href={`${basePath}/sitemap`}
            className="mt-4 btn btn-primary text-sm inline-block"
          >
            Go to Sitemap
          </Link>
        </div>
      </div>
    );
  }

  return (
    <PageDesignerDashboard
      runId={runId}
      pages={pageDesigns}
      onRefresh={fetchPageDesigns}
    />
  );
}
