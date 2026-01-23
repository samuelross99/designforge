/**
 * Test with the EXACT prompt that ClaudeRunner sends
 * Replicates exactly what page-review-agent.ts does
 */
import { spawn } from 'child_process';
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

  // Add JSON instruction - same as PageReviewAgent
  prompt += `

IMPORTANT: Your response MUST be valid JSON matching the PageReviewOutput schema. Do not include any text before or after the JSON object. Start your response with { and end with }.`;

  // Prepend file reference - same as ClaudeRunner.buildArgsResult
  const normalizedPath = screenshotPath.replace(/\\/g, '/');
  const fullPrompt = `@${normalizedPath}\n\n${prompt}`;

  console.log('=== Testing exact ClaudeRunner prompt ===');
  console.log(`Prompt length: ${fullPrompt.length} chars`);
  console.log(`File reference: @${normalizedPath}`);

  // Build args EXACTLY like ClaudeRunner (order: output-format, model, -p -)
  const args = ['--output-format', 'json', '--model', 'sonnet', '-p', '-'];

  // Quote args for Windows like ClaudeRunner does
  const quotedArgs = args.map((arg) =>
    /[\s"&|<>^]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg
  );

  console.log(`Args: ${quotedArgs.join(' ')}`);
  console.log('');

  const child = spawn('claude.cmd', quotedArgs, {
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: true,
    env: { ...process.env, FORCE_COLOR: '0' },
    // NOTE: NOT setting cwd - matching enrichment provider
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

    if (stderr) {
      console.log(`\nstderr: ${stderr.slice(0, 500)}`);
    }

    if (stdout) {
      console.log(`\nstdout (first 1000 chars): ${stdout.slice(0, 1000)}`);
      try {
        const result = JSON.parse(stdout);
        console.log('\n=== Parsed result ===');
        console.log(`  is_error: ${result.is_error}`);
        console.log(`  duration_ms: ${result.duration_ms}`);
        console.log(`  duration_api_ms: ${result.duration_api_ms}`);
        console.log(`  num_turns: ${result.num_turns}`);
        if (result.is_error) {
          console.log(`  error: ${result.result}`);
        } else {
          console.log(`  result preview: ${result.result?.slice(0, 300)}`);
        }
      } catch {
        console.log('Failed to parse JSON');
      }
    }
  });

  child.on('error', (err) => {
    console.error('Spawn error:', err);
  });

  // Write prompt to stdin - same as ClaudeRunner
  child.stdin?.write(fullPrompt);
  child.stdin?.end();
}

main().catch(console.error);
