# Skill: Run Deterministic Checks

Executes accessibility, SEO, and UX checkers against a page and produces structured, reproducible issue reports.

## When to Use

Use this skill when you need to:
- Run accessibility audits (axe-core, contrast, touch targets)
- Check SEO compliance (meta tags, headings, structured data)
- Validate UX patterns (heading hierarchy, console errors)
- Generate issue reports with stable identifiers

## Prerequisites

- Playwright page context with loaded content
- Evidence pack from capture-and-stabilize skill
- Checker configuration defined in designforge config

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `page` | Page | Yes | Playwright page object with loaded content |
| `evidencePack` | EvidencePack | Yes | Evidence pack from capture |
| `checkers` | string[] | No | Checkers to run (default: all enabled) |
| `config` | CheckerConfig | No | Override checker configuration |

### Available Checkers

| Checker | Description | Category |
|---------|-------------|----------|
| `axe` | axe-core accessibility violations | Accessibility |
| `contrast` | WCAG 2.1 contrast ratio validation | Accessibility |
| `touch-target` | Interactive element size checks | UX |
| `heading` | Heading hierarchy validation | SEO/A11y |
| `seo` | Meta tags and structured data | SEO |
| `console` | Console error detection | Quality |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `results` | CheckerResult[] | Results from each checker |
| `issues` | DetectedIssue[] | All detected issues with stable IDs |
| `summary` | CheckerSummary | Aggregate counts by severity |
| `duration` | number | Total check duration in ms |

### Issue Structure

```typescript
interface DetectedIssue {
  stableId: string;           // Deterministic fingerprint
  checker: string;            // Source checker name
  ruleId: string;             // Rule identifier
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;           // Issue category
  selector: string;           // CSS selector to element
  bounds?: BoundingBox;       // Element position
  message: string;            // Human-readable description
  help?: string;              // Remediation guidance
  wcag?: WCAGInfo;           // WCAG criterion if applicable
  evidence: IssueEvidence;    // Supporting evidence
}
```

## Step-by-Step Procedure

1. **Initialize Checker Registry**
   ```typescript
   const checkers = getEnabledCheckers(config, requestedCheckers);
   ```

2. **Run Each Checker**
   ```typescript
   const results: CheckerResult[] = [];

   for (const checker of checkers) {
     const startTime = Date.now();
     try {
       const result = await checker.check(page, evidencePack);
       results.push({
         checker: checker.name,
         issues: result.issues,
         duration: Date.now() - startTime,
         error: null,
       });
     } catch (error) {
       results.push({
         checker: checker.name,
         issues: [],
         duration: Date.now() - startTime,
         error: error.message,
       });
     }
   }
   ```

3. **Normalize Issues**
   ```typescript
   const allIssues = results.flatMap(r => r.issues);
   const normalizedIssues = allIssues.map(issue =>
     normalizeIssue(issue, evidencePack)
   );
   ```

4. **Generate Stable IDs**
   ```typescript
   for (const issue of normalizedIssues) {
     issue.stableId = generateStableId({
       checker: issue.checker,
       ruleId: issue.ruleId,
       selector: issue.selector,
       url: evidencePack.url,
     });
   }
   ```

5. **Sort Deterministically**
   ```typescript
   normalizedIssues.sort((a, b) => {
     // Sort by severity, then by stableId for determinism
     const severityOrder = ['critical', 'high', 'medium', 'low'];
     const severityDiff = severityOrder.indexOf(a.severity) -
                          severityOrder.indexOf(b.severity);
     if (severityDiff !== 0) return severityDiff;
     return a.stableId.localeCompare(b.stableId);
   });
   ```

6. **Generate Summary**
   ```typescript
   const summary = {
     total: normalizedIssues.length,
     critical: normalizedIssues.filter(i => i.severity === 'critical').length,
     high: normalizedIssues.filter(i => i.severity === 'high').length,
     medium: normalizedIssues.filter(i => i.severity === 'medium').length,
     low: normalizedIssues.filter(i => i.severity === 'low').length,
     byChecker: groupBy(normalizedIssues, 'checker'),
   };
   ```

7. **Return Results**
   - Return checker results, normalized issues, and summary
   - Include total duration for performance tracking

## Example Usage

```typescript
import { runAllCheckers } from 'designforge/lib/checkers';

const { results, issues, summary } = await runAllCheckers(
  page,
  evidencePack,
  ['axe', 'contrast', 'heading', 'seo']
);

console.log(`Found ${summary.total} issues:`);
console.log(`  Critical: ${summary.critical}`);
console.log(`  High: ${summary.high}`);
console.log(`  Medium: ${summary.medium}`);
console.log(`  Low: ${summary.low}`);

// Issues have stable IDs for tracking across runs
for (const issue of issues) {
  console.log(`[${issue.severity}] ${issue.stableId}: ${issue.message}`);
}
```

## Determinism Guarantees

This skill ensures deterministic output by:
- Running checkers in consistent order
- Generating stable IDs based on normalized inputs
- Sorting issues by severity then stable ID
- Capturing exact element positions at check time
- Using deterministic string hashing (SHA-256)

## Severity Mapping

| Source | Critical | High | Medium | Low |
|--------|----------|------|--------|-----|
| axe-core | critical | serious | moderate | minor |
| Contrast | <3:1 ratio | <4.5:1 normal | <3:1 large | Info |
| Touch Target | N/A | <32px | <44px | >44px warning |
| Heading | Missing H1 | Skipped levels | Multiple H1 | Order warning |
| SEO | Missing title | Missing desc | OG missing | Length warning |

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `CheckerTimeout` | Checker exceeded time limit | Increase timeout or simplify page |
| `InjectionError` | Failed to inject checker script | Verify page context is valid |
| `ElementNotFound` | Referenced element no longer exists | Re-capture before checking |

## Related Skills

- [capture-and-stabilize](./capture-and-stabilize.md) - Prepare pages for checking
- [synthesize-and-prioritize](./synthesize-and-prioritize.md) - Aggregate and rank issues
- [code-correlate-issue](./code-correlate-issue.md) - Link issues to source code
