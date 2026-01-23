# Skill: Safe Autofix Task

Automatically fixes verification failures with strict safety constraints, ensuring all changes are reversible, tested, and committed atomically.

## When to Use

Use this skill when you need to:
- Auto-fix lint errors and warnings
- Apply suggested fixes from verification
- Correct type errors with safe transformations
- Fix failing tests with deterministic solutions
- Apply design token corrections

## Prerequisites

- Verification result with fixable errors (from verify-task)
- Git repository with clean working tree
- Access to code transformation tools

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `task` | Task | Yes | The task being fixed |
| `verificationResult` | VerificationResult | Yes | Verification result with errors |
| `fixScope` | 'lint' \| 'type' \| 'test' \| 'all' | No | Types of fixes to apply (default: 'all') |
| `config` | AutofixConfig | No | Autofix configuration |

### AutofixConfig Structure

```typescript
interface AutofixConfig {
  dryRun: boolean;                // Preview fixes without applying (default: false)
  commitAfterFix: boolean;        // Auto-commit fixes (default: true)
  maxFixAttempts: number;         // Max fix iterations (default: 3)
  allowedTransformations: string[]; // Permitted fix types
  blockedPaths: string[];         // Paths never to modify
}
```

### Default Blocked Paths

```typescript
const DEFAULT_BLOCKED_PATHS = [
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '**/secrets/**',
  '**/credentials/**',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
];
```

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `result` | AutofixResult | Complete autofix result |
| `fixesApplied` | Fix[] | List of applied fixes |
| `commitHash` | string \| null | Commit hash if committed |
| `remainingErrors` | CheckError[] | Errors that couldn't be fixed |

### AutofixResult Structure

```typescript
interface AutofixResult {
  taskId: string;
  success: boolean;
  fixesApplied: Fix[];
  fixesFailed: Fix[];
  commitHash: string | null;
  beforeState: string;      // Git ref before fixes
  afterState: string;       // Git ref after fixes
  rollbackCommand: string;  // Command to undo fixes
}

interface Fix {
  id: string;
  type: 'lint' | 'type' | 'test' | 'token' | 'format';
  file: string;
  line?: number;
  description: string;
  transformation: Transformation;
  applied: boolean;
  error?: string;
}

interface Transformation {
  type: 'replace' | 'insert' | 'delete' | 'move';
  original: string;
  replacement: string;
  confidence: number;  // 0-1, how confident in the fix
}
```

## Step-by-Step Procedure

1. **Validate Preconditions**
   ```typescript
   // Ensure clean git state
   const gitStatus = await execGit('status --porcelain');
   if (gitStatus.trim() !== '') {
     throw new Error('Working tree must be clean before autofix');
   }

   // Store rollback point
   const beforeState = await execGit('rev-parse HEAD');
   ```

2. **Filter Fixable Errors**
   ```typescript
   const fixableErrors = verificationResult.checks
     .flatMap(c => c.errors || [])
     .filter(e => e.fixable)
     .filter(e => !isBlockedPath(e.file, config.blockedPaths));
   ```

3. **Group Fixes by Type**
   ```typescript
   const fixesByType = groupBy(fixableErrors, 'type');
   // Order: lint → type → test → token
   const fixOrder = ['lint', 'type', 'test', 'token'];
   ```

4. **Apply Lint Fixes**
   ```typescript
   if (fixScope === 'all' || fixScope === 'lint') {
     const lintFixes = await applyLintFixes(fixesByType.lint, {
       eslintFix: true,
       prettierFix: true,
     });

     fixes.push(...lintFixes);
   }
   ```

5. **Apply Type Fixes**
   ```typescript
   if (fixScope === 'all' || fixScope === 'type') {
     const typeFixes = await applyTypeFixes(fixesByType.type, {
       // Only safe type transformations
       allowedTransforms: [
         'addMissingImport',
         'addMissingProperty',
         'fixMissingReturn',
         'addTypeAnnotation',
       ],
     });

     fixes.push(...typeFixes);
   }
   ```

6. **Apply Design Token Fixes**
   ```typescript
   const tokenFixes = await applyTokenFixes(fixesByType.token, {
     // Replace hardcoded values with design tokens
     colorTokens: loadColorTokens(),
     spacingTokens: loadSpacingTokens(),
     typographyTokens: loadTypographyTokens(),
   });

   fixes.push(...tokenFixes);
   ```

7. **Verify Fixes Didn't Break Anything**
   ```typescript
   const postFixVerification = await runQuickVerification(task);

   if (!postFixVerification.passed) {
     // Rollback if fixes introduced new errors
     await execGit(`reset --hard ${beforeState}`);
     throw new Error('Fixes introduced new errors, rolling back');
   }
   ```

8. **Commit Fixes Atomically**
   ```typescript
   if (config.commitAfterFix && fixes.length > 0) {
     const commitMessage = generateCommitMessage(fixes);

     await execGit('add -A');
     await execGit(`commit -m "${commitMessage}"`);

     commitHash = await execGit('rev-parse HEAD');
   }
   ```

9. **Generate Rollback Command**
   ```typescript
   const rollbackCommand = commitHash
     ? `git revert ${commitHash}`
     : `git reset --hard ${beforeState}`;
   ```

10. **Return Results**
    ```typescript
    return {
      result: {
        taskId: task.id,
        success: remainingErrors.length === 0,
        fixesApplied: fixes.filter(f => f.applied),
        fixesFailed: fixes.filter(f => !f.applied),
        commitHash,
        beforeState,
        afterState: await execGit('rev-parse HEAD'),
        rollbackCommand,
      },
      fixesApplied: fixes.filter(f => f.applied),
      commitHash,
      remainingErrors,
    };
    ```

## Example Usage

```typescript
import { safeAutofixTask } from 'designforge/lib/planning/autofix';

const verificationResult = await verifyTask({ task, testSuite, mode: 'full' });

if (!verificationResult.passed) {
  const { result, fixesApplied, remainingErrors } = await safeAutofixTask({
    task,
    verificationResult,
    fixScope: 'all',
    config: {
      dryRun: false,
      commitAfterFix: true,
      maxFixAttempts: 3,
    },
  });

  if (result.success) {
    console.log(`Applied ${fixesApplied.length} fixes`);
    console.log(`Commit: ${result.commitHash}`);
    console.log(`Rollback: ${result.rollbackCommand}`);
  } else {
    console.log(`${remainingErrors.length} errors remain unfixed:`);
    for (const error of remainingErrors) {
      console.log(`  - ${error.message}`);
    }
  }
}
```

## Safety Constraints

### NEVER Modify These Files

The autofix skill NEVER modifies:

| Category | Patterns | Reason |
|----------|----------|--------|
| Environment | `.env`, `.env.*` | Contains secrets |
| Keys | `*.pem`, `*.key` | Cryptographic material |
| Secrets | `**/secrets/**`, `**/credentials/**` | Sensitive data |
| Lock files | `package-lock.json`, `yarn.lock` | Dependency integrity |
| Config | `next.config.js`, `tailwind.config.ts` | Requires human review |

### Allowed Transformations

Only these transformations are permitted:

| Transformation | Description | Safety Level |
|----------------|-------------|--------------|
| `addMissingImport` | Add missing import statement | Safe |
| `addMissingProperty` | Add required property to object | Safe |
| `fixMissingReturn` | Add explicit return statement | Safe |
| `addTypeAnnotation` | Add TypeScript type annotation | Safe |
| `replaceHardcodedColor` | Replace hex with design token | Safe |
| `replaceHardcodedSpacing` | Replace px with spacing token | Safe |
| `fixLintError` | Apply ESLint auto-fix | Safe |
| `formatCode` | Apply Prettier formatting | Safe |

### Forbidden Transformations

These transformations are NEVER allowed:

- Modifying authentication logic
- Changing API endpoints or URLs
- Removing error handling
- Deleting test assertions
- Modifying security-related code
- Changing database queries
- Modifying file system operations

## Atomic Commits

Every autofix produces exactly one atomic commit:

```
fix(designforge): auto-fix lint and type errors for task-hero-component

Applied fixes:
- Added missing import for 'cn' utility
- Fixed missing return type annotation
- Replaced hardcoded #ffffff with bg-background
- Applied ESLint auto-fixes

Rollback: git revert <commit-hash>
```

## Rollback Procedure

If autofix causes issues:

```bash
# Option 1: Revert the commit
git revert <commit-hash>

# Option 2: Hard reset (if not pushed)
git reset --hard <before-state>

# Option 3: Interactive rebase (if multiple commits)
git rebase -i <before-state>
```

## Completion Criteria

Autofix is considered successful when:

1. All fixable errors have been addressed
2. Post-fix verification passes
3. Changes are committed atomically
4. Rollback command is available
5. No new errors were introduced

## Determinism Guarantees

This skill ensures deterministic output by:
- Applying fixes in consistent order (lint → type → token)
- Using stable transformation algorithms
- Generating reproducible commit messages
- Consistent file ordering in commits
- Deterministic token resolution

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `DirtyWorkingTree` | Uncommitted changes exist | Commit or stash changes |
| `FixIntroducedErrors` | Fix broke something | Automatic rollback |
| `BlockedPathModification` | Attempted to modify blocked file | Skip that fix |
| `MaxAttemptsExceeded` | Too many fix iterations | Manual intervention needed |

## Related Skills

- [verify-task](./verify-task.md) - Produces verification results to fix
- [generate-acceptance-tests](./generate-acceptance-tests.md) - Tests to verify fixes
- [generate-implementation-plan](./generate-implementation-plan.md) - Creates tasks to implement
