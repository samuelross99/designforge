import { test, expect } from '@playwright/test';

test.describe('Template Sidebar Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    // Wait for page to load
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should navigate to Website template', async ({ page }) => {
    const websiteLink = page.locator('a[href*="template=website"]');
    await expect(websiteLink).toBeVisible();
    await websiteLink.click();

    await expect(page).toHaveURL(/template=website/);
  });

  test('should navigate to Gradient template', async ({ page }) => {
    // Look for the exact href to avoid matching "Gradient + BG"
    const gradientLink = page.locator('a[href="/brand-kits/inspire?template=gradient"]');
    await expect(gradientLink).toBeVisible();
    await gradientLink.click();

    await expect(page).toHaveURL(/template=gradient(?!-bg)/);
  });

  test('should navigate to Illustration template', async ({ page }) => {
    const illustrationLink = page.locator('a[href*="template=illustration"]');
    await expect(illustrationLink).toBeVisible();
    await illustrationLink.click();

    await expect(page).toHaveURL(/template=illustration/);
  });

  test('should navigate to Bootstrap page', async ({ page }) => {
    await page.goto('/brand-kits/recolorize');
    await page.waitForLoadState('domcontentloaded');

    const bootstrapLink = page.locator('a[href="/brand-kits/bootstrap"]');
    await expect(bootstrapLink).toBeVisible();
    await bootstrapLink.click();

    await expect(page).toHaveURL(/\/brand-kits\/bootstrap/);
  });

  test('should navigate to Brand template', async ({ page }) => {
    const brandLink = page.locator('a[href*="template=brand"]');
    await expect(brandLink).toBeVisible();
    await brandLink.click();

    await expect(page).toHaveURL(/template=brand/);
  });

  test('should navigate to Recolorize page', async ({ page }) => {
    const recolorizeLink = page.locator('a[href="/brand-kits/recolorize"]');
    await expect(recolorizeLink).toBeVisible();
    await recolorizeLink.click();

    await expect(page).toHaveURL(/\/brand-kits\/recolorize/);
  });

  test('should have back to Brand Kits link', async ({ page }) => {
    const backLink = page.locator('a[href="/brand-kits"]');
    await expect(backLink).toBeVisible();
    await backLink.click();

    await expect(page).toHaveURL(/\/brand-kits$/);
  });

  test('should show color count badges for templates', async ({ page }) => {
    // Website template shows 5 colors
    await expect(page.locator('text=5').first()).toBeVisible();

    // Bootstrap shows 8 colors
    await expect(page.locator('text=8').first()).toBeVisible();
  });

  test('should highlight current template in sidebar', async ({ page }) => {
    // Bootstrap link should have active styling
    const bootstrapLink = page.locator('a[href="/brand-kits/bootstrap"]');
    await expect(bootstrapLink).toBeVisible();
    // The active link should have some visual indicator (border, background, etc.)
    const hasActiveClass = await bootstrapLink.evaluate((el) => {
      return el.classList.contains('border-blue-500') ||
             el.classList.contains('text-blue-400') ||
             el.classList.contains('bg-blue-600');
    });
    expect(hasActiveClass).toBeTruthy();
  });
});

test.describe('Sidebar Collapse', () => {
  test('should collapse and expand sidebar', async ({ page }) => {
    await page.goto('/brand-kits/bootstrap');
    await page.waitForLoadState('domcontentloaded');

    // Find collapse button
    const collapseButton = page.locator('button[title*="Collapse"], button[title*="Expand"]').first();

    if (await collapseButton.isVisible()) {
      // Click to collapse
      await collapseButton.click();

      // Template names should be hidden in collapsed state
      await expect(page.locator('text=Templates')).not.toBeVisible();

      // Click to expand
      await collapseButton.click();

      // Template names should be visible again
      await expect(page.locator('text=Templates')).toBeVisible();
    }
  });
});
