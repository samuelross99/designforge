# Skill: Generate Implementation Plan

Creates a detailed implementation plan from a Site Improvement Plan, breaking down work into atomic, testable tasks with clear acceptance criteria.

## When to Use

Use this skill when you need to:
- Convert page specifications into development tasks
- Break down asset specifications into implementation steps
- Create dependency-ordered task lists
- Generate time/effort estimates
- Produce structured handoff documents

## Prerequisites

- Completed Site Improvement Plan (from plan-assembler)
- Access to existing codebase for context
- Understanding of project conventions

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `sitePlan` | SiteImprovementPlan | Yes | The site improvement plan to implement |
| `scope` | 'full' \| 'phase' \| 'page' | No | Implementation scope (default: 'full') |
| `pageFilter` | string[] | No | Specific pages to plan (when scope='page') |
| `priorityThreshold` | Priority | No | Minimum priority to include |
| `config` | PlanGeneratorConfig | No | Generator configuration |

### PlanGeneratorConfig Structure

```typescript
interface PlanGeneratorConfig {
  includeEstimates: boolean;      // Include time estimates
  maxTasksPerPhase: number;       // Max tasks per phase (default: 10)
  taskGranularity: 'coarse' | 'fine'; // Task breakdown level
  outputFormat: 'json' | 'markdown' | 'both';
}
```

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `implementationPlan` | ImplementationPlan | Complete implementation plan |
| `phases` | Phase[] | Ordered implementation phases |
| `taskCount` | number | Total number of tasks generated |
| `estimatedEffort` | string | Total estimated effort |

### ImplementationPlan Structure

```typescript
interface ImplementationPlan {
  id: string;
  sitePlanId: string;
  generatedAt: string;
  phases: Phase[];
  summary: PlanSummary;
  dependencies: DependencyGraph;
}

interface Phase {
  id: string;
  name: string;
  description: string;
  order: number;
  tasks: Task[];
  dependencies: string[];  // Phase IDs this depends on
  estimatedEffort?: string;
}

interface Task {
  id: string;
  title: string;
  description: string;
  type: 'component' | 'page' | 'asset' | 'config' | 'test';
  targetPath: string;
  acceptanceCriteria: string[];
  dependencies: string[];  // Task IDs
  priority: Priority;
  estimatedEffort?: string;
  safetyConstraints: string[];
}
```

## Step-by-Step Procedure

1. **Load and Validate Site Plan**
   ```typescript
   const sitePlan = SiteImprovementPlanSchema.parse(input.sitePlan);
   const config = PlanGeneratorConfigSchema.parse(input.config || {});
   ```

2. **Group Pages by Phase**
   ```typescript
   const pagesByPhase = groupPagesByPhase(sitePlan.pages, {
     // Phase 1: Core infrastructure (layouts, shared components)
     // Phase 2: Primary pages (high priority)
     // Phase 3: Secondary pages (medium priority)
     // Phase 4: Enhancement pages (low priority)
   });
   ```

3. **Generate Tasks for Each Page**
   ```typescript
   for (const page of sitePlan.pages) {
     const pageTasks = generatePageTasks(page, {
       includeComponentTasks: true,
       includeTestTasks: true,
       includeSEOTasks: page.seoRequirements?.length > 0,
     });

     // Add safety constraints to each task
     for (const task of pageTasks) {
       task.safetyConstraints = getTaskSafetyConstraints(task);
     }
   }
   ```

4. **Generate Tasks for Assets**
   ```typescript
   for (const asset of sitePlan.assets) {
     const assetTasks = generateAssetTasks(asset, {
       type: asset.assetType,
       dependencies: asset.dependencies,
     });
   }
   ```

5. **Build Dependency Graph**
   ```typescript
   const dependencyGraph = buildDependencyGraph(allTasks, {
     // Components before pages that use them
     // Shared assets before pages that reference them
     // Base layouts before page implementations
   });
   ```

6. **Order Tasks by Dependencies**
   ```typescript
   const orderedTasks = topologicalSort(allTasks, dependencyGraph);
   ```

7. **Assign Tasks to Phases**
   ```typescript
   const phases = assignToPhases(orderedTasks, {
     maxTasksPerPhase: config.maxTasksPerPhase,
     respectDependencies: true,
   });
   ```

8. **Generate Acceptance Criteria**
   ```typescript
   for (const task of allTasks) {
     task.acceptanceCriteria = generateAcceptanceCriteria(task, {
       includeTypecheck: true,
       includeTests: true,
       includeLint: true,
     });
   }
   ```

9. **Calculate Estimates (if enabled)**
   ```typescript
   if (config.includeEstimates) {
     for (const phase of phases) {
       phase.estimatedEffort = estimatePhaseEffort(phase);
     }
   }
   ```

10. **Return Implementation Plan**
    ```typescript
    return {
      implementationPlan: {
        id: generatePlanId(),
        sitePlanId: sitePlan.metadata.id,
        generatedAt: new Date().toISOString(),
        phases,
        summary: generateSummary(phases),
        dependencies: dependencyGraph,
      },
      phases,
      taskCount: allTasks.length,
      estimatedEffort: calculateTotalEffort(phases),
    };
    ```

## Example Usage

```typescript
import { generateImplementationPlan } from 'designforge/lib/planning/plan-generator';

const sitePlan = await loadSitePlan('./site-improvement-plan.json');

const { implementationPlan, phases, taskCount } = await generateImplementationPlan({
  sitePlan,
  scope: 'full',
  config: {
    includeEstimates: true,
    maxTasksPerPhase: 8,
    taskGranularity: 'fine',
    outputFormat: 'both',
  },
});

console.log(`Generated ${taskCount} tasks in ${phases.length} phases`);

for (const phase of phases) {
  console.log(`\nPhase ${phase.order}: ${phase.name}`);
  for (const task of phase.tasks) {
    console.log(`  - [${task.type}] ${task.title}`);
    console.log(`    Safety: ${task.safetyConstraints.join(', ')}`);
  }
}
```

## Safety Constraints

Every generated task includes safety constraints appropriate to its type:

| Task Type | Safety Constraints |
|-----------|-------------------|
| `component` | Run typecheck, run tests, no hardcoded secrets |
| `page` | Run typecheck, run tests, verify routes |
| `asset` | Validate output format, check file size |
| `config` | No editing .env files, backup before modify |
| `test` | Run in isolation, no external dependencies |

### Global Safety Rules

1. **No Secret Editing**: Tasks NEVER modify `.env`, `.env.local`, or credential files
2. **Atomic Commits**: Each task produces one atomic, revertible commit
3. **Test Verification**: All code tasks require passing tests before completion
4. **Typecheck Required**: All TypeScript changes must pass typecheck
5. **Lint Compliance**: All changes must pass lint checks

## Completion Criteria

A task is considered complete when ALL of the following are true:

1. All acceptance criteria are met
2. `npm run typecheck` passes
3. `npm run lint` passes
4. Related tests pass (`npm run test`)
5. No secrets or credentials are exposed
6. Changes are committed atomically

## Determinism Guarantees

This skill ensures deterministic output by:
- Sorting pages by path before task generation
- Using stable task ID generation (hash of content)
- Deterministic dependency resolution
- Consistent phase assignment algorithm
- Sorted output within phases

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `InvalidSitePlan` | Site plan fails validation | Fix site plan errors |
| `CircularDependency` | Tasks have circular deps | Review task dependencies |
| `MissingDependency` | Task references unknown dep | Add missing task |

## Related Skills

- [synthesize-and-prioritize](./synthesize-and-prioritize.md) - Input for site plan
- [generate-acceptance-tests](./generate-acceptance-tests.md) - Generate tests for tasks
- [verify-task](./verify-task.md) - Verify task completion
- [safe-autofix-task](./safe-autofix-task.md) - Auto-fix task issues
