/**
 * Plan Generator for DesignForge Dashboard
 *
 * Converts review results into an interactive implementation plan
 * with accept/reject toggles and user questions.
 *
 * @module designforge/lib/server/plan-generator
 */

import * as fs from 'fs';
import * as path from 'path';
import type {
  ImplementationPlan,
  PlanItem,
  PlanSummary,
  UserQuestion,
  PlanCategory,
  EffortLevel,
  SuggestedFix,
  Sitemap,
} from './types';

interface ReviewIssue {
  stableId: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: string;
  message: string;
  url: string;
  breakpoint?: string;
  evidence?: {
    htmlSnippet?: string;
    screenshotPath?: string;
    computedStyles?: Record<string, string>;
  };
  suggestedFix?: string;
  files?: string[];
}

interface ReviewResults {
  issues: ReviewIssue[];
  pageReviews?: Array<{
    page: string;
    suggestions: string[];
    copyRecommendations?: string[];
  }>;
  optimizations?: Array<{
    title: string;
    description: string;
    codeChange?: string;
    effort: string;
  }>;
  copyProposals?: Array<{
    original: string;
    proposed: string;
    rationale: string;
  }>;
}

/**
 * Options for plan generation.
 */
interface GeneratePlanOptions {
  /** User-approved sitemap to use for plan generation (optional) */
  approvedSitemap?: Sitemap;
  /** Whether the sitemap was modified by the user */
  sitemapModified?: boolean;
}

/**
 * Generate an implementation plan from review results.
 *
 * @param runId - The run ID
 * @param results - Review results from analysis
 * @param outputDir - Directory to save the plan
 * @param options - Optional generation options including approved sitemap
 */
export function generatePlan(
  runId: string,
  results: ReviewResults,
  outputDir: string,
  options?: GeneratePlanOptions
): ImplementationPlan {
  const planId = `plan-${runId}`;
  const now = new Date().toISOString();

  const items: PlanItem[] = [];
  const questions: UserQuestion[] = [];

  // If a user-approved sitemap is provided, generate sitemap-based plan items
  if (options?.approvedSitemap) {
    const sitemapItems = generateSitemapPlanItems(options.approvedSitemap, options.sitemapModified);
    items.push(...sitemapItems);
  }

  // Convert issues to plan items
  for (const issue of results.issues) {
    const item = issueToPlantItem(issue);
    items.push(item);
  }

  // Convert optimizations to plan items
  if (results.optimizations) {
    for (const opt of results.optimizations) {
      const item = optimizationToPlanItem(opt);
      items.push(item);
    }
  }

  // Convert copy proposals to plan items
  if (results.copyProposals) {
    for (const proposal of results.copyProposals) {
      const item = copyProposalToPlanItem(proposal);
      items.push(item);
    }
  }

  // Generate questions based on plan items
  const generatedQuestions = generateQuestions(items, results);
  questions.push(...generatedQuestions);

  // Calculate dependencies between items
  calculateDependencies(items);

  // Calculate summary
  const summary = calculateSummary(items, questions);

  const plan: ImplementationPlan = {
    id: planId,
    runId,
    createdAt: now,
    updatedAt: now,
    status: 'draft',
    items,
    questions,
    summary,
  };

  // Save plan to disk
  savePlan(plan, outputDir);

  return plan;
}

/**
 * Generate plan items based on the approved sitemap structure.
 * Creates implementation items for each page in the sitemap.
 */
function generateSitemapPlanItems(sitemap: Sitemap, wasModified?: boolean): PlanItem[] {
  const items: PlanItem[] = [];

  // Group pages by type for organized implementation
  const pagesByType = new Map<string, typeof sitemap.pages>();
  for (const page of sitemap.pages) {
    const existing = pagesByType.get(page.type) || [];
    existing.push(page);
    pagesByType.set(page.type, existing);
  }

  // Create a high-level sitemap structure item if the sitemap was user-modified
  if (wasModified) {
    items.push({
      id: `item-sitemap-structure`,
      category: 'visual',
      title: 'Implement User-Approved Site Structure',
      description: `Implement the user-approved sitemap with ${sitemap.pages.length} pages. The site structure has been customized by the user and should be followed precisely.`,
      priority: 'high',
      effort: 'large',
      status: 'pending',
      issueIds: [],
      screenshotPaths: [],
      pageUrl: sitemap.baseUrl || '/',
      suggestedFix: {
        type: 'manual',
        description: `Create/update the following pages according to the approved sitemap:\n${sitemap.pages.map(p => `- ${p.path}: ${p.title} (${p.type})`).join('\n')}`,
      },
      dependencies: [],
      dependents: [],
      estimatedMinutes: sitemap.pages.length * 30,
      tags: ['sitemap', 'structure', 'user-approved'],
    });
  }

  // Create items for pages marked for main navigation
  const mainNavPages = sitemap.pages.filter(p => p.inMainNav);
  if (mainNavPages.length > 0) {
    items.push({
      id: `item-sitemap-navigation`,
      category: 'visual',
      title: 'Configure Main Navigation',
      description: `Configure main navigation to include ${mainNavPages.length} pages: ${mainNavPages.map(p => p.title).join(', ')}`,
      priority: 'high',
      effort: 'small',
      status: 'pending',
      issueIds: [],
      screenshotPaths: [],
      pageUrl: '/',
      suggestedFix: {
        type: 'code',
        description: `Update navigation component to include:\n${mainNavPages.map(p => `- ${p.title} (${p.path})`).join('\n')}`,
      },
      dependencies: [],
      dependents: [],
      estimatedMinutes: 30,
      tags: ['sitemap', 'navigation'],
    });
  }

  // Create items for footer pages
  const footerPages = sitemap.pages.filter(p => p.inFooter);
  if (footerPages.length > 0) {
    items.push({
      id: `item-sitemap-footer`,
      category: 'visual',
      title: 'Configure Footer Links',
      description: `Configure footer to include ${footerPages.length} pages: ${footerPages.map(p => p.title).join(', ')}`,
      priority: 'medium',
      effort: 'trivial',
      status: 'pending',
      issueIds: [],
      screenshotPaths: [],
      pageUrl: '/',
      suggestedFix: {
        type: 'code',
        description: `Update footer component to include:\n${footerPages.map(p => `- ${p.title} (${p.path})`).join('\n')}`,
      },
      dependencies: [],
      dependents: [],
      estimatedMinutes: 15,
      tags: ['sitemap', 'footer'],
    });
  }

  return items;
}

/**
 * Convert a detected issue to a plan item.
 */
function issueToPlantItem(issue: ReviewIssue): PlanItem {
  const category = mapCategory(issue.category);
  const effort = estimateEffort(issue);

  return {
    id: `item-${issue.stableId}`,
    category,
    title: truncate(issue.message, 80),
    description: issue.message,
    priority: issue.severity === 'info' ? 'low' : issue.severity,
    effort,
    status: 'pending',
    issueIds: [issue.stableId],
    screenshotPaths: issue.evidence?.screenshotPath
      ? [issue.evidence.screenshotPath]
      : [],
    pageUrl: issue.url,
    breakpoint: issue.breakpoint,
    suggestedFix: {
      type: 'code',
      description: issue.suggestedFix || 'Fix the identified issue',
      codeSnippet: issue.evidence?.htmlSnippet,
    },
    dependencies: [],
    dependents: [],
    estimatedMinutes: effortToMinutes(effort),
    tags: [issue.category, issue.severity],
  };
}

/**
 * Convert an optimization suggestion to a plan item.
 */
function optimizationToPlanItem(opt: {
  title: string;
  description: string;
  codeChange?: string;
  effort: string;
}): PlanItem {
  const effort = parseEffort(opt.effort);

  return {
    id: `item-opt-${crypto.randomUUID().slice(0, 8)}`,
    category: 'visual',
    title: opt.title,
    description: opt.description,
    priority: 'medium',
    effort,
    status: 'pending',
    issueIds: [],
    screenshotPaths: [],
    pageUrl: '',
    suggestedFix: {
      type: 'code',
      description: opt.description,
      codeSnippet: opt.codeChange,
    },
    dependencies: [],
    dependents: [],
    estimatedMinutes: effortToMinutes(effort),
    tags: ['optimization'],
  };
}

/**
 * Convert a copy proposal to a plan item.
 */
function copyProposalToPlanItem(proposal: {
  original: string;
  proposed: string;
  rationale: string;
}): PlanItem {
  return {
    id: `item-copy-${crypto.randomUUID().slice(0, 8)}`,
    category: 'copy',
    title: `Update: "${truncate(proposal.original, 40)}"`,
    description: proposal.rationale,
    priority: 'medium',
    effort: 'trivial',
    status: 'pending',
    issueIds: [],
    screenshotPaths: [],
    pageUrl: '',
    suggestedFix: {
      type: 'content',
      description: proposal.rationale,
      beforeAfter: {
        before: proposal.original,
        after: proposal.proposed,
      },
    },
    dependencies: [],
    dependents: [],
    estimatedMinutes: 5,
    tags: ['copywriting'],
  };
}

/**
 * Generate contextual questions based on plan items.
 */
function generateQuestions(
  items: PlanItem[],
  results: ReviewResults
): UserQuestion[] {
  const questions: UserQuestion[] = [];

  // Check for conflicting changes
  const visualItems = items.filter((i) => i.category === 'visual');
  if (visualItems.length > 10) {
    questions.push({
      id: `q-visual-priority`,
      question:
        'There are many visual improvements suggested. Which area should be prioritized?',
      context: `Found ${visualItems.length} visual improvements across multiple pages.`,
      type: 'single-choice',
      options: [
        {
          value: 'hero',
          label: 'Hero sections',
          description: 'Focus on above-the-fold content first',
        },
        {
          value: 'navigation',
          label: 'Navigation',
          description: 'Improve wayfinding and menus',
        },
        {
          value: 'forms',
          label: 'Forms & CTAs',
          description: 'Optimize conversion elements',
        },
        {
          value: 'all',
          label: 'All equally',
          description: 'Address all visual issues',
        },
      ],
      relatedItemIds: visualItems.map((i) => i.id),
      required: false,
    });
  }

  // Check for accessibility issues
  const a11yItems = items.filter((i) => i.category === 'accessibility');
  if (a11yItems.length > 0) {
    questions.push({
      id: `q-a11y-compliance`,
      question: 'What level of accessibility compliance are you targeting?',
      context: `Found ${a11yItems.length} accessibility issues.`,
      type: 'single-choice',
      options: [
        {
          value: 'wcag-a',
          label: 'WCAG 2.1 Level A',
          description: 'Minimum compliance',
          impact: 'Some issues may be deprioritized',
        },
        {
          value: 'wcag-aa',
          label: 'WCAG 2.1 Level AA',
          description: 'Standard compliance (recommended)',
          impact: 'All issues should be addressed',
        },
        {
          value: 'wcag-aaa',
          label: 'WCAG 2.1 Level AAA',
          description: 'Highest compliance',
          impact: 'Additional improvements may be suggested',
        },
      ],
      relatedItemIds: a11yItems.map((i) => i.id),
      required: true,
    });
  }

  // Check for copy changes
  const copyItems = items.filter((i) => i.category === 'copy');
  if (copyItems.length > 5) {
    questions.push({
      id: `q-brand-voice`,
      question: 'What brand voice should the copy improvements follow?',
      context: `Found ${copyItems.length} copy improvement suggestions.`,
      type: 'single-choice',
      options: [
        {
          value: 'professional',
          label: 'Professional',
          description: 'Formal, authoritative tone',
        },
        {
          value: 'friendly',
          label: 'Friendly',
          description: 'Conversational, approachable tone',
        },
        {
          value: 'technical',
          label: 'Technical',
          description: 'Precise, detailed language',
        },
        {
          value: 'preserve',
          label: 'Preserve existing',
          description: 'Match current brand voice',
        },
      ],
      relatedItemIds: copyItems.map((i) => i.id),
      required: false,
    });
  }

  // Question about breaking changes
  const largeItems = items.filter((i) => i.effort === 'large');
  if (largeItems.length > 0) {
    questions.push({
      id: `q-breaking-changes`,
      question:
        'Some changes may require significant refactoring. How should these be handled?',
      context: `${largeItems.length} items are estimated to require significant effort.`,
      type: 'single-choice',
      options: [
        {
          value: 'include',
          label: 'Include all',
          description: 'Accept all large changes',
        },
        {
          value: 'defer',
          label: 'Defer to later',
          description: 'Skip large changes for now',
          impact: 'Large items will be marked as rejected with note',
        },
        {
          value: 'review',
          label: 'Review individually',
          description: 'Decide on each large change separately',
        },
      ],
      relatedItemIds: largeItems.map((i) => i.id),
      required: false,
    });
  }

  return questions;
}

/**
 * Calculate dependencies between plan items.
 */
function calculateDependencies(items: PlanItem[]): void {
  // Group items by page
  const byPage = new Map<string, PlanItem[]>();
  for (const item of items) {
    if (item.pageUrl) {
      const existing = byPage.get(item.pageUrl) || [];
      existing.push(item);
      byPage.set(item.pageUrl, existing);
    }
  }

  // Visual hierarchy changes should come before content changes
  for (const item of items) {
    if (item.category === 'copy' && item.pageUrl) {
      const pageItems = byPage.get(item.pageUrl) || [];
      const layoutItems = pageItems.filter(
        (i) => i.category === 'visual' && i.effort !== 'trivial'
      );
      item.dependencies = layoutItems.map((i) => i.id);
      for (const dep of layoutItems) {
        if (!dep.dependents.includes(item.id)) {
          dep.dependents.push(item.id);
        }
      }
    }
  }

  // Accessibility fixes often depend on visual structure
  for (const item of items) {
    if (item.category === 'accessibility') {
      const relatedVisual = items.filter(
        (i) =>
          i.category === 'visual' &&
          i.pageUrl === item.pageUrl &&
          i.breakpoint === item.breakpoint
      );
      // Only add if there are structural changes
      const structural = relatedVisual.filter((i) =>
        i.title.toLowerCase().includes('layout')
      );
      item.dependencies = structural.map((i) => i.id);
    }
  }
}

/**
 * Calculate plan summary statistics.
 */
function calculateSummary(
  items: PlanItem[],
  questions: UserQuestion[]
): PlanSummary {
  const byCategory: Record<PlanCategory, number> = {
    visual: 0,
    copy: 0,
    accessibility: 0,
    performance: 0,
    seo: 0,
    responsive: 0,
  };

  const byEffort: Record<EffortLevel, number> = {
    trivial: 0,
    small: 0,
    medium: 0,
    large: 0,
  };

  const byPriority: Record<string, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  let totalMinutes = 0;
  let acceptedCount = 0;
  let rejectedCount = 0;
  let pendingCount = 0;
  let modifiedCount = 0;

  for (const item of items) {
    byCategory[item.category]++;
    byEffort[item.effort]++;
    byPriority[item.priority]++;
    totalMinutes += item.estimatedMinutes || 0;

    switch (item.status) {
      case 'accepted':
        acceptedCount++;
        break;
      case 'rejected':
        rejectedCount++;
        break;
      case 'modified':
        modifiedCount++;
        break;
      default:
        pendingCount++;
    }
  }

  const answeredQuestions = questions.filter((q) => q.answer !== undefined);

  return {
    totalItems: items.length,
    acceptedCount,
    rejectedCount,
    pendingCount,
    modifiedCount,
    byCategory,
    byEffort,
    byPriority,
    estimatedTotalMinutes: totalMinutes,
    questionsAnswered: answeredQuestions.length,
    questionsTotal: questions.length,
  };
}

/**
 * Save plan to disk.
 */
function savePlan(plan: ImplementationPlan, outputDir: string): void {
  const planPath = path.join(outputDir, plan.runId, 'plan.json');
  const dir = path.dirname(planPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(planPath, JSON.stringify(plan, null, 2));
}

/**
 * Load plan from disk.
 */
export function loadPlan(
  runId: string,
  outputDir: string
): ImplementationPlan | null {
  const planPath = path.join(outputDir, runId, 'plan.json');

  if (!fs.existsSync(planPath)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(planPath, 'utf-8'));
  } catch {
    return null;
  }
}

/**
 * Update plan with user decisions.
 */
export function updatePlanItem(
  plan: ImplementationPlan,
  itemId: string,
  updates: Partial<PlanItem>
): ImplementationPlan {
  const itemIndex = plan.items.findIndex((i) => i.id === itemId);
  if (itemIndex === -1) return plan;

  plan.items[itemIndex] = { ...plan.items[itemIndex], ...updates };
  plan.updatedAt = new Date().toISOString();
  plan.summary = calculateSummary(plan.items, plan.questions);

  return plan;
}

/**
 * Answer a question in the plan.
 */
export function answerQuestion(
  plan: ImplementationPlan,
  questionId: string,
  answer: string | string[]
): ImplementationPlan {
  const question = plan.questions.find((q) => q.id === questionId);
  if (!question) return plan;

  question.answer = answer;
  question.answeredAt = new Date().toISOString();
  plan.updatedAt = new Date().toISOString();
  plan.summary = calculateSummary(plan.items, plan.questions);

  return plan;
}

// =============================================================================
// Helper functions
// =============================================================================

function mapCategory(category: string): PlanCategory {
  const map: Record<string, PlanCategory> = {
    accessibility: 'accessibility',
    a11y: 'accessibility',
    contrast: 'accessibility',
    visual: 'visual',
    layout: 'visual',
    spacing: 'visual',
    typography: 'visual',
    copy: 'copy',
    content: 'copy',
    messaging: 'copy',
    performance: 'performance',
    speed: 'performance',
    seo: 'seo',
    meta: 'seo',
    responsive: 'responsive',
    mobile: 'responsive',
  };

  return map[category.toLowerCase()] || 'visual';
}

function estimateEffort(issue: ReviewIssue): EffortLevel {
  // Critical issues often require more work
  if (issue.severity === 'critical') return 'medium';

  // Accessibility issues vary
  if (issue.category === 'accessibility') {
    if (issue.message.toLowerCase().includes('heading')) return 'small';
    if (issue.message.toLowerCase().includes('alt')) return 'trivial';
    return 'small';
  }

  // Contrast issues are usually trivial
  if (issue.category === 'contrast') return 'trivial';

  // Layout issues can be complex
  if (issue.category === 'layout') return 'medium';

  // Default based on severity
  switch (issue.severity) {
    case 'high':
      return 'small';
    case 'medium':
      return 'small';
    case 'low':
      return 'trivial';
    default:
      return 'trivial';
  }
}

function parseEffort(effort: string): EffortLevel {
  const lower = effort.toLowerCase();
  if (lower.includes('triv') || lower.includes('easy')) return 'trivial';
  if (lower.includes('small') || lower.includes('quick')) return 'small';
  if (lower.includes('med')) return 'medium';
  if (lower.includes('large') || lower.includes('major')) return 'large';
  return 'small';
}

function effortToMinutes(effort: EffortLevel): number {
  switch (effort) {
    case 'trivial':
      return 5;
    case 'small':
      return 15;
    case 'medium':
      return 45;
    case 'large':
      return 120;
  }
}

function truncate(str: string, length: number): string {
  if (str.length <= length) return str;
  return str.slice(0, length - 3) + '...';
}

/**
 * Regenerate a plan based on user feedback.
 *
 * This keeps accepted/modified items and generates new alternatives
 * for rejected items based on the rejection reasons.
 */
export async function regeneratePlan(
  currentPlan: ImplementationPlan,
  feedback: {
    rejectedItems: PlanItem[];
    modifiedItems: PlanItem[];
    acceptedItems: PlanItem[];
  }
): Promise<ImplementationPlan> {
  const now = new Date().toISOString();

  // Start with accepted and modified items (keep them as-is)
  const newItems: PlanItem[] = [
    ...feedback.acceptedItems,
    ...feedback.modifiedItems,
  ];

  // For rejected items, create alternative suggestions
  for (const rejected of feedback.rejectedItems) {
    const alternative = createAlternativeItem(rejected);
    if (alternative) {
      newItems.push(alternative);
    }
  }

  // Sort items by priority
  newItems.sort((a, b) => {
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    return (
      (priorityOrder[a.priority] || 3) - (priorityOrder[b.priority] || 3)
    );
  });

  // Recalculate summary
  const summary = calculateSummary(newItems, currentPlan.questions);

  const regeneratedPlan: ImplementationPlan = {
    ...currentPlan,
    items: newItems,
    updatedAt: now,
    status: 'draft',
    summary,
    regenerationCount: (currentPlan.regenerationCount || 0) + 1,
  };

  return regeneratedPlan;
}

/**
 * Create an alternative suggestion for a rejected item.
 */
function createAlternativeItem(rejected: PlanItem): PlanItem | null {
  // If rejected with a reason, try to create an alternative based on feedback
  const hasReason = rejected.rejectionReason && rejected.rejectionReason.trim().length > 0;

  // Create an alternative approach based on the category
  let alternativeDescription = '';
  let alternativeFix: SuggestedFix;

  switch (rejected.category) {
    case 'visual':
      alternativeDescription = hasReason
        ? `Alternative approach (based on feedback: "${rejected.rejectionReason}"): Consider a less invasive visual change that achieves the same goal.`
        : 'Alternative visual approach that preserves the current design while addressing the core issue.';
      alternativeFix = {
        type: 'code',
        description: alternativeDescription,
        codeSnippet: rejected.suggestedFix?.codeSnippet,
      };
      break;

    case 'copy':
      alternativeDescription = hasReason
        ? `Revised copy suggestion (based on feedback: "${rejected.rejectionReason}"): Maintain the original intent while addressing concerns.`
        : 'Alternative copy that maintains the original message with improved clarity.';
      alternativeFix = {
        type: 'content',
        description: alternativeDescription,
        beforeAfter: rejected.suggestedFix?.beforeAfter,
      };
      break;

    case 'accessibility':
      alternativeDescription = hasReason
        ? `Alternative a11y fix (based on feedback: "${rejected.rejectionReason}"): A different approach to meet accessibility requirements.`
        : 'Alternative accessibility improvement that achieves compliance with minimal visual impact.';
      alternativeFix = {
        type: 'code',
        description: alternativeDescription,
      };
      break;

    default:
      alternativeDescription = hasReason
        ? `Alternative approach (based on feedback: "${rejected.rejectionReason}")`
        : 'Alternative approach to address this issue.';
      alternativeFix = {
        type: 'code',
        description: alternativeDescription,
      };
  }

  // Create the alternative item
  return {
    id: `item-alt-${crypto.randomUUID().slice(0, 8)}`,
    category: rejected.category,
    title: `[Alternative] ${rejected.title}`,
    description: alternativeDescription,
    priority: rejected.priority,
    effort: rejected.effort === 'large' ? 'medium' : rejected.effort, // Suggest smaller effort for alternatives
    status: 'pending',
    issueIds: rejected.issueIds,
    screenshotPaths: rejected.screenshotPaths,
    pageUrl: rejected.pageUrl,
    breakpoint: rejected.breakpoint,
    suggestedFix: alternativeFix,
    dependencies: rejected.dependencies,
    dependents: rejected.dependents,
    estimatedMinutes: rejected.estimatedMinutes,
    tags: [...(rejected.tags || []), 'alternative'],
    originalItemId: rejected.id,
  };
}
