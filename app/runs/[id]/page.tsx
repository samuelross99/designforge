'use client';

import Link from 'next/link';
import { useRun } from './_context/run-context';
import { PhaseRow, IssueCountCard } from './_components/run-ui';
import { SitemapTree } from '../../components/SitemapTree';
import { WorkflowDiagram } from '../../components/WorkflowDiagram';
import { ActiveTaskBanner } from '../../components/ActiveTaskBanner';
import { AnalysisSection } from '../../components/AnalysisSection';
import { InspirationSection } from '../../components/InspirationSection';

export default function RunProgressPage() {
  const {
    run,
    proposedSitemap,
    sitemapApproved,
    setSelectedIssue,
    handleReportClick,
  } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  return (
    <div className="space-y-6">
      {/* Sitemap Review Banner - Show when proposed sitemap exists but not yet approved */}
      {proposedSitemap && !sitemapApproved && run.status === 'success' && (
        <div className="p-4 bg-amber-500/10 rounded-lg border border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <div>
              <h3 className="font-medium text-amber-300">Review Proposed Sitemap</h3>
              <p className="text-sm text-gray-400">
                {proposedSitemap.original.pages.length} pages proposed. Review and customize the site structure before generating your implementation plan.
              </p>
            </div>
          </div>
          <Link
            href={`${basePath}/sitemap`}
            className="btn bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30"
          >
            Review Sitemap
          </Link>
        </div>
      )}

      {/* Plan Ready Banner - Show when plan exists but we're on Progress tab */}
      {run.plan && run.status === 'success' && (
        <div className="p-4 bg-emerald-500/10 rounded-lg border border-emerald-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h3 className="font-medium text-emerald-300">Implementation Plan Ready</h3>
              <p className="text-sm text-gray-400">
                {run.plan.summary.totalItems} recommendations generated. Review and approve items to generate your implementation prompt.
              </p>
            </div>
          </div>
          <Link href={`${basePath}/plan`} className="btn btn-primary">
            Review Plan
          </Link>
        </div>
      )}

      {/* Active Task Banner - Shows real-time status of current tasks */}
      <ActiveTaskBanner
        runId={run.id}
        isRunning={run.status === 'running'}
      />

      {/* Visual Workflow Pipeline */}
      <WorkflowDiagram
        phases={run.phases}
        isRunning={run.status === 'running'}
        onIssueClick={setSelectedIssue}
        onReportClick={handleReportClick}
      />

      {/* Sitemap Tree - Show when crawl phase exists or is running */}
      {(run.phases.some(p => p.id === 'crawl') || run.status === 'running') && (
        <SitemapTree
          runId={run.id}
          isRunning={run.status === 'running'}
          targetUrl={run.config.targetUrl}
        />
      )}

      {/* AI Analysis Results - Show inline expandable reports */}
      <AnalysisSection
        runId={run.id}
        phases={run.phases}
      />

      {/* Inspiration Section - Show design inspirations from knowledge base */}
      {run.knowledgeBaseContext?.inspirations && run.knowledgeBaseContext.inspirations.length > 0 && (
        <InspirationSection
          inspirations={run.knowledgeBaseContext.inspirations}
        />
      )}

      {/* Detailed Phase Progress - Collapsible */}
      <div className="card">
        <h2 className="card-title mb-4">Detailed Progress</h2>
        <div className="space-y-4">
          {run.phases.map((phase) => (
            <PhaseRow key={phase.id} phase={phase} />
          ))}
        </div>
      </div>

      {/* Issue Summary */}
      <div className="card">
        <h2 className="card-title mb-4">Issues Found</h2>
        <div className="grid grid-cols-5 gap-4">
          <IssueCountCard
            label="Critical"
            count={run.issueCount.critical}
            color="red"
          />
          <IssueCountCard
            label="High"
            count={run.issueCount.high}
            color="orange"
          />
          <IssueCountCard
            label="Medium"
            count={run.issueCount.medium}
            color="yellow"
          />
          <IssueCountCard
            label="Low"
            count={run.issueCount.low}
            color="blue"
          />
          <IssueCountCard
            label="Total"
            count={run.issueCount.total}
            color="gray"
          />
        </div>
      </div>
    </div>
  );
}
