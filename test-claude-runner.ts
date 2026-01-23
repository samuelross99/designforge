/**
 * Test ClaudeRunner directly with the same prompt
 */
import { ClaudeRunner } from './lib/orchestration/claude-runner';
import { readFile } from 'fs/promises';
import { join } from 'path';

async function main() {
  // Read the actual prompt template
  const templatePath = join(process.cwd(), 'designforge/lib/agents/prompts/page-review.md');
  const template = await readFile(templatePath, 'utf-8');

  // Variables - same as what design review uses
  const url = 'http://localhost:3000/';
  const breakpoint = 'desktop';
  const screenshotPath = 'C:/Users/samro/GitHub/agency-website/designforge/qa/evidence/pack-edaae927/home-desktop.png';
  const pageType = 'other';
  const pageId = 'home-desktop';

  // Build the prompt - same as PageReviewAgent.buildPrompt
  let prompt = template
    .replace(/\{\{url\}\}/g, url)
    .replace(/\{\{breakpoint\}\}/g, breakpoint)
    .replace(/\{\{screenshotPath\}\}/g, screenshotPath)
    .replace(/\{\{pageType\}\}/g, pageType)
    .replace(/\{\{pageId\}\}/g, pageId);

  // Add JSON instruction
  prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageReviewOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

  console.log('=== Testing ClaudeRunner directly ===');
  console.log(`Prompt length: ${prompt.length} chars`);
  console.log(`Screenshot: ${screenshotPath}`);

  // Create ClaudeRunner with same config as PageReviewAgent
  const runner = new ClaudeRunner({
    jsonOutput: true,
    defaultTimeoutMs: 300000,
    maxRetries: 0, // No retries for this test
    verbose: true,
  });

  console.log('\n=== Running ClaudeRunner ===\n');

  const result = await runner.run({
    prompt,
    files: [screenshotPath],
    timeoutMs: 300000,
    maxRetries: 0,
  });

  console.log('\n=== Result ===');
  console.log(`success: ${result.success}`);
  console.log(`exitCode: ${result.exitCode}`);
  console.log(`durationMs: ${result.durationMs}`);
  console.log(`timedOut: ${result.timedOut}`);

  if (result.error) {
    console.log(`error: ${result.error}`);
  }

  if (result.stdout) {
    console.log(`\nstdout (first 500 chars): ${result.stdout.slice(0, 500)}`);

    try {
      const json = JSON.parse(result.stdout);
      console.log('\n=== Parsed JSON ===');
      console.log(`  is_error: ${json.is_error}`);
      console.log(`  duration_api_ms: ${json.duration_api_ms}`);
      if (json.is_error) {
        console.log(`  error result: ${json.result}`);
      }
    } catch {
      console.log('Could not parse JSON');
    }
  }

  if (result.stderr) {
    console.log(`\nstderr: ${result.stderr}`);
  }
}

main().catch(console.error);
