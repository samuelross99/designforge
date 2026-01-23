# /code-review Command

Review code for quality, patterns, and best practices.

## Usage

```
/code-review [path or description]
```

## Examples

```
/code-review lib/agents/
/code-review recent changes
/code-review the new analytics component
```

## Behavior

1. Identifies code to review
2. Checks against project skills
3. Finds potential issues
4. Suggests improvements
5. Highlights what's done well

## Agent

Uses: `code-reviewer.md`

## Skills Applied

- `vercel-react-best-practices`
- `web-design-guidelines`

## Review Categories

| Priority | Category | Examples |
|----------|----------|----------|
| Critical | Security | XSS, injection, secrets |
| Critical | Type Safety | No `any`, proper types |
| High | Performance | Waterfalls, bundle size |
| High | Accessibility | ARIA, keyboard |
| Medium | Consistency | Patterns, naming |
| Medium | Documentation | Complex logic |

## Output Format

```markdown
## Code Review: [Scope]

### Summary
[Overall assessment]

### Critical Issues
- [ ] **[Issue]**: [Description]
  - Fix: [Suggested fix]

### Suggestions
- [Category]: [Suggestion]

### Positive Notes
- [What was done well]

### Checklist
- [x] [Passing item]
- [ ] [Failing item]
```
