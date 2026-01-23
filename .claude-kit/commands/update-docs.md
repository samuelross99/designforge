# /update-docs Command

Update project documentation to reflect code changes.

## Usage

```
/update-docs [scope]
```

## Examples

```
/update-docs                    # All docs
/update-docs CLAUDE.md          # Specific file
/update-docs after adding agent # Context-aware
```

## Behavior

1. Identifies documentation needing updates
2. Verifies accuracy against code
3. Updates outdated sections
4. Maintains consistent style

## Agent

Uses: `doc-updater.md`

## Documentation Locations

| File | Purpose |
|------|---------|
| `CLAUDE.md` | Claude Code instructions |
| `README.md` | Project overview |
| `docs/claude/` | Claude Kit docs |
| `codemaps/` | AI codebase maps |

## Common Updates

| Trigger | Update |
|---------|--------|
| New agent | CLAUDE.md agent table |
| New skill | CLAUDE.md skill mapping |
| New script | README.md and CLAUDE.md |
| New command | .claude-kit/commands/ |

## Verification

Before updating, check:
- [ ] Code references exist
- [ ] Examples compile
- [ ] Links are valid
- [ ] Version numbers correct

## Output Format

```markdown
## Documentation Update

### Files Modified
- [file] - [change summary]

### Changes Made

#### [File]
**Section**: [name]
**Before**: [old]
**After**: [new]
**Reason**: [why]

### Verification
- [x] References verified
- [x] Examples tested
```
