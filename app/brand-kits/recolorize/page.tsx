'use client';

import { useState, useRef, useCallback } from 'react';
import { TemplateSidebar } from '../../components/brand-kit/TemplateSidebar';
import { ColorSwatch, ColorPaletteBand } from '../../components/brand-kit/ColorSwatch';
import { GenerationSettings, type GenerationSettingsValue } from '../../components/brand-kit/GenerationSettings';

interface ExtractedColor {
  hex: string;
  percentage: number;
}

export default function RecolorizePage() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [extractedColors, setExtractedColors] = useState<ExtractedColor[]>([]);
  const [generatedPalette, setGeneratedPalette] = useState<string[]>([]);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [settings, setSettings] = useState<GenerationSettingsValue>({
    preset: 'default',
    colorBias: null,
    contrastMatrix: null,
    mode: 'transformer',
    temperature: 1.2,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setUploadedImage(result);
      extractColors(result);
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      setUploadedImage(result);
      extractColors(result);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
  };

  /**
   * Extract dominant colors from uploaded image using canvas
   */
  const extractColors = async (imageSrc: string) => {
    setIsExtracting(true);
    setExtractedColors([]);

    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
        img.src = imageSrc;
      });

      const canvas = canvasRef.current;
      if (!canvas) return;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Resize for performance
      const maxSize = 100;
      const scale = Math.min(maxSize / img.width, maxSize / img.height);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const colors = analyzeColors(imageData.data);

      setExtractedColors(colors);
    } catch (error) {
      console.error('Failed to extract colors:', error);
    } finally {
      setIsExtracting(false);
    }
  };

  /**
   * Analyze pixel data and extract dominant colors
   */
  const analyzeColors = (data: Uint8ClampedArray): ExtractedColor[] => {
    const colorMap = new Map<string, number>();
    const totalPixels = data.length / 4;

    // Count colors (quantized to reduce unique colors)
    for (let i = 0; i < data.length; i += 4) {
      const r = Math.round(data[i] / 32) * 32;
      const g = Math.round(data[i + 1] / 32) * 32;
      const b = Math.round(data[i + 2] / 32) * 32;
      const hex = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;

      colorMap.set(hex, (colorMap.get(hex) || 0) + 1);
    }

    // Sort by frequency and take top colors
    const sorted = Array.from(colorMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return sorted.map(([hex, count]) => ({
      hex,
      percentage: Math.round((count / totalPixels) * 100),
    }));
  };

  /**
   * Generate new palette based on extracted colors
   */
  const generatePalette = async () => {
    if (extractedColors.length === 0) return;

    setIsGenerating(true);
    try {
      const lockedColors = extractedColors.slice(0, 2).map(c => c.hex);

      const response = await fetch('/api/brand-kits/inspire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: settings.mode,
          numColors: 6,
          temperature: settings.temperature,
          lockedColors,
          colorBias: settings.colorBias,
        }),
      });

      const data = await response.json();
      if (data.success && data.data.palettes?.[0]) {
        setGeneratedPalette(data.data.palettes[0].colors);
      }
    } catch (error) {
      console.error('Failed to generate palette:', error);
    } finally {
      setIsGenerating(false);
    }
  };

  const clearImage = () => {
    setUploadedImage(null);
    setExtractedColors([]);
    setGeneratedPalette([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const copyPalette = async (colors: string[]) => {
    try {
      await navigator.clipboard.writeText(colors.join(', '));
    } catch {
      console.error('Failed to copy');
    }
  };

  return (
    <div className="flex h-screen bg-gray-950 text-white">
      {/* Sidebar */}
      <TemplateSidebar
        selected="recolor"
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
      />

      {/* Hidden canvas for color extraction */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Recolorize</h1>
            <p className="text-sm text-gray-400">Extract colors from images and generate matching palettes</p>
          </div>
          {uploadedImage && (
            <button
              onClick={clearImage}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-sm"
            >
              Clear
            </button>
          )}
        </header>

        {/* Content */}
        <div className="flex-1 overflow-auto p-6">
          <div className="max-w-5xl mx-auto">
            {!uploadedImage ? (
              /* Upload Zone */
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                className="border-2 border-dashed border-gray-600 rounded-xl p-12 text-center hover:border-blue-500 transition-colors cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div className="w-16 h-16 mx-auto mb-4 text-gray-400">
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                </div>
                <h2 className="text-xl font-semibold mb-2">Drop an image here</h2>
                <p className="text-gray-400 mb-4">or click to browse</p>
                <p className="text-sm text-gray-500">Supports PNG, JPG, GIF, WebP</p>
              </div>
            ) : (
              /* Analysis View */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left: Image and Extracted Colors */}
                <div className="space-y-6">
                  {/* Uploaded Image */}
                  <div className="bg-gray-800 rounded-xl overflow-hidden">
                    <div className="relative">
                      <img
                        src={uploadedImage}
                        alt="Uploaded"
                        className="w-full h-auto max-h-80 object-contain bg-gray-900"
                      />
                      {isExtracting && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <div className="flex items-center gap-3 text-white">
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>Extracting colors...</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Extracted Colors */}
                  {extractedColors.length > 0 && (
                    <div className="bg-gray-800 rounded-xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold">Extracted Colors</h2>
                        <button
                          onClick={() => copyPalette(extractedColors.map(c => c.hex))}
                          className="text-sm text-blue-400 hover:text-blue-300"
                        >
                          Copy all
                        </button>
                      </div>

                      {/* Color Band */}
                      <ColorPaletteBand
                        colors={extractedColors.map(c => c.hex)}
                        height={48}
                        className="mb-4"
                      />

                      {/* Color List */}
                      <div className="grid grid-cols-4 gap-3">
                        {extractedColors.map((color, i) => (
                          <div key={i} className="text-center">
                            <ColorSwatch
                              color={color.hex}
                              size="md"
                              showLock={false}
                              className="mx-auto"
                            />
                            <div className="text-xs text-gray-400 mt-1">{color.hex}</div>
                            <div className="text-xs text-gray-500">{color.percentage}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right: Generation */}
                <div className="space-y-6">
                  {/* Generation Settings */}
                  <div className="bg-gray-800 rounded-xl p-6">
                    <h2 className="text-lg font-semibold mb-4">Generation Settings</h2>
                    <GenerationSettings
                      value={settings}
                      onChange={setSettings}
                      showAdvanced={false}
                    />
                    <button
                      onClick={generatePalette}
                      disabled={isGenerating || extractedColors.length === 0}
                      className="w-full mt-4 px-4 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed rounded-lg text-sm font-medium flex items-center justify-center gap-2"
                    >
                      {isGenerating ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          Generate Matching Palette
                        </>
                      )}
                    </button>
                  </div>

                  {/* Generated Palette */}
                  {generatedPalette.length > 0 && (
                    <div className="bg-gray-800 rounded-xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold">Generated Palette</h2>
                        <button
                          onClick={() => copyPalette(generatedPalette)}
                          className="text-sm text-blue-400 hover:text-blue-300"
                        >
                          Copy all
                        </button>
                      </div>

                      {/* Color Band */}
                      <ColorPaletteBand
                        colors={generatedPalette}
                        height={48}
                        className="mb-4"
                      />

                      {/* Color List */}
                      <div className="grid grid-cols-3 gap-3">
                        {generatedPalette.map((color, i) => (
                          <div key={i} className="text-center">
                            <ColorSwatch
                              color={color}
                              size="md"
                              showLock={false}
                              className="mx-auto"
                            />
                            <div className="text-xs text-gray-400 mt-1">{color}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Comparison */}
                  {extractedColors.length > 0 && generatedPalette.length > 0 && (
                    <div className="bg-gray-800 rounded-xl p-6">
                      <h2 className="text-lg font-semibold mb-4">Comparison</h2>
                      <div className="space-y-3">
                        <div>
                          <div className="text-xs text-gray-400 mb-1">Original</div>
                          <ColorPaletteBand colors={extractedColors.map(c => c.hex)} height={32} />
                        </div>
                        <div>
                          <div className="text-xs text-gray-400 mb-1">Generated</div>
                          <ColorPaletteBand colors={generatedPalette} height={32} />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* How It Works */}
                  <div className="bg-gray-800 rounded-xl p-6">
                    <h2 className="text-lg font-semibold mb-4">How It Works</h2>
                    <ol className="space-y-3 text-sm text-gray-300">
                      <li className="flex gap-3">
                        <span className="w-6 h-6 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
                        <span>Upload an image (logo, photo, or design)</span>
                      </li>
                      <li className="flex gap-3">
                        <span className="w-6 h-6 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
                        <span>Dominant colors are automatically extracted</span>
                      </li>
                      <li className="flex gap-3">
                        <span className="w-6 h-6 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
                        <span>Generate a new palette that complements the original</span>
                      </li>
                      <li className="flex gap-3">
                        <span className="w-6 h-6 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
                        <span>Use generated colors in your brand kit</span>
                      </li>
                    </ol>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
