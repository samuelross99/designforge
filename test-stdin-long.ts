/**
 * Test with longer prompt to isolate length vs content issue
 */
import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

// Read the actual prompt template
const templatePath = join(
  process.cwd(),
  'designforge/lib/agents/prompts/page-review.md'
);
const template = readFileSync(templatePath, 'utf-8');

// Build the prompt like PageReviewAgent does
const screenshotPath = 'C:/Users/samro/GitHub/agency-website/designforge/qa/evidence/pack-880263d9/home-desktop.png';
let prompt = template
  .replace(/\{\{url\}\}/g, 'http://localhost:3000/')
  .replace(/\{\{breakpoint\}\}/g, 'desktop')
  .replace(/\{\{screenshotPath\}\}/g, screenshotPath)
  .replace(/\{\{pageType\}\}/g, 'landing')
  .replace(/\{\{pageId\}\}/g, 'home-desktop');

// Add the JSON instruction suffix
prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageReviewOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

// Prepend file reference like ClaudeRunner does
const normalizedPath = screenshotPath.replace(/\\/g, '/');
const fullPrompt = `@${normalizedPath}\n\n${prompt}`;

console.log('=== Testing stdin with full-length prompt ===');
console.log(`Prompt length: ${fullPrompt.length} chars`);
console.log(`First 500 chars:\n${fullPrompt.slice(0, 500)}`);
console.log('');
console.log(`Last 200 chars:\n${fullPrompt.slice(-200)}`);
console.log('');

const args = ['--output-format', 'json', '--model', 'sonnet', '-p', '-'];

console.log('Spawning claude.cmd with args:', args.join(' '));

const child = spawn('claude.cmd', args, {
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true,
  env: { ...process.env, FORCE_COLOR: '0' },
});

let stdout = '';
let stderr = '';

child.stdout?.on('data', (data: Buffer) => {
  stdout += data.toString();
});

child.stderr?.on('data', (data: Buffer) => {
  stderr += data.toString();
  console.log('[stderr]', data.toString());
});

child.on('close', (code) => {
  console.log(`\n=== Process exited with code ${code} ===`);
  console.log('stdout length:', stdout.length);
  console.log('stdout preview:', stdout.slice(0, 500));

  // Try to parse and show key fields
  try {
    const result = JSON.parse(stdout);
    console.log('\n=== Parsed Result ===');
    console.log('is_error:', result.is_error);
    console.log('duration_api_ms:', result.duration_api_ms);
    console.log('input_tokens:', result.usage?.input_tokens);
    console.log('result preview:', result.result?.slice?.(0, 300) || result.result);
  } catch (e) {
    console.log('Could not parse JSON response');
  }
});

child.on('error', (error) => {
  console.error('Spawn error:', error);
});

// Write to stdin
console.log('\nWriting to stdin...');
child.stdin?.write(fullPrompt);
child.stdin?.end();
console.log('Stdin closed. Waiting for response...\n');
