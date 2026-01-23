# DesignForge Project Guidelines

## Tech Stack
- Next.js 14+ (App Router)
- React 19
- TypeScript
- Tailwind CSS
- Remotion (video generation)

## Always-On Skills

The following skills MUST be applied to all code in this project:

### React/Next.js Best Practices
Always follow the rules in `.claude/skills/vercel-react-best-practices/AGENTS.md` when writing or reviewing React/Next.js code. Key priorities:
- CRITICAL: Avoid request waterfalls, optimize bundle size
- HIGH: Proper async patterns, Suspense boundaries
- MEDIUM: Client-side optimizations, caching strategies

### Web Design Guidelines
Always apply `.claude/skills/web-design-guidelines/SKILL.md` when working on UI components. Before completing any UI work:
- Check accessibility compliance
- Verify responsive design patterns
- Ensure proper semantic HTML

### Marketing & Copywriting Skills
Apply these skills when working on marketing pages, copy, or user-facing content:

- **copywriting** (`.claude/skills/copywriting/`) - Writing persuasive, conversion-focused copy
- **copy-editing** (`.claude/skills/copy-editing/`) - Editing and refining existing copy
- **page-cro** (`.claude/skills/page-cro/`) - Landing page conversion rate optimization
- **onboarding-cro** (`.claude/skills/onboarding-cro/`) - User onboarding flow optimization
- **marketing-psychology** (`.claude/skills/marketing-psychology/`) - Psychological principles for marketing
- **marketing-ideas** (`.claude/skills/marketing-ideas/`) - Creative marketing strategies
- **competitor-alternatives** (`.claude/skills/competitor-alternatives/`) - Competitive positioning

### Remotion Video Skills
When working with video generation or animations:
- Apply `.claude/skills/remotion/SKILL.md` for all Remotion code
- Follow animation timing guidelines
- Use proper composition patterns

## Agent-to-Skill Mapping

DesignForge agents automatically inject relevant skills via the `SkillLoader` utility (`lib/orchestration/skill-loader.ts`). The mappings are:

### Design Agents
| Agent | Skills | Priority |
|-------|--------|----------|
| `developer-handoff-agent` | vercel-react-best-practices (ALL), remotion | CRITICAL |
| `page-design-agent` | vercel-react-best-practices, web-design-guidelines, remotion | HIGH |
| `page-optimization-agent` | vercel-react-best-practices (async-*, bundle-*, server-*) | HIGH |
| `enhanced-critique-agent` | web-design-guidelines, vercel-react-best-practices | MEDIUM |
| `page-review-agent` | web-design-guidelines | MEDIUM |

### Copy/Marketing Agents
| Agent | Skills | Priority |
|-------|--------|----------|
| `page-copy-agent` | copywriting, copy-editing, marketing-psychology | HIGH |
| `copy-recommendations-agent` | copywriting, copy-editing, page-cro | HIGH |
| `site-messaging-agent` | copywriting, marketing-psychology | MEDIUM |
| `copywriting-proposal-agent` | copywriting, marketing-ideas, competitor-alternatives | MEDIUM |

### Skill Injection Flow
1. Agent's `buildPrompt()` method calls `SkillLoader.getSkillContextForAgent()`
2. SkillLoader loads relevant skills based on agent type and context
3. Skills are injected into the prompt via `{{skillContext}}` placeholder
4. Agent receives skill-enhanced instructions

## Code Standards

When writing code in this project:
1. Apply all CRITICAL and HIGH priority rules from vercel-react-best-practices
2. Use dynamic imports for heavy components
3. Implement proper loading states with Suspense
4. Avoid barrel imports that bloat bundles
5. Ensure all UI changes meet web interface guidelines

### Copy/Content Standards
When writing user-facing copy:
1. Apply copywriting best practices for headlines, CTAs, and value props
2. Use CRO principles for page layout and conversion elements
3. Leverage marketing psychology for persuasion and trust signals
4. Follow copy-editing guidelines for clarity and consistency

## Review Checklist

Before marking any UI/React task complete, verify:
- [ ] No request waterfalls (parallel data fetching)
- [ ] Dynamic imports for non-critical components
- [ ] Proper error boundaries and loading states
- [ ] Accessibility requirements met
- [ ] No barrel file imports causing bundle bloat

Before marking any copy/marketing task complete, verify:
- [ ] Headlines follow copywriting best practices
- [ ] CTAs are clear and action-oriented
- [ ] Value propositions are compelling
- [ ] Social proof elements present where appropriate
- [ ] CRO principles applied to page structure

## Plugin Usage

### Hookify Plugin
Use the hookify plugin for automated hooks on file changes and git operations.

### Code Review Plugin
Run `/code-review:code-review` before creating PRs to check adherence to these guidelines.

### Frontend Excellence Plugin
Use `/frontend-excellence:frontend` for architecture optimization.
Use `/frontend-excellence:react` for React/Next.js patterns.
Use `/frontend-excellence:ui` for component design.
Use `/frontend-excellence:state` for state management patterns.

### Data Intelligence Plugin
Use `/data-intelligence:analytics` for data analytics and visualization.
Use `/data-intelligence:data` for data processing and transformation.
Use `/data-intelligence:etl` for ETL/ELT pipeline design.
Use `/data-intelligence:timeseries` for time series analysis and forecasting.

### PR Review Toolkit
Use `/pr-review-toolkit:review-pr` for comprehensive PR reviews.

## Plugin-to-Agent Mapping

Plugin commands should be invoked alongside specific agents for enhanced output quality:

### Design Agent Plugin Integration
| Agent | Recommended Plugins | When to Use |
|-------|---------------------|-------------|
| `developer-handoff-agent` | `/frontend-excellence:react`, `/frontend-excellence:state` | After handoff generation for architecture review |
| `page-design-agent` | `/frontend-excellence:ui`, `/frontend-excellence:frontend` | During design spec creation |
| `page-optimization-agent` | `/frontend-excellence:frontend`, `/data-intelligence:analytics` | When analyzing performance metrics |
| `enhanced-critique-agent` | `/frontend-excellence:react`, `/pr-review-toolkit:review-pr` | During comprehensive critique |
| `page-review-agent` | `/frontend-excellence:ui` | When reviewing UI patterns |

### Copy/Marketing Agent Plugin Integration
| Agent | Recommended Plugins | When to Use |
|-------|---------------------|-------------|
| `page-copy-agent` | `/data-intelligence:analytics` | When analyzing copy performance metrics |
| `copy-recommendations-agent` | `/data-intelligence:analytics`, `/data-intelligence:timeseries` | For conversion trend analysis |
| `site-messaging-agent` | `/data-intelligence:analytics` | For message effectiveness tracking |
| `copywriting-proposal-agent` | `/data-intelligence:analytics` | For competitive data analysis |

### Data Processing Agents
| Agent | Recommended Plugins | When to Use |
|-------|---------------------|-------------|
| Any agent processing metrics | `/data-intelligence:data` | For data transformation tasks |
| Analytics dashboards | `/data-intelligence:analytics`, `/data-intelligence:timeseries` | For visualization and forecasting |
| ETL workflows | `/data-intelligence:etl` | For pipeline design |

### Plugin Command Reference

#### /frontend-excellence Commands
- `/frontend-excellence:frontend <requirement>` - Architecture and performance optimization
- `/frontend-excellence:react <requirement>` - React 19 and Next.js 15 patterns
- `/frontend-excellence:state <requirement>` - State management (Redux, Zustand, Context)
- `/frontend-excellence:ui <component-need>` - Component design and styling

#### /data-intelligence Commands
- `/data-intelligence:analytics <question>` - SQL, visualization, insights extraction
- `/data-intelligence:data <task>` - Data processing with jq, pandas, SQL
- `/data-intelligence:etl <requirement>` - ETL/ELT pipeline patterns
- `/data-intelligence:timeseries <requirement>` - Forecasting and anomaly detection

## Skill Files Location

All skills are stored in `.claude/skills/`:
```
.claude/skills/
├── copywriting/              # Marketing copy
├── copy-editing/             # Copy refinement
├── page-cro/                 # Landing page CRO
├── onboarding-cro/           # Onboarding optimization
├── marketing-psychology/     # Psych principles
├── marketing-ideas/          # Creative strategies
├── competitor-alternatives/  # Competitive positioning
├── remotion/                 # Video creation
├── vercel-react-best-practices/  # React/Next.js
└── web-design-guidelines/    # UI guidelines
```

## Adding New Skills

To add a new skill:
1. Create directory in `.claude/skills/[skill-name]/`
2. Add `SKILL.md` with skill instructions
3. Update `lib/types/skills.ts` to add skill reference
4. Update `DEFAULT_AGENT_MAPPINGS` to map skill to relevant agents

## Claude Kit

The `.claude-kit/` directory contains vendored patterns from `everything-claude-code` for enhanced Claude Code workflows.

### Quick Commands

| Command | Description |
|---------|-------------|
| `/plan` | Create implementation plan |
| `/tdd` | Test-driven development workflow |
| `/code-review` | Review code changes |
| `/build-fix` | Fix typecheck/build errors |
| `/refactor-clean` | Refactor following skills |
| `/e2e` | Run Playwright E2E tests |
| `/update-codemaps` | Regenerate codemaps |
| `/learn` | Explore codebase |

### Codemaps

AI-friendly codebase documentation in `codemaps/`:

```bash
# Generate codemaps
npm run codemaps:generate

# Compare with previous
npm run codemaps:diff
```

### Claude Kit Structure

```
.claude-kit/
├── agents/           # Agent definitions
├── commands/         # Slash command definitions
├── rules/            # Coding standards
├── skills/           # Session skills
├── hooks/            # Hook configurations
├── contexts/         # Context presets
├── install/          # Installation scripts
└── examples/         # Example configurations
```

### Installation

```bash
# macOS/Linux
./.claude-kit/install/install.sh

# Windows
powershell -ExecutionPolicy Bypass -File .\.claude-kit\install\install.ps1
```

### Multi-Session Workflows

For phase-based work, use shared task lists:

```bash
CLAUDE_CODE_TASK_LIST_ID=run-$(date +%s) claude -p "Execute Phase 2"
```

See `docs/claude/` for detailed documentation.
