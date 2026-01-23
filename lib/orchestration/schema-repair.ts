/**
 * DesignForge Schema Repair
 *
 * Validates Claude output against Zod schemas and implements
 * a repair loop for malformed JSON with retry support.
 *
 * @module designforge/lib/orchestration/schema-repair
 */

import { z, ZodError, ZodSchema } from 'zod';
import * as fs from 'fs';
import * as path from 'path';
import {
  SchemaRepairResult,
  RepairAction,
  RepairTypeSchema,
} from '../types/orchestration';

// =============================================================================
// Types
// =============================================================================

/**
 * Configuration for schema repair.
 */
export interface SchemaRepairConfig {
  /** Maximum repair attempts (default: 3) */
  maxAttempts?: number;
  /** Directory to persist failed outputs (default: ./artifacts/schema-failures) */
  artifactsDir?: string;
  /** Whether to persist failures (default: true) */
  persistFailures?: boolean;
  /** Schema name for identification */
  schemaName?: string;
}

/**
 * Result of a single validation attempt.
 */
export interface ValidationAttempt {
  /** Attempt number (1-indexed) */
  attempt: number;
  /** Input data that was validated */
  input: unknown;
  /** Whether validation succeeded */
  success: boolean;
  /** Parsed data if successful */
  data?: unknown;
  /** Validation errors if failed */
  errors?: z.ZodIssue[];
  /** Timestamp of attempt */
  timestamp: string;
}

/**
 * Repair context passed to repair function.
 */
export interface RepairContext {
  /** Original raw input */
  rawInput: string;
  /** Parsed JSON (if parsing succeeded) */
  parsedInput: unknown;
  /** Validation errors from Zod */
  errors: z.ZodIssue[];
  /** Current attempt number */
  attempt: number;
  /** Maximum attempts */
  maxAttempts: number;
}

/**
 * Function signature for custom repair logic.
 */
export type RepairFunction = (
  context: RepairContext
) => Promise<unknown> | unknown;

/**
 * Default configuration.
 */
const DEFAULT_CONFIG: Required<SchemaRepairConfig> = {
  maxAttempts: 3,
  artifactsDir: './artifacts/schema-failures',
  persistFailures: true,
  schemaName: 'unknown',
};

// =============================================================================
// Schema Repairer Class
// =============================================================================

/**
 * Schema validation and repair handler.
 */
export class SchemaRepairer<T extends ZodSchema> {
  private schema: T;
  private config: Required<SchemaRepairConfig>;
  private attempts: ValidationAttempt[] = [];

  constructor(schema: T, config?: SchemaRepairConfig) {
    this.schema = schema;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Validate input against the schema.
   */
  validate(input: unknown) {
    return this.schema.safeParse(input);
  }

  /**
   * Validate and attempt repair if needed.
   */
  async validateWithRepair(
    rawInput: string,
    repairFn?: RepairFunction
  ): Promise<SchemaRepairResult> {
    this.attempts = [];
    let currentInput = rawInput;
    let parsedInput: unknown;
    const repairs: RepairAction[] = [];

    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt++) {
      // Try to parse JSON
      try {
        parsedInput = JSON.parse(currentInput);
      } catch (jsonError) {
        // JSON parsing failed
        const attemptRecord: ValidationAttempt = {
          attempt,
          input: currentInput,
          success: false,
          errors: [
            {
              code: 'custom',
              path: [],
              message: `Invalid JSON: ${(jsonError as Error).message}`,
            },
          ],
          timestamp: new Date().toISOString(),
        };
        this.attempts.push(attemptRecord);

        // Try to repair JSON syntax
        const repairedJson = this.tryRepairJson(currentInput);
        if (repairedJson !== null) {
          repairs.push({
            type: 'sanitization',
            path: '$',
            originalValue: currentInput.substring(0, 100),
            repairedValue: repairedJson.substring(0, 100),
            description: 'Repaired malformed JSON syntax',
          });
          currentInput = repairedJson;
          continue;
        }

        // Cannot repair JSON
        if (this.config.persistFailures) {
          await this.persistFailure(rawInput, this.attempts);
        }

        return this.createFailureResult(rawInput, [
          { path: '$', message: `Invalid JSON: ${(jsonError as Error).message}` },
        ]);
      }

      // Validate against schema
      const result = this.validate(parsedInput);

      if (result.success) {
        // Success!
        const attemptRecord: ValidationAttempt = {
          attempt,
          input: parsedInput,
          success: true,
          data: result.data,
          timestamp: new Date().toISOString(),
        };
        this.attempts.push(attemptRecord);

        return {
          success: true,
          wasRepaired: repairs.length > 0,
          originalData: rawInput,
          repairedData: result.data,
          repairs,
          errors: [],
          attemptCount: attempt,
          maxAttempts: this.config.maxAttempts,
          schemaName: this.config.schemaName,
          timestamp: new Date().toISOString(),
        };
      }

      // Validation failed
      const attemptRecord: ValidationAttempt = {
        attempt,
        input: parsedInput,
        success: false,
        errors: result.error.issues,
        timestamp: new Date().toISOString(),
      };
      this.attempts.push(attemptRecord);

      // Try to repair if we have more attempts
      if (attempt < this.config.maxAttempts) {
        const context: RepairContext = {
          rawInput: currentInput,
          parsedInput,
          errors: result.error.issues,
          attempt,
          maxAttempts: this.config.maxAttempts,
        };

        // Use custom repair function or default repair
        const repaired = repairFn
          ? await repairFn(context)
          : this.defaultRepair(context);

        if (repaired !== null && repaired !== undefined) {
          const repairAction = this.identifyRepairs(parsedInput, repaired, result.error);
          repairs.push(...repairAction);
          currentInput = JSON.stringify(repaired);
          parsedInput = repaired;
        }
      }
    }

    // All attempts failed
    if (this.config.persistFailures) {
      await this.persistFailure(rawInput, this.attempts);
    }

    const lastErrors = this.attempts[this.attempts.length - 1]?.errors ?? [];
    return this.createFailureResult(
      rawInput,
      lastErrors.map((e) => ({
        path: e.path.join('.') || '$',
        message: e.message,
        code: e.code,
      }))
    );
  }

  /**
   * Get validation attempts history.
   */
  getAttempts(): ValidationAttempt[] {
    return [...this.attempts];
  }

  /**
   * Generate a repair prompt for Claude.
   */
  generateRepairPrompt(errors: z.ZodIssue[]): string {
    const errorDetails = errors
      .map((e) => `- Path "${e.path.join('.')}": ${e.message}`)
      .join('\n');

    return `The JSON output failed schema validation with the following errors:

${errorDetails}

Please provide ONLY the corrected JSON output with no additional explanation or text.
The response must be valid JSON that conforms to the schema.`;
  }

  /**
   * Try to repair common JSON syntax errors.
   */
  private tryRepairJson(input: string): string | null {
    let repaired = input.trim();

    // Remove markdown code fences
    if (repaired.startsWith('```json')) {
      repaired = repaired.slice(7);
    } else if (repaired.startsWith('```')) {
      repaired = repaired.slice(3);
    }
    if (repaired.endsWith('```')) {
      repaired = repaired.slice(0, -3);
    }
    repaired = repaired.trim();

    // Try to extract JSON from text
    const jsonMatch = repaired.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        JSON.parse(jsonMatch[0]);
        return jsonMatch[0];
      } catch {
        // Continue with other repairs
        repaired = jsonMatch[0];
      }
    }

    // Fix trailing commas
    repaired = repaired.replace(/,(\s*[}\]])/g, '$1');

    // Fix missing quotes on keys
    repaired = repaired.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3');

    // Fix single quotes to double quotes
    repaired = repaired.replace(/'/g, '"');

    // Try parsing the repaired string
    try {
      JSON.parse(repaired);
      return repaired;
    } catch {
      return null;
    }
  }

  /**
   * Default repair logic for common issues.
   */
  private defaultRepair(context: RepairContext): unknown {
    if (typeof context.parsedInput !== 'object' || context.parsedInput === null) {
      return null;
    }

    const repaired = JSON.parse(JSON.stringify(context.parsedInput));

    for (const error of context.errors) {
      // Convert path to string/number array (filter out symbols)
      const path = this.toPathArray(error.path);

      if (error.code === 'invalid_type') {
        // Try type coercion
        const value = this.getValueAtPath(repaired, path);
        const coerced = this.coerceType(value, error.expected as string);
        if (coerced !== undefined) {
          this.setValueAtPath(repaired, path, coerced);
        }
      } else if (error.code === 'too_small' || error.code === 'too_big') {
        // Truncate or pad strings/arrays
        const value = this.getValueAtPath(repaired, path);
        if (typeof value === 'string' && error.code === 'too_big') {
          // Extract maximum from Zod error - use type guard for safety
          const errorWithMax = error as { maximum?: number | bigint };
          const max =
            typeof errorWithMax.maximum === 'number'
              ? errorWithMax.maximum
              : typeof errorWithMax.maximum === 'bigint'
                ? Number(errorWithMax.maximum)
                : 255;
          this.setValueAtPath(repaired, path, value.substring(0, max));
        }
      }
    }

    return repaired;
  }

  /**
   * Identify what repairs were made.
   */
  private identifyRepairs(
    original: unknown,
    repaired: unknown,
    error: ZodError
  ): RepairAction[] {
    const actions: RepairAction[] = [];

    for (const issue of error.issues) {
      const pathArray = this.toPathArray(issue.path);
      const pathStr = '$.' + pathArray.join('.');
      const originalValue = this.getValueAtPath(original, pathArray);
      const repairedValue = this.getValueAtPath(repaired, pathArray);

      if (originalValue !== repairedValue) {
        let type: RepairAction['type'] = 'custom';

        if (issue.code === 'invalid_type') {
          type = 'type-coercion';
        } else if (issue.code === 'too_small' || issue.code === 'too_big') {
          type = 'truncation';
        }

        actions.push({
          type,
          path: pathStr,
          originalValue,
          repairedValue,
          description: issue.message,
        });
      }
    }

    return actions;
  }

  /**
   * Convert a PropertyKey array to string/number array.
   */
  private toPathArray(path: PropertyKey[]): (string | number)[] {
    return path.filter(
      (p): p is string | number => typeof p === 'string' || typeof p === 'number'
    );
  }

  /**
   * Get value at a path in an object.
   */
  private getValueAtPath(obj: unknown, path: (string | number)[]): unknown {
    let current: unknown = obj;
    for (const key of path) {
      if (current === null || current === undefined) {
        return undefined;
      }
      current = (current as Record<string, unknown>)[key];
    }
    return current;
  }

  /**
   * Set value at a path in an object.
   */
  private setValueAtPath(
    obj: unknown,
    path: (string | number)[],
    value: unknown
  ): void {
    if (path.length === 0) return;

    let current = obj as Record<string, unknown>;
    for (let i = 0; i < path.length - 1; i++) {
      const key = path[i];
      if (current[key] === undefined) {
        current[key] = typeof path[i + 1] === 'number' ? [] : {};
      }
      current = current[key] as Record<string, unknown>;
    }
    current[path[path.length - 1]] = value;
  }

  /**
   * Try to coerce a value to the expected type.
   */
  private coerceType(value: unknown, expected: string): unknown {
    switch (expected) {
      case 'string':
        if (value === null || value === undefined) return '';
        return String(value);
      case 'number':
        const num = Number(value);
        return isNaN(num) ? undefined : num;
      case 'boolean':
        if (value === 'true' || value === 1) return true;
        if (value === 'false' || value === 0) return false;
        return undefined;
      case 'array':
        if (Array.isArray(value)) return value;
        if (value === null || value === undefined) return [];
        return [value];
      case 'object':
        if (typeof value === 'object' && value !== null) return value;
        return undefined;
      default:
        return undefined;
    }
  }

  /**
   * Create a failure result.
   */
  private createFailureResult(
    originalData: unknown,
    errors: Array<{ path: string; message: string; code?: string }>
  ): SchemaRepairResult {
    return {
      success: false,
      wasRepaired: false,
      originalData,
      errors,
      repairs: [],
      attemptCount: this.attempts.length,
      maxAttempts: this.config.maxAttempts,
      schemaName: this.config.schemaName,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Persist failure to artifacts directory.
   */
  private async persistFailure(
    input: string,
    attempts: ValidationAttempt[]
  ): Promise<string> {
    try {
      await fs.promises.mkdir(this.config.artifactsDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${this.config.schemaName}-${timestamp}.json`;
      const filepath = path.join(this.config.artifactsDir, filename);

      const artifact = {
        schemaName: this.config.schemaName,
        rawInput: input,
        attempts,
        timestamp: new Date().toISOString(),
      };

      await fs.promises.writeFile(filepath, JSON.stringify(artifact, null, 2));
      return filepath;
    } catch (persistError) {
      // Log but don't throw - artifact persistence is non-critical
      console.debug(
        '[SchemaRepairer] Failed to persist failure artifact:',
        persistError instanceof Error ? persistError.message : String(persistError)
      );
      return '';
    }
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a schema repairer.
 */
export function createSchemaRepairer<T extends ZodSchema>(
  schema: T,
  config?: SchemaRepairConfig
): SchemaRepairer<T> {
  return new SchemaRepairer(schema, config);
}

/**
 * Validate and repair in one call.
 */
export async function validateAndRepair<T extends ZodSchema>(
  schema: T,
  input: string,
  config?: SchemaRepairConfig,
  repairFn?: RepairFunction
): Promise<SchemaRepairResult> {
  const repairer = new SchemaRepairer(schema, config);
  return repairer.validateWithRepair(input, repairFn);
}

/**
 * Generate a repair prompt from validation errors.
 */
export function generateRepairPrompt(errors: z.ZodIssue[]): string {
  const errorDetails = errors
    .map((e) => `- Path "${e.path.join('.')}": ${e.message}`)
    .join('\n');

  return `The JSON output failed schema validation with the following errors:

${errorDetails}

Please provide ONLY the corrected JSON output with no additional explanation or text.
The response must be valid JSON that conforms to the schema.`;
}

/**
 * Try to repair JSON syntax without schema validation.
 */
export function repairJsonSyntax(input: string): string | null {
  let repaired = input.trim();

  // Remove markdown code fences
  if (repaired.startsWith('```json')) {
    repaired = repaired.slice(7);
  } else if (repaired.startsWith('```')) {
    repaired = repaired.slice(3);
  }
  if (repaired.endsWith('```')) {
    repaired = repaired.slice(0, -3);
  }
  repaired = repaired.trim();

  // Try to extract JSON from text
  const jsonMatch = repaired.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      JSON.parse(jsonMatch[0]);
      return jsonMatch[0];
    } catch {
      repaired = jsonMatch[0];
    }
  }

  // Fix trailing commas
  repaired = repaired.replace(/,(\s*[}\]])/g, '$1');

  // Fix single quotes
  repaired = repaired.replace(/'/g, '"');

  try {
    JSON.parse(repaired);
    return repaired;
  } catch {
    return null;
  }
}
