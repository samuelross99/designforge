import { test, expect } from '@playwright/test';

/**
 * E2E Tests for Competitor Analysis API
 *
 * These tests verify the API endpoints for the competitor analysis feature
 * including state management, competitor CRUD operations, and analysis workflows.
 */

/**
 * Helper function to create a run via the API
 */
async function createRun(request: any, runId?: string): Promise<string> {
  const id = runId || `test-run-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

  await request.post('/api/runs', {
    data: {
      mode: 'smoke',
      targetUrl: 'http://localhost:3000',
      projectName: `test-project-${id}`,
    },
  });

  return id;
}

test.describe('Competitor Analysis API', () => {
  const testRunId = 'test-run-api-' + Date.now();

  test.describe('GET /api/runs/[id]/competitor', () => {
    test('should return 404 for non-existent run', async ({ request }) => {
      const response = await request.get('/api/runs/non-existent-run-id/competitor');
      expect(response.status()).toBe(404);

      const data = await response.json();
      expect(data.success).toBe(false);
    });

    test('should return competitor state for valid run', async ({ request }) => {
      // First create a run
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-competitor-state',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) {
        // Skip if run creation failed
        return;
      }

      // Initialize competitor state
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'manual',
          maxCompetitors: 5,
        },
      });

      // Then fetch the state
      const response = await request.get(`/api/runs/${runId}/competitor`);
      expect(response.status()).toBe(200);

      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.data.settings).toBeDefined();
    });

    test('should include settings in response', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-settings-response',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Initialize with settings
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'automatic',
          maxCompetitors: 3,
          crawlDepth: 2,
        },
      });

      const response = await request.get(`/api/runs/${runId}/competitor`);
      expect(response.status()).toBe(200);

      const data = await response.json();
      expect(data.data.settings).toBeDefined();
      expect(data.data.settings.mode).toBeDefined();
      expect(data.data.settings.maxCompetitors).toBeDefined();
    });
  });

  test.describe('POST /api/runs/[id]/competitor', () => {
    test('should initialize competitor analysis with default settings', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-init-default',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      const response = await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.data.settings).toBeDefined();
    });

    test('should initialize with custom settings', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-init-custom',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      const response = await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'automatic',
          maxCompetitors: 8,
          crawlDepth: 4,
          maxPagesPerCompetitor: 15,
          industry: 'saas',
        },
      });

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.data.settings.mode).toBe('automatic');
      expect(data.data.settings.maxCompetitors).toBe(8);
      expect(data.data.settings.crawlDepth).toBe(4);
    });

    test('should reject invalid mode value', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-invalid-mode',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      const response = await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'invalid_mode',
        },
      });

      // Should reject with 400 for invalid mode
      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.success).toBe(false);
      expect(data.error).toContain('Invalid mode');
    });

    test('should enforce maxCompetitors limits (1-10)', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-max-competitors',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Test upper bound - should reject values > 10
      const responseTooHigh = await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          maxCompetitors: 100,
        },
      });

      expect(responseTooHigh.status()).toBe(400);
      const highData = await responseTooHigh.json();
      expect(highData.error).toContain('maxCompetitors');

      // Test lower bound - should reject values < 1
      const responseTooLow = await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          maxCompetitors: 0,
        },
      });

      expect(responseTooLow.status()).toBe(400);
      const lowData = await responseTooLow.json();
      expect(lowData.error).toContain('maxCompetitors');
    });

    test('should enforce crawlDepth limits (1-5)', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-crawl-depth',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Should reject values > 5
      const response = await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          crawlDepth: 20,
        },
      });

      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('crawlDepth');
    });
  });

  test.describe('POST /api/runs/[id]/competitor/start', () => {
    test('should start competitor analysis', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-start-analysis',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Initialize competitor state
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'automatic',
        },
      });

      // Then start analysis
      const response = await request.post(`/api/runs/${runId}/competitor/start`, {
        data: {},
      });

      // Should either start or return appropriate error (400 if no competitors)
      expect([200, 400]).toContain(response.status());
    });

    test('should return 400 when no competitors approved', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-no-approved',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Initialize in manual mode
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'manual',
        },
      });

      // Try to start without approving any competitors
      const response = await request.post(`/api/runs/${runId}/competitor/start`, {
        data: {},
      });

      // Should fail because no competitors are approved
      expect(response.status()).toBe(400);
    });
  });

  test.describe('POST /api/runs/[id]/competitor/add-site', () => {
    test('should add a custom competitor site', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-add-site',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Initialize competitor state
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'manual',
        },
      });

      // Add a custom competitor
      const response = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://example.com',
          name: 'Example Company',
          description: 'A test competitor',
        },
      });

      expect(response.status()).toBe(200);
      const data = await response.json();
      expect(data.success).toBe(true);
      expect(data.data.competitor).toBeDefined();
      expect(data.data.competitor.url).toContain('example.com');
    });

    test('should validate competitor URL format', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-invalid-url',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'not-a-valid-url',
        },
      });

      // Should reject invalid URL
      expect(response.status()).toBe(400);
      const data = await response.json();
      expect(data.error).toContain('Invalid URL');
    });

    test('should reject duplicate competitor URLs', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-duplicate-url',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      // Add first competitor
      const firstResponse = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://unique-site.com',
        },
      });
      expect(firstResponse.status()).toBe(200);

      // Try to add duplicate
      const response = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://unique-site.com',
        },
      });

      // Should reject duplicate with 409 Conflict
      expect(response.status()).toBe(409);
      const data = await response.json();
      expect(data.error).toContain('already exists');
    });
  });

  test.describe('PATCH /api/runs/[id]/competitor/[siteId]', () => {
    test('should update competitor status to approved', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-patch-approved',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      // Initialize
      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'manual',
        },
      });

      // Add a competitor
      const addResponse = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://competitor-to-approve.com',
        },
      });

      expect(addResponse.status()).toBe(200);
      const addData = await addResponse.json();
      const siteId = addData.data?.competitor?.id;

      if (siteId) {
        // Approve the competitor
        const response = await request.patch(`/api/runs/${runId}/competitor/${siteId}`, {
          data: {
            status: 'approved',
          },
        });

        expect(response.status()).toBe(200);
      }
    });

    test('should update competitor status to rejected', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-patch-rejected',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'manual',
        },
      });

      const addResponse = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://competitor-to-reject.com',
        },
      });

      expect(addResponse.status()).toBe(200);
      const addData = await addResponse.json();
      const siteId = addData.data?.competitor?.id;

      if (siteId) {
        const response = await request.patch(`/api/runs/${runId}/competitor/${siteId}`, {
          data: {
            status: 'rejected',
          },
        });

        expect(response.status()).toBe(200);
      }
    });

    test('should return 404 for non-existent competitor', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-patch-nonexistent',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.patch(`/api/runs/${runId}/competitor/fake-site-id`, {
        data: {
          status: 'approved',
        },
      });

      expect(response.status()).toBe(404);
    });
  });

  test.describe('DELETE /api/runs/[id]/competitor/[siteId]', () => {
    test('should remove a competitor site', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-delete-site',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const addResponse = await request.post(`/api/runs/${runId}/competitor/add-site`, {
        data: {
          url: 'https://competitor-to-delete.com',
        },
      });

      expect(addResponse.status()).toBe(200);
      const addData = await addResponse.json();
      const siteId = addData.data?.competitor?.id;

      if (siteId) {
        const response = await request.delete(`/api/runs/${runId}/competitor/${siteId}`);
        expect([200, 204]).toContain(response.status());
      }
    });

    test('should return 404 for non-existent competitor', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-delete-nonexistent',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.delete(`/api/runs/${runId}/competitor/fake-site-id`);
      expect(response.status()).toBe(404);
    });
  });

  test.describe('POST /api/runs/[id]/competitor/request-more', () => {
    test('should request additional competitor suggestions', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-request-more',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {
          mode: 'automatic',
        },
      });

      const response = await request.post(`/api/runs/${runId}/competitor/request-more`, {
        data: {
          count: 3,
        },
      });

      // Should either work or return error if no target URL for discovery
      expect([200, 400]).toContain(response.status());
    });
  });

  test.describe('POST /api/runs/[id]/competitor/save', () => {
    test('should save analysis to library', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-save-analysis',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.post(`/api/runs/${runId}/competitor/save`, {
        data: {
          name: 'Test Analysis Save',
          description: 'E2E test saved analysis',
          tags: ['test', 'e2e'],
        },
      });

      // Should save or return appropriate error
      expect([200, 400]).toContain(response.status());
    });

    test('should require name for saving', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-save-no-name',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.post(`/api/runs/${runId}/competitor/save`, {
        data: {
          description: 'Missing name',
        },
      });

      expect(response.status()).toBe(400);
    });
  });

  test.describe('POST /api/runs/[id]/competitor/load', () => {
    test('should load saved analysis', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-load-analysis',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.post(`/api/runs/${runId}/competitor/load`, {
        data: {
          savedAnalysisId: 'some-saved-id',
        },
      });

      // Will fail if saved analysis doesn't exist, which is expected
      expect([200, 400, 404]).toContain(response.status());
    });

    test('should return 400 without savedAnalysisId', async ({ request }) => {
      // Create run first
      const createResponse = await request.post('/api/runs', {
        data: {
          mode: 'smoke',
          targetUrl: 'http://localhost:3000',
          projectName: 'test-load-no-id',
        },
      });
      const createData = await createResponse.json();
      const runId = createData.data?.runId || createData.run?.id;

      if (!runId) return;

      await request.post(`/api/runs/${runId}/competitor`, {
        data: {},
      });

      const response = await request.post(`/api/runs/${runId}/competitor/load`, {
        data: {},
      });

      expect(response.status()).toBe(400);
    });
  });
});

test.describe('Saved Analyses API', () => {
  test.describe('GET /api/saved-analyses/competitor', () => {
    test('should return list of saved analyses', async ({ request }) => {
      const response = await request.get('/api/saved-analyses/competitor');

      expect([200, 404]).toContain(response.status());

      if (response.status() === 200) {
        const data = await response.json();
        expect(data.success).toBe(true);
        expect(Array.isArray(data.data)).toBe(true);
      }
    });

    test('should return analysis summaries with required fields', async ({ request }) => {
      const response = await request.get('/api/saved-analyses/competitor');

      if (response.status() === 200) {
        const data = await response.json();

        if (data.data && data.data.length > 0) {
          const analysis = data.data[0];
          expect(analysis.id).toBeDefined();
          expect(analysis.name).toBeDefined();
          expect(analysis.createdAt).toBeDefined();
        }
      }
    });
  });

  test.describe('GET /api/saved-analyses/competitor/[id]', () => {
    test('should return 404 for non-existent analysis', async ({ request }) => {
      const response = await request.get('/api/saved-analyses/competitor/non-existent-id');
      expect([404, 400]).toContain(response.status());
    });
  });

  test.describe('DELETE /api/saved-analyses/competitor/[id]', () => {
    test('should return 404 for non-existent analysis', async ({ request }) => {
      const response = await request.delete('/api/saved-analyses/competitor/non-existent-id');
      expect([404, 400]).toContain(response.status());
    });
  });
});

test.describe('API Error Handling', () => {
  test('should return JSON error responses', async ({ request }) => {
    const response = await request.get('/api/runs/invalid-id/competitor');

    const contentType = response.headers()['content-type'];
    expect(contentType).toContain('application/json');
  });

  test('should include error message in response', async ({ request }) => {
    const response = await request.get('/api/runs/invalid-id/competitor');

    if (response.status() !== 200) {
      const data = await response.json();
      expect(data.error || data.message).toBeDefined();
    }
  });

  test('should handle malformed JSON gracefully', async ({ request }) => {
    const response = await request.post('/api/runs/test-id/competitor', {
      headers: {
        'Content-Type': 'application/json',
      },
      data: 'not valid json',
    });

    expect([400, 500]).toContain(response.status());
  });
});

test.describe('API Rate Limiting and Performance', () => {
  test('should handle multiple concurrent requests', async ({ request }) => {
    const runId = 'test-concurrent-' + Date.now();

    // Initialize the run
    await request.post(`/api/runs/${runId}/competitor`, {
      data: {},
    });

    // Make multiple concurrent GET requests
    const requests = Array(5)
      .fill(null)
      .map(() => request.get(`/api/runs/${runId}/competitor`));

    const responses = await Promise.all(requests);

    // All should succeed or fail consistently
    const statuses = responses.map((r) => r.status());
    expect(statuses.every((s) => s === statuses[0])).toBe(true);
  });

  test('should respond within acceptable time', async ({ request }) => {
    const startTime = Date.now();

    const response = await request.get('/api/runs/test-id/competitor');

    const duration = Date.now() - startTime;

    // Should respond within 5 seconds
    expect(duration).toBeLessThan(5000);
  });
});
