# /e2e Command

Run Playwright end-to-end tests.

## Usage

```
/e2e [options]
```

## Examples

```
/e2e                      # Run all tests
/e2e --headed             # With browser visible
/e2e runs/details         # Specific test file
/e2e --debug              # Debug mode
```

## Options

| Option | Description | Command |
|--------|-------------|---------|
| (none) | Run all tests | `npm run test:e2e` |
| --headed | Show browser | `npm run test:e2e:headed` |
| --ui | Playwright UI | `npm run test:e2e:ui` |
| --debug | Debug mode | `npm run test:e2e:debug` |

## Agent

Uses: `e2e-runner.md`

## Test Location

Tests are in `e2e/` directory:

```
e2e/
├── brand-kit/      # Brand kit tests
├── runs/           # Run page tests
├── settings/       # Settings tests
└── global.setup.ts # Setup
```

## Common Issues

| Error | Cause | Fix |
|-------|-------|-----|
| Timeout | Slow API | Increase timeout |
| Strict mode | Multiple matches | More specific selector |
| Flaky | Race condition | Add wait |

## Output Format

```markdown
## E2E Test Results

### Summary
- **Total**: [count]
- **Passed**: [count]
- **Failed**: [count]

### Failed Tests

#### [Test Name]
- **Error**: [message]
- **Fix**: [suggestion]

### Trace Files
- [path to trace.zip]
```
