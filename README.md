# DesignForge

AI-powered design review, quality assurance, copywriting analysis, and asset generation platform for web applications — with an interactive dashboard for implementation planning.

## Overview

DesignForge is a comprehensive design QA system that uses Claude for intelligent analysis and Gemini for asset generation. It captures screenshots, analyzes UI/UX, reviews copywriting, generates professional image/video assets, and provides an interactive dashboard for reviewing and approving implementation plans.

## Key Features

- **Multi-Phase AI Analysis**: Visual/UX and Copywriting tracks run in parallel
- **Interactive Dashboard**: Real-time progress tracking at localhost:4000
- **Implementation Planning**: Accept/reject improvements with explanations
- **Claude Code Integration**: Generate prompts for implementing approved changes
- **Asset Generation**: Create images/videos with Gemini (Nano Banana Pro, Veo 3.1)

## Standalone Installation

DesignForge can be copied to any repository and run as a standalone package.

### Step 1: Copy the designforge folder

```bash
cp -r /path/to/designforge /path/to/your-project/
```

### Step 2: Install dependencies

```bash
cd your-project/designforge
npm install
```

### Step 3: Install Playwright browsers

```bash
npx playwright install chromium
```

### Step 4: Configure environment

```bash
cp .env.example .env.local
# Edit .env.local with your target URL
```

### Step 5: Run DesignForge

```bash
# CLI only
npm run review

# With interactive dashboard
npm run dashboard        # Start dashboard at localhost:4000
npm run review:ui        # Start both dashboard and review
```

## Reviewing External Projects

DesignForge can run as a completely independent application, reviewing any web project running on a separate server. This enables code-aware analysis where suggestions reference specific files in your codebase.

### Setup: Two Dev Servers

```
┌──────────────────────┐     ┌──────────────────────┐
│  DesignForge         │     │  Your Project        │
│  localhost:4000      │────▶│  localhost:3000      │
│  (Dashboard + API)   │     │  (Site being reviewed)│
└──────────────────────┘     └──────────────────────┘
         │
         ▼
┌──────────────────────┐
│  Codebase Path       │
│  C:/projects/mysite  │
│  (Source inspection) │
└──────────────────────┘
```

### Step 1: Start your project

```bash
# In your project directory
cd /path/to/your-project
npm run dev  # Runs on localhost:3000
```

### Step 2: Start DesignForge dashboard

```bash
# In a separate terminal, from the designforge directory
cd /path/to/designforge
npm run dashboard  # Runs on localhost:4000
```

### Step 3: Configure the review

1. Open `http://localhost:4000` in your browser
2. Enter the **Target URL**: `http://localhost:3000`
3. Click **"Show Codebase Options"** to expand advanced settings
4. Enter the **Codebase Path**: `/path/to/your-project` (absolute path)
5. The dashboard will validate the path and show:
   - Detected framework (Next.js, React, Vue, etc.)
   - Source file count
   - Package version
6. Click **"Start Review"**

### Code-Aware Analysis

When you provide a codebase path, DesignForge enables **code-aware analysis**:

| Feature | Without Codebase | With Codebase |
|---------|-----------------|---------------|
| Issue Detection | Visual only | Visual + Code |
| Suggested Fixes | Generic CSS/HTML | Specific file:line references |
| Implementation Plan | Manual lookup | Direct file paths |
| Claude Code Prompts | Conceptual | File-specific commands |

**Example improvement item with code awareness:**

```markdown
### Fix missing alt text on hero image (High Priority)
- **File**: `app/page.tsx:42`
- **Current**: `<Image src={hero} className="w-full" />`
- **Suggested**: Add descriptive alt attribute
- **Fix**: `<Image src={hero} className="w-full" alt="Team collaborating on design" />`
```

### Example Workflow

```bash
# Terminal 1: Your project
cd ~/projects/my-ecommerce-site
npm run dev
# Server running at http://localhost:3000

# Terminal 2: DesignForge
cd ~/tools/designforge
npm run dashboard
# Dashboard running at http://localhost:4000

# Browser: Configure review
# Target URL: http://localhost:3000
# Codebase Path: C:/Users/me/projects/my-ecommerce-site
# Click "Start Review"
```

### Supported Frameworks

DesignForge auto-detects these frameworks from `package.json`:

| Framework | Detection |
|-----------|-----------|
| Next.js | `next` dependency |
| React | `react` dependency |
| Vue | `vue` dependency |
| Angular | `@angular/core` dependency |
| Svelte | `svelte` dependency |

Framework detection helps tailor suggestions to your stack (e.g., suggesting `<Image>` for Next.js vs `<img>` for vanilla React).

## Interactive Dashboard

The dashboard provides a visual interface for:

### 1. Real-Time Progress Tracking
- Live phase progress with SSE streaming
- Issue count updates as they're found
- Screenshot gallery as captures complete

### 2. Implementation Plan Review
- View all suggested improvements
- **Accept** items to include in implementation
- **Reject** items with reasons
- **Modify** suggestions with custom notes
- Answer contextual questions

### 3. Claude Code Prompt Generation
- Generate comprehensive prompts from approved items
- One-click copy to clipboard
- Token count estimation
- Constraints from rejected items included

### Starting the Dashboard

```bash
# Start dashboard only (port 4000)
npm run dashboard

# Start dashboard and run review simultaneously
npm run review:ui

# Production build
npm run build:dashboard
npm run start:dashboard
```

### Dashboard URLs

| URL | Purpose |
|-----|---------|
| `http://localhost:4000` | Dashboard home |
| `http://localhost:4000/runs` | Run history |
| `http://localhost:4000/runs/[id]` | Run detail with plan editor |

## CLI Commands

```bash
designforge <command> [options]

Commands:
  review              Run design review on target pages
  baseline [action]   Manage baselines (capture, diff, list)
  promote             Promote baseline to new version
  validate-skills     Validate skill configurations
  init                Initialize config in current directory
  help                Show help message
  version             Show version

Examples:
  designforge review                # Run smoke review
  designforge review --mode=audit   # Run full audit
  designforge baseline capture      # Capture baseline
```

## Workflow: From Review to Implementation

```
┌─────────────────┐
│  Run Review     │  npm run review:ui
└────────┬────────┘
         ▼
┌─────────────────┐
│  Dashboard      │  localhost:4000
│  View Progress  │
└────────┬────────┘
         ▼
┌─────────────────┐
│  Review Plan    │  Accept/Reject items
│  Answer Qs      │  Provide feedback
└────────┬────────┘
         ▼
┌─────────────────┐
│ Generate Prompt │  Click "Generate Prompt"
└────────┬────────┘
         ▼
┌─────────────────┐
│ Copy to Claude  │  Paste in Claude Code
│ Code            │  to implement changes
└─────────────────┘
```

## Core Features

### 1. Multi-Phase Design Review

**Visual/UX Track (Phases 1-4)**
- Phase 1: Page Review - Layout, spacing, visual hierarchy
- Phase 2: Site Context - Cross-page patterns, design system gaps
- Phase 3: Page Optimization - Specific fixes with Tailwind classes
- Phase 4: Enhanced Critique - Priority ranking, impact assessment

**Copywriting Track (Phases 1C-4C)**
- Phase 1C: Page Copy Analysis - Headlines, CTAs, value proposition
- Phase 2C: Site Messaging - Brand voice consistency, tone alignment
- Phase 3C: Copy Recommendations - Rewrites, microcopy suggestions
- Phase 4C: Copywriting Proposal - Full rewrites, A/B test suggestions

### 2. Asset Generation (Gemini)

**Image Generation**
| Model | ID | Best For |
|-------|-----|----------|
| Nano Banana | `gemini-2.5-flash-image` | Fast iteration, icons |
| **Nano Banana Pro** | `gemini-3-pro-image-preview` | Hero images, 4K, identity consistency |

**Video Generation**
| Model | ID | Best For |
|-------|-----|----------|
| **Veo 3.1** | `veo-3.1-generate-preview` | Hero videos, demos, native audio |
| Veo 3.1 Fast | `veo-3.1-fast-generate-preview` | Quick previews, backgrounds |

### 3. Quality Checkers

- **Accessibility**: Axe-core integration
- **Contrast**: WCAG color contrast validation
- **Touch Targets**: Mobile tap target sizing
- **Headings**: Heading hierarchy validation
- **SEO**: Meta tags, structured data
- **Console**: Error detection

### 4. Baseline Management

```bash
designforge baseline capture   # Capture new baseline
designforge baseline diff      # Compare against baseline
designforge promote            # Promote to new version
```

## Configuration

### Environment Variables

```bash
# Run mode: smoke (fast), review (AI-gated), audit (comprehensive)
DESIGNFORGE_MODE=smoke

# Environment: local, staging, production
DESIGNFORGE_ENV=local

# Target URLs
DESIGNFORGE_TARGET_LOCAL=http://localhost:3000
DESIGNFORGE_TARGET_STAGING=https://staging.example.com
DESIGNFORGE_TARGET_PRODUCTION=https://example.com

# Gemini API Key (for asset generation)
GEMINI_API_KEY=your-api-key-here
```

### Config File

Create `designforge.config.ts` in your project root:

```typescript
import type { DesignForgeConfig } from 'designforge';

const config: Partial<DesignForgeConfig> = {
  mode: 'smoke',
  environment: 'local',

  targets: {
    local: {
      baseUrl: process.env.DESIGNFORGE_TARGET_LOCAL || 'http://localhost:3000',
      waitForNetworkIdle: true,
    },
  },

  pages: [
    { path: '/', type: 'landing', name: 'Home' },
    { path: '/about', type: 'content', name: 'About' },
  ],

  breakpoints: {
    mobile: 375,
    tablet: 768,
    desktop: 1280,
    wide: 1920,
  },

  checkers: {
    axe: true,
    contrast: true,
    touchTarget: true,
    heading: true,
    seo: true,
    console: true,
  },
};

export default config;
```

## Model Selection Policy

| Task Type | Model | Notes |
|-----------|-------|-------|
| Analysis, Critique | **Claude** | All code/design analysis |
| Planning, Autofix | **Claude** | Implementation tasks |
| Image Generation | **Gemini** | Only when explicitly requested |
| Video Generation | **Gemini** | Only when explicitly requested |

**Important**: Gemini is NEVER used for analysis tasks. Claude handles all intelligent reasoning.

## Directory Structure

```
designforge/
├── package.json         # Standalone package config
├── tsconfig.json        # TypeScript config
├── next.config.js       # Dashboard Next.js config
├── tailwind.config.js   # Dashboard styling
├── .env.example         # Environment template
├── README.md            # This file
├── ARCHITECTURE.md      # System architecture
├── app/                 # Dashboard (Next.js)
│   ├── api/             # API routes
│   │   └── runs/        # Run management endpoints
│   ├── runs/[id]/       # Run detail pages
│   ├── page.tsx         # Dashboard home
│   ├── layout.tsx       # App layout
│   └── globals.css      # Tailwind styles
├── bin/
│   └── designforge.ts   # Main CLI entry point
├── cli/                 # Individual CLI commands
├── lib/
│   ├── agents/          # AI agents (Claude-powered)
│   ├── asset-generation/ # Gemini image/video generation
│   ├── server/          # Dashboard backend
│   │   ├── event-emitter.ts
│   │   ├── run-manager.ts
│   │   ├── plan-generator.ts
│   │   └── prompt-generator.ts
│   ├── capture/         # Screenshot capture
│   ├── checkers/        # Quality checkers
│   ├── orchestration/   # Claude runner
│   └── types/           # Zod schemas
├── __tests__/           # Test suites
└── qa/                  # Generated reports
```

## API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/runs` | GET | List recent runs |
| `/api/runs` | POST | Start new review |
| `/api/runs/[id]` | GET | Get run details |
| `/api/runs/[id]/stream` | GET | SSE progress stream |
| `/api/runs/[id]/plan` | GET | Get implementation plan |
| `/api/runs/[id]/plan` | PATCH | Update plan with decisions |
| `/api/runs/[id]/prompt` | GET | Generate Claude Code prompt |
| `/api/codebase` | POST | Validate codebase path |

## Generated Prompt Format

When you generate a prompt, it includes:

```markdown
# Design Implementation Request

Based on DesignForge analysis of **Your Site**, implement the following approved changes.

## Context
- Site: http://localhost:3000
- Review Date: January 20, 2026
- Accepted Improvements: 12

## Accepted Improvements (12 items)

### Accessibility
1. **Add missing alt text to hero image** (High Priority)
   - Current: <img src="hero.jpg">
   - Suggested: Add descriptive alt attribute
   - Files: app/page.tsx

### Visual Design
2. **Increase button contrast** (Medium Priority)
   ...

## User Decisions
- Rejected mobile nav changes (reason: "redesign planned")
- Preferred option B for card spacing

## Constraints
- Do not modify the header component
- Preserve existing animation timings
```

## Testing

```bash
npm test                         # Run all tests
npm test -- model-constants.test.ts  # Specific test
npm run test:watch               # Watch mode
```

## Dependencies

| Package | Purpose |
|---------|---------|
| `next` | Dashboard framework |
| `react` | Dashboard UI |
| `playwright` | Browser automation |
| `@axe-core/playwright` | Accessibility testing |
| `tailwindcss` | Dashboard styling |
| `zod` | Schema validation |
| `@google/generative-ai` | Gemini API |

## Troubleshooting

### Dashboard not starting
```bash
# Check port 4000 is available
netstat -ano | findstr :4000

# Try different port
PORT=4001 npm run dashboard
```

### Browser not found
```bash
npx playwright install chromium
```

### Config not loading
Ensure `.env.local` exists in the project root.

### Codebase path not validating
```bash
# Ensure the path is absolute, not relative
# Correct: C:/Users/me/projects/mysite
# Wrong: ./mysite or ../mysite

# Check the path exists
ls /path/to/your-project

# Verify it contains package.json
ls /path/to/your-project/package.json
```

### Code-aware analysis not working
- Ensure "Show Codebase Options" is expanded
- Enter the **absolute** path to your project root
- Wait for the green checkmark showing path validation
- The project name should auto-populate from package.json

## Documentation

| Document | Description |
|----------|-------------|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | System architecture diagrams |
| [Model Constants](./lib/asset-generation/model-constants.ts) | Gemini model specs |
| [Server Types](./lib/server/types.ts) | Dashboard API types |

---

*Last updated: January 2026*
