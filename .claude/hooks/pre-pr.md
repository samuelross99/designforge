# Pre-PR Hook

Triggered before creating a pull request. Ensures comprehensive review and skill compliance.

## Required Checks (Blocking)

### 1. Code Review
Run `/code-review:code-review` on all changed files.
**Must pass:** No critical issues

### 2. TypeScript Compilation
```bash
npx tsc --noEmit
```
**Must pass:** No type errors

### 3. Skill Compliance Scan
For each changed file, validate against applicable skills:

| File Pattern | Required Skill Check |
|--------------|---------------------|
| `app/**/*.tsx` | vercel-react-best-practices |
| `remotion/**/*` | remotion |
| Marketing pages | copywriting, page-cro |

## Recommended Checks (Advisory)

### 4. PR Review Toolkit
Run `/pr-review-toolkit:review-pr` for comprehensive analysis:
- Code quality
- Test coverage gaps
- Silent failure detection
- Type design analysis

### 5. Frontend Excellence
For UI changes, run `/frontend-excellence:react`:
- Component architecture
- State management patterns
- Performance optimization opportunities

## Validation Script

```typescript
async function prePRValidation(changedFiles: string[]): Promise<ValidationResult> {
  const results: CheckResult[] = [];

  // 1. Categorize files
  const reactFiles = changedFiles.filter(f => f.endsWith('.tsx'));
  const agentFiles = changedFiles.filter(f => f.includes('lib/agents/'));
  const remotionFiles = changedFiles.filter(f => f.includes('remotion/'));

  // 2. Run skill-specific checks
  if (reactFiles.length > 0) {
    results.push(await checkReactBestPractices(reactFiles));
  }

  if (agentFiles.length > 0) {
    results.push(await checkAgentSkillIntegration(agentFiles));
  }

  if (remotionFiles.length > 0) {
    results.push(await checkRemotionPatterns(remotionFiles));
  }

  // 3. Aggregate results
  return {
    canProceed: results.every(r => r.passed || r.level === 'advisory'),
    blocking: results.filter(r => !r.passed && r.level === 'blocking'),
    warnings: results.filter(r => !r.passed && r.level === 'warning'),
    advisory: results.filter(r => r.level === 'advisory'),
  };
}
```

## PR Description Requirements

The PR description should include:
- [ ] Summary of changes
- [ ] Skills applied during development
- [ ] Any skill violations acknowledged with justification
- [ ] Test plan

## Integration

Add to `.github/workflows/pr-check.yml` or use hookify:
```yaml
on:
  pull_request:
    types: [opened, synchronize]

jobs:
  skill-compliance:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run skill compliance check
        run: npx ts-node scripts/pr-skill-check.ts
```
