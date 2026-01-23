# Skill: Synthesize and Prioritize

Aggregates issues from multiple sources, deduplicates across breakpoints, applies business rules for prioritization, and produces actionable reports.

## When to Use

Use this skill when you need to:
- Combine checker results from multiple pages/breakpoints
- Deduplicate issues that appear across viewports
- Prioritize issues for maximum impact
- Generate reports for different audiences (dev, PM, exec)
- Apply waivers and known-debt filtering

## Prerequisites

- Checker results from run-deterministic-checks
- Diff results from compute-diff-and-regions (optional)
- Code context from code-correlate-issue (optional)
- Waiver configuration (optional)

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `checkerResults` | CheckerResult[] | Yes | Results from all checkers |
| `diffResults` | DiffResult[] | No | Visual diff results |
| `codeContexts` | Map<string, CodeContext> | No | Code correlations by issue ID |
| `waivers` | Waiver[] | No | Active issue waivers |
| `config` | SynthesisConfig | No | Prioritization configuration |

### Prioritization Factors

| Factor | Weight | Description |
|--------|--------|-------------|
| Severity | 40% | Issue severity (critical → low) |
| Category | 20% | Issue category (a11y, seo, ux, etc.) |
| Page Priority | 15% | Page importance (landing > detail) |
| Regression | 15% | Is this a new regression? |
| Affected Users | 10% | Estimated user impact |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `synthesizedIssues` | SynthesizedIssue[] | Deduplicated, prioritized issues |
| `summary` | SynthesisSummary | Aggregate statistics |
| `report` | ReviewReport | Complete report structure |
| `qualityGate` | QualityGateResult | Pass/fail determination |

### SynthesizedIssue Structure

```typescript
interface SynthesizedIssue {
  stableId: string;             // Primary stable ID
  relatedIds: string[];         // IDs of duplicates
  priority: number;             // Computed priority score
  severity: Severity;           // Highest severity among duplicates
  category: string;             // Issue category
  message: string;              // Synthesized message
  affectedBreakpoints: string[];// All affected breakpoints
  affectedPages: string[];      // All affected pages
  codeContext?: CodeContext;    // Source code reference
  suggestedFix?: FixSuggestion; // Auto-fix if available
  status: 'new' | 'regression' | 'known' | 'waived';
}
```

## Step-by-Step Procedure

1. **Flatten All Issues**
   ```typescript
   const allIssues: DetectedIssue[] = checkerResults.flatMap(r => r.issues);
   ```

2. **Group by Tier-2 Fingerprint**
   ```typescript
   // Tier-2 groups issues that are "same problem, different location"
   const groups = groupBy(allIssues, issue =>
     generateTier2Fingerprint(issue)
   );
   ```

3. **Deduplicate Within Groups**
   ```typescript
   const deduped: SynthesizedIssue[] = [];

   for (const [fingerprint, issues] of groups) {
     const synthesized = synthesizeGroup(issues, {
       // Keep highest severity
       severity: maxSeverity(issues),
       // Collect all affected breakpoints
       breakpoints: unique(issues.map(i => i.breakpoint)),
       // Collect all affected pages
       pages: unique(issues.map(i => i.url)),
       // Use best evidence (prefer desktop, then first found)
       evidence: selectBestEvidence(issues),
     });

     deduped.push(synthesized);
   }
   ```

4. **Apply Waivers**
   ```typescript
   for (const issue of deduped) {
     const waiver = findMatchingWaiver(issue, waivers);
     if (waiver && !isExpired(waiver)) {
       issue.status = 'waived';
       issue.waiverReason = waiver.reason;
     }
   }
   ```

5. **Detect Regressions**
   ```typescript
   if (baseline) {
     for (const issue of deduped) {
       const wasResolved = baseline.resolvedIssues.has(issue.stableId);
       if (wasResolved) {
         issue.status = 'regression';
         issue.regressionInfo = {
           resolvedIn: baseline.version,
           reintroducedIn: current.version,
         };
       }
     }
   }
   ```

6. **Calculate Priority Scores**
   ```typescript
   for (const issue of deduped) {
     issue.priority = calculatePriority({
       severity: issue.severity,
       category: issue.category,
       isRegression: issue.status === 'regression',
       pageType: getPageType(issue.affectedPages[0]),
       affectedBreakpoints: issue.affectedBreakpoints.length,
       codeContext: codeContexts.get(issue.stableId),
     });
   }
   ```

7. **Sort by Priority**
   ```typescript
   deduped.sort((a, b) => {
     // Primary: priority score (higher first)
     if (a.priority !== b.priority) return b.priority - a.priority;
     // Secondary: stable ID for determinism
     return a.stableId.localeCompare(b.stableId);
   });
   ```

8. **Generate Summary**
   ```typescript
   const summary: SynthesisSummary = {
     total: deduped.length,
     bySeverity: countBy(deduped, 'severity'),
     byCategory: countBy(deduped, 'category'),
     byStatus: countBy(deduped, 'status'),
     regressionCount: deduped.filter(i => i.status === 'regression').length,
     waivedCount: deduped.filter(i => i.status === 'waived').length,
     topIssues: deduped.slice(0, 10),
   };
   ```

9. **Evaluate Quality Gate**
   ```typescript
   const gateResult = evaluateQualityGate(deduped, config.qualityGate);
   // Returns pass/fail based on mode (smoke/review/audit)
   ```

10. **Build Report**
    ```typescript
    const report: ReviewReport = {
      summary,
      issues: deduped,
      qualityGate: gateResult,
      metadata: {
        timestamp: new Date().toISOString(),
        duration: totalDuration,
        config: sanitizedConfig,
      },
    };
    ```

## Example Usage

```typescript
import { synthesizeResults } from 'designforge/lib/synthesis';

const { synthesizedIssues, summary, qualityGate } = await synthesizeResults({
  checkerResults: allCheckerResults,
  diffResults: visualDiffResults,
  codeContexts: correlatedContexts,
  waivers: activeWaivers,
  config: {
    qualityGate: { mode: 'review' },
    prioritization: { regressionBoost: 1.5 },
  },
});

console.log(`Synthesis complete: ${summary.total} unique issues`);
console.log(`Quality gate: ${qualityGate.passed ? 'PASSED' : 'FAILED'}`);

// Top 5 issues
for (const issue of synthesizedIssues.slice(0, 5)) {
  console.log(`[${issue.priority.toFixed(1)}] ${issue.message}`);
  console.log(`  Status: ${issue.status}, Severity: ${issue.severity}`);
  console.log(`  Affects: ${issue.affectedBreakpoints.join(', ')}`);
}
```

## Determinism Guarantees

This skill ensures deterministic output by:
- Grouping by tier-2 fingerprint (normalized inputs)
- Deterministic severity/evidence selection rules
- Sorted output by priority then stable ID
- Consistent waiver matching logic
- Reproducible priority calculations

## Quality Gate Modes

| Mode | Behavior | Fails On |
|------|----------|----------|
| `smoke` | Quick check, deterministic only | Critical blockers |
| `review` | Standard PR check | Regressions + critical issues |
| `audit` | Full audit, never hard-fails | Reports release gate status |

## Priority Score Calculation

```
priority = (severityScore * 0.4) +
           (categoryScore * 0.2) +
           (pagePriorityScore * 0.15) +
           (regressionBonus * 0.15) +
           (affectedUsersScore * 0.1)

Where:
  severityScore: critical=100, high=75, medium=50, low=25
  categoryScore: a11y=100, seo=75, ux=50, quality=25
  pagePriorityScore: landing=100, content=75, listing=50, utility=25
  regressionBonus: regression=100, new=50, known=25, waived=0
  affectedUsersScore: Estimated based on page traffic/importance
```

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `EmptyResults` | No issues to synthesize | Return empty summary |
| `WaiverParseError` | Invalid waiver format | Log warning, continue |
| `PriorityConfigError` | Invalid weights | Use defaults |

## Related Skills

- [run-deterministic-checks](./run-deterministic-checks.md) - Generate issues to synthesize
- [compute-diff-and-regions](./compute-diff-and-regions.md) - Visual diff inputs
- [code-correlate-issue](./code-correlate-issue.md) - Code context for prioritization
