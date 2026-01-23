# Security Rules

## Environment Variables

- NEVER hardcode API keys, passwords, or secrets
- Use `process.env.VARIABLE_NAME` for sensitive values
- Document all env vars in `.env.example`
- Add sensitive files to `.gitignore`

## Input Validation

- ALWAYS validate user input with Zod schemas
- Validate at API route boundaries
- Sanitize before database operations
- Use parameterized queries

```typescript
// Required pattern for API routes
const InputSchema = z.object({
  url: z.string().url(),
  id: z.string().uuid(),
});

export async function POST(request: Request) {
  const input = InputSchema.parse(await request.json());
  // Now safe to use input.url and input.id
}
```

## Command Execution

- Use `spawn()` with array arguments for safety
- Use the project's `execFileNoThrow` utility when available
- Never interpolate user input into commands

```typescript
// CORRECT: Use spawn with array arguments
import { spawn } from 'child_process';
spawn('npm', ['run', 'test']);

// CORRECT: Use project utility
import { execFileNoThrow } from '../utils/execFileNoThrow.js';
await execFileNoThrow('npm', ['run', 'test']);
```

## XSS Prevention

- React escapes by default - use JSX expressions
- Sanitize with DOMPurify when HTML is required
- Avoid innerHTML where possible

## URL Handling

- Validate URL origins before redirects
- Use allowlists for external URLs
- Parse with `new URL()` to validate format

## Dependencies

- Run `npm audit` regularly
- Update dependencies with security patches
- Review new dependencies before adding

## Logging

- Never log sensitive data (passwords, tokens, PII)
- Use structured logging
- Log security-relevant events (auth failures, etc.)
