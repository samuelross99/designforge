'use client';

import { useSettings } from '../settings-context';
import { SettingsSection, Toggle, NumberInput } from '../_components/settings-ui';

export default function CaptureSettingsPage() {
  const { settings, updateCapture, toggleBreakpoint } = useSettings();

  if (!settings) return null;

  return (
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
  );
}
