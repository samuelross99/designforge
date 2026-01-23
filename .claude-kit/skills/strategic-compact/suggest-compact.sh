#!/bin/bash
# Strategic Compact - Suggest Compaction Script
#
# Suggests when to compact context at phase boundaries.
# Helps maintain context efficiency during long workflows.

set -e

# Check if we're at a phase boundary
PHASE_MARKERS=(
    "Phase 0 complete"
    "Phase 1 complete"
    "Phase 2 complete"
    "Phase 3 complete"
    "Phase 4 complete"
    "Phase 5 complete"
    "Phase 6 complete"
    "Gate approved"
    "Phase 7 complete"
    "Phase 8 complete"
)

# Read recent context
CONTEXT_SIZE=${1:-0}
THRESHOLD=50000  # Suggest compaction above 50k tokens

if [ "$CONTEXT_SIZE" -gt "$THRESHOLD" ]; then
    echo "Context size ($CONTEXT_SIZE) exceeds threshold ($THRESHOLD)"
    echo ""
    echo "Suggested compaction points:"
    echo "  - After completing current phase"
    echo "  - Before starting new major task"
    echo "  - At approval gates"
    echo ""
    echo "To compact: /compact or use strategic summary"
fi
