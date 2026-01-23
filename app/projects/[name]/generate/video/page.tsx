'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

// Types
type VideoType = 'brand-intro' | 'product-demo' | 'social-media' | 'explainer' | 'testimonial' | 'hero-background' | 'promotional' | 'tutorial' | 'event' | 'other';
type VideoStyle = 'cinematic' | 'documentary' | 'commercial' | 'social-media' | 'corporate' | 'artistic' | 'minimalist' | 'dynamic' | 'storytelling' | 'custom';
type VideoMood = 'professional' | 'friendly' | 'energetic' | 'calm' | 'playful' | 'serious' | 'luxurious' | 'trustworthy' | 'innovative' | 'dramatic' | 'inspiring' | 'warm';
type CameraMovement = 'static' | 'pan' | 'zoom' | 'orbit' | 'tracking' | 'drone' | 'handheld' | 'dynamic' | 'smooth';
type VideoPacing = 'slow' | 'moderate' | 'fast' | 'dynamic';
type ColorSchemePreference = 'brand-colors' | 'monochrome' | 'vibrant' | 'pastel' | 'earth-tones' | 'cool-tones' | 'warm-tones' | 'neon' | 'muted' | 'high-contrast' | 'custom';

interface GenerationFeedback {
  liked: string[];
  disliked: string[];
  notes?: string;
  rating: number;
}

interface GeneratedAssetVersion {
  id: string;
  version: number;
  type: 'image' | 'video';
  filePath: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  dimensions: { width: number; height: number };
  prompt: string;
  negativePrompt?: string;
  model: string;
  options: {
    aspectRatio?: string;
    resolution?: string;
    durationSeconds?: number;
    includeAudio?: boolean;
    useBrandToolkit?: boolean;
    useKnowledgeBase?: boolean;
    videoType?: VideoType;
    videoStyle?: VideoStyle;
    mood?: VideoMood;
    cameraMovement?: CameraMovement;
    pacing?: VideoPacing;
    colorScheme?: ColorSchemePreference;
  };
  feedback?: GenerationFeedback;
  forkedFrom?: string;
  generationDurationMs: number;
  estimatedCost?: number;
  createdAt: string;
  isSelected?: boolean;
}

interface GenerationSession {
  id: string;
  name: string;
  type: 'image' | 'video';
  projectName: string;
  versions: GeneratedAssetVersion[];
  context: {
    brandToolkit: boolean;
    knowledgeBase: boolean;
    styleInstructions?: string;
  };
  status: 'draft' | 'generating' | 'completed' | 'archived';
  createdAt: string;
  updatedAt: string;
}

// Video type options with descriptions
const VIDEO_TYPES: { value: VideoType; label: string; description: string; icon: string }[] = [
  { value: 'brand-intro', label: 'Brand Intro', description: 'Company or brand introduction', icon: '🎬' },
  { value: 'product-demo', label: 'Product Demo', description: 'Showcase product features', icon: '📦' },
  { value: 'social-media', label: 'Social Media', description: 'Short-form social content', icon: '📱' },
  { value: 'explainer', label: 'Explainer', description: 'Explain concepts or processes', icon: '💡' },
  { value: 'hero-background', label: 'Hero Background', description: 'Website hero section video', icon: '🖥️' },
  { value: 'promotional', label: 'Promotional', description: 'Marketing and advertising', icon: '📣' },
  { value: 'testimonial', label: 'Testimonial', description: 'Customer stories style', icon: '💬' },
  { value: 'tutorial', label: 'Tutorial', description: 'How-to instructional', icon: '📚' },
  { value: 'event', label: 'Event', description: 'Event highlights or recap', icon: '🎉' },
  { value: 'other', label: 'Other', description: 'Custom video type', icon: '✨' },
];

// Style presets
const STYLE_PRESETS: { value: VideoStyle; label: string; description: string }[] = [
  { value: 'cinematic', label: 'Cinematic', description: 'Movie-like, dramatic visuals' },
  { value: 'documentary', label: 'Documentary', description: 'Real, authentic storytelling' },
  { value: 'commercial', label: 'Commercial', description: 'Polished advertising style' },
  { value: 'social-media', label: 'Social Media', description: 'Engaging, trend-aware' },
  { value: 'corporate', label: 'Corporate', description: 'Professional, business-focused' },
  { value: 'artistic', label: 'Artistic', description: 'Creative, experimental' },
  { value: 'minimalist', label: 'Minimalist', description: 'Clean, simple, elegant' },
  { value: 'dynamic', label: 'Dynamic', description: 'Fast-paced, high energy' },
  { value: 'storytelling', label: 'Storytelling', description: 'Narrative-driven' },
  { value: 'custom', label: 'Custom', description: 'Describe your own style' },
];

// Mood options
const MOOD_OPTIONS: { value: VideoMood; label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'energetic', label: 'Energetic' },
  { value: 'calm', label: 'Calm' },
  { value: 'playful', label: 'Playful' },
  { value: 'serious', label: 'Serious' },
  { value: 'luxurious', label: 'Luxurious' },
  { value: 'trustworthy', label: 'Trustworthy' },
  { value: 'innovative', label: 'Innovative' },
  { value: 'dramatic', label: 'Dramatic' },
  { value: 'inspiring', label: 'Inspiring' },
  { value: 'warm', label: 'Warm' },
];

// Camera movement options
const CAMERA_OPTIONS: { value: CameraMovement; label: string; description: string }[] = [
  { value: 'static', label: 'Static', description: 'Fixed camera position' },
  { value: 'pan', label: 'Pan', description: 'Horizontal sweep' },
  { value: 'zoom', label: 'Zoom', description: 'In or out focus' },
  { value: 'orbit', label: 'Orbit', description: 'Circle around subject' },
  { value: 'tracking', label: 'Tracking', description: 'Follow the subject' },
  { value: 'drone', label: 'Drone/Aerial', description: 'Bird\'s eye view' },
  { value: 'smooth', label: 'Smooth Glide', description: 'Steady, flowing motion' },
  { value: 'dynamic', label: 'Dynamic', description: 'Mixed movements' },
];

// Color scheme options
const COLOR_SCHEMES: { value: ColorSchemePreference; label: string; description: string }[] = [
  { value: 'brand-colors', label: 'Brand Colors', description: 'Use your brand palette' },
  { value: 'monochrome', label: 'Monochrome', description: 'Single color with shades' },
  { value: 'vibrant', label: 'Vibrant', description: 'Bright, saturated colors' },
  { value: 'pastel', label: 'Pastel', description: 'Soft, light colors' },
  { value: 'earth-tones', label: 'Earth Tones', description: 'Natural browns, greens' },
  { value: 'cool-tones', label: 'Cool Tones', description: 'Blues, greens, purples' },
  { value: 'warm-tones', label: 'Warm Tones', description: 'Reds, oranges, yellows' },
  { value: 'neon', label: 'Neon', description: 'Bright neon colors' },
  { value: 'high-contrast', label: 'High Contrast', description: 'Strong visual impact' },
  { value: 'custom', label: 'Custom', description: 'Specify your own colors' },
];

export default function VideoGenerationPage() {
  const params = useParams();
  const projectName = decodeURIComponent(params.name as string);

  const [sessions, setSessions] = useState<GenerationSession[]>([]);
  const [activeSession, setActiveSession] = useState<GenerationSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [showNewSession, setShowNewSession] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState<GeneratedAssetVersion | null>(null);
  const [formStep, setFormStep] = useState(1); // Multi-step form

  // Form state - Guided inputs
  const [sessionName, setSessionName] = useState('');
  const [videoType, setVideoType] = useState<VideoType>('brand-intro');
  const [subject, setSubject] = useState('');
  const [videoStyle, setVideoStyle] = useState<VideoStyle>('cinematic');
  const [customStyle, setCustomStyle] = useState('');
  const [mood, setMood] = useState<VideoMood>('professional');
  const [cameraMovement, setCameraMovement] = useState<CameraMovement>('smooth');
  const [pacing, setPacing] = useState<VideoPacing>('moderate');
  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>('brand-colors');
  const [customColors, setCustomColors] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [resolution, setResolution] = useState('1080p');
  const [durationSeconds, setDurationSeconds] = useState(6);
  const [includeAudio, setIncludeAudio] = useState(false);
  const [model, setModel] = useState('veo-3.1');
  const [useBrandToolkit, setUseBrandToolkit] = useState(true);
  const [useKnowledgeBase, setUseKnowledgeBase] = useState(false);
  const [forkFromVersionId, setForkFromVersionId] = useState<string | null>(null);

  // Feedback form state
  const [feedbackLiked, setFeedbackLiked] = useState<string[]>([]);
  const [feedbackDisliked, setFeedbackDisliked] = useState<string[]>([]);
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [feedbackRating, setFeedbackRating] = useState(3);

  // Fetch sessions
  useEffect(() => {
    async function fetchSessions() {
      try {
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`);
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setSessions(data.data.sessions);
            if (data.data.sessions.length > 0 && !activeSession) {
              setActiveSession(data.data.sessions[0]);
            }
          }
        }
      } catch (err) {
        console.error('Failed to fetch sessions:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchSessions();
  }, [projectName]);

  // Build prompt from guided inputs
  function buildPrompt(): string {
    const parts: string[] = [];

    // Video type context
    const typeInfo = VIDEO_TYPES.find(t => t.value === videoType);
    if (typeInfo) {
      parts.push(`Create a ${typeInfo.label.toLowerCase()} video: ${typeInfo.description}`);
    }

    // Main subject
    parts.push(`Content: ${subject}`);

    // Style
    if (videoStyle === 'custom' && customStyle) {
      parts.push(`Style: ${customStyle}`);
    } else {
      const styleInfo = STYLE_PRESETS.find(s => s.value === videoStyle);
      if (styleInfo) {
        parts.push(`Style: ${styleInfo.label} - ${styleInfo.description}`);
      }
    }

    // Mood
    parts.push(`Mood: ${mood}`);

    // Camera movement
    const cameraInfo = CAMERA_OPTIONS.find(c => c.value === cameraMovement);
    if (cameraInfo) {
      parts.push(`Camera: ${cameraInfo.label} (${cameraInfo.description})`);
    }

    // Pacing
    parts.push(`Pacing: ${pacing}`);

    // Color scheme
    if (colorScheme !== 'brand-colors') {
      const colorInfo = COLOR_SCHEMES.find(c => c.value === colorScheme);
      if (colorInfo) {
        parts.push(`Colors: ${colorInfo.label} - ${colorInfo.description}`);
      }
    }

    // Additional details
    if (additionalDetails) {
      parts.push(`Additional: ${additionalDetails}`);
    }

    return parts.join('. ');
  }

  // Generate video
  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);

    try {
      const prompt = buildPrompt();

      const body: Record<string, unknown> = {
        prompt,
        negativePrompt: negativePrompt || undefined,
        aspectRatio,
        resolution,
        durationSeconds,
        includeAudio,
        model,
        useBrandToolkit,
        useKnowledgeBase,
        // Store guided options for reference
        videoType,
        videoStyle,
        mood,
        cameraMovement,
        pacing,
        colorScheme,
      };

      if (activeSession) {
        body.sessionId = activeSession.id;
      } else {
        const typeName = VIDEO_TYPES.find(t => t.value === videoType)?.label || 'Video';
        body.sessionName = sessionName || `${typeName} - ${new Date().toLocaleDateString()}`;
      }

      if (forkFromVersionId) {
        body.forkFromVersionId = forkFromVersionId;
      }

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (data.success) {
        // Refresh sessions
        const sessionsRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`);
        const sessionsData = await sessionsRes.json();
        if (sessionsData.success) {
          setSessions(sessionsData.data.sessions);
          const updated = sessionsData.data.sessions.find((s: GenerationSession) => s.id === data.data.session.id);
          if (updated) {
            setActiveSession(updated);
          }
        }
        setShowNewSession(false);
        setForkFromVersionId(null);
        setFormStep(1);
      } else {
        alert(data.error || 'Generation failed');
      }
    } catch (err) {
      console.error('Generation error:', err);
      alert('Failed to generate video');
    } finally {
      setGenerating(false);
    }
  }

  // Submit feedback and fork
  async function handleSubmitFeedback() {
    if (!showFeedbackModal || !activeSession) return;

    try {
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          versionId: showFeedbackModal.id,
          feedback: {
            liked: feedbackLiked,
            disliked: feedbackDisliked,
            notes: feedbackNotes || undefined,
            rating: feedbackRating,
          },
        }),
      });

      setForkFromVersionId(showFeedbackModal.id);
      setShowFeedbackModal(null);
      setFeedbackLiked([]);
      setFeedbackDisliked([]);
      setFeedbackNotes('');
      setFeedbackRating(3);

      // Refresh
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`);
      const data = await res.json();
      if (data.success) {
        setSessions(data.data.sessions);
        const updated = data.data.sessions.find((s: GenerationSession) => s.id === activeSession.id);
        if (updated) setActiveSession(updated);
      }
    } catch (err) {
      console.error('Failed to submit feedback:', err);
    }
  }

  // Select a version as final
  async function handleSelectVersion(versionId: string) {
    if (!activeSession) return;

    try {
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          versionId,
          isSelected: true,
        }),
      });

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/video`);
      const data = await res.json();
      if (data.success) {
        setSessions(data.data.sessions);
        const updated = data.data.sessions.find((s: GenerationSession) => s.id === activeSession.id);
        if (updated) setActiveSession(updated);
      }
    } catch (err) {
      console.error('Failed to select version:', err);
    }
  }

  // Reset form for new session
  function startNewSession() {
    setActiveSession(null);
    setShowNewSession(true);
    setFormStep(1);
    setSessionName('');
    setVideoType('brand-intro');
    setSubject('');
    setVideoStyle('cinematic');
    setMood('professional');
    setCameraMovement('smooth');
    setPacing('moderate');
    setColorScheme('brand-colors');
    setForkFromVersionId(null);
  }

  // Format duration
  function formatDuration(ms: number) {
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  }

  // Feedback options for video
  const likeOptions = [
    'Motion', 'Pacing', 'Colors', 'Composition', 'Style', 'Storytelling', 'Professional', 'Brand-fit', 'Transitions', 'Energy'
  ];
  const dislikeOptions = [
    'Too fast', 'Too slow', 'Wrong mood', 'Off-brand', 'Low quality', 'Choppy', 'Wrong colors', 'Lacks impact', 'Confusing', 'Generic'
  ];

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12">
          <div className="animate-spin w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full mx-auto" />
          <p className="text-gray-400 mt-4">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-400 mb-2">
            <Link href="/" className="hover:text-white">Dashboard</Link>
            <span>/</span>
            <Link href={`/projects/${encodeURIComponent(projectName)}`} className="hover:text-white">{projectName}</Link>
            <span>/</span>
            <span className="text-white">Generate Video</span>
          </div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            Video Generation
          </h1>
          <p className="text-sm text-gray-400 mt-1">Create brand videos, demos, social content and more with AI</p>
        </div>
        <button onClick={startNewSession} className="btn btn-primary">
          New Video
        </button>
      </div>

      <div className="grid grid-cols-12 gap-6">
        {/* Sidebar - Sessions */}
        <div className="col-span-3">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title text-sm">Sessions</h3>
              <span className="text-xs text-gray-500">{sessions.length}</span>
            </div>
            <div className="divide-y divide-gray-800 max-h-[400px] overflow-y-auto">
              {sessions.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">No sessions yet</p>
              ) : (
                sessions.map((session) => (
                  <button
                    key={session.id}
                    onClick={() => {
                      setActiveSession(session);
                      setShowNewSession(false);
                    }}
                    className={`w-full text-left p-3 hover:bg-gray-800/50 transition-colors ${
                      activeSession?.id === session.id ? 'bg-violet-500/10 border-l-2 border-violet-500' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">🎬</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white truncate">{session.name}</div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-gray-500">{session.versions.length} versions</span>
                          <span className={`px-1.5 py-0.5 text-[10px] rounded ${
                            session.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                            session.status === 'generating' ? 'bg-blue-500/20 text-blue-400' :
                            'bg-gray-500/20 text-gray-400'
                          }`}>
                            {session.status}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Tips Card */}
          <div className="card mt-4">
            <div className="card-header">
              <h3 className="card-title text-sm">Tips</h3>
            </div>
            <div className="text-xs text-gray-400 space-y-2">
              <p>Video generation takes 2-5 minutes depending on duration.</p>
              <p>Use <span className="text-violet-400">veo-3.1-fast</span> for quicker previews.</p>
              <p>Enable <span className="text-violet-400">audio</span> for ambient sound generation.</p>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="col-span-9">
          {showNewSession || !activeSession ? (
            /* New Session Form - Multi-step */
            <div className="card">
              <div className="card-header border-b border-gray-800">
                <h3 className="card-title">Create New Video</h3>
                <div className="flex items-center gap-1">
                  {[1, 2, 3].map((step) => (
                    <div key={step} className={`w-8 h-1 rounded ${formStep >= step ? 'bg-violet-500' : 'bg-gray-700'}`} />
                  ))}
                </div>
              </div>

              <form onSubmit={handleGenerate}>
                {/* Step 1: Video Type & Subject */}
                {formStep === 1 && (
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-3">What type of video do you want to create?</label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                        {VIDEO_TYPES.map((type) => (
                          <button
                            key={type.value}
                            type="button"
                            onClick={() => setVideoType(type.value)}
                            className={`p-3 rounded-lg border text-left transition-all ${
                              videoType === type.value
                                ? 'border-violet-500 bg-violet-500/10 ring-1 ring-violet-500'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-2xl mb-1">{type.icon}</div>
                            <div className="text-xs font-medium text-white">{type.label}</div>
                            <div className="text-[10px] text-gray-500 mt-0.5 line-clamp-2">{type.description}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Describe what you want to show *</label>
                      <textarea
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder={videoType === 'brand-intro'
                          ? "e.g., A modern tech company introduction showcasing innovation, teamwork, and cutting-edge products in a sleek office environment"
                          : videoType === 'product-demo'
                          ? "e.g., A smartphone being unboxed and demonstrating key features like the camera, display, and performance"
                          : "e.g., Describe the main content, scenes, and story of your video..."
                        }
                        rows={3}
                        required
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end pt-4 border-t border-gray-800">
                      <button
                        type="button"
                        onClick={() => setFormStep(2)}
                        disabled={!subject.trim()}
                        className="btn btn-primary"
                      >
                        Next: Style & Movement
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Style, Mood & Camera */}
                {formStep === 2 && (
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Visual Style</label>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {STYLE_PRESETS.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            onClick={() => setVideoStyle(s.value)}
                            className={`p-2 rounded-lg border text-center transition-all ${
                              videoStyle === s.value
                                ? 'border-violet-500 bg-violet-500/10'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-xs font-medium text-white">{s.label}</div>
                            <div className="text-[10px] text-gray-500">{s.description}</div>
                          </button>
                        ))}
                      </div>
                      {videoStyle === 'custom' && (
                        <input
                          type="text"
                          value={customStyle}
                          onChange={(e) => setCustomStyle(e.target.value)}
                          placeholder="Describe your custom style..."
                          className="mt-2 w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Mood / Tone</label>
                      <div className="flex flex-wrap gap-2">
                        {MOOD_OPTIONS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setMood(m.value)}
                            className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                              mood === m.value
                                ? 'border-violet-500 bg-violet-500/20 text-violet-400'
                                : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Camera Movement</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {CAMERA_OPTIONS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setCameraMovement(c.value)}
                            className={`p-2 rounded-lg border text-left transition-all ${
                              cameraMovement === c.value
                                ? 'border-violet-500 bg-violet-500/10'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-xs font-medium text-white">{c.label}</div>
                            <div className="text-[10px] text-gray-500">{c.description}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Color Scheme</label>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {COLOR_SCHEMES.slice(0, 10).map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setColorScheme(c.value)}
                            className={`p-2 rounded-lg border text-left transition-all ${
                              colorScheme === c.value
                                ? 'border-violet-500 bg-violet-500/10'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-xs font-medium text-white">{c.label}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex justify-between pt-4 border-t border-gray-800">
                      <button type="button" onClick={() => setFormStep(1)} className="btn btn-secondary">
                        Back
                      </button>
                      <button type="button" onClick={() => setFormStep(3)} className="btn btn-primary">
                        Next: Details
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 3: Technical Details & Generate */}
                {formStep === 3 && (
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Duration</label>
                        <select
                          value={durationSeconds}
                          onChange={(e) => setDurationSeconds(parseInt(e.target.value))}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-violet-500 focus:outline-none"
                        >
                          <option value={4}>4 seconds</option>
                          <option value={6}>6 seconds</option>
                          <option value={8}>8 seconds</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Aspect Ratio</label>
                        <select
                          value={aspectRatio}
                          onChange={(e) => setAspectRatio(e.target.value)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-violet-500 focus:outline-none"
                        >
                          <option value="16:9">16:9 (Landscape)</option>
                          <option value="9:16">9:16 (Portrait)</option>
                          <option value="1:1">1:1 (Square)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Resolution</label>
                        <select
                          value={resolution}
                          onChange={(e) => setResolution(e.target.value)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-violet-500 focus:outline-none"
                        >
                          <option value="720p">720p (HD)</option>
                          <option value="1080p">1080p (Full HD)</option>
                          <option value="4k">4K (Ultra HD)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Pacing</label>
                        <select
                          value={pacing}
                          onChange={(e) => setPacing(e.target.value as VideoPacing)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-violet-500 focus:outline-none"
                        >
                          <option value="slow">Slow & Relaxed</option>
                          <option value="moderate">Moderate</option>
                          <option value="fast">Fast & Energetic</option>
                          <option value="dynamic">Dynamic (Varied)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Model</label>
                        <select
                          value={model}
                          onChange={(e) => setModel(e.target.value)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-violet-500 focus:outline-none"
                        >
                          <option value="veo-3.1">Veo 3.1 (Best Quality)</option>
                          <option value="veo-3.1-fast">Veo 3.1 Fast (Quicker)</option>
                        </select>
                      </div>
                      <div className="flex items-end">
                        <label className="flex items-center gap-3 cursor-pointer p-2 bg-gray-800/50 rounded-lg border border-gray-700 flex-1">
                          <input
                            type="checkbox"
                            checked={includeAudio}
                            onChange={(e) => setIncludeAudio(e.target.checked)}
                            className="w-4 h-4 rounded border-gray-600 text-violet-500 focus:ring-violet-500"
                          />
                          <div>
                            <span className="text-sm text-gray-300">Generate Audio</span>
                            <p className="text-xs text-gray-500">Add ambient sound</p>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Additional Details (optional)</label>
                      <textarea
                        value={additionalDetails}
                        onChange={(e) => setAdditionalDetails(e.target.value)}
                        placeholder="Any other specific requirements..."
                        rows={2}
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">What to Avoid (optional)</label>
                      <input
                        type="text"
                        value={negativePrompt}
                        onChange={(e) => setNegativePrompt(e.target.value)}
                        placeholder="e.g., shaky camera, low quality, blurry, text overlays"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-6 p-3 bg-gray-800/50 rounded-lg">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useBrandToolkit}
                          onChange={(e) => setUseBrandToolkit(e.target.checked)}
                          className="w-4 h-4 rounded border-gray-600 text-violet-500 focus:ring-violet-500"
                        />
                        <div>
                          <span className="text-sm text-gray-300">Use Brand Toolkit</span>
                          <p className="text-xs text-gray-500">Apply brand colors and guidelines</p>
                        </div>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useKnowledgeBase}
                          onChange={(e) => setUseKnowledgeBase(e.target.checked)}
                          className="w-4 h-4 rounded border-gray-600 text-violet-500 focus:ring-violet-500"
                        />
                        <div>
                          <span className="text-sm text-gray-300">Use Knowledge Base</span>
                          <p className="text-xs text-gray-500">Include company context</p>
                        </div>
                      </label>
                    </div>

                    <div className="flex justify-between pt-4 border-t border-gray-800">
                      <button type="button" onClick={() => setFormStep(2)} className="btn btn-secondary">
                        Back
                      </button>
                      <button
                        type="submit"
                        disabled={generating}
                        className="btn btn-primary flex items-center gap-2"
                      >
                        {generating ? (
                          <>
                            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                            Generating (2-5 min)...
                          </>
                        ) : (
                          <>Generate Video</>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          ) : (
            /* Session View */
            <div className="space-y-6">
              {/* Session Header */}
              <div className="card">
                <div className="card-header">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🎬</span>
                    <div>
                      <h3 className="card-title">{activeSession.name}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {activeSession.versions.length} versions &bull; Created {new Date(activeSession.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {forkFromVersionId && (
                    <span className="text-xs text-violet-400 bg-violet-500/10 px-2 py-1 rounded">
                      Forking from v{activeSession.versions.find(v => v.id === forkFromVersionId)?.version}
                    </span>
                  )}
                </div>

                {/* Quick Generate Form */}
                <form onSubmit={handleGenerate} className="space-y-3">
                  <div>
                    <textarea
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Describe the video variation you want..."
                      rows={2}
                      required
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4 text-xs text-gray-500">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useBrandToolkit}
                          onChange={(e) => setUseBrandToolkit(e.target.checked)}
                          className="w-3 h-3 rounded"
                        />
                        Brand
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeAudio}
                          onChange={(e) => setIncludeAudio(e.target.checked)}
                          className="w-3 h-3 rounded"
                        />
                        Audio
                      </label>
                      <select
                        value={videoStyle}
                        onChange={(e) => setVideoStyle(e.target.value as VideoStyle)}
                        className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-white"
                      >
                        {STYLE_PRESETS.slice(0, 6).map(s => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                      <select
                        value={durationSeconds}
                        onChange={(e) => setDurationSeconds(parseInt(e.target.value))}
                        className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-white"
                      >
                        <option value={4}>4s</option>
                        <option value={6}>6s</option>
                        <option value={8}>8s</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={generating || !subject}
                      className="btn btn-primary btn-sm flex items-center gap-2"
                    >
                      {generating ? 'Generating...' : forkFromVersionId ? 'Generate Fork' : 'Generate'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Versions Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activeSession.versions.map((version) => (
                  <div
                    key={version.id}
                    className={`relative bg-gray-800/50 rounded-lg border overflow-hidden ${
                      version.isSelected ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-gray-700'
                    }`}
                  >
                    {/* Version badges */}
                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                      <span className="px-2 py-0.5 text-xs font-medium bg-gray-900/80 text-white rounded">
                        v{version.version}
                      </span>
                      {version.isSelected && (
                        <span className="px-2 py-0.5 text-xs bg-emerald-500/80 text-white rounded">Selected</span>
                      )}
                      {version.forkedFrom && (
                        <span className="px-2 py-0.5 text-xs bg-violet-500/80 text-white rounded">Forked</span>
                      )}
                    </div>

                    {/* Duration badge */}
                    <div className="absolute top-2 right-2 z-10">
                      <span className="px-2 py-0.5 text-xs font-medium bg-black/60 text-white rounded">
                        {version.options.durationSeconds || 6}s
                      </span>
                    </div>

                    {/* Video */}
                    <div className="aspect-video bg-black">
                      <video
                        src={`/api/projects/${encodeURIComponent(projectName)}/assets/${version.filePath}`}
                        className="w-full h-full object-contain"
                        controls
                        preload="metadata"
                      />
                    </div>

                    {/* Info & Actions */}
                    <div className="p-3 space-y-2">
                      <p className="text-xs text-gray-400 line-clamp-2">{version.prompt}</p>

                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span>{version.options.resolution || '1080p'}</span>
                        <span>{version.options.aspectRatio || '16:9'}</span>
                        {version.options.includeAudio && (
                          <span className="flex items-center gap-1">
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.984 5.984 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.983 3.983 0 00-1.172-2.828 1 1 0 010-1.415z" clipRule="evenodd" />
                            </svg>
                            Audio
                          </span>
                        )}
                        <span>Generated in {formatDuration(version.generationDurationMs)}</span>
                      </div>

                      {version.feedback && (
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <svg
                              key={star}
                              className={`w-3 h-3 ${star <= version.feedback!.rating ? 'text-amber-400' : 'text-gray-600'}`}
                              fill="currentColor"
                              viewBox="0 0 20 20"
                            >
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setShowFeedbackModal(version)}
                          className="flex-1 text-xs px-2 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-300 rounded transition-colors"
                        >
                          {version.feedback ? 'Edit & Fork' : 'Feedback & Fork'}
                        </button>
                        {!version.isSelected && (
                          <button
                            onClick={() => handleSelectVersion(version.id)}
                            className="flex-1 text-xs px-2 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors"
                          >
                            Select
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {activeSession.versions.length === 0 && (
                  <div className="col-span-full text-center py-12 text-gray-500">
                    <p>No versions generated yet. Use the form above to create your first video.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Feedback Modal */}
      {showFeedbackModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 rounded-xl w-full max-w-lg">
            <div className="p-4 border-b border-gray-800">
              <h3 className="text-lg font-semibold text-white">Provide Feedback for v{showFeedbackModal.version}</h3>
              <p className="text-sm text-gray-400 mt-1">Your feedback will guide the next iteration</p>
            </div>

            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">Rating</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFeedbackRating(star)}
                      className="p-1 hover:scale-110 transition-transform"
                    >
                      <svg
                        className={`w-6 h-6 ${star <= feedbackRating ? 'text-amber-400' : 'text-gray-600'}`}
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">What I liked</label>
                <div className="flex flex-wrap gap-2">
                  {likeOptions.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        if (feedbackLiked.includes(option)) {
                          setFeedbackLiked(feedbackLiked.filter((o) => o !== option));
                        } else {
                          setFeedbackLiked([...feedbackLiked, option]);
                        }
                      }}
                      className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                        feedbackLiked.includes(option)
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">What needs improvement</label>
                <div className="flex flex-wrap gap-2">
                  {dislikeOptions.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        if (feedbackDisliked.includes(option)) {
                          setFeedbackDisliked(feedbackDisliked.filter((o) => o !== option));
                        } else {
                          setFeedbackDisliked([...feedbackDisliked, option]);
                        }
                      }}
                      className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                        feedbackDisliked.includes(option)
                          ? 'bg-red-500/20 border-red-500 text-red-400'
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Additional Notes</label>
                <textarea
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="Any other feedback for the next iteration..."
                  rows={2}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-gray-800 flex justify-end gap-3">
              <button onClick={() => setShowFeedbackModal(null)} className="btn btn-secondary">
                Cancel
              </button>
              <button onClick={handleSubmitFeedback} className="btn btn-primary">
                Save & Prepare Fork
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generating Overlay */}
      {generating && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-gray-900 rounded-xl p-8 text-center max-w-sm">
            <div className="w-16 h-16 mx-auto mb-4 relative">
              <div className="absolute inset-0 border-4 border-violet-500/20 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-transparent border-t-violet-500 rounded-full animate-spin"></div>
              <svg className="w-8 h-8 absolute inset-0 m-auto text-violet-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">Generating Video</h3>
            <p className="text-sm text-gray-400">This may take 2-5 minutes. Please wait...</p>
            <div className="mt-4 h-1 bg-gray-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 animate-pulse" style={{ width: '60%' }}></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
