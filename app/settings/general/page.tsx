'use client';

import { useSettings } from '../settings-context';
import { SettingsSection, Toggle, TextInput, SelectInput } from '../_components/settings-ui';

export default function GeneralSettingsPage() {
  const { settings, updateDefaults } = useSettings();

  if (!settings) return null;

  return (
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
  );
}
