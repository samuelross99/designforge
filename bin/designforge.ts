#!/usr/bin/env node
/**
 * DesignForge CLI - Main Entry Point
 *
 * Unified CLI for all DesignForge commands.
 *
 * Usage:
 *   designforge <command> [options]
 *
 * Commands:
 *   review          Run design review on target pages
 *   baseline        Capture or manage baselines
 *   promote         Promote baseline to new version
 *   validate-skills Validate skill configurations
 *   help            Show this help message
 *
 * @module designforge/bin/designforge
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

// Load environment variables from .env.local in current working directory
const envPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

// Also try .env if .env.local doesn't exist
const envFallback = path.resolve(process.cwd(), '.env');
if (!fs.existsSync(envPath) && fs.existsSync(envFallback)) {
  dotenv.config({ path: envFallback });
}

const VERSION = '1.0.0';

const HELP_TEXT = `
DesignForge v${VERSION}
AI-powered design review, QA, and asset generation platform

Usage:
  designforge <command> [options]

Commands:
  review              Run design review on target pages
  baseline [action]   Manage baselines (capture, diff, list)
  promote             Promote baseline to new version
  validate-skills     Validate skill configurations
  init                Initialize DesignForge in current directory
  help                Show this help message
  version             Show version

Environment Variables:
  DESIGNFORGE_MODE              Run mode: smoke, review, audit (default: smoke)
  DESIGNFORGE_ENV               Environment: local, staging, production (default: local)
  DESIGNFORGE_TARGET_LOCAL      Local target URL (default: http://localhost:3000)
  DESIGNFORGE_TARGET_STAGING    Staging target URL
  DESIGNFORGE_TARGET_PRODUCTION Production target URL
  GEMINI_API_KEY                Gemini API key for asset generation

Examples:
  designforge review                    # Run smoke review on local
  designforge review --mode=audit       # Run full audit
  designforge baseline capture          # Capture new baseline
  designforge baseline diff             # Compare against baseline
  designforge init                      # Initialize config file

For more information, see: https://github.com/your-repo/designforge
`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0]?.toLowerCase();

  if (!command || command === 'help' || command === '--help' || command === '-h') {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  if (command === 'version' || command === '--version' || command === '-v') {
    console.log(`DesignForge v${VERSION}`);
    process.exit(0);
  }

  // Parse remaining args for the subcommand
  const subArgs = args.slice(1);

  try {
    switch (command) {
      case 'review': {
        const { main: reviewMain } = await import('../lib/commands/design-review.js');
        await reviewMain();
        break;
      }

      case 'baseline': {
        const { main: baselineMain } = await import('../lib/commands/design-baseline.js');
        await baselineMain();
        break;
      }

      case 'promote': {
        const { main: promoteMain } = await import('../lib/commands/design-promote.js');
        await promoteMain();
        break;
      }

      case 'validate-skills': {
        const { main: validateMain } = await import('../lib/commands/design-validate-skills.js');
        await validateMain();
        break;
      }

      case 'init': {
        await initializeConfig();
        break;
      }

      default:
        console.error(`Unknown command: ${command}`);
        console.log('\nRun "designforge help" for usage information.');
        process.exit(1);
    }
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

/**
 * Initialize DesignForge configuration in the current directory.
 */
async function initializeConfig(): Promise<void> {
  const configPath = path.resolve(process.cwd(), 'designforge.config.ts');
  const envExamplePath = path.resolve(process.cwd(), '.env.example');

  if (fs.existsSync(configPath)) {
    console.log('designforge.config.ts already exists. Skipping...');
  } else {
    const configTemplate = `/**
 * DesignForge Configuration
 *
 * Customize this file for your project.
 */

import type { DesignForgeConfig } from 'designforge';

const config: Partial<DesignForgeConfig> = {
  // Run mode: 'smoke' (fast), 'review' (AI-gated), 'audit' (comprehensive)
  mode: 'smoke',

  // Environment: 'local', 'staging', 'production'
  environment: 'local',

  // Target URLs
  targets: {
    local: {
      baseUrl: process.env.DESIGNFORGE_TARGET_LOCAL || 'http://localhost:3000',
      waitForNetworkIdle: true,
    },
    staging: process.env.DESIGNFORGE_TARGET_STAGING
      ? { baseUrl: process.env.DESIGNFORGE_TARGET_STAGING, waitForNetworkIdle: true }
      : undefined,
    production: process.env.DESIGNFORGE_TARGET_PRODUCTION
      ? { baseUrl: process.env.DESIGNFORGE_TARGET_PRODUCTION, waitForNetworkIdle: true }
      : undefined,
  },

  // Pages to review (add your routes here)
  pages: [
    { path: '/', type: 'landing', name: 'Home' },
    // { path: '/about', type: 'content', name: 'About' },
    // { path: '/contact', type: 'form', name: 'Contact' },
  ],

  // Breakpoints to test
  breakpoints: {
    mobile: 375,
    tablet: 768,
    desktop: 1280,
    wide: 1920,
  },

  // Enable/disable checkers
  checkers: {
    axe: true,        // Accessibility (axe-core)
    contrast: true,   // Color contrast
    touchTarget: true, // Touch target sizes
    heading: true,    // Heading hierarchy
    seo: true,        // SEO meta tags
    console: true,    // Console errors
  },

  // Feature flags
  features: {
    aiGatingEnabled: false,      // AI-powered diff analysis
    codeAwarenessEnabled: false, // Source code correlation
    autoFixEnabled: false,       // Auto-fix suggestions
    lighthouseEnabled: false,    // Lighthouse audits
  },

  // Output directories
  baselineDir: 'artifacts/baseline',
  outputDir: 'qa',
};

export default config;
`;

    fs.writeFileSync(configPath, configTemplate, 'utf-8');
    console.log('Created: designforge.config.ts');
  }

  // Create .env.example if it doesn't exist
  if (!fs.existsSync(envExamplePath)) {
    const envTemplate = `# DesignForge Environment Variables

# Run mode: smoke, review, audit
DESIGNFORGE_MODE=smoke

# Environment: local, staging, production
DESIGNFORGE_ENV=local

# Target URLs
DESIGNFORGE_TARGET_LOCAL=http://localhost:3000
# DESIGNFORGE_TARGET_STAGING=https://staging.example.com
# DESIGNFORGE_TARGET_PRODUCTION=https://example.com

# Gemini API Key (for asset generation)
# GEMINI_API_KEY=your-api-key-here
`;

    fs.writeFileSync(envExamplePath, envTemplate, 'utf-8');
    console.log('Created: .env.example');
  }

  console.log('\nDesignForge initialized successfully!');
  console.log('\nNext steps:');
  console.log('  1. Copy .env.example to .env.local and configure');
  console.log('  2. Edit designforge.config.ts to add your pages');
  console.log('  3. Run: designforge review');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
