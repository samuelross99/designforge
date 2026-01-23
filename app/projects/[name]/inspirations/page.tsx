'use client';

import Link from 'next/link';
import { useProject, formatRelativeTime } from '../_context/project-context';

export default function ProjectInspirationsPage() {
  const { projectName, projectData, runInspirations } = useProject();

  const basePath = `/projects/${encodeURIComponent(projectName)}`;

  return (
    <div className="space-y-6">
      {/* Project-level Inspirations */}
      {projectData?.inspirations && projectData.inspirations.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Saved Inspirations</h3>
            <Link href={`${basePath}/brand-toolkit`} className="btn btn-secondary text-sm">
              Add Inspiration
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projectData.inspirations.map((inspiration) => (
              <div key={inspiration.id} className="p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                <div className="text-sm font-medium text-white mb-1">{inspiration.name}</div>
                <a
                  href={inspiration.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gray-500 hover:text-violet-400 truncate block mb-2"
                >
                  {inspiration.url}
                </a>
                <div className="flex flex-wrap gap-1">
                  {inspiration.borrowableAspects.slice(0, 3).map((aspect) => (
                    <span key={aspect} className="px-2 py-0.5 text-xs bg-gray-700 rounded">
                      {aspect}
                    </span>
                  ))}
                  {inspiration.borrowableAspects.length > 3 && (
                    <span className="px-2 py-0.5 text-xs text-gray-500">
                      +{inspiration.borrowableAspects.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inspirations from Runs */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Inspirations from Runs</h3>
          <span className="text-sm text-gray-400">
            {runInspirations.reduce((acc, r) => acc + r.inspirations.length, 0)} inspirations
          </span>
        </div>
        {runInspirations.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-gray-400 mb-2">No inspirations found in runs</p>
            <p className="text-xs text-gray-500 mb-4">
              Run a design review with inspiration discovery enabled
            </p>
            {(!projectData?.inspirations || projectData.inspirations.length === 0) && (
              <Link href={`${basePath}/brand-toolkit`} className="btn btn-primary text-sm">
                Add First Inspiration
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {runInspirations.map((runData) => (
              <div key={runData.runId} className="border-b border-gray-800 pb-4 last:border-0 last:pb-0">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs text-gray-500">Run from {formatRelativeTime(runData.runDate)}</span>
                  <Link href={`/runs/${runData.runId}/inspirations`} className="text-xs text-violet-400 hover:underline">
                    View Run
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {runData.inspirations.map((inspiration) => (
                    <div key={inspiration.id} className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                      <div className="flex items-start gap-3">
                        {inspiration.screenshotUrl ? (
                          <img
                            src={inspiration.screenshotUrl}
                            alt={inspiration.name}
                            className="w-16 h-12 object-cover rounded border border-gray-600"
                          />
                        ) : (
                          <div className="w-16 h-12 bg-gray-700 rounded flex items-center justify-center">
                            <svg className="w-6 h-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-white truncate">{inspiration.name}</div>
                          <a
                            href={inspiration.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-gray-500 hover:text-violet-400 truncate block"
                          >
                            {inspiration.url}
                          </a>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {inspiration.borrowableAspects.slice(0, 2).map((aspect) => (
                              <span key={aspect} className="px-1.5 py-0.5 text-xs bg-emerald-500/10 text-emerald-400 rounded">
                                {aspect}
                              </span>
                            ))}
                            {inspiration.borrowableAspects.length > 2 && (
                              <span className="px-1.5 py-0.5 text-xs text-gray-500">
                                +{inspiration.borrowableAspects.length - 2}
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
