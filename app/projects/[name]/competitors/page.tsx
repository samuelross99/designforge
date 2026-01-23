'use client';

import Link from 'next/link';
import { useProject, formatRelativeTime, getStatusColor } from '../_context/project-context';

export default function ProjectCompetitorsPage() {
  const { competitorAnalyses, runCompetitors } = useProject();

  return (
    <div className="space-y-6">
      {/* Saved Analyses */}
      {competitorAnalyses.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Saved Analyses</h3>
            <span className="text-sm text-gray-400">{competitorAnalyses.length} analyses</span>
          </div>
          <div className="divide-y divide-gray-800">
            {competitorAnalyses.map((analysis) => (
              <div key={analysis.id} className="py-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-white">{analysis.name}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    {analysis.competitorCount} competitors analyzed
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-1 text-xs rounded ${getStatusColor(analysis.status)}`}>
                    {analysis.status}
                  </span>
                  <span className="text-xs text-gray-500">
                    {formatRelativeTime(analysis.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Competitors from Runs */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Competitors from Runs</h3>
          <span className="text-sm text-gray-400">
            {runCompetitors.reduce((acc, r) => acc + r.competitors.length, 0)} competitors
          </span>
        </div>
        {runCompetitors.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <p className="text-gray-400 mb-2">No competitors found in runs</p>
            <p className="text-xs text-gray-500 mb-4">
              Run a design review with competitor analysis enabled
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {runCompetitors.map((runData) => (
              <div key={runData.runId} className="border-b border-gray-800 pb-4 last:border-0 last:pb-0">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs text-gray-500">Run from {formatRelativeTime(runData.runDate)}</span>
                  <Link href={`/runs/${runData.runId}/competitors`} className="text-xs text-violet-400 hover:underline">
                    View Run
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {runData.competitors.map((competitor) => (
                    <div key={competitor.id} className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                      <div className="flex items-start gap-3">
                        {competitor.screenshotUrl ? (
                          <img
                            src={competitor.screenshotUrl}
                            alt={competitor.name}
                            className="w-16 h-12 object-cover rounded border border-gray-600"
                          />
                        ) : (
                          <div className="w-16 h-12 bg-gray-700 rounded flex items-center justify-center">
                            <svg className="w-6 h-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                            </svg>
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-white truncate">{competitor.name}</div>
                          <a
                            href={competitor.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-gray-500 hover:text-violet-400 truncate block"
                          >
                            {competitor.url}
                          </a>
                          <div className="flex items-center gap-2 mt-1">
                            <span className={`px-1.5 py-0.5 text-xs rounded ${getStatusColor(competitor.status)}`}>
                              {competitor.status}
                            </span>
                            {competitor.relevanceScore !== undefined && (
                              <span className="text-xs text-gray-500">
                                {competitor.relevanceScore.toFixed(1)} score
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
