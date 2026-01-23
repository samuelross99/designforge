'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

// =============================================================================
// Types
// =============================================================================

type VideoAudience =
  | 'customers'
  | 'prospects'
  | 'investors'
  | 'employees'
  | 'partners'
  | 'general-public'
  | 'technical-users'
  | 'decision-makers';

type VideoPurpose =
  | 'brand-introduction'
  | 'product-demo'
  | 'feature-highlight'
  | 'customer-testimonial'
  | 'company-culture'
  | 'how-it-works'
  | 'landing-page-hero'
  | 'social-media-ad'
  | 'investor-pitch'
  | 'onboarding'
  | 'case-study'
  | 'event-promo'
  | 'announcement'
  | 'educational'
  | 'behind-the-scenes';

type VideoFormat =
  | 'website-hero'
  | 'youtube'
  | 'tiktok'
  | 'instagram-reels'
  | 'linkedin'
  | 'twitter'
  | 'facebook'
  | 'presentation'
  | 'email-embed';

type VideoStyle =
  | 'motion-graphics'
  | 'kinetic-typography'
  | 'animated-infographic'
  | 'product-showcase'
  | 'character-animation'
  | 'data-visualization'
  | 'minimal-elegant'
  | 'dynamic-transitions'
  | 'storytelling'
  | 'technical-explainer';

interface VideoScene {
  order: number;
  title: string;
  description: string;
  durationSeconds: number;
  visualElements: string[];
  textOverlay?: string;
  animationNotes?: string;
}

interface VideoIdea {
  id: string;
  title: string;
  description: string;
  audience: VideoAudience[];
  purpose: VideoPurpose;
  format: VideoFormat;
  style: VideoStyle;
  durationSeconds: number;
  scenes: VideoScene[];
  keyMessages: string[];
  brandIntegration: {
    useLogo: boolean;
    useColors: boolean;
    useFonts: boolean;
    brandMoments: string[];
  };
  technicalNotes: {
    suggestedComponents: string[];
    animationStyle: string;
    complexity: 'simple' | 'moderate' | 'complex';
    estimatedDevTime: string;
  };
  rationale: string;
  expectedImpact: string;
  priority: number;
}

interface ContextAnalysis {
  companyStrengths: string[];
  uniqueSellingPoints: string[];
  visualOpportunities: string[];
  recommendedTone: string;
}

// =============================================================================
// Constants
// =============================================================================

const AUDIENCE_OPTIONS: { value: VideoAudience; label: string; icon: string }[] = [
  { value: 'customers', label: 'Current Customers', icon: '👥' },
  { value: 'prospects', label: 'Prospects', icon: '🎯' },
  { value: 'investors', label: 'Investors', icon: '💼' },
  { value: 'employees', label: 'Employees', icon: '🏢' },
  { value: 'partners', label: 'Partners', icon: '🤝' },
  { value: 'general-public', label: 'General Public', icon: '🌍' },
  { value: 'technical-users', label: 'Technical Users', icon: '💻' },
  { value: 'decision-makers', label: 'Decision Makers', icon: '📊' },
];

const PURPOSE_OPTIONS: { value: VideoPurpose; label: string; description: string }[] = [
  { value: 'brand-introduction', label: 'Brand Introduction', description: 'Introduce your company and brand story' },
  { value: 'product-demo', label: 'Product Demo', description: 'Showcase product features and capabilities' },
  { value: 'landing-page-hero', label: 'Landing Page Hero', description: 'Eye-catching hero section video' },
  { value: 'how-it-works', label: 'How It Works', description: 'Explain your process or service' },
  { value: 'social-media-ad', label: 'Social Media Ad', description: 'Short-form promotional content' },
  { value: 'investor-pitch', label: 'Investor Pitch', description: 'Compelling pitch for investors' },
  { value: 'customer-testimonial', label: 'Testimonial Style', description: 'Customer success story format' },
  { value: 'case-study', label: 'Case Study', description: 'Detailed project or success story' },
  { value: 'company-culture', label: 'Company Culture', description: 'Showcase your team and values' },
  { value: 'onboarding', label: 'Onboarding', description: 'Welcome and guide new users' },
  { value: 'educational', label: 'Educational', description: 'Teach or explain concepts' },
  { value: 'announcement', label: 'Announcement', description: 'News, updates, or launches' },
];

const FORMAT_OPTIONS: { value: VideoFormat; label: string; aspectRatio: string; maxDuration: string }[] = [
  { value: 'website-hero', label: 'Website Hero', aspectRatio: '16:9', maxDuration: '30-60s' },
  { value: 'youtube', label: 'YouTube', aspectRatio: '16:9', maxDuration: '2-10 min' },
  { value: 'tiktok', label: 'TikTok', aspectRatio: '9:16', maxDuration: '15-60s' },
  { value: 'instagram-reels', label: 'Instagram Reels', aspectRatio: '9:16', maxDuration: '15-90s' },
  { value: 'linkedin', label: 'LinkedIn', aspectRatio: '1:1 or 16:9', maxDuration: '30s-3min' },
  { value: 'presentation', label: 'Presentation', aspectRatio: '16:9', maxDuration: 'Variable' },
];

const STYLE_OPTIONS: { value: VideoStyle; label: string; description: string }[] = [
  { value: 'motion-graphics', label: 'Motion Graphics', description: 'Clean animated shapes and icons' },
  { value: 'kinetic-typography', label: 'Kinetic Typography', description: 'Animated text and words' },
  { value: 'animated-infographic', label: 'Infographic', description: 'Data and information visualization' },
  { value: 'product-showcase', label: 'Product Showcase', description: 'Focus on product/service visuals' },
  { value: 'minimal-elegant', label: 'Minimal & Elegant', description: 'Clean, sophisticated design' },
  { value: 'dynamic-transitions', label: 'Dynamic Transitions', description: 'Bold scene transitions' },
  { value: 'data-visualization', label: 'Data Visualization', description: 'Charts, graphs, metrics' },
  { value: 'storytelling', label: 'Storytelling', description: 'Narrative-driven approach' },
];

// =============================================================================
// Page Component
// =============================================================================

export default function RemotionVideoGeneratorPage() {
  const params = useParams();
  const projectName = params.name as string;

  // State
  const [step, setStep] = useState(1);
  const [isGeneratingIdeas, setIsGeneratingIdeas] = useState(false);
  const [ideas, setIdeas] = useState<VideoIdea[]>([]);
  const [contextAnalysis, setContextAnalysis] = useState<ContextAnalysis | null>(null);
  const [selectedIdea, setSelectedIdea] = useState<VideoIdea | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Form state - Step 1: Context & Requirements
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [userRequirements, setUserRequirements] = useState('');
  const [includeCompanyKB, setIncludeCompanyKB] = useState(true);
  const [includeBrandToolkit, setIncludeBrandToolkit] = useState(true);

  // Form state - Step 2: Target & Purpose
  const [targetAudience, setTargetAudience] = useState<VideoAudience[]>([]);
  const [targetPurposes, setTargetPurposes] = useState<VideoPurpose[]>([]);

  // Form state - Step 3: Format & Style Preferences
  const [preferredFormats, setPreferredFormats] = useState<VideoFormat[]>([]);
  const [preferredStyles, setPreferredStyles] = useState<VideoStyle[]>([]);

  // =============================================================================
  // Handlers
  // =============================================================================

  const handleGenerateIdeas = async () => {
    setIsGeneratingIdeas(true);
    setError(null);

    try {
      const response = await fetch(`/api/projects/${projectName}/generate/remotion/ideas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          websiteUrl: websiteUrl || undefined,
          userRequirements: userRequirements || undefined,
          targetAudience: targetAudience.length > 0 ? targetAudience : undefined,
          targetPurposes: targetPurposes.length > 0 ? targetPurposes : undefined,
          maxIdeas: 5,
          includeCompanyKB,
          includeBrandToolkit,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to generate ideas');
      }

      setIdeas(data.ideas || []);
      setContextAnalysis(data.contextAnalysis || null);
      setStep(4); // Move to results
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate ideas');
    } finally {
      setIsGeneratingIdeas(false);
    }
  };

  const toggleAudience = (audience: VideoAudience) => {
    setTargetAudience(prev =>
      prev.includes(audience)
        ? prev.filter(a => a !== audience)
        : [...prev, audience]
    );
  };

  const togglePurpose = (purpose: VideoPurpose) => {
    setTargetPurposes(prev =>
      prev.includes(purpose)
        ? prev.filter(p => p !== purpose)
        : [...prev, purpose]
    );
  };

  const toggleFormat = (format: VideoFormat) => {
    setPreferredFormats(prev =>
      prev.includes(format)
        ? prev.filter(f => f !== format)
        : [...prev, format]
    );
  };

  const toggleStyle = (style: VideoStyle) => {
    setPreferredStyles(prev =>
      prev.includes(style)
        ? prev.filter(s => s !== style)
        : [...prev, style]
    );
  };

  const handleSelectIdea = (idea: VideoIdea) => {
    setSelectedIdea(idea);
  };

  const handleStartBuilding = () => {
    // This would navigate to the Remotion builder/editor
    // For now, we'll show a modal or alert
    alert(`Starting Remotion build for: ${selectedIdea?.title}\n\nThis will create a new Remotion project with the video structure.`);
  };

  // =============================================================================
  // Render
  // =============================================================================

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link
                href={`/projects/${projectName}`}
                className="text-gray-500 hover:text-gray-700"
              >
                &larr; Back to Project
              </Link>
              <div className="h-6 w-px bg-gray-300" />
              <h1 className="text-xl font-semibold text-gray-900">
                Remotion Video Generator
              </h1>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded">
                AI-Powered
              </span>
              <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded">
                Remotion
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Progress Steps */}
      {step < 4 && (
        <div className="bg-white border-b border-gray-200">
          <div className="max-w-4xl mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              {[
                { num: 1, label: 'Context & Input' },
                { num: 2, label: 'Audience & Purpose' },
                { num: 3, label: 'Generate Ideas' },
              ].map((s, idx) => (
                <div key={s.num} className="flex items-center flex-1">
                  <button
                    onClick={() => step > s.num && setStep(s.num)}
                    disabled={step < s.num}
                    className={`flex items-center gap-2 ${
                      step === s.num
                        ? 'text-purple-600'
                        : step > s.num
                        ? 'text-green-600 cursor-pointer'
                        : 'text-gray-400'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                        step === s.num
                          ? 'bg-purple-100 text-purple-600'
                          : step > s.num
                          ? 'bg-green-100 text-green-600'
                          : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      {step > s.num ? '✓' : s.num}
                    </span>
                    <span className="font-medium">{s.label}</span>
                  </button>
                  {idx < 2 && (
                    <div
                      className={`flex-1 h-0.5 mx-4 ${
                        step > s.num ? 'bg-green-300' : 'bg-gray-200'
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Error Display */}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
            <strong>Error:</strong> {error}
            <button
              onClick={() => setError(null)}
              className="ml-4 text-red-500 hover:text-red-700"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Step 1: Context & Input */}
        {step === 1 && (
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Tell us about your video needs
              </h2>
              <p className="text-gray-600 mb-6">
                We'll use AI to analyze your company context and generate tailored video ideas.
              </p>

              {/* Website URL */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Company Website URL (optional)
                </label>
                <input
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://yourcompany.com"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
                <p className="mt-1 text-sm text-gray-500">
                  We'll analyze your website for context
                </p>
              </div>

              {/* Context Sources */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Context Sources
                </label>
                <div className="space-y-3">
                  <label className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={includeCompanyKB}
                      onChange={(e) => setIncludeCompanyKB(e.target.checked)}
                      className="w-5 h-5 text-purple-600 rounded"
                    />
                    <div>
                      <span className="font-medium text-gray-900">Company Knowledge Base</span>
                      <p className="text-sm text-gray-500">
                        Include company facts, vision, mission, and services
                      </p>
                    </div>
                  </label>
                  <label className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={includeBrandToolkit}
                      onChange={(e) => setIncludeBrandToolkit(e.target.checked)}
                      className="w-5 h-5 text-purple-600 rounded"
                    />
                    <div>
                      <span className="font-medium text-gray-900">Brand Toolkit</span>
                      <p className="text-sm text-gray-500">
                        Include colors, fonts, logos, and brand guidelines
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {/* User Requirements */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Specific Requirements or Goals (optional)
                </label>
                <textarea
                  value={userRequirements}
                  onChange={(e) => setUserRequirements(e.target.value)}
                  rows={4}
                  placeholder="e.g., We're launching a new product next month and need videos for our landing page and social media..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              <button
                onClick={() => setStep(2)}
                className="w-full py-3 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-colors"
              >
                Continue &rarr;
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Audience & Purpose */}
        {step === 2 && (
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Who is this video for?
              </h2>
              <p className="text-gray-600 mb-6">
                Select target audiences and purposes to help us generate relevant ideas.
              </p>

              {/* Target Audience */}
              <div className="mb-8">
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Target Audience (select all that apply)
                </label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {AUDIENCE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => toggleAudience(option.value)}
                      className={`p-3 border rounded-lg text-left transition-colors ${
                        targetAudience.includes(option.value)
                          ? 'border-purple-500 bg-purple-50 text-purple-700'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <span className="text-xl mr-2">{option.icon}</span>
                      <span className="font-medium">{option.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Video Purpose */}
              <div className="mb-8">
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Video Purpose (select all that apply)
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {PURPOSE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => togglePurpose(option.value)}
                      className={`p-4 border rounded-lg text-left transition-colors ${
                        targetPurposes.includes(option.value)
                          ? 'border-purple-500 bg-purple-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <span className="font-medium text-gray-900">{option.label}</span>
                      <p className="text-sm text-gray-500 mt-1">{option.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(1)}
                  className="px-6 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                >
                  &larr; Back
                </button>
                <button
                  onClick={() => setStep(3)}
                  className="flex-1 py-3 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition-colors"
                >
                  Continue &rarr;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Generate */}
        {step === 3 && (
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Ready to Generate Ideas
              </h2>
              <p className="text-gray-600 mb-6">
                Our AI will analyze your company context and generate personalized video ideas.
              </p>

              {/* Summary */}
              <div className="bg-gray-50 rounded-lg p-4 mb-6">
                <h3 className="font-medium text-gray-900 mb-3">Summary</h3>
                <div className="space-y-2 text-sm">
                  {websiteUrl && (
                    <div className="flex items-start gap-2">
                      <span className="text-gray-500">Website:</span>
                      <span className="text-gray-900">{websiteUrl}</span>
                    </div>
                  )}
                  <div className="flex items-start gap-2">
                    <span className="text-gray-500">Context Sources:</span>
                    <span className="text-gray-900">
                      {[
                        includeCompanyKB && 'Company KB',
                        includeBrandToolkit && 'Brand Toolkit',
                      ]
                        .filter(Boolean)
                        .join(', ') || 'None selected'}
                    </span>
                  </div>
                  {targetAudience.length > 0 && (
                    <div className="flex items-start gap-2">
                      <span className="text-gray-500">Target Audience:</span>
                      <span className="text-gray-900">
                        {targetAudience.map(a => AUDIENCE_OPTIONS.find(o => o.value === a)?.label).join(', ')}
                      </span>
                    </div>
                  )}
                  {targetPurposes.length > 0 && (
                    <div className="flex items-start gap-2">
                      <span className="text-gray-500">Purposes:</span>
                      <span className="text-gray-900">
                        {targetPurposes.map(p => PURPOSE_OPTIONS.find(o => o.value === p)?.label).join(', ')}
                      </span>
                    </div>
                  )}
                  {userRequirements && (
                    <div className="flex items-start gap-2">
                      <span className="text-gray-500">Requirements:</span>
                      <span className="text-gray-900">{userRequirements.slice(0, 100)}...</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(2)}
                  className="px-6 py-3 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 transition-colors"
                >
                  &larr; Back
                </button>
                <button
                  onClick={handleGenerateIdeas}
                  disabled={isGeneratingIdeas}
                  className="flex-1 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg font-medium hover:from-purple-700 hover:to-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isGeneratingIdeas ? (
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
                      Analyzing & Generating Ideas...
                    </>
                  ) : (
                    <>
                      Generate Video Ideas with AI
                    </>
                  )}
                </button>
              </div>

              {isGeneratingIdeas && (
                <div className="mt-6 text-center text-sm text-gray-500">
                  <p>This may take 30-60 seconds...</p>
                  <p className="mt-1">Claude is analyzing your company context and crafting personalized video ideas.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 4: Results */}
        {step === 4 && (
          <div className="space-y-6">
            {/* Context Analysis */}
            {contextAnalysis && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">
                  Context Analysis
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-2">Company Strengths</h3>
                    <ul className="space-y-1">
                      {contextAnalysis.companyStrengths.slice(0, 3).map((s, i) => (
                        <li key={i} className="text-sm text-gray-900 flex items-start gap-2">
                          <span className="text-green-500 mt-0.5">+</span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-2">Unique Selling Points</h3>
                    <ul className="space-y-1">
                      {contextAnalysis.uniqueSellingPoints.slice(0, 3).map((s, i) => (
                        <li key={i} className="text-sm text-gray-900 flex items-start gap-2">
                          <span className="text-purple-500 mt-0.5">*</span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-2">Visual Opportunities</h3>
                    <ul className="space-y-1">
                      {contextAnalysis.visualOpportunities.slice(0, 3).map((s, i) => (
                        <li key={i} className="text-sm text-gray-900 flex items-start gap-2">
                          <span className="text-blue-500 mt-0.5">*</span>
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-gray-500 mb-2">Recommended Tone</h3>
                    <p className="text-sm text-gray-900">{contextAnalysis.recommendedTone}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Video Ideas */}
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">
                Video Ideas ({ideas.length})
              </h2>
              <button
                onClick={() => setStep(1)}
                className="text-purple-600 hover:text-purple-700 font-medium"
              >
                Generate New Ideas
              </button>
            </div>

            {ideas.length === 0 ? (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-8 text-center">
                <p className="text-gray-500">No ideas generated yet. Try adjusting your inputs.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {ideas.map((idea) => (
                  <div
                    key={idea.id}
                    className={`bg-white rounded-xl shadow-sm border transition-all cursor-pointer ${
                      selectedIdea?.id === idea.id
                        ? 'border-purple-500 ring-2 ring-purple-200'
                        : 'border-gray-200 hover:border-purple-300'
                    }`}
                    onClick={() => handleSelectIdea(idea)}
                  >
                    <div className="p-6">
                      {/* Header */}
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs font-medium rounded">
                              {idea.style.replace('-', ' ')}
                            </span>
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-medium rounded">
                              {idea.format.replace('-', ' ')}
                            </span>
                          </div>
                          <h3 className="text-lg font-semibold text-gray-900">{idea.title}</h3>
                        </div>
                        <div className="flex items-center gap-1 px-2 py-1 bg-yellow-100 rounded">
                          <span className="text-yellow-600 font-bold">{idea.priority}</span>
                          <span className="text-yellow-600 text-xs">/10</span>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-gray-600 text-sm mb-4">{idea.description}</p>

                      {/* Meta Info */}
                      <div className="flex flex-wrap gap-2 mb-4 text-xs">
                        <span className="px-2 py-1 bg-gray-100 rounded">
                          {idea.durationSeconds}s
                        </span>
                        <span className="px-2 py-1 bg-gray-100 rounded">
                          {idea.scenes.length} scenes
                        </span>
                        <span className={`px-2 py-1 rounded ${
                          idea.technicalNotes.complexity === 'simple'
                            ? 'bg-green-100 text-green-700'
                            : idea.technicalNotes.complexity === 'moderate'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-red-100 text-red-700'
                        }`}>
                          {idea.technicalNotes.complexity}
                        </span>
                        <span className="px-2 py-1 bg-gray-100 rounded">
                          ~{idea.technicalNotes.estimatedDevTime}
                        </span>
                      </div>

                      {/* Key Messages */}
                      <div className="mb-4">
                        <h4 className="text-xs font-medium text-gray-500 mb-2">Key Messages</h4>
                        <div className="flex flex-wrap gap-1">
                          {idea.keyMessages.slice(0, 3).map((msg, i) => (
                            <span
                              key={i}
                              className="px-2 py-1 bg-gray-50 text-gray-700 text-xs rounded"
                            >
                              "{msg}"
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Rationale */}
                      <div className="p-3 bg-green-50 rounded-lg">
                        <h4 className="text-xs font-medium text-green-700 mb-1">Why This Works</h4>
                        <p className="text-xs text-green-800">{idea.rationale}</p>
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {selectedIdea?.id === idea.id && (
                      <div className="border-t border-gray-200 p-6 bg-gray-50">
                        {/* Scenes */}
                        <h4 className="font-medium text-gray-900 mb-3">Scene Breakdown</h4>
                        <div className="space-y-3 mb-6">
                          {idea.scenes.map((scene) => (
                            <div key={scene.order} className="flex gap-3">
                              <div className="w-8 h-8 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center text-sm font-medium flex-shrink-0">
                                {scene.order}
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="font-medium text-gray-900">{scene.title}</span>
                                  <span className="text-xs text-gray-500">({scene.durationSeconds}s)</span>
                                </div>
                                <p className="text-sm text-gray-600">{scene.description}</p>
                                {scene.textOverlay && (
                                  <p className="text-xs text-purple-600 mt-1">"{scene.textOverlay}"</p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Technical Notes */}
                        <h4 className="font-medium text-gray-900 mb-3">Technical Notes</h4>
                        <div className="p-3 bg-white rounded-lg border border-gray-200 mb-6">
                          <p className="text-sm text-gray-600 mb-2">
                            <strong>Animation Style:</strong> {idea.technicalNotes.animationStyle}
                          </p>
                          <p className="text-sm text-gray-600">
                            <strong>Suggested Components:</strong>{' '}
                            {idea.technicalNotes.suggestedComponents.join(', ')}
                          </p>
                        </div>

                        {/* Brand Integration */}
                        <h4 className="font-medium text-gray-900 mb-3">Brand Integration</h4>
                        <div className="flex flex-wrap gap-2 mb-6">
                          {idea.brandIntegration.useLogo && (
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs rounded">Logo</span>
                          )}
                          {idea.brandIntegration.useColors && (
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs rounded">Brand Colors</span>
                          )}
                          {idea.brandIntegration.useFonts && (
                            <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs rounded">Brand Fonts</span>
                          )}
                        </div>

                        {/* Action Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartBuilding();
                          }}
                          className="w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg font-medium hover:from-purple-700 hover:to-indigo-700 transition-colors"
                        >
                          Start Building This Video with Remotion
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
