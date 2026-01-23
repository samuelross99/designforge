'use client';

import { useRun } from '../_context/run-context';
import { CompetitorAnalysisPanel } from '../../../components/CompetitorAnalysisPanel';

export default function RunCompetitorPage() {
  const { runId, run } = useRun();

  if (!run) return null;

  const hasCompetitorPhases = run.phases.some(p => p.id.startsWith('competitor-'));

  // No competitor analysis available
  if (!hasCompetitorPhases) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">No Competitor Analysis</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            Competitor analysis was not included in this run.
            To analyze competitors, start a new run with competitor analysis enabled,
            or this run may have been created before the competitor analysis feature was added.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <CompetitorAnalysisPanel
        runId={runId}
        isRunning={run.status === 'running'}
      />
    </div>
  );
}
