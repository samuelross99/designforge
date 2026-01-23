# Codemaps Usage Guide

## Overview

Codemaps are AI-friendly documentation of the codebase structure. They help Claude Code understand the project quickly.

## Generated Files

| File | Content |
|------|---------|
| `codemaps/architecture.md` | System overview and key patterns |
| `codemaps/frontend.md` | Next.js app structure |
| `codemaps/agents.md` | Agent inventory and mappings |
| `codemaps/api.md` | API routes reference |

## Generating Codemaps

```bash
# Generate all codemaps
npm run codemaps:generate

# Compare with previous version
npm run codemaps:diff
```

## Codemap Structure

### architecture.md

```markdown
# Architecture Codemap

Generated: [timestamp]
Commit: [hash]

## System Overview
[High-level description]

## Key Directories
| Directory | Purpose |
|-----------|---------|
| lib/agents/ | Agent implementations |
| lib/orchestration/ | Phase coordination |

## Core Patterns
### Agent Pattern
[Description and key files]

### Orchestration Pattern
[Description and key files]
```

### agents.md

```markdown
# Agents Codemap

## Agent Inventory

| Agent | File | Skills |
|-------|------|--------|
| DeveloperHandoffAgent | lib/agents/developer-handoff-agent.ts | vercel-react-best-practices, remotion |

## Skill Mappings

| Agent | Skills Used |
|-------|-------------|
| developer-handoff-agent | vercel-react-best-practices, remotion |
```

### frontend.md

```markdown
# Frontend Codemap

## App Structure

app/
├── api/           # API routes
├── components/    # Shared components
├── projects/      # Project pages
├── runs/          # Run pages
└── settings/      # Settings pages

## Key Components
| Component | Location | Purpose |
|-----------|----------|---------|
| SitemapTree | app/components/SitemapTree.tsx | Sitemap visualization |
```

### api.md

```markdown
# API Codemap

## Routes

| Route | Methods | Handler |
|-------|---------|---------|
| /api/runs | GET, POST | app/api/runs/route.ts |
| /api/runs/[id] | GET | app/api/runs/[id]/route.ts |
```

## When to Regenerate

- After adding new files or directories
- After restructuring code
- Before major planning sessions
- Weekly maintenance

## Using Codemaps

### In Planning

```
Read the codemaps to understand the codebase structure before planning:
- codemaps/architecture.md
- codemaps/agents.md
```

### In Development

```
Check codemaps/api.md to understand existing API routes before adding new ones.
```

### In Review

```
Verify new code follows patterns documented in codemaps/architecture.md.
```

## Customizing Generation

Edit `tools/codemaps/generate.ts` to:

- Add new codemap types
- Change scanning patterns
- Modify output format

## Diff Output

```bash
npm run codemaps:diff
```

Shows changes since last generation:

```diff
## Agents Inventory

+ | SEOOptimizerAgent | lib/agents/seo-optimizer-agent.ts | copywriting, page-cro |
```
