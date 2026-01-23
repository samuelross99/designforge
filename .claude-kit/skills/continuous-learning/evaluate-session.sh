#!/bin/bash
# Continuous Learning - Session Evaluation Script
#
# Extracts learnings from session and persists them for future sessions.
# Called at session end or manually via /learn-from-session command.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../../../.." && pwd)"
LEARNINGS_FILE="$PROJECT_ROOT/.claude/learnings.jsonl"
SUMMARY_FILE="$PROJECT_ROOT/.claude/learning-summary.md"

# Ensure output directory exists
mkdir -p "$(dirname "$LEARNINGS_FILE")"

# Read session transcript from stdin or file
if [ -n "$1" ]; then
    TRANSCRIPT_FILE="$1"
else
    TRANSCRIPT_FILE="/dev/stdin"
fi

# Extract timestamp
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")

# Create learning entry (this would be populated by Claude)
cat >> "$LEARNINGS_FILE" << EOF
{"timestamp": "$TIMESTAMP", "type": "session-learning", "content": "Session evaluated"}
EOF

echo "Learning extracted and saved to $LEARNINGS_FILE"
echo "Run 'cat $SUMMARY_FILE' to view learning summary"
