# Coding Style Rules

## TypeScript

### Types
- Use explicit types, avoid `any`
- Prefer `interface` for objects, `type` for unions/primitives
- Export types from `lib/types/`
- Use Zod schemas for runtime validation

```typescript
// Preferred
interface RunInput {
  url: string;
  options?: RunOptions;
}

// For runtime validation
const RunInputSchema = z.object({
  url: z.string().url(),
  options: RunOptionsSchema.optional(),
});
```

### Naming
- `PascalCase` for classes, interfaces, types, React components
- `camelCase` for variables, functions, methods
- `UPPER_SNAKE_CASE` for constants
- `kebab-case` for file names

```typescript
// Class
class DeveloperHandoffAgent { }

// Interface
interface AgentOptions { }

// Function
function buildPrompt() { }

// Constant
const DEFAULT_TIMEOUT_MS = 30000;

// File
// developer-handoff-agent.ts
```

### Imports
- Group imports: external, internal, types
- Use path aliases when configured
- Prefer named exports over default

```typescript
// External
import { z } from 'zod';

// Internal
import { ClaudeRunner } from '../orchestration/claude-runner';
import { SkillLoader } from '../orchestration/skill-loader';

// Types
import type { SkillContext } from '../types/skills';
```

## React

### Components
- Use function components
- Prefer Server Components (Next.js App Router)
- Add `'use client'` only when needed

```typescript
// Server Component (default)
export function RunsPage() {
  return <div>...</div>;
}

// Client Component (when needed)
'use client';

import { useState } from 'react';

export function InteractiveWidget() {
  const [state, setState] = useState(null);
  return <div>...</div>;
}
```

### Props
- Define with interface
- Destructure in function signature
- Use children properly

```typescript
interface ButtonProps {
  variant: 'primary' | 'secondary';
  onClick: () => void;
  children: React.ReactNode;
}

export function Button({ variant, onClick, children }: ButtonProps) {
  return (
    <button className={styles[variant]} onClick={onClick}>
      {children}
    </button>
  );
}
```

## File Organization

```
lib/
├── agents/           # Agent classes
│   ├── some-agent.ts
│   └── prompts/      # Prompt templates
├── orchestration/    # Coordination
├── types/            # Type definitions
└── utils/            # Utilities

app/
├── api/              # API routes
│   └── runs/
│       └── route.ts
├── components/       # Shared components
└── [page]/           # Page routes
    └── page.tsx
```

## Error Handling

- Use try/catch for async operations
- Return structured errors
- Log errors appropriately

```typescript
try {
  const result = await agent.execute(input);
  return { success: true, output: result };
} catch (error) {
  console.error('[AgentName]', error);
  return {
    success: false,
    error: error instanceof Error ? error.message : 'Unknown error'
  };
}
```
