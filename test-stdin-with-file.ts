/**
 * Test stdin piping WITH file reference
 * This tests if @path notation works when prompt is passed via stdin
 */
import { spawn } from 'child_process';
import { join } from 'path';

async function main() {
  // Use a real screenshot that exists
  const screenshotPath = 'C:/Users/samro/GitHub/agency-website/designforge/qa/evidence/pack-edaae927/home-desktop.png';

  // Simple prompt with file reference - similar to page review agent
  const prompt = `@${screenshotPath}

Describe this image in 2-3 sentences. What type of website is this?`;

  console.log('=== Testing stdin with @path file reference ===');
  console.log(`Prompt length: ${prompt.length} chars`);
  console.log(`Prompt:\n${prompt}\n`);

  // Match enrichment provider args structure
  const args = [
    '-p', '-',  // "-" tells CLI to read prompt from stdin
    '--model', 'sonnet',
    '--output-format', 'json',
  ];

  console.log(`Command: claude.cmd ${args.join(' ')}`);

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
  });

  child.on('close', (code) => {
    console.log(`\n=== Process exited with code ${code} ===`);
    console.log(`stdout length: ${stdout.length}`);
    console.log(`stderr length: ${stderr.length}`);

    if (stderr) {
      console.log('\nstderr:', stderr.slice(0, 500));
    }

    if (stdout) {
      console.log('\nstdout:', stdout.slice(0, 1000));
      try {
        const result = JSON.parse(stdout);
        console.log('\nParsed result:');
        console.log(`  is_error: ${result.is_error}`);
        console.log(`  duration_ms: ${result.duration_ms}`);
        console.log(`  duration_api_ms: ${result.duration_api_ms}`);
        console.log(`  result: ${result.result?.slice(0, 200)}`);
      } catch (e) {
        console.log('Failed to parse JSON');
      }
    }
  });

  child.on('error', (err) => {
    console.error('Spawn error:', err);
  });

  // Write prompt to stdin
  child.stdin?.write(prompt);
  child.stdin?.end();
}

main().catch(console.error);
