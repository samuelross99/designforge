/**
 * Codemaps Formatters
 *
 * Formats scanned data into markdown documentation.
 */

import type { DirectoryEntry, AgentMapping, ApiRoute } from './types';

/**
 * Format directory tree as markdown.
 */
export function formatDirectoryTree(entries: DirectoryEntry[], indent = ''): string {
  const lines: string[] = [];

  for (const entry of entries) {
    const prefix = entry.type === 'directory' ? '📁' : '📄';
    lines.push(`${indent}${prefix} ${entry.name}`);

    if (entry.children && entry.children.length > 0) {
      lines.push(formatDirectoryTree(entry.children, indent + '  '));
    }
  }

  return lines.join('\n');
}

/**
 * Format directory tree as ASCII.
 */
export function formatDirectoryTreeAscii(entries: DirectoryEntry[], prefix = '', isLast = true): string {
  const lines: string[] = [];

  entries.forEach((entry, index) => {
    const isEntryLast = index === entries.length - 1;
    const connector = isEntryLast ? '└── ' : '├── ';
    const childPrefix = isEntryLast ? '    ' : '│   ';

    lines.push(`${prefix}${connector}${entry.name}${entry.type === 'directory' ? '/' : ''}`);

    if (entry.children && entry.children.length > 0) {
      lines.push(formatDirectoryTreeAscii(entry.children, prefix + childPrefix, isEntryLast));
    }
  });

  return lines.join('\n');
}

/**
 * Generate architecture codemap.
 */
export function generateArchitectureCodemap(
  entries: DirectoryEntry[],
  commit?: string
): string {
  const timestamp = new Date().toISOString();

  return `# Architecture Codemap

**Generated**: ${timestamp}
${commit ? `**Commit**: ${commit}` : ''}

## System Overview

DesignForge is an AI-powered design review, QA, copywriting analysis, and asset generation platform. It uses a multi-phase workflow with specialized agents for each task.

## Directory Structure

\`\`\`
${formatDirectoryTreeAscii(entries)}
\`\`\`

## Key Directories

| Directory | Purpose |
|-----------|---------|
| \`app/\` | Next.js App Router pages and API routes |
| \`lib/agents/\` | AI agent implementations |
| \`lib/orchestration/\` | Multi-phase workflow coordination |
| \`lib/types/\` | Shared TypeScript type definitions |
| \`.claude/skills/\` | Reusable knowledge for agents |
| \`.claude/hooks/\` | Claude Code extension hooks |
| \`remotion/\` | Remotion video generation components |
| \`e2e/\` | Playwright end-to-end tests |

## Core Patterns

### Agent Pattern

Agents encapsulate LLM-powered logic with:
- Zod schemas for output validation
- ClaudeRunner for API execution
- SkillLoader for knowledge injection

See \`lib/agents/developer-handoff-agent.ts\` for reference.

### Orchestration Pattern

The UnifiedOrchestrator coordinates multi-phase workflows:
- Phases can run sequentially or in parallel
- Gates require human approval
- Task lists track progress

### Skill Injection Pattern

Skills provide reusable knowledge:
1. Agent calls \`skillLoader.getSkillContextForAgent()\`
2. SkillLoader reads skill files from \`.claude/skills/\`
3. Content injected into prompt via \`{{SKILL_CONTEXT}}\`

## Tech Stack

| Category | Technology |
|----------|------------|
| Framework | Next.js 15 |
| UI | React 19, Tailwind CSS |
| Language | TypeScript |
| Video | Remotion |
| Testing | Vitest, Playwright |
| Validation | Zod |
`;
}

/**
 * Generate agents codemap.
 */
export function generateAgentsCodemap(
  agents: AgentMapping[],
  commit?: string
): string {
  const timestamp = new Date().toISOString();

  const agentRows = agents
    .map(a => `| ${a.name} | \`${a.file}\` | ${a.skills.join(', ') || '-'} |`)
    .join('\n');

  return `# Agents Codemap

**Generated**: ${timestamp}
${commit ? `**Commit**: ${commit}` : ''}

## Agent Inventory

| Agent | File | Skills |
|-------|------|--------|
${agentRows}

## Agent Categories

### Design Agents

Handle visual design, layout, and developer handoff:
- DeveloperHandoffAgent
- PageDesignAgent
- PageOptimizationAgent
- EnhancedCritiqueAgent
- PageReviewAgent

### Copy/Marketing Agents

Handle content, messaging, and conversion optimization:
- PageCopyAgent
- CopyRecommendationsAgent
- SiteMessagingAgent
- CopywritingProposalAgent

### Analysis Agents

Handle data analysis and insights:
- Various analysis agents for quality, patterns, etc.

## Skill Mappings

Based on \`lib/orchestration/skill-loader.ts\`:

| Agent Type | Skills Injected |
|------------|-----------------|
| developer-handoff-agent | vercel-react-best-practices, remotion |
| page-design-agent | vercel-react-best-practices, web-design-guidelines |
| page-copy-agent | copywriting, copy-editing, marketing-psychology |
| code-reviewer | vercel-react-best-practices, web-design-guidelines |

## Creating New Agents

1. Create file in \`lib/agents/[name]-agent.ts\`
2. Define Zod output schema
3. Implement class with ClaudeRunner and SkillLoader
4. Add skill mapping in \`lib/orchestration/skill-loader.ts\`
5. Update CLAUDE.md agent table
`;
}

/**
 * Generate frontend codemap.
 */
export function generateFrontendCodemap(
  appEntries: DirectoryEntry[],
  commit?: string
): string {
  const timestamp = new Date().toISOString();

  return `# Frontend Codemap

**Generated**: ${timestamp}
${commit ? `**Commit**: ${commit}` : ''}

## App Structure

\`\`\`
app/
${formatDirectoryTreeAscii(appEntries)}
\`\`\`

## Page Routes

| Route | File | Description |
|-------|------|-------------|
| \`/\` | \`app/page.tsx\` | Home/landing page |
| \`/projects\` | \`app/projects/page.tsx\` | Project list |
| \`/projects/[name]\` | \`app/projects/[name]/page.tsx\` | Project details |
| \`/runs\` | \`app/runs/page.tsx\` | Run list |
| \`/runs/[id]\` | \`app/runs/[id]/page.tsx\` | Run details |
| \`/settings\` | \`app/settings/page.tsx\` | Settings |

## Key Components

| Component | Location | Purpose |
|-----------|----------|---------|
| SitemapTree | \`app/components/SitemapTree.tsx\` | Visualize sitemap structure |

## Layouts

| Layout | Location | Scope |
|--------|----------|-------|
| Root | \`app/layout.tsx\` | All pages |
| Projects | \`app/projects/[name]/layout.tsx\` | Project pages |
| Runs | \`app/runs/[id]/layout.tsx\` | Run pages |
| Settings | \`app/settings/layout.tsx\` | Settings pages |

## Data Fetching

- Server Components for initial data
- API routes for client-side fetching
- Suspense boundaries for streaming

## Styling

- Tailwind CSS for utility-first styling
- Custom CSS in component files when needed
- Dark mode via Tailwind dark: prefix
`;
}

/**
 * Generate API codemap.
 */
export function generateApiCodemap(
  routes: ApiRoute[],
  commit?: string
): string {
  const timestamp = new Date().toISOString();

  const routeRows = routes
    .map(r => `| \`${r.route}\` | ${r.methods.join(', ')} | \`${r.file}\` |`)
    .join('\n');

  return `# API Codemap

**Generated**: ${timestamp}
${commit ? `**Commit**: ${commit}` : ''}

## API Routes

| Route | Methods | Handler |
|-------|---------|---------|
${routeRows}

## Route Patterns

### Dynamic Routes

- \`[id]\` - Dynamic segment (e.g., \`/api/runs/[id]\`)
- \`[...slug]\` - Catch-all segment

### Request Handling

\`\`\`typescript
// app/api/resource/route.ts
import { NextResponse } from 'next/server';
import { z } from 'zod';

const InputSchema = z.object({
  field: z.string(),
});

export async function POST(request: Request) {
  const body = await request.json();
  const input = InputSchema.parse(body);

  // Process request
  const result = await processResource(input);

  return NextResponse.json(result);
}
\`\`\`

## Authentication

API routes that require authentication check for:
- API key in headers
- Session token in cookies

## Error Handling

Standard error response format:

\`\`\`json
{
  "error": "Error message",
  "details": { ... }
}
\`\`\`

Status codes:
- 400: Bad Request (validation error)
- 401: Unauthorized
- 404: Not Found
- 500: Internal Server Error
`;
}
