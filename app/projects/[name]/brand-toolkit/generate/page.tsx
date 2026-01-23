'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useProject } from '../../_context/project-context';

// =============================================================================
// Types
// =============================================================================

type BrandAssetType =
  | 'hero-video'
  | 'product-showcase'
  | 'feature-animation'
  | 'logo-animation'
  | 'testimonial-bg'
  | 'social-ad'
  | 'explainer-video'
  | 'landing-page-hero';

type OutputResolution = '720p' | '1080p' | '2k' | '4k';

interface PipelineProgress {
  stage: string;
  percent: number;
  message: string;
}

interface GeneratedFile {
  type: 'image' | 'video';
  stage: string;
  filename: string;
  filePath: string;
  mimeType: string;
  dimensions: { width: number; height: number };
}

interface BrandAssetSession {
  id: string;
  name: string;
  projectName: string;
  assetType: BrandAssetType;
  status: 'pending' | 'generating' | 'completed' | 'failed';
  progress: PipelineProgress;
  result?: {
    success: boolean;
    totalDurationMs: number;
    estimatedCost: number;
    errors: Array<{ stage: string; error: string }>;
    remotionProps?: Record<string, unknown>;
  };
  generatedFiles: GeneratedFile[];
  createdAt: string;
  updatedAt: string;
}

// =============================================================================
// Constants
// =============================================================================

const ASSET_TYPE_OPTIONS: {
  value: BrandAssetType;
  label: string;
  description: string;
  icon: string;
  pipeline: string;
}[] = [
  {
    value: 'hero-video',
    label: 'Hero Video',
    description: 'Animated hero section with brand intro',
    icon: '🎬',
    pipeline: 'Image → Video → Remotion',
  },
  {
    value: 'product-showcase',
    label: 'Product Showcase',
    description: 'Animated product demo with features',
    icon: '📦',
    pipeline: 'Image → Video → Remotion',
  },
  {
    value: 'feature-animation',
    label: 'Feature Animation',
    description: 'Animated feature icons and highlights',
    icon: '✨',
    pipeline: 'Images → Video → Remotion',
  },
  {
    value: 'logo-animation',
    label: 'Logo Animation',
    description: 'Animated logo reveal with brand colors',
    icon: '🎨',
    pipeline: 'Image → Video → Remotion',
  },
  {
    value: 'social-ad',
    label: 'Social Media Ad',
    description: 'Short-form ad for social platforms',
    icon: '📱',
    pipeline: 'Image → Video → Remotion',
  },
  {
    value: 'explainer-video',
    label: 'Explainer Video',
    description: 'Process or workflow animation',
    icon: '📊',
    pipeline: 'Images → Video → Remotion',
  },
  {
    value: 'testimonial-bg',
    label: 'Testimonial Background',
    description: 'Ambient looping background video',
    icon: '💬',
    pipeline: 'Image → Looping Video',
  },
  {
    value: 'landing-page-hero',
    label: 'Landing Page Hero',
    description: 'Complete hero package (image + video)',
    icon: '🚀',
    pipeline: 'Full Pipeline',
  },
];

const RESOLUTION_OPTIONS: { value: OutputResolution; label: string; note: string }[] = [
  { value: '720p', label: '720p HD', note: 'Fast, good for previews' },
  { value: '1080p', label: '1080p Full HD', note: 'Recommended' },
  { value: '2k', label: '2K QHD', note: 'High quality' },
  { value: '4k', label: '4K Ultra HD', note: 'Maximum quality' },
];

const ASPECT_RATIO_OPTIONS = [
  { value: '16:9', label: '16:9 Landscape', icon: '📺' },
  { value: '9:16', label: '9:16 Portrait', icon: '📱' },
  { value: '1:1', label: '1:1 Square', icon: '⬜' },
];

const DURATION_OPTIONS = [
  { value: 4, label: '4 seconds', note: 'Short clip' },
  { value: 6, label: '6 seconds', note: 'Standard' },
  { value: 8, label: '8 seconds', note: 'Extended' },
];

// =============================================================================
// Page Component
// =============================================================================

export default function BrandToolkitGeneratePage() {
  const { projectName } = useProject();

  // State
  const [step, setStep] = useState(1);
  const [sessions, setSessions] = useState<BrandAssetSession[]>([]);
  const [currentSession, setCurrentSession] = useState<BrandAssetSession | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [sessionName, setSessionName] = useState('');
  const [assetType, setAssetType] = useState<BrandAssetType>('hero-video');
  const [headline, setHeadline] = useState('');
  const [subheadline, setSubheadline] = useState('');
  const [features, setFeatures] = useState<Array<{ title: string; description: string }>>([
    { title: '', description: '' },
  ]);
  const [resolution, setResolution] = useState<OutputResolution>('1080p');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [durationSeconds, setDurationSeconds] = useState<4 | 6 | 8>(8);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [useFastMode, setUseFastMode] = useState(false);

  // =============================================================================
  // API Calls
  // =============================================================================

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/brand-assets`);
      const data = await response.json();
      if (data.success) {
        setSessions(data.data.sessions || []);
      }
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
  }, [projectName]);

  const pollSession = useCallback(async (sessionId: string) => {
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/generate/brand-assets?sessionId=${sessionId}`
      );
      const data = await response.json();
      if (data.success) {
        setCurrentSession(data.data);

        // Update in sessions list
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? data.data : s))
        );

        // Continue polling if still generating
        if (data.data.status === 'generating') {
          setTimeout(() => pollSession(sessionId), 3000);
        }
      }
    } catch (err) {
      console.error('Poll failed:', err);
    }
  }, [projectName]);

  const startPipeline = async () => {
    if (!sessionName.trim()) {
      setError('Please enter a session name');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const content: Record<string, unknown> = {
        headline: headline || undefined,
        subheadline: subheadline || undefined,
      };

      // Add features if applicable
      if (['feature-animation', 'product-showcase', 'explainer-video'].includes(assetType)) {
        const validFeatures = features.filter((f) => f.title.trim());
        if (validFeatures.length > 0) {
          content.features = validFeatures;
        }
      }

      const response = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/brand-assets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionName,
          assetType,
          content,
          output: {
            resolution,
            aspectRatio,
            durationSeconds,
            includeAudio,
          },
          useFastMode,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to start pipeline');
      }

      setCurrentSession(data.data.session);
      setSessions((prev) => [data.data.session, ...prev]);
      setStep(3); // Move to progress view

      // Start polling
      pollSession(data.data.session.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start pipeline');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSession = async (sessionId: string) => {
    if (!confirm('Are you sure you want to delete this session?')) return;

    try {
      await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/generate/brand-assets?sessionId=${sessionId}`,
        { method: 'DELETE' }
      );
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (currentSession?.id === sessionId) {
        setCurrentSession(null);
        setStep(1);
      }
    } catch (err) {
      setError('Failed to delete session');
    }
  };

  // Load sessions on mount
  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // =============================================================================
  // Helpers
  // =============================================================================

  const addFeature = () => {
    setFeatures((prev) => [...prev, { title: '', description: '' }]);
  };

  const updateFeature = (index: number, field: 'title' | 'description', value: string) => {
    setFeatures((prev) =>
      prev.map((f, i) => (i === index ? { ...f, [field]: value } : f))
    );
  };

  const removeFeature = (index: number) => {
    setFeatures((prev) => prev.filter((_, i) => i !== index));
  };

  const getStageIcon = (stage: string) => {
    switch (stage) {
      case 'image-generation':
        return '🖼️';
      case 'video-animation':
        return '🎥';
      case 'remotion-composition':
        return '🎬';
      default:
        return '⏳';
    }
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  // =============================================================================
  // Render
  // =============================================================================

  return (
    <div className="space-y-6">
      {/* Back Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href={`/projects/${encodeURIComponent(projectName)}/brand-toolkit`}
          className="text-sm text-gray-400 hover:text-white flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Brand Toolkit
        </Link>
      </div>

      {/* Pipeline Description */}
      <div className="card bg-gradient-to-r from-purple-600/20 to-indigo-600/20 border-purple-500/30">
        <div className="flex items-center gap-8">
          <div className="flex-1">
            <h2 className="text-2xl font-bold mb-2">
              AI Brand Asset Pipeline
            </h2>
            <p className="text-gray-400">
              Generate brand assets using Nano Banana Pro for high-res images,
              Veo 3.1 for cinematic animation, and Remotion for final composition.
            </p>
          </div>
          <div className="hidden md:flex items-center gap-4">
            <div className="text-center">
              <div className="text-3xl mb-1">🖼️</div>
              <div className="text-xs text-gray-400">2K/4K Images</div>
            </div>
            <div className="text-2xl text-purple-400">→</div>
            <div className="text-center">
              <div className="text-3xl mb-1">🎥</div>
              <div className="text-xs text-gray-400">Animation</div>
            </div>
            <div className="text-2xl text-purple-400">→</div>
            <div className="text-center">
              <div className="text-3xl mb-1">🎬</div>
              <div className="text-xs text-gray-400">Remotion</div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 mt-4 text-sm">
          <span className="px-2 py-1 bg-green-500/20 text-green-400 rounded">
            Nano Banana Pro
          </span>
          <span className="px-2 py-1 bg-blue-500/20 text-blue-400 rounded">
            Veo 3.1
          </span>
          <span className="px-2 py-1 bg-purple-500/20 text-purple-400 rounded">
            Remotion
          </span>
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400">
          <strong>Error:</strong> {error}
          <button
            onClick={() => setError(null)}
            className="ml-4 text-red-300 hover:text-red-200"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Sessions List */}
        <div className="lg:col-span-1">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Sessions</h3>
              <button
                onClick={() => {
                  setCurrentSession(null);
                  setStep(1);
                  setSessionName('');
                }}
                className="text-sm text-violet-400 hover:text-violet-300"
              >
                + New
              </button>
            </div>

            {sessions.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">
                No sessions yet. Create one to get started.
              </p>
            ) : (
              <div className="space-y-2">
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    onClick={() => {
                      setCurrentSession(session);
                      setStep(3);
                      if (session.status === 'generating') {
                        pollSession(session.id);
                      }
                    }}
                    className={`p-3 rounded-lg cursor-pointer transition-colors ${
                      currentSession?.id === session.id
                        ? 'bg-violet-500/10 border border-violet-500/30'
                        : 'hover:bg-gray-800/50 border border-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="font-medium text-sm">
                          {session.name}
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {ASSET_TYPE_OPTIONS.find((o) => o.value === session.assetType)?.label}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-xs rounded ${
                            session.status === 'completed'
                              ? 'bg-green-500/20 text-green-400'
                              : session.status === 'generating'
                              ? 'bg-blue-500/20 text-blue-400'
                              : session.status === 'failed'
                              ? 'bg-red-500/20 text-red-400'
                              : 'bg-gray-500/20 text-gray-400'
                          }`}
                        >
                          {session.status}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteSession(session.id);
                          }}
                          className="text-gray-500 hover:text-red-400"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    {session.status === 'generating' && (
                      <div className="mt-2">
                        <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-violet-500 transition-all"
                            style={{ width: `${session.progress.percent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Main Content */}
        <div className="lg:col-span-2">
          {/* Step 1: Select Asset Type */}
          {step === 1 && !currentSession && (
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Create Brand Asset</h2>
              </div>
              <p className="text-gray-400 mb-6">
                Select the type of asset you want to generate using our AI pipeline.
              </p>

              {/* Session Name */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-400 mb-2">
                  Session Name
                </label>
                <input
                  type="text"
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                  placeholder="e.g., Homepage Hero Video"
                  className="input w-full"
                />
              </div>

              {/* Asset Type Selection */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-400 mb-3">
                  Asset Type
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {ASSET_TYPE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setAssetType(option.value)}
                      className={`p-4 border rounded-lg text-left transition-colors ${
                        assetType === option.value
                          ? 'border-violet-500 bg-violet-500/10'
                          : 'border-gray-700 hover:border-gray-600'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="text-2xl">{option.icon}</span>
                        <div>
                          <div className="font-medium">{option.label}</div>
                          <div className="text-xs text-gray-500 mt-0.5">{option.description}</div>
                          <div className="text-xs text-violet-400 mt-1">{option.pipeline}</div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!sessionName.trim()}
                className="w-full btn btn-primary"
              >
                Continue →
              </button>
            </div>
          )}

          {/* Step 2: Configure */}
          {step === 2 && !currentSession && (
            <div className="card">
              <div className="card-header">
                <button
                  onClick={() => setStep(1)}
                  className="text-gray-400 hover:text-white"
                >
                  ←
                </button>
                <h2 className="card-title">Configure Asset</h2>
              </div>

              {/* Content */}
              <div className="mb-6">
                <h3 className="text-sm font-medium text-gray-400 mb-3">Content</h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Headline</label>
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g., Transform Your Business"
                      className="input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Subheadline</label>
                    <input
                      type="text"
                      value={subheadline}
                      onChange={(e) => setSubheadline(e.target.value)}
                      placeholder="e.g., AI-powered solutions for modern teams"
                      className="input w-full"
                    />
                  </div>
                </div>
              </div>

              {/* Features (for certain asset types) */}
              {['feature-animation', 'product-showcase', 'explainer-video'].includes(assetType) && (
                <div className="mb-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-medium text-gray-400">Features</h3>
                    <button
                      onClick={addFeature}
                      className="text-xs text-violet-400 hover:text-violet-300"
                    >
                      + Add Feature
                    </button>
                  </div>
                  <div className="space-y-3">
                    {features.map((feature, index) => (
                      <div key={index} className="flex gap-2">
                        <input
                          type="text"
                          value={feature.title}
                          onChange={(e) => updateFeature(index, 'title', e.target.value)}
                          placeholder="Feature title"
                          className="input flex-1"
                        />
                        <input
                          type="text"
                          value={feature.description}
                          onChange={(e) => updateFeature(index, 'description', e.target.value)}
                          placeholder="Description"
                          className="input flex-1"
                        />
                        {features.length > 1 && (
                          <button
                            onClick={() => removeFeature(index)}
                            className="px-3 text-gray-500 hover:text-red-400"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Output Settings */}
              <div className="mb-6">
                <h3 className="text-sm font-medium text-gray-400 mb-3">Output Settings</h3>
                <div className="grid grid-cols-2 gap-4">
                  {/* Resolution */}
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Resolution</label>
                    <select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as OutputResolution)}
                      className="input w-full"
                    >
                      {RESOLUTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} - {opt.note}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Aspect Ratio */}
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Aspect Ratio</label>
                    <select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16' | '1:1')}
                      className="input w-full"
                    >
                      {ASPECT_RATIO_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.icon} {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Duration */}
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Duration</label>
                    <select
                      value={durationSeconds}
                      onChange={(e) => setDurationSeconds(Number(e.target.value) as 4 | 6 | 8)}
                      className="input w-full"
                    >
                      {DURATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} - {opt.note}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Audio */}
                  <div className="flex items-center gap-2 pt-6">
                    <input
                      type="checkbox"
                      id="includeAudio"
                      checked={includeAudio}
                      onChange={(e) => setIncludeAudio(e.target.checked)}
                      className="w-4 h-4 text-violet-500 rounded"
                    />
                    <label htmlFor="includeAudio" className="text-sm text-gray-400">
                      Include Audio
                    </label>
                  </div>
                </div>
              </div>

              {/* Fast Mode */}
              <div className="mb-6 p-4 bg-gray-800/50 rounded-lg">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useFastMode}
                    onChange={(e) => setUseFastMode(e.target.checked)}
                    className="w-5 h-5 text-violet-500 rounded"
                  />
                  <div>
                    <span className="font-medium">Fast Mode</span>
                    <p className="text-sm text-gray-500">
                      Use faster models (Nano Banana + Veo 3.1 Fast) for quicker results
                    </p>
                  </div>
                </label>
              </div>

              <button
                onClick={startPipeline}
                disabled={isLoading}
                className="w-full btn btn-primary flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Starting Pipeline...
                  </>
                ) : (
                  'Start AI Pipeline'
                )}
              </button>
            </div>
          )}

          {/* Step 3: Progress / Results */}
          {step === 3 && currentSession && (
            <div className="space-y-6">
              {/* Session Header */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title">{currentSession.name}</h2>
                    <p className="text-gray-500 text-sm">
                      {ASSET_TYPE_OPTIONS.find((o) => o.value === currentSession.assetType)?.label}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-sm font-medium ${
                      currentSession.status === 'completed'
                        ? 'bg-green-500/20 text-green-400'
                        : currentSession.status === 'generating'
                        ? 'bg-blue-500/20 text-blue-400'
                        : currentSession.status === 'failed'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-gray-500/20 text-gray-400'
                    }`}
                  >
                    {currentSession.status}
                  </span>
                </div>

                {/* Progress Bar */}
                {currentSession.status === 'generating' && (
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-sm text-gray-400 mb-2">
                      <span>
                        {getStageIcon(currentSession.progress.stage)} {currentSession.progress.message}
                      </span>
                      <span>{currentSession.progress.percent}%</span>
                    </div>
                    <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-all duration-500"
                        style={{ width: `${currentSession.progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Pipeline Stages */}
                <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg">
                  {[
                    { key: 'image-generation', label: 'Image Generation', icon: '🖼️' },
                    { key: 'video-animation', label: 'Video Animation', icon: '🎥' },
                    { key: 'remotion-composition', label: 'Remotion', icon: '🎬' },
                  ].map((stage, idx) => {
                    const isActive = currentSession.progress.stage === stage.key;
                    const isComplete =
                      currentSession.status === 'completed' ||
                      (currentSession.status === 'generating' &&
                        ['video-animation', 'remotion-composition'].includes(currentSession.progress.stage) &&
                        stage.key === 'image-generation') ||
                      (currentSession.progress.stage === 'remotion-composition' &&
                        stage.key === 'video-animation');

                    return (
                      <div key={stage.key} className="flex items-center">
                        <div
                          className={`flex flex-col items-center ${
                            isActive ? 'text-violet-400' : isComplete ? 'text-green-400' : 'text-gray-500'
                          }`}
                        >
                          <span className="text-2xl mb-1">{stage.icon}</span>
                          <span className="text-xs font-medium">{stage.label}</span>
                          {isComplete && <span className="text-xs">✓</span>}
                        </div>
                        {idx < 2 && (
                          <div
                            className={`w-16 h-0.5 mx-2 ${
                              isComplete ? 'bg-green-500/50' : 'bg-gray-700'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Results */}
              {currentSession.status === 'completed' && currentSession.result && (
                <>
                  {/* Stats */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="card text-center">
                      <div className="text-2xl font-bold">
                        {formatDuration(currentSession.result.totalDurationMs)}
                      </div>
                      <div className="text-sm text-gray-500">Total Time</div>
                    </div>
                    <div className="card text-center">
                      <div className="text-2xl font-bold">
                        {currentSession.generatedFiles.length}
                      </div>
                      <div className="text-sm text-gray-500">Assets Generated</div>
                    </div>
                    <div className="card text-center">
                      <div className="text-2xl font-bold">
                        ${currentSession.result.estimatedCost.toFixed(2)}
                      </div>
                      <div className="text-sm text-gray-500">Est. Cost</div>
                    </div>
                  </div>

                  {/* Generated Files */}
                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Generated Assets</h3>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {currentSession.generatedFiles.map((file, idx) => (
                        <div
                          key={idx}
                          className="p-4 border border-gray-700 rounded-lg"
                        >
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <span className="text-2xl mr-2">
                                {file.type === 'image' ? '🖼️' : '🎥'}
                              </span>
                              <span className="font-medium">{file.filename}</span>
                            </div>
                            <span className="text-xs bg-gray-700 text-gray-300 px-2 py-1 rounded">
                              {file.stage.replace('-', ' ')}
                            </span>
                          </div>
                          <div className="text-sm text-gray-500">
                            {file.dimensions.width}x{file.dimensions.height} • {file.mimeType}
                          </div>
                          <a
                            href={`/api/projects/${encodeURIComponent(projectName)}/assets/${file.filePath}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-block text-sm text-violet-400 hover:text-violet-300"
                          >
                            View / Download →
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Remotion Props */}
                  {currentSession.result.remotionProps && (
                    <div className="card">
                      <div className="card-header">
                        <h3 className="card-title">Remotion Composition Ready</h3>
                      </div>
                      <div className="p-4 bg-gray-800/50 rounded-lg">
                        <p className="text-sm text-gray-400 mb-2">
                          Composition ID: <code className="bg-gray-700 px-2 py-0.5 rounded">
                            {(currentSession.result.remotionProps as { compositionId?: string }).compositionId}
                          </code>
                        </p>
                        <p className="text-sm text-gray-500">
                          Your assets are ready to be used in Remotion. Open the Remotion Studio to preview and render.
                        </p>
                      </div>
                      <Link
                        href={`/projects/${encodeURIComponent(projectName)}/generate/remotion`}
                        className="mt-4 inline-block btn btn-primary"
                      >
                        Open Remotion Builder →
                      </Link>
                    </div>
                  )}

                  {/* Errors */}
                  {currentSession.result.errors.length > 0 && (
                    <div className="card bg-red-500/10 border-red-500/30">
                      <div className="card-header">
                        <h3 className="card-title text-red-400">Errors Encountered</h3>
                      </div>
                      <ul className="space-y-1">
                        {currentSession.result.errors.map((err, idx) => (
                          <li key={idx} className="text-sm text-red-400">
                            <strong>{err.stage}:</strong> {err.error}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}

              {/* Failed State */}
              {currentSession.status === 'failed' && (
                <div className="card bg-red-500/10 border-red-500/30 text-center py-8">
                  <div className="text-4xl mb-4">❌</div>
                  <h3 className="font-semibold text-red-400 mb-2">Pipeline Failed</h3>
                  <p className="text-red-300">{currentSession.progress.message}</p>
                  <button
                    onClick={() => {
                      setCurrentSession(null);
                      setStep(1);
                    }}
                    className="mt-4 btn btn-secondary"
                  >
                    Try Again
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
