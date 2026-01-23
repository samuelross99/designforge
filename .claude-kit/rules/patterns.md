# Code Patterns

## Agent Pattern

Reference: `lib/agents/developer-handoff-agent.ts`

Key elements:
- Zod schema for output validation
- ClaudeRunner for LLM execution
- SkillLoader for skill injection
- Structured result type

```typescript
// See lib/agents/developer-handoff-agent.ts for full implementation
```

## Orchestration Pattern

Reference: `lib/orchestration/index.ts`

Coordinates multi-phase workflows:

```typescript
class UnifiedOrchestrator {
  async run(config: OrchestratorConfig): Promise<OrchestratorResult> {
    // Phase 0: Setup
    await this.runPhase('setup', config);

    // Phase 1-3: Discovery, Quality, Analysis (parallel)
    await Promise.all([
      this.runPhase('discovery', config),
      this.runPhase('quality', config),
      this.runPhase('analysis', config),
    ]);

    // Continue with dependent phases...
  }
}
```

## Skill Loader Pattern

Reference: `lib/orchestration/skill-loader.ts`

Loads and injects skills into agent prompts:

```typescript
const skillLoader = createSkillLoader({ verbose: true });

const skills = await skillLoader.getSkillContextForAgent(
  'agent-name',
  { framework: 'react-nextjs' }
);
```

## API Route Pattern

```typescript
// app/api/resource/route.ts
import { z } from 'zod';
import { NextResponse } from 'next/server';

const InputSchema = z.object({
  url: z.string().url(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = InputSchema.parse(body);

    const result = await processResource(input);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid input', details: error.errors },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    );
  }
}
```

## Server Component Pattern

```typescript
// app/resource/page.tsx
import { Suspense } from 'react';

async function getData() {
  // Fetch data (runs on server)
  const res = await fetch('...');
  return res.json();
}

export default async function Page() {
  const data = await getData();

  return (
    <Suspense fallback={<Loading />}>
      <DataDisplay data={data} />
    </Suspense>
  );
}
```

## Client Component Pattern

```typescript
// app/components/interactive-widget.tsx
'use client';

import { useState, useCallback } from 'react';

interface Props {
  initialValue: string;
  onSubmit: (value: string) => Promise<void>;
}

export function InteractiveWidget({ initialValue, onSubmit }: Props) {
  const [value, setValue] = useState(initialValue);
  const [loading, setLoading] = useState(false);

  const handleSubmit = useCallback(async () => {
    setLoading(true);
    try {
      await onSubmit(value);
    } finally {
      setLoading(false);
    }
  }, [value, onSubmit]);

  return (
    <div>
      <input value={value} onChange={e => setValue(e.target.value)} />
      <button onClick={handleSubmit} disabled={loading}>
        {loading ? 'Submitting...' : 'Submit'}
      </button>
    </div>
  );
}
```

## Parallel Data Fetching Pattern

```typescript
// GOOD: Parallel fetching
async function loadPageData(userId: string) {
  const [user, runs, metrics] = await Promise.all([
    fetchUser(userId),
    fetchRuns(userId),
    fetchMetrics(userId),
  ]);

  return { user, runs, metrics };
}

// BAD: Sequential fetching (waterfall)
async function loadPageData(userId: string) {
  const user = await fetchUser(userId);
  const runs = await fetchRuns(userId);  // Waits for user
  const metrics = await fetchMetrics(userId);  // Waits for runs

  return { user, runs, metrics };
}
```

## Dynamic Import Pattern

```typescript
// For heavy components not needed on initial load
import dynamic from 'next/dynamic';

const HeavyChart = dynamic(
  () => import('../components/heavy-chart'),
  {
    loading: () => <ChartSkeleton />,
    ssr: false,  // If client-only
  }
);
```
