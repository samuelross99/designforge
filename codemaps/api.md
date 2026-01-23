# API Codemap

**Generated**: (Run `npm run codemaps:generate` to populate)

## API Routes

Run codemap generation to populate API routes.

## Route Patterns

### Dynamic Routes

- `[id]` - Dynamic segment (e.g., `/api/runs/[id]`)
- `[...slug]` - Catch-all segment

### Request Handling

```typescript
// app/api/resource/route.ts
import { NextResponse } from 'next/server';
import { z } from 'zod';

const InputSchema = z.object({
  field: z.string(),
});

export async function POST(request: Request) {
  const body = await request.json();
  const input = InputSchema.parse(body);

  // Process request
  const result = await processResource(input);

  return NextResponse.json(result);
}
```

## Error Handling

Standard error response format:

```json
{
  "error": "Error message",
  "details": { ... }
}
```

Status codes:
- 400: Bad Request (validation error)
- 401: Unauthorized
- 404: Not Found
- 500: Internal Server Error

---

*Run `npm run codemaps:generate` to update this file*
