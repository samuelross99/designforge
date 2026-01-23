# /learn Command

Explore and understand the codebase.

## Usage

```
/learn [topic or question]
```

## Examples

```
/learn how agents work
/learn the orchestration flow
/learn where skills are loaded
/learn what happens during Phase 7
```

## Behavior

1. Analyzes question context
2. Searches relevant files
3. Traces code paths
4. Explains with examples
5. Points to key files

## Exploration Strategies

### Finding Patterns

```bash
# Find all agents
ls lib/agents/

# Find skill references
grep -r "skillLoader" lib/

# Find phase handlers
grep -r "Phase" lib/orchestration/
```

### Tracing Flows

1. Start from entry point
2. Follow imports
3. Identify key functions
4. Document data flow

## Key Codebase Areas

| Area | Location | Purpose |
|------|----------|---------|
| Agents | `lib/agents/` | LLM-powered processing |
| Orchestration | `lib/orchestration/` | Phase coordination |
| Skills | `.claude/skills/` | Reusable knowledge |
| API | `app/api/` | HTTP endpoints |
| Pages | `app/` | UI components |

## Output Format

```markdown
## Learning: [Topic]

### Overview
[High-level explanation]

### Key Files
| File | Purpose |
|------|---------|
| [path] | [role] |

### How It Works
1. [Step 1]
2. [Step 2]
3. [Step 3]

### Code Example
```typescript
// [file:line]
[relevant code]
```

### Related Topics
- [Topic 1] - see [file]
- [Topic 2] - see [file]
```
