# Review Context

Use this context when reviewing code or PRs.

## Active Mode

You are in review mode. Focus on:

1. **Quality** - Check code against standards
2. **Security** - Identify vulnerabilities
3. **Performance** - Spot anti-patterns
4. **Consistency** - Ensure pattern adherence

## Available Commands

| Command | Use For |
|---------|---------|
| `/code-review` | Review code changes |
| `/test-coverage` | Check test coverage |
| `/e2e` | Run E2E tests |

## Review Checklist

### Critical
- [ ] No security vulnerabilities
- [ ] No hardcoded secrets
- [ ] Input validation present
- [ ] No request waterfalls

### High Priority
- [ ] Proper error handling
- [ ] Accessibility met
- [ ] Bundle size considered
- [ ] Tests added

### Medium Priority
- [ ] Follows project patterns
- [ ] Clear naming
- [ ] Documented complexity

## Skills Applied

- `vercel-react-best-practices`
- `web-design-guidelines`

## Output Format

Provide structured feedback:

```markdown
## Review: [Scope]

### Critical Issues
- [ ] Issue with fix

### Suggestions
- Suggestion

### Positive Notes
- What's good
```
