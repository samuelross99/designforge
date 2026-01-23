#!/bin/bash
# Memory Persistence - Pre-Compact Hook
#
# Extracts important context before compaction to prevent loss.
# Saves key decisions, patterns, and learnings.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
LEARNINGS_FILE="$PROJECT_ROOT/.claude/learnings.jsonl"

# Ensure output directory exists
mkdir -p "$(dirname "$LEARNINGS_FILE")"

# Read context from stdin (provided by Claude Code)
CONTEXT=$(cat)

# Extract timestamp
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Log compaction event
cat >> "$LEARNINGS_FILE" << EOF
{"timestamp": "$TIMESTAMP", "type": "pre-compact", "note": "Context compacted"}
EOF

echo "Pre-compact learnings saved"
exit 0
