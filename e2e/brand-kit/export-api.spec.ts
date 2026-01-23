import { test, expect } from '@playwright/test';

test.describe('Brand Kit Export API', () => {
  test.describe('GET /api/brand-kits/[id]/export', () => {
    test('should return 404 for non-existent brand kit', async ({ request }) => {
      const response = await request.get(`/api/brand-kits/non-existent-id/export?format=json`);
      expect(response.status()).toBe(404);

      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.error).toBe('Brand kit not found');
    });
  });
});

test.describe('Export Formats', () => {
  // These tests require an existing brand kit
  // They verify each export format works correctly

  test.skip('should export as JSON', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=json`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('json');
    expect(data.data.contentType).toBe('application/json');
    expect(data.data.content).toBeDefined();
  });

  test.skip('should export as CSS variables', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=css`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('css');
    expect(data.data.contentType).toBe('text/css');
    expect(data.data.content).toContain(':root');
    expect(data.data.content).toContain('--color-');
  });

  test.skip('should export as SCSS variables', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=scss`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('scss');
    expect(data.data.contentType).toBe('text/x-scss');
    expect(data.data.content).toContain('$color-');
  });

  test.skip('should export as Tailwind config', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=tailwind`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('tailwind');
    expect(data.data.contentType).toBe('application/javascript');
    expect(data.data.content).toContain('module.exports');
    expect(data.data.content).toContain('theme');
  });

  test.skip('should export as design tokens', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=tokens`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('tokens');
    expect(data.data.contentType).toBe('application/json');

    const tokens = JSON.parse(data.data.content);
    expect(tokens.$schema).toContain('design-tokens');
    expect(tokens.color).toBeDefined();
    expect(tokens.typography).toBeDefined();
  });

  test.skip('should export as Bootstrap SCSS', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=bootstrap-scss`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.format).toBe('bootstrap-scss');
    expect(data.data.contentType).toBe('text/x-scss');
    expect(data.data.content).toContain('$theme-colors');
    expect(data.data.content).toContain('$primary');
    expect(data.data.content).toContain('Bootstrap Theme');
  });

  test.skip('should download file when download=true', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=json&download=true`);
    expect(response.status()).toBe(200);

    const contentDisposition = response.headers()['content-disposition'];
    expect(contentDisposition).toContain('attachment');
    expect(contentDisposition).toContain('.json');
  });
});

test.describe('Export Format Validation', () => {
  test.skip('should default to JSON format when not specified', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export`);
    expect(response.status()).toBe(200);

    const data = await response.json();
    expect(data.data.format).toBe('json');
  });

  test.skip('should handle unknown format gracefully', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/export?format=unknown`);
    expect(response.status()).toBe(200);

    // Should fall back to JSON
    const data = await response.json();
    expect(data.data.format).toBe('json');
  });
});
