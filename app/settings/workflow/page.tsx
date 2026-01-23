'use client';

import { useSettings, type ApprovalGateConfig } from '../settings-context';
import { SettingsSection, Toggle, NumberInput, TextInput, SelectInput } from '../_components/settings-ui';

export default function WorkflowSettingsPage() {
  const {
    workflowSettings,
    updateWorkflow,
    updateWorkflowResearch,
    updateWorkflowDesigner,
    updateWorkflowExport,
    toggleApprovalGate,
  } = useSettings();

  return (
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
  );
}
