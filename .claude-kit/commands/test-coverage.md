# /test-coverage Command

Analyze and improve test coverage.

## Usage

```
/test-coverage [path or scope]
```

## Examples

```
/test-coverage
/test-coverage lib/agents/
/test-coverage --threshold 80
```

## Behavior

1. Runs tests with coverage
2. Identifies uncovered code
3. Suggests tests to add
4. Prioritizes critical paths

## Commands

```bash
# Run with coverage
npm run test -- --coverage

# Specific path
npm run test -- --coverage lib/agents/
```

## Coverage Targets

| Category | Target | Priority |
|----------|--------|----------|
| Agents | 80% | High |
| Utilities | 90% | High |
| API Routes | 70% | Medium |
| Components | 60% | Medium |

## Output Format

```markdown
## Coverage Report

### Summary
| Category | Coverage | Target | Status |
|----------|----------|--------|--------|
| lib/agents/ | 75% | 80% | ⚠️ |
| lib/utils/ | 92% | 90% | ✓ |

### Uncovered Code

#### [file:lines]
**Type**: [function/branch/line]
**Suggested Test**:
```typescript
[test code]
```

### Recommendations
1. [Priority test to add]
2. [Coverage improvement]
```
