# Git Workflow Rules

## Branch Naming

```
feature/short-description
fix/issue-description
refactor/what-changed
docs/what-documented
```

Examples:
- `feature/analytics-dashboard`
- `fix/agent-timeout`
- `refactor/skill-loader`
- `docs/update-readme`

## Commit Messages

Use conventional commits format:

```
<type>(<scope>): <subject>

[optional body]

[optional footer]
```

### Types

| Type | When to Use |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, no code change |
| `refactor` | Code change that neither fixes nor adds |
| `perf` | Performance improvement |
| `test` | Adding tests |
| `chore` | Build process, tooling |

### Examples

```
feat(agents): add SEO optimizer agent

Implements new agent for SEO analysis and recommendations.
Uses copywriting and page-cro skills.
```

```
fix(api): handle missing url parameter

- Add validation before processing
- Return 400 status for invalid requests
```

```
refactor(orchestration): extract skill loading

Move skill loading logic to dedicated SkillLoader class
for better testability and reuse.
```

## Pull Requests

### Title Format
```
[Type] Short description
```

Examples:
- `[Feature] Add analytics dashboard`
- `[Fix] Resolve agent timeout issue`
- `[Refactor] Extract skill loading`

### PR Description Template

```markdown
## Summary
[Brief description of changes]

## Changes
- [Change 1]
- [Change 2]

## Testing
- [ ] Unit tests added/updated
- [ ] E2E tests pass
- [ ] Manual testing completed

## Screenshots
[If UI changes]
```

## Pre-commit Checks

Before committing:

```bash
npm run typecheck   # No type errors
npm run test        # Tests pass
npm run test:e2e    # E2E tests pass
```

## Protected Branches

- `main` - Production-ready code
- `develop` - Integration branch (if used)

Never force push to protected branches.

## Merge Strategy

- Squash merge for feature branches
- Keep meaningful commit history
- Delete branch after merge
