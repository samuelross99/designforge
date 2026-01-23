'use client';

import { useState, useMemo, useEffect } from 'react';
import type {
  PageDesignSpec,
  LayoutSpec,
  UISpec,
  UXSpec,
  AnimationSpec,
  ContentSpec,
  SectionSpec,
  ComponentSpec,
  FeedbackThread,
  RegenerationScope,
  ImageAsset,
  VideoAsset,
  CopyBlock,
} from '../../lib/types/page-designer';

// =============================================================================
// Types
// =============================================================================

interface PageDesignEditorProps {
  runId: string;
  pageDesign: PageDesignSpec;
  onClose: () => void;
  onUpdate: (updates: Partial<PageDesignSpec>) => Promise<void>;
  onRegenerate: (scope: RegenerationScope, instructions: string, options?: {
    targetSectionId?: string;
    keepElements?: string[];
    feedbackIds?: string[];
  }) => Promise<void>;
  onAddFeedback: (input: {
    text: string;
    author: string;
    type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
    priority?: 'low' | 'medium' | 'high' | 'critical';
    parentThreadId?: string;
  }) => Promise<void>;
  onUpdateFeedback: (input: {
    threadId: string;
    status?: 'open' | 'resolved' | 'wont-fix';
  }) => Promise<void>;
  onApprove: (options?: { reviewer?: string; comments?: string }) => Promise<void>;
  onRegenerateAsset?: (assetId: string, assetType: 'image' | 'video', guidance: string) => Promise<void>;
  isRegenerating: boolean;
}

type EditorTab = 'overview' | 'layout' | 'ui' | 'ux' | 'animation' | 'content' | 'preview' | 'feedback';

// =============================================================================
// Constants
// =============================================================================

const TABS: { id: EditorTab; label: string; icon: string }[] = [
  { id: 'overview', label: 'Overview', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z' },
  { id: 'layout', label: 'Layout', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z' },
  { id: 'ui', label: 'UI Design', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
  { id: 'ux', label: 'UX Design', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
  { id: 'animation', label: 'Animation', icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z' },
  { id: 'content', label: 'Content', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
  { id: 'preview', label: 'Preview', icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z' },
  { id: 'feedback', label: 'Feedback', icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z' },
];

const REGENERATION_SCOPES: { value: RegenerationScope; label: string; description: string }[] = [
  { value: 'full', label: 'Full Page', description: 'Regenerate entire page design' },
  { value: 'layout', label: 'Layout Only', description: 'Regenerate layout structure' },
  { value: 'ui', label: 'UI Design', description: 'Regenerate visual design elements' },
  { value: 'ux', label: 'UX Design', description: 'Regenerate user experience flows' },
  { value: 'animation', label: 'Animations', description: 'Regenerate animation specs' },
  { value: 'copy', label: 'Copy/Text', description: 'Regenerate text content' },
  { value: 'images', label: 'Images', description: 'Regenerate image specifications' },
  { value: 'videos', label: 'Videos', description: 'Regenerate video specifications' },
  { value: 'section', label: 'Section', description: 'Regenerate a specific section' },
];

// =============================================================================
// Sub-Components: Overview Tab
// =============================================================================

function OverviewTab({ design, components }: { design: PageDesignSpec; components: ComponentSpec[] }) {
  return (
    <div className="space-y-6">
      {/* Page Summary */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">Page Info</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Title:</span>
              <span className="text-white">{design.title}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Path:</span>
              <span className="text-white font-mono">{design.sitemapPagePath}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Type:</span>
              <span className="text-white">{design.pageType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Version:</span>
              <span className="text-white">{design.version}</span>
            </div>
          </div>
        </div>

        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">Timestamps</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Generated:</span>
              <span className="text-white">
                {design.generatedAt ? new Date(design.generatedAt).toLocaleString() : '-'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Modified:</span>
              <span className="text-white">
                {design.lastModifiedAt ? new Date(design.lastModifiedAt).toLocaleString() : '-'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Approved:</span>
              <span className="text-white">
                {design.approvedAt ? new Date(design.approvedAt).toLocaleString() : '-'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Scores */}
      {design.scores && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Design Scores</h4>
          <div className="grid grid-cols-3 gap-4">
            {design.scores.layoutScore !== undefined && (
              <ScoreCard label="Layout" score={design.scores.layoutScore} />
            )}
            {design.scores.uiScore !== undefined && (
              <ScoreCard label="UI" score={design.scores.uiScore} />
            )}
            {design.scores.uxScore !== undefined && (
              <ScoreCard label="UX" score={design.scores.uxScore} />
            )}
            {design.scores.accessibilityScore !== undefined && (
              <ScoreCard label="Accessibility" score={design.scores.accessibilityScore} />
            )}
            {design.scores.performanceScore !== undefined && (
              <ScoreCard label="Performance" score={design.scores.performanceScore} />
            )}
            {design.scores.overallScore !== undefined && (
              <ScoreCard label="Overall" score={design.scores.overallScore} highlight />
            )}
          </div>
        </div>
      )}

      {/* Purpose & Rationale */}
      {design.purpose && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">Purpose</h4>
          <p className="text-white text-sm">{design.purpose}</p>
        </div>
      )}

      {design.rationale && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-2">Design Rationale</h4>
          <p className="text-gray-300 text-sm">{design.rationale}</p>
        </div>
      )}

      {/* Sections Overview */}
      {design.layout?.sections && design.layout.sections.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Sections ({design.layout.sections.length})
          </h4>
          <div className="space-y-2">
            {design.layout.sections.map((section, index) => (
              <div
                key={section.id}
                className="flex items-center justify-between p-2 bg-gray-900/50 rounded"
              >
                <div>
                  <span className="text-white text-sm">{section.name}</span>
                  <span className="text-gray-500 text-xs ml-2">({section.type})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-600">
                    {section.componentIds?.length || 0} components
                  </span>
                  <span className="text-xs text-gray-600">#{index + 1}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ScoreCard({ label, score, highlight }: { label: string; score: number; highlight?: boolean }) {
  const getScoreColor = (s: number) => {
    if (s >= 80) return 'text-emerald-400';
    if (s >= 60) return 'text-amber-400';
    return 'text-red-400';
  };

  return (
    <div className={`p-3 rounded-lg ${highlight ? 'bg-violet-500/20 border border-violet-500/30' : 'bg-gray-900/50'}`}>
      <div className={`text-2xl font-bold ${getScoreColor(score)}`}>{score}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}

// =============================================================================
// Sub-Components: Layout Tab
// =============================================================================

function LayoutTab({ layout, components }: { layout?: LayoutSpec; components: ComponentSpec[] }) {
  if (!layout) {
    return (
      <div className="text-center py-12 text-gray-500">
        No layout specification available
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Layout Type & Grid */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Layout Configuration</h4>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Type:</span>
            <span className="text-white ml-2">{layout.type}</span>
          </div>
          {layout.grid && (
            <>
              <div>
                <span className="text-gray-500">Grid:</span>
                <span className="text-white ml-2">{layout.grid.type}</span>
              </div>
              <div>
                <span className="text-gray-500">Columns:</span>
                <span className="text-white ml-2">{layout.grid.columns}</span>
              </div>
              <div>
                <span className="text-gray-500">Gutter:</span>
                <span className="text-white ml-2">{layout.grid.gutter}</span>
              </div>
              <div>
                <span className="text-gray-500">Max Width:</span>
                <span className="text-white ml-2">{layout.grid.maxWidth}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Breakpoints */}
      {layout.breakpoints && layout.breakpoints.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Responsive Breakpoints</h4>
          <div className="flex flex-wrap gap-2">
            {layout.breakpoints.map((bp) => (
              <span key={bp.name} className="px-3 py-1.5 bg-gray-700 rounded text-sm">
                <span className="text-gray-400">{bp.name}:</span>
                <span className="text-white ml-1">
                  {bp.minWidth}px{bp.maxWidth ? ` - ${bp.maxWidth}px` : '+'}
                </span>
                <span className="text-gray-500 ml-2">({bp.columns} cols)</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Sections */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">
          Sections ({layout.sections.length})
        </h4>
        <div className="space-y-4">
          {layout.sections.map((section, index) => (
            <SectionCard
              key={section.id}
              section={section}
              index={index}
              components={components.filter(c => section.componentIds?.includes(c.id))}
            />
          ))}
        </div>
      </div>

      {/* Container Config */}
      {layout.container && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Container</h4>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Max Width:</span>
              <span className="text-white ml-2">{layout.container.maxWidth}</span>
            </div>
            <div>
              <span className="text-gray-500">Padding:</span>
              <span className="text-white ml-2">{layout.container.padding}</span>
            </div>
            <div>
              <span className="text-gray-500">Centered:</span>
              <span className={layout.container.centered ? 'text-emerald-400 ml-2' : 'text-gray-500 ml-2'}>
                {layout.container.centered ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SectionCard({ section, index, components }: { section: SectionSpec; index: number; components: ComponentSpec[] }) {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="border border-gray-700 rounded-lg overflow-hidden">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full p-3 bg-gray-900/50 hover:bg-gray-900 flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-3">
          <span className="text-gray-600 text-xs">#{index + 1}</span>
          <span className="text-white font-medium">{section.name}</span>
          <span className="px-2 py-0.5 bg-violet-500/20 text-violet-400 text-xs rounded">
            {section.type}
          </span>
          {section.fullWidth && (
            <span className="px-2 py-0.5 bg-blue-500/20 text-blue-400 text-xs rounded">
              Full Width
            </span>
          )}
        </div>
        <svg
          className={`w-4 h-4 text-gray-500 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isExpanded && (
        <div className="p-4 space-y-4">
          {/* Background */}
          {section.background && (
            <div className="text-sm">
              <span className="text-gray-500">Background:</span>
              <span className="text-white ml-2">
                {section.background.type}
                {section.background.value && ` - ${section.background.value}`}
              </span>
            </div>
          )}

          {/* Alignment & Max Width */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Alignment:</span>
              <span className="text-white ml-2">{section.alignment}</span>
            </div>
            {section.maxWidth && (
              <div>
                <span className="text-gray-500">Max Width:</span>
                <span className="text-white ml-2">{section.maxWidth}</span>
              </div>
            )}
          </div>

          {/* Padding */}
          {section.padding && (
            <div className="text-sm">
              <span className="text-gray-500">Padding:</span>
              <div className="flex gap-4 mt-1">
                {section.padding.top && (
                  <span className="text-gray-400">Top: <span className="text-white">{section.padding.top}</span></span>
                )}
                {section.padding.bottom && (
                  <span className="text-gray-400">Bottom: <span className="text-white">{section.padding.bottom}</span></span>
                )}
                {section.padding.left && (
                  <span className="text-gray-400">Left: <span className="text-white">{section.padding.left}</span></span>
                )}
                {section.padding.right && (
                  <span className="text-gray-400">Right: <span className="text-white">{section.padding.right}</span></span>
                )}
              </div>
            </div>
          )}

          {/* Design Notes */}
          {section.designNotes && (
            <div className="text-sm">
              <span className="text-gray-500">Design Notes:</span>
              <p className="text-gray-300 mt-1">{section.designNotes}</p>
            </div>
          )}

          {/* Components */}
          {components.length > 0 && (
            <div>
              <span className="text-gray-500 text-xs">Components ({components.length}):</span>
              <div className="flex flex-wrap gap-2 mt-2">
                {components.map(comp => (
                  <span
                    key={comp.id}
                    className="px-2 py-1 bg-gray-700 rounded text-xs text-white"
                  >
                    {comp.name} <span className="text-gray-400">({comp.type})</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components: UI Tab
// =============================================================================

function UITab({ ui }: { ui?: UISpec }) {
  if (!ui) {
    return (
      <div className="text-center py-12 text-gray-500">
        No UI specification available
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Color Palette */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Color Scheme</h4>

        {/* Primary Colors */}
        {ui.colorScheme.primary.length > 0 && (
          <div className="mb-4">
            <span className="text-xs text-gray-500">Primary</span>
            <div className="flex flex-wrap gap-3 mt-2">
              {ui.colorScheme.primary.map((color, i) => (
                <ColorSwatch key={i} color={color} />
              ))}
            </div>
          </div>
        )}

        {/* Neutrals */}
        {ui.colorScheme.neutrals.length > 0 && (
          <div className="mb-4">
            <span className="text-xs text-gray-500">Neutrals</span>
            <div className="flex flex-wrap gap-3 mt-2">
              {ui.colorScheme.neutrals.map((color, i) => (
                <ColorSwatch key={i} color={color} />
              ))}
            </div>
          </div>
        )}

        {/* Semantic Colors */}
        {ui.colorScheme.semantic.length > 0 && (
          <div className="mb-4">
            <span className="text-xs text-gray-500">Semantic</span>
            <div className="flex flex-wrap gap-3 mt-2">
              {ui.colorScheme.semantic.map((color, i) => (
                <ColorSwatch key={i} color={color} />
              ))}
            </div>
          </div>
        )}

        {/* Accents */}
        {ui.colorScheme.accents && ui.colorScheme.accents.length > 0 && (
          <div>
            <span className="text-xs text-gray-500">Accents</span>
            <div className="flex flex-wrap gap-3 mt-2">
              {ui.colorScheme.accents.map((color, i) => (
                <ColorSwatch key={i} color={color} />
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-gray-700 text-sm">
          <span className="text-gray-500">Color Mode:</span>
          <span className="text-white ml-2">{ui.colorScheme.mode}</span>
        </div>
      </div>

      {/* Typography */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Typography</h4>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Heading Font:</span>
              <span className="text-white ml-2">{ui.typography.headingFont.family}</span>
            </div>
            <div>
              <span className="text-gray-500">Body Font:</span>
              <span className="text-white ml-2">{ui.typography.bodyFont.family}</span>
            </div>
            <div>
              <span className="text-gray-500">Base Size:</span>
              <span className="text-white ml-2">{ui.typography.baseFontSize}</span>
            </div>
            <div>
              <span className="text-gray-500">Scale Ratio:</span>
              <span className="text-white ml-2">{ui.typography.scaleRatio}</span>
            </div>
          </div>

          {/* Type Scale */}
          {ui.typography.scale.length > 0 && (
            <div>
              <span className="text-gray-500 text-xs">Type Scale:</span>
              <div className="flex flex-wrap gap-2 mt-2">
                {ui.typography.scale.map((step, i) => (
                  <span key={i} className="px-2 py-1 bg-gray-700 rounded text-xs">
                    <span className="text-gray-400">{step.name}:</span>
                    <span className="text-white ml-1">{step.fontSize}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Spacing System */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Spacing System</h4>
        <div className="space-y-3 text-sm">
          <div>
            <span className="text-gray-500">Base Unit:</span>
            <span className="text-white ml-2">{ui.spacing.baseUnit}</span>
          </div>

          {/* Tokens */}
          <div className="grid grid-cols-2 gap-2">
            <div className="text-gray-400">
              Section Gap: <span className="text-white">{ui.spacing.tokens.sectionGap}</span>
            </div>
            <div className="text-gray-400">
              Component Gap: <span className="text-white">{ui.spacing.tokens.componentGap}</span>
            </div>
            <div className="text-gray-400">
              Element Gap: <span className="text-white">{ui.spacing.tokens.elementGap}</span>
            </div>
            <div className="text-gray-400">
              Container Padding: <span className="text-white">{ui.spacing.tokens.containerPadding}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Global Styles */}
      {ui.globalStyles && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Global Styles</h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Border Radius:</span>
              <span className="text-white ml-2">{ui.globalStyles.borderRadius}</span>
            </div>
            <div>
              <span className="text-gray-500">Transition:</span>
              <span className="text-white ml-2">
                {ui.globalStyles.transitionDuration} {ui.globalStyles.transitionEasing}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ColorSwatch({ color }: { color: { name: string; hex: string; purpose: string } }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-8 h-8 rounded border border-gray-600"
        style={{ backgroundColor: color.hex }}
      />
      <div>
        <div className="text-sm text-white">{color.name}</div>
        <div className="text-xs text-gray-500 font-mono">{color.hex}</div>
      </div>
    </div>
  );
}

// =============================================================================
// Sub-Components: UX Tab
// =============================================================================

function UXTab({ ux }: { ux?: UXSpec }) {
  if (!ux) {
    return (
      <div className="text-center py-12 text-gray-500">
        No UX specification available
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Navigation */}
      <div className="bg-gray-800/50 rounded-lg p-4">
        <h4 className="text-sm font-medium text-gray-400 mb-3">Navigation</h4>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500">Primary:</span>
            <span className="text-white ml-2">{ux.navigation.primary}</span>
          </div>
          <div>
            <span className="text-gray-500">Mobile:</span>
            <span className="text-white ml-2">{ux.navigation.mobile}</span>
          </div>
          {ux.navigation.secondary && (
            <div>
              <span className="text-gray-500">Secondary:</span>
              <span className="text-white ml-2">{ux.navigation.secondary}</span>
            </div>
          )}
          <div>
            <span className="text-gray-500">Sticky:</span>
            <span className={ux.navigation.sticky ? 'text-emerald-400 ml-2' : 'text-gray-500 ml-2'}>
              {ux.navigation.sticky ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        {/* Nav Items */}
        {ux.navigation.items.length > 0 && (
          <div className="mt-4">
            <span className="text-gray-500 text-xs">Navigation Items:</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {ux.navigation.items.map((item, i) => (
                <span key={i} className="px-2 py-1 bg-gray-700 rounded text-xs text-white">
                  {item.label}
                  {item.children && item.children.length > 0 && (
                    <span className="text-gray-400 ml-1">({item.children.length})</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* User Flows */}
      {ux.userFlows.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">User Flows</h4>
          <div className="space-y-3">
            {ux.userFlows.map((step, index) => (
              <div key={step.id} className="flex items-start gap-3 p-3 bg-gray-900/50 rounded">
                <div className="w-6 h-6 flex items-center justify-center bg-violet-500/20 text-violet-400 rounded-full text-xs font-bold">
                  {index + 1}
                </div>
                <div className="flex-1">
                  <div className="text-white text-sm font-medium">{step.name}</div>
                  <div className="text-gray-400 text-xs mt-1">{step.description}</div>
                  {step.outcome && (
                    <div className="text-gray-500 text-xs mt-1">Outcome: {step.outcome}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Interactions */}
      {ux.interactions.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Interactions ({ux.interactions.length})
          </h4>
          <div className="space-y-2">
            {ux.interactions.map((interaction) => (
              <div key={interaction.id} className="p-3 bg-gray-900/50 rounded">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white text-sm">{interaction.target}</span>
                  <span className="text-xs px-2 py-0.5 bg-violet-500/20 text-violet-400 rounded">
                    {interaction.type}
                  </span>
                </div>
                <div className="text-gray-400 text-xs">{interaction.response}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Accessibility */}
      {ux.accessibilityFeatures.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Accessibility Features</h4>
          <div className="flex flex-wrap gap-2">
            {ux.accessibilityFeatures.map((feature, i) => (
              <span
                key={i}
                className={`px-2 py-1 rounded text-xs ${
                  feature.status === 'implemented'
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : feature.status === 'planned'
                    ? 'bg-amber-500/20 text-amber-400'
                    : 'bg-gray-500/20 text-gray-400'
                }`}
              >
                {feature.type}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Loading & Error States */}
      {(ux.loadingStates || ux.errorStates) && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">States</h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            {ux.loadingStates && (
              <>
                <div>
                  <span className="text-gray-500">Initial Load:</span>
                  <span className="text-white ml-2">{ux.loadingStates.initial}</span>
                </div>
                <div>
                  <span className="text-gray-500">Navigation:</span>
                  <span className="text-white ml-2">{ux.loadingStates.navigation}</span>
                </div>
                <div>
                  <span className="text-gray-500">Data:</span>
                  <span className="text-white ml-2">{ux.loadingStates.data}</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components: Animation Tab
// =============================================================================

function AnimationTab({ animation }: { animation?: AnimationSpec }) {
  if (!animation) {
    return (
      <div className="text-center py-12 text-gray-500">
        No animation specification available
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Global Settings */}
      {animation.globalSettings && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Global Settings</h4>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-gray-500">Default Duration:</span>
              <span className="text-white ml-2">{animation.globalSettings.defaultDuration}ms</span>
            </div>
            <div>
              <span className="text-gray-500">Default Easing:</span>
              <span className="text-white ml-2">{animation.globalSettings.defaultEasing}</span>
            </div>
            <div>
              <span className="text-gray-500">Reduced Motion:</span>
              <span className={animation.globalSettings.respectReducedMotion ? 'text-emerald-400 ml-2' : 'text-gray-500 ml-2'}>
                {animation.globalSettings.respectReducedMotion ? 'Supported' : 'Not Supported'}
              </span>
            </div>
            {animation.globalSettings.libraryHint && (
              <div>
                <span className="text-gray-500">Library:</span>
                <span className="text-white ml-2">{animation.globalSettings.libraryHint}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Page Transitions */}
      {animation.pageTransitions.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Page Transitions</h4>
          <div className="space-y-2">
            {animation.pageTransitions.map((transition) => (
              <div key={transition.id} className="p-3 bg-gray-900/50 rounded">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white text-sm">{transition.name}</span>
                  <span className="text-xs px-2 py-0.5 bg-violet-500/20 text-violet-400 rounded">
                    {transition.type}
                  </span>
                </div>
                <div className="text-gray-500 text-xs">
                  {transition.duration}ms | {transition.easing}
                  {transition.delay > 0 && ` | ${transition.delay}ms delay`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Scroll Animations */}
      {animation.scrollAnimations.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Scroll Animations ({animation.scrollAnimations.length})
          </h4>
          <div className="space-y-2">
            {animation.scrollAnimations.map((anim) => (
              <div key={anim.id} className="p-3 bg-gray-900/50 rounded">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white text-sm">{anim.target}</span>
                  <span className="text-xs px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded">
                    {anim.type}
                  </span>
                </div>
                <div className="text-gray-500 text-xs">
                  Trigger: {anim.triggerPoint}% | Direction: {anim.direction}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Micro-interactions */}
      {animation.microInteractions.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Micro-interactions ({animation.microInteractions.length})
          </h4>
          <div className="space-y-2">
            {animation.microInteractions.map((micro) => (
              <div key={micro.id} className="p-3 bg-gray-900/50 rounded">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white text-sm">{micro.name}</span>
                  <span className="text-xs px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded">
                    {micro.trigger}
                  </span>
                </div>
                <div className="text-gray-400 text-xs">
                  Target: {micro.target} | {micro.duration}ms
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Loading States */}
      {animation.loadingStates.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">Loading States</h4>
          <div className="flex flex-wrap gap-2">
            {animation.loadingStates.map((loading) => (
              <span
                key={loading.id}
                className="px-3 py-1.5 bg-gray-700 rounded text-sm"
              >
                <span className="text-white">{loading.target}:</span>
                <span className="text-gray-400 ml-1">{loading.type}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components: Content Tab
// =============================================================================

function ContentTab({
  content,
  onRegenerateAsset,
}: {
  content?: ContentSpec;
  onRegenerateAsset?: (assetId: string, assetType: 'image' | 'video', guidance: string) => Promise<void>;
}) {
  const [regeneratingAsset, setRegeneratingAsset] = useState<string | null>(null);
  const [guidanceInput, setGuidanceInput] = useState('');
  const [selectedAsset, setSelectedAsset] = useState<{ id: string; type: 'image' | 'video' } | null>(null);

  if (!content) {
    return (
      <div className="text-center py-12 text-gray-500">
        No content specification available
      </div>
    );
  }

  const handleRegenerateAsset = async () => {
    if (!selectedAsset || !guidanceInput.trim() || !onRegenerateAsset) return;

    setRegeneratingAsset(selectedAsset.id);
    try {
      await onRegenerateAsset(selectedAsset.id, selectedAsset.type, guidanceInput);
    } finally {
      setRegeneratingAsset(null);
      setSelectedAsset(null);
      setGuidanceInput('');
    }
  };

  // Group copy by type
  const copyByType = content.copy.reduce((acc, block) => {
    if (!acc[block.type]) acc[block.type] = [];
    acc[block.type].push(block);
    return acc;
  }, {} as Record<string, CopyBlock[]>);

  return (
    <div className="space-y-6">
      {/* Copy Blocks */}
      {content.copy.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Copy ({content.copy.length} blocks)
          </h4>
          <div className="space-y-4">
            {Object.entries(copyByType).map(([type, blocks]) => (
              <div key={type}>
                <span className="text-xs text-gray-500 uppercase">{type}</span>
                <div className="mt-2 space-y-2">
                  {blocks.map((block) => (
                    <div key={block.id} className="p-3 bg-gray-900/50 rounded">
                      <p className="text-white text-sm">{block.content}</p>
                      <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                        <span>{block.characterCount} chars</span>
                        {block.seoRelevance && (
                          <span className={`px-1.5 py-0.5 rounded ${
                            block.seoRelevance === 'primary' ? 'bg-emerald-500/20 text-emerald-400' :
                            block.seoRelevance === 'secondary' ? 'bg-blue-500/20 text-blue-400' :
                            'bg-gray-500/20 text-gray-400'
                          }`}>
                            {block.seoRelevance}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Images */}
      {content.images.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Images ({content.images.length})
          </h4>
          <div className="grid grid-cols-2 gap-3">
            {content.images.map((img) => (
              <ImageAssetCard
                key={img.id}
                image={img}
                isRegenerating={regeneratingAsset === img.id}
                onRegenerate={onRegenerateAsset ? () => setSelectedAsset({ id: img.id, type: 'image' }) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* Videos */}
      {content.videos.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Videos ({content.videos.length})
          </h4>
          <div className="space-y-3">
            {content.videos.map((video) => (
              <VideoAssetCard
                key={video.id}
                video={video}
                isRegenerating={regeneratingAsset === video.id}
                onRegenerate={onRegenerateAsset ? () => setSelectedAsset({ id: video.id, type: 'video' }) : undefined}
              />
            ))}
          </div>
        </div>
      )}

      {/* Icons */}
      {content.icons.length > 0 && (
        <div className="bg-gray-800/50 rounded-lg p-4">
          <h4 className="text-sm font-medium text-gray-400 mb-3">
            Icons ({content.icons.length})
          </h4>
          <div className="flex flex-wrap gap-2">
            {content.icons.map((icon) => (
              <span
                key={icon.id}
                className="px-3 py-1.5 bg-gray-700 rounded text-sm"
              >
                <span className="text-white">{icon.name}</span>
                <span className="text-gray-400 ml-1">({icon.library})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Asset Regeneration Modal */}
      {selectedAsset && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gray-900 rounded-xl border border-gray-700 shadow-2xl max-w-lg w-full p-6">
            <h3 className="text-lg font-bold text-white mb-4">
              Regenerate {selectedAsset.type === 'image' ? 'Image' : 'Video'}
            </h3>

            <div className="mb-4">
              <label className="block text-sm text-gray-400 mb-2">
                Additional Guidance
              </label>
              <textarea
                value={guidanceInput}
                onChange={(e) => setGuidanceInput(e.target.value)}
                className="input w-full h-32 resize-none"
                placeholder="Enter specific instructions to guide regeneration..."
              />
              <p className="text-xs text-gray-500 mt-1">
                This guidance will be added to the existing generation prompt.
              </p>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setSelectedAsset(null);
                  setGuidanceInput('');
                }}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button
                onClick={handleRegenerateAsset}
                disabled={!guidanceInput.trim() || regeneratingAsset !== null}
                className="btn btn-primary"
              >
                {regeneratingAsset ? 'Regenerating...' : 'Regenerate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ImageAssetCard({
  image,
  isRegenerating,
  onRegenerate,
}: {
  image: ImageAsset;
  isRegenerating: boolean;
  onRegenerate?: () => void;
}) {
  return (
    <div className="p-3 bg-gray-900/50 rounded">
      <div className="flex items-center justify-between mb-2">
        <span className="text-white text-sm">{image.name}</span>
        <span className={`text-xs px-2 py-0.5 rounded ${
          image.status === 'generated' ? 'bg-emerald-500/20 text-emerald-400' :
          image.status === 'generating' ? 'bg-blue-500/20 text-blue-400' :
          image.status === 'failed' ? 'bg-red-500/20 text-red-400' :
          'bg-gray-500/20 text-gray-400'
        }`}>
          {image.status}
        </span>
      </div>
      <div className="text-gray-500 text-xs space-y-1">
        <p>Purpose: {image.purpose}</p>
        <p>Size: {image.dimensions.width}x{image.dimensions.height}</p>
        {image.dimensions.aspectRatio && <p>Aspect: {image.dimensions.aspectRatio}</p>}
        <p>Format: {image.format}</p>
      </div>
      {image.generationPrompt && (
        <p className="text-gray-400 text-xs mt-2 italic line-clamp-2">
          "{image.generationPrompt}"
        </p>
      )}
      {onRegenerate && (
        <button
          onClick={onRegenerate}
          disabled={isRegenerating}
          className="mt-2 text-xs text-violet-400 hover:text-violet-300"
        >
          {isRegenerating ? 'Regenerating...' : 'Regenerate with guidance'}
        </button>
      )}
    </div>
  );
}

function VideoAssetCard({
  video,
  isRegenerating,
  onRegenerate,
}: {
  video: VideoAsset;
  isRegenerating: boolean;
  onRegenerate?: () => void;
}) {
  return (
    <div className="p-3 bg-gray-900/50 rounded">
      <div className="flex items-center justify-between mb-2">
        <span className="text-white text-sm">{video.name}</span>
        <span className={`text-xs px-2 py-0.5 rounded ${
          video.status === 'generated' ? 'bg-emerald-500/20 text-emerald-400' :
          video.status === 'generating' ? 'bg-blue-500/20 text-blue-400' :
          video.status === 'failed' ? 'bg-red-500/20 text-red-400' :
          'bg-gray-500/20 text-gray-400'
        }`}>
          {video.status}
        </span>
      </div>
      <div className="text-gray-500 text-xs space-y-1">
        <p>Purpose: {video.purpose}</p>
        <p>Duration: {video.duration}s</p>
        <p>Format: {video.format}</p>
        <div className="flex gap-2">
          {video.autoplay && <span className="text-blue-400">Autoplay</span>}
          {video.loop && <span className="text-blue-400">Loop</span>}
          {video.muted && <span className="text-gray-400">Muted</span>}
        </div>
      </div>
      {video.generationPrompt && (
        <p className="text-gray-400 text-xs mt-2 italic line-clamp-2">
          "{video.generationPrompt}"
        </p>
      )}
      {onRegenerate && (
        <button
          onClick={onRegenerate}
          disabled={isRegenerating}
          className="mt-2 text-xs text-violet-400 hover:text-violet-300"
        >
          {isRegenerating ? 'Regenerating...' : 'Regenerate with guidance'}
        </button>
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components: Preview Tab
// =============================================================================

function PreviewTab({ design, runId }: { design: PageDesignSpec; runId: string }) {
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [isLoading, setIsLoading] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const viewportWidths = {
    desktop: '100%',
    tablet: '768px',
    mobile: '375px',
  };

  const previewUrl = `/api/runs/${runId}/pages/${design.id}/preview?viewport=${viewport}`;

  return (
    <div className="space-y-4">
      {/* Viewport selector */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {(['desktop', 'tablet', 'mobile'] as const).map((v) => (
            <button
              key={v}
              onClick={() => {
                setViewport(v);
                setIsLoading(true);
              }}
              className={`px-3 py-1.5 rounded text-sm ${
                viewport === v
                  ? 'bg-violet-500 text-white'
                  : 'bg-gray-800 text-gray-400 hover:text-white'
              }`}
            >
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <span className="text-xs text-gray-500">
          {viewportWidths[viewport]}
        </span>
      </div>

      {/* Preview frame */}
      <div
        className="bg-white rounded-lg overflow-hidden mx-auto transition-all duration-300 relative"
        style={{ width: viewportWidths[viewport], minHeight: '600px' }}
      >
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center">
              <div className="w-8 h-8 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin mx-auto mb-4" />
              <p className="text-gray-400 text-sm">Loading preview...</p>
            </div>
          </div>
        )}

        {previewError && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center p-4">
              <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-6 h-6 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-red-400 text-sm">{previewError}</p>
            </div>
          </div>
        )}

        <iframe
          src={previewUrl}
          className="w-full h-[600px] border-0"
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setIsLoading(false);
            setPreviewError('Failed to load preview');
          }}
          title="Page Preview"
        />
      </div>

      {/* Preview info */}
      <div className="text-center text-xs text-gray-500">
        <p>Preview is generated from the design specification.</p>
        <p>Actual implementation may vary.</p>
      </div>
    </div>
  );
}

// =============================================================================
// Sub-Components: Feedback Tab
// =============================================================================

function FeedbackTab({
  feedback,
  onAddFeedback,
  onUpdateFeedback,
}: {
  feedback: FeedbackThread[];
  onAddFeedback: (input: {
    text: string;
    author: string;
    type?: 'general' | 'issue' | 'suggestion' | 'question' | 'approval';
    priority?: 'low' | 'medium' | 'high' | 'critical';
    parentThreadId?: string;
  }) => Promise<void>;
  onUpdateFeedback: (input: {
    threadId: string;
    status?: 'open' | 'resolved' | 'wont-fix';
  }) => Promise<void>;
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newFeedback, setNewFeedback] = useState({
    text: '',
    author: '',
    type: 'general' as const,
    priority: 'medium' as const,
  });

  const openThreads = feedback.filter((t) => t.status === 'open');
  const resolvedThreads = feedback.filter((t) => t.status !== 'open');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeedback.text.trim() || !newFeedback.author.trim()) return;

    await onAddFeedback(newFeedback);
    setNewFeedback({ text: '', author: '', type: 'general', priority: 'medium' });
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Add feedback button */}
      <div className="flex justify-between items-center">
        <div className="text-sm text-gray-400">
          {openThreads.length} open, {resolvedThreads.length} resolved
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="btn btn-primary text-sm"
        >
          Add Feedback
        </button>
      </div>

      {/* Add feedback form */}
      {showAddForm && (
        <form onSubmit={handleSubmit} className="bg-gray-800/50 rounded-lg p-4 space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Your Name</label>
            <input
              type="text"
              value={newFeedback.author}
              onChange={(e) => setNewFeedback({ ...newFeedback, author: e.target.value })}
              className="input w-full"
              placeholder="John Doe"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Feedback</label>
            <textarea
              value={newFeedback.text}
              onChange={(e) => setNewFeedback({ ...newFeedback, text: e.target.value })}
              className="input w-full h-24 resize-none"
              placeholder="Enter your feedback..."
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1">Type</label>
              <select
                value={newFeedback.type}
                onChange={(e) => setNewFeedback({ ...newFeedback, type: e.target.value as 'general' | 'issue' | 'suggestion' | 'question' })}
                className="input w-full"
              >
                <option value="general">General</option>
                <option value="issue">Issue</option>
                <option value="suggestion">Suggestion</option>
                <option value="question">Question</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1">Priority</label>
              <select
                value={newFeedback.priority}
                onChange={(e) => setNewFeedback({ ...newFeedback, priority: e.target.value as 'low' | 'medium' | 'high' | 'critical' })}
                className="input w-full"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="btn btn-ghost"
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Submit
            </button>
          </div>
        </form>
      )}

      {/* Open threads */}
      {openThreads.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-400 mb-3">Open Feedback</h4>
          <div className="space-y-3">
            {openThreads.map((thread) => (
              <FeedbackThreadCard
                key={thread.id}
                thread={thread}
                onResolve={() => onUpdateFeedback({ threadId: thread.id, status: 'resolved' })}
                onDismiss={() => onUpdateFeedback({ threadId: thread.id, status: 'wont-fix' })}
              />
            ))}
          </div>
        </div>
      )}

      {/* Resolved threads */}
      {resolvedThreads.length > 0 && (
        <div>
          <h4 className="text-sm font-medium text-gray-500 mb-3">Resolved</h4>
          <div className="space-y-3 opacity-60">
            {resolvedThreads.map((thread) => (
              <FeedbackThreadCard
                key={thread.id}
                thread={thread}
                onReopen={() => onUpdateFeedback({ threadId: thread.id, status: 'open' })}
              />
            ))}
          </div>
        </div>
      )}

      {feedback.length === 0 && !showAddForm && (
        <div className="text-center py-8 text-gray-500">
          No feedback yet
        </div>
      )}
    </div>
  );
}

function FeedbackThreadCard({
  thread,
  onResolve,
  onDismiss,
  onReopen,
}: {
  thread: FeedbackThread;
  onResolve?: () => void;
  onDismiss?: () => void;
  onReopen?: () => void;
}) {
  const comment = thread.rootComment;
  const priorityColors = {
    low: 'bg-gray-500/20 text-gray-400',
    medium: 'bg-blue-500/20 text-blue-400',
    high: 'bg-amber-500/20 text-amber-400',
    critical: 'bg-red-500/20 text-red-400',
  };

  return (
    <div className="bg-gray-800/50 rounded-lg p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-medium text-white">{comment.author}</span>
            <span className="text-xs text-gray-500">
              {new Date(comment.timestamp).toLocaleDateString()}
            </span>
            {comment.priority && (
              <span className={`px-2 py-0.5 rounded text-xs ${priorityColors[comment.priority]}`}>
                {comment.priority}
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded text-xs ${
                thread.status === 'open'
                  ? 'bg-violet-500/20 text-violet-400'
                  : thread.status === 'resolved'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-gray-500/20 text-gray-400'
              }`}
            >
              {thread.status}
            </span>
          </div>
          <p className="text-gray-300 text-sm">{comment.text}</p>
        </div>

        {thread.status === 'open' ? (
          <div className="flex items-center gap-1">
            {onResolve && (
              <button
                onClick={onResolve}
                className="p-1.5 rounded hover:bg-emerald-500/20 text-gray-400 hover:text-emerald-400"
                title="Mark as resolved"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </button>
            )}
            {onDismiss && (
              <button
                onClick={onDismiss}
                className="p-1.5 rounded hover:bg-gray-600 text-gray-400 hover:text-white"
                title="Won't fix"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        ) : onReopen ? (
          <button
            onClick={onReopen}
            className="p-1.5 rounded hover:bg-gray-600 text-gray-400 hover:text-white text-xs"
          >
            Reopen
          </button>
        ) : null}
      </div>

      {/* Replies */}
      {thread.replies.length > 0 && (
        <div className="mt-3 pl-4 border-l border-gray-700 space-y-2">
          {thread.replies.map((reply) => (
            <div key={reply.id} className="text-sm">
              <div className="flex items-center gap-2">
                <span className="text-gray-400">{reply.author}</span>
                <span className="text-xs text-gray-600">
                  {new Date(reply.timestamp).toLocaleDateString()}
                </span>
              </div>
              <p className="text-gray-400">{reply.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// =============================================================================
// Sub-Components: Regeneration Panel
// =============================================================================

function RegenerationPanel({
  design,
  isRegenerating,
  onRegenerate,
}: {
  design: PageDesignSpec;
  isRegenerating: boolean;
  onRegenerate: (
    scope: RegenerationScope,
    instructions: string,
    options?: {
      targetSectionId?: string;
      keepElements?: string[];
      feedbackIds?: string[];
    }
  ) => Promise<void>;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [scope, setScope] = useState<RegenerationScope>('full');
  const [instructions, setInstructions] = useState('');
  const [targetSectionId, setTargetSectionId] = useState<string>('');

  const handleRegenerate = async () => {
    if (!instructions.trim()) return;

    await onRegenerate(scope, instructions, {
      targetSectionId: scope === 'section' ? targetSectionId : undefined,
    });

    setIsOpen(false);
    setInstructions('');
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="btn btn-ghost text-sm"
        disabled={isRegenerating}
      >
        {isRegenerating ? (
          <>
            <span className="w-4 h-4 border-2 border-blue-400/30 border-t-blue-400 rounded-full animate-spin mr-2" />
            Regenerating...
          </>
        ) : (
          'Regenerate'
        )}
      </button>
    );
  }

  return (
    <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="font-medium text-white">Regenerate Design</h4>
        <button
          onClick={() => setIsOpen(false)}
          className="p-1 hover:bg-gray-700 rounded text-gray-400 hover:text-white"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div>
        <label className="block text-sm text-gray-400 mb-2">What to regenerate</label>
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as RegenerationScope)}
          className="input w-full"
        >
          {REGENERATION_SCOPES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label} - {s.description}
            </option>
          ))}
        </select>
      </div>

      {scope === 'section' && design.layout?.sections && (
        <div>
          <label className="block text-sm text-gray-400 mb-2">Target Section</label>
          <select
            value={targetSectionId}
            onChange={(e) => setTargetSectionId(e.target.value)}
            className="input w-full"
          >
            <option value="">Select a section...</option>
            {design.layout.sections.map((section) => (
              <option key={section.id} value={section.id}>
                {section.name} ({section.type})
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="block text-sm text-gray-400 mb-2">Instructions</label>
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          className="input w-full h-24 resize-none"
          placeholder="Describe what changes you want..."
        />
      </div>

      <div className="flex justify-end gap-2">
        <button onClick={() => setIsOpen(false)} className="btn btn-ghost">
          Cancel
        </button>
        <button
          onClick={handleRegenerate}
          disabled={!instructions.trim() || (scope === 'section' && !targetSectionId) || isRegenerating}
          className="btn btn-primary"
        >
          {isRegenerating ? 'Regenerating...' : 'Regenerate'}
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// Main Component
// =============================================================================

export function PageDesignEditor({
  runId,
  pageDesign,
  onClose,
  onUpdate,
  onRegenerate,
  onAddFeedback,
  onUpdateFeedback,
  onApprove,
  onRegenerateAsset,
  isRegenerating,
}: PageDesignEditorProps) {
  const [activeTab, setActiveTab] = useState<EditorTab>('overview');

  const openFeedbackCount = pageDesign.feedback?.filter((f) => f.status === 'open').length || 0;
  const canApprove =
    pageDesign.status === 'draft' ||
    (pageDesign.status === 'feedback' && openFeedbackCount === 0);

  // Get components from UI spec
  const components = pageDesign.ui?.components || [];

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col">
      {/* Header */}
      <div className="border-b border-gray-800 bg-gray-900/95 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div>
            <h2 className="text-lg font-bold text-white">{pageDesign.title}</h2>
            <p className="text-sm text-gray-500 font-mono">{pageDesign.sitemapPagePath}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Regenerate */}
          <RegenerationPanel
            design={pageDesign}
            isRegenerating={isRegenerating}
            onRegenerate={onRegenerate}
          />

          {/* Approve */}
          {canApprove && (
            <button onClick={() => onApprove()} className="btn btn-primary">
              Approve Design
            </button>
          )}

          {pageDesign.status === 'approved' && (
            <span className="px-3 py-1.5 bg-emerald-500/20 text-emerald-400 rounded text-sm font-medium">
              Approved
            </span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-800 bg-gray-900/95 px-6">
        <div className="flex items-center gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'text-violet-400 border-violet-400'
                  : 'text-gray-400 border-transparent hover:text-white hover:border-gray-600'
              }`}
            >
              {tab.label}
              {tab.id === 'feedback' && openFeedbackCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 bg-violet-500/20 text-violet-400 rounded text-xs">
                  {openFeedbackCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-6">
        <div className="max-w-4xl mx-auto">
          {activeTab === 'overview' && <OverviewTab design={pageDesign} components={components} />}
          {activeTab === 'layout' && <LayoutTab layout={pageDesign.layout} components={components} />}
          {activeTab === 'ui' && <UITab ui={pageDesign.ui} />}
          {activeTab === 'ux' && <UXTab ux={pageDesign.ux} />}
          {activeTab === 'animation' && <AnimationTab animation={pageDesign.animation} />}
          {activeTab === 'content' && (
            <ContentTab
              content={pageDesign.content}
              onRegenerateAsset={onRegenerateAsset}
            />
          )}
          {activeTab === 'preview' && <PreviewTab design={pageDesign} runId={runId} />}
          {activeTab === 'feedback' && (
            <FeedbackTab
              feedback={pageDesign.feedback || []}
              onAddFeedback={onAddFeedback}
              onUpdateFeedback={onUpdateFeedback}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default PageDesignEditor;
