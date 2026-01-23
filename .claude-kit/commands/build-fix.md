# /build-fix Command

Fix TypeScript and build errors.

## Usage

```
/build-fix
```

## Behavior

1. Runs `npm run typecheck`
2. Parses error output
3. Identifies root causes
4. Applies targeted fixes
5. Verifies resolution

## Agent

Uses: `build-error-resolver.md`

## Common Error Types

| Code | Type | Common Fix |
|------|------|------------|
| TS2304 | Cannot find name | Add import |
| TS2345 | Type mismatch | Fix types or add guard |
| TS2339 | Property missing | Add to type or optional chain |
| TS7006 | Implicit any | Add type annotation |

## Commands Used

```bash
# Type check
npm run typecheck

# Full build
npm run build

# Next.js build
npm run build:dashboard
```

## Output Format

```markdown
## Build Error Resolution

### Error Summary
- **Errors Found**: [count]
- **Files Affected**: [list]

### Fixes Applied

#### Error 1: [Code] in [file:line]
- **Message**: [error]
- **Fix**: [what was changed]

### Verification
```bash
npm run typecheck
# ✓ No errors
```
```
