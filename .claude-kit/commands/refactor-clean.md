# /refactor-clean Command

Refactor code following project skills and patterns.

## Usage

```
/refactor-clean [path or scope]
```

## Examples

```
/refactor-clean lib/agents/copy-agent.ts
/refactor-clean the duplicated fetch logic
/refactor-clean magic values in config
```

## Behavior

1. Analyzes code for smells
2. Applies refactoring patterns
3. Ensures skill compliance
4. Maintains test coverage
5. Verifies no regressions

## Agent

Uses: `refactor-cleaner.md`

## Skills Applied

- `vercel-react-best-practices`

## Common Refactoring Types

| Type | When to Use |
|------|-------------|
| Extract Function | Long functions |
| Extract Component | Complex JSX |
| Simplify Conditionals | Nested if/else |
| Replace Magic Values | Hardcoded numbers/strings |
| Consolidate Duplicate | Repeated code |

## Verification Steps

```bash
npm run test       # Tests pass
npm run typecheck  # No type errors
npm run build      # Build succeeds
```

## Output Format

```markdown
## Refactoring Report: [Scope]

### Summary
- **Files Modified**: [count]
- **Lines Changed**: [+added/-removed]
- **Code Smells Fixed**: [list]

### Changes

#### [File Path]
**Refactoring**: [Type]
**Before**: [code]
**After**: [code]
**Rationale**: [why]

### Verification
- [x] Tests pass
- [x] No type errors
```
