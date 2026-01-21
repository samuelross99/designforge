'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import KnowledgeBaseEditor from '../../components/KnowledgeBaseEditor';
import BrandToolkitEditor from '../../components/BrandToolkitEditor';

// =============================================================================
// Types
// =============================================================================

type ProjectTab = 'overview' | 'runs' | 'knowledge-base' | 'brand-toolkit' | 'competitors' | 'inspirations';

interface Run {
  id: string;
  projectName: string;
  targetUrl: string;
  mode: string;
  status: string;
  createdAt: string;
  completedAt?: string;
}

interface CompetitorAnalysis {
  id: string;
  name: string;
  competitorCount: number;
  status: string;
  createdAt: string;
}

interface Inspiration {
  id: string;
  url: string;
  name: string;
  borrowableAspects: string[];
  createdAt: string;
}

interface BrandAssetAIAnalysis {
  description: string;
  category: string;
  suggestedFolder: string;
  usageGuidelines: string;
  backgroundCompatibility: 'light' | 'dark' | 'both' | 'transparent';
  isPrimary: boolean;
  dominantColors?: string[];
  suitableContexts: string[];
  confidence: number;
  analyzedAt: string;
}

interface BrandAsset {
  id: string;
  name: string;
  type: string;
  filePath: string;
  originalFilename: string;
  mimeType: string;
  usage?: string;
  aiAnalysis?: BrandAssetAIAnalysis;
  category?: string;
  folder?: string;
}

interface BrandInfo {
  id: string;
  name: string;
  description?: string;
  colors: { id: string; name: string; hex: string; usage: string; role: string }[];
  typography: { id: string; role: string; fontFamily: string; weight: string; size: string; usage?: string }[];
  tone: string[];
  assets: BrandAsset[];
  constraints: string[];
  preferences: string[];
}

interface ProjectData {
  id: string;
  projectName: string;
  brand?: BrandInfo;
  inspirations: Inspiration[];
  createdAt: string;
  updatedAt: string;
}

interface CompanyKB {
  id: string;
  projectName: string;
  documents: Array<{
    id: string;
    name: string;
    type: string;
    filePath: string;
    originalFilename: string;
    mimeType: string;
    fileSize: number;
    processingStatus: string;
    uploadedAt: string;
  }>;
  urls: Array<{
    id: string;
    url: string;
    title: string;
    description?: string;
    processingStatus: string;
    addedAt: string;
  }>;
  summary?: {
    id: string;
    generatedAt: string;
    version: number;
    status: string;
    sections: {
      vision?: string;
      mission?: string;
      values?: string[];
      services?: string[];
      tone?: string;
      vocabulary?: string[];
      uniqueValueProposition?: string;
      industries?: string[];
    };
  };
}

// =============================================================================
// Project Tabs
// =============================================================================

const PROJECT_TABS: { id: ProjectTab; label: string; icon: React.ReactNode }[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
      </svg>
    ),
  },
  {
    id: 'runs',
    label: 'Run History',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: 'knowledge-base',
    label: 'Knowledge Base',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
  {
    id: 'brand-toolkit',
    label: 'Brand Toolkit',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
      </svg>
    ),
  },
  {
    id: 'competitors',
    label: 'Competitors',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
  },
  {
    id: 'inspirations',
    label: 'Inspirations',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    ),
  },
];

// =============================================================================
// Helper Functions
// =============================================================================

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

function getStatusColor(status: string): string {
  switch (status.toLowerCase()) {
    case 'completed':
    case 'success':
      return 'text-emerald-400 bg-emerald-500/10';
    case 'running':
    case 'in_progress':
      return 'text-blue-400 bg-blue-500/10';
    case 'failed':
    case 'error':
      return 'text-red-400 bg-red-500/10';
    default:
      return 'text-gray-400 bg-gray-500/10';
  }
}

// =============================================================================
// Main Component
// =============================================================================

// All valid project tabs
const ALL_PROJECT_TABS: ProjectTab[] = ['overview', 'runs', 'knowledge-base', 'brand-toolkit', 'competitors', 'inspirations'];

export default function ProjectPage() {
  const params = useParams();
  const projectName = decodeURIComponent(params.name as string);

  const [activeTab, setActiveTab] = useState<ProjectTab>('overview');
  const [projectData, setProjectData] = useState<ProjectData | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [competitorAnalyses, setCompetitorAnalyses] = useState<CompetitorAnalysis[]>([]);
  const [runCompetitors, setRunCompetitors] = useState<Array<{
    runId: string;
    runDate: string;
    competitors: Array<{
      id: string;
      url: string;
      name: string;
      status: string;
      relevanceScore?: number;
      screenshotUrl?: string;
    }>;
  }>>([]);
  const [runInspirations, setRunInspirations] = useState<Array<{
    runId: string;
    runDate: string;
    inspirations: Array<{
      id: string;
      url: string;
      name: string;
      borrowableAspects: string[];
      screenshotUrl?: string;
    }>;
  }>>([]);
  const [companyKB, setCompanyKB] = useState<CompanyKB | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyzingAssets, setAnalyzingAssets] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<BrandAsset | null>(null);

  // Hash-based routing: read hash on mount and listen for hash changes
  useEffect(() => {
    function handleHashChange() {
      const hash = window.location.hash.slice(1) as ProjectTab;
      if (hash && ALL_PROJECT_TABS.includes(hash)) {
        setActiveTab(hash);
      }
    }
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Handle tab change with hash update
  function handleTabChange(tab: ProjectTab) {
    setActiveTab(tab);
    window.history.pushState(null, '', `#${tab}`);
  }

  // Analyze brand assets using Claude AI
  async function analyzeAssets(assetIds?: string[]) {
    setAnalyzingAssets(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/brand/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetIds }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          // Reload project data to get updated analysis
          const kbRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
          if (kbRes.ok) {
            const kbData = await kbRes.json();
            if (kbData.success) {
              setProjectData(kbData.data);
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to analyze assets:', err);
    } finally {
      setAnalyzingAssets(false);
    }
  }

  // Update asset category or folder
  async function updateAssetMetadata(assetId: string, updates: { category?: string; folder?: string }) {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/brand/analyze`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId, ...updates }),
      });
      if (res.ok) {
        // Reload project data
        const kbRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
        if (kbRes.ok) {
          const kbData = await kbRes.json();
          if (kbData.success) {
            setProjectData(kbData.data);
          }
        }
      }
    } catch (err) {
      console.error('Failed to update asset:', err);
    }
  }

  // Fetch project data
  useEffect(() => {
    async function fetchProjectData() {
      setLoading(true);
      setError(null);

      try {
        // Fetch knowledge base data (brand toolkit, inspirations)
        const kbRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
        if (kbRes.ok) {
          const kbData = await kbRes.json();
          if (kbData.success) {
            setProjectData(kbData.data);
          }
        }

        // Fetch company knowledge base (documents, URLs, AI summary)
        const companyKBRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/company-kb`);
        if (companyKBRes.ok) {
          const companyKBData = await companyKBRes.json();
          if (companyKBData.success) {
            setCompanyKB(companyKBData.data);
          }
        }

        // Fetch runs for this project
        const runsRes = await fetch(`/api/runs?projectName=${encodeURIComponent(projectName)}`);
        if (runsRes.ok) {
          const runsData = await runsRes.json();
          if (runsData.success || runsData.data) {
            const runsArray = runsData.data || [];
            setRuns(runsArray);

            // Fetch competitor and inspiration data from each run
            const competitorsFromRuns: typeof runCompetitors = [];
            const inspirationsFromRuns: typeof runInspirations = [];

            for (const run of runsArray) {
              // Fetch competitor state from run
              try {
                const compStateRes = await fetch(`/api/runs/${run.id}/competitor`);
                if (compStateRes.ok) {
                  const compStateData = await compStateRes.json();
                  if (compStateData.success && compStateData.data?.competitors?.length > 0) {
                    competitorsFromRuns.push({
                      runId: run.id,
                      runDate: run.createdAt,
                      competitors: compStateData.data.competitors,
                    });
                  }
                }
              } catch (e) {
                console.error(`Failed to fetch competitors for run ${run.id}:`, e);
              }

              // Fetch inspiration state from run
              try {
                const inspStateRes = await fetch(`/api/runs/${run.id}/inspiration`);
                if (inspStateRes.ok) {
                  const inspStateData = await inspStateRes.json();
                  if (inspStateData.success && inspStateData.data?.websites?.length > 0) {
                    inspirationsFromRuns.push({
                      runId: run.id,
                      runDate: run.createdAt,
                      inspirations: inspStateData.data.websites,
                    });
                  }
                }
              } catch (e) {
                console.error(`Failed to fetch inspirations for run ${run.id}:`, e);
              }
            }

            setRunCompetitors(competitorsFromRuns);
            setRunInspirations(inspirationsFromRuns);
          }
        }

        // Fetch saved competitor analyses
        const compRes = await fetch(`/api/competitor-analysis/saved?projectName=${encodeURIComponent(projectName)}`);
        if (compRes.ok) {
          const compData = await compRes.json();
          if (compData.success || compData.data) {
            setCompetitorAnalyses(compData.data || []);
          }
        }
      } catch (err) {
        console.error('Failed to load project data:', err);
        setError('Failed to load project data');
      } finally {
        setLoading(false);
      }
    }

    fetchProjectData();
  }, [projectName]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12 text-gray-400">Loading project...</div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
        <Link href="/" className="hover:text-gray-300">Dashboard</Link>
        <span>/</span>
        <Link href="/settings#projects" className="hover:text-gray-300">Projects</Link>
        <span>/</span>
        <span className="text-white">{projectName}</span>
      </div>

      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2">{projectName}</h1>
          <p className="text-gray-400">
            {projectData
              ? `Last updated ${formatRelativeTime(projectData.updatedAt)}`
              : 'Project not found'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="btn btn-primary">
            Start New Run
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6 text-red-400">
          {error}
        </div>
      )}

      {/* Tab Navigation */}
      <div className="mb-6 border-b border-gray-800">
        <nav className="flex gap-1 overflow-x-auto pb-px" aria-label="Project tabs">
          {PROJECT_TABS.map((tab) => (
            <a
              key={tab.id}
              href={`#${tab.id}`}
              onClick={(e) => {
                e.preventDefault();
                handleTabChange(tab.id);
              }}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-violet-500 text-violet-400'
                  : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-600'
              }`}
            >
              {tab.icon}
              {tab.label}
            </a>
          ))}
        </nav>
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (() => {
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
                  <a
                    href="#brand-toolkit"
                    onClick={(e) => { e.preventDefault(); handleTabChange('brand-toolkit'); }}
                    className="text-xs text-violet-400 hover:underline"
                  >
                    View All
                  </a>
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
                    <button
                      onClick={() => handleTabChange('brand-toolkit')}
                      className="btn btn-secondary text-xs"
                    >
                      Set Up Brand
                    </button>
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
                  <a
                    href="#runs"
                    onClick={(e) => { e.preventDefault(); handleTabChange('runs'); }}
                    className="text-xs text-violet-400 hover:underline"
                  >
                    View All
                  </a>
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
                  <a
                    href="#brand-toolkit"
                    onClick={(e) => { e.preventDefault(); handleTabChange('brand-toolkit'); }}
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
                  </a>
                  <a
                    href="#knowledge-base"
                    onClick={(e) => { e.preventDefault(); handleTabChange('knowledge-base'); }}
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
                  </a>
                  <a
                    href="#competitors"
                    onClick={(e) => { e.preventDefault(); handleTabChange('competitors'); }}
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
                  </a>
                </div>
              </div>

              {/* AI Generation Tools */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">AI Generation</h3>
                </div>
                <div className="space-y-2">
                  <Link
                    href={`/projects/${projectName}/generate/brand-assets`}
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
                    href={`/projects/${projectName}/generate/remotion`}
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
                    href={`/projects/${projectName}/generate/image`}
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
                    href={`/projects/${projectName}/generate/video`}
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
      })()}

      {/* Run History Tab */}
      {activeTab === 'runs' && (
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
      )}

      {/* Knowledge Base Tab */}
      {activeTab === 'knowledge-base' && (
        <KnowledgeBaseEditor projectName={projectName} />
      )}

      {/* Brand Toolkit Tab */}
      {activeTab === 'brand-toolkit' && (
        <BrandToolkitEditor projectName={projectName} />
      )}

      {/* Competitors Tab */}
      {activeTab === 'competitors' && (
        <div className="space-y-6">
          {/* Saved Analyses */}
          {competitorAnalyses.length > 0 && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Saved Analyses</h3>
                <span className="text-sm text-gray-400">{competitorAnalyses.length} analyses</span>
              </div>
              <div className="divide-y divide-gray-800">
                {competitorAnalyses.map((analysis) => (
                  <div key={analysis.id} className="py-4 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-white">{analysis.name}</div>
                      <div className="text-xs text-gray-500 mt-1">
                        {analysis.competitorCount} competitors analyzed
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`px-2 py-1 text-xs rounded ${getStatusColor(analysis.status)}`}>
                        {analysis.status}
                      </span>
                      <span className="text-xs text-gray-500">
                        {formatRelativeTime(analysis.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Competitors from Runs */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Competitors from Runs</h3>
              <span className="text-sm text-gray-400">
                {runCompetitors.reduce((acc, r) => acc + r.competitors.length, 0)} competitors
              </span>
            </div>
            {runCompetitors.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <p className="text-gray-400 mb-2">No competitors found in runs</p>
                <p className="text-xs text-gray-500 mb-4">
                  Run a design review with competitor analysis enabled
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {runCompetitors.map((runData) => (
                  <div key={runData.runId} className="border-b border-gray-800 pb-4 last:border-0 last:pb-0">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xs text-gray-500">Run from {formatRelativeTime(runData.runDate)}</span>
                      <Link href={`/runs/${runData.runId}#competitors`} className="text-xs text-violet-400 hover:underline">
                        View Run
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {runData.competitors.map((competitor) => (
                        <div key={competitor.id} className="p-3 bg-gray-800/50 rounded-lg border border-gray-700">
                          <div className="flex items-start gap-3">
                            {competitor.screenshotUrl ? (
                              <img
                                src={competitor.screenshotUrl}
                                alt={competitor.name}
                                className="w-16 h-12 object-cover rounded border border-gray-600"
                              />
                            ) : (
                              <div className="w-16 h-12 bg-gray-700 rounded flex items-center justify-center">
                                <svg className="w-6 h-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                                </svg>
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-white truncate">{competitor.name}</div>
                              <a
                                href={competitor.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-gray-500 hover:text-violet-400 truncate block"
                              >
                                {competitor.url}
                              </a>
                              <div className="flex items-center gap-2 mt-1">
                                <span className={`px-1.5 py-0.5 text-xs rounded ${getStatusColor(competitor.status)}`}>
                                  {competitor.status}
                                </span>
                                {competitor.relevanceScore !== undefined && (
                                  <span className="text-xs text-gray-500">
                                    {competitor.relevanceScore.toFixed(1)} score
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
      )}

      {/* Inspirations Tab */}
      {activeTab === 'inspirations' && (
        <div className="space-y-6">
          {/* Project-level Inspirations */}
          {projectData?.inspirations && projectData.inspirations.length > 0 && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Saved Inspirations</h3>
                <button
                  onClick={() => handleTabChange('brand-toolkit')}
                  className="btn btn-secondary text-sm"
                >
                  Add Inspiration
                </button>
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
                  <button
                    onClick={() => handleTabChange('brand-toolkit')}
                    className="btn btn-primary text-sm"
                  >
                    Add First Inspiration
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {runInspirations.map((runData) => (
                  <div key={runData.runId} className="border-b border-gray-800 pb-4 last:border-0 last:pb-0">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xs text-gray-500">Run from {formatRelativeTime(runData.runDate)}</span>
                      <Link href={`/runs/${runData.runId}#inspirations`} className="text-xs text-violet-400 hover:underline">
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
      )}

      {/* Asset Detail Modal */}
      {selectedAsset && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={() => setSelectedAsset(null)}>
          <div
            className="bg-gray-900 rounded-xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-violet-500/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">{selectedAsset.name}</h3>
                  <p className="text-sm text-gray-400">{selectedAsset.originalFilename}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!selectedAsset.aiAnalysis && (
                  <button
                    onClick={() => {
                      analyzeAssets([selectedAsset.id]);
                      setSelectedAsset(null);
                    }}
                    disabled={analyzingAssets}
                    className="btn btn-secondary text-sm"
                  >
                    Analyze
                  </button>
                )}
                <button
                  onClick={() => setSelectedAsset(null)}
                  className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Asset Preview */}
                <div>
                  <div className={`aspect-square rounded-lg border border-gray-700 flex items-center justify-center p-4 ${
                    selectedAsset.aiAnalysis?.backgroundCompatibility === 'dark' ? 'bg-gray-900' :
                    selectedAsset.aiAnalysis?.backgroundCompatibility === 'light' ? 'bg-white' :
                    'bg-gradient-to-br from-white via-gray-100 to-gray-200'
                  }`}>
                    <img
                      src={`/api/projects/${encodeURIComponent(projectName)}/assets/${selectedAsset.filePath}`}
                      alt={selectedAsset.name}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  {/* Preview on different backgrounds */}
                  <div className="mt-4">
                    <div className="text-xs text-gray-500 mb-2">Preview on backgrounds:</div>
                    <div className="flex gap-2">
                      <div className="flex-1 aspect-video rounded border border-gray-700 bg-white flex items-center justify-center p-2">
                        <img
                          src={`/api/projects/${encodeURIComponent(projectName)}/assets/${selectedAsset.filePath}`}
                          alt="Light bg"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 aspect-video rounded border border-gray-700 bg-gray-900 flex items-center justify-center p-2">
                        <img
                          src={`/api/projects/${encodeURIComponent(projectName)}/assets/${selectedAsset.filePath}`}
                          alt="Dark bg"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 aspect-video rounded border border-gray-700 bg-violet-600 flex items-center justify-center p-2">
                        <img
                          src={`/api/projects/${encodeURIComponent(projectName)}/assets/${selectedAsset.filePath}`}
                          alt="Color bg"
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Asset Details */}
                <div className="space-y-4">
                  {selectedAsset.aiAnalysis ? (
                    <>
                      {/* Description */}
                      <div>
                        <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Description</div>
                        <p className="text-sm text-gray-200">{selectedAsset.aiAnalysis.description}</p>
                      </div>

                      {/* Category & Folder */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Category</div>
                          <span className="px-2 py-1 text-sm bg-violet-500/20 text-violet-300 rounded">{selectedAsset.aiAnalysis.category}</span>
                        </div>
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Folder</div>
                          <span className="text-sm text-gray-200">{selectedAsset.aiAnalysis.suggestedFolder}</span>
                        </div>
                      </div>

                      {/* Usage Guidelines */}
                      <div>
                        <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Usage Guidelines</div>
                        <p className="text-sm text-gray-200 bg-gray-800/50 p-3 rounded-lg border border-gray-700">{selectedAsset.aiAnalysis.usageGuidelines}</p>
                      </div>

                      {/* Properties */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Background</div>
                          <span className={`px-2 py-1 text-sm rounded ${
                            selectedAsset.aiAnalysis.backgroundCompatibility === 'dark' ? 'bg-gray-700 text-gray-300' :
                            selectedAsset.aiAnalysis.backgroundCompatibility === 'light' ? 'bg-amber-500/20 text-amber-300' :
                            selectedAsset.aiAnalysis.backgroundCompatibility === 'transparent' ? 'bg-blue-500/20 text-blue-300' :
                            'bg-green-500/20 text-green-300'
                          }`}>
                            {selectedAsset.aiAnalysis.backgroundCompatibility === 'both' ? 'Works on any background' :
                             selectedAsset.aiAnalysis.backgroundCompatibility === 'transparent' ? 'Has transparency' :
                             `Best on ${selectedAsset.aiAnalysis.backgroundCompatibility} backgrounds`}
                          </span>
                        </div>
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">Primary Asset</div>
                          <span className={`px-2 py-1 text-sm rounded ${selectedAsset.aiAnalysis.isPrimary ? 'bg-violet-500/20 text-violet-300' : 'bg-gray-700 text-gray-400'}`}>
                            {selectedAsset.aiAnalysis.isPrimary ? 'Yes - Main Brand Asset' : 'No - Secondary/Variant'}
                          </span>
                        </div>
                      </div>

                      {/* Suitable Contexts */}
                      {selectedAsset.aiAnalysis.suitableContexts && selectedAsset.aiAnalysis.suitableContexts.length > 0 && (
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">Suitable For</div>
                          <div className="flex flex-wrap gap-2">
                            {selectedAsset.aiAnalysis.suitableContexts.map((ctx, i) => (
                              <span key={i} className="px-2 py-1 text-sm bg-emerald-500/20 text-emerald-300 rounded">{ctx}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Dominant Colors */}
                      {selectedAsset.aiAnalysis.dominantColors && selectedAsset.aiAnalysis.dominantColors.length > 0 && (
                        <div>
                          <div className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">Dominant Colors</div>
                          <div className="flex gap-2">
                            {selectedAsset.aiAnalysis.dominantColors.map((color, i) => (
                              <div key={i} className="flex items-center gap-2 bg-gray-800 px-2 py-1 rounded">
                                <div className="w-4 h-4 rounded" style={{ backgroundColor: color }} />
                                <span className="text-xs text-gray-300 font-mono">{color}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Confidence & Analysis Date */}
                      <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t border-gray-800">
                        <span>Confidence: {Math.round(selectedAsset.aiAnalysis.confidence * 100)}%</span>
                        <span>Analyzed: {new Date(selectedAsset.aiAnalysis.analyzedAt).toLocaleDateString()}</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-center py-8">
                      <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                      </svg>
                      <p className="text-gray-400 mb-2">This asset hasn&apos;t been analyzed yet</p>
                      <p className="text-xs text-gray-500 mb-4">
                        Click the Analyze button to get AI-powered usage guidelines and categorization
                      </p>
                      <button
                        onClick={() => {
                          analyzeAssets([selectedAsset.id]);
                          setSelectedAsset(null);
                        }}
                        disabled={analyzingAssets}
                        className="btn btn-primary text-sm"
                      >
                        {analyzingAssets ? 'Analyzing...' : 'Analyze This Asset'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
