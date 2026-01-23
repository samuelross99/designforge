/**
 * Test PageReviewAgent directly
 *
 * This test verifies the PageReviewAgent works correctly in isolation.
 * It loads dotenv to match the pipeline environment.
 */
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables from .env.local - same as pipeline
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

import { PageReviewAgent } from './lib/agents/page-review-agent';

async function main() {
  const screenshotPath = 'C:/Users/samro/GitHub/agency-website/designforge/qa/evidence/pack-9aa5696f/home-desktop.png';

  console.log('=== Testing PageReviewAgent directly ===');
  console.log(`Screenshot: ${screenshotPath}`);

  const agent = new PageReviewAgent({
    verbose: true,
    maxRetries: 0, // No retries for debugging
  });

  const result = await agent.run({
    url: 'http://localhost:3000/',
    breakpoint: 'desktop',
    screenshotPath,
    pageType: 'landing',
  });

  console.log('\n=== Result ===');
  console.log(`success: ${result.success}`);
  console.log(`durationMs: ${result.durationMs}`);

  if (result.error) {
    console.log(`error: ${result.error}`);
  }

  if (result.rawResponse) {
    console.log(`\nrawResponse (first 500 chars): ${result.rawResponse.slice(0, 500)}`);
  }

  if (result.output) {
    console.log('\n=== Output ===');
    console.log(`pageId: ${result.output.pageId}`);
    console.log(`headings count: ${result.output.content.headings.length}`);
    console.log(`strengths count: ${result.output.quality.strengths.length}`);
  }
}

main().catch(console.error);
