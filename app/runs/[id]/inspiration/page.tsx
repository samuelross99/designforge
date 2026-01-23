'use client';

import { useRun } from '../_context/run-context';
import { InspirationDiscoveryPanel } from '../../../components/InspirationDiscoveryPanel';

export default function RunInspirationPage() {
  const { runId, run } = useRun();

  if (!run) return null;

  const hasInspirationPhases = run.phases.some(p => p.id.startsWith('inspiration-'));

  // No inspiration discovery available
  if (!hasInspirationPhases) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">No Design Inspiration</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            Design inspiration discovery was not included in this run.
            To discover design inspirations, start a new run with inspiration discovery enabled,
            or this run may have been created before the inspiration feature was added.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <InspirationDiscoveryPanel
        runId={runId}
        isRunning={run.status === 'running'}
      />
    </div>
  );
}
