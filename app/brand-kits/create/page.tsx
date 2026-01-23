'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { BrandKitColor, BrandKitTypography, ColorRole } from '../../../lib/types/brand-kit';

interface ExtractedElement {
  id: string;
  type: 'color' | 'typography' | 'tone';
  value: BrandKitColor | BrandKitTypography | string;
  confidence: 'high' | 'medium' | 'low';
  source: string;
  accepted: boolean | null;
}

interface SourceFile {
  id: string;
  file: File;
  type: 'document' | 'image' | 'url';
  status: 'pending' | 'processing' | 'done' | 'error';
  elementsFound: number;
}

type Step = 'upload' | 'processing' | 'review' | 'complete';

export default function CreatePage() {
  const router = useRouter();

  // Wizard state
  const [step, setStep] = useState<Step>('upload');
  const [brandKitName, setBrandKitName] = useState('');

  // Sources
  const [sources, setSources] = useState<SourceFile[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [dragActive, setDragActive] = useState(false);

  // Extraction
  const [extracting, setExtracting] = useState(false);
  const [extractedElements, setExtractedElements] = useState<ExtractedElement[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Result
  const [createdKitId, setCreatedKitId] = useState<string | null>(null);

  // File handling
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  }, []);

  const addFiles = (files: File[]) => {
    const validTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/svg+xml',
      'application/postscript', // EPS
    ];

    const newSources: SourceFile[] = files
      .filter(f => validTypes.includes(f.type) || f.name.endsWith('.eps'))
      .map(f => ({
        id: `file-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        file: f,
        type: f.type.startsWith('image/') ? 'image' : 'document',
        status: 'pending' as const,
        elementsFound: 0,
      }));

    setSources(prev => [...prev, ...newSources]);
  };

  const addUrl = () => {
    if (!urlInput.trim()) return;

    try {
      new URL(urlInput); // Validate URL
      const newSource: SourceFile = {
        id: `url-${Date.now()}`,
        file: new File([], urlInput), // Placeholder
        type: 'url',
        status: 'pending',
        elementsFound: 0,
      };
      setSources(prev => [...prev, newSource]);
      setUrlInput('');
    } catch {
      setError('Please enter a valid URL');
    }
  };

  const removeSource = (id: string) => {
    setSources(prev => prev.filter(s => s.id !== id));
  };

  // Mock extraction (in a real app, this would call an API)
  const startExtraction = async () => {
    if (sources.length === 0) {
      setError('Please add at least one source');
      return;
    }

    setStep('processing');
    setExtracting(true);
    setError(null);

    // Simulate extraction with mock data
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Generate mock extracted elements
    const mockColors: ExtractedElement[] = [
      {
        id: 'ext-1',
        type: 'color',
        value: {
          id: 'c1',
          name: 'Primary Blue',
          hex: '#3B82F6',
          role: 'primary' as ColorRole,
          verified: false,
        },
        confidence: 'high',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
      {
        id: 'ext-2',
        type: 'color',
        value: {
          id: 'c2',
          name: 'Dark Gray',
          hex: '#1F2937',
          role: 'text' as ColorRole,
          verified: false,
        },
        confidence: 'high',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
      {
        id: 'ext-3',
        type: 'color',
        value: {
          id: 'c3',
          name: 'Light Background',
          hex: '#F9FAFB',
          role: 'background' as ColorRole,
          verified: false,
        },
        confidence: 'medium',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
      {
        id: 'ext-4',
        type: 'color',
        value: {
          id: 'c4',
          name: 'Accent Orange',
          hex: '#F97316',
          role: 'accent' as ColorRole,
          verified: false,
        },
        confidence: 'low',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
    ];

    const mockTypography: ExtractedElement[] = [
      {
        id: 'ext-5',
        type: 'typography',
        value: {
          id: 't1',
          role: 'h1',
          fontFamily: 'Inter',
          weight: '700',
          size: '48px',
          verified: false,
        },
        confidence: 'high',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
      {
        id: 'ext-6',
        type: 'typography',
        value: {
          id: 't2',
          role: 'body',
          fontFamily: 'Inter',
          weight: '400',
          size: '16px',
          lineHeight: '1.5',
          verified: false,
        },
        confidence: 'medium',
        source: sources[0]?.file.name || 'Source 1',
        accepted: null,
      },
    ];

    setExtractedElements([...mockColors, ...mockTypography]);
    setExtracting(false);
    setStep('review');
  };

  const toggleElementAccepted = (id: string) => {
    setExtractedElements(prev =>
      prev.map(el =>
        el.id === id
          ? { ...el, accepted: el.accepted === true ? false : true }
          : el
      )
    );
  };

  const acceptAll = () => {
    setExtractedElements(prev =>
      prev.map(el => ({ ...el, accepted: true }))
    );
  };

  const acceptHighConfidence = () => {
    setExtractedElements(prev =>
      prev.map(el => ({
        ...el,
        accepted: el.confidence === 'high' || el.confidence === 'medium',
      }))
    );
  };

  const createBrandKit = async () => {
    const acceptedColors = extractedElements
      .filter(el => el.type === 'color' && el.accepted)
      .map(el => el.value as BrandKitColor);

    const acceptedTypography = extractedElements
      .filter(el => el.type === 'typography' && el.accepted)
      .map(el => el.value as BrandKitTypography);

    if (acceptedColors.length === 0) {
      setError('Please accept at least one color');
      return;
    }

    setExtracting(true);

    try {
      const res = await fetch('/api/brand-kits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: brandKitName.trim() || 'Extracted Brand Kit',
          source: 'created',
          colors: acceptedColors,
          typography: acceptedTypography,
          metadata: {
            source: 'created',
            extractionSources: sources.map(s => ({
              type: s.type,
              location: s.file.name,
              filename: s.file.name,
              processedAt: new Date().toISOString(),
              elementsExtracted: s.elementsFound,
            })),
          },
        }),
      });

      const data = await res.json();
      if (data.success) {
        setCreatedKitId(data.data.id);
        setStep('complete');
      } else {
        setError(data.error || 'Failed to create brand kit');
      }
    } catch {
      setError('Failed to create brand kit');
    } finally {
      setExtracting(false);
    }
  };

  const getConfidenceBadge = (confidence: string) => {
    switch (confidence) {
      case 'high':
        return <span className="px-2 py-0.5 bg-green-900/50 text-green-300 rounded text-xs">High</span>;
      case 'medium':
        return <span className="px-2 py-0.5 bg-yellow-900/50 text-yellow-300 rounded text-xs">Medium</span>;
      case 'low':
        return <span className="px-2 py-0.5 bg-red-900/50 text-red-300 rounded text-xs">Low</span>;
      default:
        return null;
    }
  };

  // Render based on step
  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/95 backdrop-blur sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/brand-kits')}
              className="p-2 hover:bg-gray-800 rounded-lg text-gray-400"
            >
              ← Back
            </button>
            <div>
              <h1 className="text-2xl font-bold">Create Brand Kit</h1>
              <p className="text-gray-400 text-sm">
                Extract brand elements from documents and images
              </p>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="flex items-center gap-2 mt-4">
            {(['upload', 'processing', 'review', 'complete'] as const).map((s, i) => (
              <div key={s} className="flex items-center">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    step === s
                      ? 'bg-blue-600 text-white'
                      : (['upload', 'processing', 'review', 'complete'].indexOf(step) > i)
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-700 text-gray-400'
                  }`}
                >
                  {['upload', 'processing', 'review', 'complete'].indexOf(step) > i ? '✓' : i + 1}
                </div>
                {i < 3 && (
                  <div className={`w-12 h-0.5 ${
                    ['upload', 'processing', 'review', 'complete'].indexOf(step) > i
                      ? 'bg-green-600'
                      : 'bg-gray-700'
                  }`} />
                )}
              </div>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        {/* Step 1: Upload */}
        {step === 'upload' && (
          <div className="space-y-6">
            {/* Name Input */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Brand Kit Name
              </label>
              <input
                type="text"
                value={brandKitName}
                onChange={(e) => setBrandKitName(e.target.value)}
                placeholder="e.g., Company Brand Kit"
                className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Drop Zone */}
            <div
              className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
                dragActive ? 'border-blue-500 bg-blue-500/10' : 'border-gray-600 hover:border-gray-500'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <div className="text-5xl mb-4">📄</div>
              <p className="text-lg mb-2">Drag and drop files here</p>
              <p className="text-gray-400 text-sm mb-4">
                PDF, PowerPoint, PNG, JPG, SVG, EPS
              </p>
              <label className="inline-block px-6 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg cursor-pointer">
                Browse Files
                <input
                  type="file"
                  multiple
                  accept=".pdf,.pptx,.png,.jpg,.jpeg,.svg,.eps"
                  onChange={(e) => e.target.files && addFiles(Array.from(e.target.files))}
                  className="hidden"
                />
              </label>
            </div>

            {/* URL Input */}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Or enter a website URL
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  onKeyDown={(e) => e.key === 'Enter' && addUrl()}
                />
                <button
                  onClick={addUrl}
                  className="px-6 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg"
                >
                  Add URL
                </button>
              </div>
            </div>

            {/* Source List */}
            {sources.length > 0 && (
              <div className="bg-gray-800 rounded-xl p-4">
                <h3 className="font-medium mb-3">Sources ({sources.length})</h3>
                <div className="space-y-2">
                  {sources.map((source) => (
                    <div
                      key={source.id}
                      className="flex items-center justify-between p-3 bg-gray-700 rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xl">
                          {source.type === 'url' ? '🌐' : source.type === 'image' ? '🖼️' : '📄'}
                        </span>
                        <span className="truncate max-w-xs">{source.file.name}</span>
                      </div>
                      <button
                        onClick={() => removeSource(source.id)}
                        className="p-1 hover:bg-gray-600 rounded text-gray-400 hover:text-red-400"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200">
                {error}
              </div>
            )}

            <button
              onClick={startExtraction}
              disabled={sources.length === 0}
              className="w-full py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:cursor-not-allowed rounded-xl font-bold text-lg"
            >
              Extract Brand Elements
            </button>
          </div>
        )}

        {/* Step 2: Processing */}
        {step === 'processing' && (
          <div className="text-center py-20">
            <div className="animate-spin rounded-full h-16 w-16 border-b-2 border-blue-500 mx-auto mb-6"></div>
            <h2 className="text-2xl font-bold mb-2">Extracting Brand Elements</h2>
            <p className="text-gray-400">
              Analyzing {sources.length} source{sources.length !== 1 ? 's' : ''}...
            </p>
          </div>
        )}

        {/* Step 3: Review */}
        {step === 'review' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">Review Extracted Elements</h2>
                <p className="text-gray-400 text-sm">
                  {extractedElements.filter(el => el.accepted).length} of {extractedElements.length} accepted
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={acceptHighConfidence}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
                >
                  Accept High/Medium
                </button>
                <button
                  onClick={acceptAll}
                  className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
                >
                  Accept All
                </button>
              </div>
            </div>

            {/* Colors */}
            <div className="bg-gray-800 rounded-xl p-6">
              <h3 className="text-lg font-semibold mb-4">Colors</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {extractedElements
                  .filter(el => el.type === 'color')
                  .map((el) => {
                    const color = el.value as BrandKitColor;
                    return (
                      <button
                        key={el.id}
                        onClick={() => toggleElementAccepted(el.id)}
                        className={`rounded-xl overflow-hidden transition-all ${
                          el.accepted === true
                            ? 'ring-2 ring-green-500'
                            : el.accepted === false
                            ? 'opacity-50'
                            : ''
                        }`}
                      >
                        <div
                          className="h-20"
                          style={{ backgroundColor: color.hex }}
                        />
                        <div className="p-3 bg-gray-700">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-medium">{color.name}</span>
                            {getConfidenceBadge(el.confidence)}
                          </div>
                          <div className="flex items-center justify-between text-sm text-gray-400">
                            <span className="font-mono">{color.hex}</span>
                            <span>{el.accepted === true ? '✓' : el.accepted === false ? '✗' : ''}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Typography */}
            <div className="bg-gray-800 rounded-xl p-6">
              <h3 className="text-lg font-semibold mb-4">Typography</h3>
              <div className="space-y-3">
                {extractedElements
                  .filter(el => el.type === 'typography')
                  .map((el) => {
                    const typo = el.value as BrandKitTypography;
                    return (
                      <button
                        key={el.id}
                        onClick={() => toggleElementAccepted(el.id)}
                        className={`w-full p-4 bg-gray-700 rounded-lg text-left transition-all ${
                          el.accepted === true
                            ? 'ring-2 ring-green-500'
                            : el.accepted === false
                            ? 'opacity-50'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span
                            style={{
                              fontFamily: typo.fontFamily,
                              fontWeight: typo.weight,
                              fontSize: typo.size,
                            }}
                          >
                            {typo.role}: The quick brown fox
                          </span>
                          <div className="flex items-center gap-2">
                            {getConfidenceBadge(el.confidence)}
                            <span>{el.accepted === true ? '✓' : el.accepted === false ? '✗' : ''}</span>
                          </div>
                        </div>
                        <div className="text-sm text-gray-400">
                          {typo.fontFamily} • {typo.weight} • {typo.size}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {error && (
              <div className="p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200">
                {error}
              </div>
            )}

            <div className="flex gap-4">
              <button
                onClick={() => setStep('upload')}
                className="flex-1 py-4 bg-gray-700 hover:bg-gray-600 rounded-xl font-medium"
              >
                Back to Sources
              </button>
              <button
                onClick={createBrandKit}
                disabled={extracting || !extractedElements.some(el => el.accepted)}
                className="flex-1 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 rounded-xl font-bold"
              >
                {extracting ? 'Creating...' : 'Create Brand Kit'}
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Complete */}
        {step === 'complete' && (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🎉</div>
            <h2 className="text-2xl font-bold mb-2">Brand Kit Created!</h2>
            <p className="text-gray-400 mb-8">
              Your brand kit has been created successfully
            </p>
            <div className="flex gap-4 justify-center">
              <button
                onClick={() => {
                  setSources([]);
                  setExtractedElements([]);
                  setStep('upload');
                  setBrandKitName('');
                }}
                className="px-6 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg"
              >
                Create Another
              </button>
              <button
                onClick={() => router.push(`/brand-kits/${createdKitId}`)}
                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
              >
                View Brand Kit
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
