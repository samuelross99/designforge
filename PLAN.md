# Website Cloning Feature - Implementation Plan

## Executive Summary

This plan implements a comprehensive website cloning feature for DesignForge that:
1. Migrates from Playwright to agent-browser for faster, AI-optimized browser automation
2. Extracts website content, styles, and assets
3. Generates working Next.js projects (not just specs)
4. Enables visual verification via screenshot comparison
5. Integrates with DesignForge's review/improve workflow

**Test Case**: www.corica.com

---

## Phase 0: Agent-Browser Migration (Foundation)

### Goal
Replace Playwright with agent-browser for browser automation. This provides 93% less context usage, persistent profiles, and an AI-optimized accessibility tree.

### Files to Create

#### `lib/browser/index.ts`
Main export module for the browser wrapper.

```typescript
export { AgentBrowserClient } from './agent-browser-client';
export { SnapshotManager } from './snapshot-manager';
export { ProfileManager } from './profile-manager';
export { VisualComparator } from './visual-comparator';
export * from './types';
```

#### `lib/browser/types.ts`
Type definitions for agent-browser wrapper.

```typescript
export interface BrowserConfig {
  profile?: string;           // Persistent profile path
  session?: string;           // Session name
  headless?: boolean;         // Headless mode (default true)
  timeout?: number;           // Navigation timeout
}

export interface SnapshotElement {
  ref: string;                // Element reference (e.g., @e1)
  role: string;               // ARIA role
  name?: string;              // Accessible name
  children?: SnapshotElement[];
}

export interface PageSnapshot {
  url: string;
  title: string;
  elements: SnapshotElement[];
  timestamp: string;
}

export interface ScreenshotOptions {
  path?: string;              // Output path
  fullPage?: boolean;         // Full page capture
  format?: 'png' | 'jpeg';    // Image format
}

export interface NavigationResult {
  success: boolean;
  url: string;
  title?: string;
  error?: string;
}
```

#### `lib/browser/agent-browser-client.ts`
CLI wrapper with typed interface for agent-browser commands.

**Key Methods:**
- `open(url: string): Promise<NavigationResult>` - Navigate to URL
- `snapshot(options?: SnapshotOptions): Promise<PageSnapshot>` - Get accessibility tree
- `screenshot(options: ScreenshotOptions): Promise<string>` - Capture page
- `click(ref: string): Promise<void>` - Click element by ref
- `fill(ref: string, text: string): Promise<void>` - Fill input
- `getText(ref: string): Promise<string>` - Extract text content
- `getHtml(ref?: string): Promise<string>` - Get HTML content
- `scroll(direction: 'up' | 'down', pixels?: number): Promise<void>`
- `close(): Promise<void>` - Close browser session

**Implementation Notes:**
- **SECURITY**: Use `execFile` (not `exec`) via the existing `src/utils/execFileNoThrow.ts` utility to prevent command injection
- Example usage:
  ```typescript
  import { execFileNoThrow } from '../utils/execFileNoThrow.js';

  // Safe: arguments passed as array, no shell injection possible
  const result = await execFileNoThrow('agent-browser', ['open', url]);
  const result = await execFileNoThrow('agent-browser', ['screenshot', '--path', outputPath]);
  ```
- Handles JSON output parsing from CLI
- Implements retry logic for flaky operations
- Supports both session-based and profile-based workflows

#### `lib/browser/snapshot-manager.ts`
Manages accessibility tree snapshots and screenshot capture.

**Responsibilities:**
- Capture snapshots at multiple breakpoints
- Store snapshots with metadata
- Resize browser for each breakpoint
- Coordinate screenshot + accessibility tree capture

**Breakpoint Configuration:**
```typescript
const BREAKPOINTS = {
  mobile: { width: 375, height: 667 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1280, height: 720 },
  wide: { width: 1920, height: 1080 },
};
```

#### `lib/browser/profile-manager.ts`
Manages persistent browser profiles for authenticated sessions.

**Features:**
- Create/delete profiles
- Store profile at `qa/browser-profiles/{name}/`
- Support authenticated site cloning
- Profile inheritance for multiple clone operations

#### `lib/browser/visual-comparator.ts`
Compares original vs generated site screenshots.

**Key Types:**
```typescript
export interface VisualComparisonResult {
  pageId: string;
  breakpoint: 'mobile' | 'tablet' | 'desktop' | 'wide';
  originalPath: string;
  generatedPath: string;
  diffPath: string;
  similarityScore: number;     // 0-100%
  differences: DiffRegion[];
}

export interface DiffRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  severity: 'minor' | 'moderate' | 'major';
}
```

**Implementation:**
- Use `pixelmatch` for pixel-level comparison
- Generate visual diff images highlighting changes
- Calculate similarity scores
- Identify structural differences vs. minor rendering variations

### Files to Modify

#### `lib/crawl/link-crawler.ts`
Replace Playwright usage with agent-browser.

**Current Pattern:**
```typescript
import { chromium } from 'playwright';
// ... uses page.goto(), page.evaluate()
```

**New Pattern:**
```typescript
import { AgentBrowserClient } from '../browser';
// ... uses client.open(), client.snapshot(), client.getHtml()
```

**Key Changes:**
1. Replace `chromium.launch()` with `new AgentBrowserClient()`
2. Replace `page.goto()` with `client.open()`
3. Replace `page.evaluate()` for link extraction with `client.snapshot()` + parsing
4. Update event emission to use same interface

#### `lib/capture/unified-orchestrator.ts`
Migrate screenshot capture to agent-browser.

**Changes:**
1. Replace Playwright browser context management
2. Use `client.screenshot()` for captures
3. Implement breakpoint switching via `agent-browser resize`
4. Maintain event emission compatibility

#### `package.json`
Add agent-browser dependency.

```json
{
  "dependencies": {
    "agent-browser": "^1.0.0",
    "pixelmatch": "^5.3.0",
    "pngjs": "^7.0.0"
  }
}
```

### Verification Criteria
- [ ] `npm run test:browser` passes (unit tests for wrapper)
- [ ] LinkCrawler discovers all pages on test site
- [ ] Screenshots captured at all breakpoints
- [ ] Profile persistence works across sessions
- [ ] Visual comparator generates diff images

---

## Phase 1: Content Extraction (Core)

### Goal
Extract content, styles, brand elements, and metadata from source websites.

### Files to Create

#### `lib/clone/extractors/types.ts`
Shared types for extractors.

```typescript
export interface ExtractionResult<T> {
  success: boolean;
  data?: T;
  errors: string[];
  warnings: string[];
  extractedAt: string;
}

export interface PageExtractionResult {
  pageId: string;
  url: string;
  path: string;
  html: HtmlExtraction;
  css: CssExtraction;
  brand: BrandExtraction;
  metadata: MetadataExtraction;
}
```

#### `lib/clone/extractors/base-extractor.ts`
Abstract base class for extractors.

```typescript
export abstract class BaseExtractor<T> {
  protected client: AgentBrowserClient;

  abstract extract(url: string): Promise<ExtractionResult<T>>;
  abstract validate(data: T): boolean;
}
```

#### `lib/clone/extractors/html-content-extractor.ts`
Extracts DOM structure, text content, and forms.

**Output Type:**
```typescript
interface HtmlExtraction {
  structure: {
    sections: Section[];
    headings: Heading[];
    paragraphs: TextBlock[];
    lists: ListBlock[];
    tables: TableBlock[];
    forms: FormBlock[];
    images: ImageRef[];
    links: LinkRef[];
  };
  semanticTree: SemanticNode;
  rawHtml: string;
}
```

**Extraction Strategy:**
1. Use `client.snapshot()` for semantic structure (accessibility tree)
2. Use `client.getHtml()` for raw HTML
3. Parse HTML to identify sections (header, main, footer, aside)
4. Extract heading hierarchy (h1-h6)
5. Identify form inputs and their types
6. Map images to their alt text and context

#### `lib/clone/extractors/css-extractor.ts`
Extracts styles, colors, typography, and spacing.

**Output Type:**
```typescript
interface CssExtraction {
  colors: {
    primary: string[];
    secondary: string[];
    neutrals: string[];
    semantic: Record<string, string>;
  };
  typography: {
    fonts: FontDefinition[];
    scale: TypeScale[];
  };
  spacing: {
    baseUnit: string;
    scale: Record<string, string>;
  };
  components: ComponentStyle[];
}
```

**Extraction Strategy:**
1. Inject script to collect computed styles from key elements
2. Analyze color frequency to identify primary/secondary colors
3. Extract font-family declarations from stylesheets
4. Calculate typography scale ratios
5. Identify spacing patterns (padding, margin)

#### `lib/clone/extractors/brand-extractor.ts`
Extracts logos, favicons, and brand identity.

**Output Type:**
```typescript
interface BrandExtraction {
  logos: {
    primary?: AssetRef;
    alt?: AssetRef;
    favicon?: AssetRef;
    appleTouchIcon?: AssetRef;
  };
  colors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  fonts: {
    heading: string;
    body: string;
  };
  voice: {
    tone: string[];
    keywords: string[];
  };
}
```

**Extraction Strategy:**
1. Find logo from header, og:image, or common logo selectors
2. Extract favicon and apple-touch-icon from `<link>` tags
3. Derive color palette from logo analysis (dominant colors)
4. Infer brand voice from copy patterns

#### `lib/clone/extractors/metadata-extractor.ts`
Extracts SEO and Open Graph data.

**Output Type:**
```typescript
interface MetadataExtraction {
  seo: {
    title: string;
    description: string;
    keywords: string[];
    canonical: string;
    robots: string;
  };
  openGraph: {
    type: string;
    title: string;
    description: string;
    image: string;
    url: string;
  };
  twitter: {
    card: string;
    title: string;
    description: string;
    image: string;
  };
  structuredData: JsonLd[];
}
```

#### `lib/clone/extractors/extraction-orchestrator.ts`
Coordinates all extractors for a complete page extraction.

**Responsibilities:**
- Initialize agent-browser session
- Run extractors in parallel where possible
- Merge results into `PageExtractionResult`
- Handle partial extraction failures
- Emit progress events

### Verification Criteria
- [ ] HTML extractor correctly identifies page sections
- [ ] CSS extractor extracts accurate color palette
- [ ] Brand extractor finds logo and favicon
- [ ] Metadata extractor captures SEO tags
- [ ] Orchestrator runs all extractors and merges results

---

## Phase 2: Asset Management

### Goal
Download, deduplicate, and organize all site assets (images, fonts, documents).

### Files to Create

#### `lib/clone/assets/types.ts`
```typescript
export interface AssetManifest {
  cloneId: string;
  assets: AssetEntry[];
  totalSize: number;
  downloadedAt: string;
}

export interface AssetEntry {
  id: string;
  originalUrl: string;
  localPath: string;
  type: 'image' | 'font' | 'document' | 'video' | 'other';
  mimeType: string;
  size: number;
  hash: string;           // Content hash for deduplication
  references: string[];   // Pages that reference this asset
}
```

#### `lib/clone/assets/asset-manager.ts`
Orchestrates asset download and organization.

**Responsibilities:**
- Track all asset references across pages
- Coordinate parallel downloads with rate limiting
- Build asset manifest
- Report download progress

#### `lib/clone/assets/asset-downloader.ts`
Downloads assets with retry and rate limiting.

**Features:**
- Concurrent downloads (max 5 parallel)
- Exponential backoff retry (3 attempts)
- Size limit enforcement (10MB default)
- Progress reporting
- Content-type verification

#### `lib/clone/assets/asset-deduplicator.ts`
Content-hash based deduplication.

**Implementation:**
- Calculate SHA-256 hash of each downloaded file
- Skip downloads if hash already exists
- Create symlinks for duplicates
- Track canonical path for each hash

#### `lib/clone/assets/asset-reference-rewriter.ts`
Rewrites URLs in extracted content.

**Transformations:**
- `https://example.com/images/hero.jpg` → `/images/hero.jpg`
- `https://fonts.googleapis.com/...` → `/fonts/inter.woff2`
- Inline CSS `url()` references
- HTML `src` and `href` attributes

### Storage Structure
```
qa/clones/{cloneId}/extracted/assets/
├── manifest.json
├── images/
│   ├── hero-{hash}.jpg
│   ├── logo-{hash}.svg
│   └── ...
├── fonts/
│   ├── inter-400-{hash}.woff2
│   └── ...
└── documents/
    └── ...
```

### Verification Criteria
- [ ] All referenced images downloaded
- [ ] Fonts downloaded and converted if needed
- [ ] Duplicate assets deduplicated (same hash = single file)
- [ ] URL rewriting produces valid local paths
- [ ] Asset manifest accurate and complete

---

## Phase 3: Code Generation

### Goal
Generate a complete, working Next.js application from extracted content.

### Files to Create

#### `lib/clone/generators/types.ts`
```typescript
export interface GenerationConfig {
  cloneId: string;
  outputDir: string;
  framework: 'nextjs-app';
  typescript: boolean;
  tailwind: boolean;
  includeAssets: boolean;
}

export interface GeneratedProject {
  config: GenerationConfig;
  files: GeneratedFile[];
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

export interface GeneratedFile {
  path: string;           // Relative to output dir
  content: string;
  type: 'page' | 'component' | 'layout' | 'config' | 'style' | 'asset';
}
```

#### `lib/clone/generators/nextjs-generator.ts`
Generates complete Next.js project structure.

**Generated Files:**
```
generated/nextjs/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css
│   └── [route]/
│       └── page.tsx
├── components/
│   ├── Header.tsx
│   ├── Footer.tsx
│   ├── Hero.tsx
│   └── ...
├── public/
│   ├── images/
│   └── fonts/
├── tailwind.config.ts
├── next.config.ts
├── package.json
└── tsconfig.json
```

**Generation Strategy:**
1. Create project scaffold (package.json, configs)
2. Generate shared layout with header/footer
3. Generate page components from extracted structure
4. Create reusable components from repeated patterns
5. Copy assets to public directory
6. Generate Tailwind config from extracted styles

#### `lib/clone/generators/page-generator.ts`
Generates individual page components.

**Input:** `PageExtractionResult`
**Output:** React component with Tailwind classes

**Generation Process:**
1. Convert section structure to React components
2. Map extracted styles to Tailwind classes
3. Replace asset URLs with local paths
4. Add semantic HTML structure
5. Include extracted copy content

**Example Output:**
```tsx
// app/page.tsx
export default function HomePage() {
  return (
    <main className="min-h-screen">
      <section className="bg-primary py-24">
        <div className="container mx-auto px-4">
          <h1 className="text-5xl font-bold text-white">
            {/* Extracted headline */}
          </h1>
          <p className="text-xl text-white/80 mt-4">
            {/* Extracted subheadline */}
          </p>
          <Button href="/contact" variant="secondary">
            Get Started
          </Button>
        </div>
      </section>
      {/* More sections... */}
    </main>
  );
}
```

#### `lib/clone/generators/component-extractor.ts`
Identifies and extracts reusable components.

**Detection Patterns:**
- Repeated DOM structures across pages
- Navigation elements (header, footer, sidebar)
- Card/grid patterns
- Form patterns
- CTA blocks

**Output:**
- Shared component files in `components/`
- Props interfaces for customization
- Usage examples

#### `lib/clone/generators/tailwind-generator.ts`
Generates Tailwind config from extracted styles.

**Generated Config:**
```typescript
// tailwind.config.ts
export default {
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#extracted-primary',
          50: '#...',
          // ... generated scale
        },
        secondary: { /* ... */ },
      },
      fontFamily: {
        heading: ['Inter', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      spacing: {
        // Custom spacing from extraction
      },
    },
  },
};
```

### Verification Criteria
- [ ] `npm run dev` starts without errors
- [ ] All pages render with correct structure
- [ ] Styles match original (Tailwind classes applied)
- [ ] Assets load correctly from public/
- [ ] TypeScript compiles without errors
- [ ] Components are reusable and properly typed

---

## Phase 4: Clone Manager & API

### Goal
State management, persistence, and API endpoints for the clone workflow.

### Files to Create

#### `lib/clone/clone-manager.ts`
Manages clone state and persistence.

**Pattern:** Mirror `lib/server/run-manager.ts`

```typescript
export class CloneManager {
  // State management
  createClone(config: CloneConfig): Promise<Clone>;
  getClone(cloneId: string): Promise<Clone | null>;
  updateClone(cloneId: string, updates: Partial<Clone>): Promise<Clone>;
  deleteClone(cloneId: string): Promise<void>;
  listClones(): Promise<CloneSummary[]>;

  // Phase execution
  startCrawling(cloneId: string): Promise<void>;
  startExtraction(cloneId: string): Promise<void>;
  startAssetDownload(cloneId: string): Promise<void>;
  startGeneration(cloneId: string): Promise<void>;

  // Status
  getStatus(cloneId: string): Promise<CloneStatus>;
}
```

**Persistence:**
- Store at `qa/clones.json`
- Per-clone data at `qa/clones/{cloneId}/`

#### `lib/clone/index.ts`
Main export and orchestration.

```typescript
export { CloneManager } from './clone-manager';
export { cloneWebsite } from './orchestrator';
export * from './types';
```

#### `lib/types/clone.ts`
Clone-specific type definitions.

```typescript
export interface CloneConfig {
  sourceUrl: string;
  projectName: string;
  maxPages: number;
  maxDepth: number;
  downloadAssets: boolean;
  assetTypes: AssetType[];
  maxAssetSize: number;
  optimizeImages: boolean;
  targetFramework: 'nextjs-app';
  typescript: boolean;
  tailwind: boolean;
}

export type CloneStatus =
  | 'pending'
  | 'crawling'
  | 'extracting'
  | 'downloading-assets'
  | 'generating'
  | 'verifying'
  | 'ready'
  | 'failed';

export interface Clone {
  id: string;
  config: CloneConfig;
  status: CloneStatus;
  progress: CloneProgress;
  pages: ClonedPage[];
  assets: AssetManifest;
  errors: CloneError[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}
```

### API Routes

#### `app/api/clones/route.ts`
```typescript
// POST - Create new clone
// GET - List all clones
```

#### `app/api/clones/[cloneId]/route.ts`
```typescript
// GET - Get clone details
// DELETE - Delete clone
```

#### `app/api/clones/[cloneId]/status/route.ts`
```typescript
// GET - SSE endpoint for real-time status
```

#### `app/api/clones/[cloneId]/generate/route.ts`
```typescript
// POST - Trigger code generation
```

#### `app/api/clones/[cloneId]/export/route.ts`
```typescript
// POST - Export to standalone project
```

### UI Pages

#### `app/clones/page.tsx`
Clone listing page with status cards.

#### `app/clones/[cloneId]/page.tsx`
Clone detail page with:
- Progress indicator
- Page list with extraction status
- Asset download progress
- Generation controls
- Screenshot comparison viewer

### Verification Criteria
- [ ] API routes return correct responses
- [ ] Real-time status updates via SSE
- [ ] Clone state persists across restarts
- [ ] UI shows accurate progress
- [ ] Error states handled gracefully

---

## Phase 5: Migration System

### Goal
Export generated sites to standalone, deployable projects.

### Files to Create

#### `lib/clone/migration/migration-orchestrator.ts`
Coordinates export to standalone project.

**Export Location:** `../{project-name}/` (sibling to designforge)

**Process:**
1. Copy generated Next.js app
2. Copy assets
3. Update package.json with project name
4. Generate README with setup instructions
5. Initialize git repository (optional)

#### `lib/clone/migration/project-scaffolder.ts`
Generates additional project files.

**Generated Files:**
- `README.md` - Setup instructions, original site reference
- `.env.example` - Environment variable template
- `.gitignore` - Standard Next.js gitignore
- `CHANGELOG.md` - Initial version entry
- `Dockerfile` (optional) - Container deployment
- `vercel.json` (optional) - Vercel deployment config

### Export Structure
```
../{project-name}/
├── app/
├── components/
├── public/
├── README.md
├── CHANGELOG.md
├── .env.example
├── .gitignore
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

### Verification Criteria
- [ ] Exported project runs independently (`cd ../{project} && npm run dev`)
- [ ] All assets included and working
- [ ] README contains accurate setup instructions
- [ ] No references to DesignForge internals

---

## Phase 6: DesignForge Integration

### Goal
Connect cloned sites to DesignForge's review/improve workflow.

### Files to Modify

#### `lib/server/run-manager.ts`
Add clone import capability.

```typescript
// New method
importFromClone(cloneId: string, runConfig: Partial<RunConfig>): Promise<Run>
```

#### `lib/types/index.ts`
Export clone types.

```typescript
export * from './clone';
```

#### `app/runs/[id]/page.tsx`
Add clone import UI.

### Integration Points

1. **Import Clone to Run**
   - Convert `PageExtractionResult` to `PageDesignSpec`
   - Import brand extraction to knowledge base
   - Link screenshots as baseline

2. **Review Workflow**
   - Use existing page-review-agent on cloned pages
   - Apply critique-agent for improvement suggestions
   - Generate optimization proposals

3. **Incremental Re-clone**
   - Re-crawl specific pages
   - Update extraction for changed content
   - Regenerate affected components

### Verification Criteria
- [ ] Clone successfully imports to DesignForge run
- [ ] Review agents work on imported pages
- [ ] Brand guidelines populated from clone
- [ ] Screenshots linked as baselines

---

## Screenshot Verification Workflow

### Storage Structure
```
qa/clones/{cloneId}/
├── screenshots/
│   ├── original/
│   │   ├── homepage-mobile.png
│   │   ├── homepage-tablet.png
│   │   ├── homepage-desktop.png
│   │   └── ...
│   ├── generated/
│   │   ├── homepage-mobile.png
│   │   └── ...
│   └── diff/
│       ├── homepage-mobile-diff.png
│       └── ...
├── comparison-report.json
```

### Verification Process

1. **Capture Original** (during crawl phase)
   - Screenshot each page at all breakpoints
   - Store in `screenshots/original/`

2. **Generate Site** (phase 3)
   - Build Next.js app
   - Start dev server on available port

3. **Capture Generated**
   - Navigate to each generated page
   - Screenshot at same breakpoints
   - Store in `screenshots/generated/`

4. **Compare & Report**
   - Run visual comparator on each pair
   - Generate diff images
   - Calculate similarity scores
   - Output `comparison-report.json`

### Comparison Report Format
```json
{
  "cloneId": "clone-123",
  "generatedAt": "2024-01-23T12:00:00Z",
  "pages": [
    {
      "path": "/",
      "breakpoints": {
        "mobile": { "similarity": 94.2, "diffPath": "diff/homepage-mobile-diff.png" },
        "tablet": { "similarity": 96.1, "diffPath": "diff/homepage-tablet-diff.png" },
        "desktop": { "similarity": 95.8, "diffPath": "diff/homepage-desktop-diff.png" }
      }
    }
  ],
  "overallSimilarity": 95.4,
  "passThreshold": 90
}
```

---

## Test Case: www.corica.com

### Expected Extraction

1. **Pages to Discover**
   - Homepage (`/`)
   - About page
   - Services/Products pages
   - Blog listing + posts
   - Contact page

2. **Brand Elements**
   - Logo (header + footer)
   - Primary color palette
   - Typography (heading + body fonts)

3. **Assets**
   - Hero images
   - Product/service images
   - Team photos (if present)
   - Favicon + touch icons

### Verification Checklist

- [ ] All public pages discovered (crawl depth 3)
- [ ] Logo extracted and recognized
- [ ] Color palette matches site
- [ ] Generated site runs without errors
- [ ] Screenshot similarity >90% for key pages
- [ ] Assets all load correctly
- [ ] Navigation works between pages
- [ ] Forms render (even if not functional)

---

## Implementation Order

### Week 1: Phase 0 (Browser Migration)
1. Create `lib/browser/` module structure
2. Implement `AgentBrowserClient` wrapper (using `execFile` for security)
3. Add unit tests for wrapper
4. Migrate `LinkCrawler` to use new client
5. Migrate `UnifiedCaptureOrchestrator`
6. Verify existing functionality still works

### Week 2: Phase 1 (Extractors)
1. Create extractor base class and types
2. Implement HTML content extractor
3. Implement CSS extractor
4. Implement brand extractor
5. Implement metadata extractor
6. Build extraction orchestrator
7. Test on www.corica.com

### Week 3: Phase 2 (Assets) + Phase 3 (Generation)
1. Implement asset downloader
2. Implement deduplication
3. Implement URL rewriter
4. Create Next.js generator
5. Create page generator
6. Create component extractor
7. Create Tailwind generator

### Week 4: Phase 4 (Manager) + Phase 5 (Migration)
1. Implement CloneManager
2. Create API routes
3. Build clone UI pages
4. Implement migration orchestrator
5. Test end-to-end flow

### Week 5: Phase 6 (Integration) + Testing
1. Add DesignForge integration
2. Implement visual verification
3. Full E2E test on www.corica.com
4. Documentation

---

## Risk Mitigation

### Risk: agent-browser CLI instability
**Mitigation:** Keep Playwright as fallback, feature-flag the browser backend

### Risk: CSS extraction misses styles
**Mitigation:** Use computed styles from rendered page, not stylesheet parsing

### Risk: Generated code doesn't match original
**Mitigation:** Visual verification with similarity threshold, iterative refinement

### Risk: Rate limiting on source site
**Mitigation:** Configurable delays, respect robots.txt, allow authentication

---

## Success Criteria

1. **Functional**: Clone www.corica.com end-to-end
2. **Performance**: Complete clone in <5 minutes for 10-page site
3. **Quality**: >90% visual similarity on screenshots
4. **Usability**: Generated site runs with `npm run dev`
5. **Integration**: Successfully imports to DesignForge run

---

## Dependencies

```json
{
  "agent-browser": "^1.0.0",
  "pixelmatch": "^5.3.0",
  "pngjs": "^7.0.0",
  "css-tree": "^2.3.0",
  "colorthief": "^2.4.0"
}
```

---

## Security Considerations

### Command Execution
- **ALWAYS** use `execFile` (not `exec`) when invoking agent-browser CLI
- Use the existing `src/utils/execFileNoThrow.ts` utility
- Pass arguments as arrays to prevent shell injection

```typescript
// GOOD: Safe - arguments as array
await execFileNoThrow('agent-browser', ['open', userProvidedUrl]);

// BAD: Unsafe - shell injection possible
await exec(`agent-browser open ${userProvidedUrl}`);
```

### URL Validation
- Validate URLs before passing to agent-browser
- Restrict to http/https protocols
- Consider allowlist for production use

### Asset Downloads
- Verify content-type headers match file extensions
- Enforce size limits to prevent DoS
- Scan downloaded files for malware (optional)

---

## Open Questions

1. **Blog posts**: Extract as MDX files or JSON content?
   - **Decision**: MDX with frontmatter for maximum flexibility

2. **Form handling**: Generate working forms or placeholders?
   - **Decision**: Generate form structure, mock submit handlers

3. **Authentication**: Support for authenticated pages?
   - **Decision**: Yes, via persistent browser profiles

4. **Dynamic content**: Handle JS-rendered content?
   - **Decision**: Use agent-browser snapshot after render (accessibility tree includes dynamic content)

---

## File Summary

### New Files to Create (~35 files)

**Phase 0: Browser Migration (6 files)**
- `lib/browser/index.ts`
- `lib/browser/types.ts`
- `lib/browser/agent-browser-client.ts`
- `lib/browser/snapshot-manager.ts`
- `lib/browser/profile-manager.ts`
- `lib/browser/visual-comparator.ts`

**Phase 1: Extractors (7 files)**
- `lib/clone/extractors/index.ts`
- `lib/clone/extractors/types.ts`
- `lib/clone/extractors/base-extractor.ts`
- `lib/clone/extractors/html-content-extractor.ts`
- `lib/clone/extractors/css-extractor.ts`
- `lib/clone/extractors/brand-extractor.ts`
- `lib/clone/extractors/metadata-extractor.ts`
- `lib/clone/extractors/extraction-orchestrator.ts`

**Phase 2: Assets (5 files)**
- `lib/clone/assets/index.ts`
- `lib/clone/assets/types.ts`
- `lib/clone/assets/asset-manager.ts`
- `lib/clone/assets/asset-downloader.ts`
- `lib/clone/assets/asset-deduplicator.ts`
- `lib/clone/assets/asset-reference-rewriter.ts`

**Phase 3: Generators (5 files)**
- `lib/clone/generators/index.ts`
- `lib/clone/generators/types.ts`
- `lib/clone/generators/nextjs-generator.ts`
- `lib/clone/generators/page-generator.ts`
- `lib/clone/generators/component-extractor.ts`
- `lib/clone/generators/tailwind-generator.ts`

**Phase 4: Manager & API (8 files)**
- `lib/clone/index.ts`
- `lib/clone/clone-manager.ts`
- `lib/types/clone.ts`
- `app/api/clones/route.ts`
- `app/api/clones/[cloneId]/route.ts`
- `app/api/clones/[cloneId]/status/route.ts`
- `app/api/clones/[cloneId]/generate/route.ts`
- `app/api/clones/[cloneId]/export/route.ts`
- `app/clones/page.tsx`
- `app/clones/[cloneId]/page.tsx`

**Phase 5: Migration (2 files)**
- `lib/clone/migration/migration-orchestrator.ts`
- `lib/clone/migration/project-scaffolder.ts`

### Files to Modify (4 files)
- `lib/crawl/link-crawler.ts`
- `lib/capture/unified-orchestrator.ts`
- `lib/server/run-manager.ts`
- `lib/types/index.ts`
- `package.json`
