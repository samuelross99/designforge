/**
 * BrandLogo Component
 *
 * Displays the brand logo with animation options.
 * FOLLOWS REMOTION BEST PRACTICES:
 * - Uses <Img> component from remotion (NOT native img or Next.js Image)
 * - Uses staticFile() for local images
 * - All animations driven by useCurrentFrame()
 * - Uses spring() with recommended configs
 * - NO CSS transitions or animations
 */

import React from 'react';
import { Img, interpolate, useCurrentFrame, spring, useVideoConfig, staticFile } from 'remotion';

interface BrandLogoProps {
  /**
   * Logo image source URL or path.
   * For local files, use staticFile('logo.png') for files in public/ folder.
   * Remote URLs can be used directly.
   */
  src: string;
  /** Logo width */
  width?: number;
  /** Logo height (auto if not specified) */
  height?: number;
  /** Animation style */
  animation?: 'none' | 'fade-in' | 'scale' | 'slide-down' | 'bounce';
  /** Delay in frames before animation starts */
  delay?: number;
  /** Additional styles - NO transition or animate properties allowed */
  style?: React.CSSProperties;
}

/**
 * Spring configurations following Remotion best practices
 */
const SPRING_CONFIGS = {
  smooth: { damping: 200 }, // Smooth, no bounce
  snappy: { damping: 20, stiffness: 200 }, // Snappy, minimal bounce
  bouncy: { damping: 8 }, // Bouncy entrance
  heavy: { damping: 15, stiffness: 80, mass: 2 }, // Heavy, slow
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  src,
  width = 200,
  height,
  animation = 'scale',
  delay = 0,
  style = {},
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Calculate animation progress (in frames, adjusted for delay)
  const animationFrame = Math.max(0, frame - delay);

  // Calculate animation values based on frame (NOT CSS)
  let opacity = 1;
  let translateY = 0;
  let scale = 1;

  switch (animation) {
    case 'fade-in':
      // Fade over 1 second
      opacity = interpolate(animationFrame, [0, 1 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      break;

    case 'scale': {
      // Smooth scale animation
      const scaleSpring = spring({
        frame: animationFrame,
        fps,
        config: SPRING_CONFIGS.smooth,
      });
      opacity = interpolate(animationFrame, [0, 0.2 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      scale = interpolate(scaleSpring, [0, 1], [0.5, 1]);
      break;
    }

    case 'slide-down': {
      // Slide from top
      const slideSpring = spring({
        frame: animationFrame,
        fps,
        config: SPRING_CONFIGS.smooth,
      });
      opacity = interpolate(animationFrame, [0, 0.3 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      translateY = interpolate(slideSpring, [0, 1], [-50, 0]);
      break;
    }

    case 'bounce': {
      // Bouncy entrance
      const bounceSpring = spring({
        frame: animationFrame,
        fps,
        config: SPRING_CONFIGS.bouncy,
      });
      opacity = interpolate(animationFrame, [0, 0.2 * fps], [0, 1], {
        extrapolateRight: 'clamp',
        extrapolateLeft: 'clamp',
      });
      scale = bounceSpring;
      break;
    }

    case 'none':
    default:
      break;
  }

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        opacity,
        transform: `translateY(${translateY}px) scale(${scale})`,
        // Filter out forbidden properties from user styles
        ...Object.fromEntries(
          Object.entries(style).filter(
            ([key]) => !key.toLowerCase().includes('transition') && !key.toLowerCase().includes('animation')
          )
        ),
      }}
    >
      {/*
        IMPORTANT: Using <Img> from remotion, NOT native <img>
        This ensures images are fully loaded before rendering,
        preventing flickering and blank frames during video export.
      */}
      <Img
        src={src}
        style={{
          width,
          height: height || 'auto',
          objectFit: 'contain',
        }}
      />
    </div>
  );
};

/**
 * Helper to create logo src from static file
 * Place logo files in public/ folder
 */
export const logoFromStatic = (filename: string): string => {
  return staticFile(filename);
};

export default BrandLogo;
