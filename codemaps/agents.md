# Agents Codemap

**Generated**: (Run `npm run codemaps:generate` to populate)

## Agent Inventory

Run codemap generation to populate agent list.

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

## Skill Mappings

Based on `lib/orchestration/skill-loader.ts`:

| Agent Type | Skills Injected |
|------------|-----------------|
| developer-handoff-agent | vercel-react-best-practices, remotion |
| page-design-agent | vercel-react-best-practices, web-design-guidelines |
| page-copy-agent | copywriting, copy-editing, marketing-psychology |
| code-reviewer | vercel-react-best-practices, web-design-guidelines |

---

*Run `npm run codemaps:generate` to update this file*
