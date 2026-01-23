# Claude Kit for DesignForge

This folder contains vendored patterns from `everything-claude-code` integrated with DesignForge's existing Claude infrastructure.

## Overview

DesignForge already has sophisticated Claude infrastructure:
- **11 skills** in `.claude/skills/`
- **6 hooks** in `.claude/hooks/`
- **21 agents** in `lib/agents/`
- **SkillLoader** in `lib/orchestration/skill-loader.ts`

This `.claude-kit/` complements—not duplicates—existing systems by adding:
- Standardized agent patterns for Claude Code sessions
- Command shortcuts for common workflows
- Consistent rules and coding standards
- Session continuation and learning skills
- Codemaps generation for codebase understanding

## Quick Start

```bash
# Install (creates symlinks to ~/.claude/)
./.claude-kit/install/install.sh

# Windows
powershell -ExecutionPolicy Bypass -File .\.claude-kit\install\install.ps1

# Dry run first
./.claude-kit/install/install.sh --dry-run
```

## Structure

```
.claude-kit/
├── agents/           # Agent definitions for Claude Code
├── commands/         # Slash command definitions
├── rules/            # Coding standards and guidelines
├── skills/           # Session skills (learning, compaction)
├── hooks/            # Hook configurations
├── contexts/         # Context presets (dev, review, research)
├── mcp-configs/      # MCP server configurations
├── examples/         # Example configurations
└── install/          # Installation scripts
```

## Commands

| Command | Description |
|---------|-------------|
| `/plan` | Create implementation plan for a feature |
| `/tdd` | Start test-driven development workflow |
| `/code-review` | Review code changes |
| `/build-fix` | Fix typecheck/build errors |
| `/refactor-clean` | Refactor following skills |
| `/test-coverage` | Analyze test coverage |
| `/e2e` | Run Playwright E2E tests |
| `/update-codemaps` | Regenerate codemaps |
| `/update-docs` | Update documentation |
| `/learn` | Explore codebase |

## Agents

| Agent | Purpose |
|-------|---------|
| planner | Task decomposition and planning |
| architect | Architecture decisions |
| tdd-guide | Test-first development workflow |
| code-reviewer | Code review and feedback |
| security-reviewer | Security audit |
| build-error-resolver | Fix build/typecheck errors |
| e2e-runner | Playwright E2E testing |
| refactor-cleaner | Refactoring with skills |
| doc-updater | Documentation updates |

## Integration with Existing Skills

Agents automatically reference skills from `.claude/skills/`:

- **architect** → `vercel-react-best-practices`
- **code-reviewer** → `vercel-react-best-practices`, `web-design-guidelines`
- **refactor-cleaner** → `vercel-react-best-practices`

## Codemaps

Codemaps provide AI-friendly codebase documentation:

```bash
# Generate codemaps
npm run codemaps:generate

# Compare with previous
npm run codemaps:diff
```

Generated files:
- `codemaps/architecture.md` - System overview
- `codemaps/frontend.md` - Next.js app structure
- `codemaps/agents.md` - Agent inventory
- `codemaps/api.md` - API routes reference

## Session Continuation

For multi-phase workflows, use shared task lists:

```bash
# Terminal 1
CLAUDE_CODE_TASK_LIST_ID=designforge-run-12345 claude -p "Execute Phase 2"

# Terminal 2 (parallel)
CLAUDE_CODE_TASK_LIST_ID=designforge-run-12345 claude -p "Execute Phase 3"
```

## Documentation

See `docs/claude/` for detailed documentation:
- Installation guide
- Hook configuration
- MCP server setup
- Workflow patterns
- Session logs
- Codemaps usage
