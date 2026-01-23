# Repository Discovery Document

**Generated for**: DesignForge
**Date**: 2026-01-23

## Package Manager

- **Package Manager**: npm
- **Lock File**: `package-lock.json`

## Scripts

| Script | Command | Description |
|--------|---------|-------------|
| typecheck | `npm run typecheck` | TypeScript type checking |
| test | `npm run test` | Run Vitest unit tests |
| test:e2e | `npm run test:e2e` | Run Playwright E2E tests |
| build | `npm run build` | Build TypeScript |
| build:dashboard | `npm run build:dashboard` | Build Next.js dashboard |
| dev:dashboard | `npm run dev:dashboard` | Development server on port 4000 |

## Tech Stack

| Category | Technology | Version |
|----------|------------|---------|
| Framework | Next.js | 15.x |
| React | React | 19.x |
| Language | TypeScript | 5.3.x |
| Styling | Tailwind CSS | 3.4.x |
| Video | Remotion | 4.0.x |
| Testing (Unit) | Vitest | 1.2.x |
| Testing (E2E) | Playwright | 1.40.x |
| Validation | Zod | 3.22.x |

## Existing Claude Infrastructure

### Skills (11 total)

Located in `.claude/skills/`:

| Skill | Purpose |
|-------|---------|
| `copywriting` | Marketing copy best practices |
| `copy-editing` | Copy refinement and editing |
| `page-cro` | Landing page conversion optimization |
| `onboarding-cro` | User onboarding optimization |
| `marketing-psychology` | Psychological principles for marketing |
| `marketing-ideas` | Creative marketing strategies |
| `competitor-alternatives` | Competitive positioning |
| `remotion` | Video creation in React |
| `vercel-react-best-practices` | React/Next.js performance |
| `web-design-guidelines` | UI design guidelines |

### Hooks (6 total)

Located in `.claude/hooks/`:
- File change hooks
- Git operation hooks
- Session lifecycle hooks

### Agents (21 total)

Located in `lib/agents/`:

**Design Agents**:
- `developer-handoff-agent` - Generates implementation specs
- `page-design-agent` - Page design generation
- `page-optimization-agent` - Performance optimization
- `enhanced-critique-agent` - Comprehensive design critique
- `page-review-agent` - Page review and feedback

**Copy/Marketing Agents**:
- `page-copy-agent` - Page copy generation
- `copy-recommendations-agent` - Copy improvement suggestions
- `site-messaging-agent` - Site-wide messaging
- `copywriting-proposal-agent` - Copywriting proposals

**Analysis Agents**:
- Various analysis and capture agents

### Orchestration

- `lib/orchestration/skill-loader.ts` - Loads and injects skills into agents
- `lib/orchestration/claude-runner.ts` - Executes Claude API calls
- `lib/orchestration/index.ts` - Main orchestration entry point

## Directory Structure

```
designforge/
├── app/                    # Next.js App Router
│   ├── api/               # API routes
│   ├── components/        # Shared components
│   ├── projects/          # Project pages
│   ├── runs/              # Run pages
│   └── settings/          # Settings pages
├── lib/                   # Core library
│   ├── agents/            # Agent implementations
│   ├── capture/           # Screenshot capture
│   ├── crawl/             # Web crawling
│   ├── orchestration/     # Claude orchestration
│   └── types/             # TypeScript types
├── .claude/               # Claude configuration
│   ├── skills/            # Skill definitions
│   └── hooks/             # Hook scripts
├── remotion/              # Remotion video components
└── e2e/                   # Playwright E2E tests
```

## Key Patterns

### Agent Pattern

Agents use Zod schemas for output validation and SkillLoader for skill injection:

```typescript
// lib/agents/developer-handoff-agent.ts (example)
import { z } from 'zod';
import { ClaudeRunner } from '../orchestration/claude-runner';
import { SkillLoader } from '../orchestration/skill-loader';

export class DeveloperHandoffAgent {
  private skillLoader: SkillLoader;

  async buildPrompt(input: Input): Promise<string> {
    const skillContent = await this.skillLoader.getSkillContextForAgent(
      'developer-handoff-agent',
      context
    );
    // Inject skills into prompt template
  }
}
```

### Skill Injection

Skills are mapped to agents in `lib/orchestration/skill-loader.ts`:

```typescript
const DEFAULT_AGENT_MAPPINGS = {
  'developer-handoff-agent': ['vercel-react-best-practices', 'remotion'],
  'page-design-agent': ['vercel-react-best-practices', 'web-design-guidelines'],
  // ...
};
```

## Environment Variables

| Variable | Purpose |
|----------|---------|
| `ANTHROPIC_API_KEY` | Claude API authentication |
| `GOOGLE_AI_API_KEY` | Google AI (Gemini) for fallback |

## Testing Strategy

- **Unit Tests**: Vitest for lib/ functions
- **E2E Tests**: Playwright for app/ pages
- **Coverage Target**: 80%

## Build Commands

```bash
# Development
npm run dev:dashboard

# Type checking
npm run typecheck

# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Production build
npm run build:dashboard
```
