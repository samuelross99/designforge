/**
 * DesignForge Commands Module
 *
 * CLI commands for baseline, promote, and other operations.
 *
 * @module designforge/lib/commands
 */

// Export command functions (omit main to avoid conflicts)
export {
  runDesignBaseline,
  type DesignBaselineOptions,
  type DesignBaselineResult,
} from './design-baseline';

export {
  runDesignPromote,
  type DesignPromoteOptions,
  type DesignPromoteResult,
} from './design-promote';

export {
  runDesignAutofix,
  type DesignAutofixOptions,
  type DesignAutofixResult,
} from './design-autofix';

export {
  runValidateSkills,
  type ValidateSkillsOptions,
  type ValidateSkillsResult,
  type ValidationIssue,
  type FileValidationResult,
} from './design-validate-skills';

export {
  runDesignReview,
  type DesignReviewOptions,
  type DesignReviewResult,
} from './design-review';

// Export main functions with unique names for CLI entry points
export { main as designBaselineMain } from './design-baseline';
export { main as designPromoteMain } from './design-promote';
export { main as designAutofixMain } from './design-autofix';
export { main as designValidateSkillsMain } from './design-validate-skills';
export { main as designReviewMain } from './design-review';
