# Skill: Compute Diff and Regions

Compares current screenshots against baseline to detect visual changes, identify changed regions, and classify the type of changes.

## When to Use

Use this skill when you need to:
- Detect visual regressions between builds
- Identify specific regions that changed
- Classify changes by type (text, layout, image, color)
- Determine if AI-assisted review is needed

## Prerequisites

- Baseline manifest exists with screenshots
- Current evidence pack from capture-and-stabilize
- Masks configured for known dynamic regions

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `baseline` | BaselineManifest | Yes | Reference baseline to compare against |
| `current` | EvidencePack | Yes | Current capture to compare |
| `masks` | Mask[] | No | Regions to ignore during comparison |
| `threshold` | number | No | Diff score threshold (default: 0.01) |

### Mask Structure

```typescript
interface Mask {
  id: string;
  selector?: string;      // CSS selector to mask
  bounds?: BoundingBox;   // Explicit bounding box
  status: 'approved' | 'proposed' | 'rejected';
  reason: string;         // Why this region is masked
}
```

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `diffResult` | DiffResult | Overall diff score and metadata |
| `changedRegions` | ChangedRegion[] | Specific regions with changes |
| `diffImagePath` | string | Path to generated diff image |
| `aiGatingDecision` | AiGatingDecision | Whether AI review should trigger |

### DiffResult Structure

```typescript
interface DiffResult {
  score: number;           // 0-1, percentage of changed pixels
  threshold: number;       // Configured threshold
  passed: boolean;         // score <= threshold
  diffPixelCount: number;  // Raw count of changed pixels
  totalPixels: number;     // Total comparable pixels
  baselineHash: string;    // Hash of baseline image
  currentHash: string;     // Hash of current image
  diffImagePath: string;   // Path to diff visualization
}
```

### ChangedRegion Structure

```typescript
interface ChangedRegion {
  id: string;
  bounds: BoundingBox;
  changeType: 'text' | 'layout' | 'image' | 'color' | 'unknown';
  confidence: number;      // 0-1 classification confidence
  diffScore: number;       // Region-specific diff score
  description: string;     // Human-readable change description
}
```

## Step-by-Step Procedure

1. **Load Baseline Entry**
   ```typescript
   const baselineEntry = baseline.getEntry(current.url, current.breakpoint);
   if (!baselineEntry) {
     return { isNew: true, reason: 'No baseline exists for this page' };
   }
   ```

2. **Load and Apply Masks**
   ```typescript
   const approvedMasks = masks.filter(m => m.status === 'approved');
   const maskManager = new MaskManager(approvedMasks);
   ```

3. **Perform Pixel-Level Diff**
   ```typescript
   const pixelDiff = await diffImages(
     baselineEntry.screenshotPath,
     current.screenshotPath,
     {
       masks: maskManager.getMaskBoxes(current.breakpoint),
       outputPath: outputDir + '/diff.png',
     }
   );
   ```

4. **Calculate Adaptive Threshold**
   ```typescript
   const threshold = calculateThreshold({
     pageType: current.pageType,
     breakpoint: current.breakpoint,
     config: config.thresholds,
   });
   ```

5. **Identify Changed Regions**
   ```typescript
   const regions = identifyChangedRegions(pixelDiff.diffMap, {
     minRegionSize: 100,  // Minimum pixels to consider
     mergeDistance: 20,   // Merge nearby regions
   });
   ```

6. **Classify Region Changes**
   ```typescript
   const classifiedRegions = await classifyRegions(regions, {
     baselineDOM: baselineEntry.domSnapshot,
     currentDOM: current.domSnapshot,
     layoutHashes: {
       baseline: baselineEntry.layoutHash,
       current: current.layoutHash,
     },
   });
   ```

7. **Determine AI Gating**
   ```typescript
   const aiDecision = shouldTriggerAI({
     diffScore: pixelDiff.score,
     threshold,
     changedRegions: classifiedRegions,
     pageType: current.pageType,
     config: config.aiGating,
   });
   ```

8. **Generate Diff Visualization**
   ```typescript
   await generateDiffImage({
     baseline: baselineEntry.screenshotPath,
     current: current.screenshotPath,
     diff: pixelDiff.diffMap,
     regions: classifiedRegions,
     outputPath: outputDir + '/diff-annotated.png',
   });
   ```

9. **Return Results**
   - Return diff result with score and pass/fail
   - Include classified regions with bounding boxes
   - Include AI gating decision with reasons

## Example Usage

```typescript
import { BaselineManager } from 'designforge/lib/baseline/baseline-manager';
import { diffImages } from 'designforge/lib/diff/pixel-differ';
import { classifyRegions } from 'designforge/lib/diff/region-classifier';

const baseline = await baselineManager.loadBaseline();
const current = await captureOrchestrator.capture(url);

const { diffResult, changedRegions, aiDecision } = await computeDiff(
  baseline,
  current,
  approvedMasks
);

if (!diffResult.passed) {
  console.log(`Visual changes detected (${diffResult.score * 100}% changed)`);

  for (const region of changedRegions) {
    console.log(`  ${region.changeType}: ${region.description}`);
    console.log(`    Bounds: ${JSON.stringify(region.bounds)}`);
  }

  if (aiDecision.shouldTrigger) {
    console.log(`AI review recommended: ${aiDecision.reasons.join(', ')}`);
  }
}
```

## Determinism Guarantees

This skill ensures deterministic output by:
- Using pixelmatch with consistent threshold settings
- Sorting regions by position (top-to-bottom, left-to-right)
- Generating deterministic region IDs based on bounds
- Rounding pixel coordinates to avoid floating-point drift
- Using stable classification algorithms

## Threshold Configuration

| Page Type | Default Threshold | Notes |
|-----------|-------------------|-------|
| Landing | 0.005 | Very strict - key conversion pages |
| Content | 0.01 | Standard threshold |
| Listing | 0.02 | Allows for dynamic content |
| Detail | 0.015 | Moderate - product pages |
| Form | 0.01 | Standard - form pages |
| Utility | 0.05 | Lenient - 404, auth pages |

## AI Gating Triggers

AI review is recommended when:
- Diff score exceeds 2x threshold
- Critical page types have any changes
- Layout hash changed (structural change)
- CTA or conversion elements moved
- Multiple high-confidence region changes

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `BaselineNotFound` | No baseline for URL/breakpoint | Create baseline first |
| `DimensionMismatch` | Image sizes differ | Re-capture with same viewport |
| `MaskResolutionError` | Mask selector not found | Update mask selectors |

## Related Skills

- [capture-and-stabilize](./capture-and-stabilize.md) - Generate captures for comparison
- [run-deterministic-checks](./run-deterministic-checks.md) - Run quality checks
- [synthesize-and-prioritize](./synthesize-and-prioritize.md) - Combine diff + issues
