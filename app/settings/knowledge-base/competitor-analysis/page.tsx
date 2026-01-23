'use client';

import { useState, useEffect } from 'react';
import { useSettings } from '../../settings-context';
import { SettingsSection, NumberInput, SelectInput } from '../../_components/settings-ui';

interface SavedCompetitor {
  id: string;
  name: string;
  url: string;
  projectName?: string;
  analysisDate: string;
  screenshotUrl?: string;
}

export default function CompetitorAnalysisPage() {
  const { workflowSettings, updateWorkflowResearch } = useSettings();
  const [savedCompetitors, setSavedCompetitors] = useState<SavedCompetitor[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (!hasFetched && !loading) {
      fetchSavedCompetitors();
    }
  }, [hasFetched, loading]);

  async function fetchSavedCompetitors() {
    setLoading(true);
    try {
      const res = await fetch('/api/competitor-analysis/saved');
      if (res.ok) {
        const data = await res.json();
        setSavedCompetitors(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load competitors:', err);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  }

  return (
    <SettingsSection
      title="Competitor Analysis"
      description="Saved competitor websites and analysis results"
    >
      {(!hasFetched || loading) ? (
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
  );
}
