/**
 * Tests for DesignForge Content Analyzer
 *
 * @module designforge/__tests__/site-plan/content-analyzer.test
 */

import * as fs from 'fs';
import * as path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  analyzeContent,
  createContentAnalyzer,
  summarizeAnalysis,
  ContentAnalyzerConfig,
  ContentAnalysisResult,
} from '../../lib/site-plan/content-analyzer';

// ============================================================================
// Test Fixtures
// ============================================================================

const TEST_DIR = path.join(process.cwd(), 'designforge/__tests__/site-plan/.content-fixtures');

function setupTestDirectory(): void {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_DIR, { recursive: true });
}

function teardownTestDirectory(): void {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true });
  }
}

function createReadmeFixture(): void {
  const content = `# Awesome Product

Welcome to Awesome Product - the best solution for your needs!

## Features

- **Fast and reliable** - Our product delivers results quickly
- **Easy to use** - Get started in minutes
- **Secure** - Enterprise-grade security built-in

## Getting Started

Ready to try it now? Sign up for free today!

## Why Choose Us

We're trusted by thousands of professionals worldwide.
Our innovative approach makes complex tasks simple.

## Contact Us

Have questions? We'd love to hear from you!
`;

  fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);
}

function createPackageJsonFixture(): void {
  const content = JSON.stringify({
    name: 'awesome-product',
    description: 'The best solution for modern teams',
    keywords: ['productivity', 'collaboration', 'enterprise'],
    version: '1.0.0',
  }, null, 2);

  fs.writeFileSync(path.join(TEST_DIR, 'package.json'), content);
}

function createNextPageFixture(): void {
  const appDir = path.join(TEST_DIR, 'app');
  fs.mkdirSync(appDir, { recursive: true });

  const pageContent = `
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Awesome Product - Home',
  description: 'Welcome to the best product for your team',
  keywords: ['product', 'team', 'awesome'],
};

export default function Home() {
  return <div>Home Page</div>;
}
`;

  fs.writeFileSync(path.join(appDir, 'page.tsx'), pageContent);

  // Create about page
  const aboutDir = path.join(appDir, 'about');
  fs.mkdirSync(aboutDir, { recursive: true });

  const aboutContent = `
export const metadata = {
  title: 'About Us',
  description: 'Learn more about our company and mission',
};

export default function About() {
  return <div>About Page</div>;
}
`;

  fs.writeFileSync(path.join(aboutDir, 'page.tsx'), aboutContent);
}

function createMarketingFixture(): void {
  const content = `# Transform Your Workflow

**The ultimate productivity solution** for modern teams.

## Key Benefits

- Save hours every week with automation
- Collaborate seamlessly across time zones
- Scale your operations effortlessly

## What Our Customers Say

"This product revolutionized how we work!"
"A breakthrough in productivity tools."

## Ready to Get Started?

Try it free for 14 days. No credit card required.

Learn more about our enterprise solutions.
`;

  fs.mkdirSync(path.join(TEST_DIR, 'marketing'), { recursive: true });
  fs.writeFileSync(path.join(TEST_DIR, 'marketing/copy.md'), content);
}

// ============================================================================
// analyzeContent Tests
// ============================================================================

describe('analyzeContent', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should analyze README content', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.schemaVersion).toBe(1);
    expect(result.projectRoot).toBe(TEST_DIR);
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.sources.some(s => s.type === 'readme')).toBe(true);
  });

  it('should extract title from README', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const readme = result.sources.find(s => s.type === 'readme');

    expect(readme?.title).toBe('Awesome Product');
  });

  it('should analyze package.json', () => {
    createPackageJsonFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.seoMetadata.some(m => m.source === 'package.json')).toBe(true);
    expect(result.seoMetadata.find(m => m.source === 'package.json')?.description)
      .toBe('The best solution for modern teams');
  });

  it('should extract keywords from package.json', () => {
    createPackageJsonFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const pkgMeta = result.seoMetadata.find(m => m.source === 'package.json');

    expect(pkgMeta?.keywords).toContain('productivity');
    expect(pkgMeta?.keywords).toContain('collaboration');
  });

  it('should analyze Next.js page metadata', () => {
    createNextPageFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.seoMetadata.length).toBeGreaterThan(0);
    expect(result.seoMetadata.some(m => m.title === 'Awesome Product - Home')).toBe(true);
  });

  it('should extract snippets from content', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.snippets.length).toBeGreaterThan(0);
  });

  it('should identify CTA snippets', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const ctaSnippets = result.snippets.filter(s => s.type === 'cta');

    expect(ctaSnippets.length).toBeGreaterThan(0);
  });

  it('should identify feature snippets', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const featureSnippets = result.snippets.filter(s => s.type === 'feature');

    expect(featureSnippets.length).toBeGreaterThan(0);
    expect(featureSnippets.some(s => s.content.includes('Fast and reliable'))).toBe(true);
  });

  it('should analyze brand voice tone', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone.length).toBeGreaterThan(0);
  });

  it('should generate style guidance', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.styleGuidance).toBeDefined();
    expect(result.brandVoice.styleGuidance.length).toBeGreaterThan(10);
  });

  it('should include timestamps', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.analyzedAt).toBeDefined();
    expect(new Date(result.analyzedAt).getTime()).not.toBeNaN();
  });

  it('should handle missing files gracefully', () => {
    // Don't create any files

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.sources).toHaveLength(0);
    expect(result.errors).toHaveLength(0);
  });

  it('should respect additional files config', () => {
    fs.writeFileSync(path.join(TEST_DIR, 'custom.md'), '# Custom Content');

    const result = analyzeContent({
      projectRoot: TEST_DIR,
      additionalFiles: ['custom.md'],
    });

    expect(result.sources.some(s => s.filePath === 'custom.md')).toBe(true);
  });

  it('should respect exclude files config', () => {
    createReadmeFixture();

    const result = analyzeContent({
      projectRoot: TEST_DIR,
      excludeFiles: ['README.md'],
    });

    expect(result.sources.some(s => s.filePath === 'README.md')).toBe(false);
  });
});

// ============================================================================
// Tone Analysis Tests
// ============================================================================

describe('tone analysis', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should detect professional tone', () => {
    const content = `# Enterprise Solutions

Our professional expertise delivers industry-leading solutions.
We provide enterprise-grade services for your business.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone).toContain('professional');
  });

  it('should detect friendly tone', () => {
    const content = `# Hey There!

We're so glad you're here! You'll love how awesome this is.
It's going to be great and we hope you enjoy every moment.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone).toContain('friendly');
  });

  it('should detect technical tone', () => {
    const content = `# API Documentation

This SDK provides integration capabilities for your implementation.
Check out the API documentation for technical details.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone).toContain('technical');
  });

  it('should detect innovative tone', () => {
    const content = `# Next-Gen Platform

Our revolutionary approach brings cutting-edge technology.
This breakthrough innovation is truly next-gen.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone).toContain('innovative');
  });

  it('should default to neutral for ambiguous content', () => {
    const content = `# Content

Some basic text here.
Nothing special.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.tone).toContain('neutral');
  });
});

// ============================================================================
// Snippet Extraction Tests
// ============================================================================

describe('snippet extraction', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should extract taglines from H1', () => {
    const content = `# Transform Your Business

Some content here.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const taglines = result.snippets.filter(s => s.type === 'tagline');

    expect(taglines.some(t => t.content === 'Transform Your Business')).toBe(true);
  });

  it('should extract headlines from bold text', () => {
    const content = `# Title

**The Ultimate Solution** for your needs.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const headlines = result.snippets.filter(s => s.type === 'headline');

    expect(headlines.some(h => h.content === 'The Ultimate Solution')).toBe(true);
  });

  it('should extract CTAs', () => {
    const content = `# Title

Get started today!
Try it now for free.
Sign up in seconds.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const ctas = result.snippets.filter(s => s.type === 'cta');

    expect(ctas.length).toBeGreaterThan(0);
  });

  it('should extract features from lists', () => {
    const content = `# Features

- Fast performance for enterprise workloads
- Secure encryption for all your data
- Seamless integration with existing tools
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const features = result.snippets.filter(s => s.type === 'feature');

    expect(features.length).toBe(3);
  });

  it('should include source citations', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    for (const snippet of result.snippets) {
      expect(snippet.source.filePath).toBeDefined();
    }
  });

  it('should deduplicate identical snippets', () => {
    const content = `# Title

**Same Content** here.
**Same Content** there.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const sameSnippets = result.snippets.filter(s => s.content === 'Same Content');

    expect(sameSnippets.length).toBe(1);
  });
});

// ============================================================================
// SEO Metadata Tests
// ============================================================================

describe('SEO metadata extraction', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should extract Next.js metadata export', () => {
    createNextPageFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.seoMetadata.some(m => m.title === 'Awesome Product - Home')).toBe(true);
    expect(result.seoMetadata.some(m => m.description?.includes('best product'))).toBe(true);
  });

  it('should extract keywords array', () => {
    createNextPageFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });
    const homeMeta = result.seoMetadata.find(m => m.title === 'Awesome Product - Home');

    expect(homeMeta?.keywords).toContain('product');
    expect(homeMeta?.keywords).toContain('team');
  });

  it('should scan nested page directories', () => {
    createNextPageFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.seoMetadata.some(m => m.title === 'About Us')).toBe(true);
  });
});

// ============================================================================
// createContentAnalyzer Tests
// ============================================================================

describe('createContentAnalyzer', () => {
  beforeEach(() => {
    setupTestDirectory();
    createReadmeFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should create analyzer with analyze method', () => {
    const analyzer = createContentAnalyzer(TEST_DIR);

    expect(typeof analyzer.analyze).toBe('function');

    const result = analyzer.analyze();
    expect(result.sources.length).toBeGreaterThan(0);
  });

  it('should create analyzer with getSources method', () => {
    const analyzer = createContentAnalyzer(TEST_DIR);

    expect(typeof analyzer.getSources).toBe('function');

    const sources = analyzer.getSources();
    expect(sources.length).toBeGreaterThan(0);
  });

  it('should cache analysis results', () => {
    const analyzer = createContentAnalyzer(TEST_DIR);

    const result1 = analyzer.analyze();
    const result2 = analyzer.analyze();

    // Same object reference means cached
    expect(result1).toBe(result2);
  });
});

// ============================================================================
// summarizeAnalysis Tests
// ============================================================================

describe('summarizeAnalysis', () => {
  beforeEach(() => {
    setupTestDirectory();
    createReadmeFixture();
    createPackageJsonFixture();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should generate markdown summary', () => {
    const result = analyzeContent({ projectRoot: TEST_DIR });
    const summary = summarizeAnalysis(result);

    expect(summary).toContain('# Content Analysis Summary');
    expect(summary).toContain('## Brand Voice');
    expect(summary).toContain('## SEO Metadata Found');
    expect(summary).toContain('## Content Snippets');
  });

  it('should include tone in summary', () => {
    const result = analyzeContent({ projectRoot: TEST_DIR });
    const summary = summarizeAnalysis(result);

    expect(summary).toContain('**Tone:**');
  });

  it('should include style guidance in summary', () => {
    const result = analyzeContent({ projectRoot: TEST_DIR });
    const summary = summarizeAnalysis(result);

    expect(summary).toContain('**Style Guidance:**');
  });

  it('should list SEO metadata sources', () => {
    const result = analyzeContent({ projectRoot: TEST_DIR });
    const summary = summarizeAnalysis(result);

    expect(summary).toContain('package.json');
  });

  it('should group snippets by type', () => {
    const result = analyzeContent({ projectRoot: TEST_DIR });
    const summary = summarizeAnalysis(result);

    // Should have at least one snippet type section
    expect(summary.match(/###/g)?.length).toBeGreaterThan(0);
  });
});

// ============================================================================
// Voice Characteristics Tests
// ============================================================================

describe('voice characteristics', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should identify concise writing style', () => {
    const content = `# Short

Brief. Punchy. Direct.
Less is more.
Simple works.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.characteristics.some(c => c.name === 'Concise')).toBe(true);
  });

  it('should identify engaging style with questions', () => {
    const content = `# Questions

What if there was a better way?
Have you ever wondered?
Why settle for less?
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.characteristics.some(c => c.name === 'Engaging')).toBe(true);
  });

  it('should include confidence levels', () => {
    createReadmeFixture();

    const result = analyzeContent({ projectRoot: TEST_DIR });

    for (const char of result.brandVoice.characteristics) {
      expect(['high', 'medium', 'low']).toContain(char.confidence);
    }
  });
});

// ============================================================================
// Pattern Identification Tests
// ============================================================================

describe('pattern identification', () => {
  beforeEach(() => {
    setupTestDirectory();
  });

  afterEach(() => {
    teardownTestDirectory();
  });

  it('should identify repeated phrases', () => {
    // Content with identical 3-word phrases that appear multiple times
    // (identifyPatterns looks for 3-word phrases that repeat at least 2x)
    const content = `# Title

Our innovative approach delivers results quickly.
The innovative approach delivers great value.
This innovative approach delivers exceptional performance.
`;
    fs.writeFileSync(path.join(TEST_DIR, 'README.md'), content);

    const result = analyzeContent({ projectRoot: TEST_DIR });

    expect(result.brandVoice.patterns.length).toBeGreaterThan(0);
  });
});
