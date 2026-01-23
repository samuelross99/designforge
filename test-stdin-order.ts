/**
 * Test if argument ORDER matters when using stdin with Claude CLI
 * Compare ClaudeRunner order vs enrichment provider order
 */
import { spawn } from 'child_process';

async function testOrder(name: string, args: string[], prompt: string): Promise<void> {
  console.log(`\n=== ${name} ===`);
  console.log(`Args: ${args.join(' ')}`);
  console.log(`Prompt length: ${prompt.length} chars`);

  return new Promise((resolve) => {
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
      console.log(`Exit code: ${code}`);
      if (stdout) {
        try {
          const result = JSON.parse(stdout);
          console.log(`  is_error: ${result.is_error}`);
          console.log(`  duration_api_ms: ${result.duration_api_ms}`);
          if (result.is_error) {
            console.log(`  error: ${result.result}`);
          } else {
            console.log(`  result preview: ${result.result?.slice(0, 100)}`);
          }
        } catch {
          console.log(`  stdout (raw): ${stdout.slice(0, 200)}`);
        }
      }
      if (stderr) {
        console.log(`  stderr: ${stderr.slice(0, 200)}`);
      }
      resolve();
    });

    child.on('error', (err) => {
      console.error(`  Spawn error: ${err.message}`);
      resolve();
    });

    child.stdin?.write(prompt);
    child.stdin?.end();
  });
}

async function main() {
  const prompt = 'What is 2+2? Reply with just the number.';

  // Order 1: Enrichment provider style (-p first)
  await testOrder(
    'Enrichment style (-p first)',
    ['-p', '-', '--model', 'sonnet', '--output-format', 'json'],
    prompt
  );

  // Order 2: ClaudeRunner style (-p last)
  await testOrder(
    'ClaudeRunner style (-p last)',
    ['--output-format', 'json', '--model', 'sonnet', '-p', '-'],
    prompt
  );

  console.log('\n=== DONE ===');
}

main().catch(console.error);
