# Workflow Phase Hooks

Hooks triggered at each phase of the DesignForge 9-phase review pipeline.

## Phase Hook Points

### Phase 1: Page Review
**Pre-hook:** Validate screenshot availability
**Post-hook:** Verify PageReviewOutput schema compliance
**Skills:** web-design-guidelines
**Plugins:** `/frontend-excellence:ui`

### Phase 1C: Copy Analysis
**Pre-hook:** Load copywriting skills
**Post-hook:** Verify copy inventory completeness
**Skills:** copywriting, copy-editing

### Phase 2: Site Context Synthesis
**Pre-hook:** Validate all page reviews available
**Post-hook:** Check cross-page consistency analysis
**Skills:** (none - synthesis phase)

### Phase 2C: Site Messaging Synthesis
**Pre-hook:** Load marketing psychology
**Post-hook:** Verify messaging consistency report
**Skills:** marketing-psychology, copywriting

### Phase 3: Page Optimization
**Pre-hook:** Load React best practices
**Post-hook:** Validate optimization recommendations
**Skills:** vercel-react-best-practices (async-*, bundle-*)
**Plugins:** `/frontend-excellence:frontend`, `/data-intelligence:analytics`

### Phase 3C: Copy Recommendations
**Pre-hook:** Load CRO skills
**Post-hook:** Verify recommendation priorities
**Skills:** page-cro, copywriting
**Plugins:** `/data-intelligence:analytics`, `/data-intelligence:timeseries`

### Phase 4: Enhanced Critique
**Pre-hook:** Load web design guidelines, validate depth mode
**Post-hook:** Verify all 17 critique sections complete
**Skills:** web-design-guidelines, vercel-react-best-practices
**Plugins:** `/frontend-excellence:react`, `/pr-review-toolkit:review-pr`

### Phase 5: Implementation Planning
**Pre-hook:** Validate all critique data available
**Post-hook:** Verify implementation plan structure
**Skills:** (none - planning phase)

### Phase 6: Acceptance Test Generation
**Pre-hook:** Load test patterns
**Post-hook:** Validate test coverage
**Skills:** (none - testing phase)

### Phase 7: Page Design Generation
**Pre-hook:** Load ALL relevant skills based on page type
**Post-hook:** Validate PageDesignSpec completeness
**Skills:** vercel-react-best-practices, web-design-guidelines, remotion (conditional)
**Plugins:** `/frontend-excellence:ui`, `/frontend-excellence:frontend`

### Phase 8: Developer Handoff
**Pre-hook:** Load FULL React best practices
**Post-hook:** Validate handoff completeness, check code patterns
**Skills:** vercel-react-best-practices (ALL), remotion (conditional)
**Plugins:** `/frontend-excellence:react`, `/frontend-excellence:state`, `/code-review:code-review`

### Phase 9: Export
**Pre-hook:** Validate all outputs ready
**Post-hook:** Generate final report
**Skills:** (none - export phase)

## Implementation in WorkflowOrchestrator

```typescript
// lib/orchestration/workflow-orchestrator.ts

async executePhase(phase: WorkflowPhase, context: PhaseContext): Promise<PhaseResult> {
  // Pre-phase hook
  const preHookResult = await this.runPrePhaseHook(phase, context);
  if (!preHookResult.canProceed) {
    throw new PhaseBlockedError(phase, preHookResult.reason);
  }

  // Load phase-specific skills
  const skills = await this.loadPhaseSkills(phase, context);
  context.skillContext = skills;

  // Execute phase
  const result = await this.phaseExecutors[phase](context);

  // Post-phase hook
  await this.runPostPhaseHook(phase, result);

  return result;
}

private getPhaseSkills(phase: WorkflowPhase): SkillReference[] {
  const phaseSkillMap: Record<WorkflowPhase, string[]> = {
    'page-review': ['web-design-guidelines'],
    'copy-analysis': ['copywriting', 'copy-editing'],
    'site-context': [],
    'site-messaging': ['marketing-psychology', 'copywriting'],
    'optimization': ['vercel-react-best-practices'],
    'copy-recommendations': ['page-cro', 'copywriting'],
    'critique': ['web-design-guidelines', 'vercel-react-best-practices'],
    'planning': [],
    'testing': [],
    'design': ['vercel-react-best-practices', 'web-design-guidelines', 'remotion'],
    'handoff': ['vercel-react-best-practices', 'remotion'],
    'export': [],
  };

  return phaseSkillMap[phase].map(name => DEFAULT_SKILLS.find(s => s.name === name)!);
}

private getPhasePlugins(phase: WorkflowPhase): string[] {
  const phasePluginMap: Record<WorkflowPhase, string[]> = {
    'page-review': ['/frontend-excellence:ui'],
    'copy-analysis': [],
    'site-context': [],
    'site-messaging': ['/data-intelligence:analytics'],
    'optimization': ['/frontend-excellence:frontend', '/data-intelligence:analytics'],
    'copy-recommendations': ['/data-intelligence:analytics', '/data-intelligence:timeseries'],
    'critique': ['/frontend-excellence:react', '/pr-review-toolkit:review-pr'],
    'planning': [],
    'testing': [],
    'design': ['/frontend-excellence:ui', '/frontend-excellence:frontend'],
    'handoff': ['/frontend-excellence:react', '/frontend-excellence:state', '/code-review:code-review'],
    'export': [],
  };

  return phasePluginMap[phase];
}
```

## Determinism Guarantees

Each phase hook ensures:
1. **Input Validation:** Required data from previous phases is present
2. **Skill Loading:** Correct skills are injected for the phase
3. **Output Validation:** Phase output matches expected schema
4. **Logging:** Metrics captured for debugging and optimization
