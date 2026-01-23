'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { SettingsProvider, useSettings } from './settings-context';

// =============================================================================
// Tab Configuration
// =============================================================================

type SettingsTab = 'general' | 'projects' | 'workflow' | 'crawler' | 'capture' | 'analysis' | 'knowledge-base';

const TABS: { id: SettingsTab; path: string; label: string; icon: React.ReactNode }[] = [
  {
    id: 'general',
    path: '/settings/general',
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
    path: '/settings/projects',
    label: 'Projects',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
    ),
  },
  {
    id: 'workflow',
    path: '/settings/workflow',
    label: 'Workflow',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
      </svg>
    ),
  },
  {
    id: 'crawler',
    path: '/settings/crawler',
    label: 'Crawler',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
      </svg>
    ),
  },
  {
    id: 'capture',
    path: '/settings/capture',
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
    path: '/settings/analysis',
    label: 'Analysis',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
  },
  {
    id: 'knowledge-base',
    path: '/settings/knowledge-base',
    label: 'Knowledge Base',
    icon: (
      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    ),
  },
];

// Knowledge base sub-paths
const KB_PATHS = [
  '/settings/knowledge-base',
  '/settings/knowledge-base/brand-toolkit',
  '/settings/knowledge-base/competitor-analysis',
  '/settings/knowledge-base/design-inspiration',
];

// =============================================================================
// Settings Header Component
// =============================================================================

function SettingsHeader() {
  const { saving, saved, error, saveSettings, resetSettings } = useSettings();

  return (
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
  );
}

// =============================================================================
// Tab Navigation Component
// =============================================================================

function TabNavigation() {
  const pathname = usePathname();

  // Check if current path is under knowledge-base
  const isKBPath = KB_PATHS.some(path => pathname === path || pathname.startsWith(path + '/'));

  return (
    <div className="mb-6 border-b border-gray-800">
      <nav className="flex gap-1 overflow-x-auto pb-px" aria-label="Settings tabs">
        {TABS.map((tab) => {
          // Knowledge Base tab is active if any KB sub-path is active
          const isActive = tab.id === 'knowledge-base'
            ? isKBPath
            : pathname === tab.path || pathname.startsWith(tab.path + '/');

          return (
            <Link
              key={tab.id}
              href={tab.path}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                isActive
                  ? 'border-violet-500 text-violet-400'
                  : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-600'
              }`}
            >
              {tab.icon}
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

// =============================================================================
// Settings Footer Component
// =============================================================================

function SettingsFooter() {
  const { settings } = useSettings();

  if (!settings) return null;

  return (
    <div className="text-center text-sm text-gray-500 mt-6">
      Settings last updated: {new Date(settings.updatedAt).toLocaleString()}
    </div>
  );
}

// =============================================================================
// Layout Content Component
// =============================================================================

function SettingsLayoutContent({ children }: { children: React.ReactNode }) {
  const { loading, settings } = useSettings();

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
      <SettingsHeader />
      <TabNavigation />
      {children}
      <SettingsFooter />
    </div>
  );
}

// =============================================================================
// Main Layout
// =============================================================================

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <SettingsProvider>
      <SettingsLayoutContent>{children}</SettingsLayoutContent>
    </SettingsProvider>
  );
}
