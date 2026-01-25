#!/usr/bin/env npx tsx
/**
 * Clone Visual Validation Test Script
 *
 * Manual validation script to compare an original URL with a clone URL
 * and generate similarity reports with diff images.
 *
 * Usage:
 *   npx tsx scripts/test-clone-validation.ts [originalUrl] [cloneUrl]
 *
 * Examples:
 *   npx tsx scripts/test-clone-validation.ts https://www.corica.com http://localhost:3000
 *   npx tsx scripts/test-clone-validation.ts https://example.com http://localhost:3001 --breakpoints=desktop,mobile
 *
 * Options:
 *   --breakpoints=desktop,mobile,tablet  Breakpoints to test (default: desktop)
 *   --threshold=0.3                      Diff threshold 0-1 (default: 0.3)
 *   --output=/path/to/output            Output directory (default: /tmp/clone-validation)
 *   --help                              Show help message
 *
 * @module designforge/scripts/test-clone-validation
 */

import {
  CloneVisualValidator,
  formatValidationReport,
  type BreakpointName,
  type ValidationOptions,
} from '../lib/clone/validation/clone-visual-validator';

// =============================================================================
// CLI Parsing
// =============================================================================

interface CLIOptions {
  originalUrl: string;
  cloneUrl: string;
  breakpoints: BreakpointName[];
  threshold: number;
  outputDir: string;
  help: boolean;
}

function parseArgs(): CLIOptions {
  const args = process.argv.slice(2);
  const options: CLIOptions = {
    originalUrl: '',
    cloneUrl: '',
    breakpoints: ['desktop'],
    threshold: 0.3,
    outputDir: '/tmp/clone-validation',
    help: false,
  };

  const positional: string[] = [];

  for (const arg of args) {
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg.startsWith('--breakpoints=')) {
      const value = arg.split('=')[1];
      options.breakpoints = value.split(',').filter(b =>
        ['mobile', 'tablet', 'desktop'].includes(b)
      ) as BreakpointName[];
    } else if (arg.startsWith('--threshold=')) {
      options.threshold = parseFloat(arg.split('=')[1]);
    } else if (arg.startsWith('--output=')) {
      options.outputDir = arg.split('=')[1];
    } else if (!arg.startsWith('-')) {
      positional.push(arg);
    }
  }

  if (positional.length >= 1) {
    options.originalUrl = positional[0];
  }
  if (positional.length >= 2) {
    options.cloneUrl = positional[1];
  }

  return options;
}

function printHelp(): void {
  console.log(`
Clone Visual Validation Test Script

Compares screenshots between an original website and a cloned version,
generating similarity reports and visual diff images.

Usage:
  npx tsx scripts/test-clone-validation.ts [originalUrl] [cloneUrl] [options]

Arguments:
  originalUrl    URL of the original website (e.g., https://www.example.com)
  cloneUrl       URL of the cloned website (e.g., http://localhost:3000)

Options:
  --breakpoints=LIST    Comma-separated breakpoints to test (default: desktop)
                        Valid values: desktop, tablet, mobile
  --threshold=NUM       Diff threshold 0-1, lower is stricter (default: 0.3)
  --output=PATH         Directory to save screenshots and diffs
                        (default: /tmp/clone-validation)
  --help, -h            Show this help message

Examples:
  # Compare corica.com with local clone
  npx tsx scripts/test-clone-validation.ts https://www.corica.com http://localhost:3000

  # Test multiple breakpoints with stricter threshold
  npx tsx scripts/test-clone-validation.ts https://example.com http://localhost:3001 \\
    --breakpoints=desktop,mobile --threshold=0.2

  # Save results to custom directory
  npx tsx scripts/test-clone-validation.ts https://example.com http://localhost:3000 \\
    --output=/path/to/validation-results

Output:
  The script will save to the output directory:
  - original-{breakpoint}-{timestamp}.png  Original website screenshot
  - clone-{breakpoint}-{timestamp}.png     Clone website screenshot
  - diff-{breakpoint}-{timestamp}.png      Visual diff (magenta = differences)

  Console output includes:
  - Overall similarity percentage
  - Per-breakpoint results
  - Pass/fail status based on threshold
`);
}

// =============================================================================
// Main
// =============================================================================

async function main(): Promise<void> {
  const options = parseArgs();

  if (options.help) {
    printHelp();
    process.exit(0);
  }

  if (!options.originalUrl || !options.cloneUrl) {
    console.error('Error: Both originalUrl and cloneUrl are required.\n');
    printHelp();
    process.exit(1);
  }

  console.log('='.repeat(60));
  console.log('Clone Visual Validation Test');
  console.log('='.repeat(60));
  console.log('');
  console.log(`Original URL: ${options.originalUrl}`);
  console.log(`Clone URL:    ${options.cloneUrl}`);
  console.log(`Breakpoints:  ${options.breakpoints.join(', ')}`);
  console.log(`Threshold:    ${(options.threshold * 100).toFixed(0)}% max diff`);
  console.log(`Output Dir:   ${options.outputDir}`);
  console.log('');

  const validator = new CloneVisualValidator();

  try {
    console.log('Starting validation...\n');

    const validationOptions: ValidationOptions = {
      breakpoints: options.breakpoints,
      threshold: options.threshold,
      outputDir: options.outputDir,
      saveScreenshots: true,
      waitAfterLoad: 3000,
    };

    const result = await validator.validate(
      options.originalUrl,
      options.cloneUrl,
      validationOptions
    );

    // Print detailed report
    console.log('\n');
    console.log(formatValidationReport(result));

    // Print summary
    console.log('\n' + '='.repeat(60));
    if (result.passed) {
      console.log('VALIDATION PASSED');
    } else {
      console.log('VALIDATION FAILED');
    }
    console.log('='.repeat(60));

    console.log(`\nScreenshots saved to: ${options.outputDir}`);
    console.log('');

    // Exit with appropriate code
    process.exit(result.passed ? 0 : 1);

  } catch (error) {
    console.error('\nValidation error:', error);
    process.exit(1);
  } finally {
    await validator.close();
  }
}

// Run
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
