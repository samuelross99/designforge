/**
 * DesignForge Claude Runner Tests
 *
 * Tests for the ClaudeRunner utility functions and type guards.
 * Process spawning is tested via integration tests or manual verification.
 */

import { describe, it, expect } from "vitest";
import {
  ClaudeRunner,
  createClaudeRunner,
  hasJsonOutput,
  isTimeout,
  isRetriable,
  setGlobalConcurrencyLimit,
  type ClaudeRunResult,
  type ClaudeRunnerConfig,
  type RateLimitConfig,
  type ClaudeRunnerUsageStats,
  type RateLimiterStatus,
} from "../../lib/orchestration/claude-runner";

describe("ClaudeRunner", () => {
  describe("constructor", () => {
    it("creates runner with default config", () => {
      const runner = new ClaudeRunner();
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("creates runner with custom config", () => {
      const runner = new ClaudeRunner({
        claudePath: "/custom/claude",
        defaultTimeoutMs: 60000,
        maxRetries: 5,
      });
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("creates runner with all config options", () => {
      const config: ClaudeRunnerConfig = {
        claudePath: "/usr/local/bin/claude",
        cwd: "/tmp",
        env: { API_KEY: "test" },
        defaultTimeoutMs: 120000,
        maxRetries: 5,
        baseRetryDelayMs: 2000,
        maxRetryDelayMs: 60000,
        permissionMode: "accept-edits",
        jsonOutput: false,
        model: "claude-sonnet",
        systemPromptPath: "/path/to/prompt.txt",
      };
      const runner = new ClaudeRunner(config);
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("creates runner with rate limiting config", () => {
      const config: ClaudeRunnerConfig = {
        rateLimiting: {
          maxConcurrent: 5,
          minDelayMs: 2000,
          maxRetries: 10,
          initialBackoffMs: 3000,
          maxBackoffMs: 120000,
        },
      };
      const runner = new ClaudeRunner(config);
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("creates runner with system prompt text", () => {
      const config: ClaudeRunnerConfig = {
        systemPrompt: "You are a helpful assistant",
      };
      const runner = new ClaudeRunner(config);
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("creates runner with disabled rate limiting", () => {
      const config: ClaudeRunnerConfig = {
        rateLimiting: {
          disabled: true,
        },
      };
      const runner = new ClaudeRunner(config);
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });
  });

  describe("cancel()", () => {
    it("returns false when no active process", () => {
      const runner = new ClaudeRunner();
      expect(runner.cancel()).toBe(false);
    });
  });

  describe("isRunning()", () => {
    it("returns false when no process running", () => {
      const runner = new ClaudeRunner();
      expect(runner.isRunning()).toBe(false);
    });
  });

  describe("getUsageStats()", () => {
    it("returns initial empty stats", () => {
      const runner = new ClaudeRunner();
      const stats = runner.getUsageStats();

      expect(stats.totalCalls).toBe(0);
      expect(stats.successfulCalls).toBe(0);
      expect(stats.failedCalls).toBe(0);
      expect(stats.totalDurationMs).toBe(0);
      expect(stats.totalRetries).toBe(0);
      expect(stats.rateLimitHits).toBe(0);
      expect(stats.timeouts).toBe(0);
      expect(stats.averageDurationMs).toBe(0);
      expect(stats.firstCallAt).toBeUndefined();
      expect(stats.lastCallAt).toBeUndefined();
    });

    it("returns a copy of stats (not a reference)", () => {
      const runner = new ClaudeRunner();
      const stats1 = runner.getUsageStats();
      const stats2 = runner.getUsageStats();

      expect(stats1).not.toBe(stats2);
      expect(stats1).toEqual(stats2);
    });
  });

  describe("resetUsageStats()", () => {
    it("resets stats to initial values", () => {
      const runner = new ClaudeRunner();
      // Manually check stats can be reset (even though no calls made)
      runner.resetUsageStats();
      const stats = runner.getUsageStats();

      expect(stats.totalCalls).toBe(0);
      expect(stats.successfulCalls).toBe(0);
      expect(stats.failedCalls).toBe(0);
    });
  });

  describe("getRateLimiterStatus()", () => {
    it("returns rate limiter status", () => {
      const runner = new ClaudeRunner();
      const status = runner.getRateLimiterStatus();

      expect(status).toHaveProperty("availableSlots");
      expect(status).toHaveProperty("queueLength");
      expect(status).toHaveProperty("maxConcurrent");
      expect(status).toHaveProperty("timeSinceLastRequestMs");
      expect(typeof status.availableSlots).toBe("number");
      expect(typeof status.queueLength).toBe("number");
    });

    it("reflects configured max concurrent", () => {
      // Reset global semaphore to ensure fresh state
      setGlobalConcurrencyLimit(5);
      const runner = new ClaudeRunner({ rateLimiting: { maxConcurrent: 5 } });
      const status = runner.getRateLimiterStatus();

      expect(status.maxConcurrent).toBe(5);
    });
  });

  describe("getStatsSummary()", () => {
    it("returns formatted summary string", () => {
      const runner = new ClaudeRunner();
      const summary = runner.getStatsSummary();

      expect(typeof summary).toBe("string");
      expect(summary).toContain("ClaudeRunner Stats");
      expect(summary).toContain("calls");
      expect(summary).toContain("success");
    });
  });
});

describe("Factory Functions", () => {
  describe("createClaudeRunner()", () => {
    it("creates a runner instance", () => {
      const runner = createClaudeRunner();
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });

    it("accepts config", () => {
      const runner = createClaudeRunner({ maxRetries: 5 });
      expect(runner).toBeInstanceOf(ClaudeRunner);
    });
  });
});

describe("Type Guards", () => {
  describe("hasJsonOutput()", () => {
    it("returns true when json is present", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "{}",
        stderr: "",
        json: { key: "value" },
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(hasJsonOutput(result)).toBe(true);
    });

    it("returns true when json is null", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "null",
        stderr: "",
        json: null,
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(hasJsonOutput(result)).toBe(true);
    });

    it("returns true when json is empty object", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "{}",
        stderr: "",
        json: {},
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(hasJsonOutput(result)).toBe(true);
    });

    it("returns true when json is array", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "[]",
        stderr: "",
        json: [],
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(hasJsonOutput(result)).toBe(true);
    });

    it("returns false when json is undefined", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "text",
        stderr: "",
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(hasJsonOutput(result)).toBe(false);
    });
  });

  describe("isTimeout()", () => {
    it("returns true when timedOut is true", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: null,
        stdout: "",
        stderr: "",
        durationMs: 60000,
        retryCount: 0,
        timedOut: true,
      };

      expect(isTimeout(result)).toBe(true);
    });

    it("returns false when timedOut is false", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Error",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isTimeout(result)).toBe(false);
    });

    it("returns false for successful results", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "{}",
        stderr: "",
        durationMs: 5000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isTimeout(result)).toBe(false);
    });
  });

  describe("isRetriable()", () => {
    it("returns false for successful results", () => {
      const result: ClaudeRunResult = {
        success: true,
        exitCode: 0,
        stdout: "{}",
        stderr: "",
        durationMs: 100,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("returns false for timeout", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: null,
        stdout: "",
        stderr: "",
        durationMs: 60000,
        retryCount: 0,
        timedOut: true,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("returns true for generic errors", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Network error",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(true);
    });

    it("returns true for temporary failures", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Connection reset",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(true);
    });

    it("returns false for permission denied errors", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Permission denied",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("returns false for not found errors", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "File not found",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("returns false for invalid argument errors", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Invalid argument: --foo",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("returns false for authentication failed errors", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "Authentication failed",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });

    it("checks error field as well as stderr", () => {
      const result: ClaudeRunResult = {
        success: false,
        exitCode: 1,
        stdout: "",
        stderr: "",
        error: "Permission denied",
        durationMs: 1000,
        retryCount: 0,
        timedOut: false,
      };

      expect(isRetriable(result)).toBe(false);
    });
  });
});

describe("ClaudeRunResult Type", () => {
  it("can represent a successful result", () => {
    const result: ClaudeRunResult = {
      success: true,
      exitCode: 0,
      stdout: JSON.stringify({ response: "Hello!" }),
      stderr: "",
      json: { response: "Hello!" },
      durationMs: 1500,
      retryCount: 0,
      timedOut: false,
    };

    expect(result.success).toBe(true);
    expect(result.json).toHaveProperty("response");
  });

  it("can include thinking content", () => {
    const result: ClaudeRunResult = {
      success: true,
      exitCode: 0,
      stdout: '<thinking>Let me analyze this...</thinking>{"response": "Hello!"}',
      stderr: "",
      json: { response: "Hello!" },
      thinking: "Let me analyze this...",
      durationMs: 1500,
      retryCount: 0,
      timedOut: false,
    };

    expect(result.thinking).toBe("Let me analyze this...");
    expect(result.json).toHaveProperty("response");
  });

  it("can represent a failed result", () => {
    const result: ClaudeRunResult = {
      success: false,
      exitCode: 1,
      stdout: "",
      stderr: "Error: API rate limit exceeded",
      error: "API rate limit exceeded",
      durationMs: 500,
      retryCount: 2,
      timedOut: false,
    };

    expect(result.success).toBe(false);
    expect(result.retryCount).toBe(2);
  });

  it("can represent a timeout", () => {
    const result: ClaudeRunResult = {
      success: false,
      exitCode: null,
      stdout: "Partial output...",
      stderr: "",
      error: "Process timed out",
      durationMs: 300000,
      retryCount: 0,
      timedOut: true,
      signal: "SIGTERM",
    };

    expect(result.timedOut).toBe(true);
    expect(result.signal).toBe("SIGTERM");
  });

  it("can represent a spawn error", () => {
    const result: ClaudeRunResult = {
      success: false,
      exitCode: null,
      stdout: "",
      stderr: "",
      error: "Spawn error: ENOENT",
      durationMs: 10,
      retryCount: 0,
      timedOut: false,
    };

    expect(result.exitCode).toBeNull();
    expect(result.error).toContain("ENOENT");
  });
});

describe("ClaudeRunnerConfig Type", () => {
  it("all fields are optional", () => {
    const config: ClaudeRunnerConfig = {};
    expect(config).toBeDefined();
  });

  it("can specify claude path", () => {
    const config: ClaudeRunnerConfig = {
      claudePath: "/opt/claude/bin/claude",
    };
    expect(config.claudePath).toBe("/opt/claude/bin/claude");
  });

  it("can specify environment variables", () => {
    const config: ClaudeRunnerConfig = {
      env: {
        ANTHROPIC_API_KEY: "sk-test-123",
        DEBUG: "true",
      },
    };
    expect(config.env).toHaveProperty("ANTHROPIC_API_KEY");
  });

  it("can specify all permission modes", () => {
    const modes = ["default", "accept-edits", "plan", "dangerously-skip-permissions"] as const;
    for (const mode of modes) {
      const config: ClaudeRunnerConfig = { permissionMode: mode };
      expect(config.permissionMode).toBe(mode);
    }
  });
});

describe("Integration Capability", () => {
  it("runner can be configured for smoke testing", () => {
    const runner = createClaudeRunner({
      defaultTimeoutMs: 30000,
      maxRetries: 0,
      jsonOutput: true,
    });

    expect(runner).toBeInstanceOf(ClaudeRunner);
    expect(runner.isRunning()).toBe(false);
  });

  it("runner can be configured for autofix tasks", () => {
    const runner = createClaudeRunner({
      permissionMode: "accept-edits",
      defaultTimeoutMs: 300000,
      maxRetries: 3,
    });

    expect(runner).toBeInstanceOf(ClaudeRunner);
  });

  it("runner exposes event emitter interface", () => {
    const runner = createClaudeRunner();

    // Verify it has EventEmitter methods
    expect(typeof runner.on).toBe("function");
    expect(typeof runner.emit).toBe("function");
    expect(typeof runner.removeListener).toBe("function");
  });

  it("runner can be configured with rate limiting", () => {
    const runner = createClaudeRunner({
      rateLimiting: {
        maxConcurrent: 2,
        minDelayMs: 500,
        maxRetries: 3,
      },
    });

    expect(runner).toBeInstanceOf(ClaudeRunner);
    const status = runner.getRateLimiterStatus();
    expect(status.maxConcurrent).toBe(2);
  });
});

describe("RateLimitConfig Type", () => {
  it("all fields are optional", () => {
    const config: RateLimitConfig = {};
    expect(config).toBeDefined();
  });

  it("can specify all rate limiting options", () => {
    const config: RateLimitConfig = {
      maxConcurrent: 5,
      minDelayMs: 2000,
      maxRetries: 10,
      initialBackoffMs: 3000,
      maxBackoffMs: 120000,
      disabled: false,
    };

    expect(config.maxConcurrent).toBe(5);
    expect(config.minDelayMs).toBe(2000);
    expect(config.maxRetries).toBe(10);
    expect(config.initialBackoffMs).toBe(3000);
    expect(config.maxBackoffMs).toBe(120000);
    expect(config.disabled).toBe(false);
  });

  it("can disable rate limiting", () => {
    const config: RateLimitConfig = {
      disabled: true,
    };
    expect(config.disabled).toBe(true);
  });
});

describe("ClaudeRunnerUsageStats Type", () => {
  it("has all expected fields", () => {
    const stats: ClaudeRunnerUsageStats = {
      totalCalls: 10,
      successfulCalls: 8,
      failedCalls: 2,
      totalDurationMs: 50000,
      totalRetries: 3,
      rateLimitHits: 1,
      timeouts: 1,
      averageDurationMs: 5000,
      firstCallAt: new Date(),
      lastCallAt: new Date(),
    };

    expect(stats.totalCalls).toBe(10);
    expect(stats.successfulCalls).toBe(8);
    expect(stats.failedCalls).toBe(2);
    expect(stats.rateLimitHits).toBe(1);
    expect(stats.timeouts).toBe(1);
  });

  it("timestamps are optional", () => {
    const stats: ClaudeRunnerUsageStats = {
      totalCalls: 0,
      successfulCalls: 0,
      failedCalls: 0,
      totalDurationMs: 0,
      totalRetries: 0,
      rateLimitHits: 0,
      timeouts: 0,
      averageDurationMs: 0,
    };

    expect(stats.firstCallAt).toBeUndefined();
    expect(stats.lastCallAt).toBeUndefined();
  });
});

describe("RateLimiterStatus Type", () => {
  it("has all expected fields", () => {
    const status: RateLimiterStatus = {
      availableSlots: 3,
      queueLength: 0,
      maxConcurrent: 3,
      timeSinceLastRequestMs: 5000,
    };

    expect(status.availableSlots).toBe(3);
    expect(status.queueLength).toBe(0);
    expect(status.maxConcurrent).toBe(3);
    expect(status.timeSinceLastRequestMs).toBe(5000);
  });
});

describe("setGlobalConcurrencyLimit", () => {
  it("updates global semaphore limit", () => {
    setGlobalConcurrencyLimit(10);
    const runner = new ClaudeRunner({ rateLimiting: { maxConcurrent: 10 } });
    const status = runner.getRateLimiterStatus();

    expect(status.availableSlots).toBeLessThanOrEqual(10);
  });
});
