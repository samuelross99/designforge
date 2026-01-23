/**
 * DesignForge Schema Repair Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import * as fs from 'fs';
import {
  SchemaRepairer,
  createSchemaRepairer,
  validateAndRepair,
  generateRepairPrompt,
  repairJsonSyntax,
} from '../../lib/orchestration/schema-repair';

// Mock fs for artifact persistence tests
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof fs>();
  return {
    ...actual,
    promises: {
      ...actual.promises,
      mkdir: vi.fn().mockResolvedValue(undefined),
      writeFile: vi.fn().mockResolvedValue(undefined),
    },
  };
});

// Test schema
const TestSchema = z.object({
  name: z.string(),
  age: z.number(),
  email: z.string().email().optional(),
  tags: z.array(z.string()).optional(),
});

describe('SchemaRepairer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('creates repairer with schema', () => {
      const repairer = new SchemaRepairer(TestSchema);
      expect(repairer).toBeInstanceOf(SchemaRepairer);
    });

    it('creates repairer with config', () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 5,
        schemaName: 'TestSchema',
      });
      expect(repairer).toBeInstanceOf(SchemaRepairer);
    });
  });

  describe('validate()', () => {
    it('validates valid input', () => {
      const repairer = new SchemaRepairer(TestSchema);
      const result = repairer.validate({ name: 'John', age: 30 });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe('John');
        expect(result.data.age).toBe(30);
      }
    });

    it('rejects invalid input', () => {
      const repairer = new SchemaRepairer(TestSchema);
      const result = repairer.validate({ name: 'John', age: 'not a number' });

      expect(result.success).toBe(false);
    });

    it('rejects missing required fields', () => {
      const repairer = new SchemaRepairer(TestSchema);
      const result = repairer.validate({ name: 'John' });

      expect(result.success).toBe(false);
    });
  });

  describe('validateWithRepair()', () => {
    it('succeeds on valid JSON', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        persistFailures: false,
      });
      const input = JSON.stringify({ name: 'John', age: 30 });
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(false);
      expect(result.repairedData).toEqual({ name: 'John', age: 30 });
    });

    it('repairs JSON with markdown code fences', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        persistFailures: false,
      });
      const input = '```json\n{"name": "John", "age": 30}\n```';
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(true);
    });

    it('repairs JSON with trailing commas', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        persistFailures: false,
      });
      const input = '{"name": "John", "age": 30,}';
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(true);
    });

    it('repairs JSON with single quotes', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        persistFailures: false,
      });
      const input = "{'name': 'John', 'age': 30}";
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(true);
    });

    it('extracts JSON from surrounding text', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        persistFailures: false,
      });
      const input = 'Here is the result:\n{"name": "John", "age": 30}\nEnd of output.';
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(true);
      expect(result.wasRepaired).toBe(true);
    });

    it('fails on completely invalid JSON', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 1,
        persistFailures: false,
      });
      const input = 'this is not json at all';
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    });

    it('fails after max attempts', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 2,
        persistFailures: false,
      });
      const input = JSON.stringify({ name: 123, age: 'invalid' });
      const result = await repairer.validateWithRepair(input);

      expect(result.success).toBe(false);
      expect(result.attemptCount).toBeLessThanOrEqual(2);
    });

    it('uses custom repair function', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 2,
        persistFailures: false,
      });
      const input = JSON.stringify({ name: 123, age: 30 });

      const customRepair = vi.fn().mockReturnValue({ name: 'Repaired', age: 30 });

      const result = await repairer.validateWithRepair(input, customRepair);

      expect(result.success).toBe(true);
      expect(customRepair).toHaveBeenCalled();
    });

    it('persists failures when enabled', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 1,
        persistFailures: true,
        artifactsDir: './test-artifacts',
        schemaName: 'TestSchema',
      });
      const input = 'invalid json';
      await repairer.validateWithRepair(input);

      expect(fs.promises.mkdir).toHaveBeenCalled();
      expect(fs.promises.writeFile).toHaveBeenCalled();
    });

    it('does not persist when disabled', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 1,
        persistFailures: false,
      });
      const input = 'invalid json';
      await repairer.validateWithRepair(input);

      expect(fs.promises.writeFile).not.toHaveBeenCalled();
    });
  });

  describe('getAttempts()', () => {
    it('returns validation attempts', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 2,
        persistFailures: false,
      });
      const input = JSON.stringify({ name: 'John', age: 30 });
      await repairer.validateWithRepair(input);

      const attempts = repairer.getAttempts();
      expect(attempts).toHaveLength(1);
      expect(attempts[0].success).toBe(true);
    });

    it('tracks multiple attempts', async () => {
      const repairer = new SchemaRepairer(TestSchema, {
        maxAttempts: 3,
        persistFailures: false,
      });
      const input = '```json\n{"name": "John", "age": 30}\n```';
      await repairer.validateWithRepair(input);

      const attempts = repairer.getAttempts();
      expect(attempts.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('generateRepairPrompt()', () => {
    it('generates prompt from errors', () => {
      const repairer = new SchemaRepairer(TestSchema);
      // Cast to bypass Zod v4 type strictness - runtime structure is correct
      const errors = [
        {
          code: 'invalid_type',
          expected: 'string',
          received: 'number',
          path: ['name'],
          message: 'Expected string, received number',
        },
      ] as unknown as z.ZodIssue[];

      const prompt = repairer.generateRepairPrompt(errors);

      expect(prompt).toContain('name');
      expect(prompt).toContain('Expected string');
      expect(prompt).toContain('corrected JSON');
    });
  });
});

describe('Factory Functions', () => {
  describe('createSchemaRepairer()', () => {
    it('creates a repairer instance', () => {
      const repairer = createSchemaRepairer(TestSchema);
      expect(repairer).toBeInstanceOf(SchemaRepairer);
    });

    it('accepts config', () => {
      const repairer = createSchemaRepairer(TestSchema, { maxAttempts: 5 });
      expect(repairer).toBeInstanceOf(SchemaRepairer);
    });
  });

  describe('validateAndRepair()', () => {
    it('validates and returns result', async () => {
      const input = JSON.stringify({ name: 'John', age: 30 });
      const result = await validateAndRepair(TestSchema, input, {
        persistFailures: false,
      });

      expect(result.success).toBe(true);
    });
  });

  describe('generateRepairPrompt()', () => {
    it('generates prompt from errors', () => {
      // Cast to bypass Zod v4 type strictness - runtime structure is correct
      const errors = [
        {
          code: 'invalid_type',
          expected: 'number',
          received: 'string',
          path: ['age'],
          message: 'Expected number, received string',
        },
      ] as unknown as z.ZodIssue[];

      const prompt = generateRepairPrompt(errors);

      expect(prompt).toContain('age');
      expect(prompt).toContain('Expected number');
    });
  });

  describe('repairJsonSyntax()', () => {
    it('repairs markdown code fences', () => {
      const input = '```json\n{"name": "test"}\n```';
      const result = repairJsonSyntax(input);

      expect(result).toBe('{"name": "test"}');
    });

    it('repairs trailing commas', () => {
      const input = '{"name": "test",}';
      const result = repairJsonSyntax(input);

      expect(JSON.parse(result!)).toEqual({ name: 'test' });
    });

    it('repairs single quotes', () => {
      const input = "{'name': 'test'}";
      const result = repairJsonSyntax(input);

      expect(JSON.parse(result!)).toEqual({ name: 'test' });
    });

    it('extracts JSON from text', () => {
      const input = 'The result is: {"name": "test"} and that is all.';
      const result = repairJsonSyntax(input);

      expect(JSON.parse(result!)).toEqual({ name: 'test' });
    });

    it('returns null for unrepairable JSON', () => {
      const input = 'this is not json';
      const result = repairJsonSyntax(input);

      expect(result).toBeNull();
    });
  });
});

describe('Repair Loop Simulation', () => {
  it('simulates malformed JSON repair within N retries', async () => {
    // This test simulates the acceptance criteria:
    // "A unit test simulates malformed JSON and shows the repair loop
    // producing valid JSON within N retries."

    const schema = z.object({
      result: z.string(),
      count: z.number(),
    });

    const repairer = createSchemaRepairer(schema, {
      maxAttempts: 3,
      persistFailures: false,
      schemaName: 'SimulatedSchema',
    });

    // Simulate malformed JSON with markdown fences
    const malformedInput = `
Here is the JSON response:
\`\`\`json
{
  "result": "success",
  "count": 42,
}
\`\`\`
End of response.
`;

    const result = await repairer.validateWithRepair(malformedInput);

    // Should succeed after repairs
    expect(result.success).toBe(true);
    expect(result.wasRepaired).toBe(true);
    expect(result.attemptCount).toBeLessThanOrEqual(3);

    // Verify the data is correct
    expect(result.repairedData).toEqual({
      result: 'success',
      count: 42,
    });
  });

  it('simulates type coercion repair', async () => {
    const schema = z.object({
      value: z.number(),
    });

    const repairer = createSchemaRepairer(schema, {
      maxAttempts: 3,
      persistFailures: false,
    });

    // Input with string that should be number
    const input = JSON.stringify({ value: '42' });

    // Custom repair function to coerce types
    const customRepair = (context: any) => {
      const data = { ...context.parsedInput };
      if (typeof data.value === 'string') {
        data.value = parseInt(data.value, 10);
      }
      return data;
    };

    const result = await repairer.validateWithRepair(input, customRepair);

    expect(result.success).toBe(true);
    expect(result.repairedData).toEqual({ value: 42 });
  });

  it('simulates max retries exceeded', async () => {
    const schema = z.object({
      required: z.string().min(10),
    });

    const repairer = createSchemaRepairer(schema, {
      maxAttempts: 2,
      persistFailures: false,
    });

    // Input that cannot be automatically repaired
    const input = JSON.stringify({ required: 'too short' });

    const result = await repairer.validateWithRepair(input);

    // Should fail after max attempts
    expect(result.success).toBe(false);
    expect(result.attemptCount).toBe(2);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('Edge Cases', () => {
  it('handles empty input', async () => {
    const repairer = createSchemaRepairer(TestSchema, {
      persistFailures: false,
    });
    const result = await repairer.validateWithRepair('');

    expect(result.success).toBe(false);
  });

  it('handles null JSON', async () => {
    const schema = z.object({ value: z.string() }).nullable();
    const repairer = createSchemaRepairer(schema, {
      persistFailures: false,
    });
    const result = await repairer.validateWithRepair('null');

    expect(result.success).toBe(true);
  });

  it('handles array schema', async () => {
    const schema = z.array(z.string());
    const repairer = createSchemaRepairer(schema, {
      persistFailures: false,
    });
    const result = await repairer.validateWithRepair('["a", "b", "c"]');

    expect(result.success).toBe(true);
    expect(result.repairedData).toEqual(['a', 'b', 'c']);
  });

  it('handles nested objects', async () => {
    const schema = z.object({
      user: z.object({
        name: z.string(),
        address: z.object({
          city: z.string(),
        }),
      }),
    });
    const repairer = createSchemaRepairer(schema, {
      persistFailures: false,
    });
    const input = JSON.stringify({
      user: {
        name: 'John',
        address: { city: 'NYC' },
      },
    });
    const result = await repairer.validateWithRepair(input);

    expect(result.success).toBe(true);
  });

  it('handles unicode in JSON', async () => {
    const repairer = createSchemaRepairer(TestSchema, {
      persistFailures: false,
    });
    const input = JSON.stringify({ name: '日本語テスト', age: 30 });
    const result = await repairer.validateWithRepair(input);

    expect(result.success).toBe(true);
    expect((result.repairedData as any).name).toBe('日本語テスト');
  });
});
