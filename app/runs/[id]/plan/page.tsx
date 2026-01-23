'use client';

import Link from 'next/link';
import { useRun } from '../_context/run-context';
import { QuestionCard } from '../_components/run-ui';
import { ImplementationPlanReview } from '../../../components/ImplementationPlanReview';

export default function RunPlanPage() {
  const {
    runId,
    run,
    updateItem,
    answerQuestion,
    regeneratePlan,
    finalizePlan,
    generatePrompt,
    isRegenerating,
  } = useRun();

  if (!run) return null;

  const basePath = `/runs/${run.id}`;

  // No plan available yet
  if (!run.plan) {
    return (
      <div className="card">
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-800 flex items-center justify-center">
            <svg className="w-8 h-8 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-gray-300 mb-2">No Implementation Plan</h3>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            The implementation plan will be generated after the analysis phase completes.
            It contains prioritized recommendations for improving the website design and functionality.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Questions Section - shown if there are unanswered questions */}
      {run.plan.questions.filter(q => !q.answer).length > 0 && (
        <div className="card bg-amber-500/10 border-amber-500/30">
          <h2 className="card-title mb-4 text-amber-400">Questions Requiring Your Input</h2>
          <div className="space-y-4">
            {run.plan.questions.filter(q => !q.answer).map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                onAnswer={(answer) => answerQuestion(q.id, answer)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Interactive Implementation Plan Review */}
      <ImplementationPlanReview
        plan={run.plan}
        runId={runId}
        onUpdateItem={updateItem}
        onRegeneratePlan={regeneratePlan}
        onFinalizePlan={finalizePlan}
        onGeneratePrompt={generatePrompt}
        isRegenerating={isRegenerating}
      />
    </div>
  );
}
