/**
 * DesignForge Type Definitions
 *
 * @module designforge/lib/types
 */

// Configuration types
export * from './config';

// Capture and evidence pack types
export * from './capture';

// Checker result and issue types
export * from './checkers';

// Baseline and comparison types
export * from './baseline';

// Diff and AI gating types
export * from './diff';

// Code-awareness types (source correlation, Tailwind mapping, drift detection)
export * from './code-awareness';

// Orchestration types (agent runs, tool allowlists, schema repair, budgets)
export * from './orchestration';

// Governance types (waivers, known debt, quality gates)
export * from './governance';

// Report types (ReviewReport, IssueReportItem, ArtifactManifest)
export * from './reports';

// Verification types (AcceptanceTest, TestResult, TestSuiteResult)
export * from './verification';

// Auto-fix types (SafetyPolicy, ChangeSet, FileChange)
export * from './autofix';

// Site improvement plan types (RouteInventory, Sitemap, PageSpec, AssetSpec)
export * from './site-plan';

// Multi-phase review types (PageReviewOutput, SiteContextOutput, etc.)
export * from './multi-phase-review';

// Copywriting analysis types (PageCopyAnalysisOutput, SiteMessagingSynthesisOutput, etc.)
export * from './copywriting';

// Workflow phases types (WorkflowPhase, PhaseState, ApprovalGate, IterativeLearning)
export * from './workflow-phases.js';

// Page designer types (PageDesignStatus, LayoutSpec, UISpec, etc.)
export * from './page-designer';

// Inspiration discovery types (InspirationCandidate, GallerySource, etc.)
export * from './inspiration-discovery';

// Competitor analysis types (CompetitorSite, CompetitorAnalysis, IndustryBenchmark)
export * from './competitor-analysis';

// Brand kit types (BrandKit, BrandKitColor, HuemintRequest, etc.)
export * from './brand-kit';

// Skill types (SkillReference, AgentSkillMapping, SkillLoader config)
export * from './skills';

// Dashboard and run types (Run, CodebaseInfo, ReviewDefaults, etc.)
export * from './dashboard';
