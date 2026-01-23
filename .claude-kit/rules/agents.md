# Agent Development Rules

## Agent Structure

All agents follow this pattern:

```typescript
import { z } from 'zod';
import { ClaudeRunner } from '../orchestration/claude-runner';
import { SkillLoader, createSkillLoader } from '../orchestration/skill-loader';
import type { SkillContext } from '../types/skills';

// 1. Define output schema with Zod
export const OutputSchema = z.object({
  field: z.string(),
  items: z.array(z.object({...})),
});
export type Output = z.infer<typeof OutputSchema>;

// 2. Define input interface
export interface AgentInput {
  required: string;
  optional?: string;
}

// 3. Define options interface
export interface AgentOptions {
  runnerConfig?: ClaudeRunnerConfig;
  timeoutMs?: number;
  verbose?: boolean;
}

// 4. Implement agent class
export class SomeAgent {
  private options: Required<AgentOptions>;
  private runner: ClaudeRunner;
  private skillLoader: SkillLoader;

  constructor(options: AgentOptions = {}) {
    this.options = {
      runnerConfig: options.runnerConfig ?? {},
      timeoutMs: options.timeoutMs ?? 120000,
      verbose: options.verbose ?? false,
    };

    this.runner = new ClaudeRunner({
      ...this.options.runnerConfig,
      jsonOutput: true,
    });

    this.skillLoader = createSkillLoader({ verbose: this.options.verbose });
  }

  async buildPrompt(input: AgentInput): Promise<string> {
    const skillContent = await this.skillLoader.getSkillContextForAgent(
      'some-agent',
      { /* context */ }
    );

    return this.template
      .replace('{{SKILL_CONTEXT}}', skillContent)
      .replace('{{INPUT}}', JSON.stringify(input));
  }

  async execute(input: AgentInput): Promise<Result> {
    const prompt = await this.buildPrompt(input);

    return this.runner.run({
      prompt,
      outputSchema: OutputSchema,
      schemaName: 'Output',
    });
  }
}
```

## Skill Injection

### Register Agent in Skill Loader

Update `lib/orchestration/skill-loader.ts`:

```typescript
const DEFAULT_AGENT_MAPPINGS = {
  // Add new agent
  'some-agent': ['skill-a', 'skill-b'],
};
```

### Use Skill Context

```typescript
const skillContext: SkillContext = {
  framework: 'react-nextjs',
  hasVideo: false,
  pageType: 'landing',
};

const skills = await this.skillLoader.getSkillContextForAgent(
  'some-agent',
  skillContext
);
```

## Prompt Templates

Store in `lib/agents/prompts/agent-name.md`:

```markdown
# Agent Name

You are an expert in [domain].

## Context

{{SKILL_CONTEXT}}

## Input

{{INPUT}}

## Instructions

[What the agent should do]

## Output Format

Respond with JSON matching the schema.
```

## Output Validation

Always use Zod schemas:

```typescript
const result = await this.runner.run({
  prompt,
  outputSchema: OutputSchema,  // Validates response
  schemaName: 'OutputName',
});

if (!result.success) {
  throw new Error(result.error);
}

// result.output is typed and validated
```

## Error Handling

```typescript
async execute(input: AgentInput): Promise<AgentResult> {
  const startTime = Date.now();

  try {
    const prompt = await this.buildPrompt(input);
    const result = await this.runner.run({ prompt, outputSchema });

    return {
      success: true,
      output: result.output,
      durationMs: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: Date.now() - startTime,
    };
  }
}
```

## Logging

```typescript
private log(level: 'info' | 'warn' | 'error', message: string): void {
  if (this.options.verbose || level === 'error') {
    console.log(`[AgentName] [${level.toUpperCase()}] ${message}`);
  }
}
```

## Reference Implementation

See `lib/agents/developer-handoff-agent.ts` for a comprehensive example.
