# Testing Rules

## Test Stack

| Tool | Purpose | Location |
|------|---------|----------|
| Vitest | Unit tests | `*.test.ts` files |
| Playwright | E2E tests | `e2e/` directory |

## Coverage Targets

| Category | Target |
|----------|--------|
| Agents | 80% |
| Utilities | 90% |
| API Routes | 70% |
| E2E Critical Paths | 100% |

## Unit Test Structure

```typescript
// lib/utils/__tests__/some-util.test.ts
import { describe, it, expect, vi } from 'vitest';
import { someUtil } from '../some-util';

describe('someUtil', () => {
  it('should return expected result for valid input', () => {
    const result = someUtil('valid');
    expect(result).toBe('expected');
  });

  it('should throw for invalid input', () => {
    expect(() => someUtil('')).toThrow();
  });
});
```

## Agent Testing

```typescript
// lib/agents/__tests__/some-agent.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SomeAgent } from '../some-agent';

describe('SomeAgent', () => {
  let agent: SomeAgent;

  beforeEach(() => {
    agent = new SomeAgent({ verbose: false });
  });

  it('should generate valid output', async () => {
    const result = await agent.execute(mockInput);

    expect(result.success).toBe(true);
    expect(result.output).toBeDefined();
  });

  it('should inject skills into prompt', async () => {
    const prompt = await agent.buildPrompt(mockInput);

    expect(prompt).toContain('skill-content');
  });
});
```

## E2E Test Structure

```typescript
// e2e/some-page.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Some Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/some-page');
  });

  test('should display content', async ({ page }) => {
    await expect(page.getByRole('heading')).toBeVisible();
  });

  test('should handle user interaction', async ({ page }) => {
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect(page.getByText('Success')).toBeVisible();
  });
});
```

## Mocking

### API Mocks

```typescript
vi.mock('../orchestration/claude-runner', () => ({
  ClaudeRunner: vi.fn().mockImplementation(() => ({
    run: vi.fn().mockResolvedValue({
      success: true,
      output: mockOutput,
    }),
  })),
}));
```

### Fetch Mocks

```typescript
global.fetch = vi.fn().mockResolvedValue({
  ok: true,
  json: () => Promise.resolve(mockData),
});
```

## Test Commands

```bash
# Run all unit tests
npm run test

# Watch mode
npm run test:watch

# With coverage
npm run test -- --coverage

# Run E2E tests
npm run test:e2e

# E2E with browser
npm run test:e2e:headed

# E2E debug mode
npm run test:e2e:debug
```

## Test File Naming

- Unit: `*.test.ts` next to source file or in `__tests__/`
- E2E: `e2e/*.spec.ts`

## Best Practices

- Test behavior, not implementation
- One assertion focus per test
- Use descriptive test names
- Clean up after tests
- Avoid testing external services directly
