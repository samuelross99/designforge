'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Run {
  id: string;
  status: 'pending' | 'running' | 'success' | 'failed';
  mode: string;
  targetUrl: string;
  codebasePath?: string;
  projectName?: string;
  startedAt: string;
  endedAt?: string;
  durationMs?: number;
  issueCount: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

interface CodebaseInfo {
  path: string;
  exists: boolean;
  isGitRepo: boolean;
  packageJson?: {
    name: string;
    version: string;
  };
  framework?: string;
  fileCount?: number;
  directories?: string[];
}

interface ReviewDefaults {
  targetUrl: string;
  mode: 'smoke' | 'review' | 'audit';
  codebasePath: string;
  projectName: string;
  codeAwareness: boolean;
  environment: 'local' | 'staging' | 'production';
}

interface AppSettings {
  defaults: ReviewDefaults;
  // Other settings exist but we only need defaults here
}

interface ProjectKnowledgeBase {
  id: string;
  projectName: string;
  brand?: {
    name: string;
    colors: unknown[];
    typography: unknown[];
    constraints: string[];
  };
  inspirations: unknown[];
}

export default function DashboardPage() {
  const router = useRouter();
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [targetUrl, setTargetUrl] = useState('http://localhost:3000');
  const [codebasePath, setCodebasePath] = useState('');
  const [projectName, setProjectName] = useState('');
  const [codebaseInfo, setCodebaseInfo] = useState<CodebaseInfo | null>(null);
  const [validatingPath, setValidatingPath] = useState(false);
  const [mode, setMode] = useState<'smoke' | 'review' | 'audit'>('smoke');
  const [environment, setEnvironment] = useState<'local' | 'staging' | 'production'>('local');
  const [codeAwareness, setCodeAwareness] = useState(false);
  const [starting, setStarting] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Knowledge Base state
  const [projects, setProjects] = useState<ProjectKnowledgeBase[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [projectKB, setProjectKB] = useState<ProjectKnowledgeBase | null>(null);
  const [useKnowledgeBase, setUseKnowledgeBase] = useState(true);

  // Research phase modes
  const [inspirationMode, setInspirationMode] = useState<'automatic' | 'manual' | 'none'>('automatic');
  const [competitorMode, setCompetitorMode] = useState<'automatic' | 'manual' | 'none'>('automatic');

  // Load settings on mount to get defaults
  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch('/api/settings');
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.data?.defaults) {
            const defaults = data.data.defaults as ReviewDefaults;
            setTargetUrl(defaults.targetUrl || 'http://localhost:3000');
            setMode(defaults.mode || 'smoke');
            setEnvironment(defaults.environment || 'local');
            setCodebasePath(defaults.codebasePath || '');
            setProjectName(defaults.projectName || '');
            setCodeAwareness(defaults.codeAwareness || false);
            // Auto-expand advanced section if codebase settings are configured
            if (defaults.codebasePath || defaults.codeAwareness) {
              setShowAdvanced(true);
            }
          }
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
      } finally {
        setSettingsLoaded(true);
      }
    }
    loadSettings();
  }, []);

  useEffect(() => {
    fetchRuns();
    const interval = setInterval(fetchRuns, 5000);
    return () => clearInterval(interval);
  }, []);

  // Load existing projects with knowledge bases
  useEffect(() => {
    async function loadProjects() {
      try {
        const res = await fetch('/api/projects/_list/knowledge-base');
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.data) {
            setProjects(data.data);
          }
        }
      } catch (error) {
        console.error('Failed to load projects:', error);
      }
    }
    loadProjects();
  }, []);

  // Load KB when project name changes
  useEffect(() => {
    if (!projectName) {
      setProjectKB(null);
      setSelectedProject('');
      return;
    }

    async function loadProjectKB() {
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.data) {
            setProjectKB(data.data);
            setSelectedProject(projectName);
          }
        }
      } catch (error) {
        console.error('Failed to load project KB:', error);
      }
    }
    loadProjectKB();
  }, [projectName]);

  // Debounce codebase path validation
  useEffect(() => {
    if (!codebasePath) {
      setCodebaseInfo(null);
      return;
    }

    const timeout = setTimeout(() => {
      validateCodebasePath(codebasePath);
    }, 500);

    return () => clearTimeout(timeout);
  }, [codebasePath]);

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

  async function validateCodebasePath(path: string) {
    setValidatingPath(true);
    try {
      const res = await fetch('/api/codebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path }),
      });
      if (res.ok) {
        const data = await res.json();
        setCodebaseInfo(data.data);
        // Auto-fill project name if not set
        if (!projectName && data.data?.packageJson?.name) {
          setProjectName(data.data.packageJson.name);
        }
      }
    } catch (error) {
      console.error('Failed to validate path:', error);
    } finally {
      setValidatingPath(false);
    }
  }

  async function startReview() {
    setStarting(true);
    try {
      const res = await fetch('/api/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetUrl,
          mode,
          environment,
          codebasePath: codebasePath || undefined,
          projectName: projectName || undefined,
          codeAwareness: codeAwareness || !!codebasePath,
          useKnowledgeBase: useKnowledgeBase && !!projectKB && hasKnowledgeBaseContent(projectKB),
          inspirationMode,
          competitorMode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        // Redirect to the run page immediately so user can see real-time progress
        if (data.run?.id) {
          router.push(`/runs/${data.run.id}`);
        } else {
          fetchRuns();
        }
      }
    } catch (error) {
      console.error('Failed to start review:', error);
      setStarting(false);
    }
    // Note: Don't setStarting(false) on success - we're navigating away
  }

  const activeRun = runs.find((r) => r.status === 'running');
  const recentRuns = runs.filter((r) => r.status !== 'running').slice(0, 5);

  // Helper to check if a KB has meaningful content
  function hasKnowledgeBaseContent(kb: ProjectKnowledgeBase | null): boolean {
    if (!kb) return false;
    const hasBrand = !!(kb.brand && (
      kb.brand.colors.length > 0 ||
      kb.brand.typography.length > 0 ||
      kb.brand.constraints.length > 0
    ));
    const hasInspirations = kb.inspirations.length > 0;
    return hasBrand || hasInspirations;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Design Review Dashboard</h1>
        <p className="text-gray-400">
          Run AI-powered design reviews on any web application with code-aware analysis
        </p>
      </div>

      {/* Quick Start Card */}
      <div className="card mb-8">
        <div className="card-header">
          <h2 className="card-title">Start New Review</h2>
          <div className="flex items-center gap-4">
            <a
              href="/settings"
              className="text-sm text-gray-400 hover:text-gray-300"
            >
              Settings
            </a>
            <button
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-sm text-violet-400 hover:text-violet-300"
            >
              {showAdvanced ? 'Hide' : 'Show'} Codebase Options
            </button>
          </div>
        </div>
        <div className="space-y-4">
          {/* Basic Options */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Target URL
              </label>
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="http://localhost:3000"
                className="input w-full"
              />
              <p className="text-xs text-gray-500 mt-1">
                The running site to review
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Review Mode
              </label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
                className="input w-full"
              >
                <option value="smoke">Smoke (Fast, No AI)</option>
                <option value="review">Review (AI Analysis)</option>
                <option value="audit">Audit (Comprehensive)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-400 mb-2">
                Environment
              </label>
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as typeof environment)}
                className="input w-full"
              >
                <option value="local">Local Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>
            </div>
          </div>

          {/* Advanced: Codebase Options */}
          {showAdvanced && (
            <div className="border-t border-gray-800 pt-4 mt-4">
              <h3 className="text-sm font-medium text-gray-300 mb-3">
                Codebase Configuration (Optional)
              </h3>
              <p className="text-xs text-gray-500 mb-4">
                Point to the project&apos;s source code for code-aware analysis and file-level suggestions
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Codebase Path
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={codebasePath}
                      onChange={(e) => setCodebasePath(e.target.value)}
                      placeholder="/path/to/your/project"
                      className="input w-full pr-10"
                    />
                    {validatingPath && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        <svg
                          className="animate-spin h-4 w-4 text-gray-400"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                      </div>
                    )}
                    {codebaseInfo && !validatingPath && (
                      <div className="absolute right-3 top-1/2 -translate-y-1/2">
                        {codebaseInfo.exists ? (
                          <svg
                            className="h-4 w-4 text-emerald-400"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        ) : (
                          <svg
                            className="h-4 w-4 text-red-400"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="My Project"
                    className="input w-full"
                  />
                </div>
              </div>

              {/* Code Awareness Toggle */}
              <div className="mt-4 flex items-center justify-between p-3 bg-gray-800/50 rounded-lg">
                <div>
                  <h4 className="text-sm font-medium text-gray-300">Code-Aware Analysis</h4>
                  <p className="text-xs text-gray-500 mt-1">
                    Enable AI to correlate UI issues with source code locations
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={codeAwareness}
                  onClick={() => setCodeAwareness(!codeAwareness)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    codeAwareness ? 'bg-violet-600' : 'bg-gray-600'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      codeAwareness ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Research Phases Configuration */}
              <div className="mt-4 border-t border-gray-800 pt-4">
                <h3 className="text-sm font-medium text-gray-300 mb-3">
                  Research Phases
                </h3>
                <p className="text-xs text-gray-500 mb-4">
                  Configure how design inspiration and competitor analysis phases are handled
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Design Inspiration Mode */}
                  <div className="p-3 bg-gray-800/50 rounded-lg">
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-5 h-5 text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                      <h4 className="text-sm font-medium text-gray-300">Design Inspiration</h4>
                    </div>
                    <div className="space-y-2">
                      {[
                        { value: 'automatic', label: 'Automatic', desc: 'AI discovers inspiration sites' },
                        { value: 'manual', label: 'Manual', desc: 'Review AI suggestions before crawling' },
                        { value: 'none', label: 'Skip', desc: 'Skip inspiration discovery' },
                      ].map((option) => (
                        <label
                          key={option.value}
                          className={`flex items-start gap-3 p-2 rounded cursor-pointer transition-colors ${
                            inspirationMode === option.value
                              ? 'bg-sky-500/10 border border-sky-500/30'
                              : 'hover:bg-gray-700/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="inspirationMode"
                            value={option.value}
                            checked={inspirationMode === option.value}
                            onChange={(e) => setInspirationMode(e.target.value as typeof inspirationMode)}
                            className="mt-0.5 text-sky-500 focus:ring-sky-500"
                          />
                          <div>
                            <span className="text-sm text-gray-300">{option.label}</span>
                            <p className="text-xs text-gray-500">{option.desc}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Competitor Analysis Mode */}
                  <div className="p-3 bg-gray-800/50 rounded-lg">
                    <div className="flex items-center gap-2 mb-3">
                      <svg className="w-5 h-5 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                      <h4 className="text-sm font-medium text-gray-300">Competitor Analysis</h4>
                    </div>
                    <div className="space-y-2">
                      {[
                        { value: 'automatic', label: 'Automatic', desc: 'AI discovers competitors' },
                        { value: 'manual', label: 'Manual', desc: 'Review AI suggestions before crawling' },
                        { value: 'none', label: 'Skip', desc: 'Skip competitor analysis' },
                      ].map((option) => (
                        <label
                          key={option.value}
                          className={`flex items-start gap-3 p-2 rounded cursor-pointer transition-colors ${
                            competitorMode === option.value
                              ? 'bg-orange-500/10 border border-orange-500/30'
                              : 'hover:bg-gray-700/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="competitorMode"
                            value={option.value}
                            checked={competitorMode === option.value}
                            onChange={(e) => setCompetitorMode(e.target.value as typeof competitorMode)}
                            className="mt-0.5 text-orange-500 focus:ring-orange-500"
                          />
                          <div>
                            <span className="text-sm text-gray-300">{option.label}</span>
                            <p className="text-xs text-gray-500">{option.desc}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Knowledge Base Toggle & Summary */}
              {projectKB && hasKnowledgeBaseContent(projectKB) && (
                <div className="mt-4 p-3 bg-violet-500/10 rounded-lg border border-violet-500/30">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <svg className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                      </svg>
                      <h4 className="text-sm font-medium text-violet-300">Knowledge Base Available</h4>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useKnowledgeBase}
                      onClick={() => setUseKnowledgeBase(!useKnowledgeBase)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        useKnowledgeBase ? 'bg-violet-600' : 'bg-gray-600'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          useKnowledgeBase ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* KB Summary */}
                  <div className="text-xs text-gray-400 space-y-1">
                    {projectKB.brand && (
                      <div className="flex items-center gap-2">
                        <span className="text-violet-400">Brand:</span>
                        <span>{projectKB.brand.name}</span>
                        {projectKB.brand.colors.length > 0 && (
                          <span className="text-gray-500">({projectKB.brand.colors.length} colors)</span>
                        )}
                        {projectKB.brand.constraints.length > 0 && (
                          <span className="text-amber-400">({projectKB.brand.constraints.length} constraints)</span>
                        )}
                      </div>
                    )}
                    {projectKB.inspirations.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-violet-400">Inspirations:</span>
                        <span>{projectKB.inspirations.length} reference{projectKB.inspirations.length !== 1 ? 's' : ''}</span>
                      </div>
                    )}
                  </div>

                  {/* Link to manage KB */}
                  <div className="mt-3 pt-3 border-t border-violet-500/20">
                    <a
                      href={`/projects/${encodeURIComponent(projectName)}/knowledge-base`}
                      className="text-xs text-violet-400 hover:text-violet-300"
                    >
                      Manage Knowledge Base →
                    </a>
                  </div>
                </div>
              )}

              {/* No KB yet - prompt to create */}
              {projectName && !projectKB && (
                <div className="mt-4 p-3 bg-gray-800/50 rounded-lg border border-dashed border-gray-600">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-medium text-gray-400">No Knowledge Base</h4>
                      <p className="text-xs text-gray-500 mt-1">
                        Add brand guidelines and inspirations to enhance AI reviews
                      </p>
                    </div>
                    <a
                      href={`/projects/${encodeURIComponent(projectName)}/knowledge-base`}
                      className="btn btn-secondary text-xs py-1 px-3"
                    >
                      Create
                    </a>
                  </div>
                </div>
              )}

              {/* Codebase Info */}
              {codebaseInfo && codebaseInfo.exists && (
                <div className="mt-4 p-3 bg-gray-800/50 rounded-lg">
                  <div className="flex items-center gap-4 text-sm">
                    {codebaseInfo.framework && (
                      <span className="badge badge-info">
                        {codebaseInfo.framework}
                      </span>
                    )}
                    {codebaseInfo.isGitRepo && (
                      <span className="text-gray-400">Git repo</span>
                    )}
                    {codebaseInfo.fileCount && (
                      <span className="text-gray-400">
                        {codebaseInfo.fileCount} source files
                      </span>
                    )}
                    {codebaseInfo.packageJson && (
                      <span className="text-gray-400">
                        v{codebaseInfo.packageJson.version}
                      </span>
                    )}
                  </div>
                  {codebaseInfo.directories && codebaseInfo.directories.length > 0 && (
                    <div className="mt-2 text-xs text-gray-500">
                      Directories: {codebaseInfo.directories.slice(0, 8).join(', ')}
                      {codebaseInfo.directories.length > 8 && '...'}
                    </div>
                  )}
                </div>
              )}

              {codebaseInfo && !codebaseInfo.exists && (
                <div className="mt-4 p-3 bg-red-500/10 rounded-lg border border-red-500/30">
                  <p className="text-sm text-red-400">
                    Path does not exist. Please check the path and try again.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Mode Description & Start Button */}
          <div className="flex items-center justify-between pt-2">
            <p className="text-sm text-gray-500">
              {mode === 'smoke' && 'Quick automated checks without AI analysis'}
              {mode === 'review' && 'Full AI-powered review with implementation plan'}
              {mode === 'audit' && 'Comprehensive audit including copywriting and asset suggestions'}
            </p>
            <button
              onClick={startReview}
              disabled={starting || !!activeRun}
              className="btn btn-primary"
            >
              {starting ? (
                <>
                  <svg
                    className="animate-spin -ml-1 mr-2 h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Starting...
                </>
              ) : activeRun ? (
                'Review in Progress'
              ) : (
                'Start Review'
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Active Run */}
      {activeRun && (
        <div className="card mb-8 border-violet-500/50">
          <div className="card-header">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 bg-violet-500 rounded-full animate-pulse-glow" />
              <h2 className="card-title">Active Review</h2>
            </div>
            <a
              href={`/runs/${activeRun.id}`}
              className="btn btn-secondary text-sm"
            >
              View Details →
            </a>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <div>
                <span className="text-gray-400">{activeRun.targetUrl}</span>
                {activeRun.projectName && (
                  <span className="ml-2 text-violet-400">
                    ({activeRun.projectName})
                  </span>
                )}
              </div>
              <span className="badge badge-running capitalize">
                {activeRun.mode}
              </span>
            </div>
            <div className="progress-bar">
              <div
                className="progress-bar-fill progress-bar-fill-violet"
                style={{ width: '45%' }}
              />
            </div>
            <div className="flex items-center justify-between text-sm text-gray-400">
              <span>Running checkers...</span>
              <span>{activeRun.issueCount.total} issues found</span>
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="card">
          <div className="text-sm text-gray-400 mb-1">Total Runs</div>
          <div className="text-3xl font-bold">{runs.length}</div>
        </div>
        <div className="card">
          <div className="text-sm text-gray-400 mb-1">Issues Found</div>
          <div className="text-3xl font-bold">
            {runs.reduce((sum, r) => sum + r.issueCount.total, 0)}
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-gray-400 mb-1">Critical Issues</div>
          <div className="text-3xl font-bold text-red-400">
            {runs.reduce((sum, r) => sum + r.issueCount.critical, 0)}
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-gray-400 mb-1">Success Rate</div>
          <div className="text-3xl font-bold text-emerald-400">
            {runs.length > 0
              ? Math.round(
                  (runs.filter((r) => r.status === 'success').length /
                    runs.length) *
                    100
                )
              : 0}
            %
          </div>
        </div>
      </div>

      {/* Recent Runs */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Recent Runs</h2>
          <a href="/runs" className="text-sm text-violet-400 hover:text-violet-300">
            View All →
          </a>
        </div>
        {loading ? (
          <div className="text-center py-8 text-gray-400">Loading...</div>
        ) : recentRuns.length === 0 ? (
          <div className="text-center py-8 text-gray-400">
            No reviews yet. Start your first review above!
          </div>
        ) : (
          <div className="space-y-3">
            {recentRuns.map((run) => (
              <a
                key={run.id}
                href={`/runs/${run.id}`}
                className="block p-4 rounded-lg bg-gray-800/50 hover:bg-gray-800 transition-colors"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={run.status} />
                    <span className="text-sm font-medium truncate max-w-xs">
                      {run.projectName || run.targetUrl}
                    </span>
                    {run.projectName && (
                      <span className="text-xs text-gray-500 truncate max-w-[200px]">
                        {run.targetUrl}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500">
                    {formatRelativeTime(run.startedAt)}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-sm text-gray-400">
                  <span className="capitalize">{run.mode}</span>
                  <span>•</span>
                  <span>{run.issueCount.total} issues</span>
                  {run.issueCount.critical > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-red-400">
                        {run.issueCount.critical} critical
                      </span>
                    </>
                  )}
                  {run.durationMs && (
                    <>
                      <span>•</span>
                      <span>{formatDuration(run.durationMs)}</span>
                    </>
                  )}
                  {run.codebasePath && (
                    <>
                      <span>•</span>
                      <span className="text-violet-400">Code-aware</span>
                    </>
                  )}
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Run['status'] }) {
  const classes = {
    pending: 'badge bg-gray-500/20 text-gray-400',
    running: 'badge badge-running',
    success: 'badge badge-success',
    failed: 'badge badge-critical',
  };

  const labels = {
    pending: 'Pending',
    running: 'Running',
    success: 'Complete',
    failed: 'Failed',
  };

  return <span className={classes[status]}>{labels[status]}</span>;
}

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);

  if (minutes < 1) return `${seconds}s`;
  return `${minutes}m ${seconds % 60}s`;
}
