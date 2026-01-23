# DesignForge System Architecture

> AI-Powered Design Review, Quality Assurance, and Copywriting Analysis Platform

```
                                    DesignForge System Architecture
 =====================================================================================================

                                         CLI ENTRY POINTS
                                    ┌─────────────────────────┐
                                    │       commands/         │
                                    │ ───────────────────────-│
                                    │ design-review           │◄──────── Main Entry
                                    │ design-baseline         │
                                    │ design-promote          │
                                    │ design-autofix          │
                                    │ design-validate-skills  │
                                    └────────────┬────────────┘
                                                 │
                                                 ▼
 =====================================================================================================
                                    ORCHESTRATION LAYER
 ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                      orchestration/                                                │
 │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐            │
 │  │  ClaudeRunner    │  │  SchemaRepairer  │  │ CheckpointMgr    │  │ ParallelOrchest. │            │
 │  │  ─────────────── │  │  ─────────────── │  │  ─────────────── │  │  ─────────────── │            │
 │  │  • runClaude()   │  │  • validateAnd   │  │  • createChkpt() │  │  • runParallel() │            │
 │  │  • hasJsonOutput │  │    Repair()      │  │  • restoreChkpt  │  │  • createTask()  │            │
 │  │  • isRetriable() │  │  • repairJson()  │  │  • cleanupChkpt  │  │  • createCapture │            │
 │  └──────────────────┘  └──────────────────┘  └──────────────────┘  └──────────────────┘            │
 └─────────────────────────────────────────────────────────────────────────────────────────────────────┘
                                                 │
            ┌────────────────────────────────────┴────────────────────────────────────┐
            │                                                                         │
            ▼                                                                         ▼
 =====================================================================================================
      CAPTURE & ANALYSIS ENGINE                                    AI AGENT PIPELINE
 =====================================================================================================

 ┌─────────────────────────────┐                  ┌──────────────────────────────────────────────────┐
 │        capture/             │                  │                    agents/                       │
 │  ───────────────────────────│                  │  ────────────────────────────────────────────────│
 │  • StabilityController      │                  │                                                  │
 │  • EvidencePackCreator      │──────────────────┤   VISUAL/UX TRACK (Phases 1-4)                   │
 │  • CaptureOrchestrator      │                  │   ═══════════════════════════                    │
 └─────────────┬───────────────┘                  │                                                  │
               │                                  │   ┌──────────┐    ┌──────────┐    ┌──────────┐   │
               ▼                                  │   │ Phase 1  │───►│ Phase 2  │───►│ Phase 3  │   │
 ┌─────────────────────────────┐                  │   │ PageReview    │ SiteCtx  │    │ PageOpt  │   │
 │        checkers/            │                  │   │ Agent    │    │ Agent    │    │ Agent    │   │
 │  ───────────────────────────│                  │   └──────────┘    └──────────┘    └────┬─────┘   │
 │  ┌─────────┐ ┌─────────┐    │                  │                                        │         │
 │  │AxeCheck │ │Contrast │    │                  │                                        ▼         │
 │  │(a11y)   │ │Checker  │    │                  │                                  ┌──────────┐    │
 │  └─────────┘ └─────────┘    │                  │                                  │ Phase 4  │    │
 │  ┌─────────┐ ┌─────────┐    │                  │                                  │ Enhanced │    │
 │  │TouchTgt │ │Heading  │    │                  │                                  │ Critique │    │
 │  │Checker  │ │Checker  │    │                  │                                  └──────────┘    │
 │  └─────────┘ └─────────┘    │                  │                                                  │
 │  ┌─────────┐ ┌─────────┐    │                  │  ──────────────────────────────────────────────  │
 │  │SEOCheck │ │Console  │    │                  │                                                  │
 │  │er       │ │Checker  │    │                  │   COPYWRITING TRACK (Phases 1C-4C)               │
 │  └─────────┘ └─────────┘    │                  │   ════════════════════════════════               │
 └─────────────┬───────────────┘                  │                                                  │
               │                                  │   ┌──────────┐    ┌──────────┐    ┌──────────┐   │
               ▼                                  │   │ Phase 1C │───►│ Phase 2C │───►│ Phase 3C │   │
 ┌─────────────────────────────┐                  │   │ PageCopy │    │ SiteMsg  │    │ CopyRecs │   │
 │          diff/              │                  │   │ Agent    │    │ Agent    │    │ Agent    │   │
 │  ───────────────────────────│                  │   └──────────┘    └──────────┘    └────┬─────┘   │
 │  • PixelDiffer              │                  │                                        │         │
 │  • MaskManager              │                  │                                        ▼         │
 │  • ThresholdCalculator      │                  │                                  ┌──────────┐    │
 │  • RegionClassifier         │                  │                                  │ Phase 4C │    │
 │  • AIGating                 │                  │                                  │ Copywrite│    │
 └─────────────────────────────┘                  │                                  │ Proposal │    │
                                                  │                                  └──────────┘    │
                                                  └──────────────────────────────────────────────────┘

 =====================================================================================================
                              SYNTHESIS & INTELLIGENCE LAYER
 =====================================================================================================

 ┌────────────────────────────┐   ┌────────────────────────────┐   ┌────────────────────────────┐
 │       synthesis/           │   │       baseline/            │   │     code-awareness/        │
 │  ──────────────────────────│   │  ──────────────────────────│   │  ──────────────────────────│
 │  • Deduplicator            │   │  • BaselineManager         │   │  • BabelPlugin             │
 │  • RegressionDetector      │   │  • MaskLifecycle           │   │  • TailwindMapper          │
 │  • PriorityScorer          │   │  • PromotionManager        │   │  • DriftDetector           │
 └────────────────────────────┘   └────────────────────────────┘   │  • SourceCorrelator        │
                                                                   └────────────────────────────┘

 =====================================================================================================
                              GOVERNANCE & QUALITY GATES
 =====================================================================================================

 ┌────────────────────────────┐   ┌────────────────────────────┐   ┌────────────────────────────┐
 │       governance/          │   │       verification/        │   │        autofix/            │
 │  ──────────────────────────│   │  ──────────────────────────│   │  ──────────────────────────│
 │  • WaiverManager           │   │  • VerificationRunner      │   │  • SafetyPolicy            │
 │  • DebtTracker             │   │  • AcceptanceTestRunners   │   │  • AtomicCommitter         │
 │  • QualityGates            │   │                            │   │  • RollbackManager         │
 └────────────────────────────┘   └────────────────────────────┘   │  • FixExecutor/Verifier    │
                                                                   └────────────────────────────┘

 =====================================================================================================
                              SITE PLANNING & CONTENT ANALYSIS
 =====================================================================================================

 ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                        site-plan/                                                  │
 │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                │
 │  │ RouteScanner    │  │ ContentAnalyzer │  │ SitemapGenerator│  │ PageSpecGen     │                │
 │  │ ─────────────── │  │ ─────────────── │  │ ─────────────── │  │ ─────────────── │                │
 │  │ • scanAppRouter │  │ • analyzeConten │  │ • generateCurr  │  │ • generatePage  │                │
 │  │ • scanPagesRtr  │  │ • brandVoice    │  │ • generateProp  │  │   Spec()        │                │
 │  └─────────────────┘  └─────────────────┘  └─────────────────┘  └─────────────────┘                │
 │  ┌─────────────────┐  ┌─────────────────┐                                                          │
 │  │ AssetBriefGen   │  │ PlanAssembler   │                                                          │
 │  │ ─────────────── │  │ ─────────────── │                                                          │
 │  │ • detectAssets  │  │ • assemblePlan  │                                                          │
 │  │ • generateBrief │  │ • writePlan     │                                                          │
 │  └─────────────────┘  └─────────────────┘                                                          │
 └─────────────────────────────────────────────────────────────────────────────────────────────────────┘

 =====================================================================================================
                              ASSET GENERATION (Gemini Integration)
 =====================================================================================================

 ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                    asset-generation/                                               │
 │  ────────────────────────────────────────────────────────────────────────────────────────────────  │
 │  NEW: Gemini API integration for image and video generation (January 2026)                        │
 │                                                                                                    │
 │  ┌─────────────────────────────────────────────────────────────────────────────────────────────┐   │
 │  │                           IMAGE GENERATION (Nano Banana)                                    │   │
 │  │  ┌─────────────────────┐  ┌─────────────────────┐                                           │   │
 │  │  │ Nano Banana         │  │ Nano Banana Pro     │                                           │   │
 │  │  │ ─────────────────── │  │ ─────────────────── │                                           │   │
 │  │  │ gemini-2.5-flash-   │  │ gemini-3-pro-image  │                                           │   │
 │  │  │ image               │  │ -preview            │                                           │   │
 │  │  │ • Fast generation   │  │ • 4K resolution     │                                           │   │
 │  │  │ • Cost efficient    │  │ • 14 ref images     │                                           │   │
 │  │  │ • 2K max            │  │ • Identity consist. │                                           │   │
 │  │  └─────────────────────┘  └─────────────────────┘                                           │   │
 │  └─────────────────────────────────────────────────────────────────────────────────────────────┘   │
 │                                                                                                    │
 │  ┌─────────────────────────────────────────────────────────────────────────────────────────────┐   │
 │  │                           VIDEO GENERATION (Veo 3.1)                                        │   │
 │  │  ┌─────────────────────┐  ┌─────────────────────┐                                           │   │
 │  │  │ Veo 3.1             │  │ Veo 3.1 Fast        │                                           │   │
 │  │  │ ─────────────────── │  │ ─────────────────── │                                           │   │
 │  │  │ veo-3.1-generate-   │  │ veo-3.1-fast-       │                                           │   │
 │  │  │ preview             │  │ generate-preview    │                                           │   │
 │  │  │ • 4K video          │  │ • Speed optimized   │                                           │   │
 │  │  │ • Native audio      │  │ • 1080p max         │                                           │   │
 │  │  │ • 8s duration       │  │ • Native audio      │                                           │   │
 │  │  │ • Video extension   │  │ • A/B testing       │                                           │   │
 │  │  └─────────────────────┘  └─────────────────────┘                                           │   │
 │  └─────────────────────────────────────────────────────────────────────────────────────────────┘   │
 │                                                                                                    │
 │  Components:                                                                                       │
 │  • gemini-client.ts      - API client for Nano Banana Pro & Veo 3.1                               │
 │  • nano-banana-prompts.ts - Comprehensive image prompt templates                                   │
 │  • veo-prompts.ts        - Video prompts with native audio support                                │
 │  • model-constants.ts    - Model IDs, capabilities, and pricing                                   │
 └─────────────────────────────────────────────────────────────────────────────────────────────────────┘

 =====================================================================================================
                                    REPORTING & OUTPUT
 =====================================================================================================

 ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                         reports/                                                   │
 │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                │
 │  │ JsonReporter    │  │ MarkdownReporter│  │ HtmlReporter    │  │ PRCommentRender │                │
 │  │ ─────────────── │  │ ─────────────── │  │ ─────────────── │  │ ─────────────── │                │
 │  │ • Structured    │  │ • Human-readable│  │ • Interactive   │  │ • GitHub/GitLab │                │
 │  │   JSON output   │  │   reports       │  │   HTML reports  │  │   PR comments   │                │
 │  └─────────────────┘  └─────────────────┘  └─────────────────┘  └─────────────────┘                │
 │  ┌─────────────────┐  ┌─────────────────┐                                                          │
 │  │ ManifestGen     │  │ CopyReporter    │◄──────────────── NEW: Copywriting Analysis Reports      │
 │  │ ─────────────── │  │ ─────────────── │                                                          │
 │  │ • Artifact      │  │ • Copy analysis │                                                          │
 │  │   manifests     │  │ • CTA reports   │                                                          │
 │  └─────────────────┘  └─────────────────┘                                                          │
 └─────────────────────────────────────────────────────────────────────────────────────────────────────┘

 =====================================================================================================
                                    TYPE SYSTEM (Zod Schemas)
 =====================================================================================================

 ┌─────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                          types/                                                    │
 │  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐         │
 │  │ config     │ │ capture    │ │ checkers   │ │ baseline   │ │ diff       │ │ code-aware │         │
 │  └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘         │
 │  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐         │
 │  │orchestratn │ │ governance │ │ reports    │ │verification│ │ autofix    │ │ site-plan  │         │
 │  └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘         │
 │  ┌─────────────────────────────────┐ ┌─────────────────────────────────┐                           │
 │  │ multi-phase-review             │ │ copywriting                     │◄──── NEW: Copy Schemas    │
 │  │ ─────────────────────────────  │ │ ─────────────────────────────── │                           │
 │  │ PageReviewOutput               │ │ PageCopyAnalysisOutput          │                           │
 │  │ SiteContextOutput              │ │ SiteMessagingSynthesisOutput    │                           │
 │  │ PageOptimizationOutput         │ │ PageCopyRecommendationsOutput   │                           │
 │  │ EnhancedCritiqueOutput         │ │ CopywritingProposalOutput       │                           │
 │  └─────────────────────────────────┘ └─────────────────────────────────┘                           │
 └─────────────────────────────────────────────────────────────────────────────────────────────────────┘

 =====================================================================================================
                               CORE UTILITIES
 =====================================================================================================

 ┌────────────────────────────────────────────────────────────────────────────────────────────────────┐
 │                                          core/                                                    │
 │  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────────┐            │
 │  │ ConfigLoader            │  │ StableIdGenerator       │  │ LayoutExtractor         │            │
 │  │ ─────────────────────── │  │ ─────────────────────── │  │ ─────────────────────── │            │
 │  │ • Load designforge.json │  │ • Deterministic IDs     │  │ • DOM layout analysis   │            │
 │  │ • Environment config    │  │ • URL/element hashing   │  │ • Box model extraction  │            │
 │  └─────────────────────────┘  └─────────────────────────┘  └─────────────────────────┘            │
 └────────────────────────────────────────────────────────────────────────────────────────────────────┘

=====================================================================================================
```

## Data Flow: Multi-Phase Review Pipeline

```
                                   MULTI-PHASE REVIEW FLOW
                    ════════════════════════════════════════════════

    ┌──────────────────────────────────────────────────────────────────────────────┐
    │                           INPUT: Page Captures                               │
    │  ─────────────────────────────────────────────────────────────────────────── │
    │  • Screenshots (desktop, tablet, mobile breakpoints)                         │
    │  • DOM snapshots                                                             │
    │  • Accessibility tree                                                        │
    │  • Console logs                                                              │
    └─────────────────────────────────┬────────────────────────────────────────────┘
                                      │
          ┌───────────────────────────┴───────────────────────────┐
          │                                                       │
          ▼                                                       ▼
    ╔═══════════════════════════════╗   ╔═══════════════════════════════════════╗
    ║   VISUAL/UX TRACK             ║   ║   COPYWRITING TRACK                   ║
    ║   (Parallel Track A)          ║   ║   (Parallel Track B)                  ║
    ╠═══════════════════════════════╣   ╠═══════════════════════════════════════╣
    ║                               ║   ║                                       ║
    ║   ┌───────────────────────┐   ║   ║   ┌───────────────────────────────┐   ║
    ║   │ PHASE 1: Page Review  │   ║   ║   │ PHASE 1C: Page Copy Analysis  │   ║
    ║   │ ───────────────────── │   ║   ║   │ ───────────────────────────── │   ║
    ║   │ • Layout analysis     │   ║   ║   │ • Headline effectiveness      │   ║
    ║   │ • Spacing/alignment   │   ║   ║   │ • CTA clarity                 │   ║
    ║   │ • Visual hierarchy    │   ║   ║   │ • Value proposition           │   ║
    ║   │ • Responsive issues   │   ║   ║   │ • Readability metrics         │   ║
    ║   └───────────┬───────────┘   ║   ║   └─────────────┬─────────────────┘   ║
    ║               │               ║   ║                 │                     ║
    ║               ▼               ║   ║                 ▼                     ║
    ║   ┌───────────────────────┐   ║   ║   ┌───────────────────────────────┐   ║
    ║   │ PHASE 2: Site Context │   ║   ║   │ PHASE 2C: Site Messaging      │   ║
    ║   │ ───────────────────── │   ║   ║   │ ───────────────────────────── │   ║
    ║   │ • Cross-page patterns │   ║   ║   │ • Brand voice consistency     │   ║
    ║   │ • Design system gaps  │   ║   ║   │ • Messaging hierarchy         │   ║
    ║   │ • Component reuse     │   ║   ║   │ • Tone alignment              │   ║
    ║   │ • Navigation flow     │   ║   ║   │ • Content gaps                │   ║
    ║   └───────────┬───────────┘   ║   ║   └─────────────┬─────────────────┘   ║
    ║               │               ║   ║                 │                     ║
    ║               ▼               ║   ║                 ▼                     ║
    ║   ┌───────────────────────┐   ║   ║   ┌───────────────────────────────┐   ║
    ║   │ PHASE 3: Page Optim.  │   ║   ║   │ PHASE 3C: Copy Recommendations│   ║
    ║   │ ───────────────────── │   ║   ║   │ ───────────────────────────── │   ║
    ║   │ • Specific fixes      │   ║   ║   │ • Headline rewrites           │   ║
    ║   │ • Tailwind classes    │   ║   ║   │ • CTA improvements            │   ║
    ║   │ • Component changes   │   ║   ║   │ • Microcopy suggestions       │   ║
    ║   │ • Accessibility fixes │   ║   ║   │ • SEO copy optimization       │   ║
    ║   └───────────┬───────────┘   ║   ║   └─────────────┬─────────────────┘   ║
    ║               │               ║   ║                 │                     ║
    ║               ▼               ║   ║                 ▼                     ║
    ║   ┌───────────────────────┐   ║   ║   ┌───────────────────────────────┐   ║
    ║   │ PHASE 4: Enhanced     │   ║   ║   │ PHASE 4C: Copywriting         │   ║
    ║   │          Critique     │   ║   ║   │           Proposal            │   ║
    ║   │ ───────────────────── │   ║   ║   │ ───────────────────────────── │   ║
    ║   │ • Priority ranking    │   ║   ║   │ • Full copy rewrites          │   ║
    ║   │ • Impact assessment   │   ║   ║   │ • A/B test suggestions        │   ║
    ║   │ • Effort estimation   │   ║   ║   │ • Success metrics             │   ║
    ║   │ • Strategic guidance  │   ║   ║   │ • Implementation plan         │   ║
    ║   └───────────┬───────────┘   ║   ║   └─────────────┬─────────────────┘   ║
    ╚═══════════════╪═══════════════╝   ╚═════════════════╪═════════════════════╝
                    │                                     │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
    ┌──────────────────────────────────────────────────────────────────────────────┐
    │                            SYNTHESIS LAYER                                   │
    │  ─────────────────────────────────────────────────────────────────────────── │
    │  • Deduplication across tracks                                               │
    │  • Priority scoring (impact × effort)                                        │
    │  • Regression detection vs baseline                                          │
    │  • Quality gate evaluation                                                   │
    └─────────────────────────────────┬────────────────────────────────────────────┘
                                      │
                                      ▼
    ┌──────────────────────────────────────────────────────────────────────────────┐
    │                            SITEMAP & PLANNING                                │
    │  ─────────────────────────────────────────────────────────────────────────── │
    │  • Proposed sitemap generation                                               │
    │  • User sitemap customization (add/edit/remove pages)                        │
    │  • Sitemap approval workflow                                                 │
    │  • Implementation plan generation                                            │
    └─────────────────────────────────┬────────────────────────────────────────────┘
                                      │
                                      ▼
    ╔══════════════════════════════════════════════════════════════════════════════╗
    ║                        PHASE 7: DYNAMIC PAGE DESIGNER                        ║
    ║  ════════════════════════════════════════════════════════════════════════════║
    ║                                                                              ║
    ║   ┌────────────────────────────────────────────────────────────────────┐     ║
    ║   │ PageDesignAgent                                                    │     ║
    ║   │ ────────────────────────────────────────────────────────────────── │     ║
    ║   │ For each page in approved sitemap, generates:                      │     ║
    ║   │                                                                    │     ║
    ║   │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                │     ║
    ║   │  │ Layout Spec │  │ UI Design   │  │ UX Design   │                │     ║
    ║   │  │ ─────────── │  │ ─────────── │  │ ─────────── │                │     ║
    ║   │  │ • Sections  │  │ • Colors    │  │ • User flows│                │     ║
    ║   │  │ • Grid      │  │ • Typography│  │ • Interactns│                │     ║
    ║   │  │ • Breakpts  │  │ • Spacing   │  │ • A11y      │                │     ║
    ║   │  └─────────────┘  └─────────────┘  └─────────────┘                │     ║
    ║   │                                                                    │     ║
    ║   │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                │     ║
    ║   │  │ Animation   │  │ Copy/Text   │  │ Assets      │                │     ║
    ║   │  │ ─────────── │  │ ─────────── │  │ ─────────── │                │     ║
    ║   │  │ • Transitions│  │ • Headlines │  │ • Image     │                │     ║
    ║   │  │ • Micro-int │  │ • Body copy │  │   prompts   │                │     ║
    ║   │  │ • Scroll    │  │ • CTAs      │  │ • Video     │                │     ║
    ║   │  │   animations│  │ • Microcopy │  │   prompts   │                │     ║
    ║   │  └─────────────┘  └─────────────┘  └─────────────┘                │     ║
    ║   └────────────────────────────────────────────────────────────────────┘     ║
    ║                                                                              ║
    ║   Features:                                                                  ║
    ║   • Preview generation (HTML/CSS from design spec)                           ║
    ║   • Responsive preview (mobile/tablet/desktop viewports)                     ║
    ║   • User feedback/comments on specific elements                              ║
    ║   • Partial regeneration (layout only, copy only, etc.)                      ║
    ║   • Version history tracking                                                 ║
    ║   • Integration with Gemini for image generation (Nano Banana Pro)           ║
    ║   • Integration with Veo for video generation                                ║
    ╚══════════════════════════════════════════════════════════════════════════════╝
                                      │
                                      ▼
    ╔══════════════════════════════════════════════════════════════════════════════╗
    ║                      PHASE 8: FINAL APPROVAL WORKFLOW                        ║
    ║  ════════════════════════════════════════════════════════════════════════════║
    ║                                                                              ║
    ║   ┌──────────────────────┐   ┌──────────────────────┐                       ║
    ║   │ Design Review        │   │ Batch Operations     │                       ║
    ║   │ ──────────────────── │   │ ──────────────────── │                       ║
    ║   │ • Per-page approval  │   │ • Generate all       │                       ║
    ║   │ • Feedback resolution│   │ • Approve all ready  │                       ║
    ║   │ • Version comparison │   │ • Export all         │                       ║
    ║   └──────────────────────┘   └──────────────────────┘                       ║
    ║                                                                              ║
    ║   ┌──────────────────────┐   ┌──────────────────────┐                       ║
    ║   │ Export Options       │   │ Quality Gates        │                       ║
    ║   │ ──────────────────── │   │ ──────────────────── │                       ║
    ║   │ • Full design specs  │   │ • A11y compliance    │                       ║
    ║   │ • Generated assets   │   │ • Responsive coverage│                       ║
    ║   │ • Implementation     │   │ • Feedback resolved  │                       ║
    ║   │   prompts            │   │ • Content complete   │                       ║
    ║   └──────────────────────┘   └──────────────────────┘                       ║
    ╚══════════════════════════════════════════════════════════════════════════════╝
                                      │
                                      ▼
    ┌──────────────────────────────────────────────────────────────────────────────┐
    │                            OUTPUT: Reports                                   │
    │  ─────────────────────────────────────────────────────────────────────────── │
    │  • JSON (machine-readable)                                                   │
    │  • Markdown (human-readable)                                                 │
    │  • HTML (interactive dashboard)                                              │
    │  • PR Comment (GitHub/GitLab integration)                                    │
    │  • Copy Analysis Report (copywriting-specific)                               │
    │  • Page Design Specs (NEW: comprehensive page designs)                       │
    │  • Generated Assets (NEW: images/videos from Gemini/Veo)                     │
    └──────────────────────────────────────────────────────────────────────────────┘
```

## Module Dependencies

```
                              MODULE DEPENDENCY GRAPH
                    ════════════════════════════════════════════

                    ┌─────────────────────────────────────────────┐
                    │                 commands/                   │
                    │  (CLI entry points)                         │
                    └─────────────────────────┬───────────────────┘
                                              │
                    ┌─────────────────────────┼───────────────────┐
                    │                         │                   │
                    ▼                         ▼                   ▼
          ┌─────────────────┐      ┌─────────────────┐    ┌─────────────────┐
          │ orchestration/  │      │   capture/      │    │   agents/       │
          │ ─────────────── │      │ ─────────────── │    │ ─────────────── │
          │ • ClaudeRunner  │◄─────│ • Stability     │    │ • Multi-phase   │
          │ • Parallel      │      │ • EvidencePack  │    │   agents        │
          │ • Checkpoints   │      └────────┬────────┘    └────────┬────────┘
          └────────┬────────┘               │                      │
                   │                        │                      │
          ┌────────┴────────────────────────┼──────────────────────┘
          │                                 │
          ▼                                 ▼
    ┌─────────────────┐           ┌─────────────────┐
    │   checkers/     │           │     diff/       │
    │ ─────────────── │           │ ─────────────── │
    │ • Axe, SEO      │           │ • PixelDiff     │
    │ • Contrast      │           │ • MaskManager   │
    │ • Console       │           │ • AIGating      │
    └────────┬────────┘           └────────┬────────┘
             │                             │
             └──────────────┬──────────────┘
                            │
                            ▼
                  ┌─────────────────┐
                  │   synthesis/    │
                  │ ─────────────── │
                  │ • Deduplication │
                  │ • Regression    │
                  │ • Priority      │
                  └────────┬────────┘
                           │
          ┌────────────────┼────────────────┐
          │                │                │
          ▼                ▼                ▼
    ┌───────────┐   ┌───────────┐   ┌───────────┐
    │governance/│   │ baseline/ │   │ autofix/  │
    │ ───────── │   │ ───────── │   │ ───────── │
    │ • Waivers │   │ • Manager │   │ • Safety  │
    │ • Debt    │   │ • Promote │   │ • Atomic  │
    │ • Gates   │   │ • Mask    │   │ • Rollbck │
    └─────┬─────┘   └─────┬─────┘   └─────┬─────┘
          │               │               │
          └───────────────┼───────────────┘
                          │
                          ▼
                ┌─────────────────┐
                │    reports/     │
                │ ─────────────── │
                │ • JSON          │
                │ • Markdown      │
                │ • HTML          │
                │ • PR Comment    │
                │ • CopyReporter  │
                └────────┬────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │          OUTPUT               │
         │ • Review reports              │
         │ • PR comments                 │
         │ • Baseline artifacts          │
         │ • Autofix commits             │
         └───────────────────────────────┘


   All modules depend on:
   ┌────────────────────────────────────────────────────────────────────────┐
   │  types/           │  core/                 │  code-awareness/         │
   │  ──────────────── │  ────────────────────  │  ────────────────────    │
   │  Zod schemas for  │  ConfigLoader          │  Source correlation      │
   │  all data         │  StableId              │  Drift detection         │
   │  structures       │  LayoutExtractor       │  Tailwind mapping        │
   └────────────────────────────────────────────────────────────────────────┘
```

## Key Statistics

| Category | Count | Description |
|----------|-------|-------------|
| **Modules** | 18 | Core functional modules |
| **Agents** | 9 | AI agents (4 visual + 4 copy + 1 page design) |
| **Checkers** | 6 | Quality checkers |
| **Report Types** | 8 | Output formats |
| **Type Files** | 15 | Zod schema definitions |
| **CLI Commands** | 5 | Entry point commands |
| **UI Components** | 10+ | Page designer components |

## File Structure

```
designforge/
├── README.md            # Usage guide and quick start
├── ARCHITECTURE.md      # This file - system overview
├── lib/
│   ├── agents/          # AI agent implementations
│   │   ├── page-review-agent.ts
│   │   ├── site-context-agent.ts
│   │   ├── page-optimization-agent.ts
│   │   ├── enhanced-critique-agent.ts
│   │   ├── page-copy-agent.ts          # Copywriting analysis
│   │   ├── site-messaging-agent.ts     # Brand voice synthesis
│   │   ├── copy-recommendations-agent.ts
│   │   ├── copywriting-proposal-agent.ts
│   │   ├── page-design-agent.ts        # NEW: Dynamic page designer
│   │   ├── agent-config.ts             # Model policy enforcement
│   │   └── prompts/
│   │       └── page-design.md          # Page design prompt template
│   ├── asset-generation/  # Gemini image/video generation (NEW)
│   │   ├── index.ts                    # Module exports
│   │   ├── model-constants.ts          # Model IDs & capabilities
│   │   ├── nano-banana-prompts.ts      # Image prompt templates
│   │   ├── veo-prompts.ts              # Video prompt templates
│   │   └── gemini-client.ts            # API client
│   ├── autofix/         # Auto-fix safety & execution
│   ├── baseline/        # Baseline management
│   ├── capture/         # Page capture & evidence
│   ├── checkers/        # Quality checkers
│   ├── code-awareness/  # Source correlation
│   ├── commands/        # CLI commands
│   ├── core/            # Core utilities
│   ├── diff/            # Visual diff engine
│   ├── governance/      # Quality gates
│   ├── orchestration/   # Claude runner & parallel exec
│   ├── reports/         # Report generators
│   ├── site-plan/       # Site planning tools
│   ├── synthesis/       # Issue analysis
│   ├── types/           # Type definitions
│   │   └── page-designer.ts              # NEW: Page designer types
│   ├── preview/         # Preview generation (NEW)
│   │   └── page-preview-generator.ts     # HTML/CSS preview generator
│   └── verification/    # Test runners
├── app/                 # Next.js App Router
│   ├── api/runs/[id]/pages/              # Page designer API routes
│   │   ├── route.ts                      # List/initialize pages
│   │   └── [pageId]/
│   │       ├── route.ts                  # Get/update page
│   │       ├── generate/route.ts         # Generate page design
│   │       ├── regenerate/route.ts       # Regenerate parts
│   │       ├── preview/route.ts          # Get preview HTML
│   │       ├── feedback/route.ts         # Manage feedback
│   │       └── approve/route.ts          # Approval workflow
│   └── components/                       # UI components
│       ├── PageDesignerDashboard.tsx     # Main dashboard
│       ├── PageDesignEditor.tsx          # Page editor with tabs
│       └── WorkflowDiagram.tsx           # Updated with new phases
├── __tests__/           # Test suites
│   └── asset-generation/  # Asset generation tests
└── qa/                  # Generated review reports
```

---

*Generated: 2026-01-21*
