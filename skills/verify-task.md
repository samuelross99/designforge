# Skill: Verify Task

Verifies that an implementation task meets all acceptance criteria by running automated tests, static analysis, and safety checks.

## When to Use

Use this skill when you need to:
- Verify a task is complete before marking done
- Run acceptance tests for a specific task
- Check safety constraints are satisfied
- Generate completion reports
- Gate PR merges on task completion

## Prerequisites

- Completed task implementation
- Generated acceptance tests (from generate-acceptance-tests)
- Access to test runner and static analysis tools

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `task` | Task | Yes | The task to verify |
| `testSuite` | TestSuite | Yes | Generated acceptance tests |
| `mode` | 'quick' \| 'full' \| 'strict' | No | Verification depth (default: 'full') |
| `config` | VerificationConfig | No | Verification configuration |

### VerificationConfig Structure

```typescript
interface VerificationConfig {
  runTypecheck: boolean;          // Run tsc --noEmit (default: true)
  runLint: boolean;               // Run eslint (default: true)
  runTests: boolean;              // Run acceptance tests (default: true)
  runSafetyChecks: boolean;       // Run safety verification (default: true)
  coverageRequired: number;       // Minimum coverage (default: 80)
  failFast: boolean;              // Stop on first failure (default: false)
  timeout: number;                // Max verification time in ms
}
```

### Verification Modes

| Mode | Typecheck | Lint | Tests | Safety | Coverage |
|------|-----------|------|-------|--------|----------|
| `quick` | Yes | No | Unit only | Basic | No |
| `full` | Yes | Yes | All | Full | Yes |
| `strict` | Yes | Yes | All + visual | Full + audit | Yes (90%) |

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `result` | VerificationResult | Complete verification result |
| `passed` | boolean | Overall pass/fail |
| `report` | VerificationReport | Detailed verification report |

### VerificationResult Structure

```typescript
interface VerificationResult {
  taskId: string;
  passed: boolean;
  timestamp: string;
  duration: number;
  checks: CheckResult[];
  summary: VerificationSummary;
}

interface CheckResult {
  name: string;
  type: 'typecheck' | 'lint' | 'test' | 'safety' | 'coverage';
  passed: boolean;
  duration: number;
  output?: string;
  errors?: CheckError[];
}

interface CheckError {
  message: string;
  file?: string;
  line?: number;
  column?: number;
  severity: 'error' | 'warning';
  fixable: boolean;
  suggestedFix?: string;
}

interface VerificationSummary {
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  criticalFailures: number;
  warnings: number;
  coveragePercentage?: number;
}
```

## Step-by-Step Procedure

1. **Validate Inputs**
   ```typescript
   const task = TaskSchema.parse(input.task);
   const config = VerificationConfigSchema.parse(input.config || getDefaultConfig(input.mode));
   ```

2. **Run Typecheck**
   ```typescript
   if (config.runTypecheck) {
     const typecheckResult = await runTypecheck({
       files: getTaskFiles(task),
       strict: true,
     });

     checks.push({
       name: 'TypeScript Typecheck',
       type: 'typecheck',
       passed: typecheckResult.exitCode === 0,
       duration: typecheckResult.duration,
       errors: parseTypecheckErrors(typecheckResult.output),
     });

     if (config.failFast && !typecheckResult.passed) {
       return earlyExit(checks);
     }
   }
   ```

3. **Run Lint**
   ```typescript
   if (config.runLint) {
     const lintResult = await runLint({
       files: getTaskFiles(task),
       fix: false,  // Never auto-fix during verification
     });

     checks.push({
       name: 'ESLint',
       type: 'lint',
       passed: lintResult.errorCount === 0,
       duration: lintResult.duration,
       errors: lintResult.errors.map(toLintError),
     });
   }
   ```

4. **Run Acceptance Tests**
   ```typescript
   if (config.runTests) {
     const testResult = await runTests({
       testFiles: [testSuite.testFile],
       coverage: config.coverageRequired > 0,
       timeout: config.timeout,
     });

     checks.push({
       name: 'Acceptance Tests',
       type: 'test',
       passed: testResult.success,
       duration: testResult.duration,
       output: testResult.summary,
       errors: testResult.failures.map(toTestError),
     });
   }
   ```

5. **Run Safety Checks**
   ```typescript
   if (config.runSafetyChecks) {
     const safetyResults = await runSafetyChecks(task, {
       checkSecrets: true,
       checkHardcodedValues: true,
       checkDangerousPatterns: true,
     });

     for (const result of safetyResults) {
       checks.push({
         name: `Safety: ${result.name}`,
         type: 'safety',
         passed: result.passed,
         duration: result.duration,
         errors: result.violations.map(toSafetyError),
       });
     }
   }
   ```

6. **Check Coverage**
   ```typescript
   if (config.coverageRequired > 0 && testResult.coverage) {
     const coveragePassed = testResult.coverage.percentage >= config.coverageRequired;

     checks.push({
       name: 'Code Coverage',
       type: 'coverage',
       passed: coveragePassed,
       duration: 0,
       output: `Coverage: ${testResult.coverage.percentage}% (required: ${config.coverageRequired}%)`,
     });
   }
   ```

7. **Calculate Summary**
   ```typescript
   const summary: VerificationSummary = {
     totalChecks: checks.length,
     passedChecks: checks.filter(c => c.passed).length,
     failedChecks: checks.filter(c => !c.passed).length,
     criticalFailures: checks.filter(c => !c.passed && c.type !== 'lint').length,
     warnings: checks.flatMap(c => c.errors || []).filter(e => e.severity === 'warning').length,
     coveragePercentage: testResult?.coverage?.percentage,
   };
   ```

8. **Determine Overall Pass/Fail**
   ```typescript
   const passed = checks.every(check => {
     // All checks must pass in strict mode
     if (input.mode === 'strict') return check.passed;
     // In other modes, lint warnings are allowed
     if (check.type === 'lint') return check.errors?.every(e => e.severity === 'warning') ?? true;
     return check.passed;
   });
   ```

9. **Generate Report**
   ```typescript
   const report = generateVerificationReport({
     task,
     checks,
     summary,
     passed,
     recommendations: generateRecommendations(checks),
   });
   ```

10. **Return Results**
    ```typescript
    return {
      result: {
        taskId: task.id,
        passed,
        timestamp: new Date().toISOString(),
        duration: totalDuration,
        checks,
        summary,
      },
      passed,
      report,
    };
    ```

## Example Usage

```typescript
import { verifyTask } from 'designforge/lib/planning/task-verifier';

const task = loadTask('task-hero-component');
const testSuite = loadTestSuite(task.id);

const { passed, result, report } = await verifyTask({
  task,
  testSuite,
  mode: 'full',
  config: {
    runTypecheck: true,
    runLint: true,
    runTests: true,
    runSafetyChecks: true,
    coverageRequired: 80,
  },
});

if (passed) {
  console.log('Task verification PASSED');
  console.log(`  ${result.summary.passedChecks}/${result.summary.totalChecks} checks passed`);
  console.log(`  Coverage: ${result.summary.coveragePercentage}%`);
} else {
  console.log('Task verification FAILED');
  for (const check of result.checks.filter(c => !c.passed)) {
    console.log(`  FAILED: ${check.name}`);
    for (const error of check.errors || []) {
      console.log(`    - ${error.message}`);
      if (error.suggestedFix) {
        console.log(`      Fix: ${error.suggestedFix}`);
      }
    }
  }
}
```

## Safety Checks

The verification includes these mandatory safety checks:

| Check | Description | Failure Action |
|-------|-------------|----------------|
| No Secrets | Scan for API keys, tokens, passwords | Block completion |
| No Hardcoded Values | Check for magic numbers, hex colors | Block completion |
| No Dangerous Patterns | Check for unsafe DOM manipulation patterns | Block completion |
| Atomic Changes | Verify single-purpose commit | Warn |
| Test Isolation | Ensure tests don't have side effects | Block completion |

### Safety Check Categories

The safety checker scans for:

1. **Exposed Secrets**: API keys, passwords, tokens, private keys in source code
2. **Hardcoded Values**: Hex colors (should use design tokens), pixel values (should use spacing scale), RGB colors
3. **Dangerous Patterns**: Unsafe code execution, direct DOM string injection, document manipulation methods that bypass sanitization

Files in test/mock/fixture directories are excluded from hardcoded value checks.

## Completion Criteria

A task is verified as complete when:

1. **Typecheck**: `npm run typecheck` exits with code 0
2. **Lint**: `npm run lint` has no errors (warnings allowed in non-strict)
3. **Tests**: All acceptance tests pass
4. **Coverage**: Coverage meets or exceeds threshold
5. **Safety**: All safety checks pass (no critical violations)

## Determinism Guarantees

This skill ensures deterministic output by:
- Running checks in consistent order
- Sorting errors by file then line number
- Using stable error message formatting
- Consistent timing measurements
- Reproducible coverage calculations

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `TestSuiteNotFound` | Missing test file | Run generate-acceptance-tests |
| `TypecheckTimeout` | Typecheck took too long | Increase timeout or check for loops |
| `CoverageUnavailable` | Coverage tool not configured | Configure vitest coverage |

## Related Skills

- [generate-acceptance-tests](./generate-acceptance-tests.md) - Creates tests to verify
- [generate-implementation-plan](./generate-implementation-plan.md) - Creates tasks with criteria
- [safe-autofix-task](./safe-autofix-task.md) - Fixes verification failures
