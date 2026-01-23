/**
 * Prompt Generator for DesignForge Dashboard
 *
 * Generates Claude Code prompts from finalized implementation plans.
 * Creates structured, actionable prompts with context and constraints.
 *
 * @module designforge/lib/server/prompt-generator
 */

import type {
  ImplementationPlan,
  PlanItem,
  GeneratedPrompt,
  PromptContext,
  PromptSection,
  PromptItem,
  PlanCategory,
  UserQuestion,
} from './types';

/**
 * Generate a Claude Code prompt from an implementation plan.
 */
export function generatePrompt(plan: ImplementationPlan): GeneratedPrompt {
  const acceptedItems = plan.items.filter(
    (i) => i.status === 'accepted' || i.status === 'modified'
  );

  if (acceptedItems.length === 0) {
    throw new Error('No accepted items in plan. Accept at least one item to generate a prompt.');
  }

  const context = buildContext(plan, acceptedItems);
  const sections = buildSections(acceptedItems);
  const constraints = buildConstraints(plan);
  const userDecisions = extractUserDecisions(plan);

  const fullMarkdown = renderMarkdown(
    context,
    sections,
    userDecisions,
    constraints
  );

  const tokenEstimate = estimateTokens(fullMarkdown);

  return {
    id: `prompt-${plan.id}-${Date.now()}`,
    planId: plan.id,
    createdAt: new Date().toISOString(),
    version: 1,
    title: `Design Implementation: ${acceptedItems.length} improvements`,
    summary: buildSummary(acceptedItems),
    context,
    sections,
    constraints,
    outputFormat: buildOutputFormat(acceptedItems),
    tokenEstimate,
    fullMarkdown,
  };
}

/**
 * Build prompt context from plan.
 */
function buildContext(
  plan: ImplementationPlan,
  acceptedItems: PlanItem[]
): PromptContext {
  const pages = new Set<string>();
  for (const item of acceptedItems) {
    if (item.pageUrl) {
      pages.add(item.pageUrl);
    }
  }

  // Extract site URL from first page
  let siteUrl = '';
  const firstPage = acceptedItems.find((i) => i.pageUrl);
  if (firstPage?.pageUrl) {
    try {
      const url = new URL(firstPage.pageUrl);
      siteUrl = url.origin;
    } catch {
      siteUrl = firstPage.pageUrl;
    }
  }

  return {
    siteName: extractSiteName(siteUrl),
    siteUrl,
    analyzedPages: Array.from(pages),
    reviewDate: plan.createdAt,
    totalIssuesFound: plan.summary.totalItems,
    acceptedImprovements: acceptedItems.length,
  };
}

/**
 * Build prompt sections grouped by category.
 */
function buildSections(acceptedItems: PlanItem[]): PromptSection[] {
  const byCategory = new Map<PlanCategory, PlanItem[]>();

  for (const item of acceptedItems) {
    const existing = byCategory.get(item.category) || [];
    existing.push(item);
    byCategory.set(item.category, existing);
  }

  // Sort items by priority within each category
  const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };

  const sections: PromptSection[] = [];

  // Process categories in a specific order
  const categoryOrder: PlanCategory[] = [
    'accessibility',
    'visual',
    'responsive',
    'copy',
    'performance',
    'seo',
  ];

  for (const category of categoryOrder) {
    const items = byCategory.get(category);
    if (!items || items.length === 0) continue;

    // Sort by priority
    items.sort(
      (a, b) =>
        (priorityOrder[a.priority] || 3) - (priorityOrder[b.priority] || 3)
    );

    sections.push({
      title: categoryToTitle(category),
      category,
      items: items.map((item) => planItemToPromptItem(item)),
    });
  }

  return sections;
}

/**
 * Convert a plan item to a prompt item.
 */
function planItemToPromptItem(item: PlanItem): PromptItem {
  const promptItem: PromptItem = {
    title: item.title,
    priority: item.priority,
    description: item.description,
    suggestedFix:
      item.modifiedFix || item.suggestedFix.description,
  };

  // Add current state if available
  if (item.suggestedFix.beforeAfter) {
    promptItem.currentState = item.suggestedFix.beforeAfter.before;
  } else if (item.suggestedFix.codeSnippet) {
    promptItem.currentState = item.suggestedFix.codeSnippet;
  }

  // Add files if available
  if (item.suggestedFix.files && item.suggestedFix.files.length > 0) {
    promptItem.files = item.suggestedFix.files.map((f) => f.path);
  }

  // Add user note if provided
  if (item.userNote) {
    promptItem.userNote = item.userNote;
  }

  return promptItem;
}

/**
 * Build constraints from rejected items and user feedback.
 */
function buildConstraints(plan: ImplementationPlan): string[] {
  const constraints: string[] = [];

  // Add constraints from feedback
  if (plan.feedback?.constraints) {
    constraints.push(...plan.feedback.constraints);
  }

  // Add constraints from excluded patterns
  if (plan.feedback?.excludedPatterns) {
    for (const pattern of plan.feedback.excludedPatterns) {
      constraints.push(`Do not modify: ${pattern}`);
    }
  }

  // Add constraints from rejected items
  const rejectedItems = plan.items.filter((i) => i.status === 'rejected');
  if (rejectedItems.length > 0) {
    const rejectedDescriptions = rejectedItems
      .filter((i) => i.rejectionReason)
      .map((i) => `- ${i.title}: ${i.rejectionReason}`)
      .slice(0, 5); // Limit to 5 for brevity

    if (rejectedDescriptions.length > 0) {
      constraints.push(
        `The following changes were explicitly rejected:\n${rejectedDescriptions.join('\n')}`
      );
    }
  }

  // Add standard constraints
  constraints.push(
    'Preserve existing functionality - do not break working features',
    'Maintain consistent code style with the existing codebase',
    'Test changes thoroughly before committing'
  );

  return constraints;
}

/**
 * Extract user decisions from questions and item modifications.
 */
function extractUserDecisions(plan: ImplementationPlan): string[] {
  const decisions: string[] = [];

  // Add answers to questions
  for (const question of plan.questions) {
    if (question.answer) {
      const answerText = Array.isArray(question.answer)
        ? question.answer.join(', ')
        : question.answer;
      decisions.push(`${question.question} → ${answerText}`);
    }
  }

  // Add modified items
  const modifiedItems = plan.items.filter((i) => i.status === 'modified');
  for (const item of modifiedItems) {
    if (item.userNote) {
      decisions.push(`Modified "${item.title}": ${item.userNote}`);
    }
  }

  // Add preferences from feedback
  if (plan.feedback?.preferences) {
    decisions.push(...plan.feedback.preferences);
  }

  return decisions;
}

/**
 * Build output format instructions.
 */
function buildOutputFormat(acceptedItems: PlanItem[]): string {
  const hasCode = acceptedItems.some((i) => i.suggestedFix.type === 'code');
  const hasCopy = acceptedItems.some((i) => i.suggestedFix.type === 'content');

  const parts: string[] = [];

  if (hasCode) {
    parts.push(
      'For code changes: Edit the files directly using the Edit tool. Show the changes made.'
    );
  }

  if (hasCopy) {
    parts.push(
      'For content changes: Update the text in the relevant files. Preserve formatting and structure.'
    );
  }

  parts.push(
    'After completing all changes:',
    '1. Run `npm run typecheck` to verify no TypeScript errors',
    '2. Run `npm run build` to verify the build succeeds',
    '3. Summarize all changes made'
  );

  return parts.join('\n');
}

/**
 * Build a summary of accepted items.
 */
function buildSummary(acceptedItems: PlanItem[]): string {
  const byCategory = new Map<string, number>();
  for (const item of acceptedItems) {
    const count = byCategory.get(item.category) || 0;
    byCategory.set(item.category, count + 1);
  }

  const parts = Array.from(byCategory.entries())
    .map(([cat, count]) => `${count} ${categoryToTitle(cat).toLowerCase()}`)
    .join(', ');

  return `Implement ${acceptedItems.length} design improvements: ${parts}`;
}

/**
 * Render the full prompt as markdown.
 */
function renderMarkdown(
  context: PromptContext,
  sections: PromptSection[],
  userDecisions: string[],
  constraints: string[]
): string {
  const lines: string[] = [];

  // Header
  lines.push('# Design Implementation Request');
  lines.push('');
  lines.push(
    `Based on DesignForge analysis of **${context.siteName}**, implement the following approved design improvements.`
  );
  lines.push('');

  // Context
  lines.push('## Context');
  lines.push('');
  lines.push(`- **Site**: ${context.siteUrl}`);
  lines.push(`- **Review Date**: ${formatDate(context.reviewDate)}`);
  lines.push(`- **Pages Analyzed**: ${context.analyzedPages.length}`);
  lines.push(`- **Total Issues Found**: ${context.totalIssuesFound}`);
  lines.push(`- **Accepted Improvements**: ${context.acceptedImprovements}`);
  lines.push('');

  // Sections
  lines.push(`## Accepted Improvements (${context.acceptedImprovements} items)`);
  lines.push('');

  for (const section of sections) {
    lines.push(`### ${section.title}`);
    lines.push('');

    for (let i = 0; i < section.items.length; i++) {
      const item = section.items[i];
      lines.push(`**${i + 1}. ${item.title}** (${item.priority} priority)`);
      lines.push('');
      lines.push(item.description);
      lines.push('');

      if (item.currentState) {
        lines.push('**Current:**');
        lines.push('```');
        lines.push(item.currentState);
        lines.push('```');
        lines.push('');
      }

      lines.push('**Suggested fix:**');
      lines.push(item.suggestedFix);
      lines.push('');

      if (item.files && item.files.length > 0) {
        lines.push(`**Files:** ${item.files.join(', ')}`);
        lines.push('');
      }

      if (item.userNote) {
        lines.push(`> **User note:** ${item.userNote}`);
        lines.push('');
      }
    }
  }

  // User Decisions
  if (userDecisions.length > 0) {
    lines.push('## User Decisions');
    lines.push('');
    lines.push('The following decisions were made during plan review:');
    lines.push('');
    for (const decision of userDecisions) {
      lines.push(`- ${decision}`);
    }
    lines.push('');
  }

  // Constraints
  lines.push('## Constraints');
  lines.push('');
  for (const constraint of constraints) {
    lines.push(`- ${constraint}`);
  }
  lines.push('');

  // Footer
  lines.push('---');
  lines.push('');
  lines.push(
    '*Generated by DesignForge. Copy this prompt to Claude Code to implement the changes.*'
  );

  return lines.join('\n');
}

/**
 * Estimate token count for the prompt.
 */
function estimateTokens(text: string): number {
  // Rough estimate: ~4 characters per token for English text
  return Math.ceil(text.length / 4);
}

// =============================================================================
// Helper functions
// =============================================================================

function categoryToTitle(category: PlanCategory): string {
  const titles: Record<PlanCategory, string> = {
    accessibility: 'Accessibility',
    visual: 'Visual Design',
    responsive: 'Responsive Design',
    copy: 'Copywriting',
    performance: 'Performance',
    seo: 'SEO',
  };
  return titles[category] || category;
}

function extractSiteName(url: string): string {
  try {
    const parsed = new URL(url);
    // Remove www. and get domain
    const hostname = parsed.hostname.replace(/^www\./, '');
    // Capitalize first letter of each part
    return hostname
      .split('.')
      .slice(0, -1)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  } catch {
    return url || 'Unknown Site';
  }
}

function formatDate(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

/**
 * Generate a compact one-liner prompt for quick copying.
 */
export function generateCompactPrompt(plan: ImplementationPlan): string {
  const acceptedItems = plan.items.filter(
    (i) => i.status === 'accepted' || i.status === 'modified'
  );

  if (acceptedItems.length === 0) {
    return 'No items accepted in the plan.';
  }

  const itemList = acceptedItems
    .map((i) => `- ${i.title}`)
    .slice(0, 10)
    .join('\n');

  const hasMore = acceptedItems.length > 10;
  const moreText = hasMore
    ? `\n... and ${acceptedItems.length - 10} more items`
    : '';

  return `Implement these ${acceptedItems.length} design improvements from DesignForge analysis:\n\n${itemList}${moreText}\n\nRun \`npm run typecheck\` after changes.`;
}
