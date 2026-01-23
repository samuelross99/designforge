# Hook Authoring Rules

## Overview

Hooks extend Claude Code behavior. Located in `.claude/hooks/`.

## Hook Types

| Event | When Triggered |
|-------|----------------|
| `PreToolUse` | Before a tool executes |
| `PostToolUse` | After a tool executes |
| `SessionStart` | When session begins |
| `SessionEnd` | When session ends |
| `PreCompact` | Before context compaction |

## Hook Structure

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": {
          "tool": "Write",
          "file_path": "*.ts"
        },
        "command": "python3 ${HOOK_DIR}/validate-typescript.py"
      }
    ]
  }
}
```

## Hook Script Requirements

### Input

Hooks receive JSON on stdin:

```json
{
  "tool": "Write",
  "parameters": {
    "file_path": "/path/to/file.ts",
    "content": "..."
  },
  "session_id": "abc123"
}
```

### Output

Exit code determines behavior:
- `0` - Allow action
- `1` - Block action (error message on stderr)

### Example Hook Script

```python
#!/usr/bin/env python3
import sys
import json

def main():
    # Read input
    input_data = json.loads(sys.stdin.read())

    # Check conditions
    if should_block(input_data):
        print("Blocked: reason", file=sys.stderr)
        sys.exit(1)

    # Allow action
    sys.exit(0)

if __name__ == "__main__":
    main()
```

## Best Practices

### Do

- Keep hooks fast (< 1 second)
- Use clear error messages
- Log to file for debugging
- Handle errors gracefully
- Test hooks independently

### Don't

- Block on network requests
- Modify files in PreToolUse
- Assume specific working directory
- Use interactive prompts
- Rely on environment state

## Matchers

### Tool Matching

```json
{
  "matcher": {
    "tool": "Write"
  }
}
```

### Path Matching

```json
{
  "matcher": {
    "tool": "Write",
    "file_path": "lib/**/*.ts"
  }
}
```

### Multiple Matchers

```json
{
  "matcher": {
    "tool": ["Write", "Edit"],
    "file_path": ["*.ts", "*.tsx"]
  }
}
```

## DesignForge Hooks

Existing hooks in `.claude/hooks/`:

| Hook | Purpose |
|------|---------|
| security_reminder_hook.py | Security pattern warnings |
| validate-agent.py | Agent structure validation |

## Adding New Hooks

1. Create script in `.claude/hooks/`
2. Make executable: `chmod +x script.py`
3. Update `.claude/hooks/hooks.json`
4. Test with various inputs
5. Document in this file
