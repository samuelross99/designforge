/**
 * DesignForge Config Loader Tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getEnvironment,
  getRunMode,
  loadConfigSync,
  getTargetConfig,
  getBudgetForMode,
  getTargetUrl,
  hasValidTarget,
} from '../lib/core/config-loader';

/**
 * Test config fixture for injection via _rawConfig parameter.
 * This bypasses require() which doesn't work with vi.mock().
 */
const TEST_CONFIG = {
  schemaVersion: 1,
  mode: 'smoke',
  environment: 'local',
  breakpoints: {
    mobile: 375,
    tablet: 768,
    desktop: 1280,
    wide: 1920,
  },
  targets: {
    local: {
      baseUrl: 'http://localhost:3000',
      waitForNetworkIdle: true,
    },
    staging: {
      baseUrl: 'https://staging.example.com',
      waitForNetworkIdle: true,
    },
    production: undefined,
  },
  pages: [],
  budgets: {
    smoke: { maxPages: 5, maxBreakpoints: 1, maxDurationMs: 60000, maxBudgetUsd: 0 },
    audit: { maxPages: 50, maxBreakpoints: 3, maxDurationMs: 300000, maxBudgetUsd: 20 },
    review: { maxPages: 10, maxBreakpoints: 4, maxDurationMs: 120000, maxBudgetUsd: 5 },
  },
  capture: { screenshots: true, html: true, accessibility: true },
  diff: { threshold: 0.01, antiAliasing: true },
  governance: { waivers: true, debts: true },
  output: { dir: 'designforge/qa', format: 'json' },
};

describe('Config Loader', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('getEnvironment', () => {
    it('returns explicit value when provided', () => {
      expect(getEnvironment('staging')).toBe('staging');
      expect(getEnvironment('production')).toBe('production');
    });

    it('reads from DESIGNFORGE_ENV when no explicit value', () => {
      process.env.DESIGNFORGE_ENV = 'staging';
      expect(getEnvironment()).toBe('staging');
    });

    it('defaults to local when no explicit value or env var', () => {
      delete process.env.DESIGNFORGE_ENV;
      expect(getEnvironment()).toBe('local');
    });

    it('explicit value overrides env var', () => {
      process.env.DESIGNFORGE_ENV = 'staging';
      expect(getEnvironment('production')).toBe('production');
    });
  });

  describe('getRunMode', () => {
    it('returns explicit value when provided', () => {
      expect(getRunMode('audit')).toBe('audit');
      expect(getRunMode('review')).toBe('review');
    });

    it('reads from DESIGNFORGE_MODE when no explicit value', () => {
      process.env.DESIGNFORGE_MODE = 'review';
      expect(getRunMode()).toBe('review');
    });

    it('defaults to smoke when no explicit value or env var', () => {
      delete process.env.DESIGNFORGE_MODE;
      expect(getRunMode()).toBe('smoke');
    });
  });

  describe('loadConfigSync', () => {
    it('loads and validates default config', () => {
      const config = loadConfigSync({ _rawConfig: TEST_CONFIG });

      expect(config.schemaVersion).toBe(1);
      expect(config.targets.local).toBeDefined();
      expect(config.targets.local?.baseUrl).toBe('http://localhost:3000');
    });

    it('can override environment', () => {
      const config = loadConfigSync({ environment: 'staging', _rawConfig: TEST_CONFIG });
      expect(config.environment).toBe('staging');
    });

    it('can override mode', () => {
      const config = loadConfigSync({ mode: 'audit', _rawConfig: TEST_CONFIG });
      expect(config.mode).toBe('audit');
    });
  });

  describe('getTargetConfig', () => {
    it('returns target for specified environment', () => {
      const config = loadConfigSync({ _rawConfig: TEST_CONFIG });
      const target = getTargetConfig(config, 'local');

      expect(target).toBeDefined();
      expect(target?.baseUrl).toBe('http://localhost:3000');
    });

    it('returns undefined for unconfigured environment', () => {
      // Create config without staging target
      const configWithoutStaging = {
        ...TEST_CONFIG,
        targets: {
          ...TEST_CONFIG.targets,
          staging: undefined,
        },
      };
      const config = loadConfigSync({ _rawConfig: configWithoutStaging });
      const target = getTargetConfig(config, 'staging');

      expect(target).toBeUndefined();
    });

    it('uses config.environment when env not specified', () => {
      const config = loadConfigSync({ environment: 'local', _rawConfig: TEST_CONFIG });
      const target = getTargetConfig(config);

      expect(target?.baseUrl).toBe('http://localhost:3000');
    });
  });

  describe('getBudgetForMode', () => {
    it('returns budget for specified mode', () => {
      const config = loadConfigSync({ _rawConfig: TEST_CONFIG });

      expect(getBudgetForMode(config, 'smoke').maxBudgetUsd).toBe(0);
      expect(getBudgetForMode(config, 'review').maxBudgetUsd).toBe(5);
      expect(getBudgetForMode(config, 'audit').maxBudgetUsd).toBe(20);
    });

    it('uses config.mode when mode not specified', () => {
      const config = loadConfigSync({ mode: 'review', _rawConfig: TEST_CONFIG });
      expect(getBudgetForMode(config).maxBudgetUsd).toBe(5);
    });
  });

  describe('getTargetUrl', () => {
    it('returns base URL for configured environment', () => {
      const config = loadConfigSync({ _rawConfig: TEST_CONFIG });
      expect(getTargetUrl(config, 'local')).toBe('http://localhost:3000');
    });

    it('returns undefined for unconfigured environment', () => {
      // Create config without production target
      const configWithoutProduction = {
        ...TEST_CONFIG,
        targets: {
          ...TEST_CONFIG.targets,
          production: undefined,
        },
      };
      const config = loadConfigSync({ _rawConfig: configWithoutProduction });
      expect(getTargetUrl(config, 'production')).toBeUndefined();
    });
  });

  describe('hasValidTarget', () => {
    it('returns true for configured environment', () => {
      const config = loadConfigSync({ _rawConfig: TEST_CONFIG });
      expect(hasValidTarget(config, 'local')).toBe(true);
    });

    it('returns false for unconfigured environment', () => {
      // Create config without production target
      const configWithoutProduction = {
        ...TEST_CONFIG,
        targets: {
          ...TEST_CONFIG.targets,
          production: undefined,
        },
      };
      const config = loadConfigSync({ _rawConfig: configWithoutProduction });
      expect(hasValidTarget(config, 'production')).toBe(false);
    });
  });
});
