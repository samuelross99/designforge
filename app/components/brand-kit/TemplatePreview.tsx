'use client';

import { useMemo } from 'react';

/**
 * Get contrasting text color for a background
 */
function getContrastText(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.5 ? '#1F2937' : '#FFFFFF';
}

/**
 * Lighten a hex color
 */
function lighten(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (num >> 16) + Math.round(255 * amount));
  const g = Math.min(255, ((num >> 8) & 0x00ff) + Math.round(255 * amount));
  const b = Math.min(255, (num & 0x0000ff) + Math.round(255 * amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * Darken a hex color
 */
function darken(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (num >> 16) - Math.round(255 * amount));
  const g = Math.max(0, ((num >> 8) & 0x00ff) - Math.round(255 * amount));
  const b = Math.max(0, (num & 0x0000ff) - Math.round(255 * amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

interface PreviewProps {
  colors: string[];
  className?: string;
}

/**
 * WebsitePreview - Mock website layout with colors
 */
export function WebsitePreview({ colors, className = '' }: PreviewProps) {
  const [primary, secondary, accent, background, text] = colors.length >= 5
    ? colors
    : [...colors, '#3B82F6', '#1F2937', '#8B5CF6', '#FFFFFF', '#111827'].slice(0, 5);

  return (
    <div className={`rounded-lg overflow-hidden shadow-lg ${className}`} style={{ backgroundColor: background }}>
      {/* Header/Nav */}
      <div className="px-4 py-3 flex items-center justify-between" style={{ backgroundColor: primary }}>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded" style={{ backgroundColor: accent }} />
          <div className="w-16 h-2 rounded" style={{ backgroundColor: `${getContrastText(primary)}80` }} />
        </div>
        <div className="flex gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="w-10 h-2 rounded" style={{ backgroundColor: `${getContrastText(primary)}60` }} />
          ))}
        </div>
      </div>

      {/* Hero */}
      <div className="px-6 py-8" style={{ backgroundColor: lighten(background, 0.05) }}>
        <div className="w-3/4 h-4 rounded mb-2" style={{ backgroundColor: text }} />
        <div className="w-1/2 h-4 rounded mb-4" style={{ backgroundColor: `${text}60` }} />
        <div className="flex gap-2">
          <div className="px-4 py-2 rounded" style={{ backgroundColor: primary, color: getContrastText(primary) }}>
            <div className="w-12 h-2 rounded" style={{ backgroundColor: 'currentColor' }} />
          </div>
          <div className="px-4 py-2 rounded border" style={{ borderColor: secondary, color: secondary }}>
            <div className="w-10 h-2 rounded" style={{ backgroundColor: 'currentColor' }} />
          </div>
        </div>
      </div>

      {/* Content Cards */}
      <div className="px-6 py-4 grid grid-cols-3 gap-3">
        {[primary, secondary, accent].map((color, i) => (
          <div key={i} className="rounded-lg overflow-hidden" style={{ backgroundColor: background }}>
            <div className="h-12" style={{ backgroundColor: color }} />
            <div className="p-2">
              <div className="w-full h-2 rounded mb-1" style={{ backgroundColor: `${text}40` }} />
              <div className="w-2/3 h-2 rounded" style={{ backgroundColor: `${text}20` }} />
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="px-6 py-3" style={{ backgroundColor: text }}>
        <div className="flex justify-between">
          <div className="w-16 h-2 rounded" style={{ backgroundColor: `${background}40` }} />
          <div className="flex gap-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="w-4 h-4 rounded-full" style={{ backgroundColor: `${background}30` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * GradientPreview - Gradient display
 */
export function GradientPreview({ colors, className = '' }: PreviewProps) {
  const gradientColors = colors.length >= 2 ? colors : ['#3B82F6', '#8B5CF6', '#EC4899'];

  const linearGradient = `linear-gradient(135deg, ${gradientColors.join(', ')})`;
  const radialGradient = `radial-gradient(circle, ${gradientColors.join(', ')})`;

  return (
    <div className={`grid grid-cols-2 gap-4 ${className}`}>
      {/* Linear Gradient */}
      <div className="space-y-2">
        <div
          className="aspect-video rounded-lg shadow-lg"
          style={{ background: linearGradient }}
        />
        <div className="text-xs text-gray-400 text-center">Linear 135deg</div>
      </div>

      {/* Radial Gradient */}
      <div className="space-y-2">
        <div
          className="aspect-video rounded-lg shadow-lg"
          style={{ background: radialGradient }}
        />
        <div className="text-xs text-gray-400 text-center">Radial</div>
      </div>

      {/* Horizontal Gradient Bar */}
      <div className="col-span-2 space-y-2">
        <div
          className="h-16 rounded-lg shadow-lg"
          style={{ background: `linear-gradient(90deg, ${gradientColors.join(', ')})` }}
        />
        <div className="text-xs text-gray-400 text-center">Horizontal</div>
      </div>

      {/* Color Stops */}
      <div className="col-span-2 flex justify-center gap-2">
        {gradientColors.map((color, i) => (
          <div key={i} className="text-center">
            <div className="w-8 h-8 rounded-lg shadow" style={{ backgroundColor: color }} />
            <div className="text-xs text-gray-500 mt-1">{color}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * GradientWithBgPreview - Gradient with background
 */
export function GradientWithBgPreview({ colors, className = '' }: PreviewProps) {
  const [bg, ...gradientColors] = colors.length >= 3
    ? colors
    : ['#1F2937', '#3B82F6', '#8B5CF6', '#EC4899'];

  const gradient = `linear-gradient(135deg, ${gradientColors.join(', ')})`;

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Card on Background */}
      <div className="p-6 rounded-xl" style={{ backgroundColor: bg }}>
        <div
          className="h-32 rounded-lg shadow-lg mb-4"
          style={{ background: gradient }}
        />
        <div className="flex gap-4">
          <div
            className="flex-1 h-20 rounded-lg"
            style={{ background: gradient, opacity: 0.6 }}
          />
          <div
            className="flex-1 h-20 rounded-lg"
            style={{ background: gradient, opacity: 0.3 }}
          />
        </div>
      </div>

      {/* Background Swatch */}
      <div className="flex items-center gap-2 justify-center">
        <div className="w-6 h-6 rounded" style={{ backgroundColor: bg }} />
        <span className="text-xs text-gray-400">Background: {bg}</span>
      </div>
    </div>
  );
}

/**
 * IllustrationPreview - Multi-color illustration mockup
 */
export function IllustrationPreview({ colors, className = '' }: PreviewProps) {
  const illustrationColors = colors.length >= 4
    ? colors
    : ['#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#EF4444', '#6366F1', '#14B8A6'];

  return (
    <div className={`rounded-xl overflow-hidden ${className}`} style={{ backgroundColor: '#1F2937' }}>
      {/* SVG Illustration Mockup */}
      <div className="relative aspect-[4/3] p-8">
        {/* Abstract shapes */}
        <svg viewBox="0 0 400 300" className="w-full h-full">
          {/* Background circle */}
          <circle cx="200" cy="150" r="120" fill={illustrationColors[0]} opacity="0.2" />

          {/* Main shapes */}
          <circle cx="120" cy="100" r="50" fill={illustrationColors[0]} />
          <circle cx="280" cy="120" r="40" fill={illustrationColors[1]} />

          <rect x="160" y="140" width="80" height="80" rx="10" fill={illustrationColors[2]} />

          <polygon points="300,200 340,280 260,280" fill={illustrationColors[3]} />

          <ellipse cx="100" cy="220" rx="60" ry="30" fill={illustrationColors[4] || illustrationColors[0]} />

          {/* Small accent shapes */}
          <circle cx="180" cy="80" r="15" fill={illustrationColors[5] || illustrationColors[1]} />
          <circle cx="320" cy="200" r="12" fill={illustrationColors[6] || illustrationColors[2]} />
          <circle cx="80" cy="160" r="10" fill={illustrationColors[7] || illustrationColors[3]} />

          {/* Lines */}
          <line x1="140" y1="180" x2="260" y2="100" stroke={illustrationColors[0]} strokeWidth="3" strokeLinecap="round" />
          <line x1="200" y1="220" x2="300" y2="160" stroke={illustrationColors[1]} strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>

      {/* Color Palette Strip */}
      <div className="flex">
        {illustrationColors.slice(0, 8).map((color, i) => (
          <div key={i} className="flex-1 h-8" style={{ backgroundColor: color }} />
        ))}
      </div>
    </div>
  );
}

/**
 * BootstrapPreview - Bootstrap UI components mockup
 */
export function BootstrapPreview({ colors, className = '' }: PreviewProps) {
  // Map to Bootstrap semantic colors
  const [primary, secondary, success, info, warning, danger, light, dark] = colors.length >= 8
    ? colors
    : ['#0d6efd', '#6c757d', '#198754', '#0dcaf0', '#ffc107', '#dc3545', '#f8f9fa', '#212529'];

  return (
    <div className={`space-y-4 p-4 rounded-xl ${className}`} style={{ backgroundColor: light }}>
      {/* Buttons */}
      <div className="space-y-2">
        <div className="text-xs font-medium" style={{ color: dark }}>Buttons</div>
        <div className="flex flex-wrap gap-2">
          {[
            { color: primary, label: 'Primary' },
            { color: secondary, label: 'Secondary' },
            { color: success, label: 'Success' },
            { color: danger, label: 'Danger' },
            { color: warning, label: 'Warning', textDark: true },
            { color: info, label: 'Info', textDark: true },
          ].map((btn) => (
            <div
              key={btn.label}
              className="px-3 py-1.5 rounded text-xs font-medium"
              style={{
                backgroundColor: btn.color,
                color: btn.textDark ? dark : '#fff',
              }}
            >
              {btn.label}
            </div>
          ))}
        </div>
      </div>

      {/* Alerts */}
      <div className="space-y-2">
        <div className="text-xs font-medium" style={{ color: dark }}>Alerts</div>
        <div className="space-y-1">
          {[
            { color: success, label: 'Success message' },
            { color: danger, label: 'Error message' },
            { color: warning, label: 'Warning message', textDark: true },
          ].map((alert) => (
            <div
              key={alert.label}
              className="px-3 py-2 rounded text-xs"
              style={{
                backgroundColor: lighten(alert.color, 0.35),
                color: darken(alert.color, 0.3),
                borderLeft: `4px solid ${alert.color}`,
              }}
            >
              {alert.label}
            </div>
          ))}
        </div>
      </div>

      {/* Card */}
      <div className="space-y-2">
        <div className="text-xs font-medium" style={{ color: dark }}>Card</div>
        <div className="rounded-lg overflow-hidden shadow" style={{ backgroundColor: '#fff' }}>
          <div className="h-12" style={{ backgroundColor: primary }} />
          <div className="p-3">
            <div className="w-3/4 h-2 rounded mb-2" style={{ backgroundColor: dark }} />
            <div className="w-1/2 h-2 rounded" style={{ backgroundColor: secondary }} />
          </div>
        </div>
      </div>

      {/* Badge Strip */}
      <div className="flex gap-1">
        {[primary, secondary, success, info, warning, danger].map((color, i) => (
          <div
            key={i}
            className="flex-1 h-4 rounded-full"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * BrandPreview - Brand identity elements mockup
 */
export function BrandPreview({ colors, className = '' }: PreviewProps) {
  const [primary, secondary, accent, background, text, muted] = colors.length >= 5
    ? colors
    : ['#3B82F6', '#1F2937', '#8B5CF6', '#FFFFFF', '#111827', '#6B7280'];

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Logo Mockup */}
      <div className="flex items-center justify-center gap-4 p-6 rounded-xl" style={{ backgroundColor: background }}>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: primary }}>
            <div className="w-6 h-6 rounded" style={{ backgroundColor: accent }} />
          </div>
          <div>
            <div className="w-24 h-3 rounded" style={{ backgroundColor: text }} />
            <div className="w-16 h-2 rounded mt-1" style={{ backgroundColor: muted || secondary }} />
          </div>
        </div>
      </div>

      {/* Business Card Mockup */}
      <div className="flex gap-4">
        {/* Front */}
        <div className="flex-1 aspect-[1.75/1] rounded-lg overflow-hidden shadow-lg" style={{ backgroundColor: primary }}>
          <div className="h-full p-4 flex flex-col justify-between">
            <div className="w-8 h-8 rounded" style={{ backgroundColor: accent }} />
            <div>
              <div className="w-20 h-2 rounded mb-1" style={{ backgroundColor: `${getContrastText(primary)}` }} />
              <div className="w-14 h-1.5 rounded" style={{ backgroundColor: `${getContrastText(primary)}80` }} />
            </div>
          </div>
        </div>

        {/* Back */}
        <div className="flex-1 aspect-[1.75/1] rounded-lg overflow-hidden shadow-lg" style={{ backgroundColor: background }}>
          <div className="h-full p-4 flex flex-col justify-end">
            <div className="space-y-1">
              <div className="w-full h-1.5 rounded" style={{ backgroundColor: `${text}40` }} />
              <div className="w-3/4 h-1.5 rounded" style={{ backgroundColor: `${text}40` }} />
              <div className="w-1/2 h-1.5 rounded" style={{ backgroundColor: primary }} />
            </div>
          </div>
        </div>
      </div>

      {/* Social Media Mockup */}
      <div className="flex gap-3 justify-center">
        {[primary, secondary, accent].map((color, i) => (
          <div
            key={i}
            className="w-10 h-10 rounded-full flex items-center justify-center"
            style={{ backgroundColor: color }}
          >
            <div className="w-4 h-4 rounded-sm" style={{ backgroundColor: getContrastText(color) }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * TemplatePreview - Unified preview component
 */
interface TemplatePreviewProps {
  template: 'website' | 'gradient' | 'gradient-bg' | 'illustration' | 'bootstrap' | 'brand';
  colors: string[];
  className?: string;
}

export function TemplatePreview({ template, colors, className = '' }: TemplatePreviewProps) {
  const PreviewComponent = useMemo(() => {
    switch (template) {
      case 'website':
        return WebsitePreview;
      case 'gradient':
        return GradientPreview;
      case 'gradient-bg':
        return GradientWithBgPreview;
      case 'illustration':
        return IllustrationPreview;
      case 'bootstrap':
        return BootstrapPreview;
      case 'brand':
        return BrandPreview;
      default:
        return WebsitePreview;
    }
  }, [template]);

  return <PreviewComponent colors={colors} className={className} />;
}

export default TemplatePreview;
