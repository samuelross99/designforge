'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

// Types
interface GenerationFeedback {
  liked: string[];
  disliked: string[];
  notes?: string;
  rating: number;
}

interface GeneratedAssetVersion {
  id: string;
  version: number;
  type: 'logo' | 'video';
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
    numberOfImages?: number;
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
  type: 'logo' | 'video';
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

export default function LogoGenerationPage() {
  const params = useParams();
  const projectName = decodeURIComponent(params.name as string);

  const [sessions, setSessions] = useState<GenerationSession[]>([]);
  const [activeSession, setActiveSession] = useState<GenerationSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [showNewSession, setShowNewSession] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState<GeneratedAssetVersion | null>(null);

  // Form state
  const [sessionName, setSessionName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [negativePrompt, setNegativePrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [resolution, setResolution] = useState('2k');
  const [useBrandToolkit, setUseBrandToolkit] = useState(true);
  const [useKnowledgeBase, setUseKnowledgeBase] = useState(true);
  const [styleInstructions, setStyleInstructions] = useState('');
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
        const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`);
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

  // Generate logo
  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);

    try {
      const body: Record<string, unknown> = {
        prompt,
        negativePrompt: negativePrompt || undefined,
        aspectRatio,
        resolution,
        useBrandToolkit,
        useKnowledgeBase,
        styleInstructions: styleInstructions || undefined,
      };

      if (activeSession) {
        body.sessionId = activeSession.id;
      } else {
        body.sessionName = sessionName || `Logo Session ${new Date().toLocaleDateString()}`;
      }

      if (forkFromVersionId) {
        body.forkFromVersionId = forkFromVersionId;
      }

      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (data.success) {
        // Refresh sessions
        const sessionsRes = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`);
        const sessionsData = await sessionsRes.json();
        if (sessionsData.success) {
          setSessions(sessionsData.data.sessions);
          // Update active session
          const updated = sessionsData.data.sessions.find((s: GenerationSession) => s.id === data.data.session.id);
          if (updated) {
            setActiveSession(updated);
          }
        }
        setShowNewSession(false);
        setForkFromVersionId(null);
      } else {
        alert(data.error || 'Generation failed');
      }
    } catch (err) {
      console.error('Generation error:', err);
      alert('Failed to generate logo');
    } finally {
      setGenerating(false);
    }
  }

  // Submit feedback and fork
  async function handleSubmitFeedback() {
    if (!showFeedbackModal || !activeSession) return;

    try {
      // Save feedback
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`, {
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

      // Set up for forking
      setForkFromVersionId(showFeedbackModal.id);
      setShowFeedbackModal(null);

      // Reset feedback form
      setFeedbackLiked([]);
      setFeedbackDisliked([]);
      setFeedbackNotes('');
      setFeedbackRating(3);

      // Refresh
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`);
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
      await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          versionId,
          isSelected: true,
        }),
      });

      // Refresh
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/generate/logo`);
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

  // Feedback options
  const likeOptions = [
    'Colors', 'Typography', 'Shape', 'Style', 'Simplicity', 'Uniqueness', 'Professional', 'Modern', 'Balance'
  ];
  const dislikeOptions = [
    'Too complex', 'Wrong colors', 'Too generic', 'Unclear', 'Old-fashioned', 'Too busy', 'Wrong style', 'Lacks impact'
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
            <span className="text-white">Generate Logo</span>
          </div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-fuchsia-500 to-pink-500 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            Logo Generation
          </h1>
        </div>
        <button
          onClick={() => {
            setActiveSession(null);
            setShowNewSession(true);
            setSessionName('');
            setPrompt('');
          }}
          className="btn btn-primary"
        >
          New Session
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
            <div className="divide-y divide-gray-800">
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
                    <div className="text-sm font-medium text-white truncate">{session.name}</div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-gray-500">{session.versions.length} versions</span>
                      <span className={`px-1.5 py-0.5 text-[10px] rounded ${
                        session.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                        session.status === 'generating' ? 'bg-blue-500/20 text-blue-400' :
                        'bg-gray-500/20 text-gray-400'
                      }`}>
                        {session.status}
                      </span>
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
            /* New Session Form */
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Create New Logo</h3>
              </div>
              <form onSubmit={handleGenerate} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Session Name</label>
                  <input
                    type="text"
                    value={sessionName}
                    onChange={(e) => setSessionName(e.target.value)}
                    placeholder="e.g., Primary Logo Exploration"
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Logo Description / Prompt *</label>
                  <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe the logo you want to generate..."
                    rows={3}
                    required
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">Negative Prompt (what to avoid)</label>
                  <input
                    type="text"
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    placeholder="e.g., text, gradients, 3D effects"
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                  />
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
                  <label className="block text-sm font-medium text-gray-300 mb-1">Style Instructions</label>
                  <textarea
                    value={styleInstructions}
                    onChange={(e) => setStyleInstructions(e.target.value)}
                    placeholder="Additional style guidance..."
                    rows={2}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useBrandToolkit}
                      onChange={(e) => setUseBrandToolkit(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-600 text-fuchsia-500 focus:ring-fuchsia-500"
                    />
                    <span className="text-sm text-gray-300">Use Brand Toolkit</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useKnowledgeBase}
                      onChange={(e) => setUseKnowledgeBase(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-600 text-fuchsia-500 focus:ring-fuchsia-500"
                    />
                    <span className="text-sm text-gray-300">Use Knowledge Base</span>
                  </label>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-gray-800">
                  {sessions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewSession(false);
                        if (sessions.length > 0) setActiveSession(sessions[0]);
                      }}
                      className="btn btn-secondary"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={generating || !prompt}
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
                      <>Generate Logo</>
                    )}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* Session View */
            <div className="space-y-6">
              {/* Session Header */}
              <div className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">{activeSession.name}</h3>
                    <p className="text-xs text-gray-500 mt-1">
                      {activeSession.versions.length} versions &bull; Created {new Date(activeSession.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {forkFromVersionId && (
                      <span className="text-xs text-fuchsia-400 bg-fuchsia-500/10 px-2 py-1 rounded">
                        Forking from v{activeSession.versions.find(v => v.id === forkFromVersionId)?.version}
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Generate Form */}
                <form onSubmit={handleGenerate} className="space-y-3">
                  <div>
                    <textarea
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Describe the logo variation you want..."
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
                    </div>
                    <button
                      type="submit"
                      disabled={generating || !prompt}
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
                        alt={`Logo v${version.version}`}
                        className="max-w-full max-h-full object-contain"
                      />
                    </div>

                    {/* Info & Actions */}
                    <div className="p-3 space-y-2">
                      <p className="text-xs text-gray-400 line-clamp-2">{version.prompt}</p>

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
                          {version.feedback ? 'Edit Feedback' : 'Add Feedback'}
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
                    <p>No versions generated yet. Use the form above to create your first logo.</p>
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
              <p className="text-sm text-gray-400 mt-1">Your feedback will inform the next iteration</p>
            </div>

            <div className="p-4 space-y-4">
              {/* Rating */}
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

              {/* What I liked */}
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

              {/* What needs improvement */}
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

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Additional Notes</label>
                <textarea
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="Any other feedback..."
                  rows={2}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-fuchsia-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-gray-800 flex justify-end gap-3">
              <button
                onClick={() => setShowFeedbackModal(null)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitFeedback}
                className="btn btn-primary"
              >
                Save & Fork
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
