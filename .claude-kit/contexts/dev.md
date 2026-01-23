# Development Context

Use this context when actively developing features.

## Active Mode

You are in development mode. Focus on:

1. **Writing code** - Implement features following project patterns
2. **Testing** - Write tests alongside code
3. **Iteration** - Quick feedback loops

## Available Commands

| Command | Use For |
|---------|---------|
| `/plan` | Plan before starting |
| `/tdd` | Test-driven development |
| `/build-fix` | Fix build errors |
| `/test-coverage` | Check coverage |

## Quick Reference

### Run Development Server
```bash
npm run dev:dashboard
```

### Type Check
```bash
npm run typecheck
```

### Run Tests
```bash
npm run test
npm run test:e2e
```

## Patterns to Follow

- Use Server Components by default
- Add `'use client'` only when needed
- Validate inputs with Zod
- Follow agent pattern for LLM work

## Before Committing

```bash
npm run typecheck
npm run test
npm run test:e2e
```
