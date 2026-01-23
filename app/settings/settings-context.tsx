'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// =============================================================================
// Types (extracted from original settings page)
// =============================================================================

export interface CrawlerSettings {
  maxDepth: number;
  maxPages: number;
  concurrency: number;
  timeout: number;
  excludePatterns: string[];
  includePatterns: string[];
}

export interface CaptureSettings {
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

export interface ReviewSettings {
  multiPhaseReview: boolean;
  copyAnalysis: boolean;
  inspiration: boolean;
  enabledCheckers: string[];
}

export interface ReviewDefaults {
  targetUrl: string;
  mode: 'smoke' | 'review' | 'audit';
  codebasePath: string;
  projectName: string;
  codeAwareness: boolean;
  environment: 'local' | 'staging' | 'production';
}

export type BorrowableAspect =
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

export const ALL_BORROWABLE_ASPECTS: BorrowableAspect[] = [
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

export const ASPECT_LABELS: Record<BorrowableAspect, string> = {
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

export interface KnowledgeBaseSettings {
  enabled: boolean;
  defaultBorrowableAspects: BorrowableAspect[];
  defaultPriority: 'high' | 'medium' | 'low';
}

export type ResearchInputMode = 'automatic' | 'manual' | 'hybrid';
export type TargetFramework = 'nextjs' | 'react' | 'vue' | 'angular' | 'svelte' | 'other';
export type TargetStyling = 'tailwind' | 'css-modules' | 'styled-components' | 'sass' | 'other';

export interface ApprovalGateConfig {
  gateId: 'after-enhanced-recommendations' | 'after-sitemap' | 'after-designer';
  enabled: boolean;
  autoSkipAfterMs?: number;
  autoApprove?: boolean;
}

export interface DesignerSettings {
  maxIterationsPerSubPhase: number;
  maxTotalIterations: number;
  showIntermediateResults: boolean;
  autoApproveAfterIterations?: number;
  learningRetentionCount: number;
}

export interface ExportSettings {
  outputDir: string;
  includeClaudeCodePrompts: boolean;
  includeAssetPrompts: boolean;
  includeTestingInstructions: boolean;
  includeDeploymentInstructions: boolean;
  targetFramework: TargetFramework;
  targetStyling: TargetStyling;
}

export interface WorkflowSettings {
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

export interface AppSettings {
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
// Default Settings
// =============================================================================

export const defaultKBSettings: KnowledgeBaseSettings = {
  enabled: true,
  defaultBorrowableAspects: ['layout', 'typography', 'whitespace', 'cards'],
  defaultPriority: 'medium',
};

export const defaultWorkflowSettings: WorkflowSettings = {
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

// =============================================================================
// Context
// =============================================================================

interface SettingsContextValue {
  settings: AppSettings | null;
  setSettings: (settings: AppSettings | null) => void;
  loading: boolean;
  saving: boolean;
  saved: boolean;
  error: string | null;
  saveSettings: () => Promise<void>;
  resetSettings: () => Promise<void>;

  // Update helpers
  updateCrawler: (updates: Partial<CrawlerSettings>) => void;
  updateCapture: (updates: Partial<CaptureSettings>) => void;
  updateReview: (updates: Partial<ReviewSettings>) => void;
  updateDefaults: (updates: Partial<ReviewDefaults>) => void;
  updateKnowledgeBase: (updates: Partial<KnowledgeBaseSettings>) => void;
  updateWorkflow: (updates: Partial<WorkflowSettings>) => void;
  updateWorkflowResearch: (updates: Partial<WorkflowSettings['research']>) => void;
  updateWorkflowDesigner: (updates: Partial<DesignerSettings>) => void;
  updateWorkflowExport: (updates: Partial<ExportSettings>) => void;

  // Toggle helpers
  toggleBreakpoint: (name: string) => void;
  toggleChecker: (checker: string) => void;
  toggleDefaultAspect: (aspect: BorrowableAspect) => void;
  toggleApprovalGate: (gateId: ApprovalGateConfig['gateId']) => void;

  // Computed values
  kbSettings: KnowledgeBaseSettings;
  workflowSettings: WorkflowSettings;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}

// =============================================================================
// Provider
// =============================================================================

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load settings on mount
  useEffect(() => {
    fetchSettings();
  }, []);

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

  const kbSettings = settings?.knowledgeBase || defaultKBSettings;

  function updateKnowledgeBase(updates: Partial<KnowledgeBaseSettings>) {
    if (!settings) return;
    setSettings({
      ...settings,
      knowledgeBase: { ...kbSettings, ...updates },
    });
  }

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

  function toggleDefaultAspect(aspect: BorrowableAspect) {
    const current = kbSettings.defaultBorrowableAspects;
    const updated = current.includes(aspect)
      ? current.filter((a) => a !== aspect)
      : [...current, aspect];
    updateKnowledgeBase({ defaultBorrowableAspects: updated });
  }

  function toggleApprovalGate(gateId: ApprovalGateConfig['gateId']) {
    const updated = workflowSettings.approvalGates.map((gate) =>
      gate.gateId === gateId ? { ...gate, enabled: !gate.enabled } : gate
    );
    updateWorkflow({ approvalGates: updated });
  }

  const value: SettingsContextValue = {
    settings,
    setSettings,
    loading,
    saving,
    saved,
    error,
    saveSettings,
    resetSettings,
    updateCrawler,
    updateCapture,
    updateReview,
    updateDefaults,
    updateKnowledgeBase,
    updateWorkflow,
    updateWorkflowResearch,
    updateWorkflowDesigner,
    updateWorkflowExport,
    toggleBreakpoint,
    toggleChecker,
    toggleDefaultAspect,
    toggleApprovalGate,
    kbSettings,
    workflowSettings,
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}
