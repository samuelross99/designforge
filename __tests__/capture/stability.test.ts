/**
 * DesignForge Stability Controller Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  StabilityController,
  createStabilityController,
  DEFAULT_STABILITY_OPTIONS,
  type StabilityOptions,
} from '../../lib/capture/stability';

// Mock Playwright Page
const createMockPage = () => ({
  addStyleTag: vi.fn().mockResolvedValue(undefined),
  addInitScript: vi.fn().mockResolvedValue(undefined),
  evaluate: vi.fn().mockResolvedValue(undefined),
  waitForLoadState: vi.fn().mockResolvedValue(undefined),
  waitForTimeout: vi.fn().mockResolvedValue(undefined),
});

describe('StabilityController', () => {
  let mockPage: ReturnType<typeof createMockPage>;

  beforeEach(() => {
    mockPage = createMockPage();
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('uses default options when none provided', () => {
      const controller = new StabilityController();
      // Test by calling prepare and checking what was applied
      expect(controller).toBeDefined();
    });

    it('merges custom options with defaults', () => {
      const customOptions: StabilityOptions = {
        freezeTime: true,
        additionalWaitMs: 500,
      };
      const controller = new StabilityController(customOptions);
      expect(controller).toBeDefined();
    });
  });

  describe('prepare()', () => {
    it('disables animations by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.addStyleTag).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.stringContaining('animation-duration: 0s'),
        })
      );
    });

    it('disables transitions by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.addStyleTag).toHaveBeenCalledWith(
        expect.objectContaining({
          content: expect.stringContaining('transition-duration: 0s'),
        })
      );
    });

    it('freezes time when option is enabled', async () => {
      const controller = new StabilityController({ freezeTime: true });
      await controller.prepare(mockPage as never);

      expect(mockPage.addInitScript).toHaveBeenCalled();
    });

    it('does not freeze time by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.addInitScript).not.toHaveBeenCalled();
    });

    it('waits for fonts by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.evaluate).toHaveBeenCalled();
    });

    it('waits for network idle by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.waitForLoadState).toHaveBeenCalledWith(
        'networkidle',
        expect.any(Object)
      );
    });

    it('scrolls to top by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.evaluate).toHaveBeenCalledWith(expect.any(Function));
    });

    it('waits additional time by default', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(100);
    });

    it('allows custom additional wait time', async () => {
      const controller = new StabilityController({ additionalWaitMs: 500 });
      await controller.prepare(mockPage as never);

      expect(mockPage.waitForTimeout).toHaveBeenCalledWith(500);
    });

    it('skips disabled options', async () => {
      const controller = new StabilityController({
        disableAnimations: false,
        disableTransitions: false,
        waitForFonts: false,
        waitForImages: false,
        waitForNetworkIdle: false,
        scrollToTop: false,
        additionalWaitMs: 0,
      });
      await controller.prepare(mockPage as never);

      expect(mockPage.addStyleTag).not.toHaveBeenCalled();
      expect(mockPage.waitForLoadState).not.toHaveBeenCalled();
      expect(mockPage.waitForTimeout).not.toHaveBeenCalled();
    });

    it('allows runtime option overrides', async () => {
      const controller = new StabilityController({ disableAnimations: true });
      await controller.prepare(mockPage as never, { disableAnimations: false });

      // Should not add animation style tag due to override
      const calls = mockPage.addStyleTag.mock.calls;
      const animationCall = calls.find((call: unknown[]) =>
        (call[0] as { content: string }).content?.includes('animation-duration')
      );
      expect(animationCall).toBeUndefined();
    });
  });

  describe('getStabilityMetadata()', () => {
    it('throws if prepare() has not been called', () => {
      const controller = new StabilityController();
      expect(() => controller.getStabilityMetadata()).toThrow(
        'StabilityController.prepare() must be called before getStabilityMetadata()'
      );
    });

    it('returns metadata after prepare()', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      const metadata = controller.getStabilityMetadata();

      expect(metadata.animationsDisabled).toBe(true);
      expect(metadata.transitionsDisabled).toBe(true);
      expect(metadata.timeFrozen).toBe(false);
      expect(metadata.stabilizationTimeMs).toBeGreaterThanOrEqual(0);
    });

    it('records frozen timestamp when time is frozen', async () => {
      const timestamp = 1704067200000; // 2024-01-01T00:00:00.000Z
      const controller = new StabilityController({
        freezeTime: true,
        frozenTimestamp: timestamp,
      });
      await controller.prepare(mockPage as never);

      const metadata = controller.getStabilityMetadata();

      expect(metadata.timeFrozen).toBe(true);
      expect(metadata.frozenTimestamp).toBe(timestamp);
    });
  });

  describe('reset()', () => {
    it('allows controller to be reused', async () => {
      const controller = new StabilityController();
      await controller.prepare(mockPage as never);

      const metadata1 = controller.getStabilityMetadata();
      expect(metadata1).toBeDefined();

      controller.reset();

      expect(() => controller.getStabilityMetadata()).toThrow();

      await controller.prepare(mockPage as never);
      const metadata2 = controller.getStabilityMetadata();
      expect(metadata2).toBeDefined();
    });
  });

  describe('createStabilityController()', () => {
    it('creates a controller with default options', () => {
      const controller = createStabilityController();
      expect(controller).toBeInstanceOf(StabilityController);
    });

    it('creates a controller with custom options', () => {
      const controller = createStabilityController({ freezeTime: true });
      expect(controller).toBeInstanceOf(StabilityController);
    });
  });

  describe('DEFAULT_STABILITY_OPTIONS', () => {
    it('has sensible defaults', () => {
      expect(DEFAULT_STABILITY_OPTIONS.disableAnimations).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.disableTransitions).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.freezeTime).toBe(false);
      expect(DEFAULT_STABILITY_OPTIONS.waitForFonts).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.waitForImages).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.waitForNetworkIdle).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.scrollToTop).toBe(true);
      expect(DEFAULT_STABILITY_OPTIONS.additionalWaitMs).toBe(100);
    });
  });
});
