/**
 * Minimal test to debug stdin piping to Claude CLI
 */
import { spawn } from 'child_process';

const prompt = `@C:/Users/samro/GitHub/agency-website/designforge/qa/evidence/pack-880263d9/home-desktop.png

You are analyzing a screenshot. Just respond with: "I can see the screenshot."

Respond in JSON format:
{
  "message": "I can see the screenshot."
}`;

console.log('=== Testing stdin piping to Claude CLI ===');
console.log(`Prompt length: ${prompt.length}`);
console.log(`Prompt preview: ${prompt.slice(0, 200)}`);
console.log('');

const args = ['--output-format', 'json', '--model', 'sonnet', '-p', '-'];

console.log('Spawning claude.cmd with args:', args.join(' '));
console.log('');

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
  console.log('stdout:', stdout.slice(0, 1000));
  if (stderr) {
    console.log('stderr:', stderr);
  }

  // Try to parse and show key fields
  try {
    const result = JSON.parse(stdout);
    console.log('\n=== Parsed Result ===');
    console.log('is_error:', result.is_error);
    console.log('result:', result.result?.slice?.(0, 200) || result.result);
    console.log('duration_api_ms:', result.duration_api_ms);
    console.log('input_tokens:', result.usage?.input_tokens);
  } catch (e) {
    console.log('Could not parse JSON response');
  }
});

child.on('error', (error) => {
  console.error('Spawn error:', error);
});

// Write to stdin
console.log('Writing to stdin...');
child.stdin?.write(prompt);
child.stdin?.end();
console.log('Stdin closed. Waiting for response...\n');
