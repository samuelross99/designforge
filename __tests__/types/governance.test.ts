/**
 * Tests for DesignForge Governance Types
 *
 * @module designforge/__tests__/types/governance.test
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  WaiverScopeSchema,
  WaiverStatusSchema,
  WaiverSchema,
  WaiverCollectionSchema,
  DebtSeveritySchema,
  DebtCategorySchema,
  DebtPrioritySchema,
  KnownDebtSchema,
  DebtSummarySchema,
  KnownDebtCollectionSchema,
  GateConditionTypeSchema,
  GateConditionSchema,
  GateConditionResultSchema,
  QualityGateConfigSchema,
  QualityGateResultSchema,
  QualityGateResultsSchema,
  createGlobalScope,
  createScopedWaiver,
  createWaiver,
  createKnownDebt,
  createGateCondition,
  waiverApplies,
  calculateDebtSummary,
  type Waiver,
  type WaiverScope,
  type KnownDebt,
  type DebtSeverity,
  type DebtCategory,
} from '../../lib/types/governance';

// =============================================================================
// Waiver Scope Tests
// =============================================================================

describe('WaiverScopeSchema', () => {
  it('should parse a global scope', () => {
    const scope = WaiverScopeSchema.parse({
      isGlobal: true,
    });

    expect(scope.isGlobal).toBe(true);
    expect(scope.routes).toEqual([]);
    expect(scope.breakpoints).toEqual([]);
  });

  it('should parse a scoped waiver with routes and breakpoints', () => {
    const scope = WaiverScopeSchema.parse({
      isGlobal: false,
      routes: ['/home', '/about'],
      breakpoints: ['mobile', 'tablet'],
      pageTypes: ['landing'],
      checkers: ['contrast-checker'],
    });

    expect(scope.isGlobal).toBe(false);
    expect(scope.routes).toEqual(['/home', '/about']);
    expect(scope.breakpoints).toEqual(['mobile', 'tablet']);
    expect(scope.pageTypes).toEqual(['landing']);
    expect(scope.checkers).toEqual(['contrast-checker']);
  });

  it('should apply defaults for optional arrays', () => {
    const scope = WaiverScopeSchema.parse({});

    expect(scope.isGlobal).toBe(false);
    expect(scope.routes).toEqual([]);
    expect(scope.breakpoints).toEqual([]);
    expect(scope.pageTypes).toEqual([]);
    expect(scope.checkers).toEqual([]);
  });
});

describe('createGlobalScope', () => {
  it('should create a global scope', () => {
    const scope = createGlobalScope();

    expect(scope.isGlobal).toBe(true);
    expect(scope.routes).toEqual([]);
    expect(scope.breakpoints).toEqual([]);
  });
});

describe('createScopedWaiver', () => {
  it('should create a scoped waiver with specified options', () => {
    const scope = createScopedWaiver({
      routes: ['/pricing'],
      breakpoints: ['desktop'],
    });

    expect(scope.isGlobal).toBe(false);
    expect(scope.routes).toEqual(['/pricing']);
    expect(scope.breakpoints).toEqual(['desktop']);
  });

  it('should default to empty arrays when options not provided', () => {
    const scope = createScopedWaiver({});

    expect(scope.isGlobal).toBe(false);
    expect(scope.routes).toEqual([]);
    expect(scope.breakpoints).toEqual([]);
  });
});

// =============================================================================
// Waiver Schema Tests
// =============================================================================

describe('WaiverStatusSchema', () => {
  it('should accept valid statuses', () => {
    expect(WaiverStatusSchema.parse('active')).toBe('active');
    expect(WaiverStatusSchema.parse('expired')).toBe('expired');
    expect(WaiverStatusSchema.parse('revoked')).toBe('revoked');
    expect(WaiverStatusSchema.parse('superseded')).toBe('superseded');
  });

  it('should reject invalid status', () => {
    expect(() => WaiverStatusSchema.parse('invalid')).toThrow();
  });
});

describe('WaiverSchema', () => {
  const validWaiver = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    stableId: 'issue-stable-id-123',
    reason: 'This is a valid reason for the waiver that is long enough',
    createdBy: 'developer@example.com',
    createdAt: '2025-01-01T00:00:00.000Z',
    status: 'active',
    scope: {
      isGlobal: true,
      routes: [],
      breakpoints: [],
      pageTypes: [],
      checkers: [],
    },
  };

  it('should parse a valid waiver', () => {
    const waiver = WaiverSchema.parse(validWaiver);

    expect(waiver.id).toBe(validWaiver.id);
    expect(waiver.stableId).toBe(validWaiver.stableId);
    expect(waiver.reason).toBe(validWaiver.reason);
    expect(waiver.status).toBe('active');
  });

  it('should reject reason that is too short', () => {
    expect(() =>
      WaiverSchema.parse({
        ...validWaiver,
        reason: 'Too short',
      })
    ).toThrow();
  });

  it('should accept optional fields', () => {
    const waiverWithOptionals = WaiverSchema.parse({
      ...validWaiver,
      expiresAt: '2025-12-31T23:59:59.000Z',
      ticketRef: 'JIRA-123',
      notes: 'Some notes about this waiver',
      lastReviewedAt: '2025-06-01T00:00:00.000Z',
      lastReviewedBy: 'reviewer@example.com',
    });

    expect(waiverWithOptionals.expiresAt).toBe('2025-12-31T23:59:59.000Z');
    expect(waiverWithOptionals.ticketRef).toBe('JIRA-123');
    expect(waiverWithOptionals.notes).toBe('Some notes about this waiver');
  });

  it('should apply default applicationCount', () => {
    const waiver = WaiverSchema.parse(validWaiver);
    expect(waiver.applicationCount).toBe(0);
  });
});

describe('createWaiver', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-15T10:00:00.000Z'));
  });

  it('should create a valid waiver with global scope', () => {
    const waiver = createWaiver(
      'stable-id-abc',
      'This is a valid reason for the waiver',
      'admin@example.com',
      createGlobalScope()
    );

    expect(waiver.stableId).toBe('stable-id-abc');
    expect(waiver.reason).toBe('This is a valid reason for the waiver');
    expect(waiver.createdBy).toBe('admin@example.com');
    expect(waiver.status).toBe('active');
    expect(waiver.scope.isGlobal).toBe(true);
    expect(waiver.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
  });

  it('should create a waiver with optional fields', () => {
    const waiver = createWaiver(
      'stable-id-def',
      'Another valid reason for the waiver',
      'admin@example.com',
      createScopedWaiver({ routes: ['/home'] }),
      {
        expiresAt: '2025-12-31T23:59:59.000Z',
        ticketRef: 'TICKET-456',
        notes: 'Extra notes',
      }
    );

    expect(waiver.expiresAt).toBe('2025-12-31T23:59:59.000Z');
    expect(waiver.ticketRef).toBe('TICKET-456');
    expect(waiver.notes).toBe('Extra notes');
  });

  afterEach(() => {
    vi.useRealTimers();
  });
});

// =============================================================================
// Waiver Application Tests
// =============================================================================

describe('waiverApplies', () => {
  const createTestWaiver = (
    scope: WaiverScope,
    status: 'active' | 'expired' | 'revoked' | 'superseded' = 'active',
    expiresAt?: string
  ): Waiver => ({
    id: '123e4567-e89b-12d3-a456-426614174000',
    stableId: 'test-stable-id',
    reason: 'Test reason that is long enough',
    createdBy: 'test@example.com',
    createdAt: '2025-01-01T00:00:00.000Z',
    status,
    scope,
    expiresAt,
    applicationCount: 0,
  });

  it('should return false for non-active waivers', () => {
    const waiver = createTestWaiver(createGlobalScope(), 'expired');
    expect(waiverApplies(waiver, {})).toBe(false);
  });

  it('should return false for revoked waivers', () => {
    const waiver = createTestWaiver(createGlobalScope(), 'revoked');
    expect(waiverApplies(waiver, {})).toBe(false);
  });

  it('should return false for expired waivers based on expiresAt', () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString(); // Yesterday
    const waiver = createTestWaiver(createGlobalScope(), 'active', pastDate);
    expect(waiverApplies(waiver, {})).toBe(false);
  });

  it('should return true for global waivers', () => {
    const waiver = createTestWaiver(createGlobalScope());
    expect(
      waiverApplies(waiver, {
        route: '/any-route',
        breakpoint: 'mobile',
      })
    ).toBe(true);
  });

  it('should return true when route matches scope', () => {
    const scope = createScopedWaiver({ routes: ['/home', '/about'] });
    const waiver = createTestWaiver(scope);

    expect(waiverApplies(waiver, { route: '/home' })).toBe(true);
    expect(waiverApplies(waiver, { route: '/home/page' })).toBe(true); // Partial match
    expect(waiverApplies(waiver, { route: '/pricing' })).toBe(false);
  });

  it('should return true when breakpoint matches scope', () => {
    const scope = createScopedWaiver({ breakpoints: ['mobile', 'tablet'] });
    const waiver = createTestWaiver(scope);

    expect(waiverApplies(waiver, { breakpoint: 'mobile' })).toBe(true);
    expect(waiverApplies(waiver, { breakpoint: 'tablet' })).toBe(true);
    expect(waiverApplies(waiver, { breakpoint: 'desktop' })).toBe(false);
  });

  it('should return true when both route and breakpoint match', () => {
    const scope = createScopedWaiver({
      routes: ['/home'],
      breakpoints: ['mobile'],
    });
    const waiver = createTestWaiver(scope);

    expect(
      waiverApplies(waiver, { route: '/home', breakpoint: 'mobile' })
    ).toBe(true);
    expect(
      waiverApplies(waiver, { route: '/home', breakpoint: 'desktop' })
    ).toBe(false);
    expect(
      waiverApplies(waiver, { route: '/about', breakpoint: 'mobile' })
    ).toBe(false);
  });

  it('should return true when checker matches scope', () => {
    const scope = createScopedWaiver({ checkers: ['axe-checker'] });
    const waiver = createTestWaiver(scope);

    expect(waiverApplies(waiver, { checker: 'axe-checker' })).toBe(true);
    expect(waiverApplies(waiver, { checker: 'contrast-checker' })).toBe(false);
  });

  it('should handle scopes with empty arrays as no filter', () => {
    const scope = createScopedWaiver({});
    const waiver = createTestWaiver(scope);

    // Empty scope = no filtering = applies to all
    expect(
      waiverApplies(waiver, { route: '/anything', breakpoint: 'any' })
    ).toBe(true);
  });
});

// =============================================================================
// Known Debt Tests
// =============================================================================

describe('DebtSeveritySchema', () => {
  it('should accept valid severities', () => {
    expect(DebtSeveritySchema.parse('critical')).toBe('critical');
    expect(DebtSeveritySchema.parse('high')).toBe('high');
    expect(DebtSeveritySchema.parse('medium')).toBe('medium');
    expect(DebtSeveritySchema.parse('low')).toBe('low');
    expect(DebtSeveritySchema.parse('info')).toBe('info');
  });
});

describe('DebtCategorySchema', () => {
  it('should accept valid categories', () => {
    expect(DebtCategorySchema.parse('accessibility')).toBe('accessibility');
    expect(DebtCategorySchema.parse('contrast')).toBe('contrast');
    expect(DebtCategorySchema.parse('touch-target')).toBe('touch-target');
    expect(DebtCategorySchema.parse('typography')).toBe('typography');
    expect(DebtCategorySchema.parse('visual-regression')).toBe(
      'visual-regression'
    );
  });
});

describe('DebtPrioritySchema', () => {
  it('should accept valid priorities', () => {
    expect(DebtPrioritySchema.parse('p0')).toBe('p0');
    expect(DebtPrioritySchema.parse('p1')).toBe('p1');
    expect(DebtPrioritySchema.parse('p2')).toBe('p2');
    expect(DebtPrioritySchema.parse('p3')).toBe('p3');
    expect(DebtPrioritySchema.parse('p4')).toBe('p4');
  });
});

describe('KnownDebtSchema', () => {
  const validDebt = {
    id: '123e4567-e89b-12d3-a456-426614174001',
    stableId: 'debt-stable-id-123',
    title: 'Missing alt text on hero image',
    severity: 'high',
    category: 'accessibility',
    identifiedAt: '2025-01-01T00:00:00.000Z',
  };

  it('should parse valid known debt', () => {
    const debt = KnownDebtSchema.parse(validDebt);

    expect(debt.id).toBe(validDebt.id);
    expect(debt.stableId).toBe(validDebt.stableId);
    expect(debt.title).toBe(validDebt.title);
    expect(debt.severity).toBe('high');
    expect(debt.category).toBe('accessibility');
  });

  it('should apply default priority', () => {
    const debt = KnownDebtSchema.parse(validDebt);
    expect(debt.priority).toBe('p3');
  });

  it('should apply default status', () => {
    const debt = KnownDebtSchema.parse(validDebt);
    expect(debt.status).toBe('open');
  });

  it('should accept optional fields', () => {
    const debtWithOptionals = KnownDebtSchema.parse({
      ...validDebt,
      description: 'Detailed description',
      priority: 'p1',
      affectedRoutes: ['/home'],
      affectedBreakpoints: ['mobile'],
      identifiedBy: 'auditor@example.com',
      targetFixDate: '2025-03-01T00:00:00.000Z',
      ticketRef: 'JIRA-789',
      estimatedEffort: '2h',
    });

    expect(debtWithOptionals.description).toBe('Detailed description');
    expect(debtWithOptionals.priority).toBe('p1');
    expect(debtWithOptionals.affectedRoutes).toEqual(['/home']);
    expect(debtWithOptionals.ticketRef).toBe('JIRA-789');
  });
});

describe('createKnownDebt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2025-01-15T10:00:00.000Z'));
  });

  it('should create valid known debt entry', () => {
    const debt = createKnownDebt(
      'stable-id-xyz',
      'Low contrast text',
      'high',
      'contrast'
    );

    expect(debt.stableId).toBe('stable-id-xyz');
    expect(debt.title).toBe('Low contrast text');
    expect(debt.severity).toBe('high');
    expect(debt.category).toBe('contrast');
    expect(debt.status).toBe('open');
    expect(debt.priority).toBe('p3');
  });

  it('should create known debt with options', () => {
    const debt = createKnownDebt(
      'stable-id-abc',
      'Small touch targets',
      'medium',
      'touch-target',
      {
        description: 'Buttons are too small on mobile',
        priority: 'p2',
        affectedRoutes: ['/checkout'],
        affectedBreakpoints: ['mobile'],
        identifiedBy: 'qa@example.com',
        ticketRef: 'DESIGN-123',
      }
    );

    expect(debt.description).toBe('Buttons are too small on mobile');
    expect(debt.priority).toBe('p2');
    expect(debt.affectedRoutes).toEqual(['/checkout']);
    expect(debt.ticketRef).toBe('DESIGN-123');
  });

  afterEach(() => {
    vi.useRealTimers();
  });
});

// =============================================================================
// Debt Summary Tests
// =============================================================================

describe('calculateDebtSummary', () => {
  const createDebt = (
    id: string,
    severity: DebtSeverity,
    category: DebtCategory,
    status: 'open' | 'in-progress' | 'fixed' | 'wont-fix' = 'open',
    targetFixDate?: string
  ): KnownDebt => ({
    id,
    stableId: `stable-${id}`,
    title: `Debt ${id}`,
    severity,
    category,
    priority: 'p3',
    affectedRoutes: [],
    affectedBreakpoints: [],
    identifiedAt: '2025-01-01T00:00:00.000Z',
    status,
    notes: [],
    detectionCount: 1,
    targetFixDate,
  });

  it('should calculate summary for empty entries', () => {
    const summary = calculateDebtSummary([]);

    expect(summary.total).toBe(0);
    expect(summary.overdueCount).toBe(0);
  });

  it('should count entries by severity', () => {
    const entries = [
      createDebt('1', 'critical', 'accessibility'),
      createDebt('2', 'critical', 'contrast'),
      createDebt('3', 'high', 'layout'),
      createDebt('4', 'low', 'typography'),
    ];

    const summary = calculateDebtSummary(entries);

    expect(summary.total).toBe(4);
    expect(summary.bySeverity.critical).toBe(2);
    expect(summary.bySeverity.high).toBe(1);
    expect(summary.bySeverity.low).toBe(1);
    expect(summary.bySeverity.medium).toBe(0);
  });

  it('should count entries by category', () => {
    const entries = [
      createDebt('1', 'high', 'accessibility'),
      createDebt('2', 'high', 'accessibility'),
      createDebt('3', 'medium', 'contrast'),
    ];

    const summary = calculateDebtSummary(entries);

    expect(summary.byCategory.accessibility).toBe(2);
    expect(summary.byCategory.contrast).toBe(1);
  });

  it('should exclude fixed and wont-fix entries from totals', () => {
    const entries = [
      createDebt('1', 'high', 'accessibility', 'open'),
      createDebt('2', 'high', 'contrast', 'fixed'),
      createDebt('3', 'medium', 'layout', 'wont-fix'),
      createDebt('4', 'low', 'typography', 'in-progress'),
    ];

    const summary = calculateDebtSummary(entries);

    expect(summary.total).toBe(2); // Only open and in-progress
  });

  it('should count overdue items', () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString();
    const futureDate = new Date(Date.now() + 86400000).toISOString();

    const entries = [
      createDebt('1', 'high', 'accessibility', 'open', pastDate),
      createDebt('2', 'high', 'contrast', 'open', futureDate),
      createDebt('3', 'medium', 'layout', 'open'), // No target date
    ];

    const summary = calculateDebtSummary(entries);

    expect(summary.overdueCount).toBe(1);
  });
});

// =============================================================================
// Quality Gate Tests
// =============================================================================

describe('GateConditionTypeSchema', () => {
  it('should accept valid condition types', () => {
    expect(GateConditionTypeSchema.parse('max-issues')).toBe('max-issues');
    expect(GateConditionTypeSchema.parse('no-regressions')).toBe(
      'no-regressions'
    );
    expect(GateConditionTypeSchema.parse('axe-must-pass')).toBe('axe-must-pass');
    expect(GateConditionTypeSchema.parse('wcag-level')).toBe('wcag-level');
  });
});

describe('GateConditionSchema', () => {
  it('should parse a max-issues condition', () => {
    const condition = GateConditionSchema.parse({
      type: 'max-issues',
      threshold: 10,
    });

    expect(condition.type).toBe('max-issues');
    expect(condition.threshold).toBe(10);
    expect(condition.includeWaived).toBe(false);
    expect(condition.includeKnownDebt).toBe(false);
  });

  it('should parse a max-severity condition', () => {
    const condition = GateConditionSchema.parse({
      type: 'max-severity',
      threshold: 0,
      severity: 'critical',
    });

    expect(condition.type).toBe('max-severity');
    expect(condition.severity).toBe('critical');
    expect(condition.threshold).toBe(0);
  });

  it('should accept string thresholds for wcag-level', () => {
    const condition = GateConditionSchema.parse({
      type: 'wcag-level',
      threshold: 'AA',
    });

    expect(condition.threshold).toBe('AA');
  });
});

describe('createGateCondition', () => {
  it('should create a max-issues condition', () => {
    const condition = createGateCondition('max-issues', 5);

    expect(condition.type).toBe('max-issues');
    expect(condition.threshold).toBe(5);
  });

  it('should create a condition with options', () => {
    const condition = createGateCondition('max-severity', 0, {
      severity: 'critical',
      includeWaived: true,
      description: 'No critical issues allowed',
    });

    expect(condition.severity).toBe('critical');
    expect(condition.includeWaived).toBe(true);
    expect(condition.description).toBe('No critical issues allowed');
  });
});

describe('QualityGateConfigSchema', () => {
  it('should parse a valid quality gate config', () => {
    const config = QualityGateConfigSchema.parse({
      name: 'Smoke Test Gate',
      modes: ['smoke'],
      conditions: [
        { type: 'max-severity', threshold: 0, severity: 'critical' },
        { type: 'axe-must-pass', threshold: 0 },
      ],
    });

    expect(config.name).toBe('Smoke Test Gate');
    expect(config.modes).toEqual(['smoke']);
    expect(config.conditions).toHaveLength(2);
    expect(config.requireAll).toBe(true);
    expect(config.allowBypass).toBe(false);
  });

  it('should accept multiple modes', () => {
    const config = QualityGateConfigSchema.parse({
      name: 'Review Gate',
      modes: ['review', 'audit'],
      conditions: [],
    });

    expect(config.modes).toEqual(['review', 'audit']);
  });
});

describe('QualityGateResultSchema', () => {
  it('should parse a passed gate result', () => {
    const result = QualityGateResultSchema.parse({
      gate: {
        name: 'Test Gate',
        modes: ['smoke'],
        conditions: [],
      },
      passed: true,
      conditionResults: [],
      summary: 'All conditions passed',
      evaluatedAt: '2025-01-15T10:00:00.000Z',
    });

    expect(result.passed).toBe(true);
    expect(result.bypassed).toBe(false);
    expect(result.summary).toBe('All conditions passed');
  });

  it('should parse a bypassed gate result', () => {
    const result = QualityGateResultSchema.parse({
      gate: {
        name: 'Test Gate',
        modes: ['audit'],
        conditions: [],
      },
      passed: false,
      bypassed: true,
      bypassedBy: 'admin@example.com',
      bypassReason: 'Emergency release',
      conditionResults: [],
      summary: 'Gate bypassed for emergency release',
      evaluatedAt: '2025-01-15T10:00:00.000Z',
    });

    expect(result.bypassed).toBe(true);
    expect(result.bypassedBy).toBe('admin@example.com');
    expect(result.bypassReason).toBe('Emergency release');
  });
});

describe('QualityGateResultsSchema', () => {
  it('should parse a full gate results set', () => {
    const results = QualityGateResultsSchema.parse({
      runId: '123e4567-e89b-12d3-a456-426614174002',
      mode: 'review',
      overallPassed: false,
      gates: [
        {
          gate: { name: 'Gate 1', modes: ['review'], conditions: [] },
          passed: true,
          conditionResults: [],
          summary: 'Passed',
          evaluatedAt: '2025-01-15T10:00:00.000Z',
        },
        {
          gate: { name: 'Gate 2', modes: ['review'], conditions: [] },
          passed: false,
          conditionResults: [],
          summary: 'Failed',
          evaluatedAt: '2025-01-15T10:00:00.000Z',
        },
      ],
      failureSummary: ['Gate 2 failed'],
      evaluatedAt: '2025-01-15T10:00:00.000Z',
    });

    expect(results.overallPassed).toBe(false);
    expect(results.gates).toHaveLength(2);
    expect(results.failureSummary).toEqual(['Gate 2 failed']);
  });
});

// =============================================================================
// Collection Tests
// =============================================================================

describe('WaiverCollectionSchema', () => {
  it('should parse a waiver collection', () => {
    const collection = WaiverCollectionSchema.parse({
      updatedAt: '2025-01-15T10:00:00.000Z',
      waivers: [],
    });

    expect(collection.version).toBe(1);
    expect(collection.waivers).toEqual([]);
  });
});

describe('KnownDebtCollectionSchema', () => {
  it('should parse a known debt collection', () => {
    const collection = KnownDebtCollectionSchema.parse({
      updatedAt: '2025-01-15T10:00:00.000Z',
      entries: [],
    });

    expect(collection.version).toBe(1);
    expect(collection.entries).toEqual([]);
  });
});
