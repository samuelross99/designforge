'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { RunProvider, useRun } from './_context/run-context';
import { StatusBadge, RunModals } from './_components/run-ui';

// =============================================================================
// Tab Configuration
// =============================================================================

type RunTab = 'progress' | 'sitemap' | 'competitor' | 'inspiration' | 'plan' | 'designer' | 'prompt';

const RUN_TABS: { id: RunTab; path: string; label: string }[] = [
  { id: 'progress', path: '', label: 'Progress' },
  { id: 'sitemap', path: '/sitemap', label: 'Sitemap' },
  { id: 'competitor', path: '/competitor', label: 'Competitor' },
  { id: 'inspiration', path: '/inspiration', label: 'Inspiration' },
  { id: 'plan', path: '/plan', label: 'Plan' },
  { id: 'designer', path: '/designer', label: 'Designer' },
  { id: 'prompt', path: '/prompt', label: 'Prompt' },
];

// =============================================================================
// Header Component
// =============================================================================

function RunHeader() {
  const { run, generatedPrompt, generatePrompt, pauseRun, resumeRun, cancelRun, deleteRun, isControlling } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;
  const isRunning = run.status === 'running';
  const isPaused = run.status === 'paused';
  const isActive = isRunning || isPaused;
  const canDelete = run.status === 'success' || run.status === 'failed' || run.status === 'cancelled';

  return (
    <div className="mb-8">
      <div className="flex items-center gap-3 mb-2">
        <Link
          href="/runs"
          className="text-gray-400 hover:text-white transition-colors"
        >
          ← Runs
        </Link>
        <span className="text-gray-600">/</span>
        <span className="text-gray-400 font-mono text-sm">{run.id}</span>
      </div>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold mb-1">{run.config.targetUrl}</h1>
          <div className="flex items-center gap-4 text-sm text-gray-400">
            <span className="capitalize">{run.config.mode} mode</span>
            <span>•</span>
            <span>{run.issueCount.total} issues found</span>
            <span>•</span>
            <StatusBadge status={run.status} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          {/* Run Controls */}
          {isActive && (
            <div className="flex items-center gap-2 mr-2">
              {isRunning && (
                <button
                  onClick={pauseRun}
                  disabled={isControlling}
                  className="btn btn-secondary text-sm flex items-center gap-1.5"
                  title="Pause run"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  Pause
                </button>
              )}
              {isPaused && (
                <button
                  onClick={resumeRun}
                  disabled={isControlling}
                  className="btn btn-secondary text-sm flex items-center gap-1.5"
                  title="Resume run"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
                  </svg>
                  Resume
                </button>
              )}
              <button
                onClick={cancelRun}
                disabled={isControlling}
                className="btn bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 text-sm flex items-center gap-1.5"
                title="Cancel run"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
                Cancel
              </button>
            </div>
          )}
          {canDelete && (
            <button
              onClick={deleteRun}
              disabled={isControlling}
              className="btn bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30 text-sm flex items-center gap-1.5"
              title="Delete run"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
              Delete
            </button>
          )}
          {/* Prompt Actions */}
          {run.plan && run.plan.status === 'approved' && !generatedPrompt && (
            <button onClick={generatePrompt} className="btn btn-primary">
              Generate Prompt
            </button>
          )}
          {generatedPrompt && (
            <Link href={`${basePath}/prompt`} className="btn btn-primary">
              View Generated Prompt
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// Knowledge Base Context Summary
// =============================================================================

function KnowledgeBaseSummary() {
  const { run } = useRun();

  if (!run?.knowledgeBaseContext?.enabled) return null;

  const kb = run.knowledgeBaseContext;

  return (
    <div className="mb-6 p-4 bg-violet-500/10 rounded-lg border border-violet-500/30">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <h3 className="text-sm font-medium text-violet-300">Knowledge Base Applied</h3>
        </div>
        {run.config.projectName && (
          <Link
            href={`/projects/${encodeURIComponent(run.config.projectName)}/knowledge-base`}
            className="text-xs text-violet-400 hover:text-violet-300"
          >
            Manage KB →
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        {kb.brand && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-gray-300">
              <span className="text-violet-400 font-medium">Brand:</span>
              <span>{kb.brand.name}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {kb.brand.colors.length > 0 && (
                <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                  {kb.brand.colors.length} colors
                </span>
              )}
              {kb.brand.typography.length > 0 && (
                <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                  {kb.brand.typography.length} typography styles
                </span>
              )}
              {kb.brand.constraints.length > 0 && (
                <span className="px-2 py-0.5 bg-amber-500/20 rounded text-xs text-amber-400">
                  {kb.brand.constraints.length} constraints
                </span>
              )}
              {kb.brand.tone.length > 0 && (
                <span className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                  Tone: {kb.brand.tone.slice(0, 2).join(', ')}
                </span>
              )}
            </div>
          </div>
        )}

        {kb.inspirations.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-gray-300">
              <span className="text-violet-400 font-medium">Inspirations:</span>
              <span>{kb.inspirations.length} reference{kb.inspirations.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {kb.inspirations.map((insp, i) => (
                <span key={i} className="px-2 py-0.5 bg-gray-800 rounded text-xs text-gray-400">
                  {insp.name} ({insp.enabledAspects.length} aspects)
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Tab Navigation
// =============================================================================

function TabNavigation() {
  const pathname = usePathname();
  const { run, proposedSitemap, sitemapApproved, pageDesigns } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  // Determine active tab based on current path
  function isTabActive(tab: typeof RUN_TABS[number]): boolean {
    const tabFullPath = `${basePath}${tab.path}`;
    if (tab.path === '') {
      return pathname === basePath || pathname === `${basePath}/`;
    }
    return pathname === tabFullPath || pathname.startsWith(`${tabFullPath}/`);
  }

  // Check phase statuses
  const hasInspirationPhases = run.phases.some(p => p.id.startsWith('inspiration-'));
  const inspirationPhase = run.phases.find(p => p.id === 'inspiration-discover');
  const inspirationComplete = inspirationPhase?.status === 'success' || inspirationPhase?.status === 'failed';

  const hasCompetitorPhases = run.phases.some(p => p.id.startsWith('competitor-'));
  const competitorPhase = run.phases.find(p => p.id === 'competitor-discover');
  const competitorComplete = competitorPhase?.status === 'success' || competitorPhase?.status === 'failed';

  return (
    <div className="border-b border-gray-800 mb-6">
      <nav className="flex gap-6">
        {RUN_TABS.map((tab) => {
          const isActive = isTabActive(tab);
          const href = tab.path === '' ? basePath : `${basePath}${tab.path}`;

          return (
            <Link
              key={tab.id}
              href={href}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                isActive
                  ? 'border-violet-500 text-white'
                  : 'border-transparent text-gray-400 hover:text-white'
              }`}
            >
              {tab.label}
              {tab.id === 'sitemap' && proposedSitemap && (
                <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                  sitemapApproved
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-amber-500/20 text-amber-400'
                }`}>
                  {sitemapApproved ? 'Approved' : 'Review'}
                </span>
              )}
              {tab.id === 'competitor' && hasCompetitorPhases && (
                <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                  competitorComplete
                    ? 'bg-orange-500/20 text-orange-400'
                    : 'bg-violet-500/20 text-violet-400'
                }`}>
                  {competitorComplete ? 'Ready' : 'Running'}
                </span>
              )}
              {tab.id === 'inspiration' && hasInspirationPhases && (
                <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                  inspirationComplete
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'bg-violet-500/20 text-violet-400'
                }`}>
                  {inspirationComplete ? 'Ready' : 'Running'}
                </span>
              )}
              {tab.id === 'plan' && run.plan && (
                <span className="ml-2 text-xs bg-gray-800 px-2 py-0.5 rounded-full">
                  {run.plan.summary.acceptedCount}/{run.plan.summary.totalItems}
                </span>
              )}
              {tab.id === 'designer' && pageDesigns.length > 0 && (
                <span className="ml-2 text-xs bg-violet-500/20 text-violet-400 px-2 py-0.5 rounded-full">
                  {pageDesigns.filter(p => p.status === 'approved').length}/{pageDesigns.length}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

// =============================================================================
// Layout Content
// =============================================================================

function RunLayoutContent({ children }: { children: React.ReactNode }) {
  const { loading, error, run } = useRun();

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-16 text-gray-400">Loading...</div>
      </div>
    );
  }

  if (!run) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-16 text-gray-400">Run not found</div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <RunHeader />
      <KnowledgeBaseSummary />
      <TabNavigation />
      {children}
      <RunModals />
    </div>
  );
}

// =============================================================================
// Main Layout
// =============================================================================

export default function RunLayout({ children }: { children: React.ReactNode }) {
  return (
    <RunProvider>
      <RunLayoutContent>{children}</RunLayoutContent>
    </RunProvider>
  );
}
