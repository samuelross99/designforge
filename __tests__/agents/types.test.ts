/**
 * Tests for DesignForge Agent Types
 *
 * Validates that agent input/output schemas work correctly
 * and that validation helpers properly accept/reject data.
 */

import { describe, it, expect } from 'vitest';
import {
  // Schemas
  SeveritySchema,
  IssueCategorySchema,
  BoundingBoxSchema,
  VisionCritiqueInputSchema,
  VisionCritiqueOutputSchema,
  VisionCritiqueIssueSchema,
  SynthesisInputSchema,
  SynthesisOutputSchema,
  SynthesizedIssueSchema,
  PlanningInputSchema,
  PlanningOutputSchema,
  ImplementationTaskSchema,
  AutoFixInputSchema,
  AutoFixOutputSchema,
  FileChangeSchema,
  // Validation helpers
  validateVisionCritiqueInput,
  validateVisionCritiqueOutput,
  validateSynthesisInput,
  validateSynthesisOutput,
  validatePlanningInput,
  validatePlanningOutput,
  validateAutoFixInput,
  validateAutoFixOutput,
} from '../../lib/agents/types';

describe('Common Types', () => {
  describe('SeveritySchema', () => {
    it('accepts valid severity values', () => {
      expect(SeveritySchema.safeParse('critical').success).toBe(true);
      expect(SeveritySchema.safeParse('high').success).toBe(true);
      expect(SeveritySchema.safeParse('medium').success).toBe(true);
      expect(SeveritySchema.safeParse('low').success).toBe(true);
      expect(SeveritySchema.safeParse('info').success).toBe(true);
    });

    it('rejects invalid severity values', () => {
      expect(SeveritySchema.safeParse('urgent').success).toBe(false);
      expect(SeveritySchema.safeParse('').success).toBe(false);
      expect(SeveritySchema.safeParse(123).success).toBe(false);
    });
  });

  describe('IssueCategorySchema', () => {
    it('accepts valid category values', () => {
      const validCategories = [
        'accessibility',
        'visual',
        'performance',
        'seo',
        'ux',
        'code-quality',
        'security',
        'content',
        'other',
      ];
      for (const cat of validCategories) {
        expect(IssueCategorySchema.safeParse(cat).success).toBe(true);
      }
    });

    it('rejects invalid category values', () => {
      expect(IssueCategorySchema.safeParse('design').success).toBe(false);
      expect(IssueCategorySchema.safeParse('').success).toBe(false);
    });
  });

  describe('BoundingBoxSchema', () => {
    it('accepts valid bounding box', () => {
      const result = BoundingBoxSchema.safeParse({
        x: 100,
        y: 200,
        width: 300,
        height: 400,
      });
      expect(result.success).toBe(true);
    });

    it('rejects missing fields', () => {
      expect(BoundingBoxSchema.safeParse({ x: 100 }).success).toBe(false);
      expect(BoundingBoxSchema.safeParse({}).success).toBe(false);
    });

    it('rejects non-numeric values', () => {
      expect(
        BoundingBoxSchema.safeParse({
          x: '100',
          y: 200,
          width: 300,
          height: 400,
        }).success
      ).toBe(false);
    });
  });
});

describe('VisionCritique Types', () => {
  const validVisionCritiqueInput = {
    url: 'https://example.com/page',
    breakpoint: 'desktop' as const,
    screenshotPath: '/screenshots/page.png',
  };

  const validVisionCritiqueIssue = {
    ruleId: 'contrast-001',
    title: 'Low contrast text',
    description: 'Text has insufficient contrast ratio',
    severity: 'high' as const,
    category: 'accessibility' as const,
  };

  const validVisionCritiqueOutput = {
    url: 'https://example.com/page',
    breakpoint: 'desktop',
    timestamp: '2025-01-09T12:00:00Z',
    issues: [validVisionCritiqueIssue],
    summary: 'Found 1 accessibility issue',
  };

  describe('VisionCritiqueInputSchema', () => {
    it('accepts valid input', () => {
      const result = VisionCritiqueInputSchema.safeParse(validVisionCritiqueInput);
      expect(result.success).toBe(true);
    });

    it('accepts input with optional fields', () => {
      const result = VisionCritiqueInputSchema.safeParse({
        ...validVisionCritiqueInput,
        domSnapshotPath: '/snapshots/page.json',
        pageType: 'landing',
        focusAreas: ['accessibility', 'visual'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid URL', () => {
      const result = VisionCritiqueInputSchema.safeParse({
        ...validVisionCritiqueInput,
        url: 'not-a-url',
      });
      expect(result.success).toBe(false);
    });

    it('rejects invalid breakpoint', () => {
      const result = VisionCritiqueInputSchema.safeParse({
        ...validVisionCritiqueInput,
        breakpoint: 'huge',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('VisionCritiqueIssueSchema', () => {
    it('accepts valid issue', () => {
      const result = VisionCritiqueIssueSchema.safeParse(validVisionCritiqueIssue);
      expect(result.success).toBe(true);
    });

    it('accepts issue with optional fields', () => {
      const result = VisionCritiqueIssueSchema.safeParse({
        ...validVisionCritiqueIssue,
        selector: '.hero-text',
        bounds: { x: 0, y: 0, width: 100, height: 50 },
        wcagCriterion: '1.4.3',
        suggestion: 'Increase text contrast',
        confidence: 0.95,
      });
      expect(result.success).toBe(true);
    });

    it('rejects confidence outside 0-1 range', () => {
      const result = VisionCritiqueIssueSchema.safeParse({
        ...validVisionCritiqueIssue,
        confidence: 1.5,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('VisionCritiqueOutputSchema', () => {
    it('accepts valid output', () => {
      const result = VisionCritiqueOutputSchema.safeParse(validVisionCritiqueOutput);
      expect(result.success).toBe(true);
    });

    it('accepts output with optional fields', () => {
      const result = VisionCritiqueOutputSchema.safeParse({
        ...validVisionCritiqueOutput,
        qualityScore: 75,
        strengths: ['Good color palette', 'Clear typography'],
        metadata: {
          processingTimeMs: 1500,
          modelUsed: 'claude-sonnet-4',
        },
      });
      expect(result.success).toBe(true);
    });

    it('rejects quality score outside 0-100', () => {
      const result = VisionCritiqueOutputSchema.safeParse({
        ...validVisionCritiqueOutput,
        qualityScore: 150,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('validateVisionCritiqueInput', () => {
    it('returns parsed input for valid data', () => {
      const result = validateVisionCritiqueInput(validVisionCritiqueInput);
      expect(result.url).toBe('https://example.com/page');
      expect(result.breakpoint).toBe('desktop');
    });

    it('throws for invalid data', () => {
      expect(() => validateVisionCritiqueInput({})).toThrow();
    });
  });

  describe('validateVisionCritiqueOutput', () => {
    it('returns parsed output for valid data', () => {
      const result = validateVisionCritiqueOutput(validVisionCritiqueOutput);
      expect(result.issues).toHaveLength(1);
    });

    it('throws for invalid data', () => {
      expect(() => validateVisionCritiqueOutput({})).toThrow();
    });
  });
});

describe('Synthesis Types', () => {
  const validSynthesizedIssue = {
    stableId: 'sha256-abc123',
    title: 'Low contrast text in hero',
    description: 'Multiple elements have insufficient contrast',
    severity: 'high' as const,
    category: 'accessibility' as const,
    priorityScore: 125,
    status: 'new' as const,
    affectedUrls: ['https://example.com/', 'https://example.com/about'],
    affectedBreakpoints: ['mobile', 'desktop'],
  };

  const validSynthesisOutput = {
    timestamp: '2025-01-09T12:00:00Z',
    issues: [validSynthesizedIssue],
    summary: {
      totalIssues: 1,
      bySeverity: { high: 1 },
      byCategory: { accessibility: 1 },
      byStatus: { new: 1 },
      regressionCount: 0,
      autoFixableCount: 1,
    },
    executiveSummary: 'Found 1 high-priority accessibility issue.',
  };

  describe('SynthesizedIssueSchema', () => {
    it('accepts valid synthesized issue', () => {
      const result = SynthesizedIssueSchema.safeParse(validSynthesizedIssue);
      expect(result.success).toBe(true);
    });

    it('accepts issue with optional fields', () => {
      const result = SynthesizedIssueSchema.safeParse({
        ...validSynthesizedIssue,
        sourceIssues: [{ source: 'vision-critique', id: 'vc-001' }],
        codeContext: { file: 'src/Hero.tsx', line: 42, component: 'Hero' },
        remediation: 'Change text color to darker shade',
        fixEffort: 'minor',
        autoFixable: true,
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid status', () => {
      const result = SynthesizedIssueSchema.safeParse({
        ...validSynthesizedIssue,
        status: 'pending',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('SynthesisOutputSchema', () => {
    it('accepts valid output', () => {
      const result = SynthesisOutputSchema.safeParse(validSynthesisOutput);
      expect(result.success).toBe(true);
    });

    it('accepts output with recommendations', () => {
      const result = SynthesisOutputSchema.safeParse({
        ...validSynthesisOutput,
        topRecommendations: ['Fix contrast issues first', 'Review mobile layout'],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('validateSynthesisOutput', () => {
    it('returns parsed output for valid data', () => {
      const result = validateSynthesisOutput(validSynthesisOutput);
      expect(result.summary.totalIssues).toBe(1);
    });

    it('throws for invalid data', () => {
      expect(() => validateSynthesisOutput({ issues: [] })).toThrow();
    });
  });
});

describe('Planning Types', () => {
  const validImplementationTask = {
    id: 'task-001',
    title: 'Fix hero contrast',
    description: 'Update hero text colors for WCAG AA compliance',
    addressesIssues: ['issue-abc123'],
    priority: 95,
    effort: 'minor' as const,
    affectedFiles: ['src/components/Hero.tsx'],
    implementationSteps: [
      '1. Open Hero.tsx',
      '2. Change text-gray-400 to text-gray-700',
      '3. Verify contrast ratio',
    ],
    acceptanceCriteria: ['Contrast ratio >= 4.5:1'],
    verificationTests: [{ type: 'contrast' as const, description: 'Check contrast' }],
    autoFixable: true,
  };

  const validPlanningOutput = {
    timestamp: '2025-01-09T12:00:00Z',
    tasks: [validImplementationTask],
    summary: {
      totalTasks: 1,
      byEffort: { minor: 1 },
      autoFixableTasks: 1,
      totalIssuesAddressed: 1,
    },
    executionOrder: ['task-001'],
  };

  describe('ImplementationTaskSchema', () => {
    it('accepts valid task', () => {
      const result = ImplementationTaskSchema.safeParse(validImplementationTask);
      expect(result.success).toBe(true);
    });

    it('accepts task with dependencies', () => {
      const result = ImplementationTaskSchema.safeParse({
        ...validImplementationTask,
        dependsOn: ['task-000'],
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid effort value', () => {
      const result = ImplementationTaskSchema.safeParse({
        ...validImplementationTask,
        effort: 'huge',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('PlanningOutputSchema', () => {
    it('accepts valid output', () => {
      const result = PlanningOutputSchema.safeParse(validPlanningOutput);
      expect(result.success).toBe(true);
    });

    it('accepts output with unplanned issues', () => {
      const result = PlanningOutputSchema.safeParse({
        ...validPlanningOutput,
        unplannedIssues: [{ stableId: 'issue-xyz', reason: 'Requires architecture changes' }],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('validatePlanningOutput', () => {
    it('returns parsed output for valid data', () => {
      const result = validatePlanningOutput(validPlanningOutput);
      expect(result.tasks).toHaveLength(1);
    });

    it('throws for invalid data', () => {
      expect(() => validatePlanningOutput({ tasks: 'invalid' })).toThrow();
    });
  });
});

describe('AutoFix Types', () => {
  const validFileChange = {
    path: 'src/Hero.tsx',
    changeType: 'modify' as const,
    originalContent: 'old content',
    newContent: 'new content',
    diffSummary: {
      linesAdded: 2,
      linesRemoved: 1,
      linesChanged: 3,
    },
  };

  const validAutoFixOutput = {
    taskId: 'task-001',
    timestamp: '2025-01-09T12:00:00Z',
    changesApplied: true,
    status: 'success' as const,
    changes: [validFileChange],
  };

  describe('FileChangeSchema', () => {
    it('accepts valid file change', () => {
      const result = FileChangeSchema.safeParse(validFileChange);
      expect(result.success).toBe(true);
    });

    it('accepts create change without original content', () => {
      const result = FileChangeSchema.safeParse({
        path: 'src/NewFile.tsx',
        changeType: 'create',
        newContent: 'new file content',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid change type', () => {
      const result = FileChangeSchema.safeParse({
        ...validFileChange,
        changeType: 'rename',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('AutoFixOutputSchema', () => {
    it('accepts valid output', () => {
      const result = AutoFixOutputSchema.safeParse(validAutoFixOutput);
      expect(result.success).toBe(true);
    });

    it('accepts dry-run output', () => {
      const result = AutoFixOutputSchema.safeParse({
        ...validAutoFixOutput,
        changesApplied: false,
        status: 'dry-run',
      });
      expect(result.success).toBe(true);
    });

    it('accepts failed output with error', () => {
      const result = AutoFixOutputSchema.safeParse({
        ...validAutoFixOutput,
        status: 'failed',
        error: 'File not found',
        warnings: ['Backup created before failure'],
      });
      expect(result.success).toBe(true);
    });

    it('accepts output with verification results', () => {
      const result = AutoFixOutputSchema.safeParse({
        ...validAutoFixOutput,
        verificationResults: [
          { testType: 'contrast', passed: true, details: 'Ratio is 5.2:1' },
          { testType: 'axe', passed: true },
        ],
      });
      expect(result.success).toBe(true);
    });
  });

  describe('validateAutoFixOutput', () => {
    it('returns parsed output for valid data', () => {
      const result = validateAutoFixOutput(validAutoFixOutput);
      expect(result.status).toBe('success');
    });

    it('throws for invalid data', () => {
      expect(() => validateAutoFixOutput({ status: 'invalid' })).toThrow();
    });
  });
});

describe('Schema Interoperability', () => {
  it('VisionCritique output issues are compatible with Synthesis input', () => {
    // Create a VisionCritique issue
    const vcIssue = VisionCritiqueIssueSchema.parse({
      ruleId: 'contrast-001',
      title: 'Low contrast',
      description: 'Text contrast is too low',
      severity: 'high',
      category: 'accessibility',
    });

    // It should have the fields needed for synthesis
    expect(vcIssue.ruleId).toBeDefined();
    expect(vcIssue.severity).toBeDefined();
    expect(vcIssue.category).toBeDefined();
  });

  it('Synthesized issues can be used in Planning input', () => {
    const synthIssue = SynthesizedIssueSchema.parse({
      stableId: 'sha256-abc',
      title: 'Issue',
      description: 'Description',
      severity: 'medium',
      category: 'visual',
      priorityScore: 50,
      status: 'new',
      affectedUrls: ['https://example.com'],
      affectedBreakpoints: ['desktop'],
    });

    // Planning input accepts synthesis output
    const planningInput = PlanningInputSchema.parse({
      synthesisOutput: {
        timestamp: '2025-01-09T12:00:00Z',
        issues: [synthIssue],
        summary: {
          totalIssues: 1,
          bySeverity: { medium: 1 },
          byCategory: { visual: 1 },
          byStatus: { new: 1 },
          regressionCount: 0,
          autoFixableCount: 0,
        },
        executiveSummary: 'One issue found',
      },
    });

    expect(planningInput.synthesisOutput.issues).toHaveLength(1);
  });

  it('Implementation tasks can be used in AutoFix input', () => {
    const task = ImplementationTaskSchema.parse({
      id: 'task-001',
      title: 'Fix issue',
      description: 'Description',
      addressesIssues: ['issue-1'],
      priority: 50,
      effort: 'minor',
      affectedFiles: ['src/File.tsx'],
      implementationSteps: ['Step 1'],
      acceptanceCriteria: ['Criteria 1'],
      verificationTests: [{ type: 'axe', description: 'Run axe' }],
      autoFixable: true,
    });

    const autoFixInput = AutoFixInputSchema.parse({
      task,
      projectRoot: '/project',
      applyChanges: false,
    });

    expect(autoFixInput.task.id).toBe('task-001');
  });
});
