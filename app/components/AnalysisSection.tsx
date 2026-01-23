'use client';

import { useState, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface AnalysisReport {
  id: string;
  title: string;
  category: 'design' | 'copy' | 'optimization' | 'synthesis';
  reportUrl: string;
  icon: string;
  phaseId: string;
}

interface AnalysisSectionProps {
  runId: string;
  phases: {
    id: string;
    name: string;
    status: string;
    details?: {
      type: string;
      label: string;
      value?: string;
      status?: string;
    }[];
  }[];
}

// Map phase IDs to display info
const PHASE_CONFIG: Record<string, { title: string; category: 'design' | 'copy' | 'optimization' | 'synthesis'; icon: string }> = {
  'phase1': { title: 'Page Review', category: 'design', icon: '📄' },
  'phase2': { title: 'Site Context', category: 'design', icon: '🌐' },
  'phase3': { title: 'Optimization', category: 'optimization', icon: '⚡' },
  'phase4': { title: 'Enhanced Critique', category: 'design', icon: '🎨' },
  'phase1c': { title: 'Copy Analysis', category: 'copy', icon: '✏️' },
  'phase2c': { title: 'Site Messaging', category: 'copy', icon: '💬' },
  'phase3c': { title: 'Copy Recommendations', category: 'copy', icon: '📝' },
  'phase4c': { title: 'Copywriting Proposal', category: 'copy', icon: '📋' },
  'synthesis': { title: 'Issue Synthesis', category: 'synthesis', icon: '🔗' },
};

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  design: { bg: 'bg-violet-500/10', border: 'border-violet-500/30', text: 'text-violet-400' },
  copy: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400' },
  optimization: { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400' },
  synthesis: { bg: 'bg-rose-500/10', border: 'border-rose-500/30', text: 'text-rose-400' },
};

export function AnalysisSection({ runId, phases }: AnalysisSectionProps) {
  const [expandedReports, setExpandedReports] = useState<Set<string>>(new Set());
  const [reportContents, setReportContents] = useState<Record<string, string>>({});
  const [loadingReports, setLoadingReports] = useState<Set<string>>(new Set());

  // Extract reports from completed phases
  const reports: AnalysisReport[] = [];

  for (const phase of phases) {
    const config = PHASE_CONFIG[phase.id];
    if (!config || phase.status !== 'success') continue;

    // Find report links in phase details
    if (phase.details) {
      for (const detail of phase.details) {
        if (detail.type === 'info' && detail.value?.startsWith('/api/reports/')) {
          reports.push({
            id: `${phase.id}-${detail.label}`,
            title: detail.label,
            category: config.category,
            reportUrl: detail.value,
            icon: config.icon,
            phaseId: phase.id,
          });
        }
      }
    }
  }

  // Group reports by category
  const reportsByCategory = reports.reduce((acc, report) => {
    if (!acc[report.category]) {
      acc[report.category] = [];
    }
    acc[report.category].push(report);
    return acc;
  }, {} as Record<string, AnalysisReport[]>);

  const toggleReport = async (reportId: string, reportUrl: string) => {
    if (expandedReports.has(reportId)) {
      setExpandedReports(prev => {
        const next = new Set(prev);
        next.delete(reportId);
        return next;
      });
      return;
    }

    // Load the report content if not already loaded
    if (!reportContents[reportId]) {
      setLoadingReports(prev => new Set(prev).add(reportId));
      try {
        const res = await fetch(reportUrl);
        if (res.ok) {
          const content = await res.text();
          setReportContents(prev => ({ ...prev, [reportId]: content }));
        }
      } catch (error) {
        console.error('Failed to load report:', error);
      } finally {
        setLoadingReports(prev => {
          const next = new Set(prev);
          next.delete(reportId);
          return next;
        });
      }
    }

    setExpandedReports(prev => new Set(prev).add(reportId));
  };

  if (reports.length === 0) {
    return null;
  }

  return (
    <div className="card">
      <h2 className="card-title mb-4 flex items-center gap-2">
        <span className="text-lg">📊</span>
        Analysis Results
        <span className="ml-auto text-xs text-gray-500 font-normal">
          {reports.length} report{reports.length !== 1 ? 's' : ''} available
        </span>
      </h2>

      <div className="space-y-6">
        {(['design', 'copy', 'optimization', 'synthesis'] as const).map(category => {
          const categoryReports = reportsByCategory[category];
          if (!categoryReports || categoryReports.length === 0) return null;

          const colors = CATEGORY_COLORS[category];
          const categoryLabel = category.charAt(0).toUpperCase() + category.slice(1);

          return (
            <div key={category}>
              <h3 className={`text-sm font-medium ${colors.text} mb-3 flex items-center gap-2`}>
                <div className={`w-2 h-2 rounded-full ${colors.text.replace('text-', 'bg-')}`}></div>
                {categoryLabel} Analysis
              </h3>

              <div className="space-y-3">
                {categoryReports.map(report => {
                  const isExpanded = expandedReports.has(report.id);
                  const isLoading = loadingReports.has(report.id);
                  const content = reportContents[report.id];

                  return (
                    <div
                      key={report.id}
                      className={`rounded-lg border ${colors.border} overflow-hidden`}
                    >
                      {/* Report Header - Always Visible */}
                      <button
                        className={`w-full px-4 py-3 flex items-center justify-between ${colors.bg} hover:opacity-90 transition-opacity`}
                        onClick={() => toggleReport(report.id, report.reportUrl)}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-lg">{report.icon}</span>
                          <span className="font-medium text-white">{report.title}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {isLoading && (
                            <div className="w-4 h-4 border-2 border-gray-500 border-t-white rounded-full animate-spin"></div>
                          )}
                          <svg
                            className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </button>

                      {/* Expanded Content */}
                      {isExpanded && content && (
                        <div className="p-4 bg-gray-900/50 border-t border-gray-800">
                          <div className="prose prose-invert prose-sm max-w-none">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                h1: ({ children }) => <h1 className="text-xl font-bold text-white mb-4">{children}</h1>,
                                h2: ({ children }) => <h2 className="text-lg font-semibold text-white mt-6 mb-3">{children}</h2>,
                                h3: ({ children }) => <h3 className="text-base font-medium text-gray-200 mt-4 mb-2">{children}</h3>,
                                p: ({ children }) => <p className="text-gray-300 mb-3 leading-relaxed">{children}</p>,
                                ul: ({ children }) => <ul className="list-disc list-inside text-gray-300 mb-3 space-y-1">{children}</ul>,
                                ol: ({ children }) => <ol className="list-decimal list-inside text-gray-300 mb-3 space-y-1">{children}</ol>,
                                li: ({ children }) => <li className="text-gray-300">{children}</li>,
                                code: ({ className, children }) => {
                                  const isInline = !className;
                                  if (isInline) {
                                    return <code className="bg-gray-800 px-1.5 py-0.5 rounded text-violet-300 text-sm">{children}</code>;
                                  }
                                  return (
                                    <pre className="bg-gray-800 rounded-lg p-4 overflow-x-auto mb-4">
                                      <code className="text-sm text-gray-300">{children}</code>
                                    </pre>
                                  );
                                },
                                blockquote: ({ children }) => (
                                  <blockquote className="border-l-4 border-violet-500 pl-4 italic text-gray-400 my-4">
                                    {children}
                                  </blockquote>
                                ),
                                strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
                                em: ({ children }) => <em className="italic text-gray-300">{children}</em>,
                                table: ({ children }) => (
                                  <div className="overflow-x-auto mb-4">
                                    <table className="min-w-full border border-gray-700 rounded-lg overflow-hidden">{children}</table>
                                  </div>
                                ),
                                thead: ({ children }) => <thead className="bg-gray-800">{children}</thead>,
                                tbody: ({ children }) => <tbody className="divide-y divide-gray-700">{children}</tbody>,
                                tr: ({ children }) => <tr className="hover:bg-gray-800/50">{children}</tr>,
                                th: ({ children }) => <th className="px-3 py-2 text-left text-sm font-medium text-gray-300">{children}</th>,
                                td: ({ children }) => <td className="px-3 py-2 text-sm text-gray-400">{children}</td>,
                              }}
                            >
                              {content}
                            </ReactMarkdown>
                          </div>

                          {/* Collapse button at bottom */}
                          <div className="mt-4 pt-4 border-t border-gray-800 flex justify-center">
                            <button
                              onClick={() => toggleReport(report.id, report.reportUrl)}
                              className="text-sm text-gray-400 hover:text-white flex items-center gap-1"
                            >
                              <svg className="w-4 h-4 rotate-180" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                              </svg>
                              Collapse
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
