# /update-codemaps Command

Regenerate codebase documentation for AI context.

## Usage

```
/update-codemaps
```

## Behavior

1. Scans directory structure
2. Extracts exports from index files
3. Generates markdown documentation
4. Updates freshness timestamps

## Command

```bash
npm run codemaps:generate
```

## Output Files

| File | Content |
|------|---------|
| `codemaps/architecture.md` | System overview |
| `codemaps/frontend.md` | Next.js app structure |
| `codemaps/agents.md` | Agent inventory |
| `codemaps/api.md` | API routes reference |

## Diff Comparison

```bash
npm run codemaps:diff
```

Compares current codemap with previous version to show changes.

## When to Run

- After adding new files/directories
- After restructuring code
- Before major planning sessions
- Weekly maintenance

## Output Format

```markdown
## Codemaps Updated

### Files Generated
- codemaps/architecture.md (updated)
- codemaps/frontend.md (no changes)
- codemaps/agents.md (new agent added)
- codemaps/api.md (updated)

### Changes Detected
- Added: lib/agents/new-agent.ts
- Modified: app/api/runs/route.ts
- Removed: lib/deprecated/old-util.ts

### Freshness
- Last commit: [hash]
- Generated: [timestamp]
```
