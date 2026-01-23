'use client';

import Link from 'next/link';
import { useRun } from '../_context/run-context';
import { ProposedSitemapEditor } from '../../../components/ProposedSitemapEditor';

export default function RunSitemapPage() {
  const {
    runId,
    run,
    proposedSitemap,
    sitemapApproved,
    isRegeneratingSitemap,
    handleSitemapApproval,
    setSitemapApproved,
    fetchProposedSitemap,
  } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  // No sitemap available yet
  if (!proposedSitemap) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">No Sitemap Available</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            The proposed sitemap will appear here after the analysis phase completes.
            The sitemap is generated during the initial crawl and analysis of the target website.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Regenerating banner */}
      {isRegeneratingSitemap && (
        <div className="p-4 bg-violet-500/10 rounded-lg border border-violet-500/30 flex items-center gap-3">
          <div className="w-5 h-5 border-2 border-violet-400 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-violet-300">Updating implementation plan based on sitemap changes...</span>
        </div>
      )}

      {/* Sitemap approved banner */}
      {sitemapApproved && (
        <div className="p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h3 className="font-medium text-emerald-300">Sitemap Approved</h3>
              <p className="text-sm text-gray-400">
                {proposedSitemap.current.pages.length} pages confirmed. You can now review the implementation plan.
              </p>
            </div>
          </div>
          <Link
            href={`${basePath}/plan`}
            className="btn btn-primary"
          >
            View Plan
          </Link>
        </div>
      )}

      {/* Sitemap editor or read-only view */}
      {!sitemapApproved ? (
        <ProposedSitemapEditor
          runId={runId}
          proposedSitemap={proposedSitemap.original}
          currentSitemap={proposedSitemap.current}
          onApprove={handleSitemapApproval}
          onCancel={() => window.history.back()}
        />
      ) : (
        // Show read-only sitemap summary when already approved
        <div className="card">
          <h2 className="card-title mb-4">Approved Site Structure</h2>
          <div className="space-y-2">
            {proposedSitemap.current.pages
              .filter(p => p.parentPath === null)
              .sort((a, b) => a.order - b.order)
              .map(page => (
                <div key={page.path} className="p-3 bg-gray-800/50 rounded-lg">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white">{page.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-gray-700 text-gray-400">
                      {page.type}
                    </span>
                    {page.inMainNav && (
                      <span className="text-xs px-1.5 py-0.5 bg-violet-500/20 text-violet-400 rounded">nav</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500 font-mono mt-1">{page.path}</div>
                  {/* Show children */}
                  {proposedSitemap.current.pages
                    .filter(child => child.parentPath === page.path)
                    .sort((a, b) => a.order - b.order)
                    .map(child => (
                      <div key={child.path} className="ml-6 mt-2 p-2 bg-gray-900/50 rounded border-l-2 border-gray-700">
                        <div className="flex items-center gap-2">
                          <span className="text-gray-300">{child.title}</span>
                          <span className="text-xs px-1.5 py-0.5 rounded bg-gray-800 text-gray-500">
                            {child.type}
                          </span>
                        </div>
                        <div className="text-xs text-gray-600 font-mono">{child.path}</div>
                      </div>
                    ))
                  }
                </div>
              ))
            }
          </div>
          <div className="mt-4 pt-4 border-t border-gray-800 flex justify-end">
            <button
              onClick={() => {
                setSitemapApproved(false);
                fetchProposedSitemap();
              }}
              className="btn btn-ghost text-sm"
            >
              Edit Sitemap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
