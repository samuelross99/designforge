'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

interface ImportResult {
  id: string;
  name: string;
  colorsImported: number;
  typographyImported: number;
  format: string;
}

export default function ImportPage() {
  const router = useRouter();

  // State
  const [file, setFile] = useState<File | null>(null);
  const [customName, setCustomName] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragActive, setDragActive] = useState(false);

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

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (isValidFile(droppedFile)) {
        setFile(droppedFile);
        setError(null);
      } else {
        setError('Please upload a .json or .yaml file');
      }
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (isValidFile(selectedFile)) {
        setFile(selectedFile);
        setError(null);
      } else {
        setError('Please upload a .json or .yaml file');
      }
    }
  };

  const isValidFile = (f: File) => {
    const validExtensions = ['.json', '.yaml', '.yml'];
    return validExtensions.some(ext => f.name.toLowerCase().endsWith(ext));
  };

  const importFile = async () => {
    if (!file) return;

    setImporting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      if (customName.trim()) {
        formData.append('name', customName.trim());
      }

      const res = await fetch('/api/brand-kits/import', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (data.success) {
        setResult({
          id: data.data.id,
          name: data.data.name,
          colorsImported: data.summary.colorsImported,
          typographyImported: data.summary.typographyImported,
          format: data.summary.format,
        });
      } else {
        setError(data.error || 'Failed to import file');
      }
    } catch (err) {
      setError('Failed to import file');
    } finally {
      setImporting(false);
    }
  };

  const formatLabels: Record<string, { name: string; description: string }> = {
    json: { name: 'JSON', description: 'DesignForge native format' },
    yaml: { name: 'YAML', description: 'Human-readable configuration' },
    'figma-tokens': { name: 'Figma Tokens', description: 'Design tokens from Figma' },
    tailwind: { name: 'Tailwind Config', description: 'Tailwind CSS configuration' },
  };

  // Success state
  if (result) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-gray-800 rounded-xl p-8 text-center">
          <div className="text-6xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold mb-2">Import Successful!</h1>
          <p className="text-gray-400 mb-6">
            "{result.name}" has been created
          </p>

          <div className="bg-gray-700 rounded-lg p-4 mb-6 text-left">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-400">Format detected:</span>
              <span>{formatLabels[result.format]?.name || result.format}</span>
            </div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-400">Colors imported:</span>
              <span>{result.colorsImported}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-400">Typography imported:</span>
              <span>{result.typographyImported}</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {
                setFile(null);
                setResult(null);
                setCustomName('');
              }}
              className="flex-1 px-4 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg"
            >
              Import Another
            </button>
            <button
              onClick={() => router.push(`/brand-kits/${result.id}`)}
              className="flex-1 px-4 py-3 bg-blue-600 hover:bg-blue-700 rounded-lg font-medium"
            >
              View Brand Kit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/95 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push('/brand-kits')}
              className="p-2 hover:bg-gray-800 rounded-lg text-gray-400"
            >
              ← Back
            </button>
            <div>
              <h1 className="text-2xl font-bold">Import Brand Kit</h1>
              <p className="text-gray-400 text-sm">
                Import from JSON, YAML, Figma Tokens, or Tailwind config
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8">
        {/* Supported Formats */}
        <div className="bg-gray-800 rounded-xl p-6 mb-6">
          <h2 className="text-lg font-semibold mb-4">Supported Formats</h2>
          <div className="grid grid-cols-2 gap-4">
            {Object.entries(formatLabels).map(([key, value]) => (
              <div key={key} className="flex items-start gap-3 p-3 bg-gray-700/50 rounded-lg">
                <span className="text-2xl">
                  {key === 'json' ? '📄' : key === 'yaml' ? '📝' : key === 'figma-tokens' ? '🎨' : '🌬️'}
                </span>
                <div>
                  <div className="font-medium">{value.name}</div>
                  <div className="text-sm text-gray-400">{value.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Drop Zone */}
        <div
          className={`border-2 border-dashed rounded-xl p-12 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-500/10'
              : file
              ? 'border-green-500 bg-green-500/10'
              : 'border-gray-600 hover:border-gray-500'
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          {file ? (
            <div>
              <div className="text-5xl mb-4">📁</div>
              <p className="text-lg font-medium mb-1">{file.name}</p>
              <p className="text-sm text-gray-400 mb-4">
                {(file.size / 1024).toFixed(1)} KB
              </p>
              <button
                onClick={() => setFile(null)}
                className="text-red-400 hover:text-red-300 text-sm"
              >
                Remove file
              </button>
            </div>
          ) : (
            <div>
              <div className="text-5xl mb-4">📂</div>
              <p className="text-lg mb-2">
                Drag and drop your file here
              </p>
              <p className="text-gray-400 mb-4">or</p>
              <label className="inline-block px-6 py-3 bg-gray-700 hover:bg-gray-600 rounded-lg cursor-pointer">
                Browse Files
                <input
                  type="file"
                  accept=".json,.yaml,.yml"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Custom Name */}
        {file && (
          <div className="mt-6">
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Brand Kit Name (optional)
            </label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Leave blank to use name from file"
              className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="mt-6 p-4 bg-red-900/50 border border-red-700 rounded-lg text-red-200">
            {error}
          </div>
        )}

        {/* Import Button */}
        {file && (
          <button
            onClick={importFile}
            disabled={importing}
            className="w-full mt-6 py-4 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded-xl font-bold text-lg"
          >
            {importing ? 'Importing...' : 'Import Brand Kit'}
          </button>
        )}

        {/* Example Format */}
        <div className="mt-8 bg-gray-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold mb-4">Example JSON Format</h2>
          <pre className="bg-gray-900 rounded-lg p-4 text-sm overflow-x-auto text-gray-300">
{`{
  "name": "My Brand",
  "colors": [
    {
      "name": "Primary Blue",
      "hex": "#3B82F6",
      "role": "primary",
      "usage": "Main CTAs"
    }
  ],
  "typography": [
    {
      "role": "h1",
      "fontFamily": "Inter",
      "weight": "700",
      "size": "48px"
    }
  ],
  "tone": ["professional", "friendly"],
  "constraints": ["Never use red for CTAs"],
  "preferences": ["Prefer rounded corners"]
}`}
          </pre>
        </div>
      </main>
    </div>
  );
}
