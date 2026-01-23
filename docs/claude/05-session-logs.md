# Session Continuation

## Overview

Long workflows may span multiple Claude Code sessions. This guide covers maintaining continuity.

## Session Templates

### Phase Continuation

Use `.claude-kit/examples/sessions/phase-continuation.tmp`:

```markdown
# Phase Continuation Session

## Session Context
Project: designforge
Phase: 6 (Enhanced Recommendations)
Task List ID: run-1706123456

## Previous Phase Summary
### Completed
- [x] Quality analysis (Phase 2)
- [x] Pattern analysis (Phase 3)
- [x] Competitive research (Phase 5)
- [x] Preliminary recommendations (Phase 4)

### Key Decisions
- Using Server Components for dashboard
- Chose Recharts for visualization
- Tailwind for styling

## Current Phase
### Objective
Generate enhanced recommendations combining all inputs

### Tasks
- [ ] Synthesize quality findings
- [ ] Incorporate research insights
- [ ] Prioritize recommendations
```

### Multi-Agent Workflow

Use `.claude-kit/examples/sessions/multi-agent-workflow.tmp` for parallel execution.

## Task List Persistence

### Creating a Task List

```bash
# Generate unique ID
TASK_ID="feature-$(date +%s)"
export CLAUDE_CODE_TASK_LIST_ID=$TASK_ID

# Start session
claude
```

### Resuming a Task List

```bash
# Use saved ID
export CLAUDE_CODE_TASK_LIST_ID=feature-1706123456

# Resume session
claude -p "Show current task status and continue"
```

### Viewing Task Status

In Claude Code:

```
/tasks
```

## Learning Persistence

### Automatic (via hooks)

If memory persistence hooks are configured:

1. Session start loads previous learnings
2. Pre-compact saves context
3. Session end persists learnings

### Manual

```bash
# View saved learnings
cat .claude/learnings.jsonl

# View summary
cat .claude/learning-summary.md
```

## Session Handoff

### Ending a Session

Before ending, document:

1. **Completed work**: What was done
2. **In-progress work**: What's started but not done
3. **Blockers**: What's preventing progress
4. **Next steps**: What should happen next

Example:

```markdown
## Session End Summary

### Completed
- Implemented analytics API route
- Added Recharts component
- Wrote unit tests (85% coverage)

### In Progress
- E2E tests (2/5 complete)
- Loading state animation

### Blockers
- Need design approval for chart colors

### Next Steps
1. Complete remaining E2E tests
2. Get color approval
3. Add loading animation
```

### Starting a Session

1. Read previous session summary
2. Load task list if continuing
3. Review recent learnings
4. Set current context (dev/review/research)

```bash
# Load context
export CLAUDE_CODE_TASK_LIST_ID=feature-1706123456

# Start with context
claude -p "Continuing from previous session. Review session summary and task status."
```

## Transcript Access

Session transcripts are stored in:

```
~/.claude/projects/[project-path]/[session-id].jsonl
```

To reference:

```bash
# Find recent sessions
ls -lt ~/.claude/projects/*/

# Read transcript
cat ~/.claude/projects/[path]/[session].jsonl | jq '.content'
```
