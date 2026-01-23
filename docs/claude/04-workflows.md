# Workflow Patterns

## Single-Session Workflows

### Feature Development

```bash
# Start with planning
/plan Add analytics dashboard

# Switch to TDD
/tdd first test for data fetching

# Fix any build issues
/build-fix

# Review before commit
/code-review
```

### Bug Fixing

```bash
# Explore the issue
/learn how authentication works

# Write test that fails
/tdd reproduce auth bug

# Fix and verify
/build-fix

# Review fix
/code-review
```

### Refactoring

```bash
# Understand current code
/learn the agent pattern

# Refactor with tests green
/refactor-clean lib/agents/

# Verify no regressions
/e2e
```

## Multi-Session Workflows

### Using Shared Task Lists

```bash
# Generate task list ID
TASK_ID="feature-$(date +%s)"
export CLAUDE_CODE_TASK_LIST_ID=$TASK_ID
echo "Task ID: $TASK_ID"

# Session 1: Planning
claude -p "Plan the analytics feature"

# Session 2: Implementation
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Implement task 1"

# Session 3: Testing
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Write tests for completed tasks"
```

### Parallel Execution

```bash
# Terminal 1: Quality checks
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Run Phase 2: Quality"

# Terminal 2: Analysis (parallel)
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Run Phase 3: Analysis"

# Terminal 3: Research (parallel)
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Run Phase 5: Research"
```

## DesignForge 9-Phase Workflow

### Phase Mapping

| Phase | Description | Parallelizable |
|-------|-------------|----------------|
| 0 | Setup | No |
| 1 | Discovery | No |
| 2 | Quality | Yes (with 3, 5) |
| 3 | Analysis | Yes (with 2, 5) |
| 4 | Preliminary Recommendations | No (needs 2, 3) |
| 5 | Research | Yes (with 2, 3) |
| 6 | Enhanced Recommendations | No (needs 4, 5) |
| 7 | Designer | No (gate before) |
| 8 | Wrap-up | No (gate before) |

### Running a Full Workflow

```bash
# Phase 0-1: Sequential
claude -p "Execute Phase 0: Setup"
claude -p "Execute Phase 1: Discovery"

# Phase 2-3-5: Parallel
TASK_ID="run-$(date +%s)"

# Terminal 1
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 2: Quality" &

# Terminal 2
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 3: Analysis" &

# Terminal 3
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 5: Research" &

# Wait for all
wait

# Continue sequentially
CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 4 and 6"

# Gate: Review before designer
echo "Review recommendations before proceeding"
read -p "Press enter to continue..."

CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 7: Designer"

# Gate: Review designs
echo "Review designs before wrap-up"
read -p "Press enter to continue..."

CLAUDE_CODE_TASK_LIST_ID=$TASK_ID claude -p "Execute Phase 8: Wrap-up"
```

## Context Switching

### Changing Modes

```bash
# Development mode
cat .claude-kit/contexts/dev.md

# Review mode
cat .claude-kit/contexts/review.md

# Research mode
cat .claude-kit/contexts/research.md
```

### Using Contexts

In Claude Code:

```
I'm switching to review mode. Apply the review context from .claude-kit/contexts/review.md
```

## Compaction Strategy

### When to Compact

- After completing a phase
- Before starting a new major task
- When context exceeds ~50k tokens
- At approval gates

### How to Compact

```
/compact

# Or provide summary focus
/compact Focus on: completed tasks, key decisions, next steps
```

### Preserving Context

The memory persistence hooks automatically:
- Extract learnings before compaction
- Persist key decisions
- Load context at session start
