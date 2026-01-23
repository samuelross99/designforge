'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type {
  CompanyKnowledgeBase,
  KBDocument,
  KBUrl,
  KBSummary,
  KBDocumentType,
} from '../../../../lib/server/types';

// Document type labels
const DOC_TYPE_LABELS: Record<KBDocumentType, string> = {
  'capability-statement': 'Capability Statement',
  'newsletter': 'Newsletter',
  'presentation': 'Presentation',
  'report': 'Report',
  'brochure': 'Brochure',
  'case-study': 'Case Study',
  'whitepaper': 'Whitepaper',
  'other': 'Other',
};

// Status badge colors
const STATUS_COLORS = {
  pending: 'bg-yellow-500/20 text-yellow-400',
  processing: 'bg-blue-500/20 text-blue-400',
  completed: 'bg-green-500/20 text-green-400',
  failed: 'bg-red-500/20 text-red-400',
  generating: 'bg-blue-500/20 text-blue-400',
};

// User edits interface - stores user overrides separately from AI content
interface UserEdits {
  [sectionKey: string]: string | string[] | undefined;
}

export default function CompanyKnowledgeBasePage() {
  const params = useParams();
  const projectName = decodeURIComponent(params.name as string);

  const [kb, setKB] = useState<CompanyKnowledgeBase | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'documents' | 'urls' | 'summary'>('documents');

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [viewerModal, setViewerModal] = useState<{
    type: 'document' | 'url';
    item: KBDocument | KBUrl;
  } | null>(null);

  // User edits state - persists separately from AI content
  const [userEdits, setUserEdits] = useState<UserEdits>({});
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [savingEdits, setSavingEdits] = useState(false);

  // Form state
  const [newDocName, setNewDocName] = useState('');
  const [newDocType, setNewDocType] = useState<KBDocumentType>('other');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [newUrl, setNewUrl] = useState('');
  const [newUrlTitle, setNewUrlTitle] = useState('');
  const [newUrlDescription, setNewUrlDescription] = useState('');

  // Load company KB
  useEffect(() => {
    loadCompanyKB();
    loadUserEdits();
  }, [projectName]);

  async function loadCompanyKB() {
    setLoading(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/company-kb`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          setKB(data.data);
        }
      }
    } catch (error) {
      console.error('Failed to load company KB:', error);
    } finally {
      setLoading(false);
    }
  }

  async function loadUserEdits() {
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/company-kb/edits`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          setUserEdits(data.data);
        }
      }
    } catch (error) {
      console.error('Failed to load user edits:', error);
    }
  }

  async function saveUserEdit(sectionKey: string, value: string | string[]) {
    setSavingEdits(true);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectName)}/company-kb/edits`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [sectionKey]: value }),
      });
      if (res.ok) {
        setUserEdits(prev => ({ ...prev, [sectionKey]: value }));
        setEditingSection(null);
        setEditValue('');
      }
    } catch (error) {
      console.error('Failed to save edit:', error);
    } finally {
      setSavingEdits(false);
    }
  }

  function startEditing(sectionKey: string, currentValue: string | string[] | undefined) {
    setEditingSection(sectionKey);
    if (Array.isArray(currentValue)) {
      setEditValue(currentValue.join('\n'));
    } else {
      setEditValue(currentValue || '');
    }
  }

  function cancelEditing() {
    setEditingSection(null);
    setEditValue('');
  }

  function handleSaveEdit(sectionKey: string, isArray: boolean) {
    if (isArray) {
      const items = editValue.split('\n').map(s => s.trim()).filter(Boolean);
      saveUserEdit(sectionKey, items);
    } else {
      saveUserEdit(sectionKey, editValue);
    }
  }

  // Get effective value: user edit overrides AI-generated
  function getEffectiveValue<T>(sectionKey: string, aiValue: T | undefined): T | undefined {
    if (userEdits[sectionKey] !== undefined) {
      return userEdits[sectionKey] as T;
    }
    return aiValue;
  }

  async function uploadDocument() {
    if (!selectedFile || !newDocName) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('name', newDocName);
    formData.append('type', newDocType);

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/company-kb/documents`,
        { method: 'POST', body: formData }
      );
      if (res.ok) {
        await loadCompanyKB();
        setShowUploadModal(false);
        setSelectedFile(null);
        setNewDocName('');
        setNewDocType('other');
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to upload document');
      }
    } catch (error) {
      console.error('Failed to upload document:', error);
      alert('Failed to upload document');
    } finally {
      setUploading(false);
    }
  }

  async function deleteDocument(docId: string) {
    if (!confirm('Delete this document?')) return;

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/company-kb/documents?id=${docId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        await loadCompanyKB();
      }
    } catch (error) {
      console.error('Failed to delete document:', error);
    }
  }

  async function addUrl() {
    if (!newUrl) return;

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/company-kb/urls`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: newUrl,
            title: newUrlTitle || new URL(newUrl).hostname,
            description: newUrlDescription,
          }),
        }
      );
      if (res.ok) {
        await loadCompanyKB();
        setShowUrlModal(false);
        setNewUrl('');
        setNewUrlTitle('');
        setNewUrlDescription('');
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to add URL');
      }
    } catch (error) {
      console.error('Failed to add URL:', error);
      alert('Invalid URL format');
    }
  }

  async function deleteUrl(urlId: string) {
    if (!confirm('Delete this URL?')) return;

    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/company-kb/urls?id=${urlId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        await loadCompanyKB();
      }
    } catch (error) {
      console.error('Failed to delete URL:', error);
    }
  }

  async function generateKnowledgeBase() {
    const totalSources = (kb?.documents.length || 0) + (kb?.urls.length || 0);
    if (totalSources === 0) {
      alert('Please add at least one document or URL before generating the knowledge base.');
      return;
    }

    if (!confirm('Generate AI Knowledge Base from all documents and URLs? This may take a few minutes.')) return;

    setGenerating(true);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(projectName)}/company-kb/generate`,
        { method: 'POST' }
      );
      if (res.ok) {
        await loadCompanyKB();
        setActiveTab('summary');
      } else {
        const error = await res.json();
        alert(error.error || 'Failed to generate knowledge base');
      }
    } catch (error) {
      console.error('Failed to generate KB:', error);
      alert('Failed to generate knowledge base');
    } finally {
      setGenerating(false);
    }
  }

  // Format file size
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Format date
  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center py-12">
          <div className="animate-spin h-8 w-8 border-2 border-violet-500 border-t-transparent rounded-full mx-auto" />
          <p className="mt-4 text-gray-400">Loading knowledge base...</p>
        </div>
      </div>
    );
  }

  const totalSources = (kb?.documents.length || 0) + (kb?.urls.length || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 text-sm text-gray-400 mb-2">
          <a href="/" className="hover:text-white">Dashboard</a>
          <span>/</span>
          <span>Projects</span>
          <span>/</span>
          <span className="text-white">{projectName}</span>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2">Knowledge Base</h1>
            <p className="text-gray-400">
              Upload company documents and URLs to extract key information for AI analysis
            </p>
          </div>
          <button
            onClick={generateKnowledgeBase}
            disabled={generating || totalSources === 0}
            className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors flex items-center gap-2"
          >
            {generating ? (
              <>
                <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                Generating...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                Generate KB
              </>
            )}
          </button>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700">
          <div className="text-2xl font-bold text-white">{kb?.documents.length || 0}</div>
          <div className="text-sm text-gray-400">Documents</div>
        </div>
        <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700">
          <div className="text-2xl font-bold text-white">{kb?.urls.length || 0}</div>
          <div className="text-sm text-gray-400">URLs</div>
        </div>
        <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700">
          <div className="text-2xl font-bold text-white">
            {kb?.summary?.status === 'completed' ? 'v' + kb.summary.version : '--'}
          </div>
          <div className="text-sm text-gray-400">KB Version</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 mb-6 border-b border-gray-800">
        <button
          onClick={() => setActiveTab('documents')}
          className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'documents'
              ? 'border-violet-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Documents ({kb?.documents.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('urls')}
          className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'urls'
              ? 'border-violet-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          URLs ({kb?.urls.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('summary')}
          className={`pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'summary'
              ? 'border-violet-500 text-white'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          Generated Summary
        </button>
      </div>

      {/* Documents Tab */}
      {activeTab === 'documents' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-gray-400 text-sm">
              Upload capability statements, presentations, newsletters, and other company documents.
            </p>
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              + Upload Document
            </button>
          </div>

          {kb?.documents.length === 0 ? (
            <div className="bg-gray-800/30 rounded-lg border border-dashed border-gray-700 p-12 text-center">
              <svg className="w-12 h-12 mx-auto text-gray-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-gray-400 mb-2">No documents uploaded yet</p>
              <p className="text-gray-500 text-sm">
                Upload PDFs, Word documents, or presentations containing company information
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {kb.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="bg-gray-800/50 rounded-lg p-4 border border-gray-700 flex items-center justify-between hover:border-violet-500/50 transition-colors cursor-pointer group"
                  onClick={() => setViewerModal({ type: 'document', item: doc })}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-gray-700 rounded-lg flex items-center justify-center group-hover:bg-violet-500/20">
                      <svg className="w-5 h-5 text-gray-400 group-hover:text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium text-white group-hover:text-violet-300">{doc.name}</div>
                      <div className="flex items-center gap-3 text-sm text-gray-400">
                        <span className="px-2 py-0.5 bg-gray-700 rounded text-xs">
                          {DOC_TYPE_LABELS[doc.type]}
                        </span>
                        <span>{formatSize(doc.fileSize)}</span>
                        <span>{formatDate(doc.uploadedAt)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 opacity-0 group-hover:opacity-100">Click to view</span>
                    <span className={`px-2 py-1 rounded text-xs ${STATUS_COLORS[doc.processingStatus]}`}>
                      {doc.processingStatus}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteDocument(doc.id); }}
                      className="p-1.5 text-gray-400 hover:text-red-400 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* URLs Tab */}
      {activeTab === 'urls' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-gray-400 text-sm">
              Add website URLs containing company information (About pages, team pages, etc.)
            </p>
            <button
              onClick={() => setShowUrlModal(true)}
              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              + Add URL
            </button>
          </div>

          {kb?.urls.length === 0 ? (
            <div className="bg-gray-800/30 rounded-lg border border-dashed border-gray-700 p-12 text-center">
              <svg className="w-12 h-12 mx-auto text-gray-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              <p className="text-gray-400 mb-2">No URLs added yet</p>
              <p className="text-gray-500 text-sm">
                Add links to company website pages, LinkedIn, or other online profiles
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {kb.urls.map((url) => (
                <div
                  key={url.id}
                  className="bg-gray-800/50 rounded-lg p-4 border border-gray-700 flex items-center justify-between hover:border-violet-500/50 transition-colors cursor-pointer group"
                  onClick={() => setViewerModal({ type: 'url', item: url })}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-gray-700 rounded-lg flex items-center justify-center group-hover:bg-violet-500/20">
                      <svg className="w-5 h-5 text-gray-400 group-hover:text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium text-white group-hover:text-violet-300">{url.title}</div>
                      <div
                        className="text-sm text-violet-400 truncate block max-w-md"
                      >
                        {url.url}
                      </div>
                      {url.description && (
                        <div className="text-sm text-gray-400 mt-1">{url.description}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-gray-500 opacity-0 group-hover:opacity-100">Click to preview</span>
                    <span className={`px-2 py-1 rounded text-xs ${STATUS_COLORS[url.processingStatus]}`}>
                      {url.processingStatus}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteUrl(url.id); }}
                      className="p-1.5 text-gray-400 hover:text-red-400 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Summary Tab */}
      {activeTab === 'summary' && (
        <div>
          {!kb?.summary || kb.summary.status === 'failed' ? (
            <div className="bg-gray-800/30 rounded-lg border border-dashed border-gray-700 p-12 text-center">
              <svg className="w-12 h-12 mx-auto text-gray-600 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
              <p className="text-gray-400 mb-2">
                {kb?.summary?.status === 'failed'
                  ? 'Knowledge base generation failed'
                  : 'No knowledge base generated yet'}
              </p>
              {kb?.summary?.error && (
                <p className="text-red-400 text-sm mb-4">{kb.summary.error}</p>
              )}
              <p className="text-gray-500 text-sm mb-4">
                Add documents and URLs, then click "Generate KB" to create an AI-powered summary
              </p>
              <button
                onClick={generateKnowledgeBase}
                disabled={generating || totalSources === 0}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {generating ? 'Generating...' : 'Generate Knowledge Base'}
              </button>
            </div>
          ) : kb.summary.status === 'generating' ? (
            <div className="bg-gray-800/30 rounded-lg border border-gray-700 p-12 text-center">
              <div className="animate-spin h-12 w-12 border-2 border-violet-500 border-t-transparent rounded-full mx-auto mb-4" />
              <p className="text-white font-medium mb-2">Generating Knowledge Base...</p>
              <p className="text-gray-400 text-sm">
                Analyzing {kb.documents.length} documents and {kb.urls.length} URLs
              </p>
            </div>
          ) : (
            <div>
              {/* Summary Header */}
              <div className="flex justify-between items-center mb-4">
                <div>
                  <span className="text-sm text-gray-400">
                    Version {kb.summary.version} - Generated {formatDate(kb.summary.generatedAt)}
                  </span>
                  <span className="mx-2 text-gray-600">|</span>
                  <span className="text-sm text-gray-400">
                    {kb.summary.sourceDocuments.length} docs, {kb.summary.sourceUrls.length} URLs processed
                  </span>
                </div>
                <button
                  onClick={generateKnowledgeBase}
                  disabled={generating}
                  className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Regenerate
                </button>
              </div>

              {/* Sections Display - Editable with user overrides */}
              <div className="space-y-4">
                <p className="text-xs text-gray-500 mb-2">Hover over any section to edit. Your edits are saved separately and persist even when regenerating.</p>

                <EditableSummarySection
                  title="Vision"
                  sectionKey="vision"
                  content={getEffectiveValue('vision', kb.summary.sections.vision)}
                  isEditing={editingSection === 'vision'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['vision'] !== undefined}
                  onStartEdit={() => startEditing('vision', getEffectiveValue('vision', kb.summary.sections.vision))}
                  onSave={() => handleSaveEdit('vision', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Mission"
                  sectionKey="mission"
                  content={getEffectiveValue('mission', kb.summary.sections.mission)}
                  isEditing={editingSection === 'mission'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['mission'] !== undefined}
                  onStartEdit={() => startEditing('mission', getEffectiveValue('mission', kb.summary.sections.mission))}
                  onSave={() => handleSaveEdit('mission', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Core Values"
                  sectionKey="values"
                  items={getEffectiveValue('values', kb.summary.sections.values)}
                  isEditing={editingSection === 'values'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['values'] !== undefined}
                  onStartEdit={() => startEditing('values', getEffectiveValue('values', kb.summary.sections.values))}
                  onSave={() => handleSaveEdit('values', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Unique Value Proposition"
                  sectionKey="uniqueValueProposition"
                  content={getEffectiveValue('uniqueValueProposition', kb.summary.sections.uniqueValueProposition)}
                  isEditing={editingSection === 'uniqueValueProposition'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['uniqueValueProposition'] !== undefined}
                  onStartEdit={() => startEditing('uniqueValueProposition', getEffectiveValue('uniqueValueProposition', kb.summary.sections.uniqueValueProposition))}
                  onSave={() => handleSaveEdit('uniqueValueProposition', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Services"
                  sectionKey="services"
                  items={getEffectiveValue('services', kb.summary.sections.services)}
                  isEditing={editingSection === 'services'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['services'] !== undefined}
                  onStartEdit={() => startEditing('services', getEffectiveValue('services', kb.summary.sections.services))}
                  onSave={() => handleSaveEdit('services', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Industries"
                  sectionKey="industries"
                  items={getEffectiveValue('industries', kb.summary.sections.industries)}
                  isEditing={editingSection === 'industries'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['industries'] !== undefined}
                  onStartEdit={() => startEditing('industries', getEffectiveValue('industries', kb.summary.sections.industries))}
                  onSave={() => handleSaveEdit('industries', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Experience"
                  sectionKey="experience"
                  content={getEffectiveValue('experience', kb.summary.sections.experience)}
                  isEditing={editingSection === 'experience'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['experience'] !== undefined}
                  onStartEdit={() => startEditing('experience', getEffectiveValue('experience', kb.summary.sections.experience))}
                  onSave={() => handleSaveEdit('experience', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Clients"
                  sectionKey="clients"
                  items={getEffectiveValue('clients', kb.summary.sections.clients)}
                  isEditing={editingSection === 'clients'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['clients'] !== undefined}
                  onStartEdit={() => startEditing('clients', getEffectiveValue('clients', kb.summary.sections.clients))}
                  onSave={() => handleSaveEdit('clients', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Company History"
                  sectionKey="history"
                  content={getEffectiveValue('history', kb.summary.sections.history)}
                  isEditing={editingSection === 'history'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['history'] !== undefined}
                  onStartEdit={() => startEditing('history', getEffectiveValue('history', kb.summary.sections.history))}
                  onSave={() => handleSaveEdit('history', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Communication Tone"
                  sectionKey="tone"
                  content={getEffectiveValue('tone', kb.summary.sections.tone)}
                  isEditing={editingSection === 'tone'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['tone'] !== undefined}
                  onStartEdit={() => startEditing('tone', getEffectiveValue('tone', kb.summary.sections.tone))}
                  onSave={() => handleSaveEdit('tone', false)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Key Vocabulary"
                  sectionKey="vocabulary"
                  items={getEffectiveValue('vocabulary', kb.summary.sections.vocabulary)}
                  isEditing={editingSection === 'vocabulary'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['vocabulary'] !== undefined}
                  onStartEdit={() => startEditing('vocabulary', getEffectiveValue('vocabulary', kb.summary.sections.vocabulary))}
                  onSave={() => handleSaveEdit('vocabulary', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Certifications"
                  sectionKey="certifications"
                  items={getEffectiveValue('certifications', kb.summary.sections.certifications)}
                  isEditing={editingSection === 'certifications'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['certifications'] !== undefined}
                  onStartEdit={() => startEditing('certifications', getEffectiveValue('certifications', kb.summary.sections.certifications))}
                  onSave={() => handleSaveEdit('certifications', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />

                <EditableSummarySection
                  title="Awards"
                  sectionKey="awards"
                  items={getEffectiveValue('awards', kb.summary.sections.awards)}
                  isEditing={editingSection === 'awards'}
                  editValue={editValue}
                  savingEdits={savingEdits}
                  userEdited={userEdits['awards'] !== undefined}
                  onStartEdit={() => startEditing('awards', getEffectiveValue('awards', kb.summary.sections.awards))}
                  onSave={() => handleSaveEdit('awards', true)}
                  onCancel={cancelEditing}
                  onEditValueChange={setEditValue}
                />
              </div>

              {/* Raw Markdown View */}
              {kb.summary.rawMarkdown && (
                <details className="mt-6">
                  <summary className="cursor-pointer text-sm text-gray-400 hover:text-white">
                    View Raw Markdown
                  </summary>
                  <pre className="mt-2 p-4 bg-gray-900 rounded-lg text-sm text-gray-300 overflow-auto max-h-96">
                    {kb.summary.rawMarkdown}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {/* Upload Document Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <h3 className="text-lg font-semibold text-white mb-4">Upload Document</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">Document Name</label>
                <input
                  type="text"
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  placeholder="e.g., 2024 Capability Statement"
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">Document Type</label>
                <select
                  value={newDocType}
                  onChange={(e) => setNewDocType(e.target.value as KBDocumentType)}
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-violet-500"
                >
                  {Object.entries(DOC_TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">File</label>
                <input
                  type="file"
                  accept=".pdf,.docx,.doc,.pptx,.ppt,.txt,.md,.rtf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white focus:outline-none focus:border-violet-500 file:mr-4 file:py-1 file:px-3 file:rounded file:border-0 file:bg-violet-600 file:text-white file:text-sm"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Supported: PDF, Word, PowerPoint, Text, Markdown
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={uploadDocument}
                disabled={uploading || !selectedFile || !newDocName}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                {uploading ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add URL Modal */}
      {showUrlModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-gray-800 rounded-xl p-6 w-full max-w-md border border-gray-700">
            <h3 className="text-lg font-semibold text-white mb-4">Add URL</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">URL *</label>
                <input
                  type="url"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://example.com/about"
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">Title</label>
                <input
                  type="text"
                  value={newUrlTitle}
                  onChange={(e) => setNewUrlTitle(e.target.value)}
                  placeholder="e.g., Company About Page"
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">Description</label>
                <textarea
                  value={newUrlDescription}
                  onChange={(e) => setNewUrlDescription(e.target.value)}
                  placeholder="What information does this page contain?"
                  rows={2}
                  className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500 resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowUrlModal(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={addUrl}
                disabled={!newUrl}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
              >
                Add URL
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Document/URL Viewer Modal */}
      {viewerModal && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div className="bg-gray-900 rounded-xl w-full max-w-6xl h-[90vh] flex flex-col border border-gray-700 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <div className="flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  viewerModal.type === 'document' ? 'bg-blue-500/20' : 'bg-green-500/20'
                }`}>
                  {viewerModal.type === 'document' ? (
                    <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                    </svg>
                  )}
                </div>
                <div>
                  <h3 className="font-medium text-white">
                    {viewerModal.type === 'document'
                      ? (viewerModal.item as KBDocument).name
                      : (viewerModal.item as KBUrl).title}
                  </h3>
                  <p className="text-xs text-gray-400">
                    {viewerModal.type === 'document'
                      ? (viewerModal.item as KBDocument).originalFilename
                      : (viewerModal.item as KBUrl).url}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {viewerModal.type === 'url' && (
                  <a
                    href={(viewerModal.item as KBUrl).url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-sm text-gray-400 hover:text-white transition-colors flex items-center gap-1"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    Open in new tab
                  </a>
                )}
                {viewerModal.type === 'document' && (
                  <a
                    href={`/api/projects/${encodeURIComponent(projectName)}/company-kb/documents/${(viewerModal.item as KBDocument).id}/download`}
                    className="px-3 py-1.5 text-sm text-gray-400 hover:text-white transition-colors flex items-center gap-1"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Download
                  </a>
                )}
                <button
                  onClick={() => setViewerModal(null)}
                  className="p-2 text-gray-400 hover:text-white transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-hidden">
              {viewerModal.type === 'url' ? (
                <iframe
                  src={(viewerModal.item as KBUrl).url}
                  className="w-full h-full border-0"
                  title={(viewerModal.item as KBUrl).title}
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                />
              ) : (
                (() => {
                  const doc = viewerModal.item as KBDocument;
                  const isPdf = doc.mimeType === 'application/pdf' || doc.originalFilename.toLowerCase().endsWith('.pdf');
                  const fileUrl = `/api/projects/${encodeURIComponent(projectName)}/company-kb/documents/${doc.id}/view`;

                  if (isPdf) {
                    return (
                      <iframe
                        src={fileUrl}
                        className="w-full h-full border-0"
                        title={doc.name}
                      />
                    );
                  }

                  // For non-PDF documents, show a preview message with download option
                  return (
                    <div className="flex flex-col items-center justify-center h-full text-center p-8">
                      <div className="w-20 h-20 bg-gray-800 rounded-2xl flex items-center justify-center mb-6">
                        <svg className="w-10 h-10 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <h4 className="text-xl font-medium text-white mb-2">{doc.name}</h4>
                      <p className="text-gray-400 mb-1">{doc.originalFilename}</p>
                      <p className="text-sm text-gray-500 mb-6">
                        {DOC_TYPE_LABELS[doc.type]} - {formatSize(doc.fileSize)}
                      </p>
                      <p className="text-gray-500 text-sm mb-6 max-w-md">
                        This document type cannot be previewed in the browser.
                        Please download the file to view its contents.
                      </p>
                      <a
                        href={`/api/projects/${encodeURIComponent(projectName)}/company-kb/documents/${doc.id}/download`}
                        className="px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                        </svg>
                        Download Document
                      </a>
                    </div>
                  );
                })()
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Editable Summary Section Component
function EditableSummarySection({
  title,
  sectionKey,
  content,
  items,
  isEditing,
  editValue,
  savingEdits,
  userEdited,
  onStartEdit,
  onSave,
  onCancel,
  onEditValueChange,
}: {
  title: string;
  sectionKey: string;
  content?: string;
  items?: string[];
  isEditing: boolean;
  editValue: string;
  savingEdits: boolean;
  userEdited: boolean;
  onStartEdit: () => void;
  onSave: () => void;
  onCancel: () => void;
  onEditValueChange: (value: string) => void;
}) {
  const isArray = items !== undefined;

  return (
    <div className="bg-gray-800/50 rounded-lg p-4 border border-gray-700 group relative">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium text-violet-400">{title}</h3>
          {userEdited && (
            <span className="text-xs px-1.5 py-0.5 bg-amber-500/20 text-amber-400 rounded">edited</span>
          )}
        </div>
        {!isEditing && (
          <button
            onClick={onStartEdit}
            className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-white text-xs flex items-center gap-1 transition-opacity"
          >
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
            </svg>
            Edit
          </button>
        )}
      </div>

      {isEditing ? (
        <div className="space-y-3">
          {isArray ? (
            <textarea
              value={editValue}
              onChange={(e) => onEditValueChange(e.target.value)}
              placeholder="Enter each item on a new line..."
              rows={Math.max(4, (items?.length || 0) + 2)}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500 resize-none text-sm"
            />
          ) : (
            <textarea
              value={editValue}
              onChange={(e) => onEditValueChange(e.target.value)}
              placeholder="Enter content..."
              rows={4}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-violet-500 resize-none text-sm"
            />
          )}
          <div className="flex justify-end gap-2">
            <button
              onClick={onCancel}
              className="px-3 py-1.5 text-gray-400 hover:text-white text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onSave}
              disabled={savingEdits}
              className="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 disabled:bg-gray-600 text-white rounded text-sm transition-colors"
            >
              {savingEdits ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {content && <p className="text-gray-300">{content}</p>}
          {items && items.length > 0 && (
            <ul className="space-y-1">
              {items.map((item, i) => (
                <li key={i} className="text-gray-300 flex items-start gap-2">
                  <span className="text-violet-400 mt-1">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
          {!content && (!items || items.length === 0) && (
            <p className="text-gray-500 italic text-sm">No content - click Edit to add</p>
          )}
        </>
      )}
    </div>
  );
}
