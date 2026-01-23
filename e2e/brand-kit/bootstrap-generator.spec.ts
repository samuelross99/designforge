import { test, expect } from '@playwright/test';

test.describe('Bootstrap Theme Generator', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    // Wait for React hydration to complete
    await page.waitForLoadState('domcontentloaded');
    // Wait for main content to appear
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should display the Bootstrap generator page', async ({ page }) => {
    // Check page title and description
    await expect(page.locator('h1')).toContainText('Bootstrap Theme Generator');
    await expect(page.locator('text=Generate Bootstrap-compatible color themes')).toBeVisible();
  });

  test('should display all 8 Bootstrap color slots', async ({ page }) => {
    // Check for Theme Colors heading
    await expect(page.locator('h2:has-text("Theme Colors")')).toBeVisible();

    // Each color card should have these names
    const colorNames = ['Primary', 'Secondary', 'Success', 'Info', 'Warning', 'Danger', 'Light', 'Dark'];
    for (const name of colorNames) {
      await expect(page.locator(`.font-medium:has-text("${name}")`).first()).toBeVisible();
    }
  });

  test('should display the template sidebar', async ({ page }) => {
    // Sidebar should be visible with Bootstrap selected
    const sidebar = page.locator('nav, aside').first();
    await expect(sidebar).toBeVisible();
  });

  test('should generate new colors when clicking Generate button', async ({ page }) => {
    // Click generate button
    const generateButton = page.locator('button:has-text("Generate")');
    await expect(generateButton).toBeVisible();
    await generateButton.click();

    // Wait for generation to complete (button should be re-enabled)
    await expect(generateButton).toBeEnabled({ timeout: 30000 });
  });

  test('should reset colors to defaults', async ({ page }) => {
    // Click reset button (use exact match to avoid matching "Presets")
    const resetButton = page.getByRole('button', { name: 'Reset', exact: true });
    await expect(resetButton).toBeVisible();
    await resetButton.click();

    // Verify default Bootstrap colors are shown
    // Primary default is #0d6efd
    await expect(page.locator('text=#0d6efd')).toBeVisible();
  });

  test('should copy SCSS to clipboard', async ({ page }) => {
    // Grant clipboard permissions
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    // Click copy SCSS button
    const copySCSSButton = page.locator('button:has-text("Copy SCSS")');
    await expect(copySCSSButton).toBeVisible();
    await copySCSSButton.click();

    // Button should show "Copied!" feedback
    await expect(page.locator('text=Copied!')).toBeVisible({ timeout: 3000 });
  });

  test('should copy JSON to clipboard', async ({ page }) => {
    // Grant clipboard permissions
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    // Click copy JSON button
    const copyJSONButton = page.locator('button:has-text("Copy JSON")');
    await expect(copyJSONButton).toBeVisible();
    await copyJSONButton.click();

    // Button should show "Copied!" feedback
    await expect(page.locator('text=Copied!')).toBeVisible({ timeout: 3000 });
  });

  test('should display live preview section', async ({ page }) => {
    await expect(page.locator('h2:has-text("Live Preview")')).toBeVisible();
  });

  test('should display color palette band', async ({ page }) => {
    await expect(page.locator('h2:has-text("Color Palette")')).toBeVisible();
  });

  test('should display how to use instructions', async ({ page }) => {
    await expect(page.locator('h2:has-text("How to Use")')).toBeVisible();
    await expect(page.locator('text=Generate a theme or manually adjust colors')).toBeVisible();
  });

  test('should have generation settings panel', async ({ page }) => {
    await expect(page.locator('h2:has-text("Generation Settings")')).toBeVisible();
  });

  test('should have preset options', async ({ page }) => {
    // Check for preset buttons in the generation settings
    await expect(page.locator('button:has-text("Default")')).toBeVisible();
  });
});
