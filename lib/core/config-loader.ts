/**
 * DesignForge Configuration Loader
 *
 * Utilities for loading, validating, and resolving configuration.
 * Environment resolution is deterministic: explicit flag > env var > default.
 *
 * @module designforge/lib/core/config-loader
 */

import {
  DesignForgeConfigSchema,
  type DesignForgeConfig,
  type Environment,
  type RunMode,
  type Target,
  type BudgetConfig,
} from '../types/config';

/**
 * Options for loading configuration.
 */
export interface LoadConfigOptions {
  /** Explicit path to config file (overrides default) */
  configPath?: string;
  /** Explicit environment (overrides env var and default) */
  environment?: Environment;
  /** Explicit run mode (overrides env var and default) */
  mode?: RunMode;
}

/**
 * Environment variable names used by DesignForge.
 */
const ENV_VARS = {
  MODE: 'DESIGNFORGE_MODE',
  ENVIRONMENT: 'DESIGNFORGE_ENV',
  TARGET_LOCAL: 'DESIGNFORGE_TARGET_LOCAL',
  TARGET_STAGING: 'DESIGNFORGE_TARGET_STAGING',
  TARGET_PRODUCTION: 'DESIGNFORGE_TARGET_PRODUCTION',
} as const;

/**
 * Get the current environment.
 *
 * Resolution order:
 * 1. Explicit value (if provided)
 * 2. DESIGNFORGE_ENV environment variable
 * 3. Default to 'local'
 *
 * @param explicit - Optional explicit environment override
 * @returns The resolved environment
 */
export function getEnvironment(explicit?: Environment): Environment {
  if (explicit) {
    return explicit;
  }

  const envVar = process.env[ENV_VARS.ENVIRONMENT];
  if (envVar === 'local' || envVar === 'staging' || envVar === 'production') {
    return envVar;
  }

  return 'local';
}

/**
 * Get the current run mode.
 *
 * Resolution order:
 * 1. Explicit value (if provided)
 * 2. DESIGNFORGE_MODE environment variable
 * 3. Default to 'smoke'
 *
 * @param explicit - Optional explicit mode override
 * @returns The resolved run mode
 */
export function getRunMode(explicit?: RunMode): RunMode {
  if (explicit) {
    return explicit;
  }

  const envVar = process.env[ENV_VARS.MODE];
  if (envVar === 'smoke' || envVar === 'review' || envVar === 'audit') {
    return envVar;
  }

  return 'smoke';
}

/**
 * Load and validate configuration.
 *
 * @param options - Configuration loading options
 * @returns Validated configuration object
 * @throws {Error} If config file cannot be loaded or fails validation
 */
export async function loadConfig(
  options: LoadConfigOptions = {}
): Promise<DesignForgeConfig> {
  const { configPath, environment, mode } = options;

  // Import config from specified path or default
  let rawConfig: unknown;

  if (configPath) {
    // Dynamic import from explicit path
    const configModule = await import(/* @vite-ignore */ configPath);
    rawConfig = configModule.default || configModule;
  } else {
    // Import default config
    const configModule = await import('../../config/designforge.config');
    rawConfig = configModule.default || configModule;
  }

  // Parse and validate config
  const config = DesignForgeConfigSchema.parse(rawConfig);

  // Override environment and mode if explicitly provided
  return {
    ...config,
    environment: getEnvironment(environment ?? config.environment),
    mode: getRunMode(mode ?? config.mode),
  };
}

/**
 * Options for loadConfigSync.
 */
export interface LoadConfigSyncOptions {
  /** Explicit environment (overrides env var and default) */
  environment?: Environment;
  /** Explicit run mode (overrides env var and default) */
  mode?: RunMode;
  /** Raw config object for testing (bypasses file loading) */
  _rawConfig?: unknown;
}

/**
 * Synchronous version of loadConfig for cases where async is not possible.
 * Uses the default config only (no dynamic path loading).
 *
 * @param options - Configuration options (configPath is ignored)
 * @returns Validated configuration object
 */
export function loadConfigSync(
  options: LoadConfigSyncOptions = {}
): DesignForgeConfig {
  const { environment, mode, _rawConfig } = options;

  // Use injected config (for testing) or load from file
  let rawConfig: unknown;
  if (_rawConfig !== undefined) {
    rawConfig = _rawConfig;
  } else {
    // Import default config synchronously
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const configModule = require('../../config/designforge.config');
    rawConfig = configModule.default || configModule;
  }

  // Parse and validate config
  const config = DesignForgeConfigSchema.parse(rawConfig);

  // Override environment and mode if explicitly provided
  return {
    ...config,
    environment: getEnvironment(environment ?? config.environment),
    mode: getRunMode(mode ?? config.mode),
  };
}

/**
 * Get the target configuration for a specific environment.
 *
 * @param config - The DesignForge configuration
 * @param env - The environment to get target for (defaults to config.environment)
 * @returns Target configuration or undefined if not configured
 */
export function getTargetConfig(
  config: DesignForgeConfig,
  env?: Environment
): Target | undefined {
  const environment = env ?? config.environment;
  return config.targets[environment];
}

/**
 * Get the budget configuration for a specific run mode.
 *
 * @param config - The DesignForge configuration
 * @param mode - The run mode to get budget for (defaults to config.mode)
 * @returns Budget configuration
 */
export function getBudgetForMode(
  config: DesignForgeConfig,
  mode?: RunMode
): BudgetConfig {
  const runMode = mode ?? config.mode;
  return config.budgets[runMode];
}

/**
 * Get the target URL for the current or specified environment.
 *
 * @param config - The DesignForge configuration
 * @param env - The environment (defaults to config.environment)
 * @returns Base URL string or undefined if not configured
 */
export function getTargetUrl(
  config: DesignForgeConfig,
  env?: Environment
): string | undefined {
  const target = getTargetConfig(config, env);
  return target?.baseUrl;
}

/**
 * Check if the current configuration has a valid target for the environment.
 *
 * @param config - The DesignForge configuration
 * @param env - The environment to check (defaults to config.environment)
 * @returns True if a target is configured
 */
export function hasValidTarget(
  config: DesignForgeConfig,
  env?: Environment
): boolean {
  const target = getTargetConfig(config, env);
  return target !== undefined && !!target.baseUrl;
}
