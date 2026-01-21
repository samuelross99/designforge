'use client';

import { useState, useEffect } from 'react';

// =============================================================================
// Types
// =============================================================================

interface CrawlerSettings {
  maxDepth: number;
  maxPages: number;
  concurrency: number;
  timeout: number;
  excludePatterns: string[];
  includePatterns: string[];
}

interface CaptureSettings {
  breakpoints: {
    name: string;
    width: number;
    enabled: boolean;
  }[];
  captureLight: boolean;
  captureDark: boolean;
  waitForFonts: boolean;
  waitForImages: boolean;
  additionalWaitMs: number;
  fullPage: boolean;
}

interface ReviewSettings {
  multiPhaseReview: boolean;
  copyAnalysis: boolean;
  inspiration: boolean;
  enabledCheckers: string[];
}

interface ReviewDefaults {
  targetUrl: string;
  mode: 'smoke' | 'review' | 'audit';
  codebasePath: string;
  projectName: string;
  codeAwareness: boolean;
  environment: 'local' | 'staging' | 'production';
}

type BorrowableAspect =
  | 'colors'
  | 'typography'
  | 'layout'
  | 'imagery'
  | 'header'
  | 'footer'
  | 'navigation'
  | 'cards'
  | 'buttons'
  | 'forms'
  | 'effects'
  | 'whitespace'
  | 'icons'
  | 'animations';

const ALL_BORROWABLE_ASPECTS: BorrowableAspect[] = [
  'colors',
  'typography',
  'layout',
  'imagery',
  'header',
  'footer',
  'navigation',
  'cards',
  'buttons',
  'forms',
  'effects',
  'whitespace',
  'icons',
  'animations',
];

const ASPECT_LABELS: Record<BorrowableAspect, string> = {
  colors: 'Colors',
  typography: 'Typography',
  layout: 'Layout',
  imagery: 'Imagery',
  header: 'Header',
  footer: 'Footer',
  navigation: 'Navigation',
  cards: 'Cards',
  buttons: 'Buttons',
  forms: 'Forms',
  effects: 'Effects',
  whitespace: 'Whitespace',
  icons: 'Icons',
  animations: 'Animations',
};

interface KnowledgeBaseSettings {
  enabled: boolean;
  defaultBorrowableAspects: BorrowableAspect[];
  defaultPriority: 'high' | 'medium' | 'low';
}

// =============================================================================
// Workflow Settings Types (9-Phase Architecture)
// =============================================================================

type ResearchInputMode = 'automatic' | 'manual' | 'hybrid';
type TargetFramework = 'nextjs' | 'react' | 'vue' | 'angular' | 'svelte' | 'other';
type TargetStyling = 'tailwind' | 'css-modules' | 'styled-components' | 'sass' | 'other';

interface ApprovalGateConfig {
  gateId: 'after-enhanced-recommendations' | 'after-sitemap' | 'after-designer';
  enabled: boolean;
  autoSkipAfterMs?: number;
  autoApprove?: boolean;
}

interface DesignerSettings {
  maxIterationsPerSubPhase: number;
  maxTotalIterations: number;
  showIntermediateResults: boolean;
  autoApproveAfterIterations?: number;
  learningRetentionCount: number;
}

interface ExportSettings {
  outputDir: string;
  includeClaudeCodePrompts: boolean;
  includeAssetPrompts: boolean;
  includeTestingInstructions: boolean;
  includeDeploymentInstructions: boolean;
  targetFramework: TargetFramework;
  targetStyling: TargetStyling;
}

interface WorkflowSettings {
  enabled: boolean;
  parallelExecution: boolean;
  research: {
    inspirationMode: ResearchInputMode;
    competitorMode: ResearchInputMode;
    maxAutoInspirations: number;
    maxAutoCompetitors: number;
    defaultIndustry?: string;
    defaultKeywords: string[];
  };
  approvalGates: ApprovalGateConfig[];
  designer: DesignerSettings;
  export: ExportSettings;
  skipPhases: number[];
  verboseLogging: boolean;
}

interface AppSettings {
  crawler: CrawlerSettings;
  capture: CaptureSettings;
  review: ReviewSettings;
  defaults: ReviewDefaults;
  knowledgeBase?: KnowledgeBaseSettings;
  workflow?: WorkflowSettings;
  version: string;
  updatedAt: string;
}

// =============================================================================
// Toggle Component
// =============================================================================

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div>
        <div className="text-sm font-medium text-gray-200">{label}</div>
        {description && (
          <div className="text-xs text-gray-500 mt-0.5">{description}</div>
        )}
      </div>
      <button
        type="button"
        className={`toggle ${checked ? 'toggle-on' : 'toggle-off'}`}
        onClick={() => onChange(!checked)}
        role="switch"
        aria-checked={checked}
      >
        <span
          className={`toggle-thumb ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
}

// =============================================================================
// Number Input Component
// =============================================================================

function NumberInput({
  value,
  onChange,
  label,
  description,
  min,
  max,
  step = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  description?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <div className="py-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-sm font-medium text-gray-200">{label}</div>
          {description && (
            <div className="text-xs text-gray-500 mt-0.5">{description}</div>
          )}
        </div>
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          min={min}
          max={max}
          step={step}
          className="input w-24 text-right"
        />
      </div>
    </div>
  );
}

// =============================================================================
// Text Input Component
// =============================================================================

function TextInput({
  value,
  onChange,
  label,
  description,
  placeholder,
  type = 'text',
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  description?: string;
  placeholder?: string;
  type?: 'text' | 'url';
}) {
  return (
    <div className="py-3">
      <div className="text-sm font-medium text-gray-200 mb-1">{label}</div>
      {description && (
        <div className="text-xs text-gray-500 mb-2">{description}</div>
      )}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="input w-full"
      />
    </div>
  );
}

// =============================================================================
// Select Input Component
// =============================================================================

function SelectInput<T extends string>({
  value,
  onChange,
  label,
  description,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  label: string;
  description?: string;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="py-3">
      <div className="text-sm font-medium text-gray-200 mb-1">{label}</div>
      {description && (
        <div className="text-xs text-gray-500 mb-2">{description}</div>
      )}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="input w-full"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// =============================================================================
// Settings Section Component
// =============================================================================

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card mb-6">
      <div className="border-b border-gray-800 pb-4 mb-4">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && (
          <p className="text-sm text-gray-400 mt-1">{description}</p>
        )}
      </div>
      <div className="divide-y divide-gray-800">{children}</div>
    </div>
  );
}

// =============================================================================
// Tab Types
// =============================================================================

type SettingsTab = 'general' | 'projects' | 'workflow' | 'crawler' | 'capture' | 'analysis' | 'knowledge-base' | 'brand-toolkit' | 'competitor-analysis' | 'design-inspiration';

// KB sub-tabs are also valid main hashes
const KB_SUB_HASHES: SettingsTab[] = ['brand-toolkit', 'competitor-analysis', 'design-inspiration'];

const TABS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  {
    id: 'general',
    label: 'General',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    id: 'projects',
    label: 'Projects',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
    ),
  },
  {
    id: 'workflow',
    label: 'Workflow',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
      </svg>
    ),
  },
  {
    id: 'crawler',
    label: 'Crawler',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
      </svg>
    ),
  },
  {
    id: 'capture',
    label: 'Capture',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    id: 'analysis',
    label: 'Analysis',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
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
];

const KB_SUB_TABS: { id: SettingsTab; label: string; description: string }[] = [
  { id: 'knowledge-base', label: 'Overview', description: 'Knowledge base settings and defaults' },
  { id: 'brand-toolkit', label: 'Brand Toolkit', description: 'Colors, typography, and brand assets' },
  { id: 'competitor-analysis', label: 'Competitor Analysis', description: 'Competitor research and benchmarks' },
  { id: 'design-inspiration', label: 'Design Inspiration', description: 'Inspiration sources and references' },
];

// =============================================================================
// Main Settings Page
// =============================================================================

// Types for KB content - matches actual API structure from lib/server/types.ts
interface ProjectBrand {
  id: string;
  projectName: string;
  brand?: {
    id: string;
    name: string;
    description?: string;
    colors: { id: string; name: string; hex: string; usage: string; role: string }[];
    typography: { id: string; role: string; fontFamily: string; weight: string; size: string; usage?: string }[];
    tone: string[];
    assets: { id: string; name: string; type: string; filePath: string; originalFilename: string; mimeType: string; usage?: string }[];
    constraints: string[];
    preferences: string[];
  };
  updatedAt: string;
}

interface SavedCompetitor {
  id: string;
  name: string;
  url: string;
  projectName?: string;
  analysisDate: string;
  screenshotUrl?: string;
}

interface SavedInspiration {
  id: string;
  url: string;
  name: string;
  projectName?: string;
  borrowableAspects: string[];
  screenshotUrl?: string;
  addedAt: string;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Projects state
  const [projects, setProjects] = useState<{ id: string; projectName: string; updatedAt: string }[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);

  // KB content state - use hasFetched to prevent flash of empty state
  const [projectBrands, setProjectBrands] = useState<ProjectBrand[]>([]);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandsHasFetched, setBrandsHasFetched] = useState(false);
  const [savedCompetitors, setSavedCompetitors] = useState<SavedCompetitor[]>([]);
  const [competitorsLoading, setCompetitorsLoading] = useState(false);
  const [competitorsHasFetched, setCompetitorsHasFetched] = useState(false);
  const [savedInspirations, setSavedInspirations] = useState<SavedInspiration[]>([]);
  const [inspirationsLoading, setInspirationsLoading] = useState(false);
  const [inspirationsHasFetched, setInspirationsHasFetched] = useState(false);

  // All valid tabs including KB sub-sections
  const ALL_VALID_TABS: SettingsTab[] = [
    'general', 'projects', 'workflow', 'crawler', 'capture', 'analysis',
    'knowledge-base', 'brand-toolkit', 'competitor-analysis', 'design-inspiration'
  ];

  // Check if current tab is a KB-related tab
  const isKBTab = (tab: SettingsTab) =>
    tab === 'knowledge-base' || KB_SUB_HASHES.includes(tab);

  // Hash-based routing: read hash on mount and listen for hash changes
  useEffect(() => {
    function handleHashChange() {
      const hash = window.location.hash.slice(1) as SettingsTab;
      if (hash && ALL_VALID_TABS.includes(hash)) {
        setActiveTab(hash);
      }
    }

    // Set initial tab from hash
    handleHashChange();

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Update hash when tab changes
  function handleTabChange(tab: SettingsTab) {
    setActiveTab(tab);
    window.history.pushState(null, '', `#${tab}`);
  }

  // Load settings on mount
  useEffect(() => {
    fetchSettings();
  }, []);

  // Load projects when projects tab is active
  useEffect(() => {
    if (activeTab === 'projects' && projects.length === 0 && !projectsLoading) {
      fetchProjects();
    }
  }, [activeTab, projects.length, projectsLoading]);

  // Load KB content when KB tabs are active
  useEffect(() => {
    if (activeTab === 'brand-toolkit' && !brandsHasFetched && !brandsLoading) {
      fetchProjectBrands();
    }
    if (activeTab === 'competitor-analysis' && !competitorsHasFetched && !competitorsLoading) {
      fetchSavedCompetitors();
    }
    if (activeTab === 'design-inspiration' && !inspirationsHasFetched && !inspirationsLoading) {
      fetchSavedInspirations();
    }
  }, [activeTab, brandsHasFetched, brandsLoading, competitorsHasFetched, competitorsLoading, inspirationsHasFetched, inspirationsLoading]);

  async function fetchProjects() {
    setProjectsLoading(true);
    try {
      const res = await fetch('/api/projects/_list/knowledge-base');
      if (res.ok) {
        const data = await res.json();
        setProjects(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      setProjectsLoading(false);
    }
  }

  async function fetchProjectBrands() {
    setBrandsLoading(true);
    try {
      const res = await fetch('/api/projects/_list/knowledge-base');
      if (res.ok) {
        const data = await res.json();
        // Filter to only projects with brand data
        const brandsData = (data.data || []).filter((p: ProjectBrand) => p.brand);
        setProjectBrands(brandsData);
      }
    } catch (err) {
      console.error('Failed to load brands:', err);
    } finally {
      setBrandsLoading(false);
      setBrandsHasFetched(true);
    }
  }

  async function fetchSavedCompetitors() {
    setCompetitorsLoading(true);
    try {
      const res = await fetch('/api/competitor-analysis/saved');
      if (res.ok) {
        const data = await res.json();
        setSavedCompetitors(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load competitors:', err);
    } finally {
      setCompetitorsLoading(false);
      setCompetitorsHasFetched(true);
    }
  }

  async function fetchSavedInspirations() {
    setInspirationsLoading(true);
    try {
      const res = await fetch('/api/inspirations/saved');
      if (res.ok) {
        const data = await res.json();
        setSavedInspirations(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load inspirations:', err);
    } finally {
      setInspirationsLoading(false);
      setInspirationsHasFetched(true);
    }
  }

  async function fetchSettings() {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json() as { data: AppSettings };
        setSettings(data.data);
      } else {
        setError('Failed to load settings');
      }
    } catch (err) {
      setError('Failed to load settings');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function saveSettings() {
    if (!settings) return;

    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });

      if (res.ok) {
        const data = await res.json() as { data: AppSettings };
        setSettings(data.data);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        setError('Failed to save settings');
      }
    } catch (err) {
      setError('Failed to save settings');
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function resetSettings() {
    if (!window.confirm('Are you sure you want to reset all settings to defaults?')) {
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const res = await fetch('/api/settings?action=reset', {
        method: 'POST',
      });

      if (res.ok) {
        const data = await res.json() as { data: AppSettings };
        setSettings(data.data);
        setSaved(true);
        setTimeout(() => setSaved(false), 3000);
      } else {
        setError('Failed to reset settings');
      }
    } catch (err) {
      setError('Failed to reset settings');
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  // Update nested settings
  function updateCrawler(updates: Partial<CrawlerSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      crawler: { ...settings.crawler, ...updates },
    });
  }

  function updateCapture(updates: Partial<CaptureSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      capture: { ...settings.capture, ...updates },
    });
  }

  function updateReview(updates: Partial<ReviewSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      review: { ...settings.review, ...updates },
    });
  }

  function updateDefaults(updates: Partial<ReviewDefaults>) {
    if (!settings) return;
    setSettings({
      ...settings,
      defaults: { ...settings.defaults, ...updates },
    });
  }

  function toggleBreakpoint(name: string) {
    if (!settings) return;
    setSettings({
      ...settings,
      capture: {
        ...settings.capture,
        breakpoints: settings.capture.breakpoints.map((bp) =>
          bp.name === name ? { ...bp, enabled: !bp.enabled } : bp
        ),
      },
    });
  }

  function toggleChecker(checker: string) {
    if (!settings) return;
    const current = settings.review.enabledCheckers;
    const updated = current.includes(checker)
      ? current.filter((c) => c !== checker)
      : [...current, checker];
    updateReview({ enabledCheckers: updated });
  }

  // Knowledge Base settings helpers
  const defaultKBSettings: KnowledgeBaseSettings = {
    enabled: true,
    defaultBorrowableAspects: ['layout', 'typography', 'whitespace', 'cards'],
    defaultPriority: 'medium',
  };

  const kbSettings = settings?.knowledgeBase || defaultKBSettings;

  function updateKnowledgeBase(updates: Partial<KnowledgeBaseSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      knowledgeBase: { ...kbSettings, ...updates },
    });
  }

  function toggleDefaultAspect(aspect: BorrowableAspect) {
    const current = kbSettings.defaultBorrowableAspects;
    const updated = current.includes(aspect)
      ? current.filter((a) => a !== aspect)
      : [...current, aspect];
    updateKnowledgeBase({ defaultBorrowableAspects: updated });
  }

  // Workflow settings helpers
  const defaultWorkflowSettings: WorkflowSettings = {
    enabled: false,
    parallelExecution: true,
    research: {
      inspirationMode: 'manual',
      competitorMode: 'manual',
      maxAutoInspirations: 5,
      maxAutoCompetitors: 5,
      defaultKeywords: [],
    },
    approvalGates: [
      { gateId: 'after-enhanced-recommendations', enabled: true },
      { gateId: 'after-sitemap', enabled: true },
      { gateId: 'after-designer', enabled: true },
    ],
    designer: {
      maxIterationsPerSubPhase: 5,
      maxTotalIterations: 20,
      showIntermediateResults: true,
      learningRetentionCount: 10,
    },
    export: {
      outputDir: './designforge-export',
      includeClaudeCodePrompts: true,
      includeAssetPrompts: true,
      includeTestingInstructions: true,
      includeDeploymentInstructions: false,
      targetFramework: 'nextjs',
      targetStyling: 'tailwind',
    },
    skipPhases: [],
    verboseLogging: false,
  };

  const workflowSettings = settings?.workflow || defaultWorkflowSettings;

  function updateWorkflow(updates: Partial<WorkflowSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      workflow: { ...workflowSettings, ...updates },
    });
  }

  function updateWorkflowResearch(updates: Partial<WorkflowSettings['research']>) {
    updateWorkflow({
      research: { ...workflowSettings.research, ...updates },
    });
  }

  function updateWorkflowDesigner(updates: Partial<DesignerSettings>) {
    updateWorkflow({
      designer: { ...workflowSettings.designer, ...updates },
    });
  }

  function updateWorkflowExport(updates: Partial<ExportSettings>) {
    updateWorkflow({
      export: { ...workflowSettings.export, ...updates },
    });
  }

  function toggleApprovalGate(gateId: ApprovalGateConfig['gateId']) {
    const updated = workflowSettings.approvalGates.map((gate) =>
      gate.gateId === gateId ? { ...gate, enabled: !gate.enabled } : gate
    );
    updateWorkflow({ approvalGates: updated });
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12 text-gray-400">Loading settings...</div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12 text-red-400">
          Failed to load settings. Please refresh the page.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2">Settings</h1>
          <p className="text-gray-400">
            Configure default review options, crawler, capture, and analysis settings
          </p>
        </div>
        <div className="flex items-center gap-3">
          {saved && (
            <span className="text-sm text-emerald-400 animate-slide-up">
              Settings saved
            </span>
          )}
          {error && (
            <span className="text-sm text-red-400">{error}</span>
          )}
          <button onClick={resetSettings} className="btn btn-ghost" disabled={saving}>
            Reset to Defaults
          </button>
          <button onClick={saveSettings} className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 border-b border-gray-800">
        <nav className="flex gap-1 overflow-x-auto pb-px" aria-label="Settings tabs">
          {TABS.map((tab) => {
            // Knowledge Base tab is active if activeTab is knowledge-base or any KB sub-tab
            const isActive = tab.id === 'knowledge-base'
              ? isKBTab(activeTab)
              : activeTab === tab.id;
            return (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleTabChange(tab.id);
                }}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                  isActive
                    ? 'border-violet-500 text-violet-400'
                    : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-600'
                }`}
              >
                {tab.icon}
                {tab.label}
              </a>
            );
          })}
        </nav>
      </div>

      {/* Workflow Tab - 9-Phase Architecture Settings */}
      {activeTab === 'workflow' && (
        <>
          <SettingsSection
            title="Workflow Mode"
            description="Enable the advanced 9-phase workflow for comprehensive design analysis and generation"
          >
            <Toggle
              checked={workflowSettings.enabled}
              onChange={(v) => updateWorkflow({ enabled: v })}
              label="Enable 9-Phase Workflow"
              description="Use the full workflow: Setup → Discovery → Quality → Analysis → Research → Recommendations → Designer → Wrap-up"
            />
            <Toggle
              checked={workflowSettings.parallelExecution}
              onChange={(v) => updateWorkflow({ parallelExecution: v })}
              label="Parallel Phase Execution"
              description="Run Quality, Analysis, and Research phases in parallel for faster completion"
            />
            <Toggle
              checked={workflowSettings.verboseLogging}
              onChange={(v) => updateWorkflow({ verboseLogging: v })}
              label="Verbose Logging"
              description="Enable detailed logging for debugging workflow execution"
            />
          </SettingsSection>

          <SettingsSection
            title="Research Phase (Phase 5)"
            description="Configure how inspiration and competitor research is performed"
          >
            <SelectInput
              value={workflowSettings.research.inspirationMode}
              onChange={(v) => updateWorkflowResearch({ inspirationMode: v })}
              label="Inspiration Discovery Mode"
              description="How to discover design inspirations"
              options={[
                { value: 'manual', label: 'Manual - Wait for user input' },
                { value: 'automatic', label: 'Automatic - AI discovers inspirations' },
                { value: 'hybrid', label: 'Hybrid - AI suggests, user refines' },
              ]}
            />
            <SelectInput
              value={workflowSettings.research.competitorMode}
              onChange={(v) => updateWorkflowResearch({ competitorMode: v })}
              label="Competitor Analysis Mode"
              description="How to discover competitors to analyze"
              options={[
                { value: 'manual', label: 'Manual - Wait for user input' },
                { value: 'automatic', label: 'Automatic - AI discovers competitors' },
                { value: 'hybrid', label: 'Hybrid - AI suggests, user refines' },
              ]}
            />
            <NumberInput
              value={workflowSettings.research.maxAutoInspirations}
              onChange={(v) => updateWorkflowResearch({ maxAutoInspirations: v })}
              label="Max Auto Inspirations"
              description="Maximum inspirations to auto-discover (1-10)"
              min={1}
              max={10}
            />
            <NumberInput
              value={workflowSettings.research.maxAutoCompetitors}
              onChange={(v) => updateWorkflowResearch({ maxAutoCompetitors: v })}
              label="Max Auto Competitors"
              description="Maximum competitors to auto-analyze (1-10)"
              min={1}
              max={10}
            />
            <TextInput
              value={workflowSettings.research.defaultIndustry || ''}
              onChange={(v) => updateWorkflowResearch({ defaultIndustry: v || undefined })}
              label="Default Industry"
              description="Industry/niche for competitor discovery"
              placeholder="e.g., SaaS, E-commerce, Healthcare"
            />
          </SettingsSection>

          <SettingsSection
            title="Approval Gates"
            description="Control checkpoints where user approval is required before proceeding"
          >
            <div className="py-3">
              <div className="text-sm font-medium text-gray-200 mb-1">Approval Checkpoints</div>
              <div className="text-xs text-gray-500 mb-3">
                Enable gates to pause workflow for review and approval
              </div>
              <div className="space-y-2">
                {[
                  { gateId: 'after-enhanced-recommendations' as const, label: 'After Enhanced Recommendations', description: 'Review all recommendations before entering Designer phase' },
                  { gateId: 'after-sitemap' as const, label: 'After Sitemap Design', description: 'Approve sitemap structure before per-page design' },
                  { gateId: 'after-designer' as const, label: 'After Designer', description: 'Final approval before generating export package' },
                ].map((gate) => {
                  const gateConfig = workflowSettings.approvalGates.find((g) => g.gateId === gate.gateId);
                  return (
                    <button
                      key={gate.gateId}
                      onClick={() => toggleApprovalGate(gate.gateId)}
                      className={`w-full p-3 rounded-lg border text-left transition-colors ${
                        gateConfig?.enabled
                          ? 'border-violet-500 bg-violet-500/10 text-white'
                          : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                      }`}
                    >
                      <div className="font-medium text-sm">{gate.label}</div>
                      <div className="text-xs opacity-70">{gate.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title="Designer Phase (Phase 7)"
            description="Configure the iterative design generation with learning"
          >
            <NumberInput
              value={workflowSettings.designer.maxIterationsPerSubPhase}
              onChange={(v) => updateWorkflowDesigner({ maxIterationsPerSubPhase: v })}
              label="Max Iterations Per Sub-Phase"
              description="Maximum revision cycles for each design sub-phase (1-10)"
              min={1}
              max={10}
            />
            <NumberInput
              value={workflowSettings.designer.maxTotalIterations}
              onChange={(v) => updateWorkflowDesigner({ maxTotalIterations: v })}
              label="Max Total Iterations"
              description="Maximum total iterations across all sub-phases (5-50)"
              min={5}
              max={50}
            />
            <Toggle
              checked={workflowSettings.designer.showIntermediateResults}
              onChange={(v) => updateWorkflowDesigner({ showIntermediateResults: v })}
              label="Show Intermediate Results"
              description="Display design previews during generation"
            />
            <NumberInput
              value={workflowSettings.designer.learningRetentionCount}
              onChange={(v) => updateWorkflowDesigner({ learningRetentionCount: v })}
              label="Learning Retention Count"
              description="How many past iterations to consider for learning (5-20)"
              min={5}
              max={20}
            />
          </SettingsSection>

          <SettingsSection
            title="Export Settings (Phase 8)"
            description="Configure the Claude Code export package generation"
          >
            <TextInput
              value={workflowSettings.export.outputDir}
              onChange={(v) => updateWorkflowExport({ outputDir: v })}
              label="Export Output Directory"
              description="Where to save export packages"
              placeholder="./designforge-export"
            />
            <SelectInput
              value={workflowSettings.export.targetFramework}
              onChange={(v) => updateWorkflowExport({ targetFramework: v })}
              label="Target Framework"
              description="Framework for code generation hints"
              options={[
                { value: 'nextjs', label: 'Next.js' },
                { value: 'react', label: 'React' },
                { value: 'vue', label: 'Vue' },
                { value: 'angular', label: 'Angular' },
                { value: 'svelte', label: 'Svelte' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <SelectInput
              value={workflowSettings.export.targetStyling}
              onChange={(v) => updateWorkflowExport({ targetStyling: v })}
              label="Target Styling"
              description="Styling approach for code generation"
              options={[
                { value: 'tailwind', label: 'Tailwind CSS' },
                { value: 'css-modules', label: 'CSS Modules' },
                { value: 'styled-components', label: 'Styled Components' },
                { value: 'sass', label: 'Sass/SCSS' },
                { value: 'other', label: 'Other' },
              ]}
            />
            <Toggle
              checked={workflowSettings.export.includeClaudeCodePrompts}
              onChange={(v) => updateWorkflowExport({ includeClaudeCodePrompts: v })}
              label="Include Claude Code Prompts"
              description="Generate implementation prompts for Claude Code"
            />
            <Toggle
              checked={workflowSettings.export.includeAssetPrompts}
              onChange={(v) => updateWorkflowExport({ includeAssetPrompts: v })}
              label="Include Asset Generation Prompts"
              description="Generate prompts for creating images and other assets"
            />
            <Toggle
              checked={workflowSettings.export.includeTestingInstructions}
              onChange={(v) => updateWorkflowExport({ includeTestingInstructions: v })}
              label="Include Testing Instructions"
              description="Include test plans and QA checklists"
            />
            <Toggle
              checked={workflowSettings.export.includeDeploymentInstructions}
              onChange={(v) => updateWorkflowExport({ includeDeploymentInstructions: v })}
              label="Include Deployment Instructions"
              description="Include deployment guides and configuration"
            />
          </SettingsSection>
        </>
      )}

      {/* General Tab - Review Defaults */}
      {activeTab === 'general' && (
      <SettingsSection
        title="Review Defaults"
        description="Default values for new design reviews. These can be overridden when starting a review."
      >
        <TextInput
          value={settings.defaults.targetUrl}
          onChange={(v) => updateDefaults({ targetUrl: v })}
          label="Default Target URL"
          description="The default URL to review (your dev server)"
          placeholder="http://localhost:3000"
          type="url"
        />
        <SelectInput
          value={settings.defaults.mode}
          onChange={(v) => updateDefaults({ mode: v })}
          label="Default Review Mode"
          description="The type of review to run by default"
          options={[
            { value: 'smoke', label: 'Smoke (Fast, No AI)' },
            { value: 'review', label: 'Review (AI Analysis)' },
            { value: 'audit', label: 'Audit (Comprehensive)' },
          ]}
        />
        <SelectInput
          value={settings.defaults.environment}
          onChange={(v) => updateDefaults({ environment: v })}
          label="Default Environment"
          description="The target environment type"
          options={[
            { value: 'local', label: 'Local Development' },
            { value: 'staging', label: 'Staging' },
            { value: 'production', label: 'Production' },
          ]}
        />
        <TextInput
          value={settings.defaults.codebasePath}
          onChange={(v) => updateDefaults({ codebasePath: v })}
          label="Default Codebase Path"
          description="Path to the project source code for code-aware analysis (optional)"
          placeholder="/path/to/your/project"
        />
        <TextInput
          value={settings.defaults.projectName}
          onChange={(v) => updateDefaults({ projectName: v })}
          label="Default Project Name"
          description="Display name for the project (optional)"
          placeholder="My Project"
        />
        <Toggle
          checked={settings.defaults.codeAwareness}
          onChange={(v) => updateDefaults({ codeAwareness: v })}
          label="Enable Code Awareness by Default"
          description="When codebase path is set, enable code-aware analysis automatically"
        />
      </SettingsSection>
      )}

      {/* Crawler Tab */}
      {activeTab === 'crawler' && (
      <SettingsSection
        title="Crawler Settings"
        description="Configure how the link crawler discovers pages on your site"
      >
        <NumberInput
          value={settings.crawler.maxDepth}
          onChange={(v) => updateCrawler({ maxDepth: v })}
          label="Maximum Depth"
          description="How many levels deep to follow links (1-10)"
          min={1}
          max={10}
        />
        <NumberInput
          value={settings.crawler.maxPages}
          onChange={(v) => updateCrawler({ maxPages: v })}
          label="Maximum Pages"
          description="Maximum number of pages to crawl (1-500)"
          min={1}
          max={500}
        />
        <NumberInput
          value={settings.crawler.concurrency}
          onChange={(v) => updateCrawler({ concurrency: v })}
          label="Concurrency"
          description="Number of pages to crawl simultaneously (1-10)"
          min={1}
          max={10}
        />
        <NumberInput
          value={settings.crawler.timeout / 1000}
          onChange={(v) => updateCrawler({ timeout: v * 1000 })}
          label="Page Timeout (seconds)"
          description="Maximum time to wait for a page to load"
          min={5}
          max={120}
        />
      </SettingsSection>
      )}

      {/* Capture Tab */}
      {activeTab === 'capture' && (
      <SettingsSection
        title="Screenshot Capture"
        description="Configure screenshot capture settings and screen sizes"
      >
        <div className="py-3">
          <div className="text-sm font-medium text-gray-200 mb-1">Screen Sizes</div>
          <div className="text-xs text-gray-500 mb-3">
            Select which breakpoints to capture screenshots at
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {settings.capture.breakpoints.map((bp) => (
              <button
                key={bp.name}
                onClick={() => toggleBreakpoint(bp.name)}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  bp.enabled
                    ? 'border-violet-500 bg-violet-500/10 text-white'
                    : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                }`}
              >
                <div className="font-medium capitalize">{bp.name}</div>
                <div className="text-xs opacity-70">{bp.width}px</div>
              </button>
            ))}
          </div>
        </div>
        <Toggle
          checked={settings.capture.captureLight}
          onChange={(v) => updateCapture({ captureLight: v })}
          label="Light Mode Screenshots"
          description="Capture screenshots with light color scheme"
        />
        <Toggle
          checked={settings.capture.captureDark}
          onChange={(v) => updateCapture({ captureDark: v })}
          label="Dark Mode Screenshots"
          description="Capture screenshots with dark color scheme (prefers-color-scheme: dark)"
        />
        <Toggle
          checked={settings.capture.fullPage}
          onChange={(v) => updateCapture({ fullPage: v })}
          label="Full Page Screenshots"
          description="Capture entire scrollable page instead of just viewport"
        />
        <Toggle
          checked={settings.capture.waitForImages}
          onChange={(v) => updateCapture({ waitForImages: v })}
          label="Wait for Images"
          description="Wait for all images to load before capturing"
        />
        <Toggle
          checked={settings.capture.waitForFonts}
          onChange={(v) => updateCapture({ waitForFonts: v })}
          label="Wait for Fonts"
          description="Wait for custom fonts to load before capturing"
        />
        <NumberInput
          value={settings.capture.additionalWaitMs}
          onChange={(v) => updateCapture({ additionalWaitMs: v })}
          label="Additional Wait (ms)"
          description="Extra time to wait after page load for animations"
          min={0}
          max={5000}
          step={100}
        />
      </SettingsSection>
      )}

      {/* Analysis Tab */}
      {activeTab === 'analysis' && (
      <SettingsSection
        title="Review & Analysis"
        description="Configure AI analysis and optional review features"
      >
        <Toggle
          checked={settings.review.multiPhaseReview}
          onChange={(v) => updateReview({ multiPhaseReview: v })}
          label="Multi-Phase AI Review"
          description="Enable comprehensive multi-phase AI analysis (slower but more thorough)"
        />
        <Toggle
          checked={settings.review.copyAnalysis}
          onChange={(v) => updateReview({ copyAnalysis: v })}
          label="Copy Analysis"
          description="Analyze text content for clarity, tone, and messaging"
        />
        <Toggle
          checked={settings.review.inspiration}
          onChange={(v) => updateReview({ inspiration: v })}
          label="Inspiration Comparison"
          description="Compare designs against curated inspiration examples"
        />
        <div className="py-3">
          <div className="text-sm font-medium text-gray-200 mb-1">Quality Checkers</div>
          <div className="text-xs text-gray-500 mb-3">
            Select which automated checks to run during review
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {[
              { id: 'axe', label: 'Accessibility (axe)', description: 'WCAG compliance' },
              { id: 'contrast', label: 'Contrast', description: 'Color contrast ratios' },
              { id: 'touch-target', label: 'Touch Targets', description: 'Mobile tap targets' },
              { id: 'heading', label: 'Heading Structure', description: 'Semantic headings' },
              { id: 'seo', label: 'SEO', description: 'Search optimization' },
              { id: 'console', label: 'Console Errors', description: 'JS errors & warnings' },
            ].map((checker) => (
              <button
                key={checker.id}
                onClick={() => toggleChecker(checker.id)}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  settings.review.enabledCheckers.includes(checker.id)
                    ? 'border-violet-500 bg-violet-500/10 text-white'
                    : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                }`}
              >
                <div className="font-medium text-sm">{checker.label}</div>
                <div className="text-xs opacity-70">{checker.description}</div>
              </button>
            ))}
          </div>
        </div>
      </SettingsSection>
      )}

      {/* Projects Tab */}
      {activeTab === 'projects' && (
        <SettingsSection
          title="Projects"
          description="Manage your design review projects and their associated resources"
        >
          <div className="py-3">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-sm font-medium text-gray-200">All Projects</div>
                <div className="text-xs text-gray-500">
                  View and manage projects with their knowledge bases and resources
                </div>
              </div>
              <button className="btn btn-primary text-sm">
                + New Project
              </button>
            </div>

            {projectsLoading ? (
              <div className="text-center py-8 text-gray-500">Loading projects...</div>
            ) : projects.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
                <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                <p className="text-gray-400 text-sm mb-2">No projects yet</p>
                <p className="text-gray-500 text-xs mb-4">Create a project to start organizing your design reviews</p>
                <button className="btn btn-secondary text-sm">
                  Create Your First Project
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {projects.map((project) => (
                  <a
                    key={project.id}
                    href={`/projects/${encodeURIComponent(project.projectName)}`}
                    className="block p-4 bg-gray-800/50 rounded-lg border border-gray-700 hover:border-violet-500/50 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-white">{project.projectName}</div>
                        <div className="text-xs text-gray-500 mt-1">
                          Last updated: {new Date(project.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-1 text-xs bg-gray-700 rounded">KB</span>
                        <span className="px-2 py-1 text-xs bg-gray-700 rounded">Brand</span>
                        <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="py-3 border-t border-gray-800">
            <div className="text-sm font-medium text-gray-200 mb-1">Project Templates</div>
            <div className="text-xs text-gray-500 mb-3">
              Pre-configured project setups for common use cases
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
                <div className="text-sm font-medium text-white mb-1">SaaS Landing Page</div>
                <div className="text-xs text-gray-500">Includes competitor analysis, modern design patterns</div>
              </button>
              <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
                <div className="text-sm font-medium text-white mb-1">E-commerce Site</div>
                <div className="text-xs text-gray-500">Product pages, cart, checkout optimizations</div>
              </button>
              <button className="p-4 text-left bg-gray-800/30 rounded-lg border border-gray-700 hover:border-gray-600 transition-colors">
                <div className="text-sm font-medium text-white mb-1">Marketing Site</div>
                <div className="text-xs text-gray-500">Brand-focused, conversion-optimized layouts</div>
              </button>
            </div>
          </div>
        </SettingsSection>
      )}

      {/* Knowledge Base Tabs (shows for knowledge-base and all KB sub-tabs) */}
      {isKBTab(activeTab) && (
        <>
          {/* KB Sub-Tab Navigation */}
          <div className="mb-6 bg-gray-900/50 rounded-lg p-1 flex gap-1">
            {KB_SUB_TABS.map((tab) => (
              <a
                key={tab.id}
                href={`#${tab.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleTabChange(tab.id);
                }}
                className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors text-center ${
                  activeTab === tab.id
                    ? 'bg-violet-600 text-white'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                }`}
              >
                {tab.label}
              </a>
            ))}
          </div>

          {/* Knowledge Base Overview */}
          {activeTab === 'knowledge-base' && (
            <SettingsSection
              title="Knowledge Base Settings"
              description="Configure default settings for knowledge bases"
            >
              <Toggle
                checked={kbSettings.enabled}
                onChange={(v) => updateKnowledgeBase({ enabled: v })}
                label="Enable Knowledge Base by Default"
                description="Automatically use knowledge base (if available) when starting reviews"
              />
              <SelectInput
                value={kbSettings.defaultPriority}
                onChange={(v) => updateKnowledgeBase({ defaultPriority: v })}
                label="Default Aspect Priority"
                description="Default priority level for borrowable aspects in new inspirations"
                options={[
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
              <div className="py-3">
                <div className="text-sm font-medium text-gray-200 mb-1">Default Borrowable Aspects</div>
                <div className="text-xs text-gray-500 mb-3">
                  Select which design aspects are enabled by default when creating new inspirations
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {ALL_BORROWABLE_ASPECTS.map((aspect) => (
                    <button
                      key={aspect}
                      onClick={() => toggleDefaultAspect(aspect)}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        kbSettings.defaultBorrowableAspects.includes(aspect)
                          ? 'border-violet-500 bg-violet-500/10 text-white'
                          : 'border-gray-700 bg-gray-800/50 text-gray-400 hover:border-gray-600'
                      }`}
                    >
                      <div className="font-medium text-sm">{ASPECT_LABELS[aspect]}</div>
                    </button>
                  ))}
                </div>
                <div className="mt-2 text-xs text-gray-500">
                  {kbSettings.defaultBorrowableAspects.length} of {ALL_BORROWABLE_ASPECTS.length} aspects selected
                </div>
              </div>
            </SettingsSection>
          )}

          {/* Brand Toolkit - Lists project brands */}
          {activeTab === 'brand-toolkit' && (
            <SettingsSection
              title="Brand Toolkit"
              description="Brand colors, typography, and assets from your projects"
            >
              {brandsLoading ? (
                <div className="text-center py-8 text-gray-500">Loading brands...</div>
              ) : projectBrands.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
                  <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                  </svg>
                  <p className="text-gray-400 text-sm mb-2">No brand toolkits configured</p>
                  <p className="text-gray-500 text-xs mb-4">Configure brand settings in your projects to see them here</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {projectBrands.map((project) => {
                    // Get logos from assets
                    const logos = project.brand?.assets?.filter(a => a.type === 'logo') || [];

                    return (
                      <div key={project.id} className="p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-3">
                            {/* Show first logo if available */}
                            {logos.length > 0 && (
                              <img
                                src={`/api/projects/${encodeURIComponent(project.projectName)}/assets/${logos[0].filePath}`}
                                alt={logos[0].name}
                                className="w-10 h-10 object-contain rounded border border-gray-600 bg-white"
                              />
                            )}
                            <div>
                              <div className="text-sm font-medium text-white">{project.projectName}</div>
                              <div className="text-xs text-gray-500">{project.brand?.name || 'Unnamed brand'}</div>
                            </div>
                          </div>
                          <a
                            href={`/projects/${encodeURIComponent(project.projectName)}#brand-toolkit`}
                            className="btn btn-ghost text-xs"
                          >
                            Edit
                          </a>
                        </div>

                        {/* Colors */}
                        {project.brand?.colors && project.brand.colors.length > 0 && (
                          <div className="mb-3">
                            <div className="text-xs text-gray-500 mb-1">Colors</div>
                            <div className="flex gap-2 flex-wrap">
                              {project.brand.colors.slice(0, 8).map((color) => (
                                <div
                                  key={color.id}
                                  className="w-8 h-8 rounded border border-gray-600 shadow-sm"
                                  style={{ backgroundColor: color.hex }}
                                  title={`${color.name} - ${color.hex}`}
                                />
                              ))}
                              {project.brand.colors.length > 8 && (
                                <div className="w-8 h-8 rounded border border-gray-600 bg-gray-700 flex items-center justify-center text-xs text-gray-400">
                                  +{project.brand.colors.length - 8}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Typography */}
                        {project.brand?.typography && project.brand.typography.length > 0 && (
                          <div className="mb-3">
                            <div className="text-xs text-gray-500 mb-1">Typography</div>
                            <div className="flex flex-wrap gap-2">
                              {project.brand.typography.map((font) => (
                                <span
                                  key={font.id}
                                  className="px-2 py-1 text-xs bg-gray-700 rounded"
                                  title={`${font.role}: ${font.fontFamily} ${font.weight} ${font.size}`}
                                >
                                  {font.fontFamily}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Logos count */}
                        {logos.length > 0 && (
                          <div className="text-xs text-gray-400">
                            {logos.length} logo{logos.length > 1 ? 's' : ''} uploaded
                          </div>
                        )}

                        {/* Show message if no brand elements configured */}
                        {(!project.brand?.colors?.length && !project.brand?.typography?.length && !logos.length) && (
                          <div className="text-xs text-gray-500 italic">
                            No brand elements configured yet
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </SettingsSection>
          )}

          {/* Competitor Analysis - Lists saved competitors */}
          {activeTab === 'competitor-analysis' && (
            <SettingsSection
              title="Competitor Analysis"
              description="Saved competitor websites and analysis results"
            >
              {(!competitorsHasFetched || competitorsLoading) ? (
                <div className="text-center py-8 text-gray-500">Loading competitors...</div>
              ) : savedCompetitors.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
                  <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <p className="text-gray-400 text-sm mb-2">No competitors analyzed yet</p>
                  <p className="text-gray-500 text-xs mb-4">Run a competitor analysis from a project to save results here</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {savedCompetitors.map((competitor) => (
                    <div key={competitor.id} className="p-4 bg-gray-800/50 rounded-lg border border-gray-700 flex items-center gap-4">
                      {competitor.screenshotUrl ? (
                        <img
                          src={competitor.screenshotUrl}
                          alt={competitor.name}
                          className="w-16 h-12 object-cover rounded border border-gray-600"
                        />
                      ) : (
                        <div className="w-16 h-12 bg-gray-700 rounded border border-gray-600 flex items-center justify-center">
                          <svg className="w-6 h-6 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" />
                          </svg>
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white truncate">{competitor.name}</div>
                        <div className="text-xs text-gray-500 truncate">{competitor.url}</div>
                        {competitor.projectName && (
                          <div className="text-xs text-gray-400 mt-1">Project: {competitor.projectName}</div>
                        )}
                      </div>
                      <div className="text-xs text-gray-500">
                        {new Date(competitor.analysisDate).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="py-3 border-t border-gray-800 mt-4">
                <div className="text-sm font-medium text-gray-200 mb-1">Default Analysis Settings</div>
                <div className="text-xs text-gray-500 mb-3">
                  Configure default settings for new competitor analyses
                </div>
                <NumberInput
                  value={workflowSettings.research.maxAutoCompetitors}
                  onChange={(v) => updateWorkflowResearch({ maxAutoCompetitors: v })}
                  label="Max Auto Competitors"
                  description="Maximum competitors to auto-discover (1-10)"
                  min={1}
                  max={10}
                />
                <SelectInput
                  value={workflowSettings.research.competitorMode}
                  onChange={(v) => updateWorkflowResearch({ competitorMode: v })}
                  label="Discovery Mode"
                  description="How to discover competitors"
                  options={[
                    { value: 'manual', label: 'Manual - Wait for user input' },
                    { value: 'automatic', label: 'Automatic - AI discovers competitors' },
                    { value: 'hybrid', label: 'Hybrid - AI suggests, user refines' },
                  ]}
                />
              </div>
            </SettingsSection>
          )}

          {/* Design Inspiration - Lists saved inspirations */}
          {activeTab === 'design-inspiration' && (
            <SettingsSection
              title="Design Inspiration"
              description="Saved design inspiration websites and references"
            >
              {(!inspirationsHasFetched || inspirationsLoading) ? (
                <div className="text-center py-8 text-gray-500">Loading inspirations...</div>
              ) : savedInspirations.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-gray-700 rounded-lg">
                  <svg className="w-12 h-12 mx-auto text-gray-600 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-gray-400 text-sm mb-2">No inspirations saved yet</p>
                  <p className="text-gray-500 text-xs mb-4">Add design inspirations from project runs to build your library</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {savedInspirations.map((inspiration) => (
                    <div key={inspiration.id} className="p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                      {inspiration.screenshotUrl ? (
                        <img
                          src={inspiration.screenshotUrl}
                          alt={inspiration.name}
                          className="w-full h-32 object-cover rounded border border-gray-600 mb-3"
                        />
                      ) : (
                        <div className="w-full h-32 bg-gray-700 rounded border border-gray-600 mb-3 flex items-center justify-center">
                          <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                      )}
                      <div className="text-sm font-medium text-white truncate mb-1">{inspiration.name}</div>
                      <div className="text-xs text-gray-500 truncate mb-2">{inspiration.url}</div>
                      <div className="flex flex-wrap gap-1">
                        {inspiration.borrowableAspects.slice(0, 3).map((aspect) => (
                          <span key={aspect} className="px-2 py-0.5 text-xs bg-gray-700 rounded">
                            {aspect}
                          </span>
                        ))}
                        {inspiration.borrowableAspects.length > 3 && (
                          <span className="px-2 py-0.5 text-xs text-gray-500">
                            +{inspiration.borrowableAspects.length - 3}
                          </span>
                        )}
                      </div>
                      {inspiration.projectName && (
                        <div className="text-xs text-gray-400 mt-2">Project: {inspiration.projectName}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </SettingsSection>
          )}
        </>
      )}

      {/* Footer Info */}
      <div className="text-center text-sm text-gray-500">
        Settings last updated: {new Date(settings.updatedAt).toLocaleString()}
      </div>
    </div>
  );
}
