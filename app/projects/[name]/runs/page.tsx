'use client';

import Link from 'next/link';
import { useProject, formatRelativeTime, getStatusColor } from '../_context/project-context';

export default function ProjectRunsPage() {
  const { runs } = useProject();

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="card-title">Run History</h3>
        <span className="text-sm text-gray-400">{runs.length} runs</span>
      </div>
      {runs.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          No runs yet for this project.
          <br />
          <Link href="/" className="text-violet-400 hover:underline mt-2 inline-block">
            Start your first run
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-800">
                <th className="pb-3 font-medium">Status</th>
                <th className="pb-3 font-medium">Mode</th>
                <th className="pb-3 font-medium">Target URL</th>
                <th className="pb-3 font-medium">Started</th>
                <th className="pb-3 font-medium">Completed</th>
                <th className="pb-3 font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {runs.map((run) => (
                <tr key={run.id} className="text-sm">
                  <td className="py-3">
                    <span className={`px-2 py-1 text-xs rounded ${getStatusColor(run.status)}`}>
                      {run.status}
                    </span>
                  </td>
                  <td className="py-3 text-gray-300 capitalize">{run.mode}</td>
                  <td className="py-3 text-gray-400 max-w-[200px] truncate">{run.targetUrl}</td>
                  <td className="py-3 text-gray-500">{formatRelativeTime(run.createdAt)}</td>
                  <td className="py-3 text-gray-500">
                    {run.completedAt ? formatRelativeTime(run.completedAt) : '-'}
                  </td>
                  <td className="py-3">
                    <Link href={`/runs/${run.id}`} className="text-violet-400 hover:underline text-xs">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
