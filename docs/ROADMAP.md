# DesignForge Roadmap

## Overview

DesignForge is an AI-powered design quality assurance system for web applications. This document outlines the MVP implementation completed and planned future enhancements.

---

## MVP Implementation Summary

The MVP was implemented across 93 stories in the following phases:

### Phase 1: Package Structure (Stories 0-7)
- Package skeleton with directory structure
- Git LFS configuration for baseline artifacts
- Environment variables and configuration schemas
- Config loader utilities with validation

### Phase 2: Capture System (Stories 8-12)
- Evidence pack schemas for screenshots, DOM, console, network
- StabilityController for deterministic page capture
- Evidence pack builder with hash verification
- CaptureOrchestrator wrapping Playwright
- Mask lifecycle management for baseline exclusions

### Phase 3: Checkers (Stories 13-23)
- Issue schemas with tiered fingerprints
- Stable ID generator for issue deduplication
- BaseChecker abstract class with normalization pipeline
- **Implemented checkers:**
  - AxeChecker (WCAG accessibility via axe-core)
  - ContrastChecker (WCAG 2.1 AA color contrast)
  - TouchTargetChecker (WCAG 2.2 target size)
  - HeadingChecker (heading hierarchy validation)
  - SEOChecker (meta tags, OpenGraph, JSON-LD)
  - ConsoleChecker (error/warning detection)
- Layout extractor for regression detection
- runAllCheckers aggregation helper

### Phase 4: Baseline System (Stories 24-32)
- Baseline schemas (manifest, entry, comparison)
- BaselineManager for CRUD operations
- Visual diff engine with pixelmatch
- Region classification (added/removed/changed)
- SnapshotComparator for multi-breakpoint comparison
- Promote command for baseline updates
- Drift threshold configuration

### Phase 5: Commands & CLI (Stories 33-49)
- design-baseline command with capture + check
- design-promote command for baseline promotion
- design-review command for review-only analysis (stops before autofix)
- PR comment generation from reports
- CI failure thresholds with budget enforcement
- Report generator (JSON + Markdown)
- Autofix command with safety controls

### Phase 6: Orchestration (Stories 50-65)
- Agent role configurations and tool allowlists
- Planning agent for task decomposition
- Vision critique agent for screenshot analysis
- Synthesis agent for multi-source aggregation
- Debate orchestrator for multi-turn refinement
- Budget tracking and rate limiting
- Run context and state management

### Phase 7: Verification (Stories 66-80)
- Verification runner for multi-checker execution
- Axe runner integration tests
- Snapshot verification with threshold configuration
- PR report generation with issue summaries
- CI integration with GitHub Actions outputs

### Phase 8: Site Planning (Stories 81-87)
- Route inventory detection from file system
- Sitemap generator with hierarchy preservation
- Page spec generator with section templates
- Asset brief generator (prompts-only, no Gemini calls)
- Plan assembler for complete site improvement plans
- Skill taxonomy documentation (9 skills)

### Phase 9: Agent Integration (Stories 88-93)
- Agent role configs with model policy (Claude-only)
- Agent interfaces and prompt templates
- Skills validation command
- GitHub Actions design-review workflow
- PR comment posting automation
- Roadmap documentation (this file)

---

## Post-MVP Enhancements

### Richer Layout Models
- **Semantic region classification**: Identify hero, footer, sidebar, content areas
- **Component library detection**: Detect shadcn/ui, Magic UI, custom components
- **Design token extraction**: Extract colors, typography, spacing from styles
- **Layout grammar**: Define expected patterns for page types

### Improved Drift Detection
- **Perceptual hashing**: Use pHash/dHash for more robust visual comparison
- **Structural similarity (SSIM)**: Better quality metrics for visual changes
- **Text-aware comparison**: Ignore expected text changes (dates, counts)
- **Animation detection**: Identify animated regions for mask suggestions

### Incremental Baselines
- **Per-component baselines**: Baseline individual components, not just pages
- **Branch-specific baselines**: Maintain baselines per feature branch
- **Auto-promotion**: Automatically promote on merge to main
- **Baseline inheritance**: Inherit from parent branch on creation

### Dashboards & Trends
- **Quality score trends**: Track design quality over time
- **Issue heatmaps**: Visualize problem areas across pages
- **Checker statistics**: Performance and coverage metrics
- **Team metrics**: Issues per developer, fix rates

### Scheduled Audits
- **Cron-based reviews**: Weekly/monthly full audits
- **Regression alerts**: Notify on quality degradation
- **Competitor monitoring**: Track competitor design changes
- **A/B test validation**: Verify design consistency across variants

---

## Plugin Integrations

### Context7 Documentation
- Fetch up-to-date library documentation during reviews
- Validate component usage against current best practices
- Include relevant code snippets in fix suggestions

### Ralph Loop Workflow
- Integrate with `/ralph-loop` for autonomous implementation
- Use PRD stories to drive design improvements
- Track progress in `plans/progress.txt`
- Automatic commit and CI verification

### Code Review Integration
- Post DesignForge results alongside CodeRabbit reviews
- Unified fix plans from multiple AI reviewers
- Cross-reference design issues with code changes
- Automatic issue resolution with `/fix-ci`

### Gemini Asset Generation
- Generate placeholder images from asset briefs
- Create video assets for marketing pages
- Maintain prompts-only policy during review
- Batch asset generation on approval

---

## Operational Guidance

### Long-Running Agent Loops

When running DesignForge in agent loops:

1. **Budget Management**
   - Set `DESIGNFORGE_MAX_BUDGET_USD` to prevent runaway costs
   - Use `smoke` mode for quick checks, `review` for thorough analysis
   - Monitor API usage via `ANTHROPIC_API_KEY` dashboard

2. **CI Integration**
   - Enable `DESIGNFORGE_CI_FAIL_ON_CRITICAL` for PR blocking
   - Upload `designforge/qa/` as workflow artifacts
   - Post PR comments using `design-review.yml` workflow

3. **Baseline Maintenance**
   - Run `npm run designforge:baseline` on main branch regularly
   - Review proposed masks in `designforge/baselines/masks.json`
   - Promote baselines only after visual verification

4. **Review-Only Mode**
   - Use `npm run designforge:review` for planning without autofix
   - Generates critique, synthesis, and implementation plan
   - Outputs to `designforge/qa/` for human review
   - Use `--no-plan` to skip implementation plan generation
   - Use `--max-tasks N` to limit plan complexity

5. **Error Recovery**
   - Autofix has rollback support (`--dry-run` mode)
   - Failed captures don't crash the run (graceful degradation)
   - Issue deduplication prevents duplicate reports

### Model Policy

DesignForge enforces strict model selection:

- **Claude models only** for analysis, critique, and planning
- **Gemini models** only for asset generation (images, video)
- No Gemini calls during review/audit modes
- Prompts-only output for asset briefs

### Skill Development

When adding new skills to `designforge/skills/`:

1. Follow the standard structure:
   - When to Use
   - Inputs (table)
   - Outputs (table)
   - Step-by-Step Procedure
   - Related Skills

2. Run validation: `npm run designforge:validate-skills`

3. Ensure determinism guarantees are documented

---

## Version History

| Version | Date | Description |
|---------|------|-------------|
| 0.1.0 | 2026-01-09 | MVP complete (Stories 0-93) |
| 0.1.1 | 2026-01-10 | Added design-review command for review-only analysis |

---

## Contributing

See the main project CLAUDE.md for development guidelines. Key points:

- Use Tailwind CSS for all styling
- Follow shadcn/ui patterns for components
- Run CI verification after each phase
- Document all skills with proper structure
