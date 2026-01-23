# Architecture Codemap

**Generated**: (Run `npm run codemaps:generate` to populate)

## System Overview

DesignForge is an AI-powered design review, QA, copywriting analysis, and asset generation platform. It uses a multi-phase workflow with specialized agents for each task.

## Quick Start

Generate codemaps:

```bash
npm run codemaps:generate
```

Compare with previous:

```bash
npm run codemaps:diff
```

## Key Directories

| Directory | Purpose |
|-----------|---------|
| `app/` | Next.js App Router pages and API routes |
| `lib/agents/` | AI agent implementations |
| `lib/orchestration/` | Multi-phase workflow coordination |
| `lib/types/` | Shared TypeScript type definitions |
| `.claude/skills/` | Reusable knowledge for agents |
| `.claude/hooks/` | Claude Code extension hooks |
| `.claude-kit/` | Claude Kit patterns and tools |
| `remotion/` | Remotion video generation components |
| `e2e/` | Playwright end-to-end tests |
| `tools/codemaps/` | Codemap generation scripts |

## Core Patterns

### Agent Pattern

Agents encapsulate LLM-powered logic with:
- Zod schemas for output validation
- ClaudeRunner for API execution
- SkillLoader for knowledge injection

### Orchestration Pattern

The UnifiedOrchestrator coordinates multi-phase workflows.

### Skill Injection Pattern

Skills provide reusable knowledge injected into agent prompts.

---

*Run `npm run codemaps:generate` to update this file*
