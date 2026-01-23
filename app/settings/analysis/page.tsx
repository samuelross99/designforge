'use client';

import { useSettings } from '../settings-context';
import { SettingsSection, Toggle } from '../_components/settings-ui';

export default function AnalysisSettingsPage() {
  const { settings, updateReview, toggleChecker } = useSettings();

  if (!settings) return null;

  return (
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
  );
}
