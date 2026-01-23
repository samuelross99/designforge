# Skill: Code Correlate Issue

Links detected design issues to source code locations using build-time instrumentation, enabling targeted fixes and accurate ownership assignment.

## When to Use

Use this skill when you need to:
- Find the source file responsible for an issue
- Identify which component contains a problem element
- Map Tailwind classes to computed styles
- Detect design token drift (hardcoded values)
- Assign issues to code owners

## Prerequisites

- Code awareness instrumentation enabled in build
- Source maps available or `data-source` attributes injected
- Tailwind config accessible for class resolution

## Inputs

| Input | Type | Required | Description |
|-------|------|----------|-------------|
| `issue` | DetectedIssue | Yes | Issue to correlate |
| `dom` | DOMArtifact | Yes | DOM snapshot with instrumentation |
| `projectRoot` | string | Yes | Path to project root |
| `tailwindConfig` | string | No | Path to tailwind config |

### Instrumented DOM Attributes

The build plugin injects these attributes:
- `data-component` - React component name
- `data-source` - Source file:line reference
- `data-class-original` - Original Tailwind classes

## Outputs

| Output | Type | Description |
|--------|------|-------------|
| `codeContext` | CodeContext | Full code context for the issue |
| `driftFindings` | DriftFinding[] | Any design token drift detected |
| `suggestedFix` | FixSuggestion | Optional auto-fix suggestion |

### CodeContext Structure

```typescript
interface CodeContext {
  componentName: string | null;    // React component name
  filePath: string | null;         // Source file path
  lineNumber: number | null;       // Line number in source
  tailwindClasses: string[];       // Applied Tailwind classes
  computedStyles: ComputedStyles;  // Resolved CSS values
  codeOwner: string | null;        // From CODEOWNERS
  confidence: number;              // 0-1 correlation confidence
}
```

### DriftFinding Structure

```typescript
interface DriftFinding {
  property: string;          // CSS property
  value: string;             // Hardcoded value
  nearestToken: string;      // Suggested design token
  tokenValue: string;        // Token's resolved value
  severity: 'high' | 'medium' | 'low';
}
```

## Step-by-Step Procedure

1. **Find Element in DOM**
   ```typescript
   const element = findElementBySelector(dom, issue.selector);
   if (!element) {
     return { codeContext: null, error: 'Element not found in DOM' };
   }
   ```

2. **Extract Instrumentation Attributes**
   ```typescript
   const componentName = element.getAttribute('data-component');
   const sourceRef = element.getAttribute('data-source');
   const originalClasses = element.getAttribute('data-class-original');

   // Parse source reference: "path/file.tsx:42"
   const [filePath, lineNumber] = parseSourceRef(sourceRef);
   ```

3. **Resolve Tailwind Classes**
   ```typescript
   const tailwindMapper = new TailwindMapper(tailwindConfig);
   const classMapping = tailwindMapper.resolveClasses(originalClasses);

   // Returns: { 'p-4': { padding: '1rem' }, 'text-sm': { fontSize: '0.875rem' } }
   ```

4. **Get Computed Styles**
   ```typescript
   const computedStyles = element.computedStyles;
   // From DOM snapshot or live page evaluation
   ```

5. **Detect Design Drift**
   ```typescript
   const driftFindings = detectDrift({
     computedStyles,
     classMapping,
     designTokens: config.designTokens,
   });

   // Example finding: { property: 'padding', value: '13px',
   //   nearestToken: 'p-3.5', tokenValue: '0.875rem' }
   ```

6. **Resolve Code Owner**
   ```typescript
   const codeOwner = await resolveCodeOwner(filePath, projectRoot);
   // Parses CODEOWNERS file and matches patterns
   ```

7. **Calculate Confidence**
   ```typescript
   const confidence = calculateCorrelationConfidence({
     hasSourceRef: !!sourceRef,
     hasComponent: !!componentName,
     selectorSpecificity: getSelectorSpecificity(issue.selector),
   });
   ```

8. **Generate Fix Suggestion (if applicable)**
   ```typescript
   const suggestedFix = generateFixSuggestion({
     issue,
     codeContext,
     driftFindings,
     category: issue.category,
   });
   ```

9. **Return Results**
   - Return code context with file/line/component
   - Include any drift findings
   - Include fix suggestion if auto-fixable

## Example Usage

```typescript
import { correlateIssueToCode } from 'designforge/lib/code-awareness/source-correlator';

const issue = {
  stableId: 'axe-color-contrast-abc123',
  selector: '.hero-button',
  message: 'Insufficient color contrast ratio',
  severity: 'high',
};

const { codeContext, driftFindings } = await correlateIssueToCode(
  issue,
  domSnapshot,
  projectRoot
);

if (codeContext.filePath) {
  console.log(`Issue in: ${codeContext.filePath}:${codeContext.lineNumber}`);
  console.log(`Component: ${codeContext.componentName}`);
  console.log(`Owner: ${codeContext.codeOwner}`);

  if (driftFindings.length > 0) {
    console.log('Design drift detected:');
    for (const drift of driftFindings) {
      console.log(`  ${drift.property}: ${drift.value} -> ${drift.nearestToken}`);
    }
  }
}
```

## Determinism Guarantees

This skill ensures deterministic output by:
- Using stable selector matching algorithms
- Consistent CODEOWNERS pattern matching
- Deterministic token distance calculations
- Sorted drift findings by property name

## Instrumentation Setup

To enable code correlation, add the babel plugin to your build:

```typescript
// next.config.js
module.exports = {
  experimental: {
    swcPlugins: process.env.DESIGNFORGE_INSTRUMENT === 'true'
      ? [['designforge-instrument', {}]]
      : [],
  },
};
```

Or with babel:

```javascript
// babel.config.js
module.exports = {
  plugins: [
    process.env.DESIGNFORGE_INSTRUMENT === 'true' &&
      'designforge/lib/code-awareness/babel-plugin',
  ].filter(Boolean),
};
```

## Drift Detection Rules

| Category | Property | Token Source |
|----------|----------|--------------|
| Spacing | padding, margin, gap | Tailwind spacing scale |
| Typography | font-size, line-height | Tailwind typography |
| Colors | color, background-color | Theme colors |
| Borders | border-radius, border-width | Tailwind radii/widths |
| Shadows | box-shadow | Tailwind shadow scale |

## Error Handling

| Error | Cause | Resolution |
|-------|-------|------------|
| `ElementNotFound` | Selector doesn't match DOM | Verify selector is correct |
| `NoInstrumentation` | Missing data-source attrs | Enable instrumentation |
| `ConfigNotFound` | Tailwind config missing | Specify config path |

## Related Skills

- [run-deterministic-checks](./run-deterministic-checks.md) - Generate issues to correlate
- [synthesize-and-prioritize](./synthesize-and-prioritize.md) - Use code context for prioritization
