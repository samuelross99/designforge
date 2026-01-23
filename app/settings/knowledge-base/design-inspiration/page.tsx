'use client';

import { useState, useEffect } from 'react';
import { SettingsSection } from '../../_components/settings-ui';

interface SavedInspiration {
  id: string;
  url: string;
  name: string;
  projectName?: string;
  borrowableAspects: string[];
  screenshotUrl?: string;
  addedAt: string;
}

export default function DesignInspirationPage() {
  const [savedInspirations, setSavedInspirations] = useState<SavedInspiration[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  useEffect(() => {
    if (!hasFetched && !loading) {
      fetchSavedInspirations();
    }
  }, [hasFetched, loading]);

  async function fetchSavedInspirations() {
    setLoading(true);
    try {
      const res = await fetch('/api/inspirations/saved');
      if (res.ok) {
        const data = await res.json();
        setSavedInspirations(data.data || []);
      }
    } catch (err) {
      console.error('Failed to load inspirations:', err);
    } finally {
      setLoading(false);
      setHasFetched(true);
    }
  }

  return (
    <SettingsSection
      title="Design Inspiration"
      description="Saved design inspiration websites and references"
    >
      {(!hasFetched || loading) ? (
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
  );
}
