# Post-Agent Run Hook

Triggered after any DesignForge agent completes execution. Validates output and logs metrics.

## Validation Checks

### Output Schema Validation
Ensure agent output matches expected schema:
- developer-handoff-agent → DeveloperHandoffOutputSchema
- page-design-agent → PageDesignSpecSchema
- enhanced-critique-agent → EnhancedDesignCritiqueOutputSchema

### Skill Compliance Checks

#### For Design Agents
After `developer-handoff-agent`:
- [ ] Generated component specs follow React best practices
- [ ] No barrel imports in recommended file structure
- [ ] Dynamic imports suggested for heavy components
- [ ] Accessibility requirements included

After `page-design-agent`:
- [ ] UI specs include responsive breakpoints
- [ ] Animation specs follow Remotion patterns (if applicable)
- [ ] Accessibility attributes specified

#### For Copy Agents
After `page-copy-agent`:
- [ ] Headlines follow copywriting best practices
- [ ] CTAs are action-oriented
- [ ] Value propositions identified

After `copy-recommendations-agent`:
- [ ] Recommendations align with CRO principles
- [ ] Priority scoring is reasonable

## Metrics Logging

```typescript
interface AgentRunMetrics {
  agentType: AgentType;
  runId: string;
  duration: number;
  skillsInjected: string[];
  skillContentSize: number;
  outputValid: boolean;
  complianceScore: number;
  warnings: string[];
}
```

## Post-Run Actions

### On Success
1. Log metrics to run manifest
2. Update checkpoint if configured
3. Emit success event for UI

### On Failure
1. Log error details
2. Trigger rollback if in autofix mode
3. Notify user with actionable feedback

### On Partial Success
1. Log warnings
2. Continue pipeline but flag for review
3. Include warnings in final report
