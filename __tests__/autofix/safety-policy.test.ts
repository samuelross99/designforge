/**
 * Tests for DesignForge Auto-Fix Safety Policy
 */

import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SAFETY_POLICY,
  STRICT_SAFETY_POLICY,
  PERMISSIVE_SAFETY_POLICY,
  DEFAULT_BLOCKED_PATHS,
  globToRegex,
  matchesPattern,
  matchesAnyPattern,
  validateFileChange,
  validateChangeSet,
  SafetyPolicyValidator,
  createSafetyPolicyValidator,
  createStrictValidator,
  createPermissiveValidator,
  quickValidate,
  isBlockedPath,
} from '../../lib/autofix/safety-policy';
import {
  SafetyPolicySchema,
  ChangeSetSchema,
  FileChangeSchema,
  createChangeSet,
  createFileChange,
} from '../../lib/types/autofix';

describe('SafetyPolicy Schema', () => {
  it('should validate default safety policy', () => {
    const result = SafetyPolicySchema.safeParse(DEFAULT_SAFETY_POLICY);
    expect(result.success).toBe(true);
  });

  it('should validate strict safety policy', () => {
    const result = SafetyPolicySchema.safeParse(STRICT_SAFETY_POLICY);
    expect(result.success).toBe(true);
  });

  it('should validate permissive safety policy', () => {
    const result = SafetyPolicySchema.safeParse(PERMISSIVE_SAFETY_POLICY);
    expect(result.success).toBe(true);
  });

  it('should apply defaults when parsing empty object', () => {
    const result = SafetyPolicySchema.parse({});
    expect(result.maxFilesPerTask).toBe(10);
    expect(result.maxLinesPerTask).toBe(500);
    expect(result.requireVerification).toBe(true);
    expect(result.allowDelete).toBe(false);
  });
});

describe('Glob Pattern Matching', () => {
  describe('globToRegex', () => {
    it('should match exact paths', () => {
      const regex = globToRegex('package-lock.json');
      expect(regex.test('package-lock.json')).toBe(true);
      expect(regex.test('package-lock.jsonx')).toBe(false);
    });

    it('should match single wildcard (*)', () => {
      const regex = globToRegex('*.json');
      expect(regex.test('package.json')).toBe(true);
      expect(regex.test('test.json')).toBe(true);
      expect(regex.test('foo/bar.json')).toBe(false);
    });

    it('should match double wildcard (**)', () => {
      const regex = globToRegex('node_modules/**');
      expect(regex.test('node_modules/foo')).toBe(true);
      expect(regex.test('node_modules/foo/bar')).toBe(true);
      expect(regex.test('node_modules/foo/bar/baz.js')).toBe(true);
    });

    it('should match question mark (?)', () => {
      const regex = globToRegex('file?.txt');
      expect(regex.test('file1.txt')).toBe(true);
      expect(regex.test('fileA.txt')).toBe(true);
      expect(regex.test('file12.txt')).toBe(false);
    });

    it('should escape regex special characters', () => {
      const regex = globToRegex('file.name+[test].txt');
      expect(regex.test('file.name+[test].txt')).toBe(true);
    });
  });

  describe('matchesPattern', () => {
    it('should match simple paths', () => {
      expect(matchesPattern('src/index.ts', 'src/index.ts')).toBe(true);
      expect(matchesPattern('src/index.ts', 'src/other.ts')).toBe(false);
    });

    it('should match with wildcards', () => {
      expect(matchesPattern('src/utils.ts', 'src/*.ts')).toBe(true);
      expect(matchesPattern('src/deep/utils.ts', 'src/**/*.ts')).toBe(true);
    });

    it('should normalize path separators', () => {
      expect(matchesPattern('src\\index.ts', 'src/index.ts')).toBe(true);
      expect(matchesPattern('src/index.ts', 'src\\index.ts')).toBe(true);
    });
  });

  describe('matchesAnyPattern', () => {
    it('should match if any pattern matches', () => {
      const patterns = ['*.json', '*.yaml', '*.yml'];
      expect(matchesAnyPattern('config.json', patterns)).toBe(true);
      expect(matchesAnyPattern('config.yaml', patterns)).toBe(true);
      expect(matchesAnyPattern('config.ts', patterns)).toBe(false);
    });
  });
});

describe('Default Blocked Paths', () => {
  it('should include lockfiles', () => {
    expect(DEFAULT_BLOCKED_PATHS).toContain('package-lock.json');
    expect(DEFAULT_BLOCKED_PATHS).toContain('yarn.lock');
    expect(DEFAULT_BLOCKED_PATHS).toContain('pnpm-lock.yaml');
  });

  it('should include node_modules', () => {
    expect(DEFAULT_BLOCKED_PATHS).toContain('node_modules/**');
  });

  it('should include dist/build folders', () => {
    expect(DEFAULT_BLOCKED_PATHS).toContain('dist/**');
    expect(DEFAULT_BLOCKED_PATHS).toContain('build/**');
  });

  it('should include secrets', () => {
    expect(DEFAULT_BLOCKED_PATHS).toContain('.env');
    expect(DEFAULT_BLOCKED_PATHS).toContain('.env.*');
    expect(DEFAULT_BLOCKED_PATHS).toContain('*.pem');
    expect(DEFAULT_BLOCKED_PATHS).toContain('*.key');
  });

  it('should include git internals', () => {
    expect(DEFAULT_BLOCKED_PATHS).toContain('.git/**');
  });
});

describe('validateFileChange', () => {
  it('should reject blocked paths', () => {
    const change = createFileChange('node_modules/lodash/index.js', 'modify');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('blocked-path');
  });

  it('should reject .env files', () => {
    const change = createFileChange('.env', 'modify');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('blocked-path');
  });

  it('should reject .env.local files', () => {
    const change = createFileChange('.env.local', 'modify');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('blocked-path');
  });

  it('should reject lockfiles', () => {
    const change = createFileChange('package-lock.json', 'modify');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('blocked-path');
  });

  it('should allow source files', () => {
    const change = createFileChange('src/components/Button.tsx', 'modify');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBe(0);
  });

  it('should reject delete operations by default', () => {
    const change = createFileChange('src/old-file.ts', 'delete');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('operation-not-allowed');
  });

  it('should reject rename operations by default', () => {
    const change = createFileChange('src/old-name.ts', 'rename', {
      newPath: 'src/new-name.ts',
    });
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('operation-not-allowed');
  });

  it('should allow create operations by default', () => {
    const change = createFileChange('src/new-file.ts', 'create');
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBe(0);
  });

  it('should reject files exceeding line limit', () => {
    const change = createFileChange('src/big-file.ts', 'modify', {
      linesAdded: 150,
      linesRemoved: 100,
    });
    const violations = validateFileChange(change, DEFAULT_SAFETY_POLICY);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('max-lines-per-file-exceeded');
  });

  it('should check allowed paths when specified', () => {
    const policy = {
      ...DEFAULT_SAFETY_POLICY,
      allowedPaths: ['src/**', 'lib/**'],
      blockedPaths: [],
    };
    const change = createFileChange('config/settings.ts', 'modify');
    const violations = validateFileChange(change, policy);

    expect(violations.length).toBeGreaterThan(0);
    expect(violations[0].type).toBe('not-in-allowed-paths');
  });
});

describe('validateChangeSet', () => {
  it('should validate a valid change set', () => {
    const changeSet = createChangeSet('test-1', {
      changes: [
        createFileChange('src/index.ts', 'modify', { linesAdded: 10 }),
        createFileChange('src/utils.ts', 'modify', { linesAdded: 5 }),
      ],
    });

    const result = validateChangeSet(changeSet, DEFAULT_SAFETY_POLICY);

    expect(result.valid).toBe(true);
    expect(result.violations.length).toBe(0);
    expect(result.summary.totalFiles).toBe(2);
    expect(result.summary.totalLinesChanged).toBe(15);
  });

  it('should reject change set with blocked paths', () => {
    const changeSet = createChangeSet('test-2', {
      changes: [
        createFileChange('src/index.ts', 'modify'),
        createFileChange('node_modules/lodash/index.js', 'modify'),
      ],
    });

    const result = validateChangeSet(changeSet, DEFAULT_SAFETY_POLICY);

    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.type === 'blocked-path')).toBe(true);
    expect(result.summary.blockedFilesCount).toBe(1);
  });

  it('should reject change set exceeding file limit', () => {
    const changes = Array.from({ length: 15 }, (_, i) =>
      createFileChange(`src/file${i}.ts`, 'modify')
    );
    const changeSet = createChangeSet('test-3', { changes });

    const result = validateChangeSet(changeSet, DEFAULT_SAFETY_POLICY);

    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.type === 'max-files-exceeded')).toBe(true);
  });

  it('should reject change set exceeding total lines limit', () => {
    const changeSet = createChangeSet('test-4', {
      changes: [
        createFileChange('src/big-file.ts', 'modify', { linesAdded: 150, linesRemoved: 0 }),
        createFileChange('src/another-big-file.ts', 'modify', { linesAdded: 150, linesRemoved: 0 }),
        createFileChange('src/third-big-file.ts', 'modify', { linesAdded: 150, linesRemoved: 0 }),
        createFileChange('src/fourth-big-file.ts', 'modify', { linesAdded: 150, linesRemoved: 0 }),
      ],
    });

    const result = validateChangeSet(changeSet, DEFAULT_SAFETY_POLICY);

    expect(result.valid).toBe(false);
    expect(result.violations.some((v) => v.type === 'max-lines-exceeded')).toBe(true);
  });

  it('should count operations correctly', () => {
    const changeSet = createChangeSet('test-5', {
      changes: [
        createFileChange('src/new.ts', 'create'),
        createFileChange('src/modify.ts', 'modify'),
        createFileChange('src/modify2.ts', 'modify'),
      ],
    });

    const result = validateChangeSet(changeSet, {
      ...DEFAULT_SAFETY_POLICY,
      allowCreate: true,
    });

    expect(result.summary.operationCounts.create).toBe(1);
    expect(result.summary.operationCounts.modify).toBe(2);
    expect(result.summary.operationCounts.delete).toBe(0);
    expect(result.summary.operationCounts.rename).toBe(0);
  });
});

describe('SafetyPolicyValidator', () => {
  it('should create with default policy', () => {
    const validator = createSafetyPolicyValidator();
    const policy = validator.getPolicy();

    expect(policy.maxFilesPerTask).toBe(DEFAULT_SAFETY_POLICY.maxFilesPerTask);
  });

  it('should merge additional blocked paths', () => {
    const validator = createSafetyPolicyValidator({
      additionalBlockedPaths: ['custom/**', 'temp/**'],
    });

    expect(validator.isPathAllowed('custom/file.ts')).toBe(false);
    expect(validator.isPathAllowed('temp/data.json')).toBe(false);
  });

  it('should validate change sets', () => {
    const validator = createSafetyPolicyValidator();
    const changeSet = createChangeSet('test', {
      changes: [createFileChange('src/index.ts', 'modify')],
    });

    const result = validator.validate(changeSet);
    expect(result.valid).toBe(true);
  });

  it('should check if paths are allowed', () => {
    const validator = createSafetyPolicyValidator();

    expect(validator.isPathAllowed('src/index.ts')).toBe(true);
    expect(validator.isPathAllowed('node_modules/lodash/index.js')).toBe(false);
    expect(validator.isPathAllowed('.env')).toBe(false);
  });

  it('should check if operations are allowed', () => {
    const validator = createSafetyPolicyValidator();

    expect(validator.isOperationAllowed('modify')).toBe(true);
    expect(validator.isOperationAllowed('create')).toBe(true);
    expect(validator.isOperationAllowed('delete')).toBe(false);
    expect(validator.isOperationAllowed('rename')).toBe(false);
  });

  it('should support custom validators', () => {
    const validator = createSafetyPolicyValidator({
      customValidator: (changeSet) => {
        if (changeSet.changes.some((c) => c.path.includes('forbidden'))) {
          return [
            {
              type: 'custom-validation-failed',
              message: 'Path contains forbidden word',
            },
          ];
        }
        return [];
      },
    });

    const validChangeSet = createChangeSet('valid', {
      changes: [createFileChange('src/index.ts', 'modify')],
    });
    const invalidChangeSet = createChangeSet('invalid', {
      changes: [createFileChange('src/forbidden-file.ts', 'modify')],
    });

    expect(validator.validate(validChangeSet).valid).toBe(true);
    expect(validator.validate(invalidChangeSet).valid).toBe(false);
  });
});

describe('createStrictValidator', () => {
  it('should use strict policy', () => {
    const validator = createStrictValidator();
    const policy = validator.getPolicy();

    expect(policy.maxFilesPerTask).toBe(3);
    expect(policy.maxLinesPerTask).toBe(100);
    expect(policy.allowCreate).toBe(false);
  });
});

describe('createPermissiveValidator', () => {
  it('should use permissive policy', () => {
    const validator = createPermissiveValidator();
    const policy = validator.getPolicy();

    expect(policy.maxFilesPerTask).toBe(25);
    expect(policy.allowDelete).toBe(true);
    expect(policy.allowRename).toBe(true);
  });

  it('should still block critical paths', () => {
    const validator = createPermissiveValidator();

    expect(validator.isPathAllowed('node_modules/foo/bar.js')).toBe(false);
    expect(validator.isPathAllowed('.env')).toBe(false);
    expect(validator.isPathAllowed('.git/config')).toBe(false);
  });
});

describe('quickValidate', () => {
  it('should validate against default policy', () => {
    const validChangeSet = createChangeSet('valid', {
      changes: [createFileChange('src/index.ts', 'modify')],
    });
    const invalidChangeSet = createChangeSet('invalid', {
      changes: [createFileChange('.env', 'modify')],
    });

    expect(quickValidate(validChangeSet).valid).toBe(true);
    expect(quickValidate(invalidChangeSet).valid).toBe(false);
  });
});

describe('isBlockedPath', () => {
  it('should check against default blocked paths', () => {
    expect(isBlockedPath('node_modules/foo/bar.js')).toBe(true);
    expect(isBlockedPath('.env')).toBe(true);
    expect(isBlockedPath('package-lock.json')).toBe(true);
    expect(isBlockedPath('src/index.ts')).toBe(false);
  });
});

describe('Acceptance Criteria', () => {
  it('should reject a change set that touches a blocked path', () => {
    // Story acceptance criteria:
    // "Policy validation rejects a change set that touches a blocked path."
    const validator = createSafetyPolicyValidator();

    // Create a change set with a blocked path
    const changeSetWithBlockedPath = createChangeSet('blocked-test', {
      changes: [
        createFileChange('src/valid-file.ts', 'modify'),
        createFileChange('node_modules/some-package/index.js', 'modify'),
      ],
    });

    const result = validator.validate(changeSetWithBlockedPath);

    // The validation should fail
    expect(result.valid).toBe(false);

    // There should be a blocked-path violation
    expect(result.violations.some((v) => v.type === 'blocked-path')).toBe(true);

    // The summary should show blocked files
    expect(result.summary.blockedFilesCount).toBe(1);
  });

  it('should reject lockfile modifications', () => {
    const validator = createSafetyPolicyValidator();

    const changeSet = createChangeSet('lockfile-test', {
      changes: [createFileChange('package-lock.json', 'modify')],
    });

    const result = validator.validate(changeSet);
    expect(result.valid).toBe(false);
    expect(result.violations[0].path).toBe('package-lock.json');
  });

  it('should reject secret file modifications', () => {
    const validator = createSafetyPolicyValidator();

    const changeSet = createChangeSet('secrets-test', {
      changes: [createFileChange('.env.production', 'modify')],
    });

    const result = validator.validate(changeSet);
    expect(result.valid).toBe(false);
  });

  it('should reject dist folder modifications', () => {
    const validator = createSafetyPolicyValidator();

    const changeSet = createChangeSet('dist-test', {
      changes: [createFileChange('dist/bundle.js', 'modify')],
    });

    const result = validator.validate(changeSet);
    expect(result.valid).toBe(false);
  });
});
