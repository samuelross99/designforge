# /plan Command

Create an implementation plan for a feature or task.

## Usage

```
/plan [description]
```

## Examples

```
/plan Add dark mode toggle to the dashboard
/plan Implement new analytics page with charts
/plan Refactor agent skill injection
```

## Behavior

1. Analyzes the codebase for context
2. Identifies affected files and components
3. Creates ordered task list with dependencies
4. Inserts approval gates at key decision points
5. Outputs Claude Tasks-compatible format

## Agent

Uses: `planner.md`

## Integration

For multi-phase work, use shared task list:

```bash
CLAUDE_CODE_TASK_LIST_ID=feature-$(date +%s) claude
```

## Output Format

```markdown
## Task Plan: [Feature Name]

### Context
[Codebase analysis summary]

### Tasks
1. [Task 1] (effort: small/medium/large)
   - blockedBy: []
2. [Task 2]
   - blockedBy: [1]

### Approval Gates
- Gate 1: [Decision point]
```
