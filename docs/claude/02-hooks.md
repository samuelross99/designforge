# Hook Configuration

## Overview

Hooks extend Claude Code behavior by running scripts at key events.

## Available Hooks

### Memory Persistence Hooks

Located in `.claude-kit/hooks/memory-persistence/`:

| Hook | Event | Purpose |
|------|-------|---------|
| `session-start.sh` | SessionStart | Load previous learnings |
| `pre-compact.sh` | PreCompact | Save before compaction |
| `session-end.sh` | SessionEnd | Persist learnings |

## Configuration

### hooks.json Structure

```json
{
  "hooks": {
    "SessionStart": [
      {
        "description": "Description of what this hook does",
        "command": "bash ${HOOK_DIR}/script.sh"
      }
    ],
    "PreToolUse": [
      {
        "matcher": {
          "tool": "Write",
          "file_path": "*.ts"
        },
        "command": "python3 ${HOOK_DIR}/validate.py"
      }
    ]
  }
}
```

### Variables

| Variable | Value |
|----------|-------|
| `${HOOK_DIR}` | Directory containing hooks.json |
| `${PROJECT_ROOT}` | Project root directory |

## Merging with Existing Hooks

If you have existing hooks:

```bash
# View existing
cat ~/.claude/hooks/hooks.json

# View kit hooks
cat .claude-kit/hooks/hooks.json

# Merge manually - combine the arrays
```

Example merge:

```json
{
  "hooks": {
    "SessionStart": [
      // Your existing hooks
      { "command": "your-existing-script.sh" },
      // Add kit hooks
      { "command": "bash ${HOOK_DIR}/memory-persistence/session-start.sh" }
    ]
  }
}
```

## Hook Script Guidelines

### Input

Hooks receive JSON on stdin:

```json
{
  "tool": "Write",
  "parameters": { ... },
  "session_id": "abc123"
}
```

### Output

- Exit `0` to allow action
- Exit `1` to block action (error on stderr)

### Example Script

```bash
#!/bin/bash
set -e

# Read input
INPUT=$(cat)

# Process
echo "Hook executed" >&2

# Allow action
exit 0
```

## Testing Hooks

```bash
# Test script directly
echo '{"tool": "Write"}' | bash .claude-kit/hooks/memory-persistence/session-start.sh

# Check exit code
echo $?
```

## Debugging

Add logging to your scripts:

```bash
#!/bin/bash
LOG_FILE="$HOME/.claude/hooks.log"

echo "[$(date)] Hook started" >> "$LOG_FILE"
# ... your logic
echo "[$(date)] Hook completed" >> "$LOG_FILE"
```
