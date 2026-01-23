'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import type { Run, FilterStatus, FilterMode } from '../../lib/types/dashboard';
import { formatRelativeTime, formatDuration } from '../../lib/types/dashboard';

export default function RunsPage() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [modeFilter, setModeFilter] = useState<FilterMode>('all');

  useEffect(() => {
    fetchRuns();
    const interval = setInterval(fetchRuns, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchRuns() {
    try {
      const res = await fetch('/api/runs');
      if (res.ok) {
        const data = await res.json();
        setRuns(data.runs || []);
      }
    } catch (error) {
      console.error('Failed to fetch runs:', error);
    } finally {
      setLoading(false);
    }
  }

  const filteredRuns = runs.filter(run => {
    const matchesSearch =
      run.targetUrl.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (run.projectName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);

    const matchesStatus = statusFilter === 'all' || run.status === statusFilter;
    const matchesMode = modeFilter === 'all' || run.mode === modeFilter;

    return matchesSearch && matchesStatus && matchesMode;
  });

  const stats = {
    total: runs.length,
    running: runs.filter(r => r.status === 'running').length,
    success: runs.filter(r => r.status === 'success').length,
    failed: runs.filter(r => r.status === 'failed').length,
    totalIssues: runs.reduce((sum, r) => sum + r.issueCount.total, 0),
    criticalIssues: runs.reduce((sum, r) => sum + r.issueCount.critical, 0),
  };

  const statusColors: Record<string, string> = {
    pending: 'bg-gray-500/20 text-gray-400',
    running: 'bg-violet-500/20 text-violet-400',
    success: 'bg-emerald-500/20 text-emerald-400',
    failed: 'bg-red-500/20 text-red-400',
  };

  const modeLabels: Record<string, string> = {
    smoke: 'Smoke',
    review: 'Review',
    audit: 'Audit',
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
          <Link href="/" className="hover:text-gray-300">Dashboard</Link>
          <span>/</span>
          <span className="text-white">Runs</span>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Run History</h1>
            <p className="text-gray-400">
              View all design review runs and their results
            </p>
          </div>
          <Link href="/" className="btn btn-primary">
            Start New Run
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="card text-center">
          <div className="text-2xl font-bold text-white">{stats.total}</div>
          <div className="text-xs text-gray-500">Total Runs</div>
        </div>
        <div className="card text-center">
          <div className="text-2xl font-bold text-emerald-400">{stats.success}</div>
          <div className="text-xs text-gray-500">Successful</div>
        </div>
        <div className="card text-center">
          <div className="text-2xl font-bold text-yellow-400">{stats.totalIssues}</div>
          <div className="text-xs text-gray-500">Issues Found</div>
        </div>
        <div className="card text-center">
          <div className="text-2xl font-bold text-red-400">{stats.criticalIssues}</div>
          <div className="text-xs text-gray-500">Critical</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4 mb-6">
        <div className="flex-1 min-w-[200px]">
          <div className="relative">
            <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by URL or project..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input w-full pl-10"
            />
          </div>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as FilterStatus)}
          className="input"
        >
          <option value="all">All Status</option>
          <option value="running">Running</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
        </select>
        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as FilterMode)}
          className="input"
        >
          <option value="all">All Modes</option>
          <option value="smoke">Smoke</option>
          <option value="review">Review</option>
          <option value="audit">Audit</option>
        </select>
      </div>

      {/* Runs List */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading runs...</div>
      ) : filteredRuns.length === 0 ? (
        <div className="card">
          <div className="text-center py-16">
            <svg className="w-16 h-16 mx-auto text-gray-600 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {searchQuery || statusFilter !== 'all' || modeFilter !== 'all' ? (
              <>
                <h3 className="text-lg font-medium text-gray-300 mb-2">No runs match your filters</h3>
                <p className="text-gray-500 text-sm">
                  Try adjusting your search or filter criteria
                </p>
              </>
            ) : (
              <>
                <h3 className="text-lg font-medium text-gray-300 mb-2">No runs yet</h3>
                <p className="text-gray-500 text-sm mb-4">
                  Start your first design review to see results here
                </p>
                <Link href="/" className="btn btn-primary">
                  Start Your First Run
                </Link>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                  <th className="pb-3 font-medium">Status</th>
                  <th className="pb-3 font-medium">Project / URL</th>
                  <th className="pb-3 font-medium">Mode</th>
                  <th className="pb-3 font-medium">Issues</th>
                  <th className="pb-3 font-medium">Duration</th>
                  <th className="pb-3 font-medium">Started</th>
                  <th className="pb-3 font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {filteredRuns.map((run) => (
                  <tr key={run.id} className="text-sm hover:bg-gray-800/30">
                    <td className="py-4">
                      <span className={`px-2 py-1 text-xs rounded capitalize ${statusColors[run.status]}`}>
                        {run.status}
                      </span>
                    </td>
                    <td className="py-4">
                      <div>
                        {run.projectName && (
                          <div className="font-medium text-white">{run.projectName}</div>
                        )}
                        <div className="text-gray-400 text-xs truncate max-w-[200px]">
                          {run.targetUrl}
                        </div>
                      </div>
                    </td>
                    <td className="py-4">
                      <span className="px-2 py-1 text-xs bg-gray-700 rounded capitalize">
                        {modeLabels[run.mode] || run.mode}
                      </span>
                    </td>
                    <td className="py-4">
                      <div className="flex items-center gap-2">
                        <span className="text-gray-300">{run.issueCount.total}</span>
                        {run.issueCount.critical > 0 && (
                          <span className="text-xs text-red-400">
                            ({run.issueCount.critical} critical)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 text-gray-400">
                      {run.durationMs ? formatDuration(run.durationMs) : '-'}
                    </td>
                    <td className="py-4 text-gray-500">
                      {formatRelativeTime(run.startedAt)}
                    </td>
                    <td className="py-4">
                      <Link
                        href={`/runs/${run.id}`}
                        className="text-violet-400 hover:text-violet-300 text-xs"
                      >
                        View Details
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
