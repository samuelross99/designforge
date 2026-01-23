/**
 * DesignForge Orchestration Types Tests
 */

import { describe, it, expect } from 'vitest';
import {
  AgentRunStatusSchema,
  AgentStepTypeSchema,
  AgentStepSchema,
  AgentRunSchema,
  ToolPermissionSchema,
  ToolConfigSchema,
  ToolAllowlistSchema,
  RepairTypeSchema,
  RepairActionSchema,
  SchemaRepairResultSchema,
  CostEntrySchema,
  UsageBudgetSchema,
  OrchestrationSummarySchema,
  createAgentRun,
  createAgentStep,
  createToolAllowlist,
  createSuccessResult,
  createFailureResult,
  createUsageBudget,
} from '../../lib/types/orchestration';

describe('Orchestration Types', () => {
  describe('AgentRunStatusSchema', () => {
    it('accepts valid status values', () => {
      const statuses = ['pending', 'running', 'success', 'failed', 'skipped', 'timeout', 'cancelled'];
      for (const status of statuses) {
        expect(AgentRunStatusSchema.parse(status)).toBe(status);
      }
    });

    it('rejects invalid status', () => {
      expect(() => AgentRunStatusSchema.parse('invalid')).toThrow();
    });
  });

  describe('AgentStepTypeSchema', () => {
    it('accepts valid step types', () => {
      const types = ['capture', 'checker', 'diff', 'ai-analysis', 'report', 'baseline', 'autofix', 'custom'];
      for (const type of types) {
        expect(AgentStepTypeSchema.parse(type)).toBe(type);
      }
    });
  });

  describe('AgentStepSchema', () => {
    it('validates a complete step', () => {
      const step = AgentStepSchema.parse({
        id: 'step-1',
        type: 'capture',
        name: 'Capture Homepage',
        description: 'Take screenshots of the homepage',
        status: 'success',
        startedAt: '2026-01-08T21:00:00Z',
        endedAt: '2026-01-08T21:00:05Z',
        durationMs: 5000,
        retryCount: 0,
        dependencies: [],
      });

      expect(step.id).toBe('step-1');
      expect(step.type).toBe('capture');
      expect(step.status).toBe('success');
      expect(step.durationMs).toBe(5000);
    });

    it('applies defaults for optional fields', () => {
      const step = AgentStepSchema.parse({
        id: 'step-2',
        type: 'checker',
        name: 'Run Checkers',
        status: 'pending',
      });

      expect(step.retryCount).toBe(0);
      expect(step.dependencies).toEqual([]);
    });

    it('validates step with error', () => {
      const step = AgentStepSchema.parse({
        id: 'step-3',
        type: 'diff',
        name: 'Visual Diff',
        status: 'failed',
        error: 'Baseline not found',
      });

      expect(step.status).toBe('failed');
      expect(step.error).toBe('Baseline not found');
    });
  });

  describe('AgentRunSchema', () => {
    it('validates a complete agent run', () => {
      const run = AgentRunSchema.parse({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Homepage Audit',
        mode: 'audit',
        status: 'success',
        startedAt: '2026-01-08T21:00:00Z',
        endedAt: '2026-01-08T21:05:00Z',
        durationMs: 300000,
        steps: [
          {
            id: 'step-1',
            type: 'capture',
            name: 'Capture',
            status: 'success',
          },
        ],
        targets: ['http://localhost:3000'],
        environment: 'local',
      });

      expect(run.id).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(run.mode).toBe('audit');
      expect(run.targets).toHaveLength(1);
      expect(run.steps).toHaveLength(1);
    });

    it('allows all run modes', () => {
      for (const mode of ['smoke', 'review', 'audit']) {
        const run = AgentRunSchema.parse({
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Test Run',
          mode,
          status: 'pending',
          startedAt: '2026-01-08T21:00:00Z',
          steps: [],
          targets: ['http://localhost:3000'],
        });
        expect(run.mode).toBe(mode);
      }
    });

    it('validates multiple targets', () => {
      const run = AgentRunSchema.parse({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Multi-page Audit',
        mode: 'review',
        status: 'running',
        startedAt: '2026-01-08T21:00:00Z',
        steps: [],
        targets: [
          'http://localhost:3000',
          'http://localhost:3000/about',
          'http://localhost:3000/contact',
        ],
      });

      expect(run.targets).toHaveLength(3);
    });
  });

  describe('ToolPermissionSchema', () => {
    it('accepts valid permissions', () => {
      const permissions = ['allow', 'deny', 'prompt', 'auto-accept'];
      for (const permission of permissions) {
        expect(ToolPermissionSchema.parse(permission)).toBe(permission);
      }
    });
  });

  describe('ToolConfigSchema', () => {
    it('validates a tool config', () => {
      const config = ToolConfigSchema.parse({
        name: 'bash',
        permission: 'allow',
        maxInvocations: 100,
        timeoutMs: 60000,
        allowedPatterns: ['npm *', 'npx *'],
        deniedPatterns: ['rm -rf *'],
      });

      expect(config.name).toBe('bash');
      expect(config.permission).toBe('allow');
      expect(config.maxInvocations).toBe(100);
      expect(config.allowedPatterns).toContain('npm *');
    });

    it('applies defaults', () => {
      const config = ToolConfigSchema.parse({
        name: 'read',
        permission: 'allow',
      });

      expect(config.maxInvocations).toBe(0);
      expect(config.invocationCount).toBe(0);
      expect(config.timeoutMs).toBe(30000);
    });
  });

  describe('ToolAllowlistSchema', () => {
    it('validates a complete allowlist', () => {
      const allowlist = ToolAllowlistSchema.parse({
        defaultPermission: 'deny',
        tools: [
          { name: 'read', permission: 'allow' },
          { name: 'write', permission: 'prompt' },
        ],
        readPaths: ['/src/**', '/tests/**'],
        writePaths: ['/src/**'],
        allowedCommands: ['npm test', 'npm run lint'],
        deniedCommands: ['rm -rf *'],
        allowNetwork: true,
        allowedHosts: ['localhost', 'api.example.com'],
      });

      expect(allowlist.defaultPermission).toBe('deny');
      expect(allowlist.tools).toHaveLength(2);
      expect(allowlist.readPaths).toContain('/src/**');
      expect(allowlist.allowNetwork).toBe(true);
    });

    it('applies defaults', () => {
      const allowlist = ToolAllowlistSchema.parse({});

      expect(allowlist.defaultPermission).toBe('prompt');
      expect(allowlist.tools).toEqual([]);
      expect(allowlist.allowNetwork).toBe(false);
    });
  });

  describe('RepairTypeSchema', () => {
    it('accepts valid repair types', () => {
      const types = [
        'missing-field',
        'type-coercion',
        'default-value',
        'truncation',
        'sanitization',
        'structure-fix',
        'removal',
        'custom',
      ];
      for (const type of types) {
        expect(RepairTypeSchema.parse(type)).toBe(type);
      }
    });
  });

  describe('RepairActionSchema', () => {
    it('validates a repair action', () => {
      const action = RepairActionSchema.parse({
        type: 'missing-field',
        path: '$.data.name',
        originalValue: undefined,
        repairedValue: 'unknown',
        description: 'Added default name field',
      });

      expect(action.type).toBe('missing-field');
      expect(action.path).toBe('$.data.name');
      expect(action.repairedValue).toBe('unknown');
    });
  });

  describe('SchemaRepairResultSchema', () => {
    it('validates a successful result without repairs', () => {
      const result = SchemaRepairResultSchema.parse({
        success: true,
        wasRepaired: false,
        originalData: { name: 'test' },
        repairedData: { name: 'test' },
        repairs: [],
        errors: [],
        timestamp: '2026-01-08T21:00:00Z',
        schemaName: 'TestSchema',
      });

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(false);
      expect(result.repairs).toHaveLength(0);
    });

    it('validates a successful result with repairs', () => {
      const result = SchemaRepairResultSchema.parse({
        success: true,
        wasRepaired: true,
        originalData: { name: null },
        repairedData: { name: 'unknown' },
        repairs: [
          {
            type: 'type-coercion',
            path: '$.name',
            originalValue: null,
            repairedValue: 'unknown',
            description: 'Coerced null to default string',
          },
        ],
        errors: [],
        timestamp: '2026-01-08T21:00:00Z',
      });

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(true);
      expect(result.repairs).toHaveLength(1);
    });

    it('validates a failed result', () => {
      const result = SchemaRepairResultSchema.parse({
        success: false,
        wasRepaired: false,
        originalData: { invalid: true },
        errors: [
          {
            path: '$.name',
            message: 'Required field missing',
            code: 'REQUIRED',
          },
        ],
        attemptCount: 3,
        maxAttempts: 3,
        timestamp: '2026-01-08T21:00:00Z',
      });

      expect(result.success).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.attemptCount).toBe(3);
    });
  });

  describe('CostEntrySchema', () => {
    it('validates a cost entry with tokens', () => {
      const entry = CostEntrySchema.parse({
        operation: 'ai-analysis',
        description: 'GPT-4 analysis of homepage issues',
        costUsd: 0.05,
        tokens: {
          input: 1500,
          output: 500,
        },
        timestamp: '2026-01-08T21:00:00Z',
      });

      expect(entry.operation).toBe('ai-analysis');
      expect(entry.costUsd).toBe(0.05);
      expect(entry.tokens?.input).toBe(1500);
    });

    it('validates a cost entry without tokens', () => {
      const entry = CostEntrySchema.parse({
        operation: 'screenshot',
        costUsd: 0,
        timestamp: '2026-01-08T21:00:00Z',
      });

      expect(entry.tokens).toBeUndefined();
    });
  });

  describe('UsageBudgetSchema', () => {
    it('validates a budget with spending', () => {
      const budget = UsageBudgetSchema.parse({
        maxBudgetUsd: 10,
        spentUsd: 2.5,
        remainingUsd: 7.5,
        isUnlimited: false,
        entries: [
          {
            operation: 'ai-analysis',
            costUsd: 2.5,
            timestamp: '2026-01-08T21:00:00Z',
          },
        ],
        totalInputTokens: 5000,
        totalOutputTokens: 1000,
        warningThreshold: 0.8,
        warningReached: false,
      });

      expect(budget.maxBudgetUsd).toBe(10);
      expect(budget.spentUsd).toBe(2.5);
      expect(budget.entries).toHaveLength(1);
    });

    it('validates unlimited budget (local mode)', () => {
      const budget = UsageBudgetSchema.parse({
        maxBudgetUsd: 0,
        isUnlimited: true,
      });

      expect(budget.maxBudgetUsd).toBe(0);
      expect(budget.isUnlimited).toBe(true);
    });

    it('applies defaults', () => {
      const budget = UsageBudgetSchema.parse({});

      expect(budget.maxBudgetUsd).toBe(0);
      expect(budget.spentUsd).toBe(0);
      expect(budget.isUnlimited).toBe(true);
      expect(budget.entries).toEqual([]);
      expect(budget.warningThreshold).toBe(0.8);
    });
  });

  describe('OrchestrationSummarySchema', () => {
    it('validates a complete orchestration summary', () => {
      const summary = OrchestrationSummarySchema.parse({
        run: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          name: 'Full Audit',
          mode: 'audit',
          status: 'success',
          startedAt: '2026-01-08T21:00:00Z',
          endedAt: '2026-01-08T21:10:00Z',
          steps: [],
          targets: ['http://localhost:3000'],
        },
        issueCount: {
          total: 15,
          critical: 2,
          high: 3,
          medium: 5,
          low: 3,
          info: 2,
        },
        pagesAnalyzed: 5,
        breakpointsTested: 3,
        passedGates: false,
        gateFailures: ['Critical issues found', 'High issues exceed threshold'],
        reportPaths: {
          html: './reports/audit.html',
          json: './reports/audit.json',
          markdown: './reports/audit.md',
        },
      });

      expect(summary.issueCount.total).toBe(15);
      expect(summary.passedGates).toBe(false);
      expect(summary.gateFailures).toHaveLength(2);
    });
  });

  describe('Factory Functions', () => {
    describe('createAgentRun', () => {
      it('creates a run with required fields', () => {
        const run = createAgentRun({
          name: 'Test Run',
          mode: 'smoke',
          targets: ['http://localhost:3000'],
        });

        expect(run.name).toBe('Test Run');
        expect(run.mode).toBe('smoke');
        expect(run.status).toBe('pending');
        expect(run.id).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        );
        expect(run.steps).toEqual([]);
      });

      it('allows overriding defaults', () => {
        const run = createAgentRun({
          name: 'Custom Run',
          mode: 'audit',
          targets: ['http://localhost:3000'],
          status: 'running',
          environment: 'staging',
        });

        expect(run.status).toBe('running');
        expect(run.environment).toBe('staging');
      });
    });

    describe('createAgentStep', () => {
      it('creates a step with required fields', () => {
        const step = createAgentStep({
          type: 'capture',
          name: 'Capture Homepage',
        });

        expect(step.type).toBe('capture');
        expect(step.name).toBe('Capture Homepage');
        expect(step.status).toBe('pending');
        expect(step.id).toBeDefined();
      });
    });

    describe('createToolAllowlist', () => {
      it('creates a default allowlist', () => {
        const allowlist = createToolAllowlist();

        expect(allowlist.defaultPermission).toBe('prompt');
        expect(allowlist.tools).toEqual([]);
        expect(allowlist.allowNetwork).toBe(false);
      });

      it('allows overrides', () => {
        const allowlist = createToolAllowlist({
          defaultPermission: 'allow',
          allowNetwork: true,
        });

        expect(allowlist.defaultPermission).toBe('allow');
        expect(allowlist.allowNetwork).toBe(true);
      });
    });

    describe('createSuccessResult', () => {
      it('creates a success result', () => {
        const data = { name: 'test' };
        const result = createSuccessResult(data, 'TestSchema');

        expect(result.success).toBe(true);
        expect(result.wasRepaired).toBe(false);
        expect(result.originalData).toEqual(data);
        expect(result.repairedData).toEqual(data);
        expect(result.schemaName).toBe('TestSchema');
      });
    });

    describe('createFailureResult', () => {
      it('creates a failure result', () => {
        const data = { invalid: true };
        const errors = [{ path: '$.name', message: 'Required' }];
        const result = createFailureResult(data, errors, 'TestSchema');

        expect(result.success).toBe(false);
        expect(result.wasRepaired).toBe(false);
        expect(result.originalData).toEqual(data);
        expect(result.errors).toEqual(errors);
      });
    });

    describe('createUsageBudget', () => {
      it('creates an unlimited budget by default', () => {
        const budget = createUsageBudget();

        expect(budget.maxBudgetUsd).toBe(0);
        expect(budget.isUnlimited).toBe(true);
        expect(budget.spentUsd).toBe(0);
      });

      it('creates a limited budget', () => {
        const budget = createUsageBudget(10);

        expect(budget.maxBudgetUsd).toBe(10);
        expect(budget.remainingUsd).toBe(10);
        expect(budget.isUnlimited).toBe(false);
      });
    });
  });

  describe('Multi-step Run Representation', () => {
    it('can represent a capture → checkers → diff → report run', () => {
      const run = AgentRunSchema.parse({
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Full Audit Pipeline',
        mode: 'audit',
        status: 'success',
        startedAt: '2026-01-08T21:00:00Z',
        endedAt: '2026-01-08T21:10:00Z',
        durationMs: 600000,
        steps: [
          {
            id: 'step-capture',
            type: 'capture',
            name: 'Capture Screenshots',
            status: 'success',
            startedAt: '2026-01-08T21:00:00Z',
            endedAt: '2026-01-08T21:02:00Z',
            durationMs: 120000,
            dependencies: [],
          },
          {
            id: 'step-checkers',
            type: 'checker',
            name: 'Run Accessibility Checkers',
            status: 'success',
            startedAt: '2026-01-08T21:02:00Z',
            endedAt: '2026-01-08T21:05:00Z',
            durationMs: 180000,
            dependencies: ['step-capture'],
          },
          {
            id: 'step-diff',
            type: 'diff',
            name: 'Visual Diff Comparison',
            status: 'success',
            startedAt: '2026-01-08T21:05:00Z',
            endedAt: '2026-01-08T21:07:00Z',
            durationMs: 120000,
            dependencies: ['step-capture'],
          },
          {
            id: 'step-report',
            type: 'report',
            name: 'Generate Report',
            status: 'success',
            startedAt: '2026-01-08T21:07:00Z',
            endedAt: '2026-01-08T21:10:00Z',
            durationMs: 180000,
            dependencies: ['step-checkers', 'step-diff'],
          },
        ],
        targets: ['http://localhost:3000', 'http://localhost:3000/about'],
        environment: 'local',
        budget: {
          maxBudgetUsd: 5,
          spentUsd: 0.5,
          remainingUsd: 4.5,
          isUnlimited: false,
          entries: [
            {
              operation: 'ai-analysis',
              costUsd: 0.5,
              tokens: { input: 2000, output: 500 },
              timestamp: '2026-01-08T21:06:00Z',
            },
          ],
        },
      });

      // Verify the full pipeline structure
      expect(run.steps).toHaveLength(4);
      expect(run.steps.map(s => s.type)).toEqual(['capture', 'checker', 'diff', 'report']);

      // Verify dependencies
      expect(run.steps[1].dependencies).toContain('step-capture');
      expect(run.steps[3].dependencies).toContain('step-checkers');
      expect(run.steps[3].dependencies).toContain('step-diff');

      // Verify budget tracking
      expect(run.budget?.spentUsd).toBe(0.5);
      expect(run.budget?.entries).toHaveLength(1);
    });
  });
});
