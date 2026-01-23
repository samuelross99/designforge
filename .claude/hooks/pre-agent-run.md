# Pre-Agent Run Hook

Triggered before any DesignForge agent executes. Ensures proper skill injection and context loading.

## Hook Implementation

This hook should be integrated into the orchestrator before agent execution.

### Integration Point
```typescript
// In workflow-orchestrator.ts or designer-orchestrator.ts
async function runAgent(agentType: AgentType, input: any) {
  // PRE-AGENT HOOK
  await preAgentHook(agentType, input);

  // Run the agent
  const result = await agent.run(input);

  // POST-AGENT HOOK
  await postAgentHook(agentType, result);

  return result;
}
```

## Agent-Specific Validations

### developer-handoff-agent
**Pre-run checks:**
- [ ] Skill context includes vercel-react-best-practices (FULL)
- [ ] Remotion skill loaded if video content detected
- [ ] Framework target is valid
- [ ] Page designs are properly formatted

### page-design-agent
**Pre-run checks:**
- [ ] Skill context includes web-design-guidelines
- [ ] Previous phase outputs are available
- [ ] Brand guidelines loaded if available
- [ ] Sitemap page specification is valid

### page-copy-agent
**Pre-run checks:**
- [ ] Copywriting skill loaded
- [ ] Marketing psychology skill loaded
- [ ] Target audience context available
- [ ] Screenshot paths valid (if provided)

### enhanced-critique-agent
**Pre-run checks:**
- [ ] Web design guidelines loaded
- [ ] Knowledge base context summarized
- [ ] Depth mode specified (quick/standard/comprehensive)

## Skill Loading Validation

```typescript
// Validate skills are properly loaded
function validateSkillLoading(agentType: AgentType, skillContent: string): void {
  const requiredSkills = getRequiredSkillsForAgent(agentType);

  for (const skill of requiredSkills) {
    if (!skillContent.includes(skill.marker)) {
      throw new Error(`Required skill '${skill.name}' not loaded for ${agentType}`);
    }
  }
}
```

## Enforcement
- **Blocking:** Missing required skills, invalid input format
- **Warning:** Optional skills not loaded, suboptimal context
