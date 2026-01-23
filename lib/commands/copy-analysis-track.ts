/**
 * DesignForge Copy Analysis Track Orchestrator
 *
 * Orchestrates the 4-phase copywriting analysis pipeline:
 *   Phase 1C: Per-page copy analysis
 *   Phase 2C: Site-wide messaging synthesis
 *   Phase 3C: Per-page copy recommendations
 *   Phase 4C: Final copywriting proposal
 *
 * This module runs parallel to the visual/UX design review track.
 *
 * @module designforge/lib/commands/copy-analysis-track
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EvidencePack } from '../types/capture';
import {
  createPageCopyAgent,
  createSiteMessagingAgent,
  createCopyRecommendationsAgent,
  createCopywritingProposalAgent,
  extractBaseUrlFromCopyAnalyses,
} from '../agents';
import type {
  PageCopyAnalysisOutput,
  SiteMessagingSynthesisOutput,
  PageCopyRecommendationsOutput,
  CopywritingProposalOutput,
  CopyAnalysisTrackResult,
} from '../types/copywriting';

// =============================================================================
// Types
// =============================================================================

/**
 * Options for running the copy analysis track.
 */
export interface CopyAnalysisTrackOptions {
  /** Number of parallel page analyses (default: 3) */
  parallelPageAnalyses?: number;
  /** Phases to skip */
  skipPhases?: Array<'page-copy' | 'site-messaging' | 'copy-recommendations' | 'copywriting-proposal'>;
  /** Analysis depth: quick, standard, comprehensive */
  analysisDepth?: 'quick' | 'standard' | 'comprehensive';
  /** Target audience description */
  targetAudience?: string;
  /** Industry/vertical */
  industry?: string;
  /** Business type (B2B, B2C, etc.) */
  businessType?: string;
  /** Brand name */
  brandName?: string;
  /** Enable verbose logging */
  verbose?: boolean;
  /** File write function (for sequencing) */
  writeFile?: (filePath: string, content: string) => void;
}

/**
 * Result of running the copy analysis track.
 */
export interface CopyAnalysisTrackOutput {
  /** All page copy analyses from Phase 1C */
  pageCopyAnalyses: PageCopyAnalysisOutput[];
  /** Site messaging synthesis from Phase 2C */
  siteMessaging: SiteMessagingSynthesisOutput | null;
  /** All page copy recommendations from Phase 3C */
  copyRecommendations: PageCopyRecommendationsOutput[];
  /** Final copywriting proposal from Phase 4C */
  copywritingProposal: CopywritingProposalOutput | null;
  /** Paths to saved files */
  paths: {
    pageCopyAnalyses: string[];
    siteMessaging: string | null;
    copyRecommendations: string[];
    copywritingProposal: string | null;
  };
  /** Average copy score across pages */
  averageCopyScore: number;
  /** Average projected score after recommendations */
  averageProjectedScore: number;
  /** Overall messaging score */
  messagingScore: number;
  /** Duration in milliseconds */
  durationMs: number;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create a page slug from URL for file organization.
 */
function getPageSlug(url: string): string {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname.replace(/^\//, '') || 'index';
    return pathname.replace(/\//g, '-').replace(/[^a-zA-Z0-9-]/g, '_');
  } catch {
    return 'unknown';
  }
}

/**
 * Default file writer.
 */
function defaultWriteFile(filePath: string, content: string): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, content, 'utf-8');
}

// =============================================================================
// Markdown Report Generators
// =============================================================================

/**
 * Generate markdown report for page copy analysis.
 */
function generatePageCopyMarkdown(analysis: PageCopyAnalysisOutput): string {
  const lines: string[] = [
    `# Page Copy Analysis: ${analysis.url}`,
    '',
    `**Breakpoint:** ${analysis.breakpoint}`,
    `**Copy Score:** ${analysis.copyScore}/100`,
    `**Analyzed:** ${analysis.timestamp}`,
    '',
    '## Headlines',
    '',
  ];

  if (analysis.headlineAnalysis.primary) {
    const h = analysis.headlineAnalysis.primary;
    lines.push(`### Primary Headline (H1)`);
    lines.push(`> ${h.text}`);
    lines.push('');
    lines.push(`- **Clarity:** ${h.clarity}`);
    lines.push(`- **Benefit Focus:** ${h.benefitFocus}`);
    lines.push(`- **Specificity:** ${h.specificity}`);
    if (h.issues.length > 0) {
      lines.push('');
      lines.push('**Issues:**');
      h.issues.forEach((i) => lines.push(`- ${i}`));
    }
    lines.push('');
  }

  lines.push(`**Overall Headline Effectiveness:** ${analysis.headlineAnalysis.overallEffectiveness}`);
  lines.push('');

  lines.push('## Value Proposition');
  lines.push('');
  if (analysis.valueProposition.detected) {
    lines.push(`> ${analysis.valueProposition.statement || 'Not explicitly stated'}`);
    lines.push('');
    lines.push(`- **Clarity:** ${analysis.valueProposition.clarity}`);
    lines.push(`- **Uniqueness:** ${analysis.valueProposition.uniqueness}`);
    lines.push(`- **Placement:** ${analysis.valueProposition.placement}`);
  } else {
    lines.push('*No clear value proposition detected*');
  }
  lines.push('');

  lines.push('## CTAs');
  lines.push('');
  lines.push(`- **Has Clear Primary:** ${analysis.ctaAnalysis.hasClearPrimary ? 'Yes' : 'No'}`);
  lines.push(`- **CTA Count:** ${analysis.ctaAnalysis.ctas.length}`);
  lines.push(`- **Effectiveness Score:** ${analysis.ctaAnalysis.effectivenessScore}/100`);
  lines.push('');

  if (analysis.ctaAnalysis.ctas.length > 0) {
    lines.push('| CTA Text | Type | Visibility | Action Verb |');
    lines.push('|----------|------|------------|-------------|');
    analysis.ctaAnalysis.ctas.forEach((cta) => {
      lines.push(`| ${cta.text} | ${cta.type} | ${cta.visibility} | ${cta.actionVerb || '-'} |`);
    });
    lines.push('');
  }

  lines.push('## Tone & Voice');
  lines.push('');
  lines.push(`- **Primary Tone:** ${analysis.toneVoice.primaryTone}`);
  lines.push(`- **Consistency:** ${analysis.toneVoice.consistency}`);
  lines.push(`- **Formality Level:** ${analysis.toneVoice.formalityLevel}/10`);
  lines.push('');

  lines.push('## Persuasion');
  lines.push('');
  lines.push(`- **Social Proof:** ${analysis.persuasion.socialProof.sufficiency}`);
  lines.push(`- **Benefit Statements:** ${analysis.persuasion.benefitStatements.length}`);
  lines.push(`- **Feature Statements:** ${analysis.persuasion.featureStatements.length}`);
  lines.push(`- **Benefit:Feature Ratio:** ${analysis.persuasion.benefitToFeatureRatio.toFixed(2)}`);
  lines.push(`- **Persuasion Score:** ${analysis.persuasion.persuasionScore}/100`);
  lines.push('');

  lines.push('## Readability');
  lines.push('');
  lines.push(`- **Reading Level:** ${analysis.readability.readingLevel || 'Not assessed'}`);
  lines.push(`- **Assessment:** ${analysis.readability.readingLevelAssessment}`);
  lines.push(`- **Scannability:** ${analysis.readability.scannability.score}`);
  lines.push(`- **Jargon Level:** ${analysis.readability.jargonLevel}`);
  lines.push('');

  lines.push('## Content Gaps');
  lines.push('');
  lines.push(`**Completeness Score:** ${analysis.contentGaps.completenessScore}/100`);
  lines.push('');
  if (analysis.contentGaps.criticalMissing.length > 0) {
    lines.push('**Critical Missing:**');
    analysis.contentGaps.criticalMissing.forEach((m) => lines.push(`- ${m}`));
    lines.push('');
  }

  lines.push('## Top Issues');
  lines.push('');
  if (analysis.topIssues.length > 0) {
    lines.push('| Rank | Issue | Severity | Impact |');
    lines.push('|------|-------|----------|--------|');
    analysis.topIssues.forEach((issue) => {
      lines.push(`| ${issue.rank} | ${issue.title} | ${issue.severity} | ${issue.impact} |`);
    });
    lines.push('');
  }

  if (analysis.quickWins.length > 0) {
    lines.push('## Quick Wins');
    lines.push('');
    analysis.quickWins.forEach((qw) => lines.push(`- ${qw}`));
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Generate markdown report for site messaging synthesis.
 */
function generateSiteMessagingMarkdown(synthesis: SiteMessagingSynthesisOutput): string {
  const lines: string[] = [
    `# Site Messaging Synthesis`,
    '',
    `**Site:** ${synthesis.baseUrl}`,
    `**Pages Analyzed:** ${synthesis.pagesAnalyzed}`,
    `**Messaging Score:** ${synthesis.messagingScore}/100`,
    `**Synthesized:** ${synthesis.timestamp}`,
    '',
    '## Core Message',
    '',
  ];

  if (synthesis.coreMessage.coreMessage) {
    lines.push(`> ${synthesis.coreMessage.coreMessage}`);
    lines.push('');
    lines.push(`**Consistency:** ${synthesis.coreMessage.consistency}`);
  } else {
    lines.push('*No consistent core message detected*');
  }
  lines.push('');

  lines.push('## Story Arc');
  lines.push('');
  lines.push(`- **Has Narrative Flow:** ${synthesis.storyArc.hasNarrativeFlow ? 'Yes' : 'No'}`);
  lines.push(`- **Coherence Score:** ${synthesis.storyArc.coherenceScore}/100`);
  lines.push('');

  if (synthesis.storyArc.weakStages.length > 0) {
    lines.push('### Weak Stages');
    lines.push('');
    synthesis.storyArc.weakStages.forEach((ws) => {
      lines.push(`- **${ws.stage}:** ${ws.issue}`);
      lines.push(`  - *Suggestion:* ${ws.suggestion}`);
    });
    lines.push('');
  }

  lines.push('## Content Completeness');
  lines.push('');
  lines.push(`**Score:** ${synthesis.contentCompleteness.completenessScore}/100`);
  lines.push('');
  const elements = synthesis.contentCompleteness.elements;
  lines.push('| Element | Present |');
  lines.push('|---------|---------|');
  lines.push(`| Value Proposition | ${elements.hasValueProposition ? '✓' : '✗'} |`);
  lines.push(`| Features | ${elements.hasFeatures ? '✓' : '✗'} |`);
  lines.push(`| Benefits | ${elements.hasBenefits ? '✓' : '✗'} |`);
  lines.push(`| Pricing | ${elements.hasPricing ? '✓' : '✗'} |`);
  lines.push(`| Testimonials | ${elements.hasTestimonials ? '✓' : '✗'} |`);
  lines.push(`| Case Studies | ${elements.hasCaseStudies ? '✓' : '✗'} |`);
  lines.push(`| FAQ | ${elements.hasFAQ ? '✓' : '✗'} |`);
  lines.push('');

  if (synthesis.sitemapRecommendations.length > 0) {
    lines.push('## Sitemap Recommendations');
    lines.push('');
    synthesis.sitemapRecommendations.forEach((rec) => {
      lines.push(`### ${rec.type}: ${rec.description}`);
      lines.push(`- **Priority:** ${rec.priority}`);
      lines.push(`- **Impact:** ${rec.impact}`);
      lines.push(`- **Reason:** ${rec.reason}`);
      lines.push('');
    });
  }

  if (synthesis.topGaps.length > 0) {
    lines.push('## Top Strategic Gaps');
    lines.push('');
    synthesis.topGaps.forEach((gap) => {
      lines.push(`- **${gap.gap}** (${gap.impact} impact)`);
      lines.push(`  - ${gap.suggestion}`);
    });
    lines.push('');
  }

  if (synthesis.strategicRecommendations.length > 0) {
    lines.push('## Strategic Recommendations');
    lines.push('');
    synthesis.strategicRecommendations.forEach((rec, i) => {
      lines.push(`${i + 1}. ${rec}`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Generate markdown for copy recommendations.
 */
function generateCopyRecommendationsMarkdown(recs: PageCopyRecommendationsOutput): string {
  const lines: string[] = [
    `# Copy Recommendations: ${recs.url}`,
    '',
    `**Current Score:** ${recs.currentScore}/100`,
    `**Projected Score:** ${recs.projectedScore}/100`,
    `**Improvement:** +${recs.projectedScore - recs.currentScore} points`,
    '',
  ];

  if (recs.headlineRewrites.length > 0) {
    lines.push('## Headline Rewrites');
    lines.push('');
    recs.headlineRewrites.forEach((hw) => {
      lines.push(`### ${hw.current}`);
      lines.push(`**Proposed:** ${hw.proposed}`);
      lines.push('');
      lines.push(`- **Impact:** ${hw.impact}`);
      lines.push(`- **Effort:** ${hw.effort}`);
      lines.push(`- **Rationale:** ${hw.rationale}`);
      lines.push('');
    });
  }

  if (recs.ctaRewrites.length > 0) {
    lines.push('## CTA Rewrites');
    lines.push('');
    recs.ctaRewrites.forEach((cta) => {
      lines.push(`- **Current:** "${cta.current}" → **Proposed:** "${cta.proposed}"`);
      lines.push(`  - Impact: ${cta.impact}, Placement: ${cta.placement}`);
    });
    lines.push('');
  }

  if (recs.contentAdditions.length > 0) {
    lines.push('## Content Additions');
    lines.push('');
    recs.contentAdditions.forEach((add) => {
      lines.push(`### ${add.contentType} in ${add.section}`);
      lines.push(`**Priority:** ${add.priority} | **Impact:** ${add.impact}`);
      lines.push('');
      lines.push(`> ${add.suggestedContent}`);
      lines.push('');
      lines.push(`*Rationale: ${add.rationale}*`);
      lines.push('');
    });
  }

  if (recs.quickWins.length > 0) {
    lines.push('## Quick Wins');
    lines.push('');
    recs.quickWins.forEach((qw) => lines.push(`- ${qw}`));
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Generate markdown for copywriting proposal.
 */
function generateCopywritingProposalMarkdown(proposal: CopywritingProposalOutput): string {
  const lines: string[] = [
    '# Copywriting Proposal',
    '',
    `**Generated:** ${proposal.timestamp}`,
    '',
    '## Executive Summary',
    '',
    proposal.executiveSummary,
    '',
    '## Current State',
    '',
    `**Overall Messaging Score:** ${proposal.currentState.overallMessagingScore}/100`,
    '',
    '### Page Scores',
    '',
    '| Page | Score |',
    '|------|-------|',
  ];

  proposal.currentState.pageScores.forEach((ps) => {
    lines.push(`| ${ps.page} | ${ps.score}/100 |`);
  });
  lines.push('');

  lines.push('### Top Issues');
  lines.push('');
  proposal.currentState.topIssues.forEach((issue) => {
    lines.push(`- ${issue}`);
  });
  lines.push('');

  lines.push('## Projected State');
  lines.push('');
  lines.push(`**Projected Overall Score:** ${proposal.projectedState.overallMessagingScore}/100`);
  lines.push('');
  lines.push('### Key Improvements');
  lines.push('');
  proposal.projectedState.keyImprovements.forEach((imp) => {
    lines.push(`- ${imp}`);
  });
  lines.push('');

  lines.push('## Messaging Framework');
  lines.push('');
  lines.push(`**Tagline:** ${proposal.messagingFramework.tagline}`);
  lines.push('');
  lines.push(`**Value Proposition:** ${proposal.messagingFramework.valueProposition}`);
  lines.push('');
  lines.push('### Key Benefits');
  lines.push('');
  proposal.messagingFramework.keyBenefits.forEach((b) => lines.push(`- ${b}`));
  lines.push('');

  lines.push('### Brand Voice');
  lines.push('');
  lines.push(`**Tone:** ${proposal.messagingFramework.brandVoice.tone}`);
  lines.push('');
  lines.push(`**Personality:** ${proposal.messagingFramework.brandVoice.personality.join(', ')}`);
  lines.push('');

  lines.push('## Implementation Phases');
  lines.push('');
  proposal.implementationPhases.forEach((phase) => {
    lines.push(`### Phase ${phase.phase}: ${phase.name}`);
    lines.push(`**Duration:** ${phase.duration}`);
    lines.push('');
    lines.push('| Task | Page | Effort | Impact |');
    lines.push('|------|------|--------|--------|');
    phase.tasks.forEach((task) => {
      lines.push(`| ${task.task} | ${task.page} | ${task.effort} | ${task.impact} |`);
    });
    lines.push('');
  });

  lines.push('## Total Effort');
  lines.push('');
  lines.push(`- **Days:** ${proposal.totalEffort.days}`);
  lines.push(`- **Phases:** ${proposal.totalEffort.phases}`);
  lines.push(`- **Tasks:** ${proposal.totalEffort.tasks}`);
  lines.push('');

  if (proposal.risks.length > 0) {
    lines.push('## Risks');
    lines.push('');
    proposal.risks.forEach((risk) => {
      lines.push(`- **${risk.risk}** (${risk.severity})`);
      lines.push(`  - Mitigation: ${risk.mitigation}`);
    });
    lines.push('');
  }

  return lines.join('\n');
}

// =============================================================================
// Main Orchestration Function
// =============================================================================

/**
 * Run the complete copy analysis track.
 */
export async function runCopyAnalysisTrack(
  evidencePack: EvidencePack,
  outputDir: string,
  options: CopyAnalysisTrackOptions = {}
): Promise<CopyAnalysisTrackOutput> {
  const startTime = Date.now();
  const opts = {
    parallelPageAnalyses: options.parallelPageAnalyses ?? 3,
    skipPhases: options.skipPhases ?? [],
    analysisDepth: options.analysisDepth ?? 'standard',
    targetAudience: options.targetAudience,
    industry: options.industry,
    businessType: options.businessType,
    brandName: options.brandName,
    verbose: options.verbose ?? false,
    writeFile: options.writeFile ?? defaultWriteFile,
  };

  const result: CopyAnalysisTrackOutput = {
    pageCopyAnalyses: [],
    siteMessaging: null,
    copyRecommendations: [],
    copywritingProposal: null,
    paths: {
      pageCopyAnalyses: [],
      siteMessaging: null,
      copyRecommendations: [],
      copywritingProposal: null,
    },
    averageCopyScore: 0,
    averageProjectedScore: 0,
    messagingScore: 0,
    durationMs: 0,
  };

  // Create copy analysis output directory
  const copyDir = path.join(outputDir, 'copy');
  if (!fs.existsSync(copyDir)) {
    fs.mkdirSync(copyDir, { recursive: true });
  }

  const pagesDir = path.join(copyDir, 'pages');
  if (!fs.existsSync(pagesDir)) {
    fs.mkdirSync(pagesDir, { recursive: true });
  }

  // =========================================================================
  // Phase 1C: Per-Page Copy Analysis
  // =========================================================================
  if (!opts.skipPhases.includes('page-copy')) {
    console.log('\n📝 Phase 1C: Per-page copy analysis...');

    const pageCopyAgent = createPageCopyAgent({
      verbose: opts.verbose,
      analysisDepth: opts.analysisDepth,
    });

    const pageCopyResults = await pageCopyAgent.runBatch(evidencePack.captures, {
      concurrency: opts.parallelPageAnalyses,
      baseDir: evidencePack.artifactBaseDir,
      targetAudience: opts.targetAudience,
      industry: opts.industry,
    });

    for (let i = 0; i < pageCopyResults.length; i++) {
      const copyResult = pageCopyResults[i];
      const capture = evidencePack.captures[i];

      if (copyResult.success && copyResult.output) {
        result.pageCopyAnalyses.push(copyResult.output);

        // Save per-page copy analysis
        const pageSlug = getPageSlug(capture.url);
        const pageDir = path.join(pagesDir, pageSlug);
        if (!fs.existsSync(pageDir)) {
          fs.mkdirSync(pageDir, { recursive: true });
        }

        const copyPath = path.join(pageDir, 'copy-analysis.json');
        opts.writeFile(copyPath, JSON.stringify(copyResult.output, null, 2));
        result.paths.pageCopyAnalyses.push(copyPath);

        // Also save markdown version
        const mdPath = path.join(pageDir, 'copy-analysis.md');
        opts.writeFile(mdPath, generatePageCopyMarkdown(copyResult.output));

        if (opts.verbose) {
          console.log(`  ✓ ${capture.url}: copy score ${copyResult.output.copyScore}/100`);
        }
      } else {
        console.log(`  ⚠️  Failed to analyze copy for ${capture.url}: ${copyResult.error}`);
      }
    }

    // Calculate average copy score
    if (result.pageCopyAnalyses.length > 0) {
      result.averageCopyScore = Math.round(
        result.pageCopyAnalyses.reduce((sum, a) => sum + a.copyScore, 0) / result.pageCopyAnalyses.length
      );
    }

    console.log(`✓ Completed copy analysis: ${result.pageCopyAnalyses.length}/${evidencePack.captures.length} pages (avg score: ${result.averageCopyScore}/100)`);
  }

  // =========================================================================
  // Phase 2C: Site-Wide Messaging Synthesis
  // =========================================================================
  if (!opts.skipPhases.includes('site-messaging') && result.pageCopyAnalyses.length > 0) {
    console.log('\n🌐 Phase 2C: Site-wide messaging synthesis...');

    const siteMessagingAgent = createSiteMessagingAgent({
      verbose: opts.verbose,
    });

    const siteMessagingResult = await siteMessagingAgent.run({
      baseUrl: extractBaseUrlFromCopyAnalyses(result.pageCopyAnalyses),
      pageCopyAnalyses: result.pageCopyAnalyses,
      targetAudience: opts.targetAudience,
      industry: opts.industry,
      businessType: opts.businessType,
    });

    if (siteMessagingResult.success && siteMessagingResult.output) {
      result.siteMessaging = siteMessagingResult.output;
      result.messagingScore = siteMessagingResult.output.messagingScore;

      // Save site messaging synthesis
      const siteMessagingPath = path.join(copyDir, 'site-messaging.json');
      opts.writeFile(siteMessagingPath, JSON.stringify(siteMessagingResult.output, null, 2));
      result.paths.siteMessaging = siteMessagingPath;

      // Also save markdown version
      const mdPath = path.join(copyDir, 'site-messaging.md');
      opts.writeFile(mdPath, generateSiteMessagingMarkdown(siteMessagingResult.output));

      console.log(`✓ Site messaging synthesized: score ${result.messagingScore}/100, ${siteMessagingResult.output.sitemapRecommendations.length} sitemap recommendations`);
    } else {
      console.log(`  ⚠️  Site messaging synthesis failed: ${siteMessagingResult.error}`);
    }
  }

  // =========================================================================
  // Phase 3C: Per-Page Copy Recommendations
  // =========================================================================
  if (!opts.skipPhases.includes('copy-recommendations') && result.pageCopyAnalyses.length > 0 && result.siteMessaging) {
    console.log('\n📋 Phase 3C: Per-page copy recommendations...');

    const copyRecommendationsAgent = createCopyRecommendationsAgent({
      verbose: opts.verbose,
    });

    const recommendationsResults = await copyRecommendationsAgent.runBatch(
      result.pageCopyAnalyses,
      result.siteMessaging,
      {
        concurrency: opts.parallelPageAnalyses,
        targetAudience: opts.targetAudience,
        industry: opts.industry,
      }
    );

    for (const recResult of recommendationsResults) {
      if (recResult.success && recResult.output) {
        result.copyRecommendations.push(recResult.output);

        // Save per-page recommendations
        const pageSlug = getPageSlug(recResult.output.url);
        const pageDir = path.join(pagesDir, pageSlug);

        const recPath = path.join(pageDir, 'copy-recommendations.json');
        opts.writeFile(recPath, JSON.stringify(recResult.output, null, 2));
        result.paths.copyRecommendations.push(recPath);

        // Also save markdown version
        const mdPath = path.join(pageDir, 'copy-recommendations.md');
        opts.writeFile(mdPath, generateCopyRecommendationsMarkdown(recResult.output));

        if (opts.verbose) {
          console.log(`  ✓ ${recResult.output.url}: ${recResult.output.currentScore} → ${recResult.output.projectedScore}`);
        }
      } else {
        console.log(`  ⚠️  Recommendations failed: ${recResult.error}`);
      }
    }

    // Calculate average projected score
    if (result.copyRecommendations.length > 0) {
      result.averageProjectedScore = Math.round(
        result.copyRecommendations.reduce((sum, r) => sum + r.projectedScore, 0) / result.copyRecommendations.length
      );
    }

    console.log(`✓ Generated copy recommendations: ${result.copyRecommendations.length} pages (projected avg: ${result.averageProjectedScore}/100)`);
  }

  // =========================================================================
  // Phase 4C: Final Copywriting Proposal
  // =========================================================================
  if (
    !opts.skipPhases.includes('copywriting-proposal') &&
    result.pageCopyAnalyses.length > 0 &&
    result.siteMessaging &&
    result.copyRecommendations.length > 0
  ) {
    console.log('\n📄 Phase 4C: Generating copywriting proposal...');

    const proposalAgent = createCopywritingProposalAgent({
      verbose: opts.verbose,
    });

    const proposalResult = await proposalAgent.run({
      pageCopyAnalyses: result.pageCopyAnalyses,
      siteMessaging: result.siteMessaging,
      copyRecommendations: result.copyRecommendations,
      targetAudience: opts.targetAudience,
      industry: opts.industry,
      businessType: opts.businessType,
      brandName: opts.brandName,
    });

    if (proposalResult.success && proposalResult.output) {
      result.copywritingProposal = proposalResult.output;

      // Save copywriting proposal
      const proposalPath = path.join(copyDir, 'copywriting-proposal.json');
      opts.writeFile(proposalPath, JSON.stringify(proposalResult.output, null, 2));
      result.paths.copywritingProposal = proposalPath;

      // Also save markdown version
      const mdPath = path.join(copyDir, 'copywriting-proposal.md');
      opts.writeFile(mdPath, generateCopywritingProposalMarkdown(proposalResult.output));

      console.log(`✓ Copywriting proposal generated: ${proposalResult.output.implementationPhases.length} phases, ${proposalResult.output.totalEffort.tasks} tasks`);
    } else {
      console.log(`  ⚠️  Proposal generation failed: ${proposalResult.error}`);
    }
  }

  result.durationMs = Date.now() - startTime;

  // Generate summary report
  const summaryPath = path.join(copyDir, 'summary.md');
  opts.writeFile(summaryPath, generateCopySummaryMarkdown(result));

  console.log(`\n✅ Copy analysis track complete in ${(result.durationMs / 1000).toFixed(1)}s`);
  console.log(`   Current avg: ${result.averageCopyScore}/100 → Projected: ${result.averageProjectedScore}/100`);

  return result;
}

/**
 * Generate summary markdown for the entire copy analysis track.
 */
function generateCopySummaryMarkdown(result: CopyAnalysisTrackOutput): string {
  const lines: string[] = [
    '# Copy Analysis Summary',
    '',
    `**Duration:** ${(result.durationMs / 1000).toFixed(1)}s`,
    `**Pages Analyzed:** ${result.pageCopyAnalyses.length}`,
    '',
    '## Scores',
    '',
    `| Metric | Score |`,
    `|--------|-------|`,
    `| Average Copy Score | ${result.averageCopyScore}/100 |`,
    `| Projected Score | ${result.averageProjectedScore}/100 |`,
    `| Improvement | +${result.averageProjectedScore - result.averageCopyScore} points |`,
    `| Messaging Score | ${result.messagingScore}/100 |`,
    '',
    '## Page Scores',
    '',
    '| Page | Current | Projected | Δ |',
    '|------|---------|-----------|---|',
  ];

  for (let i = 0; i < result.pageCopyAnalyses.length; i++) {
    const analysis = result.pageCopyAnalyses[i];
    const rec = result.copyRecommendations[i];
    const projected = rec?.projectedScore ?? analysis.copyScore;
    const delta = projected - analysis.copyScore;
    lines.push(`| ${analysis.url} | ${analysis.copyScore} | ${projected} | +${delta} |`);
  }

  lines.push('');

  if (result.copywritingProposal) {
    lines.push('## Implementation Summary');
    lines.push('');
    lines.push(`- **Total Phases:** ${result.copywritingProposal.implementationPhases.length}`);
    lines.push(`- **Total Tasks:** ${result.copywritingProposal.totalEffort.tasks}`);
    lines.push(`- **Estimated Days:** ${result.copywritingProposal.totalEffort.days}`);
    lines.push('');
  }

  return lines.join('\n');
}

// =============================================================================
// Exports
// =============================================================================

export {
  generatePageCopyMarkdown,
  generateSiteMessagingMarkdown,
  generateCopyRecommendationsMarkdown,
  generateCopywritingProposalMarkdown,
  generateCopySummaryMarkdown,
};
