import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright configuration for DesignForge e2e tests
 *
 * To run tests:
 * 1. Start the dev server: npm run dev:dashboard
 * 2. Run tests: npm run test:e2e
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html', { outputFolder: 'playwright-report' }],
    ['list'],
  ],
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:4000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Only start webServer in CI or if explicitly requested
  ...(process.env.CI ? {
    webServer: {
      command: 'npm run dev:dashboard',
      url: 'http://localhost:4000',
      reuseExistingServer: false,
      timeout: 120 * 1000,
    },
  } : {}),
});
