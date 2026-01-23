# /tdd Command

Start a test-driven development workflow.

## Usage

```
/tdd [feature description]
```

## Examples

```
/tdd Add URL validation utility
/tdd Create analytics chart component
/tdd Build agent skill injection
```

## Behavior

1. Writes failing test first
2. Guides minimal implementation to pass
3. Suggests refactoring while green
4. Iterates until feature complete

## Agent

Uses: `tdd-guide.md`

## Workflow

### Red Phase
```bash
npm run test -- --watch path/to/file.test.ts
# Test fails as expected
```

### Green Phase
```bash
# Implement minimum code to pass
npm run test
# Test passes
```

### Refactor Phase
```bash
npm run test      # Still passes
npm run typecheck # No type errors
```

## Test Locations

| Type | Location | Command |
|------|----------|---------|
| Unit | `*.test.ts` | `npm run test` |
| E2E | `e2e/*.spec.ts` | `npm run test:e2e` |

## Output Format

```markdown
## TDD Session: [Feature]

### Test 1: [Description]

**Write first:**
```typescript
[test code]
```

**Expected failure:**
```
[error message]
```

**Minimal implementation:**
```typescript
[implementation]
```
```
