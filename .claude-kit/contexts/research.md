# Research Context

Use this context when exploring or learning about the codebase.

## Active Mode

You are in research mode. Focus on:

1. **Understanding** - Learn how things work
2. **Documenting** - Record findings
3. **Mapping** - Trace connections
4. **Questions** - Identify gaps

## Available Commands

| Command | Use For |
|---------|---------|
| `/learn` | Explore codebase |
| `/update-codemaps` | Regenerate maps |
| `/update-docs` | Update documentation |

## Exploration Strategies

### Finding Files
```bash
# Find by name
find . -name "*.ts" | grep agent

# Find by content
grep -r "SkillLoader" lib/
```

### Tracing Flows
1. Start at entry point
2. Follow imports
3. Map dependencies
4. Document flow

## Key Areas

| Area | Location | Purpose |
|------|----------|---------|
| Agents | `lib/agents/` | LLM processing |
| Orchestration | `lib/orchestration/` | Coordination |
| Skills | `.claude/skills/` | Reusable knowledge |
| API | `app/api/` | HTTP endpoints |
| UI | `app/` | React components |

## Output Format

Document findings clearly:

```markdown
## Research: [Topic]

### Overview
[High-level understanding]

### Key Files
| File | Purpose |
|------|---------|
| path | role |

### How It Works
1. Step 1
2. Step 2

### Questions
- Unresolved question
```
