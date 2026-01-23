/**
 * DesignForge Default Configuration
 *
 * This file contains the default configuration for DesignForge.
 * Override values by creating a local.config.ts in this directory.
 *
 * @module designforge/config/designforge.config
 */

import {
  DesignForgeConfigSchema,
  type DesignForgeConfig,
} from '../lib/types/config';

/**
 * Default DesignForge configuration.
 *
 * Environment variables are resolved at runtime:
 * - DESIGNFORGE_TARGET_STAGING: Staging environment URL
 * - DESIGNFORGE_TARGET_PRODUCTION: Production environment URL
 */
const defaultConfig: DesignForgeConfig = DesignForgeConfigSchema.parse({
  // Schema version for forward compatibility
  schemaVersion: 1,

  // Default run mode (smoke = fast, deterministic, no AI)
  mode: 'smoke',

  // Default environment (local for development)
  environment: 'local',

  // Breakpoint dimensions (width in pixels)
  breakpoints: {
    mobile: 375,
    tablet: 768,
    desktop: 1280,
    wide: 1920,
  },

  // Target URLs by environment
  targets: {
    local: {
      baseUrl: process.env.DESIGNFORGE_TARGET_LOCAL || 'http://localhost:3000',
      waitForNetworkIdle: true,
    },
    staging: process.env.DESIGNFORGE_TARGET_STAGING
      ? {
          baseUrl: process.env.DESIGNFORGE_TARGET_STAGING,
          waitForNetworkIdle: true,
        }
      : undefined,
    production: process.env.DESIGNFORGE_TARGET_PRODUCTION
      ? {
          baseUrl: process.env.DESIGNFORGE_TARGET_PRODUCTION,
          waitForNetworkIdle: true,
        }
      : undefined,
  },

  // Pages to capture (empty by default - will be populated per project)
  pages: [],

  // Budget configuration per run mode
  budgets: {
    // Smoke mode: No AI, no budget needed
    smoke: {
      maxBudgetUsd: 0,
      warnAtPercentage: 80,
    },
    // Review mode: AI gating for diff analysis
    review: {
      maxBudgetUsd: 5,
      warnAtPercentage: 80,
    },
    // Audit mode: Comprehensive analysis
    audit: {
      maxBudgetUsd: 20,
      warnAtPercentage: 80,
    },
  },

  // Default thresholds by page type
  thresholds: {
    // Landing pages: High-traffic, conversion-critical
    landing: {
      visualDiffThreshold: 0.005, // 0.5% diff tolerance
      isCritical: true,
      maxConsoleErrors: 0,
      minLighthousePerformance: 90,
      minLighthouseAccessibility: 95,
    },
    // Product pages: Important for conversion
    product: {
      visualDiffThreshold: 0.01, // 1% diff tolerance
      isCritical: true,
      maxConsoleErrors: 0,
      minLighthousePerformance: 85,
      minLighthouseAccessibility: 95,
    },
    // Listing/catalog pages: Moderate tolerance
    listing: {
      visualDiffThreshold: 0.02, // 2% diff tolerance
      isCritical: false,
      maxConsoleErrors: 0,
      minLighthousePerformance: 80,
      minLighthouseAccessibility: 90,
    },
    // Checkout: Zero tolerance for visual changes
    checkout: {
      visualDiffThreshold: 0.005, // 0.5% diff tolerance
      isCritical: true,
      maxConsoleErrors: 0,
      minLighthousePerformance: 90,
      minLighthouseAccessibility: 100,
    },
    // Form pages: Important for UX
    form: {
      visualDiffThreshold: 0.01, // 1% diff tolerance
      isCritical: false,
      maxConsoleErrors: 0,
      minLighthousePerformance: 85,
      minLighthouseAccessibility: 95,
    },
    // Content pages: Moderate tolerance
    content: {
      visualDiffThreshold: 0.02, // 2% diff tolerance
      isCritical: false,
      maxConsoleErrors: 0,
      minLighthousePerformance: 80,
      minLighthouseAccessibility: 90,
    },
    // Utility pages: Higher tolerance
    utility: {
      visualDiffThreshold: 0.05, // 5% diff tolerance
      isCritical: false,
      maxConsoleErrors: 0,
    },
    // Other pages: Default tolerance
    other: {
      visualDiffThreshold: 0.02, // 2% diff tolerance
      isCritical: false,
      maxConsoleErrors: 0,
    },
  },

  // CI behavior configuration
  ci: {
    failOnCritical: true,
    failOnHigh: false,
    failOnRegression: true,
    postPrComment: true,
    uploadArtifacts: true,
  },

  // Feature flags (all disabled by default for safety)
  features: {
    // AI gating for intelligent diff analysis
    aiGatingEnabled: false,
    // Code awareness for source correlation
    codeAwarenessEnabled: false,
    // Auto-fix suggestions
    autoFixEnabled: false,
    // Lighthouse performance audits
    lighthouseEnabled: false,
  },

  // Checkers configuration (deterministic checkers enabled by default)
  checkers: {
    axe: true,
    contrast: true,
    touchTarget: true,
    heading: true,
    seo: true,
    console: true,
  },

  // Artifact directories
  baselineDir: 'artifacts/baseline',
  outputDir: 'qa',
});

export default defaultConfig;
