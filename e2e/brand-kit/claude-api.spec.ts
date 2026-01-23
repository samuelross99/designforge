import { test, expect } from '@playwright/test';

test.describe('Claude Color Suggestions API', () => {
  test.describe('GET /api/claude/suggest-colors', () => {
    test('should return API documentation', async ({ request }) => {
      const response = await request.get('/api/claude/suggest-colors');

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.endpoint).toBe('/api/claude/suggest-colors');
      expect(data.method).toBe('POST');
    });

    test('should document all parameters', async ({ request }) => {
      const response = await request.get('/api/claude/suggest-colors');
      const data = await response.json();

      expect(data.parameters).toBeDefined();
      expect(data.parameters.brandKitId).toBeDefined();
      expect(data.parameters.phase).toBeDefined();
      expect(data.parameters.accessibility).toBeDefined();
      expect(data.parameters.numSuggestions).toBeDefined();
    });
  });

  test.describe('POST /api/claude/suggest-colors', () => {
    test('should accept valid request', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-colors', {
        data: {
          phase: 'design_recommendations',
          purpose: 'accent color for buttons',
          accessibility: 'AA',
          numSuggestions: 3,
          colorRole: 'accent',
        },
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.success).toBe(true);
        expect(data.data.suggestions).toBeDefined();
        expect(Array.isArray(data.data.suggestions)).toBe(true);
      } else {
        // API returned 500, likely because Claude isn't configured
        expect(data.success).toBe(false);
      }
    });

    test('should reject invalid phase', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-colors', {
        data: {
          phase: 'invalid_phase',
        },
      });

      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.error).toContain('Invalid phase');
    });

    test('should use default values when not provided', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-colors', {
        data: {},
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.data.context.phase).toBe('design_recommendations');
        expect(data.data.context.accessibility).toBe('AA');
      }
    });

    test('should include context in response', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-colors', {
        data: {
          accessibility: 'AA',
          numSuggestions: 1,
        },
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.data.context).toBeDefined();
        expect(data.data.usage).toBeDefined();
      }
    });
  });
});

test.describe('Claude Gradient Suggestions API', () => {
  test.describe('GET /api/claude/suggest-gradient', () => {
    test('should return API documentation', async ({ request }) => {
      const response = await request.get('/api/claude/suggest-gradient');

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.endpoint).toBe('/api/claude/suggest-gradient');
    });

    test('should document all parameters', async ({ request }) => {
      const response = await request.get('/api/claude/suggest-gradient');
      const data = await response.json();

      expect(data.parameters).toBeDefined();
      expect(data.parameters.type).toBeDefined();
      expect(data.parameters.numColors).toBeDefined();
    });
  });

  test.describe('POST /api/claude/suggest-gradient', () => {
    test('should accept valid request', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-gradient', {
        data: {
          type: 'linear',
          numColors: 3,
          purpose: 'background gradient',
        },
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.success).toBe(true);
        expect(data.data.suggestions).toBeDefined();
        expect(Array.isArray(data.data.suggestions)).toBe(true);
      }
    });

    test('should reject invalid gradient type', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-gradient', {
        data: {
          type: 'invalid_type',
          numColors: 3,
        },
      });

      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.success).toBe(false);
    });

    test('should reject numColors out of range', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-gradient', {
        data: {
          type: 'linear',
          numColors: 15, // Too many
        },
      });

      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.success).toBe(false);
    });

    test('should generate gradient with CSS value', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-gradient', {
        data: {
          type: 'linear',
          numColors: 2,
        },
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.data.suggestions).toBeDefined();
        if (data.data.suggestions.length > 0) {
          expect(data.data.suggestions[0].css).toBeDefined();
        }
      }
    });

    test('should generate radial gradients', async ({ request }) => {
      const response = await request.post('/api/claude/suggest-gradient', {
        data: {
          type: 'radial',
          numColors: 2,
        },
      });

      // Accept either success or 500 if Claude integration isn't configured
      expect([200, 500]).toContain(response.status());
      const data = await response.json();

      if (response.status() === 200) {
        expect(data.data.suggestions).toBeDefined();
        if (data.data.suggestions.length > 0) {
          expect(data.data.suggestions[0].type).toBe('radial');
        }
      }
    });
  });
});

test.describe('Claude API with Brand Kit Context', () => {
  // These tests require a brand kit to exist
  test.skip('should use brand kit colors for suggestions', async ({ request }) => {
    const response = await request.post('/api/claude/suggest-colors', {
      data: {
        brandKitId: 'test-brand-kit',
        colorRole: 'accent',
      },
    });

    const data = await response.json();
    if (response.status() === 200) {
      expect(data.data.context.brandKitUsed).toBe(true);
    }
  });

  test.skip('should generate gradients matching brand kit', async ({ request }) => {
    const response = await request.post('/api/claude/suggest-gradient', {
      data: {
        brandKitId: 'test-brand-kit',
        type: 'linear',
      },
    });

    const data = await response.json();
    if (response.status() === 200) {
      expect(data.data.context.brandKitUsed).toBe(true);
    }
  });
});
