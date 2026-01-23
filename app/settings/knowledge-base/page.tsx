'use client';

import { useSettings, ALL_BORROWABLE_ASPECTS, ASPECT_LABELS, type BorrowableAspect } from '../settings-context';
import { SettingsSection, Toggle, SelectInput } from '../_components/settings-ui';

export default function KnowledgeBaseOverviewPage() {
  const { kbSettings, updateKnowledgeBase, toggleDefaultAspect } = useSettings();

  return (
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
  );
}
