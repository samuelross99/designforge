/**
 * DesignForge Stable ID Generator Tests
 */

import { describe, it, expect } from 'vitest';
import {
  normalizeUrl,
  extractUrlPattern,
  generateStableId,
  generateTier1Fingerprint,
  generateTier2Fingerprint,
  generateTier3Fingerprint,
  generateTieredFingerprints,
  isSameIssue,
  compareIssues,
  findMatchingIssues,
  isIssueAccepted,
  groupIssuesByTier1,
  deduplicateIssues,
} from '../../lib/core/stable-id';
import type { DetectedIssue, StableIdInput } from '../../lib/types/checkers';

describe('Stable ID Generator', () => {
  describe('normalizeUrl()', () => {
    it('strips query parameters', () => {
      const result = normalizeUrl('https://example.com/products?page=1&sort=name');
      expect(result).toBe('https://example.com/products');
    });

    it('strips hash fragments', () => {
      const result = normalizeUrl('https://example.com/about#team');
      expect(result).toBe('https://example.com/about');
    });

    it('replaces numeric path segments with wildcards', () => {
      const result = normalizeUrl('https://example.com/products/123');
      expect(result).toBe('https://example.com/products/*');
    });

    it('replaces multiple numeric segments', () => {
      const result = normalizeUrl('https://example.com/users/456/posts/789');
      expect(result).toBe('https://example.com/users/*/posts/*');
    });

    it('replaces UUID segments with wildcards', () => {
      const result = normalizeUrl(
        'https://example.com/items/550e8400-e29b-41d4-a716-446655440000'
      );
      expect(result).toBe('https://example.com/items/*');
    });

    it('replaces long hex hash segments with wildcards', () => {
      const result = normalizeUrl(
        'https://example.com/docs/abc123def456abc123def456abc123def456'
      );
      expect(result).toBe('https://example.com/docs/*');
    });

    it('handles root path', () => {
      const result = normalizeUrl('https://example.com/');
      expect(result).toBe('https://example.com/');
    });

    it('removes trailing slash', () => {
      const result = normalizeUrl('https://example.com/about/');
      expect(result).toBe('https://example.com/about');
    });
  });

  describe('extractUrlPattern()', () => {
    it('extracts path without origin', () => {
      const result = extractUrlPattern('https://example.com/products/123');
      expect(result).toBe('/products/*');
    });

    it('handles root path', () => {
      const result = extractUrlPattern('https://example.com/');
      expect(result).toBe('/');
    });

    it('normalizes dynamic segments', () => {
      const result = extractUrlPattern('https://example.com/users/42/posts/99');
      expect(result).toBe('/users/*/posts/*');
    });
  });

  describe('generateTier1Fingerprint()', () => {
    it('generates consistent fingerprint for same inputs', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/123',
      };

      const fp1 = generateTier1Fingerprint(input);
      const fp2 = generateTier1Fingerprint(input);

      expect(fp1).toBe(fp2);
    });

    it('generates same fingerprint for same page pattern', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/123',
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/456',
      };

      const fp1 = generateTier1Fingerprint(input1);
      const fp2 = generateTier1Fingerprint(input2);

      expect(fp1).toBe(fp2); // Same because both normalize to /products/*
    });

    it('generates different fingerprint for different rules', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/123',
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'missing-alt',
        url: 'https://example.com/products/123',
      };

      const fp1 = generateTier1Fingerprint(input1);
      const fp2 = generateTier1Fingerprint(input2);

      expect(fp1).not.toBe(fp2);
    });

    it('starts with t1- prefix', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
      };

      const fp = generateTier1Fingerprint(input);
      expect(fp).toMatch(/^t1-[a-f0-9]{16}$/);
    });
  });

  describe('generateTier2Fingerprint()', () => {
    it('includes selector in fingerprint', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn-primary',
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn-secondary',
      };

      const fp1 = generateTier2Fingerprint(input1);
      const fp2 = generateTier2Fingerprint(input2);

      expect(fp1).not.toBe(fp2);
    });

    it('includes breakpoint in fingerprint', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        breakpoint: 'desktop',
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        breakpoint: 'mobile',
      };

      const fp1 = generateTier2Fingerprint(input1);
      const fp2 = generateTier2Fingerprint(input2);

      expect(fp1).not.toBe(fp2);
    });

    it('starts with t2- prefix', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
      };

      const fp = generateTier2Fingerprint(input);
      expect(fp).toMatch(/^t2-[a-f0-9]{16}$/);
    });
  });

  describe('generateTier3Fingerprint()', () => {
    it('includes bounds in fingerprint', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        bounds: { x: 100, y: 200, width: 50, height: 30 },
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        bounds: { x: 150, y: 200, width: 50, height: 30 },
      };

      const fp1 = generateTier3Fingerprint(input1);
      const fp2 = generateTier3Fingerprint(input2);

      expect(fp1).not.toBe(fp2);
    });

    it('includes content hash in fingerprint', () => {
      const input1: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        contentHash: 'abc123',
      };

      const input2: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
        contentHash: 'def456',
      };

      const fp1 = generateTier3Fingerprint(input1);
      const fp2 = generateTier3Fingerprint(input2);

      expect(fp1).not.toBe(fp2);
    });

    it('starts with t3- prefix', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/',
        selector: '.btn',
      };

      const fp = generateTier3Fingerprint(input);
      expect(fp).toMatch(/^t3-[a-f0-9]{16}$/);
    });
  });

  describe('generateTieredFingerprints()', () => {
    it('returns all three tiers', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/123',
        selector: '.btn',
        breakpoint: 'desktop',
        bounds: { x: 100, y: 200, width: 50, height: 30 },
      };

      const fingerprints = generateTieredFingerprints(input);

      expect(fingerprints.tier1).toMatch(/^t1-/);
      expect(fingerprints.tier2).toMatch(/^t2-/);
      expect(fingerprints.tier3).toMatch(/^t3-/);
    });
  });

  describe('generateStableId()', () => {
    const input: StableIdInput = {
      checkerName: 'axe',
      ruleId: 'color-contrast',
      url: 'https://example.com/',
      selector: '.btn',
    };

    it('uses tier2 by default', () => {
      const id = generateStableId(input);
      const tier2 = generateTier2Fingerprint(input);

      expect(id).toBe(tier2);
    });

    it('can use tier1', () => {
      const id = generateStableId(input, 'tier1');
      const tier1 = generateTier1Fingerprint(input);

      expect(id).toBe(tier1);
    });

    it('can use tier3', () => {
      const id = generateStableId(input, 'tier3');
      const tier3 = generateTier3Fingerprint(input);

      expect(id).toBe(tier3);
    });
  });

  describe('isSameIssue()', () => {
    const createIssue = (fingerprints: { tier1: string; tier2: string; tier3: string }): DetectedIssue => ({
      stableId: fingerprints.tier2,
      fingerprints,
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    });

    it('returns true when fingerprints match at specified tier', () => {
      const issueA = createIssue({ tier1: 'same', tier2: 'diff-a', tier3: 'diff-a-1' });
      const issueB = createIssue({ tier1: 'same', tier2: 'diff-b', tier3: 'diff-b-1' });

      expect(isSameIssue(issueA, issueB, 'tier1')).toBe(true);
      expect(isSameIssue(issueA, issueB, 'tier2')).toBe(false);
    });

    it('uses tier2 by default', () => {
      const issueA = createIssue({ tier1: 'same', tier2: 'same', tier3: 'diff-a' });
      const issueB = createIssue({ tier1: 'same', tier2: 'same', tier3: 'diff-b' });

      expect(isSameIssue(issueA, issueB)).toBe(true);
    });
  });

  describe('compareIssues()', () => {
    const createIssue = (fingerprints: { tier1: string; tier2: string; tier3: string }): DetectedIssue => ({
      stableId: fingerprints.tier2,
      fingerprints,
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    });

    it('compares all three tiers', () => {
      const issueA = createIssue({ tier1: 'same', tier2: 'same', tier3: 'diff-a' });
      const issueB = createIssue({ tier1: 'same', tier2: 'same', tier3: 'diff-b' });

      const result = compareIssues(issueA, issueB);

      expect(result.tier1).toBe(true);
      expect(result.tier2).toBe(true);
      expect(result.tier3).toBe(false);
    });
  });

  describe('findMatchingIssues()', () => {
    const createIssue = (
      id: string,
      fingerprints: { tier1: string; tier2: string; tier3: string }
    ): DetectedIssue => ({
      stableId: id,
      fingerprints,
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    });

    it('finds matching issues by tier', () => {
      const target = createIssue('target', { tier1: 'A', tier2: 'B', tier3: 'C' });
      const candidates = [
        createIssue('match-t1', { tier1: 'A', tier2: 'X', tier3: 'Y' }),
        createIssue('match-t2', { tier1: 'A', tier2: 'B', tier3: 'Z' }),
        createIssue('no-match', { tier1: 'D', tier2: 'E', tier3: 'F' }),
      ];

      const tier1Matches = findMatchingIssues(target, candidates, 'tier1');
      const tier2Matches = findMatchingIssues(target, candidates, 'tier2');

      expect(tier1Matches).toHaveLength(2);
      expect(tier2Matches).toHaveLength(1);
      expect(tier2Matches[0].stableId).toBe('match-t2');
    });
  });

  describe('isIssueAccepted()', () => {
    const issue: DetectedIssue = {
      stableId: 'test',
      fingerprints: { tier1: 'fp1', tier2: 'fp2', tier3: 'fp3' },
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    };

    it('returns true if issue matches accepted list', () => {
      const acceptedList = [{ tier: 'tier2' as const, fingerprint: 'fp2' }];

      expect(isIssueAccepted(issue, acceptedList)).toBe(true);
    });

    it('returns false if issue does not match', () => {
      const acceptedList = [{ tier: 'tier2' as const, fingerprint: 'other' }];

      expect(isIssueAccepted(issue, acceptedList)).toBe(false);
    });

    it('matches at different tiers', () => {
      const acceptedList = [{ tier: 'tier1' as const, fingerprint: 'fp1' }];

      expect(isIssueAccepted(issue, acceptedList)).toBe(true);
    });
  });

  describe('groupIssuesByTier1()', () => {
    const createIssue = (tier1: string): DetectedIssue => ({
      stableId: `id-${tier1}`,
      fingerprints: { tier1, tier2: `t2-${tier1}`, tier3: `t3-${tier1}` },
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    });

    it('groups issues by tier1 fingerprint', () => {
      const issues = [
        createIssue('A'),
        createIssue('A'),
        createIssue('B'),
        createIssue('A'),
        createIssue('B'),
      ];

      const groups = groupIssuesByTier1(issues);

      expect(groups.size).toBe(2);
      expect(groups.get('A')).toHaveLength(3);
      expect(groups.get('B')).toHaveLength(2);
    });
  });

  describe('deduplicateIssues()', () => {
    const createIssue = (
      id: string,
      tier2: string
    ): DetectedIssue => ({
      stableId: id,
      fingerprints: { tier1: 'same', tier2, tier3: `t3-${id}` },
      checkerName: 'axe',
      ruleId: 'color-contrast',
      severity: 'high',
      category: 'contrast',
      url: 'https://example.com/',
      message: 'Test issue',
      lastSeenAt: new Date().toISOString(),
      acknowledged: false,
    });

    it('removes duplicates keeping first occurrence', () => {
      const issues = [
        createIssue('first', 'dup'),
        createIssue('second', 'dup'),
        createIssue('third', 'unique'),
      ];

      const deduped = deduplicateIssues(issues, 'tier2');

      expect(deduped).toHaveLength(2);
      expect(deduped[0].stableId).toBe('first');
      expect(deduped[1].stableId).toBe('third');
    });

    it('uses tier2 by default', () => {
      const issues = [
        createIssue('a', 'same'),
        createIssue('b', 'same'),
      ];

      const deduped = deduplicateIssues(issues);

      expect(deduped).toHaveLength(1);
    });
  });

  describe('Determinism', () => {
    it('produces same fingerprints across multiple calls', () => {
      const input: StableIdInput = {
        checkerName: 'axe',
        ruleId: 'color-contrast',
        url: 'https://example.com/products/123',
        selector: '.btn-primary',
        breakpoint: 'desktop',
        bounds: { x: 100, y: 200, width: 50, height: 30 },
        contentHash: 'abc123',
      };

      const results: string[] = [];
      for (let i = 0; i < 100; i++) {
        results.push(generateStableId(input));
      }

      // All results should be identical
      expect(new Set(results).size).toBe(1);
    });
  });
});
