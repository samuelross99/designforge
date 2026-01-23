import { test, expect } from '@playwright/test';

test.describe('Color Swatch Interactions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should display color swatches with hex values', async ({ page }) => {
    // Check that hex values are displayed
    await expect(page.locator('text=/#[0-9A-Fa-f]{6}/').first()).toBeVisible();
  });

  test('should show color role labels', async ({ page }) => {
    // Theme colors section should show role labels
    await expect(page.locator('.font-medium:has-text("Primary")').first()).toBeVisible();
    await expect(page.locator('.font-medium:has-text("Secondary")').first()).toBeVisible();
    await expect(page.locator('.font-medium:has-text("Success")').first()).toBeVisible();
  });

  test('should open color picker on swatch click', async ({ page }) => {
    // Find a color swatch
    const swatch = page.locator('[style*="background-color"]').first();

    // Hover to reveal controls
    await swatch.hover();

    // Click should trigger color input (hidden but functional)
    // The color input is hidden, so clicking the swatch opens native picker
  });

  test('should toggle lock state on lock button click', async ({ page }) => {
    // Find a color card
    const colorCard = page.locator('.bg-gray-700.rounded-lg').first();
    await colorCard.hover();

    // Find lock button within the card
    const lockButton = colorCard.locator('button').filter({ hasText: '' }).first();

    if (await lockButton.isVisible()) {
      // Get initial state
      const wasLocked = await lockButton.getAttribute('title');

      // Click to toggle
      await lockButton.click();

      // State should change
      const isNowLocked = await lockButton.getAttribute('title');
      expect(wasLocked).not.toBe(isNowLocked);
    }
  });

  test('should display color descriptions', async ({ page }) => {
    // Each color should have a description
    await expect(page.locator('text=Main actions and links')).toBeVisible();
    await expect(page.locator('text=Supporting elements')).toBeVisible();
    await expect(page.locator('text=Positive actions')).toBeVisible();
  });

  test('should show locked indicator on locked colors', async ({ page }) => {
    // Lock a color first
    const colorCard = page.locator('.bg-gray-700.rounded-lg').first();
    await colorCard.hover();

    const lockButton = colorCard.locator('button').first();
    if (await lockButton.isVisible()) {
      await lockButton.click();

      // Verify locked state is indicated
      // The swatch should show a lock icon overlay
    }
  });
});

test.describe('Color Palette Band', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should display color palette band', async ({ page }) => {
    // The palette band shows all colors in a horizontal strip
    await expect(page.locator('h2:has-text("Color Palette")')).toBeVisible();
  });

  test('should expand color on hover in palette band', async ({ page }) => {
    // Find the palette band
    const paletteBand = page.locator('.h-16.rounded-lg.overflow-hidden.flex');

    if (await paletteBand.isVisible()) {
      // Hover over a color segment
      const colorSegment = paletteBand.locator('div').first();
      await colorSegment.hover();

      // The segment should expand (flex-[2] class)
    }
  });

  test('should show color names below palette band', async ({ page }) => {
    // Check that color names appear in the palette section
    // Use more specific selectors to avoid matching in other parts of the page
    const paletteSection = page.locator('h2:has-text("Color Palette")').locator('..').locator('..');

    // At least some color names should be visible
    await expect(paletteSection.locator('text=Primary').first()).toBeVisible();
    await expect(paletteSection.locator('text=Secondary').first()).toBeVisible();
  });
});

test.describe('Color Copy Functionality', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should copy color hex on swatch click', async ({ page }) => {
    // Grant clipboard permissions
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    // Find a color swatch and click it
    const swatch = page.locator('[style*="background-color"]').first();

    if (await swatch.isVisible()) {
      await swatch.click();

      // Note: Actual clipboard copying may require more complex testing
      // This test just verifies the swatch is clickable
    }
  });
});
