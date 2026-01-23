# Skill: Capture and Stabilize

Captures screenshots and DOM snapshots of web pages with stability controls applied to ensure deterministic, reproducible output.

## When to Use

Use this skill when you need to:
- Capture baseline screenshots for visual regression testing
- Create evidence packs for design audits
- Prepare pages for deterministic comparison
- Generate screenshots that will be compared across runs

## Prerequisites

- Playwright browser context available
- Target URL accessible (local or remote)
- Stability controller configured in designforge config

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `url` | string | Yes | Target page URL to capture |
| `breakpoints` | string[] | No | Breakpoints to capture (default: ['desktop', 'tablet', 'mobile']) |
| `waitForSelector` | string | No | CSS selector to wait for before capture |
| `stabilityOptions` | object | No | Override stability control settings |

### Stability Options

```typescript
{
  disableAnimations: boolean;   // Disable CSS animations (default: true)
  freezeTime: boolean;          // Freeze Date.now() (default: false)
  waitForFonts: boolean;        // Wait for fonts to load (default: true)
  waitForImages: boolean;       // Wait for images to load (default: true)
  scrollToTop: boolean;         // Scroll to top before capture (default: true)
}
```

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `evidencePack` | EvidencePack | Complete evidence pack with all artifacts |
| `screenshots` | ScreenshotArtifact[] | Captured screenshots per breakpoint |
| `domSnapshot` | DOMArtifact | Serialized DOM state |
| `stabilityMetadata` | StabilityMetadata | Applied stability controls and timing |

## Step-by-Step Procedure

1. **Initialize Stability Controller**
   ```typescript
   const stability = new StabilityController();
   ```

2. **Navigate to Target URL**
   ```typescript
   await page.goto(url, { waitUntil: 'networkidle' });
   ```

3. **Apply Stability Controls**
   ```typescript
   await stability.prepare(page, stabilityOptions);
   ```
   - Inject CSS to disable transitions/animations
   - Optionally freeze Date.now()
   - Wait for fonts to be ready
   - Wait for images to load
   - Scroll to top of page

4. **Wait for Custom Selector (if specified)**
   ```typescript
   if (waitForSelector) {
     await page.waitForSelector(waitForSelector, { state: 'visible' });
   }
   ```

5. **Capture Screenshots Per Breakpoint**
   ```typescript
   for (const breakpoint of breakpoints) {
     await page.setViewportSize(getViewportSize(breakpoint));
     const screenshot = await page.screenshot({ fullPage: true });
     // Calculate hash and dimensions
   }
   ```

6. **Capture DOM Snapshot**
   ```typescript
   const html = await page.content();
   const dom = await page.evaluate(() => document.documentElement.outerHTML);
   ```

7. **Build Evidence Pack**
   ```typescript
   const evidencePack = buildEvidencePack({
     screenshots,
     dom,
     stabilityMetadata: stability.getStabilityMetadata(),
     url,
     timestamp: new Date().toISOString(),
   });
   ```

8. **Return Results**
   - Return evidence pack with all artifacts
   - Include stability metadata for audit trail

## Example Usage

```typescript
import { CaptureOrchestrator } from 'designforge/lib/capture/orchestrator';

const orchestrator = new CaptureOrchestrator(config);

const result = await orchestrator.captureWithEvidence({
  url: 'http://localhost:3000',
  breakpoints: ['desktop', 'mobile'],
  stabilityOptions: {
    disableAnimations: true,
    waitForFonts: true,
  },
});

console.log(`Captured ${result.screenshots.length} screenshots`);
console.log(`Evidence pack hash: ${result.evidencePack.hash}`);
```

## Determinism Guarantees

This skill ensures deterministic output by:
- Disabling all CSS animations and transitions
- Waiting for network idle state
- Waiting for fonts and images to fully load
- Optionally freezing JavaScript time
- Using consistent viewport sizes per breakpoint
- Generating SHA-256 hashes for all artifacts

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `TimeoutError` | Page took too long to load | Increase timeout or check network |
| `NavigationError` | URL unreachable | Verify URL is accessible |
| `StabilityTimeout` | Fonts/images didn't load in time | Increase wait timeout |

## Related Skills

- [run-deterministic-checks](./run-deterministic-checks.md) - Run checkers on captured evidence
- [compute-diff-and-regions](./compute-diff-and-regions.md) - Compare captures against baseline
