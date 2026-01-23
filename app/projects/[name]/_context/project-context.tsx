'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useParams } from 'next/navigation';

// =============================================================================
// Types
// =============================================================================

export interface Run {
  id: string;
  projectName: string;
  targetUrl: string;
  mode: string;
  status: string;
  createdAt: string;
  completedAt?: string;
}

export interface CompetitorAnalysis {
  id: string;
  name: string;
  competitorCount: number;
  status: string;
  createdAt: string;
}

export interface Inspiration {
  id: string;
  url: string;
  name: string;
  borrowableAspects: string[];
  createdAt: string;
}

export interface BrandAssetAIAnalysis {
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

export interface BrandAsset {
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

export interface BrandInfo {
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

export interface ProjectData {
  id: string;
  projectName: string;
  brand?: BrandInfo;
  inspirations: Inspiration[];
  createdAt: string;
  updatedAt: string;
}

export interface CompanyKB {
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

export interface RunCompetitorData {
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
}

export interface RunInspirationData {
  runId: string;
  runDate: string;
  inspirations: Array<{
    id: string;
    url: string;
    name: string;
    borrowableAspects: string[];
    screenshotUrl?: string;
  }>;
}

// =============================================================================
// Context
// =============================================================================

interface ProjectContextValue {
  projectName: string;
  projectData: ProjectData | null;
  setProjectData: (data: ProjectData | null) => void;
  runs: Run[];
  competitorAnalyses: CompetitorAnalysis[];
  runCompetitors: RunCompetitorData[];
  runInspirations: RunInspirationData[];
  companyKB: CompanyKB | null;
  loading: boolean;
  error: string | null;
  refreshProjectData: () => Promise<void>;
  analyzeAssets: (assetIds?: string[]) => Promise<void>;
  analyzingAssets: boolean;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export function useProject() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}

// =============================================================================
// Provider
// =============================================================================

export function ProjectProvider({ children }: { children: ReactNode }) {
  const params = useParams();
  const projectName = decodeURIComponent(params.name as string);

  const [projectData, setProjectData] = useState<ProjectData | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [competitorAnalyses, setCompetitorAnalyses] = useState<CompetitorAnalysis[]>([]);
  const [runCompetitors, setRunCompetitors] = useState<RunCompetitorData[]>([]);
  const [runInspirations, setRunInspirations] = useState<RunInspirationData[]>([]);
  const [companyKB, setCompanyKB] = useState<CompanyKB | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analyzingAssets, setAnalyzingAssets] = useState(false);

  // Fetch all project data on mount
  useEffect(() => {
    fetchAllProjectData();
  }, [projectName]);

  async function fetchAllProjectData() {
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
          const competitorsFromRuns: RunCompetitorData[] = [];
          const inspirationsFromRuns: RunInspirationData[] = [];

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

  async function refreshProjectData() {
    const kbRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/knowledge-base`);
    if (kbRes.ok) {
      const kbData = await kbRes.json();
      if (kbData.success) {
        setProjectData(kbData.data);
      }
    }
  }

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
          await refreshProjectData();
        }
      }
    } catch (err) {
      console.error('Failed to analyze assets:', err);
    } finally {
      setAnalyzingAssets(false);
    }
  }

  const value: ProjectContextValue = {
    projectName,
    projectData,
    setProjectData,
    runs,
    competitorAnalyses,
    runCompetitors,
    runInspirations,
    companyKB,
    loading,
    error,
    refreshProjectData,
    analyzeAssets,
    analyzingAssets,
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
}

// =============================================================================
// Helper Functions
// =============================================================================

export function formatRelativeTime(isoDate: string): string {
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

export function getStatusColor(status: string): string {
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
