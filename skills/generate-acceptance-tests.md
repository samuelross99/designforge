# Skill: Generate Acceptance Tests

Generates automated acceptance tests for implementation tasks, ensuring each task has verifiable completion criteria that can be checked programmatically.

## When to Use

Use this skill when you need to:
- Create test suites for implementation tasks
- Generate verification scripts for task completion
- Produce testable acceptance criteria
- Build regression test suites for pages/components
- Create end-to-end test scenarios

## Prerequisites

- Implementation plan with tasks (from generate-implementation-plan)
- Access to test framework (Vitest, Playwright)
- Understanding of project test patterns

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `task` | Task | Yes | The task to generate tests for |
| `context` | TaskContext | No | Additional context about the task |
| `testFramework` | 'vitest' \| 'playwright' \| 'both' | No | Target test framework (default: 'vitest') |
| `config` | TestGeneratorConfig | No | Generator configuration |

### TaskContext Structure

```typescript
interface TaskContext {
  existingTests: string[];       // Paths to existing test files
  componentPath?: string;        // Path to component being tested
  pagePath?: string;             // Path to page being tested
  dependencies: string[];        // Related component/module paths
  projectPatterns: TestPatterns; // Project-specific test patterns
}
```

### TestGeneratorConfig Structure

```typescript
interface TestGeneratorConfig {
  outputDir: string;              // Test output directory
  coverageThreshold: number;      // Minimum coverage (default: 80)
  includeA11yTests: boolean;      // Include accessibility tests
  includeVisualTests: boolean;    // Include visual regression tests
  mockStrategy: 'auto' | 'manual' | 'none';
}
```

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `testSuite` | TestSuite | Generated test suite |
| `testFilePath` | string | Path to generated test file |
| `testCount` | number | Number of tests generated |
| `coverageEstimate` | number | Estimated coverage percentage |

### TestSuite Structure

```typescript
interface TestSuite {
  id: string;
  taskId: string;
  framework: 'vitest' | 'playwright';
  testFile: string;
  tests: TestCase[];
  setupCode?: string;
  teardownCode?: string;
}

interface TestCase {
  id: string;
  name: string;
  description: string;
  type: 'unit' | 'integration' | 'e2e' | 'a11y' | 'visual';
  code: string;
  acceptanceCriterion: string;  // Which criterion this tests
  safetyCheck: boolean;         // Is this a safety verification?
}
```

## Step-by-Step Procedure

1. **Analyze Task Type**
   ```typescript
   const taskType = analyzeTaskType(task);
   // Returns: 'component' | 'page' | 'asset' | 'config' | 'integration'
   ```

2. **Extract Acceptance Criteria**
   ```typescript
   const criteria = task.acceptanceCriteria.map(criterion => ({
     id: generateCriterionId(criterion),
     text: criterion,
     testable: isTestable(criterion),
     testType: determineTestType(criterion),
   }));
   ```

3. **Generate Unit Tests (for components)**
   ```typescript
   if (taskType === 'component') {
     const unitTests = generateComponentTests(task, {
       renderTests: true,
       propsTests: true,
       interactionTests: true,
       stateTests: task.hasState,
     });
   }
   ```

4. **Generate Integration Tests (for pages)**
   ```typescript
   if (taskType === 'page') {
     const integrationTests = generatePageTests(task, {
       routeTests: true,
       dataFetchingTests: true,
       layoutTests: true,
       seoTests: task.seoRequirements?.length > 0,
     });
   }
   ```

5. **Generate Accessibility Tests**
   ```typescript
   if (config.includeA11yTests) {
     const a11yTests = generateA11yTests(task, {
       axeRules: ['wcag2a', 'wcag2aa'],
       checkContrast: true,
       checkKeyboard: true,
       checkScreenReader: true,
     });
   }
   ```

6. **Generate Visual Tests**
   ```typescript
   if (config.includeVisualTests) {
     const visualTests = generateVisualTests(task, {
       breakpoints: ['mobile', 'tablet', 'desktop'],
       threshold: 0.01,
       maskDynamic: true,
     });
   }
   ```

7. **Generate Safety Verification Tests**
   ```typescript
   const safetyTests = generateSafetyTests(task, {
     noSecretsExposed: true,
     noHardcodedValues: true,
     typecheckPasses: true,
     lintPasses: true,
   });
   ```

8. **Assemble Test Suite**
   ```typescript
   const testSuite: TestSuite = {
     id: generateTestSuiteId(task),
     taskId: task.id,
     framework: config.testFramework,
     testFile: generateTestFilePath(task),
     tests: [...unitTests, ...integrationTests, ...a11yTests, ...visualTests, ...safetyTests],
     setupCode: generateSetupCode(task),
     teardownCode: generateTeardownCode(task),
   };
   ```

9. **Write Test File**
   ```typescript
   const testCode = renderTestSuite(testSuite);
   await writeFile(testSuite.testFile, testCode);
   ```

10. **Return Results**
    ```typescript
    return {
      testSuite,
      testFilePath: testSuite.testFile,
      testCount: testSuite.tests.length,
      coverageEstimate: estimateCoverage(testSuite, task),
    };
    ```

## Example Usage

```typescript
import { generateAcceptanceTests } from 'designforge/lib/planning/test-generator';

const task = {
  id: 'task-hero-component',
  title: 'Create Hero Component',
  type: 'component',
  targetPath: 'components/hero.tsx',
  acceptanceCriteria: [
    'Component renders without errors',
    'Accepts title, subtitle, and CTA props',
    'Responsive across all breakpoints',
    'Meets WCAG 2.1 AA contrast requirements',
    'CTA button is keyboard accessible',
  ],
  safetyConstraints: ['Run typecheck', 'Run tests', 'No hardcoded colors'],
};

const { testSuite, testFilePath, testCount } = await generateAcceptanceTests({
  task,
  testFramework: 'vitest',
  config: {
    outputDir: '__tests__',
    coverageThreshold: 80,
    includeA11yTests: true,
    includeVisualTests: false,
  },
});

console.log(`Generated ${testCount} tests at ${testFilePath}`);
```

## Generated Test Structure

```typescript
// __tests__/components/hero.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe, toHaveNoViolations } from 'jest-axe';
import { Hero } from '@/components/hero';

expect.extend(toHaveNoViolations);

describe('Hero Component', () => {
  // Acceptance Criterion: Component renders without errors
  it('renders without errors', () => {
    expect(() => render(<Hero title="Test" />)).not.toThrow();
  });

  // Acceptance Criterion: Accepts title, subtitle, and CTA props
  it('accepts and renders all props', () => {
    render(<Hero title="Title" subtitle="Subtitle" ctaText="Click" />);
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Subtitle')).toBeInTheDocument();
    expect(screen.getByText('Click')).toBeInTheDocument();
  });

  // Acceptance Criterion: CTA button is keyboard accessible
  it('CTA button is keyboard accessible', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Hero title="Test" ctaText="Click" onCtaClick={onClick} />);

    const button = screen.getByRole('button');
    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalled();
  });

  // Safety: Accessibility check
  it('has no accessibility violations', async () => {
    const { container } = render(<Hero title="Test" />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
```

## Safety Constraints

Tests always include safety verification:

| Safety Check | Test Generated |
|--------------|----------------|
| No secrets exposed | Scan for API keys, tokens, passwords |
| No hardcoded values | Check for design token usage |
| Typecheck passes | Verify `tsc --noEmit` succeeds |
| Lint passes | Verify `eslint` has no errors |
| Tests pass | Self-verification of test suite |

### Safety Test Template

```typescript
describe('Safety Verification', () => {
  it('contains no exposed secrets', () => {
    const content = readFileSync(targetPath, 'utf-8');
    const secretPatterns = [
      /api[_-]?key/i,
      /password/i,
      /secret/i,
      /token(?!ize)/i,
    ];
    for (const pattern of secretPatterns) {
      expect(content).not.toMatch(pattern);
    }
  });

  it('uses design tokens instead of hardcoded values', () => {
    const content = readFileSync(targetPath, 'utf-8');
    // Check for hardcoded hex colors
    expect(content).not.toMatch(/#[0-9a-f]{6}/i);
    // Check for hardcoded pixels (except in specific contexts)
    expect(content).not.toMatch(/: \d+px(?! )/);
  });
});
```

## Completion Criteria

Tests verify completion when ALL of the following pass:

1. All acceptance criterion tests pass
2. All safety verification tests pass
3. Coverage meets or exceeds threshold
4. No accessibility violations (if a11y enabled)
5. Visual regression within threshold (if visual enabled)

## Determinism Guarantees

This skill ensures deterministic output by:
- Sorted test cases by type then name
- Deterministic test ID generation
- Consistent test code formatting
- Stable import ordering
- Reproducible mock data

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `UnstableAcceptanceCriteria` | Criteria not testable | Rewrite criteria to be specific |
| `MissingContext` | Component/page path unknown | Provide taskContext |
| `UnsupportedFramework` | Unknown test framework | Use 'vitest' or 'playwright' |

## Related Skills

- [generate-implementation-plan](./generate-implementation-plan.md) - Creates tasks with acceptance criteria
- [verify-task](./verify-task.md) - Runs generated tests to verify completion
- [safe-autofix-task](./safe-autofix-task.md) - Fixes failing tests safely
