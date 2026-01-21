/**
 * DesignForge Claude Runner
 *
 * Wrapper for invoking Claude Code CLI via subprocess with:
 * - Structured JSON output capture
 * - File references via @path notation
 * - Permission mode configuration
 * - Timeouts and exponential backoff retries
 *
 * @module designforge/lib/orchestration/claude-runner
 */

import { spawn, ChildProcess, SpawnOptions } from "child_process";
import { EventEmitter } from "events";

// =============================================================================
// Types
// =============================================================================

/**
 * Permission mode for Claude Code execution.
 */
export type PermissionMode =
  | "default" // Normal interactive mode
  | "accept-edits" // Auto-accept file edits
  | "plan" // Plan mode only
  | "dangerously-skip-permissions"; // Skip all permission checks

/**
 * Rate limiting configuration options
 */
export interface RateLimitConfig {
  /** Maximum concurrent requests (default: 3) */
  maxConcurrent?: number;
  /** Minimum delay between requests in ms (default: 1000) */
  minDelayMs?: number;
  /** Maximum retry attempts on rate limit errors (default: 5) */
  maxRetries?: number;
  /** Initial backoff delay in ms (default: 2000) */
  initialBackoffMs?: number;
  /** Maximum backoff delay in ms (default: 60000) */
  maxBackoffMs?: number;
  /** Disable rate limiting entirely (not recommended) */
  disabled?: boolean;
}

/**
 * Configuration for the Claude runner.
 */
export interface ClaudeRunnerConfig {
  /** Path to claude CLI executable (default: 'claude') */
  claudePath?: string;
  /** Working directory for execution */
  cwd?: string;
  /** Environment variables to pass */
  env?: Record<string, string>;
  /** Default timeout in milliseconds (default: 300000 = 5 min) */
  defaultTimeoutMs?: number;
  /** Maximum retries (default: 3) */
  maxRetries?: number;
  /** Base delay for exponential backoff in ms (default: 1000) */
  baseRetryDelayMs?: number;
  /** Maximum delay between retries in ms (default: 30000) */
  maxRetryDelayMs?: number;
  /** Permission mode (default: 'default') */
  permissionMode?: PermissionMode;
  /** Whether to output in JSON format (default: true) */
  jsonOutput?: boolean;
  /** Model to use (optional, uses default if not specified) */
  model?: string;
  /** System prompt file path (optional, for --system-prompt flag with file) */
  systemPromptPath?: string;
  /** System prompt text (optional, inline system prompt) */
  systemPrompt?: string;
  /** Enable verbose progress logging (default: false) */
  verbose?: boolean;
  /** Progress callback interval in ms (default: 10000 = 10s) */
  progressIntervalMs?: number;
  /** Rate limiting configuration (from ClaudeCodeProvider pattern) */
  rateLimiting?: RateLimitConfig;
}

/**
 * Options for a single Claude execution.
 */
export interface ClaudeRunOptions {
  /** The prompt to send to Claude */
  prompt: string;
  /** Files to reference via @path notation */
  files?: string[];
  /** Override timeout for this run */
  timeoutMs?: number;
  /** Override retries for this run */
  maxRetries?: number;
  /** Override permission mode for this run */
  permissionMode?: PermissionMode;
  /** Override system prompt for this run (inline text) */
  systemPrompt?: string;
  /** Additional CLI arguments */
  additionalArgs?: string[];
  /** Whether to stream output (default: false) */
  stream?: boolean;
  /** Callback for streaming stdout */
  onStdout?: (data: string) => void;
  /** Callback for streaming stderr */
  onStderr?: (data: string) => void;
}

/**
 * Usage statistics for monitoring and debugging.
 * Tracks call counts, durations, retries, and errors.
 */
export interface ClaudeRunnerUsageStats {
  /** Total number of run() calls */
  totalCalls: number;
  /** Number of successful calls */
  successfulCalls: number;
  /** Number of failed calls */
  failedCalls: number;
  /** Total duration across all calls (ms) */
  totalDurationMs: number;
  /** Total number of retries (both transient and rate limit) */
  totalRetries: number;
  /** Number of times rate limiting was triggered */
  rateLimitHits: number;
  /** Number of timeouts */
  timeouts: number;
  /** Average duration per call (ms) */
  averageDurationMs: number;
  /** Timestamp of first call */
  firstCallAt?: Date;
  /** Timestamp of last call */
  lastCallAt?: Date;
}

/**
 * Rate limiter status for monitoring.
 */
export interface RateLimiterStatus {
  /** Available semaphore permits */
  availableSlots: number;
  /** Number of requests waiting for a slot */
  queueLength: number;
  /** Maximum concurrent slots */
  maxConcurrent: number;
  /** Time since last request (ms) */
  timeSinceLastRequestMs: number;
}

/**
 * Result of a Claude execution.
 */
export interface ClaudeRunResult {
  /** Whether the execution was successful */
  success: boolean;
  /** Exit code from the process */
  exitCode: number | null;
  /** Standard output */
  stdout: string;
  /** Standard error output */
  stderr: string;
  /** Parsed JSON output (if jsonOutput was enabled) */
  json?: unknown;
  /** Extracted thinking content from <thinking> blocks (if present) */
  thinking?: string;
  /** Error message if failed */
  error?: string;
  /** Duration in milliseconds */
  durationMs: number;
  /** Number of retries attempted */
  retryCount: number;
  /** Whether the execution timed out */
  timedOut: boolean;
  /** Signal that terminated the process (if killed) */
  signal?: string;
}

// =============================================================================
// Constants
// =============================================================================

// Get the correct Claude CLI command for the platform
// On Windows, we need to use 'claude.cmd' to find it in PATH
const CLAUDE_COMMAND = process.platform === "win32" ? "claude.cmd" : "claude";

// Windows has a command line length limit of ~8192 characters
// Use stdin for prompts longer than this threshold to avoid errors
// This matches the enrichment provider's approach
const MAX_CMDLINE_PROMPT_LENGTH = 6000;

// =============================================================================
// Rate Limiting Configuration (from ClaudeCodeProvider)
// =============================================================================

/**
 * Default rate limiting settings based on Claude API best practices
 * - Max 3-4 concurrent requests to stay well under typical limits
 * - Exponential backoff starting at 2s, max 60s
 * - Up to 5 retries for transient rate limit errors
 */
const DEFAULT_RATE_LIMIT_CONFIG = {
  maxConcurrent: 3, // Max concurrent CLI sessions
  minDelayBetweenRequests: 1000, // Minimum 1s between requests (ms)
  maxRetries: 5, // Max retry attempts on rate limit errors
  initialBackoffMs: 2000, // Initial backoff delay (2s)
  maxBackoffMs: 60000, // Maximum backoff delay (60s)
  backoffMultiplier: 2, // Exponential multiplier
  jitterFactor: 0.3, // Random jitter factor (0-1)
};

// =============================================================================
// Semaphore for Concurrency Control (from ClaudeCodeProvider)
// =============================================================================

/**
 * Simple semaphore for limiting concurrent operations.
 * Used to prevent overwhelming the Claude CLI with too many parallel requests.
 */
class Semaphore {
  private permits: number;
  private waiting: Array<() => void> = [];

  constructor(permits: number) {
    this.permits = permits;
  }

  async acquire(): Promise<void> {
    if (this.permits > 0) {
      this.permits--;
      return;
    }

    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
    });
  }

  release(): void {
    this.permits++;
    const next = this.waiting.shift();
    if (next) {
      this.permits--;
      next();
    }
  }

  get available(): number {
    return this.permits;
  }

  get queueLength(): number {
    return this.waiting.length;
  }
}

// Global semaphore shared by all ClaudeRunner instances
let globalSemaphore: Semaphore | null = null;
let lastRequestTime = 0;

/**
 * Get or create the global semaphore
 */
function getGlobalSemaphore(maxConcurrent: number): Semaphore {
  if (!globalSemaphore) {
    globalSemaphore = new Semaphore(maxConcurrent);
  }
  return globalSemaphore;
}

/**
 * Update the global semaphore with new concurrency limit
 */
export function setGlobalConcurrencyLimit(limit: number): void {
  globalSemaphore = new Semaphore(limit);
}

// =============================================================================
// Rate Limit Utilities
// =============================================================================

/**
 * Check if an error indicates a rate limit that should be retried
 */
function isRateLimitError(errorText: string): boolean {
  const lower = errorText.toLowerCase();
  return (
    lower.includes("rate limit") ||
    lower.includes("429") ||
    lower.includes("too many requests") ||
    lower.includes("credit balance is too low") ||
    lower.includes("overloaded")
  );
}

/**
 * Calculate backoff delay with exponential growth and jitter
 */
function calculateBackoff(
  attempt: number,
  initialMs: number,
  maxMs: number,
  multiplier: number,
  jitterFactor: number
): number {
  // Exponential backoff: initialMs * multiplier^attempt
  const exponentialDelay = initialMs * Math.pow(multiplier, attempt);

  // Cap at maximum
  const cappedDelay = Math.min(exponentialDelay, maxMs);

  // Add jitter to prevent thundering herd
  const jitter = cappedDelay * jitterFactor * Math.random();

  return Math.floor(cappedDelay + jitter);
}

// =============================================================================
// Default Configuration
// =============================================================================

const DEFAULT_CONFIG: Required<ClaudeRunnerConfig> = {
  claudePath: CLAUDE_COMMAND,
  cwd: process.cwd(),
  env: {},
  defaultTimeoutMs: 300000, // 5 minutes
  maxRetries: 3,
  baseRetryDelayMs: 1000,
  maxRetryDelayMs: 30000,
  permissionMode: "default",
  jsonOutput: true,
  model: "sonnet", // Default to sonnet for consistent behavior with enrichment system
  systemPromptPath: "",
  systemPrompt: "",
  verbose: false,
  progressIntervalMs: 10000, // Log progress every 10s
  rateLimiting: {}, // Use DEFAULT_RATE_LIMIT_CONFIG values
};

// =============================================================================
// Claude Runner Class
// =============================================================================

/**
 * Claude Code CLI runner with retry, timeout, and rate limiting support.
 */
export class ClaudeRunner extends EventEmitter {
  private config: Required<ClaudeRunnerConfig>;
  private activeProcess: ChildProcess | null = null;
  private rateLimitConfig: typeof DEFAULT_RATE_LIMIT_CONFIG;
  private stats: ClaudeRunnerUsageStats;

  constructor(config: ClaudeRunnerConfig = {}) {
    super();
    this.config = { ...DEFAULT_CONFIG, ...config };

    // Merge rate limit config with defaults
    this.rateLimitConfig = {
      maxConcurrent: config.rateLimiting?.maxConcurrent ?? DEFAULT_RATE_LIMIT_CONFIG.maxConcurrent,
      minDelayBetweenRequests:
        config.rateLimiting?.minDelayMs ?? DEFAULT_RATE_LIMIT_CONFIG.minDelayBetweenRequests,
      maxRetries: config.rateLimiting?.maxRetries ?? DEFAULT_RATE_LIMIT_CONFIG.maxRetries,
      initialBackoffMs:
        config.rateLimiting?.initialBackoffMs ?? DEFAULT_RATE_LIMIT_CONFIG.initialBackoffMs,
      maxBackoffMs: config.rateLimiting?.maxBackoffMs ?? DEFAULT_RATE_LIMIT_CONFIG.maxBackoffMs,
      backoffMultiplier: DEFAULT_RATE_LIMIT_CONFIG.backoffMultiplier,
      jitterFactor: DEFAULT_RATE_LIMIT_CONFIG.jitterFactor,
    };

    // Initialize global semaphore if needed
    getGlobalSemaphore(this.rateLimitConfig.maxConcurrent);

    // Initialize usage stats
    this.stats = this.createEmptyStats();
  }

  /**
   * Create empty usage stats object.
   */
  private createEmptyStats(): ClaudeRunnerUsageStats {
    return {
      totalCalls: 0,
      successfulCalls: 0,
      failedCalls: 0,
      totalDurationMs: 0,
      totalRetries: 0,
      rateLimitHits: 0,
      timeouts: 0,
      averageDurationMs: 0,
    };
  }

  /**
   * Run Claude Code with the given prompt and options.
   *
   * If rate limiting is enabled (default), wraps execution with:
   * - Semaphore-based concurrency control
   * - Minimum delay between requests
   * - Automatic retry on rate limit errors with exponential backoff
   */
  async run(options: ClaudeRunOptions): Promise<ClaudeRunResult> {
    // Track first and last call timestamps
    const now = new Date();
    if (!this.stats.firstCallAt) {
      this.stats.firstCallAt = now;
    }
    this.stats.lastCallAt = now;
    this.stats.totalCalls++;

    const rateLimitDisabled = this.config.rateLimiting?.disabled === true;

    // Use rate limiting unless explicitly disabled
    let result: ClaudeRunResult;
    if (!rateLimitDisabled) {
      result = await this.runWithRateLimiting(options);
    } else {
      // Direct execution without rate limiting
      result = await this.runDirect(options);
    }

    // Update stats based on result
    this.updateStatsFromResult(result);

    return result;
  }

  /**
   * Update usage stats from a completed run result.
   */
  private updateStatsFromResult(result: ClaudeRunResult): void {
    this.stats.totalDurationMs += result.durationMs;
    this.stats.totalRetries += result.retryCount;

    if (result.success) {
      this.stats.successfulCalls++;
    } else {
      this.stats.failedCalls++;
    }

    if (result.timedOut) {
      this.stats.timeouts++;
    }

    // Recalculate average
    this.stats.averageDurationMs =
      this.stats.totalCalls > 0
        ? Math.round(this.stats.totalDurationMs / this.stats.totalCalls)
        : 0;
  }

  /**
   * Run with rate limiting wrapper (semaphore + backoff)
   */
  private async runWithRateLimiting(options: ClaudeRunOptions): Promise<ClaudeRunResult> {
    const semaphore = getGlobalSemaphore(this.rateLimitConfig.maxConcurrent);
    const {
      maxRetries,
      initialBackoffMs,
      maxBackoffMs,
      backoffMultiplier,
      jitterFactor,
      minDelayBetweenRequests,
    } = this.rateLimitConfig;

    let rateLimitRetryCount = 0;

    while (rateLimitRetryCount <= maxRetries) {
      // Acquire semaphore slot (wait if all slots are in use)
      await semaphore.acquire();

      try {
        // Enforce minimum delay between requests
        const now = Date.now();
        const timeSinceLastRequest = now - lastRequestTime;
        if (timeSinceLastRequest < minDelayBetweenRequests) {
          await this.sleep(minDelayBetweenRequests - timeSinceLastRequest);
        }
        lastRequestTime = Date.now();

        // Execute the actual run
        const result = await this.runDirect(options);

        // Check if the result indicates a rate limit error
        if (!result.success && isRateLimitError(result.error ?? result.stderr)) {
          // Track rate limit hit in stats
          this.stats.rateLimitHits++;

          if (rateLimitRetryCount < maxRetries) {
            const backoffMs = calculateBackoff(
              rateLimitRetryCount,
              initialBackoffMs,
              maxBackoffMs,
              backoffMultiplier,
              jitterFactor
            );
            console.log(
              `[ClaudeRunner] Rate limit hit, retrying in ${backoffMs}ms (attempt ${rateLimitRetryCount + 1}/${maxRetries + 1})`
            );
            this.emit("rateLimit", { attempt: rateLimitRetryCount, backoffMs });
            semaphore.release();
            await this.sleep(backoffMs);
            rateLimitRetryCount++;
            continue;
          }
          // Max retries exceeded, return the error result
          return result;
        }

        // Success or non-rate-limit error
        return result;
      } finally {
        semaphore.release();
      }
    }

    // This shouldn't be reached, but return error if it is
    return {
      success: false,
      exitCode: null,
      stdout: "",
      stderr: "",
      error: "Max rate limit retries exceeded",
      durationMs: 0,
      retryCount: rateLimitRetryCount,
      timedOut: false,
    };
  }

  /**
   * Run Claude Code directly without rate limiting wrapper.
   * Still includes the original retry logic for transient errors.
   */
  private async runDirect(options: ClaudeRunOptions): Promise<ClaudeRunResult> {
    const maxRetries = options.maxRetries ?? this.config.maxRetries;
    let lastResult: ClaudeRunResult | null = null;
    let retryCount = 0;

    while (retryCount <= maxRetries) {
      if (retryCount > 0) {
        const delay = this.calculateRetryDelay(retryCount);
        this.emit("retry", { attempt: retryCount, delay });
        await this.sleep(delay);
      }

      lastResult = await this.executeOnce(options, retryCount);

      if (lastResult.success || lastResult.timedOut) {
        // Success or timeout (no point retrying timeouts)
        return lastResult;
      }

      // Don't retry rate limit errors here (handled by runWithRateLimiting)
      if (isRateLimitError(lastResult.error ?? lastResult.stderr)) {
        return lastResult;
      }

      retryCount++;
    }

    // Return the last failed result
    return lastResult!;
  }

  /**
   * Execute Claude Code once without retries.
   */
  private async executeOnce(
    options: ClaudeRunOptions,
    retryCount: number
  ): Promise<ClaudeRunResult> {
    const startTime = Date.now();
    const timeoutMs = options.timeoutMs ?? this.config.defaultTimeoutMs;
    const { args, prompt, useStdin, prependSystemToStdin, systemPromptForStdin } =
      this.buildArgsResult(options);

    return new Promise((resolve) => {
      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let timeoutId: NodeJS.Timeout | null = null;
      let progressId: NodeJS.Timeout | null = null;

      // Use 'pipe' for stdin when we need to send long prompts
      // Use 'ignore' for stdin when prompt is passed as argument
      const stdinMode = useStdin ? "pipe" : "ignore";
      const isWindows = process.platform === "win32";

      // On Windows, pre-quote arguments containing special characters
      // This matches ClaudeSubprocessExecutor's approach for shell execution
      // Include \r\n to catch newlines that need quoting
      const quotedArgs = isWindows
        ? args.map((arg) => (/[\s"&|<>^\r\n]/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg))
        : args;

      // IMPORTANT: Do NOT set cwd - let it inherit from parent process
      // Setting cwd explicitly can cause issues with path resolution on Windows
      // The enrichment provider does not set cwd and it works correctly
      //
      // CRITICAL: Unset ANTHROPIC_API_KEY to prevent Claude CLI from using it
      // Claude CLI should use its own OAuth authentication, not an API key.
      // If ANTHROPIC_API_KEY is set (e.g., from .env.local for other purposes),
      // Claude CLI will try to use it and may fail with "Credit balance is too low"
      // if that key has insufficient credits.
      const envWithoutApiKey: Record<string, string | undefined> = {
        ...process.env,
        ...this.config.env,
        FORCE_COLOR: "0",
      };
      delete envWithoutApiKey.ANTHROPIC_API_KEY;

      const spawnOptions: SpawnOptions = {
        env: envWithoutApiKey as NodeJS.ProcessEnv,
        shell: isWindows,
        stdio: [stdinMode, "pipe", "pipe"],
      };

      this.emit("start", { args: quotedArgs, retryCount, useStdin });

      // Debug: always log command info on first attempt
      if (retryCount === 0 || this.config.verbose) {
        console.log(`[ClaudeRunner] Command: ${this.config.claudePath}`);
        console.log(`[ClaudeRunner] Args count: ${quotedArgs.length}`);
        console.log(`[ClaudeRunner] Prompt length: ${prompt.length} chars (stdin: ${useStdin})`);
        console.log(`[ClaudeRunner] Windows arg quoting: ${isWindows}`);
        console.log(
          `[ClaudeRunner] Arg lengths: ${quotedArgs.map((a, i) => `[${i}]=${a.length}`).join(", ")}`
        );
        if (this.config.verbose) {
          console.log(
            `[ClaudeRunner] Args preview:`,
            quotedArgs
              .map((a, i) => `  [${i}]: ${a.slice(0, 200)}${a.length > 200 ? "..." : ""}`)
              .join("\n")
          );
        }
      }
      if (retryCount > 0) {
        console.log(`[ClaudeRunner] Retry attempt ${retryCount}`);
      }

      // Verbose logging helper
      const logProgress = () => {
        if (this.config.verbose) {
          const elapsed = Math.round((Date.now() - startTime) / 1000);
          const remaining = Math.round((timeoutMs - (Date.now() - startTime)) / 1000);
          console.log(
            `[ClaudeRunner] Progress: ${elapsed}s elapsed, ${remaining}s until timeout...`
          );
          this.emit("progress", { elapsed, remaining, hasOutput: stdout.length > 0 });
        }
      };

      // Set up progress logging
      if (this.config.verbose && this.config.progressIntervalMs > 0) {
        progressId = setInterval(logProgress, this.config.progressIntervalMs);
      }

      const child = spawn(this.config.claudePath, quotedArgs, spawnOptions);
      this.activeProcess = child;

      // IMPORTANT: Set up event handlers BEFORE writing to stdin
      // This ensures the process is ready to receive data
      // (Move stdin writing to after event handlers are registered)

      // Set up timeout
      if (timeoutMs > 0) {
        timeoutId = setTimeout(() => {
          timedOut = true;
          this.emit("timeout", { pid: child.pid, timeoutMs });
          child.kill("SIGTERM");
          // Force kill after 5 seconds if still running
          setTimeout(() => {
            if (this.activeProcess === child) {
              child.kill("SIGKILL");
            }
          }, 5000);
        }, timeoutMs);
      }

      // Capture stdout
      child.stdout?.on("data", (data: Buffer) => {
        const str = data.toString();
        stdout += str;
        if (options.onStdout) {
          options.onStdout(str);
        }
        if (options.stream) {
          this.emit("stdout", str);
        }
      });

      // Capture stderr
      child.stderr?.on("data", (data: Buffer) => {
        const str = data.toString();
        stderr += str;
        if (options.onStderr) {
          options.onStderr(str);
        }
        if (options.stream) {
          this.emit("stderr", str);
        }
      });

      // Handle process exit
      child.on("close", (code, signal) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        if (progressId) {
          clearInterval(progressId);
        }
        this.activeProcess = null;

        const durationMs = Date.now() - startTime;
        const success = code === 0 && !timedOut;

        let json: unknown;
        let thinking: string | undefined;
        let parseError: string | undefined;

        // Parse output with thinking extraction (from ClaudeSubprocessExecutor pattern)
        if (this.config.jsonOutput && stdout.trim()) {
          const parsed = this.parseOutput(stdout);
          json = parsed.json;
          thinking = parsed.thinking;
          parseError = parsed.error;
        }

        // Determine error message
        let errorMessage: string | undefined;
        if (timedOut) {
          errorMessage = "Process timed out";
        } else if (code !== 0) {
          errorMessage = `Process exited with code ${code}${stderr.trim() ? `: ${stderr.trim().slice(0, 500)}` : ""}`;
        } else if (parseError) {
          errorMessage = parseError;
        }

        const result: ClaudeRunResult = {
          success,
          exitCode: code,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          json,
          thinking,
          error: errorMessage,
          durationMs,
          retryCount,
          timedOut,
          signal: signal ?? undefined,
        };

        this.emit("complete", result);
        resolve(result);
      });

      // Handle spawn errors
      child.on("error", (err) => {
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        if (progressId) {
          clearInterval(progressId);
        }
        this.activeProcess = null;

        const result: ClaudeRunResult = {
          success: false,
          exitCode: null,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          error: `Spawn error: ${err.message}`,
          durationMs: Date.now() - startTime,
          retryCount,
          timedOut: false,
        };

        this.emit("error", err);
        resolve(result);
      });

      // Write prompt to stdin for long prompts or prompts with newlines
      // IMPORTANT: This must happen AFTER event handlers are registered
      // to ensure the process is ready to receive and the handlers can capture output
      if (useStdin && child.stdin) {
        // Build the combined stdin content
        // When system prompt can't be passed via flag (contains newlines on Windows),
        // we prepend it to the prompt with a clear separator (matching ClaudeSubprocessExecutor)
        let stdinContent = prompt;
        if (prependSystemToStdin && systemPromptForStdin) {
          stdinContent = `[System Instructions]\n${systemPromptForStdin}\n\n[User Prompt]\n${prompt}`;
        }

        if (this.config.verbose) {
          console.log(`[ClaudeRunner] Writing ${stdinContent.length} chars to stdin...`);
          console.log(`[ClaudeRunner] Has system prompt prepended: ${prependSystemToStdin}`);
          // Log first 500 chars to debug
          console.log(`[ClaudeRunner] Stdin preview: ${stdinContent.slice(0, 500)}`);
        }

        // Handle stdin errors (from ClaudeSubprocessExecutor pattern)
        child.stdin.on("error", (err) => {
          console.error("[ClaudeRunner] Stdin write error:", err);
        });

        // Write combined content to stdin and close
        child.stdin.write(stdinContent);
        child.stdin.end();
        if (this.config.verbose) {
          console.log(`[ClaudeRunner] Stdin write complete, stream closed`);
        }
      } else if (useStdin && !child.stdin) {
        console.error("[ClaudeRunner] ERROR: useStdin=true but child.stdin is null!");
      }
    });
  }

  /**
   * Result of building CLI arguments.
   *
   * Argument order follows the standard pattern (matching ClaudeSubprocessExecutor):
   * -p → - (if stdin) → --model → --output-format → other flags → prompt (if not stdin)
   *
   * Stdin mode is triggered when:
   * 1. Prompt exceeds MAX_CMDLINE_PROMPT_LENGTH (6000 chars)
   * 2. Prompt contains newlines on Windows (cmd.exe can't handle newlines even when quoted)
   * 3. System prompt contains newlines on Windows (same issue with --system-prompt flag)
   */
  private buildArgsResult(options: ClaudeRunOptions): {
    args: string[];
    prompt: string;
    useStdin: boolean;
    prependSystemToStdin: boolean;
    systemPromptForStdin?: string;
  } {
    const args: string[] = [];
    const permissionMode = options.permissionMode ?? this.config.permissionMode;
    const isWindows = process.platform === "win32";

    // Get system prompt (options override config)
    const systemPrompt = options.systemPrompt ?? this.config.systemPrompt;
    const systemPromptHasNewlines = systemPrompt ? /[\r\n]/.test(systemPrompt) : false;

    // Build the prompt with file references FIRST (need to know length/content for stdin decision)
    let fullPrompt = options.prompt;

    // Add file references using @path notation
    // Normalize paths for cross-platform compatibility (Windows uses backslashes)
    if (options.files && options.files.length > 0) {
      const normalizedFiles = options.files.map((f) => f.replace(/\\/g, "/"));
      const fileRefs = normalizedFiles.map((f) => `@${f}`).join(" ");
      fullPrompt = `${fileRefs}\n\n${fullPrompt}`;
    }

    // Determine if we need to use stdin for prompts
    // Use stdin mode when:
    // 1. Prompt exceeds command line length limit (Windows has ~8000 char limit)
    // 2. Prompt contains newlines on Windows (cmd.exe can't handle newlines even when quoted)
    // 3. System prompt contains newlines on Windows (same issue with --system-prompt flag)
    const promptHasNewlines = /[\r\n]/.test(fullPrompt);
    const useStdin =
      fullPrompt.length > MAX_CMDLINE_PROMPT_LENGTH ||
      (isWindows && (promptHasNewlines || systemPromptHasNewlines));

    // On Windows, if system prompt has newlines, we cannot pass it via --system-prompt flag
    // Instead, we'll incorporate it into the main prompt sent via stdin
    const canPassSystemPromptViaFlag = systemPrompt && !(isWindows && systemPromptHasNewlines);
    const prependSystemToStdin = !!(systemPrompt && !canPassSystemPromptViaFlag);

    // === ARGUMENT ORDER: Following standard pattern ===
    // 1. Print mode FIRST (non-interactive)
    args.push("-p");

    // 2. Stdin indicator immediately after -p (if using stdin)
    if (useStdin) {
      args.push("-");
    }

    // 3. Model selection
    if (this.config.model) {
      args.push("--model", this.config.model);
    }

    // 4. Output format
    if (this.config.jsonOutput) {
      args.push("--output-format", "json");
    }

    // 5. Permission mode flags
    switch (permissionMode) {
      case "accept-edits":
        args.push("--dangerously-skip-permissions");
        break;
      case "plan":
        args.push("--plan");
        break;
      case "dangerously-skip-permissions":
        args.push("--dangerously-skip-permissions");
        break;
      // 'default' requires no flag
    }

    // 6. System prompt handling
    // - systemPromptPath: file path passed via --system-prompt flag
    // - systemPrompt: inline text, passed via flag if no newlines on Windows, else prepended to stdin
    if (this.config.systemPromptPath) {
      args.push("--system-prompt", this.config.systemPromptPath);
    } else if (canPassSystemPromptViaFlag) {
      args.push("--system-prompt", systemPrompt!);
    }

    // 7. Additional arguments
    if (options.additionalArgs) {
      args.push(...options.additionalArgs);
    }

    // 8. Prompt as final argument (only if NOT using stdin)
    if (!useStdin) {
      args.push(fullPrompt);
    }

    return {
      args,
      prompt: fullPrompt,
      useStdin,
      prependSystemToStdin,
      systemPromptForStdin: prependSystemToStdin ? systemPrompt : undefined,
    };
  }

  /**
   * Build CLI arguments for Claude Code.
   * @deprecated Use buildArgsResult for stdin support
   */
  private buildArgs(options: ClaudeRunOptions): string[] {
    return this.buildArgsResult(options).args;
  }

  /**
   * Parse output from Claude, extracting thinking blocks and JSON.
   * Matches ClaudeSubprocessExecutor's parsing pattern for consistency.
   */
  private parseOutput(output: string): { json?: unknown; thinking?: string; error?: string } {
    // Try to extract thinking section (if present)
    let thinking: string | undefined;
    const thinkingMatch = output.match(/<thinking>([\s\S]*?)<\/thinking>/);
    if (thinkingMatch) {
      thinking = thinkingMatch[1].trim();
    }

    // Try to parse JSON
    try {
      // Clean up common formatting issues
      let cleaned = output
        .replace(/<thinking>[\s\S]*?<\/thinking>/g, "") // Remove thinking blocks
        .replace(/```json\n?/g, "") // Remove markdown code blocks
        .replace(/```\n?/g, "")
        .trim();

      // Try to extract JSON object or array
      const jsonMatch = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
      if (jsonMatch) {
        cleaned = jsonMatch[1];
      }

      return {
        json: JSON.parse(cleaned),
        thinking,
      };
    } catch (e) {
      const errorMsg = `Failed to parse JSON output: ${e instanceof Error ? e.message : String(e)}`;
      console.debug("[ClaudeRunner] JSON parse error:", errorMsg);
      return { thinking, error: errorMsg };
    }
  }

  /**
   * Calculate retry delay with exponential backoff.
   */
  private calculateRetryDelay(retryCount: number): number {
    const delay = this.config.baseRetryDelayMs * Math.pow(2, retryCount - 1);
    // Add jitter (±20%)
    const jitter = delay * 0.2 * (Math.random() * 2 - 1);
    return Math.min(delay + jitter, this.config.maxRetryDelayMs);
  }

  /**
   * Sleep for the specified duration.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ===========================================================================
  // Stats and Monitoring
  // ===========================================================================

  /**
   * Get current usage statistics.
   * Returns a copy of the stats object for safe external use.
   */
  getUsageStats(): ClaudeRunnerUsageStats {
    return { ...this.stats };
  }

  /**
   * Reset usage statistics to initial values.
   */
  resetUsageStats(): void {
    this.stats = this.createEmptyStats();
  }

  /**
   * Get current rate limiter status for monitoring.
   * Useful for debugging and understanding system load.
   */
  getRateLimiterStatus(): RateLimiterStatus {
    const semaphore = getGlobalSemaphore(this.rateLimitConfig.maxConcurrent);
    return {
      availableSlots: semaphore.available,
      queueLength: semaphore.queueLength,
      maxConcurrent: this.rateLimitConfig.maxConcurrent,
      timeSinceLastRequestMs: Date.now() - lastRequestTime,
    };
  }

  /**
   * Get a summary string for logging purposes.
   */
  getStatsSummary(): string {
    const s = this.stats;
    const rate = s.totalCalls > 0 ? ((s.successfulCalls / s.totalCalls) * 100).toFixed(1) : "0.0";
    return (
      `ClaudeRunner Stats: ${s.totalCalls} calls (${s.successfulCalls} ok, ${s.failedCalls} fail, ${rate}% success), ` +
      `avg ${s.averageDurationMs}ms, ${s.totalRetries} retries, ${s.rateLimitHits} rate limits, ${s.timeouts} timeouts`
    );
  }

  // ===========================================================================
  // Control
  // ===========================================================================

  /**
   * Cancel any active execution.
   */
  cancel(): boolean {
    if (this.activeProcess) {
      this.activeProcess.kill("SIGTERM");
      return true;
    }
    return false;
  }

  /**
   * Check if an execution is currently running.
   */
  isRunning(): boolean {
    return this.activeProcess !== null;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a new Claude runner instance.
 */
export function createClaudeRunner(config?: ClaudeRunnerConfig): ClaudeRunner {
  return new ClaudeRunner(config);
}

/**
 * Default runner instance.
 */
export const defaultRunner = new ClaudeRunner();

/**
 * Convenience function to run Claude Code.
 */
export async function runClaude(
  prompt: string,
  options?: Omit<ClaudeRunOptions, "prompt"> & { config?: ClaudeRunnerConfig }
): Promise<ClaudeRunResult> {
  const { config, ...runOptions } = options ?? {};
  const runner = config ? new ClaudeRunner(config) : defaultRunner;
  return runner.run({ prompt, ...runOptions });
}

// =============================================================================
// Type Guards
// =============================================================================

/**
 * Check if a result has valid JSON output.
 */
export function hasJsonOutput(
  result: ClaudeRunResult
): result is ClaudeRunResult & { json: unknown } {
  return result.json !== undefined;
}

/**
 * Check if a result indicates a timeout.
 */
export function isTimeout(result: ClaudeRunResult): boolean {
  return result.timedOut;
}

/**
 * Check if a result indicates a retriable error.
 */
export function isRetriable(result: ClaudeRunResult): boolean {
  // Not retriable if success or timeout
  if (result.success || result.timedOut) {
    return false;
  }

  // Check for specific non-retriable errors
  const nonRetriablePatterns = [
    /invalid argument/i,
    /permission denied/i,
    /not found/i,
    /authentication failed/i,
  ];

  const errorText = `${result.stderr} ${result.error ?? ""}`;
  return !nonRetriablePatterns.some((p) => p.test(errorText));
}
