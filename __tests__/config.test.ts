/**
 * DesignForge Configuration Tests
 */

import { describe, it, expect } from 'vitest';
// Import from barrel export to verify it works
import { DesignForgeConfigSchema } from '../lib/types';
import defaultConfig from '../config/designforge.config';

describe('DesignForge Configuration', () => {
  it('defaultConfig passes DesignForgeConfigSchema validation', () => {
    // This should not throw
    const parsed = DesignForgeConfigSchema.parse(defaultConfig);

    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.mode).toBe('smoke');
    expect(parsed.environment).toBe('local');
    expect(parsed.targets.local?.baseUrl).toBe('http://localhost:3000');
    expect(parsed.features.aiGatingEnabled).toBe(false);
    expect(parsed.features.codeAwarenessEnabled).toBe(false);
    expect(parsed.features.autoFixEnabled).toBe(false);
  });

  it('has correct budget configuration', () => {
    expect(defaultConfig.budgets.smoke.maxBudgetUsd).toBe(0);
    expect(defaultConfig.budgets.review.maxBudgetUsd).toBe(5);
    expect(defaultConfig.budgets.audit.maxBudgetUsd).toBe(20);
  });

  it('has thresholds for all page types', () => {
    const pageTypes = ['landing', 'product', 'listing', 'checkout', 'form', 'content', 'utility', 'other'] as const;

    for (const pageType of pageTypes) {
      expect(defaultConfig.thresholds[pageType]).toBeDefined();
      expect(typeof defaultConfig.thresholds[pageType].visualDiffThreshold).toBe('number');
    }
  });

  it('marks critical page types correctly', () => {
    expect(defaultConfig.thresholds.landing.isCritical).toBe(true);
    expect(defaultConfig.thresholds.product.isCritical).toBe(true);
    expect(defaultConfig.thresholds.checkout.isCritical).toBe(true);
    expect(defaultConfig.thresholds.listing.isCritical).toBe(false);
  });
});
