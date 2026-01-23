'use client';

import Link from 'next/link';
import { useProject, formatRelativeTime, getStatusColor } from './_context/project-context';

export default function ProjectOverviewPage() {
  const { projectName, projectData, runs, companyKB, runCompetitors, runInspirations } = useProject();

  // Calculate run stats
  const successRuns = runs.filter(r => r.status === 'success' || r.status === 'completed').length;
  const failedRuns = runs.filter(r => r.status === 'failed' || r.status === 'error').length;
  const runningRuns = runs.filter(r => r.status === 'running' || r.status === 'in_progress').length;
  const pendingRuns = runs.filter(r => r.status === 'pending').length;

  // Calculate KB stats
  const hasKB = companyKB && (companyKB.documents?.length > 0 || companyKB.urls?.length > 0);
  const hasBrand = projectData?.brand && (projectData.brand.colors?.length > 0 || projectData.brand.assets?.length > 0);
  const totalCompetitors = runCompetitors.reduce((acc, r) => acc + r.competitors.length, 0);
  const totalInspirations = (projectData?.inspirations?.length || 0) + runInspirations.reduce((acc, r) => acc + r.inspirations.length, 0);

  // Chart data
  const maxBarValue = Math.max(successRuns, failedRuns, runningRuns, pendingRuns, 1);
  const barHeight = (value: number) => Math.max((value / maxBarValue) * 100, value > 0 ? 8 : 0);

  const basePath = `/projects/${encodeURIComponent(projectName)}`;

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <svg className="w-5 h-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{runs.length}</div>
              <div className="text-xs text-gray-400">Total Runs</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/10 rounded-lg">
              <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{successRuns}</div>
              <div className="text-xs text-gray-400">Successful</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-violet-500/10 rounded-lg">
              <svg className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{totalCompetitors}</div>
              <div className="text-xs text-gray-400">Competitors</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 rounded-lg">
              <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{totalInspirations}</div>
              <div className="text-xs text-gray-400">Inspirations</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${hasBrand ? 'bg-emerald-500/10' : 'bg-gray-500/10'}`}>
              <svg className={`w-5 h-5 ${hasBrand ? 'text-emerald-400' : 'text-gray-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{hasBrand ? 'Yes' : 'No'}</div>
              <div className="text-xs text-gray-400">Brand Kit</div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${hasKB ? 'bg-emerald-500/10' : 'bg-gray-500/10'}`}>
              <svg className={`w-5 h-5 ${hasKB ? 'text-emerald-400' : 'text-gray-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <div>
              <div className="text-xl font-bold text-white">{(companyKB?.documents?.length || 0) + (companyKB?.urls?.length || 0)}</div>
              <div className="text-xs text-gray-400">KB Items</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Run Status Chart */}
        <div className="card lg:col-span-2">
          <div className="card-header">
            <h3 className="card-title">Run Status Overview</h3>
          </div>
          {runs.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <p className="text-gray-400 mb-2">No runs yet</p>
              <p className="text-xs text-gray-500">Start a run to see status analytics</p>
            </div>
          ) : (
            <div className="pt-4">
              {/* Bar Chart */}
              <div className="flex items-end justify-around h-40 mb-4 px-4">
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="w-16 bg-emerald-500 rounded-t transition-all duration-500"
                    style={{ height: `${barHeight(successRuns)}%`, minHeight: successRuns > 0 ? '8px' : '0' }}
                  />
                  <div className="text-center">
                    <div className="text-lg font-bold text-emerald-400">{successRuns}</div>
                    <div className="text-xs text-gray-500">Success</div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="w-16 bg-red-500 rounded-t transition-all duration-500"
                    style={{ height: `${barHeight(failedRuns)}%`, minHeight: failedRuns > 0 ? '8px' : '0' }}
                  />
                  <div className="text-center">
                    <div className="text-lg font-bold text-red-400">{failedRuns}</div>
                    <div className="text-xs text-gray-500">Failed</div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="w-16 bg-blue-500 rounded-t transition-all duration-500"
                    style={{ height: `${barHeight(runningRuns)}%`, minHeight: runningRuns > 0 ? '8px' : '0' }}
                  />
                  <div className="text-center">
                    <div className="text-lg font-bold text-blue-400">{runningRuns}</div>
                    <div className="text-xs text-gray-500">Running</div>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="w-16 bg-gray-500 rounded-t transition-all duration-500"
                    style={{ height: `${barHeight(pendingRuns)}%`, minHeight: pendingRuns > 0 ? '8px' : '0' }}
                  />
                  <div className="text-center">
                    <div className="text-lg font-bold text-gray-400">{pendingRuns}</div>
                    <div className="text-xs text-gray-500">Pending</div>
                  </div>
                </div>
              </div>
              {/* Success Rate */}
              <div className="border-t border-gray-800 pt-4 mt-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-400">Success Rate</span>
                  <span className="font-medium text-white">
                    {runs.length > 0 ? Math.round((successRuns / runs.length) * 100) : 0}%
                  </span>
                </div>
                <div className="mt-2 h-2 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${runs.length > 0 ? (successRuns / runs.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Brand Preview */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Brand Preview</h3>
            <Link href={`${basePath}/brand-toolkit`} className="text-xs text-violet-400 hover:underline">
              View All
            </Link>
          </div>
          {hasBrand ? (
            <div className="space-y-4">
              {/* Logo */}
              {projectData?.brand?.assets?.filter(a => a.type === 'logo').length > 0 && (
                <div className="flex justify-center">
                  <div className="w-20 h-20 bg-white rounded-lg border border-gray-700 flex items-center justify-center overflow-hidden">
                    <img
                      src={`/api/projects/${encodeURIComponent(projectName)}/assets/${projectData.brand.assets.filter(a => a.type === 'logo')[0].filePath}`}
                      alt="Logo"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                </div>
              )}
              {/* Colors */}
              {projectData?.brand?.colors && projectData.brand.colors.length > 0 && (
                <div>
                  <div className="text-xs text-gray-500 mb-2">Colors</div>
                  <div className="flex gap-2 flex-wrap justify-center">
                    {projectData.brand.colors.slice(0, 6).map((color) => (
                      <div
                        key={color.id}
                        className="w-8 h-8 rounded-lg border border-gray-700 shadow-sm"
                        style={{ backgroundColor: color.hex }}
                        title={`${color.name} - ${color.hex}`}
                      />
                    ))}
                  </div>
                </div>
              )}
              {/* Typography */}
              {projectData?.brand?.typography && projectData.brand.typography.length > 0 && (
                <div>
                  <div className="text-xs text-gray-500 mb-2">Typography</div>
                  <div className="space-y-1">
                    {projectData.brand.typography.slice(0, 3).map((font) => (
                      <div key={font.id} className="text-sm text-gray-300 text-center">
                        {font.fontFamily}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <svg className="w-10 h-10 mx-auto text-gray-600 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
              </svg>
              <p className="text-sm text-gray-400 mb-3">No brand configured</p>
              <Link href={`${basePath}/brand-toolkit`} className="btn btn-secondary text-xs">
                Set Up Brand
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity */}
        <div className="card lg:col-span-2">
          <div className="card-header">
            <h3 className="card-title">Recent Activity</h3>
            <Link href={`${basePath}/runs`} className="text-xs text-violet-400 hover:underline">
              View All
            </Link>
          </div>
          {runs.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              No activity yet. Start a new run to get started.
            </div>
          ) : (
            <div className="divide-y divide-gray-800">
              {runs.slice(0, 5).map((run) => (
                <div key={run.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-1 text-xs rounded ${getStatusColor(run.status)}`}>
                      {run.status}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-white capitalize">{run.mode} run</div>
                      <div className="text-xs text-gray-500 max-w-[200px] truncate">{run.targetUrl}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500">{formatRelativeTime(run.createdAt)}</span>
                    <Link href={`/runs/${run.id}`} className="text-xs text-violet-400 hover:underline">
                      View
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Quick Actions</h3>
          </div>
          <div className="space-y-2">
            <Link
              href="/"
              className="flex items-center gap-3 p-3 bg-violet-500/10 hover:bg-violet-500/20 rounded-lg transition-colors"
            >
              <div className="p-2 bg-violet-500/20 rounded">
                <svg className="w-4 h-4 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Start New Run</div>
                <div className="text-xs text-gray-500">Run a design review</div>
              </div>
            </Link>
            <Link
              href={`${basePath}/brand-toolkit`}
              className="flex items-center gap-3 p-3 bg-gray-800/50 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <div className="p-2 bg-gray-700 rounded">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Edit Brand Kit</div>
                <div className="text-xs text-gray-500">Update colors & assets</div>
              </div>
            </Link>
            <Link
              href={`${basePath}/knowledge-base`}
              className="flex items-center gap-3 p-3 bg-gray-800/50 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <div className="p-2 bg-gray-700 rounded">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Manage KB</div>
                <div className="text-xs text-gray-500">Documents & URLs</div>
              </div>
            </Link>
            <Link
              href={`${basePath}/competitors`}
              className="flex items-center gap-3 p-3 bg-gray-800/50 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <div className="p-2 bg-gray-700 rounded">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">View Competitors</div>
                <div className="text-xs text-gray-500">Analysis results</div>
              </div>
            </Link>
          </div>
        </div>

        {/* AI Generation Tools */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">AI Generation</h3>
          </div>
          <div className="space-y-2">
            <Link
              href={`${basePath}/generate/brand-assets`}
              className="flex items-center gap-3 p-3 bg-gradient-to-r from-purple-500/20 to-indigo-500/20 hover:from-purple-500/30 hover:to-indigo-500/30 rounded-lg transition-colors border border-purple-500/30"
            >
              <div className="p-2 bg-gradient-to-r from-purple-500/30 to-indigo-500/30 rounded">
                <svg className="w-4 h-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
                </svg>
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium text-white">AI Brand Asset Pipeline</div>
                <div className="text-xs text-gray-400">Nano Banana Pro + Veo 3.1 + Remotion</div>
              </div>
              <span className="text-xs px-2 py-0.5 bg-purple-500/30 text-purple-300 rounded">NEW</span>
            </Link>
            <Link
              href={`${basePath}/generate/remotion`}
              className="flex items-center gap-3 p-3 bg-indigo-500/10 hover:bg-indigo-500/20 rounded-lg transition-colors"
            >
              <div className="p-2 bg-indigo-500/20 rounded">
                <svg className="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Remotion Video Ideas</div>
                <div className="text-xs text-gray-500">AI-generated video concepts</div>
              </div>
            </Link>
            <Link
              href={`${basePath}/generate/image`}
              className="flex items-center gap-3 p-3 bg-gray-800/50 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <div className="p-2 bg-gray-700 rounded">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Generate Images</div>
                <div className="text-xs text-gray-500">Hero, features, icons</div>
              </div>
            </Link>
            <Link
              href={`${basePath}/generate/video`}
              className="flex items-center gap-3 p-3 bg-gray-800/50 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <div className="p-2 bg-gray-700 rounded">
                <svg className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <div className="text-sm font-medium text-white">Generate Videos</div>
                <div className="text-xs text-gray-500">Background loops, demos</div>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
