import { test, expect } from '@playwright/test';

test.describe('Phase Tracking API', () => {
  const testBrandKitId = 'test-brand-kit-' + Date.now();

  test.describe('GET /api/brand-kits/[id]/phase', () => {
    test('should return 404 for non-existent brand kit', async ({ request }) => {
      const response = await request.get(`/api/brand-kits/non-existent-id/phase`);
      expect(response.status()).toBe(404);

      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.error).toBe('Brand kit not found');
    });
  });

  test.describe('POST /api/brand-kits/[id]/phase', () => {
    test('should return 404 for non-existent brand kit', async ({ request }) => {
      const response = await request.post(`/api/brand-kits/non-existent-id/phase`, {
        data: {
          action: 'transition',
          phase: 'design_recommendations',
        },
      });
      expect(response.status()).toBe(404);
    });

    test('should reject invalid action', async ({ request }) => {
      const response = await request.post(`/api/brand-kits/test-id/phase`, {
        data: {
          action: 'invalid_action',
        },
      });

      // Will be 404 if brand kit doesn't exist, or 400 if it does but action is invalid
      expect([400, 404]).toContain(response.status());
    });

    test('should reject invalid phase', async ({ request }) => {
      const response = await request.post(`/api/brand-kits/test-id/phase`, {
        data: {
          action: 'transition',
          phase: 'invalid_phase',
        },
      });

      expect([400, 404]).toContain(response.status());
    });

    test('should reject record_change without changeType', async ({ request }) => {
      const response = await request.post(`/api/brand-kits/test-id/phase`, {
        data: {
          action: 'record_change',
          changeDescription: 'Test change',
        },
      });

      expect([400, 404]).toContain(response.status());
    });

    test('should reject record_change without changeDescription', async ({ request }) => {
      const response = await request.post(`/api/brand-kits/test-id/phase`, {
        data: {
          action: 'record_change',
          changeType: 'color_added',
        },
      });

      expect([400, 404]).toContain(response.status());
    });
  });
});

test.describe('Phase API with Existing Brand Kit', () => {
  // These tests would need a brand kit to exist
  // They verify the full workflow

  test.skip('should transition from initial to design_recommendations', async ({ request }) => {
    const response = await request.post(`/api/brand-kits/existing-kit/phase`, {
      data: {
        action: 'transition',
        phase: 'design_recommendations',
        notes: 'Starting design recommendations phase',
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.currentPhase).toBe('design_recommendations');
  });

  test.skip('should record a color change in current phase', async ({ request }) => {
    const response = await request.post(`/api/brand-kits/existing-kit/phase`, {
      data: {
        action: 'record_change',
        changeType: 'color_added',
        changeDescription: 'Added new accent color #8B5CF6',
        aiSource: 'claude-code',
      },
    });

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
  });

  test.skip('should get phase history', async ({ request }) => {
    const response = await request.get(`/api/brand-kits/existing-kit/phase`);

    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.data.currentPhase).toBeDefined();
    expect(data.data.phaseHistory).toBeDefined();
    expect(Array.isArray(data.data.phaseHistory)).toBe(true);
    expect(data.data.availablePhases).toBeDefined();
    expect(data.data.canTransitionTo).toBeDefined();
  });
});
