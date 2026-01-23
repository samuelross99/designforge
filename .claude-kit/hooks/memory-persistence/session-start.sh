#!/bin/bash
# Memory Persistence - Session Start Hook
#
# Loads persistent learnings from previous sessions.
# Outputs context to be included in session.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
LEARNINGS_FILE="$PROJECT_ROOT/.claude/learnings.jsonl"
SUMMARY_FILE="$PROJECT_ROOT/.claude/learning-summary.md"

# Check if learnings exist
if [ -f "$SUMMARY_FILE" ]; then
    echo "Loading previous session learnings..."
    cat "$SUMMARY_FILE"
    echo ""
fi

# Output recent learnings (last 10)
if [ -f "$LEARNINGS_FILE" ]; then
    RECENT=$(tail -n 10 "$LEARNINGS_FILE" 2>/dev/null || true)
    if [ -n "$RECENT" ]; then
        echo "Recent learnings loaded."
    fi
fi

exit 0
