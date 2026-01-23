'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRun } from '../_context/run-context';

export default function RunPromptPage() {
  const { run, generatedPrompt } = useRun();
  const [copying, setCopying] = useState(false);

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  async function copyPrompt() {
    if (!generatedPrompt) return;
    setCopying(true);
    await navigator.clipboard.writeText(generatedPrompt);
    setTimeout(() => setCopying(false), 2000);
  }

  // No prompt generated yet
  if (!generatedPrompt) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">No Prompt Generated</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            The implementation prompt will appear here after you approve the plan.
            Review and approve items in the Plan tab, then click "Generate Prompt" to create
            a ready-to-use prompt for Claude Code.
          </p>
          {run.plan && (
            <Link
              href={`${basePath}/plan`}
              className="mt-4 btn btn-primary text-sm inline-block"
            >
              Go to Plan
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2 className="card-title">Generated Prompt</h2>
        <button
          onClick={copyPrompt}
          className="btn btn-primary"
        >
          {copying ? 'Copied!' : 'Copy to Clipboard'}
        </button>
      </div>
      <div className="bg-gray-800 rounded-lg p-4 overflow-auto max-h-[600px]">
        <pre className="text-sm text-gray-300 whitespace-pre-wrap font-mono">
          {generatedPrompt}
        </pre>
      </div>
      <div className="mt-4 p-4 bg-violet-500/10 rounded-lg border border-violet-500/30">
        <p className="text-sm text-violet-300">
          <strong>Next step:</strong> Copy this prompt and paste it into
          Claude Code to implement the approved design improvements.
        </p>
      </div>
    </div>
  );
}
