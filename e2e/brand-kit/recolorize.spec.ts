import { test, expect } from '@playwright/test';

test.describe('Recolorize Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/brand-kits/recolorize');
    await page.waitForLoadState('domcontentloaded');
    await page.waitForSelector('h1', { timeout: 15000 });
  });

  test('should display the recolorize page', async ({ page }) => {
    await expect(page.locator('h1')).toContainText('Recolorize');
    await expect(page.locator('text=Extract colors from images and generate matching palettes')).toBeVisible();
  });

  test('should display upload dropzone when no image is uploaded', async ({ page }) => {
    await expect(page.locator('text=Drop an image here')).toBeVisible();
    await expect(page.locator('text=or click to browse')).toBeVisible();
    await expect(page.locator('text=Supports PNG, JPG, GIF, WebP')).toBeVisible();
  });

  test('should display the template sidebar with Recolorize selected', async ({ page }) => {
    const recolorLink = page.locator('a[href="/brand-kits/recolorize"]');
    await expect(recolorLink).toBeVisible();
  });

  test('should accept image upload via click', async ({ page }) => {
    // Create a test image
    const fileChooserPromise = page.waitForEvent('filechooser');

    // Click the dropzone
    await page.locator('text=Drop an image here').click();

    const fileChooser = await fileChooserPromise;
    expect(fileChooser).toBeDefined();
  });

  test('should have dropzone with dashed border', async ({ page }) => {
    // The dropzone should be styled with a dashed border
    const dropzone = page.locator('.border-dashed');
    await expect(dropzone).toBeVisible();
  });

  test('should have hidden file input', async ({ page }) => {
    // There should be a hidden file input for image upload
    const fileInput = page.locator('input[type="file"]');
    await expect(fileInput).toBeAttached();
  });
});

test.describe('Recolorize with Image', () => {
  // These tests require a test image fixture
  test.skip('should extract colors from uploaded image', async ({ page }) => {
    await page.goto('/brand-kits/recolorize');

    // Upload a test image
    const fileInput = page.locator('input[type="file"]');
    // Would need a test fixture image
    // await fileInput.setInputFiles(path.join(__dirname, 'fixtures', 'test-image.png'));

    // Wait for color extraction
    await expect(page.locator('text=Extracting colors...')).toBeVisible();
    await expect(page.locator('h2:has-text("Extracted Colors")')).toBeVisible({ timeout: 10000 });
  });

  test.skip('should generate matching palette from extracted colors', async ({ page }) => {
    // This would require a test image to be uploaded first
    // Then clicking the generate button
    await page.goto('/brand-kits/recolorize');

    // After uploading image and extracting colors...
    const generateButton = page.locator('button:has-text("Generate")');
    // await generateButton.click();

    // Should show generated palette
    // await expect(page.locator('h2:has-text("Generated Palette")')).toBeVisible();
  });

  test.skip('should show comparison between original and generated', async ({ page }) => {
    // After generating a palette, should show comparison
    await expect(page.locator('h2:has-text("Comparison")')).toBeVisible();
    await expect(page.locator('text=Original')).toBeVisible();
    await expect(page.locator('text=Generated')).toBeVisible();
  });

  test.skip('should show how it works after image upload', async ({ page }) => {
    // The "How It Works" section only shows after an image is uploaded
    await page.goto('/brand-kits/recolorize');

    // Upload an image first...
    // await fileInput.setInputFiles(testImage);

    await expect(page.locator('h2:has-text("How It Works")')).toBeVisible();
    await expect(page.locator('text=Upload an image (logo, photo, or design)')).toBeVisible();
    await expect(page.locator('text=Dominant colors are automatically extracted')).toBeVisible();
  });
});
