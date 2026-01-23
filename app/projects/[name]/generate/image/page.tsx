'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

// Types
type ImageType = 'logo' | 'icon' | 'illustration' | 'cartoon' | 'photo-realistic' | 'banner' | 'social-media' | 'product-mockup' | 'infographic' | 'pattern' | 'background' | 'character' | 'scene' | 'abstract' | 'other';
type ImageStyle = 'minimalist' | 'modern' | 'corporate' | 'playful' | 'elegant' | 'retro' | 'vintage' | 'hand-drawn' | 'flat-design' | '3d-render' | 'isometric' | 'watercolor' | 'sketch' | 'photorealistic' | 'cinematic' | 'anime' | 'pixel-art' | 'pop-art' | 'geometric' | 'organic' | 'neon' | 'grunge' | 'clean' | 'custom';
type ImageMood = 'professional' | 'friendly' | 'energetic' | 'calm' | 'playful' | 'serious' | 'luxurious' | 'trustworthy' | 'innovative' | 'warm' | 'cool' | 'bold' | 'subtle' | 'dramatic' | 'whimsical';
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
  imageType?: ImageType;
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
    imageType?: ImageType;
    style?: ImageStyle;
    mood?: ImageMood;
    colorScheme?: ColorSchemePreference;
    background?: string;
    useBrandToolkit?: boolean;
    useKnowledgeBase?: boolean;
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
  imageType?: ImageType;
  projectName: string;
  versions: GeneratedAssetVersion[];
  context: {
    brandToolkit: boolean;
    knowledgeBase: boolean;
    style?: ImageStyle;
    mood?: ImageMood;
    colorScheme?: ColorSchemePreference;
  };
  status: 'draft' | 'generating' | 'completed' | 'archived';
  createdAt: string;
  updatedAt: string;
}

// Image type options with descriptions
const IMAGE_TYPES: { value: ImageType; label: string; description: string; icon: string }[] = [
  { value: 'logo', label: 'Logo', description: 'Brand mark or company logo', icon: '🎯' },
  { value: 'icon', label: 'Icon', description: 'Simple symbolic icon', icon: '⚡' },
  { value: 'illustration', label: 'Illustration', description: 'Artistic illustration', icon: '🎨' },
  { value: 'cartoon', label: 'Cartoon', description: 'Cartoon style artwork', icon: '🎭' },
  { value: 'photo-realistic', label: 'Photo', description: 'Realistic photo-style', icon: '📷' },
  { value: 'banner', label: 'Banner', description: 'Website or social banner', icon: '🖼️' },
  { value: 'social-media', label: 'Social Media', description: 'Social media graphic', icon: '📱' },
  { value: 'character', label: 'Character', description: 'Mascot or character', icon: '🧑‍🎨' },
  { value: 'pattern', label: 'Pattern', description: 'Repeating pattern', icon: '🔲' },
  { value: 'background', label: 'Background', description: 'Background image', icon: '🌄' },
  { value: 'abstract', label: 'Abstract', description: 'Abstract artwork', icon: '🌀' },
  { value: 'other', label: 'Other', description: 'Custom type', icon: '✨' },
];

// Style presets
const STYLE_PRESETS: { value: ImageStyle; label: string; description: string }[] = [
  { value: 'minimalist', label: 'Minimalist', description: 'Clean, simple, lots of white space' },
  { value: 'modern', label: 'Modern', description: 'Contemporary, current trends' },
  { value: 'corporate', label: 'Corporate', description: 'Professional, business-appropriate' },
  { value: 'playful', label: 'Playful', description: 'Fun, vibrant, energetic' },
  { value: 'elegant', label: 'Elegant', description: 'Sophisticated, refined' },
  { value: 'flat-design', label: 'Flat Design', description: 'No gradients, bold colors, 2D' },
  { value: '3d-render', label: '3D Render', description: 'Three-dimensional, realistic' },
  { value: 'hand-drawn', label: 'Hand-Drawn', description: 'Sketchy, organic lines' },
  { value: 'watercolor', label: 'Watercolor', description: 'Soft, flowing colors' },
  { value: 'retro', label: 'Retro', description: 'Nostalgic, vintage feel' },
  { value: 'geometric', label: 'Geometric', description: 'Shapes, mathematical' },
  { value: 'anime', label: 'Anime', description: 'Japanese animation style' },
  { value: 'neon', label: 'Neon', description: 'Glowing, cyberpunk' },
  { value: 'photorealistic', label: 'Photorealistic', description: 'Looks like a real photo' },
  { value: 'custom', label: 'Custom', description: 'Describe your own style' },
];

// Mood options
const MOOD_OPTIONS: { value: ImageMood; label: string }[] = [
  { value: 'professional', label: 'Professional' },
  { value: 'friendly', label: 'Friendly' },
  { value: 'energetic', label: 'Energetic' },
  { value: 'calm', label: 'Calm' },
  { value: 'playful', label: 'Playful' },
  { value: 'serious', label: 'Serious' },
  { value: 'luxurious', label: 'Luxurious' },
  { value: 'trustworthy', label: 'Trustworthy' },
  { value: 'innovative', label: 'Innovative' },
  { value: 'bold', label: 'Bold' },
  { value: 'subtle', label: 'Subtle' },
  { value: 'whimsical', label: 'Whimsical' },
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
  { value: 'muted', label: 'Muted', description: 'Desaturated, soft' },
  { value: 'high-contrast', label: 'High Contrast', description: 'Strong visual impact' },
  { value: 'custom', label: 'Custom', description: 'Specify your own colors' },
];

export default function ImageGenerationPage() {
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
  const [imageType, setImageType] = useState<ImageType>('logo');
  const [subject, setSubject] = useState('');
  const [style, setStyle] = useState<ImageStyle>('modern');
  const [customStyle, setCustomStyle] = useState('');
  const [mood, setMood] = useState<ImageMood>('professional');
  const [colorScheme, setColorScheme] = useState<ColorSchemePreference>('brand-colors');
  const [customColors, setCustomColors] = useState('');
  const [background, setBackground] = useState<'transparent' | 'solid' | 'gradient' | 'scene' | 'abstract'>('transparent');
  const [composition, setComposition] = useState<'centered' | 'rule-of-thirds' | 'symmetrical' | 'dynamic' | 'minimal'>('centered');
  const [includeText, setIncludeText] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [resolution, setResolution] = useState('2k');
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
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`);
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

  // Generate image
  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);

    try {
      const body: Record<string, unknown> = {
        subject,
        imageType,
        style,
        customStyle: style === 'custom' ? customStyle : undefined,
        mood,
        colorScheme,
        customColors: colorScheme === 'custom' ? customColors.split(',').map(c => c.trim()).filter(Boolean) : undefined,
        background,
        composition,
        includeText: includeText || undefined,
        additionalDetails: additionalDetails || undefined,
        negativePrompt: negativePrompt || undefined,
        aspectRatio,
        resolution,
        useBrandToolkit,
        useKnowledgeBase,
      };

      if (activeSession) {
        body.sessionId = activeSession.id;
      } else {
        body.sessionName = sessionName || `${IMAGE_TYPES.find(t => t.value === imageType)?.label || 'Image'} - ${new Date().toLocaleDateString()}`;
      }

      if (forkFromVersionId) {
        body.forkFromVersionId = forkFromVersionId;
      }

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (data.success) {
        // Refresh sessions
        const sessionsRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`);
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
      alert('Failed to generate image');
    } finally {
      setGenerating(false);
    }
  }

  // Submit feedback and fork
  async function handleSubmitFeedback() {
    if (!showFeedbackModal || !activeSession) return;

    try {
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`, {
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
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`);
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
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          versionId,
          isSelected: true,
        }),
      });

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/image`);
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
    setImageType('logo');
    setSubject('');
    setStyle('modern');
    setMood('professional');
    setColorScheme('brand-colors');
    setBackground('transparent');
    setForkFromVersionId(null);
  }

  // Feedback options
  const likeOptions = [
    'Colors', 'Style', 'Composition', 'Simplicity', 'Details', 'Uniqueness', 'Professional', 'Creative', 'Balance', 'Modern'
  ];
  const dislikeOptions = [
    'Too complex', 'Wrong colors', 'Too generic', 'Wrong style', 'Lacks detail', 'Too busy', 'Not on-brand', 'Unclear', 'Outdated'
  ];

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12">
          <div className="animate-spin w-8 h-8 border-2 border-fuchsia-500 border-t-transparent rounded-full mx-auto" />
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
            <span className="text-white">Generate Image</span>
          </div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-fuchsia-500 to-pink-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            Image Generation
          </h1>
          <p className="text-sm text-gray-400 mt-1">Create logos, illustrations, photos, and more with AI</p>
        </div>
        <button onClick={startNewSession} className="btn btn-primary">
          New Image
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
                      activeSession?.id === session.id ? 'bg-fuchsia-500/10 border-l-2 border-fuchsia-500' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{IMAGE_TYPES.find(t => t.value === session.imageType)?.icon || '🖼️'}</span>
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
        </div>

        {/* Main Content */}
        <div className="col-span-9">
          {showNewSession || !activeSession ? (
            /* New Session Form - Multi-step */
            <div className="card">
              <div className="card-header border-b border-gray-800">
                <h3 className="card-title">Create New Image</h3>
                <div className="flex items-center gap-1">
                  {[1, 2, 3].map((step) => (
                    <div key={step} className={`w-8 h-1 rounded ${formStep >= step ? 'bg-fuchsia-500' : 'bg-gray-700'}`} />
                  ))}
                </div>
              </div>

              <form onSubmit={handleGenerate}>
                {/* Step 1: Image Type Selection */}
                {formStep === 1 && (
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-3">What type of image do you want to create?</label>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {IMAGE_TYPES.map((type) => (
                          <button
                            key={type.value}
                            type="button"
                            onClick={() => setImageType(type.value)}
                            className={`p-3 rounded-lg border text-left transition-all ${
                              imageType === type.value
                                ? 'border-fuchsia-500 bg-fuchsia-500/10 ring-1 ring-fuchsia-500'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-2xl mb-1">{type.icon}</div>
                            <div className="text-sm font-medium text-white">{type.label}</div>
                            <div className="text-xs text-gray-500 mt-0.5">{type.description}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Describe what you want *</label>
                      <textarea
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder={imageType === 'logo'
                          ? "e.g., A modern tech company logo with abstract geometric shapes representing connectivity and innovation"
                          : imageType === 'cartoon'
                          ? "e.g., A friendly cartoon mascot character - a smiling robot with big eyes"
                          : "e.g., Describe the main subject and content of your image..."
                        }
                        rows={3}
                        required
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end pt-4 border-t border-gray-800">
                      <button
                        type="button"
                        onClick={() => setFormStep(2)}
                        disabled={!subject.trim()}
                        className="btn btn-primary"
                      >
                        Next: Style & Colors
                      </button>
                    </div>
                  </div>
                )}

                {/* Step 2: Style & Colors */}
                {formStep === 2 && (
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Visual Style</label>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {STYLE_PRESETS.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            onClick={() => setStyle(s.value)}
                            className={`p-2 rounded-lg border text-center transition-all ${
                              style === s.value
                                ? 'border-fuchsia-500 bg-fuchsia-500/10'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-xs font-medium text-white">{s.label}</div>
                          </button>
                        ))}
                      </div>
                      {style === 'custom' && (
                        <input
                          type="text"
                          value={customStyle}
                          onChange={(e) => setCustomStyle(e.target.value)}
                          placeholder="Describe your custom style..."
                          className="mt-2 w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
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
                                ? 'border-fuchsia-500 bg-fuchsia-500/20 text-fuchsia-400'
                                : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">Color Scheme</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {COLOR_SCHEMES.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => setColorScheme(c.value)}
                            className={`p-2 rounded-lg border text-left transition-all ${
                              colorScheme === c.value
                                ? 'border-fuchsia-500 bg-fuchsia-500/10'
                                : 'border-gray-700 bg-gray-800/50 hover:border-gray-600'
                            }`}
                          >
                            <div className="text-xs font-medium text-white">{c.label}</div>
                            <div className="text-[10px] text-gray-500">{c.description}</div>
                          </button>
                        ))}
                      </div>
                      {colorScheme === 'custom' && (
                        <input
                          type="text"
                          value={customColors}
                          onChange={(e) => setCustomColors(e.target.value)}
                          placeholder="Enter hex colors separated by commas (e.g., #FF5733, #33FF57)"
                          className="mt-2 w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                        />
                      )}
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

                {/* Step 3: Additional Details & Generate */}
                {formStep === 3 && (
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Background</label>
                        <select
                          value={background}
                          onChange={(e) => setBackground(e.target.value as typeof background)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-fuchsia-500 focus:outline-none"
                        >
                          <option value="transparent">Transparent</option>
                          <option value="solid">Solid Color</option>
                          <option value="gradient">Gradient</option>
                          <option value="scene">Contextual Scene</option>
                          <option value="abstract">Abstract</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Composition</label>
                        <select
                          value={composition}
                          onChange={(e) => setComposition(e.target.value as typeof composition)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-fuchsia-500 focus:outline-none"
                        >
                          <option value="centered">Centered</option>
                          <option value="rule-of-thirds">Rule of Thirds</option>
                          <option value="symmetrical">Symmetrical</option>
                          <option value="dynamic">Dynamic</option>
                          <option value="minimal">Minimal</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Aspect Ratio</label>
                        <select
                          value={aspectRatio}
                          onChange={(e) => setAspectRatio(e.target.value)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-fuchsia-500 focus:outline-none"
                        >
                          <option value="1:1">1:1 (Square)</option>
                          <option value="16:9">16:9 (Wide)</option>
                          <option value="9:16">9:16 (Tall)</option>
                          <option value="4:3">4:3</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">Resolution</label>
                        <select
                          value={resolution}
                          onChange={(e) => setResolution(e.target.value)}
                          className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-fuchsia-500 focus:outline-none"
                        >
                          <option value="1k">1K</option>
                          <option value="2k">2K (Recommended)</option>
                          <option value="4k">4K</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Include Text (optional)</label>
                      <input
                        type="text"
                        value={includeText}
                        onChange={(e) => setIncludeText(e.target.value)}
                        placeholder="e.g., Company Name, Tagline"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">Additional Details (optional)</label>
                      <textarea
                        value={additionalDetails}
                        onChange={(e) => setAdditionalDetails(e.target.value)}
                        placeholder="Any other specific requirements..."
                        rows={2}
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-1">What to Avoid (optional)</label>
                      <input
                        type="text"
                        value={negativePrompt}
                        onChange={(e) => setNegativePrompt(e.target.value)}
                        placeholder="e.g., text, gradients, complex patterns"
                        className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-6 p-3 bg-gray-800/50 rounded-lg">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useBrandToolkit}
                          onChange={(e) => setUseBrandToolkit(e.target.checked)}
                          className="w-4 h-4 rounded border-gray-600 text-fuchsia-500 focus:ring-fuchsia-500"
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
                          className="w-4 h-4 rounded border-gray-600 text-fuchsia-500 focus:ring-fuchsia-500"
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
                            Generating...
                          </>
                        ) : (
                          <>Generate Image</>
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
                    <span className="text-2xl">{IMAGE_TYPES.find(t => t.value === activeSession.imageType)?.icon || '🖼️'}</span>
                    <div>
                      <h3 className="card-title">{activeSession.name}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {activeSession.versions.length} versions &bull; {activeSession.imageType} &bull; Created {new Date(activeSession.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {forkFromVersionId && (
                    <span className="text-xs text-fuchsia-400 bg-fuchsia-500/10 px-2 py-1 rounded">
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
                      placeholder="Describe what you want to create..."
                      rows={2}
                      required
                      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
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
                        Brand Toolkit
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={useKnowledgeBase}
                          onChange={(e) => setUseKnowledgeBase(e.target.checked)}
                          className="w-3 h-3 rounded"
                        />
                        Knowledge Base
                      </label>
                      <select
                        value={style}
                        onChange={(e) => setStyle(e.target.value as ImageStyle)}
                        className="px-2 py-1 bg-gray-800 border border-gray-700 rounded text-xs text-white"
                      >
                        {STYLE_PRESETS.slice(0, 8).map(s => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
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
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {activeSession.versions.map((version) => (
                  <div
                    key={version.id}
                    className={`relative bg-gray-800/50 rounded-lg border overflow-hidden ${
                      version.isSelected ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-gray-700'
                    }`}
                  >
                    {/* Version badge */}
                    <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                      <span className="px-2 py-0.5 text-xs font-medium bg-gray-900/80 text-white rounded">
                        v{version.version}
                      </span>
                      {version.isSelected && (
                        <span className="px-2 py-0.5 text-xs bg-emerald-500/80 text-white rounded">Selected</span>
                      )}
                      {version.forkedFrom && (
                        <span className="px-2 py-0.5 text-xs bg-fuchsia-500/80 text-white rounded">Forked</span>
                      )}
                    </div>

                    {/* Image */}
                    <div className="aspect-square bg-white flex items-center justify-center p-4">
                      <img
                        src={`/api/projects/${encodeURIComponent(projectName)}/assets/${version.filePath}`}
                        alt={`v${version.version}`}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>

                    {/* Info & Actions */}
                    <div className="p-3 space-y-2">
                      <p className="text-xs text-gray-400 line-clamp-2">{version.prompt}</p>

                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        {version.options.style && <span className="capitalize">{version.options.style}</span>}
                        {version.options.mood && <span>&bull; {version.options.mood}</span>}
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
                    <p>No versions generated yet. Use the form above to create your first image.</p>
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
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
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
    </div>
  );
}
