/**
 * DesignForge Stable ID Generator
 *
 * Generates deterministic stable IDs for issues using tiered fingerprints.
 * This allows consistent identification of issues across runs.
 *
 * Fingerprint Tiers:
 * - Tier 1 (Coarsest): checker + ruleId + urlPattern - Same issue type on similar pages
 * - Tier 2 (Medium): Tier 1 + selector + breakpoint - Same element across runs
 * - Tier 3 (Finest): Tier 2 + bounds/contentHash - Exact match including position
 *
 * @module designforge/lib/core/stable-id
 */

import { createHash } from 'crypto';
import type { StableIdInput, TieredFingerprint, DetectedIssue } from '../types/checkers';

// Re-export for convenience
export type { StableIdInput };

/**
 * Normalize a URL to a pattern for Tier 1 fingerprinting.
 *
 * Converts specific URLs to patterns that group similar pages.
 * Replaces numeric path segments with wildcards.
 * Query params and hash fragments are stripped.
 *
 * @param url - Full URL to normalize
 * @returns Normalized URL pattern
 */
export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    let pathname = parsed.pathname;

    // Remove trailing slash for consistency (unless it's just /)
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }

    // Replace UUID-like segments with wildcards FIRST (before numeric)
    // /items/550e8400-e29b-41d4-a716-446655440000 → /items/*
    pathname = pathname.replace(
      /\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi,
      '/*'
    );

    // Replace hash-like segments (32+ hex chars) with wildcards
    // /docs/abc123def456... → /docs/*
    pathname = pathname.replace(/\/[a-f0-9]{32,}/gi, '/*');

    // Replace numeric segments with wildcards LAST
    // /products/123 → /products/*
    pathname = pathname.replace(/\/\d+/g, '/*');

    // Return origin + normalized pathname (no query/hash)
    return `${parsed.origin}${pathname}`;
  } catch {
    // If URL parsing fails, return the original
    return url;
  }
}

/**
 * Extract URL pattern from a full URL.
 * Similar to normalizeUrl but returns just the path pattern without origin.
 *
 * @param url - Full URL to extract pattern from
 * @returns Path pattern (e.g., '/products/*')
 */
export function extractUrlPattern(url: string): string {
  try {
    const parsed = new URL(url);
    let pathname = parsed.pathname;

    // Remove trailing slash for consistency
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }

    // Replace dynamic segments with wildcards (UUID first, then hash, then numeric)
    pathname = pathname.replace(
      /\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi,
      '/*'
    );
    pathname = pathname.replace(/\/[a-f0-9]{32,}/gi, '/*');
    pathname = pathname.replace(/\/\d+/g, '/*');

    return pathname || '/';
  } catch {
    return '/';
  }
}

/**
 * Generate a SHA-256 hash of the input string.
 *
 * @param input - String to hash
 * @returns Hex-encoded hash
 */
function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Generate a short hash (first 16 characters) for IDs.
 *
 * @param input - String to hash
 * @returns Short hex-encoded hash
 */
function shortHash(input: string): string {
  return sha256(input).substring(0, 16);
}

/**
 * Generate Tier 1 fingerprint (coarsest).
 *
 * Components: checker + ruleId + urlPattern
 * Use case: Identify same type of issue on similar pages
 *
 * @param input - Stable ID input
 * @returns Tier 1 fingerprint
 */
export function generateTier1Fingerprint(input: StableIdInput): string {
  const urlPattern = extractUrlPattern(input.url);
  const components = [input.checkerName, input.ruleId, urlPattern];
  return `t1-${shortHash(components.join('::'))}`;
}

/**
 * Generate Tier 2 fingerprint (medium).
 *
 * Components: Tier 1 + selector/xpath + breakpoint
 * Use case: Identify same element across different runs
 *
 * @param input - Stable ID input
 * @returns Tier 2 fingerprint
 */
export function generateTier2Fingerprint(input: StableIdInput): string {
  const tier1Base = [
    input.checkerName,
    input.ruleId,
    extractUrlPattern(input.url),
  ];

  const tier2Components = [
    ...tier1Base,
    input.selector || '',
    input.xpath || '',
    input.breakpoint || 'any',
  ];

  return `t2-${shortHash(tier2Components.join('::'))}`;
}

/**
 * Generate Tier 3 fingerprint (finest).
 *
 * Components: Tier 2 + bounds + contentHash
 * Use case: Exact match including position and content
 *
 * @param input - Stable ID input
 * @returns Tier 3 fingerprint
 */
export function generateTier3Fingerprint(input: StableIdInput): string {
  const tier1Base = [
    input.checkerName,
    input.ruleId,
    extractUrlPattern(input.url),
  ];

  const tier2Base = [
    ...tier1Base,
    input.selector || '',
    input.xpath || '',
    input.breakpoint || 'any',
  ];

  // Add bounds if available
  const boundsStr = input.bounds
    ? `${input.bounds.x}-${input.bounds.y}-${input.bounds.width}-${input.bounds.height}`
    : '';

  const tier3Components = [
    ...tier2Base,
    boundsStr,
    input.contentHash || '',
  ];

  return `t3-${shortHash(tier3Components.join('::'))}`;
}

/**
 * Generate all three tiers of fingerprints.
 *
 * @param input - Stable ID input
 * @returns Tiered fingerprints object
 */
export function generateTieredFingerprints(input: StableIdInput): TieredFingerprint {
  return {
    tier1: generateTier1Fingerprint(input),
    tier2: generateTier2Fingerprint(input),
    tier3: generateTier3Fingerprint(input),
  };
}

/**
 * Generate a stable ID for an issue.
 * By default, uses Tier 2 fingerprint as the stable ID.
 *
 * @param input - Stable ID input
 * @param tier - Which tier to use for the stable ID (default: 'tier2')
 * @returns Stable ID string
 */
export function generateStableId(
  input: StableIdInput,
  tier: 'tier1' | 'tier2' | 'tier3' = 'tier2'
): string {
  switch (tier) {
    case 'tier1':
      return generateTier1Fingerprint(input);
    case 'tier2':
      return generateTier2Fingerprint(input);
    case 'tier3':
      return generateTier3Fingerprint(input);
  }
}

/**
 * Compare two issues to determine if they are the same at a given tier.
 *
 * @param a - First issue
 * @param b - Second issue
 * @param tier - Fingerprint tier to use for comparison
 * @returns True if issues match at the specified tier
 */
export function isSameIssue(
  a: DetectedIssue,
  b: DetectedIssue,
  tier: 'tier1' | 'tier2' | 'tier3' = 'tier2'
): boolean {
  return a.fingerprints[tier] === b.fingerprints[tier];
}

/**
 * Compare two issues using all three tiers.
 *
 * @param a - First issue
 * @param b - Second issue
 * @returns Object with match status for each tier
 */
export function compareIssues(
  a: DetectedIssue,
  b: DetectedIssue
): { tier1: boolean; tier2: boolean; tier3: boolean } {
  return {
    tier1: a.fingerprints.tier1 === b.fingerprints.tier1,
    tier2: a.fingerprints.tier2 === b.fingerprints.tier2,
    tier3: a.fingerprints.tier3 === b.fingerprints.tier3,
  };
}

/**
 * Find matching issues from a list using fingerprint matching.
 *
 * @param issue - Issue to find matches for
 * @param candidates - List of candidate issues
 * @param tier - Fingerprint tier to use for matching
 * @returns Matching issues
 */
export function findMatchingIssues(
  issue: DetectedIssue,
  candidates: DetectedIssue[],
  tier: 'tier1' | 'tier2' | 'tier3' = 'tier2'
): DetectedIssue[] {
  const fingerprint = issue.fingerprints[tier];
  return candidates.filter((c) => c.fingerprints[tier] === fingerprint);
}

/**
 * Check if an issue matches any accepted issue.
 *
 * @param issue - Issue to check
 * @param acceptedList - List of accepted issue fingerprints with their tiers
 * @returns True if the issue is accepted
 */
export function isIssueAccepted(
  issue: DetectedIssue,
  acceptedList: Array<{ tier: 'tier1' | 'tier2' | 'tier3'; fingerprint: string }>
): boolean {
  return acceptedList.some((accepted) => {
    return issue.fingerprints[accepted.tier] === accepted.fingerprint;
  });
}

/**
 * Group issues by their Tier 1 fingerprint.
 * Useful for aggregating similar issues across pages.
 *
 * @param issues - List of issues to group
 * @returns Map of Tier 1 fingerprint to issues
 */
export function groupIssuesByTier1(
  issues: DetectedIssue[]
): Map<string, DetectedIssue[]> {
  const groups = new Map<string, DetectedIssue[]>();

  for (const issue of issues) {
    const key = issue.fingerprints.tier1;
    const group = groups.get(key) || [];
    group.push(issue);
    groups.set(key, group);
  }

  return groups;
}

/**
 * Deduplicate issues by fingerprint tier.
 *
 * @param issues - List of issues to deduplicate
 * @param tier - Fingerprint tier to use for deduplication
 * @returns Deduplicated issues (first occurrence kept)
 */
export function deduplicateIssues(
  issues: DetectedIssue[],
  tier: 'tier1' | 'tier2' | 'tier3' = 'tier2'
): DetectedIssue[] {
  const seen = new Set<string>();
  const result: DetectedIssue[] = [];

  for (const issue of issues) {
    const fingerprint = issue.fingerprints[tier];
    if (!seen.has(fingerprint)) {
      seen.add(fingerprint);
      result.push(issue);
    }
  }

  return result;
}
